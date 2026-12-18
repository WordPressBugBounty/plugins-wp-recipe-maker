import React, { useCallback, useContext, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Editor, Range, Transforms, createEditor } from 'slate';
import { Editable, ReactEditor, Slate, withReact } from 'slate-react';
import { HistoryEditor, withHistory } from 'slate-history';
import isHotkey from 'is-hotkey';

import '../../../../css/admin/modal/general/rich-text.scss';
import '../../../../css/admin/modal/recipe/fields/notes.scss';

import { isProblemBrowser } from 'Shared/Browser';

import FieldTextarea from '../FieldTextarea';
import FieldLabelContext from '../FieldLabelContext';
import Toolbar from '../FieldRichText/Toolbar';
import SlashMenu from '../FieldRichText/SlashMenu';
import useSlashMenu from '../FieldRichText/useSlashMenu';
import renderPlaceholder from '../FieldRichText/placeholder';
import { EditSessionContext } from '../../recipe/editing/flush';
import Media from '../../general/Media';
import keepSelectionVisible from '../../general/keep-selection';
import { getAttachmentHtml, HtmlComposer, NotesComposerContext, NotesElement, NotesLeaf, NotesSourceDraftContext } from './blocks';
import { serializeNotes } from './notes-html';
import { deserializeNotes, emptyParagraph, htmlBlock } from './parse';
import withNotes, { getInsertIndex, getSelectionNotesHtml, insertBlocks, insertHtmlBlock, insertNotesHtml, syncSelection, toggleList } from './withNotes';

const HOTKEYS = {
    'mod+b': 'bold',
    'mod+i': 'italic',
    'mod+u': 'underline',
};

const isMarkActive = ( editor, format ) => {
    const marks = Editor.marks( editor );
    return marks ? true === marks[ format ] : false;
};

const toggleMark = ( editor, format ) => {
    if ( isMarkActive( editor, format ) ) {
        Editor.removeMark( editor, format );
    } else {
        Editor.addMark( editor, format, true );
    }
};

// Notes the editor can't read at all stay one HTML block: nothing is lost.
const toBlocks = ( html ) => {
    try {
        return deserializeNotes( html || '' );
    } catch ( error ) {
        console.error( 'WPRM: could not read the recipe notes', error );
        return [ htmlBlock( html ), emptyParagraph() ];
    }
};

/**
 * The Notes editor (docs/plans/archive/20.0.0-recipe-modal.md, section 20, item 27): paragraphs,
 * headings, flat lists, links and images, in the editor's own rich text editor with the
 * shared toolbar.
 *
 * Two promises: HTML it doesn't know is kept untouched as an HTML block, and a note that
 * wasn't edited is never rewritten. It publishes nothing until something is typed or
 * changed, and then writes notes in the shape the WordPress editor wrote them.
 *
 * @param {Object}   props
 * @param {string}   props.value     Stored notes.
 * @param {Function} props.onChange  Called with the notes, half a second after the last change.
 * @param {Function} props.onBlur    Called with the notes when focus leaves after a change.
 * @param {Function} props.onReady   Called with { insertContent, getSelectionHtml, highlightSelection, focus },
 *                                   and with false when the editor goes away.
 * @param {Function} props.onInsertTip Optional. Opens the tip's window, for "/tip".
 * @param {Function} props.onEditHtml Optional. Shows the notes as HTML instead: "Edit as HTML" under the compact toolbar's "⋯".
 * @param {string}   props['aria-describedby'] Optional. The id of a hint for the field.
 */
const NotesEditor = ( props ) => {
    const propsRef = useRef( props );
    propsRef.current = props;
    const apiRef = useRef( null );

    // Notes that changed outside the editor, like with the recipe's Undo: show those.
    useEffect( () => {
        if ( apiRef.current ) {
            apiRef.current.show( 'string' === typeof props.value ? props.value : '' );
        }
    }, [ props.value ] );

    if ( isProblemBrowser() ) {
        return <div className="wprm-admin-modal-field-richtext-legacy"><FieldTextarea value={ props.value } onChange={ props.onChange } /></div>;
    }

    return <Notes propsRef={ propsRef } apiRef={ apiRef } editorRef={ props.editorRef } />;
};

/**
 * The editor itself. It never renders again because its parent does: the editor follows the
 * browser's selection a moment later, and a render in between would put the selection back
 * where it was, undoing a "select all" that was just pressed.
 */
const Notes = React.memo( ( { propsRef, apiRef, editorRef } ) => {
    const props = propsRef.current;

    const editor = useMemo( () => withNotes( withHistory( withReact( createEditor() ) ) ), [] );
    const [ initialValue ] = useState( () => toBlocks( props.value ) );

    const editSession = useContext( EditSessionContext );
    const fieldLabelId = useContext( FieldLabelContext );

    // The notes this editor shows: what it was given or last published.
    const shownRef = useRef( 'string' === typeof props.value ? props.value : '' );
    const editedRef = useRef( false );
    const resettingRef = useRef( false );
    const debounceRef = useRef( null );
    const unregisterPendingRef = useRef( null );
    const unregisterCompositionRef = useRef( null );
    // The open composer of a new HTML block (openHtmlComposer()), null without one.
    const [ composer, setComposer ] = useState( null );
    const composerRef = useRef( null );

    const clearPendingChange = () => {
        if ( debounceRef.current ) {
            clearTimeout( debounceRef.current );
            debounceRef.current = null;
        }
        if ( unregisterPendingRef.current ) {
            unregisterPendingRef.current();
            unregisterPendingRef.current = null;
        }
    };

    // Publish the notes when they were edited; never otherwise.
    const publish = ( blur = false ) => {
        const hadPending = !! debounceRef.current;
        clearPendingChange();

        if ( ! editedRef.current ) {
            return;
        }

        const notes = serializeNotes( editor.children );

        if ( hadPending || notes !== shownRef.current ) {
            shownRef.current = notes;
            propsRef.current.onChange( notes );
        }
        if ( blur && propsRef.current.onBlur ) {
            propsRef.current.onBlur( notes );
        }
    };

    const scheduleChange = () => {
        editedRef.current = true;

        if ( debounceRef.current ) {
            clearTimeout( debounceRef.current );
        }
        debounceRef.current = setTimeout( () => publish(), 500 );

        if ( editSession && ! unregisterPendingRef.current ) {
            unregisterPendingRef.current = editSession.register( () => publish() );
        }
    };

    // An HTML block's open source with changes (blocks.js) is an open edit of the notes: Save is
    // offered and closing asks. Only a flush at a boundary (saving, closing, moving on) puts it
    // in the notes, as Done would, and publishes them with every other edit right away. The
    // ordinary publish of an edit elsewhere in the notes leaves the source open.
    const registerSourceDraft = useMemo( () => ( editSession ? ( commit ) => editSession.registerCommit( () => {
        commit();
        editedRef.current = true;
        publish();
    } ) : null ), [] );

    apiRef.current = { show: ( value ) => {
        if ( value === shownRef.current ) {
            return;
        }

        shownRef.current = value;
        clearPendingChange();
        editedRef.current = false;
        resettingRef.current = true;

        HistoryEditor.withoutSaving( editor, () => {
            Editor.withoutNormalizing( editor, () => {
                Transforms.deselect( editor );
                for ( let index = editor.children.length - 1; 0 <= index; index-- ) {
                    Transforms.removeNodes( editor, { at: [ index ] } );
                }
                Transforms.insertNodes( editor, toBlocks( value ), { at: [ 0 ] } );
            } );
        } );
        editor.history = { undos: [], redos: [] };
    } };

    useLayoutEffect( () => {
        // The native event: Slate skips its own onBlur while it updates the selection.
        const element = ReactEditor.toDOMNode( editor, editor );
        const onFocusOut = ( event ) => {
            if ( ! element.isConnected || ( event.relatedTarget && element.contains( event.relatedTarget ) ) ) {
                return;
            }

            if ( ReactEditor.findDocumentOrShadowRoot( editor ).activeElement !== element ) {
                ReactEditor.blur( editor );
            }

            slash.onBlur();
            publish( true );
        };
        element.addEventListener( 'focusout', onFocusOut );

        return () => {
            element.removeEventListener( 'focusout', onFocusOut );
            clearPendingChange();
            if ( composerRef.current ) {
                if ( composerRef.current.unregister ) {
                    composerRef.current.unregister();
                }
                composerRef.current.range.unref();
                composerRef.current = null;
            }
            if ( unregisterCompositionRef.current ) {
                unregisterCompositionRef.current();
                unregisterCompositionRef.current = null;
            }
        };
    }, [] );

    // What "Insert tip", snippets and the image button use.
    const handle = useMemo( () => ( {
        insertContent: ( html ) => {
            syncSelection( editor );
            insertNotesHtml( editor, html );
            ReactEditor.focus( editor );
        },
        insertBlock: ( html ) => {
            syncSelection( editor );
            insertBlocks( editor, deserializeNotes( html, false ) );
            ReactEditor.focus( editor );
        },
        getSelectionHtml: () => {
            syncSelection( editor );
            return getSelectionNotesHtml( editor );
        },
        // Returns a function that removes the highlight.
        highlightSelection: () => {
            syncSelection( editor );
            try {
                return editor.selection ? keepSelectionVisible( ReactEditor.toDOMRange( editor, editor.selection ) ) : () => {};
            } catch ( e ) {
                return () => {};
            }
        },
        focus: () => ReactEditor.focus( editor ),
    } ), [] );

    useImperativeHandle( editorRef, () => handle, [] );

    useEffect( () => {
        if ( propsRef.current.onReady ) {
            propsRef.current.onReady( handle );
        }

        return () => {
            if ( propsRef.current.onReady ) {
                propsRef.current.onReady( false );
            }
        };
    }, [] );

    const insertImage = () => {
        syncSelection( editor );
        Media.selectImage( ( attachment ) => {
            insertHtmlBlock( editor, getAttachmentHtml( attachment ) );
            ReactEditor.focus( editor );
        } );
    };

    // A new HTML block is written in a composer outside the notes (blocks.js), shown where the
    // block will go: after the top-level block the cursor is in. The notes and their history
    // only change when Done adds it, in one step. Cancel, Escape or Done without HTML change
    // nothing and put the cursor back.

    // The block the composer shows after. It follows its spot when the notes change.
    const syncComposerHost = () => {
        const open = composerRef.current;
        if ( ! open ) {
            return;
        }
        const range = open.range.current;
        const host = editor.children[ range ? getInsertIndex( editor, range ) : editor.children.length - 1 ];
        setComposer( ( current ) => ( current && current.host === host ? current : { host } ) );
    };

    const openHtmlComposer = () => {
        if ( composerRef.current ) {
            if ( composerRef.current.input ) {
                ReactEditor.blur( editor );
                composerRef.current.input.focus();
            }
            return;
        }

        syncSelection( editor );
        const range = editor.selection || Editor.range( editor, Editor.end( editor, [] ) );
        composerRef.current = { range: Editor.rangeRef( editor, range ), draft: '', focus: true, input: null, unregister: null };
        syncComposerHost();
    };

    // Close it, adding the block when there is HTML. With focus, the cursor goes on in the
    // editor: after the new block, or where it was.
    const closeHtmlComposer = ( html, focus = true ) => {
        const open = composerRef.current;
        if ( ! open ) {
            return;
        }

        composerRef.current = null;
        if ( open.unregister ) {
            open.unregister();
        }
        const range = open.range.unref();
        setComposer( null );

        if ( '' !== `${ html || '' }`.trim() ) {
            insertHtmlBlock( editor, html, range || Editor.range( editor, Editor.end( editor, [] ) ) );
        } else if ( focus && range && ( ! editor.selection || ! Range.equals( range, editor.selection ) ) ) {
            Transforms.select( editor, range );
        }

        if ( focus ) {
            setTimeout( () => {
                try {
                    ReactEditor.focus( editor );
                } catch ( e ) {
                    // The editor went in the meantime.
                }
            }, 0 );
        }
    };

    // Text in the composer is an open edit of the notes, as a changed block source is.
    const setComposerDraft = ( value ) => {
        const open = composerRef.current;
        if ( ! open ) {
            return;
        }

        open.draft = value;
        const changed = '' !== value.trim();
        if ( changed && ! open.unregister && registerSourceDraft ) {
            open.unregister = registerSourceDraft( () => {
                if ( composerRef.current === open ) {
                    closeHtmlComposer( open.draft, false );
                }
            } );
        } else if ( ! changed && open.unregister ) {
            open.unregister();
            open.unregister = null;
        }
    };

    const composerContext = useMemo( () => ( composer && composerRef.current ? {
        host: composer.host,
        node: <HtmlComposer open={ composerRef.current } onDraft={ setComposerDraft } onClose={ closeHtmlComposer } />,
    } : null ), [ composer ] );

    const insertHtml = () => openHtmlComposer();

    // The "/" menu, as in the other rich text fields, with what only Notes take: lists, an
    // image, an HTML block and a tip.
    const slash = useSlashMenu( editor, () => ( {
        field: 'notes',
        toolbar: 'notes',
        notes: {
            toggleList: ( type ) => toggleList( editor, type ),
            insertImage,
            insertHtml,
            insertTip: propsRef.current.onInsertTip,
        },
    } ) );

    const startComposition = () => {
        if ( editSession && ! unregisterCompositionRef.current ) {
            unregisterCompositionRef.current = editSession.registerComposition();
        }
    };
    const endComposition = () => {
        if ( unregisterCompositionRef.current ) {
            unregisterCompositionRef.current();
            unregisterCompositionRef.current = null;
        }
    };

    return (
        <NotesSourceDraftContext.Provider value={ registerSourceDraft }>
            <NotesComposerContext.Provider value={ composerContext }>
                <Slate
                    editor={ editor }
                    initialValue={ initialValue }
                    onChange={ () => {
                        slash.onChange();
                        syncComposerHost();

                        // Showing other notes is not an edit.
                        if ( resettingRef.current ) {
                            resettingRef.current = false;
                            return;
                        }
                        if ( ! editor.operations.some( ( operation ) => 'set_selection' !== operation.type ) ) {
                            return;
                        }

                        scheduleChange();
                    } }
                >
                    <Toolbar
                        type="notes"
                        canSaveSnippet
                        isMarkActive={ isMarkActive }
                        toggleMark={ toggleMark }
                        onInsertImage={ insertImage }
                        onInsertHtml={ insertHtml }
                        onEditHtml={ props.onEditHtml }
                    />
                    { slash.menu && <SlashMenu { ...slash.menu } /> }
                    <Editable
                        { ...slash.editableProps }
                        spellCheck
                        onCompositionStart={ startComposition }
                        onCompositionUpdate={ startComposition }
                        onCompositionEnd={ endComposition }
                        aria-label={ props[ 'aria-label' ] }
                        aria-labelledby={ props[ 'aria-label' ] ? undefined : ( props[ 'aria-labelledby' ] || fieldLabelId || undefined ) }
                        aria-describedby={ props[ 'aria-describedby' ] || undefined }
                        aria-multiline="true"
                        className="wprm-admin-modal-field-richtext wprm-admin-modal-field-notes-editor"
                        placeholder={ props.placeholder }
                        renderPlaceholder={ renderPlaceholder }
                        renderElement={ useCallback( ( elementProps ) => <NotesElement { ...elementProps } />, [] ) }
                        renderLeaf={ useCallback( ( leafProps ) => <NotesLeaf { ...leafProps } />, [] ) }
                        onKeyDown={ ( event ) => {
                            // Typing in the HTML of a block is not typing in the notes.
                            if ( event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement ) {
                                return;
                            }

                            // The "/" menu has the keys while it's open.
                            if ( slash.onKeyDown( event ) ) {
                                return;
                            }

                            for ( const hotkey in HOTKEYS ) {
                                if ( isHotkey( hotkey, event ) ) {
                                    event.preventDefault();
                                    toggleMark( editor, HOTKEYS[ hotkey ] );
                                }
                            }
                        } }
                        tabIndex={ 0 }
                    />
                </Slate>
            </NotesComposerContext.Provider>
        </NotesSourceDraftContext.Provider>
    );
}, () => true );

export default NotesEditor;
