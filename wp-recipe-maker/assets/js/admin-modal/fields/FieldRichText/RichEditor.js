import { __wprm } from 'Shared/Translations';
import Notice from 'Modal/general/Notice';
import React, { useCallback, useContext, useImperativeHandle, useMemo, useState, useRef, useLayoutEffect } from 'react';
import { Editor, Element as SlateElement, Path, Range, Transforms, createEditor, Node } from 'slate';
import { Slate, Editable, ReactEditor, withReact } from 'slate-react';
import { IS_FOCUSED } from 'slate-dom';
import { withHistory } from 'slate-history';
import isHotkey from 'is-hotkey'

import FieldText from '../FieldText';
import FieldTextarea from '../FieldTextarea';
import { isProblemBrowser, isFirefox } from 'Shared/Browser';
import Toolbar from './Toolbar';
import { deserialize, serialize } from './html';
import { normalizeNbspInFragment, normalizeNbspSeparators } from './whitespace';
import { Element, Leaf } from './nodes';
import { EditSessionContext } from '../../recipe/editing/flush';
import FieldLabelContext from '../FieldLabelContext';
import SlashMenu from './SlashMenu';
import useSlashMenu from './useSlashMenu';
import { getSelectionHtml, insertHtml } from './actions';
import renderPlaceholder from './placeholder';

import '../../../../css/admin/modal/general/rich-text.scss';

const HOTKEYS = {
    'mod+b': 'bold',
    'mod+i': 'italic',
    'mod+u': 'underline',
};

const INLINE_BLOCKS = [ 'link', 'affiliate-link', 'code', 'temperature', 'ingredient' ];

const RichEditor = React.memo((props) => {

    if ( isProblemBrowser() ) {
        const legacyClassName = `wprm-admin-modal-field-richtext-legacy${ props.className ? ` ${ props.className }` : '' }`;

        if ( props.singleLine ) {
            return ( <div className={ legacyClassName }><FieldText {...props} /></div> );
        } else {
            return ( <div className={ legacyClassName }><FieldTextarea {...props} /></div> );
        }
    }

    const propsRef = useRef( props );
    propsRef.current = props;

    // Paste handling reads the current props, not the ones of the first render.
    const editor = useMemo(() => withHtml(
        withLinks(withHistory(withReact(createEditor()))),
        () => propsRef.current
    ), []);

    let savedValue = props.value;

    // Make sure singleLine is surrounded by exactly 1 paragraph.
    if ( props.value && props.singleLine ) {
        savedValue = '' + props.value; // Make sure it's a string.
        savedValue = savedValue.replace( '<p>', '' );
        savedValue = savedValue.replace( '</p>', '' );

        savedValue = `<p>${ savedValue }</p>`;
    }
    
    const defaultValue = [{
        type: 'paragraph',
        children: [{ text: '' }],
    }];

    let initialValue;
    let loadError;
    try {
        initialValue = props.value ? getValueFromHtml( savedValue ) : defaultValue;
    } catch( e ) {
        loadError = __wprm( 'Error loading one of the rich text fields. Some information may be lost. Please check the summary, equipment, ingredients and instructions before saving. Make sure your browser is updated to the latest version if you keep getting this message.' );
        console.log( 'Text Value', savedValue );
        console.log( 'FieldRichText Error', e );
        initialValue = defaultValue;
    }
    
    const [value, setValue] = useState( initialValue );

    const editSession = useContext( EditSessionContext );

    // Named by its FieldContainer's label, unless it has a name of its own.
    const fieldLabelId = useContext( FieldLabelContext );
    const debounceRef = useRef( null );
    const unregisterPendingRef = useRef( null );
    const unregisterCompositionRef = useRef( null );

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

    // Where focusAt() wants the cursor, for the focus handler that runs on focus.
    const focusPointRef = useRef( null );

    // Put the cursor where focusAt() asked, in Slate and in the browser.
    const applyFocusPoint = () => {
        const point = focusPointRef.current;
        focusPointRef.current = null;
        Transforms.select( editor, point );

        // Focusing put the browser's cursor at the start. Move it to the point
        // too: Slate reads the browser's cursor on the selectionchange that
        // follows, and would otherwise take the start back unless something
        // happened to render the field in between.
        try {
            const domSelection = window.getSelection();
            domSelection.removeAllRanges();
            domSelection.addRange( ReactEditor.toDOMRange( editor, { anchor: point, focus: point } ) );
        } catch ( error ) {
            // The next render syncs the selection instead.
        }
    };

    // Set by discard(): the field is about to be removed and publishes nothing anymore.
    const discardedRef = useRef( false );

    // The "/" menu, for fields that say which field they are (plan 10.4).
    const slash = useSlashMenu( editor, () => ( {
        field: propsRef.current.commandField,
        row: propsRef.current.slashRow,
        toolbar: propsRef.current.toolbar || 'all',
    } ) );

    const getSerializedValue = () => {
        let newValue = serialize( editor );

        if ( propsRef.current.singleLine ) {
            // Strip surrounding paragraph tags if present.
            newValue = newValue.replace(/^<p>(.*)<\/p>$/gm, '$1');
        }

        // Focusing a new empty field must not create a history entry when it blurs.
        // Keep its existing empty representation; deleting published text still serializes.
        return '' === propsRef.current.value && '<p></p>' === newValue ? '' : newValue;
    };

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

    const flushChange = (meta = {}) => {
        clearPendingChange();

        const newValue = getSerializedValue();
        propsRef.current.onChange( newValue, meta );
    };

    const flushPendingChange = (meta = {}) => {
        if ( debounceRef.current ) {
            flushChange( meta );
        }
    };

    const scheduleChange = () => {
        if ( discardedRef.current ) {
            return;
        }

        if ( debounceRef.current ) {
            clearTimeout( debounceRef.current );
        }

        debounceRef.current = setTimeout( flushChange, 500 );

        if ( editSession && ! unregisterPendingRef.current ) {
            unregisterPendingRef.current = editSession.register( () => flushPendingChange() );
        }
    };

    // A layout effect, so the listener is gone before React removes the editor: browsers
    // fire focusout on a focused element that is removed, and a removed field must not publish.
    useLayoutEffect(() => {
        // Slate skips its onBlur while it is still updating the DOM selection after a
        // keystroke, so moving focus right after typing would leave the change pending.
        // The native event always fires.
        const element = ReactEditor.toDOMNode( editor, editor );
        const onFocusOut = ( event ) => {
            if ( discardedRef.current || ! element.isConnected || ( event.relatedTarget && element.contains( event.relatedTarget ) ) ) {
                return;
            }

            slash.onBlur();

            // When focus moved elsewhere (not when the browser window lost focus), tell Slate
            // before publishing. Re-rendering while Slate still thinks it's focused puts the
            // selection back in this editor, and with it the focus and the next typed text.
            if ( ReactEditor.findDocumentOrShadowRoot( editor ).activeElement !== element ) {
                ReactEditor.blur( editor );
            }

            // Always serialize the live editor content on blur.
            // Using props.value here can replay stale data when the debounced change
            // already fired but the parent prop hasn't caught up yet.
            flushChange({
                historyBoundary: true,
            });
        };
        element.addEventListener( 'focusout', onFocusOut );

        return () => {
            element.removeEventListener( 'focusout', onFocusOut );

            // A removed field drops its pending change: when its row was deleted, the change
            // must not land in another row. Transitions that remove fields flush first
            // (recipe/editing/flush.js).
            clearPendingChange();
            endComposition();
        };
    }, []);

    // The editor's interface for its field (docs/plans/archive/20.0.0-recipe-modal-phase-1.md, 3.10):
    // what moving between steps, "/" commands and snippets need.
    useImperativeHandle( props.editorRef, () => ( {
        // Publish a pending change now.
        flush: () => flushPendingChange( { historyBoundary: true } ),

        // Drop a pending change and publish nothing anymore, before removing the field's row:
        // a late publish would land in the row that takes its place.
        discard: () => {
            discardedRef.current = true;
            clearPendingChange();
        },

        // Focus with the cursor at 'start', 'end' or a Slate point.
        focusAt: ( position = 'end' ) => {
            let point = position;
            if ( 'start' === position ) {
                point = Editor.start( editor, [] );
            } else if ( 'end' === position ) {
                point = Editor.end( editor, [] );
            }

            const element = ReactEditor.toDOMNode( editor, editor );

            if ( ReactEditor.isFocused( editor ) ) {
                Transforms.select( editor, point );
            } else {
                // Focus the element right away, so the next keystroke lands here; the focus
                // handler puts the cursor at the point. (ReactEditor.focus() waits for pending
                // operations and retries, which let fast typing land in the previous field.)
                focusPointRef.current = point;
                element.focus( { preventScroll: true } );

                // Slate ignores a focus event while it is still moving the browser's cursor
                // after an edit, until a timeout that the next keys can get ahead of: Enter
                // twice and Backspace typed quickly, or a busy page. The field then has focus
                // without a cursor placed and without Slate knowing, and every next character
                // goes in at the start, so the text comes out backwards. Do both here then.
                if ( focusPointRef.current && element === ReactEditor.findDocumentOrShadowRoot( editor ).activeElement ) {
                    if ( IS_FOCUSED ) {
                        IS_FOCUSED.set( editor, true );
                    }
                    applyFocusPoint();
                }
            }

            if ( element.scrollIntoView ) {
                element.scrollIntoView( { block: 'nearest' } );
            }
        },

        // Insert Slate nodes or HTML at the cursor, or at the end without one.
        insertNodes: ( nodes ) => {
            ensureSelection( editor );
            Transforms.insertNodes( editor, nodes );
        },
        insertHtml: ( html ) => insertHtml( editor, html, propsRef.current.singleLine ),
        getSelectionHtml: () => getSelectionHtml( editor ),

        isEmpty: () => isEditorEmpty( editor ),

        // The text as it is saved, pending changes included.
        getHtml: () => serialize( editor ),
    } ), [] );

    /**
     * Keys that move between steps (plan 10.3), for fields that pass the callbacks.
     *
     * @return {bool} Whether the key was handled.
     */
    const handleWriteFlowKey = ( event ) => {
        const handlers = propsRef.current;

        if ( props.singleLine || event.nativeEvent.isComposing || ReactEditor.isComposing( editor ) || event.altKey || event.metaKey || event.ctrlKey ) {
            return false;
        }

        const { selection } = editor;
        if ( ! selection || ! Range.isCollapsed( selection ) ) {
            return false;
        }

        if ( handlers.onEnterAtEmptyEnd && 'Enter' === event.key && ! event.shiftKey ) {
            const lastIndex = editor.children.length - 1;
            const inLastBlock = selection.anchor.path[0] === lastIndex;

            if ( inLastBlock && isBlockEmpty( editor, editor.children[ lastIndex ] ) ) {
                event.preventDefault();

                // A step with nothing in it doesn't start another one.
                if ( isEditorEmpty( editor ) ) {
                    return true;
                }

                // The empty line was the first Enter; it isn't part of the step.
                Transforms.removeNodes( editor, { at: [ lastIndex ] } );
                flushChange( { historyBoundary: true } );
                handlers.onEnterAtEmptyEnd();
                return true;
            }
        }

        if ( handlers.onBackspaceWhenEmpty && 'Backspace' === event.key && ! event.shiftKey && isEditorEmpty( editor ) ) {
            if ( false !== handlers.onBackspaceWhenEmpty() ) {
                event.preventDefault();
                return true;
            }
        }

        if ( handlers.onArrowUpAtFirstLine && 'ArrowUp' === event.key && ! event.shiftKey && isOnEdgeLine( editor, 'first' ) ) {
            if ( false !== handlers.onArrowUpAtFirstLine() ) {
                event.preventDefault();
                return true;
            }
        }

        if ( handlers.onArrowDownAtLastLine && 'ArrowDown' === event.key && ! event.shiftKey && isOnEdgeLine( editor, 'last' ) ) {
            if ( false !== handlers.onArrowDownAtLastLine() ) {
                event.preventDefault();
                return true;
            }
        }

        return false;
    };

    return (
        <Slate
            spellCheck
            editor={editor}
            initialValue={value}
            onChange={value => {
                    setValue(value);
                    slash.onChange();

                    // Selection changes still update Slate's toolbar, but do not change HTML.
                    // Leave any pending content update alone so moving the cursor cannot
                    // cancel or postpone the last edit.
                    if ( ! editor.operations.some( operation => 'set_selection' !== operation.type ) ) {
                        return;
                    }

                    scheduleChange();
                }
            }
        >
            <Notice message={ loadError } type="error" />
            <Toolbar
                type={ props.toolbar ? props.toolbar : 'all' }
                isInstruction={ 'wprm-admin-modal-field-instruction-text' === props.className }
                canSaveSnippet={ ! props.singleLine }
                language={ props.suggestionLanguage }
                suggestionQuantity={ props.suggestionQuantity }
                onSelectSuggestion={ (suggestion) => {
                    flushChange({ suggestion, historyBoundary: true });
                } }
                isMarkActive={ isMarkActive }
                toggleMark={ toggleMark }
            />
            { slash.menu && <SlashMenu { ...slash.menu } /> }
            <Editable
                { ...slash.editableProps }
                onCompositionStart={ startComposition }
                onCompositionUpdate={ startComposition }
                onCompositionEnd={ endComposition }
                aria-label={ props[ 'aria-label' ] }
                aria-labelledby={ props[ 'aria-label' ] ? undefined : ( props[ 'aria-labelledby' ] || fieldLabelId || undefined ) }
                aria-describedby={ props[ 'aria-describedby' ] || undefined }
                aria-invalid={ loadError ? true : undefined }
                className={ `wprm-admin-modal-field-richtext${ props.className ? ` ${ props.className }` : ''}${ props.singleLine ? ` wprm-admin-modal-field-richtext-singleline` : ''}` }
                placeholder={ props.placeholder }
                renderPlaceholder={ renderPlaceholder }
                renderElement={ useCallback(props => <Element {...props} />, []) }
                renderLeaf={ useCallback(props => <Leaf {...props} />, []) }
                onFocus={() => {
                    // Focused through focusAt(): the cursor goes where it asked.
                    if ( focusPointRef.current ) {
                        applyFocusPoint();
                        return;
                    }

                    // Firefox problems:
                    // If used, cursor will always show up at the end of the content, even when clicking inside.
                    // If not used, no cursor shows up when content is empty, so do apply in Firefox then as well.
                    if ( ! isFirefox() || '' === props.value || '<p></p>' === props.value ) {
                        Transforms.deselect( editor );
                        Transforms.select(editor, {
                            anchor: Editor.start(editor, []),
                            focus: Editor.end(editor, []),
                        });
                        Transforms.collapse( editor, {
                            edge: 'end',
                        });
                    }
                }}
                onKeyDown={event => {
                    // The "/" menu has the keys while it's open.
                    if ( slash.onKeyDown( event ) ) {
                        return;
                    }

                    // So do the name suggestions, once one is chosen with the arrow keys.
                    if ( editor.wprmSuggestKeyDown && editor.wprmSuggestKeyDown( event ) ) {
                        return;
                    }

                    // Prevent ENTER key in singleLine mode.
                    if ( props.singleLine && isHotkey( 'enter', event ) ) {
                        event.preventDefault();
                        return;
                    }

                    if ( handleWriteFlowKey( event ) ) {
                        return;
                    }

                    // Special handling of inline ingredients (contentEditable false hides cursor).
                    if ( ! [ 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Meta', 'Alt', 'Control', 'Shift', 'Escape' ].includes( event.key ) ) {
                        const { selection } = editor;
                        const isCollapsed = selection && Range.isCollapsed(selection);

                        // Only when collapsed (otherwise issues when using CTRL-V with ingredient inside, for example).
                        if ( isCollapsed ) {
                            const [block] = Editor.nodes(editor, { match: n => n.type === 'ingredient' });
                            if ( block ) {
                                // Backspace or delete converts to regular text.
                                if ( [ 'Backspace', 'Delete' ].includes( event.key ) ) {
                                    Transforms.unwrapNodes(editor, { match: n => n.type === 'ingredient' });

                                    event.preventDefault();
                                    return;
                                }

                                // Move selection after ingredient and insert there.
                                const afterIngredient = {
                                    path: Path.next( block[1] ),
                                    offset: 0,
                                };

                                // Check if next path exists.
                                if ( Node.has( editor, afterIngredient.path ) ) {
                                    Transforms.select(editor, afterIngredient );
                                    
                                    // Simulate text added.
                                    const keyText = event.key;
                                    if ( 1 === keyText.length ) {
                                        Transforms.insertText( editor, keyText );
                                    }
                                } else {
                                    // Insert new text node if it doesn't exist.
                                    const keyText = event.key;
                                    if ( 1 === keyText.length ) {
                                        Transforms.insertNodes(
                                            editor,
                                            { text: keyText },
                                            { at: afterIngredient.path }
                                        );
                                        
                                        // Move cursor to end of inserted text.
                                        Transforms.select(editor, {
                                            path: afterIngredient.path,
                                            offset: 1
                                        });
                                    }
                                }

                                event.preventDefault();
                                return;
                            }
                        }
                    }

                    // Check for mark shortcodes.
                    for (const hotkey in HOTKEYS) {
                        if ( isHotkey(hotkey, event) ) {
                            event.preventDefault()
                            const mark = HOTKEYS[hotkey]
                            toggleMark(editor, mark)
                        }
                    }

                    // Pass along key down.
                    if ( props.onKeyDown ) {
                        props.onKeyDown( event );
                    }
                }}
                tabIndex={ 0 }
            />
        </Slate>
    );
}, (prevProps, nextProps) => {
    // Re-render when text or callbacks change.
    return prevProps.value === nextProps.value
        && prevProps.onChange === nextProps.onChange
        && prevProps.onEnterAtEmptyEnd === nextProps.onEnterAtEmptyEnd
        && prevProps.onBackspaceWhenEmpty === nextProps.onBackspaceWhenEmpty
        && prevProps.onArrowUpAtFirstLine === nextProps.onArrowUpAtFirstLine
        && prevProps.onArrowDownAtLastLine === nextProps.onArrowDownAtLastLine
        && prevProps.onPasteParagraphs === nextProps.onPasteParagraphs
        && prevProps.suggestionLanguage === nextProps.suggestionLanguage
        && prevProps.suggestionQuantity === nextProps.suggestionQuantity;
});

const withLinks = editor => {
    const { isInline } = editor;

    editor.isInline = element => {
        return INLINE_BLOCKS.includes( element.type ) ? true : isInline( element );
    }
  
    return editor;
}

const withHtml = ( editor, getProps ) => {
    const { insertData } = editor

    editor.insertData = data => {
        const props = getProps();
        const html = data.getData('text/html');
        let pastedBlocks;

        if ( html ) {
            const parsed = new DOMParser().parseFromString(html, 'text/html');
            let fragment = deserialize( parsed.body, props.singleLine );

            if ( props.normalizePastedSpaces ) {
                fragment = normalizeNbspInFragment( fragment, node => editor.isInline( node ) );
            }

            pastedBlocks = fragment.filter( ( node ) => SlateElement.isElement( node ) && '' !== Node.string( node ).trim() ).length;
            Transforms.insertFragment( editor, fragment );
        } else {
            const text = `${ data.getData( 'text/plain' ) }`;
            // Slate turns line breaks into separate paragraphs. A single-line value has no
            // paragraph wrapper, so keep the words together before Slate inserts the text.
            const plain = props.singleLine ? text.replace( /[\r\n]+/g, ' ' ) : text;
            const normalized = props.normalizePastedSpaces ? normalizeNbspSeparators( plain ) : plain;
            pastedBlocks = text.split( /\r\n|\r|\n/ ).filter( ( line ) => '' !== line.trim() ).length;

            if ( normalized !== text ) {
                // Same order as Slate's default insertData, with the normalized plain text.
                if ( ! editor.insertFragmentData( data ) ) {
                    editor.insertTextData( { getData: type => 'text/plain' === type ? normalized : '' } );
                }
            } else {
                insertData( data );
            }
        }

        // Several paragraphs pasted into a step: the step may offer to split them (plan 10.3).
        if ( props.onPasteParagraphs && 1 < pastedBlocks ) {
            const blocks = editor.children
                .map( ( node ) => ( { text: Node.string( node ), heading: `${ node.type || '' }`.startsWith( 'heading-' ) } ) )
                .filter( ( block ) => '' !== block.text.trim() );

            if ( 1 < blocks.length ) {
                setTimeout( () => getProps().onPasteParagraphs( blocks ) );
            }
        }
    }

    return editor;
}

/**
 * Whether a block has no text and no inline elements.
 */
const isBlockEmpty = ( editor, block ) => !! block && Editor.isEmpty( editor, block );

/**
 * Whether the editor has nothing in it: one empty paragraph.
 */
const isEditorEmpty = ( editor ) => 1 === editor.children.length && isBlockEmpty( editor, editor.children[0] );

/**
 * Put the cursor at the end when there is none, so inserting has a place to go.
 */
const ensureSelection = ( editor ) => {
    if ( ! editor.selection ) {
        Transforms.select( editor, Editor.end( editor, [] ) );
    }
};

/**
 * The screen rectangle of a collapsed DOM range, or null when the browser has none for it.
 */
const getRangeRect = ( range ) => {
    const rects = range.getClientRects();
    let rect = rects.length ? rects[0] : range.getBoundingClientRect();

    if ( ( ! rect || ( ! rect.height && ! rect.width && ! rect.top ) ) && range.startContainer ) {
        // An empty line has no text to measure; its element does.
        const element = 1 === range.startContainer.nodeType ? range.startContainer : range.startContainer.parentElement;
        rect = element ? element.getBoundingClientRect() : null;
    }

    return rect && rect.height ? rect : null;
};

/**
 * Whether the cursor is on the first or last visual line of the editor, wrapped lines
 * included. Measured from the DOM; falls back to the first or last block.
 *
 * @param {Object} editor
 * @param {string} edge   'first' or 'last'.
 * @return {bool}
 */
const isOnEdgeLine = ( editor, edge ) => {
    const { selection } = editor;
    const edgePoint = 'first' === edge ? Editor.start( editor, [] ) : Editor.end( editor, [] );

    try {
        // The browser's selection: Slate catches up with arrow keys and clicks only on its
        // throttled selectionchange, so its own can still be where the cursor was before.
        const domSelection = ReactEditor.findDocumentOrShadowRoot( editor ).getSelection();
        if ( domSelection && domSelection.rangeCount && ! domSelection.isCollapsed ) {
            return false;
        }

        const caretRange = domSelection && domSelection.rangeCount ? domSelection.getRangeAt( 0 ) : ReactEditor.toDOMRange( editor, selection );
        const caret = getRangeRect( caretRange );
        const edgeRect = getRangeRect( ReactEditor.toDOMRange( editor, { anchor: edgePoint, focus: edgePoint } ) );

        if ( caret && edgeRect ) {
            return Math.abs( ( caret.top + caret.bottom ) / 2 - ( edgeRect.top + edgeRect.bottom ) / 2 ) < Math.max( caret.height, edgeRect.height ) / 2;
        }
    } catch ( e ) {
        // Not rendered yet: use the blocks below.
    }

    const blockIndex = selection.anchor.path[0];
    return 'first' === edge ? 0 === blockIndex : editor.children.length - 1 === blockIndex;
};

const getValueFromHtml = ( htmlString ) => {
    // Remove comments from HTML string.
    htmlString = htmlString.replace(/<!--[\s\S]*?-->/g, '');

    // Convert temperature shortcode to its own element.
    const regex = /\[wprm-temperature(\s.*?)]/gm;

    let m;
    while ((m = regex.exec(htmlString)) !== null) {
        let attrMatch;

        attrMatch = new RegExp(' value=\\"(.*?)"', 'gm').exec( m[1] );
        const value = attrMatch ? attrMatch[1] : '';

        attrMatch = new RegExp(' unit=\\"(.*?)"', 'gm').exec( m[1] );
        const unit = attrMatch ? attrMatch[1] : '';

        attrMatch = new RegExp(' icon=\\"(.*?)"', 'gm').exec( m[1] );
        const icon = attrMatch ? attrMatch[1] : '';

        attrMatch = new RegExp(' help=\\"(.*?)"', 'gm').exec( m[1] );
        const help = attrMatch ? attrMatch[1] : '';

        const node = `<wprm-temperature unit="${ unit }" icon="${ icon }" help="${ help }">${ value }</wprm-temperature>`;
        
        htmlString = htmlString.replace( m[0], node );
    }

    // Convert ingredient shortcode to its own element.
    const inlineRegex = /\[wprm-ingredient(\s.*?)]/gm;

    m = null;
    while ((m = inlineRegex.exec(htmlString)) !== null) {
        let attrMatch;

        attrMatch = new RegExp(' uid=\\"(.*?)"', 'gm').exec( m[1] );
        const uid = attrMatch ? attrMatch[1] : '';

        attrMatch = new RegExp(' removed=\\"(.*?)"', 'gm').exec( m[1] );
        const removed = attrMatch && '1' === attrMatch[1] ? true : false;

        attrMatch = new RegExp(' text=\\"(.*?)"', 'gm').exec( m[1] );
        const text = attrMatch ? attrMatch[1] : '';

        const node = `<wprm-ingredient uid="${ uid }" removed="${ removed ? '1': '0' }">${ text }</wprm-ingredient>`;
        
        htmlString = htmlString.replace( m[0], node );
    }

    // Prevent DOM parser from breaking wprm-code.
    const codeRegex = /<wprm-code>(.+?)<\/wprm-code>/gm;

    while ((m = codeRegex.exec(htmlString)) !== null) {
        if (m.index === codeRegex.lastIndex) {
            codeRegex.lastIndex++;
        }
        
        let code = m[1];
        code = code.replace( /</gm, '&lt;' );

        htmlString = htmlString.replace( m[0], `<wprm-code>${ code }</wprm-code>` );
    }

    // Deserialize HTML string.
    const document = new DOMParser().parseFromString( htmlString, 'text/html' );
    const deserialized = deserialize( document.body );

    // Make sure top level blocks are paragraphs.
    for ( let i = 0; i < deserialized.length; i++ ) {
        const block = deserialized[i];
        if ( block.hasOwnProperty( 'text' ) ) {
            deserialized[i] = {
                type: 'paragraph',
                children: [block],
            };
        }
    }

    return deserialized;
}
  
const toggleMark = (editor, format) => {
    const isActive = isMarkActive(editor, format)
  
    if (isActive) {
      Editor.removeMark(editor, format)
    } else {
      Editor.addMark(editor, format, true)
    }
}
  
const isMarkActive = (editor, format) => {
    const marks = Editor.marks(editor)
    return marks ? marks[format] === true : false
}

// Wrapper to avoid changing export type if other files expect a component.
// React.memo returns a component, so this is fine.
export default RichEditor;
