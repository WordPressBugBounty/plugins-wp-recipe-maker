import React, { Fragment, useContext, useEffect, useRef, useSyncExternalStore } from 'react';

import '../../../../css/admin/modal/recipe/fields/notes.scss';

import { __wprm } from 'Shared/Translations';
import FieldContainer from '../../fields/FieldContainer';
import FieldNotes from '../../fields/FieldNotes';
import FieldTinymce from '../../fields/FieldTinymce';
import { NotesSnippets, useSnippets } from '../snippets';
import { useTipStyleDialog } from '../tip-style';
import { getTipDefaults, getTipLabel } from '../tips';
import { focusTrigger } from '../shell/layers';
import { EditSessionContext } from '../editing/flush';

const cleanUpShortcodeAttribute = (value) => {
    value = value.replace(/"/gm, '%22');
    value = value.replace(/\[/gm, '%5B');
    value = value.replace(/\]/gm, '%5D');
    value = value.replace(/\r?\n|\r/gm, '%0A');
    return value;
}

/**
 * A tip's label as the value of the shortcode's label attribute, percent-encoded where the
 * shortcode parser, kses or the editors could change it: %, quotes, brackets, < > &, the
 * backslash (the parser runs stripcslashes()) and the equals sign. The shortcode decodes it
 * once (WPRM_Tip::decode_label_attribute()), so it goes into the editor's HTML and its Text
 * tab alike and comes back as typed.
 *
 * @param {string} label Label, as getTipLabel() gives it.
 * @return {string} Attribute value.
 */
const encodeLabelAttribute = ( label ) => getTipLabel( label )
    .replace( /[%"'\[\]<>&\\=]/g, ( character ) => `%${ character.charCodeAt( 0 ).toString( 16 ).toUpperCase() }` );

/**
 * The shortcode of a tip from its dialog. Every option chosen in the dialog is written, also
 * one that equals a default: in Notes a tip without an option takes the Notes block's
 * setting (WPRM_SC_Tip), so leaving out a style the user picked could change it. Options
 * left at their default ('') are left out.
 *
 * @param {Object} tipStyle What the dialog saves: tip_style, tip_icon, tip_accent, tip_text_color, tip_label and tip_text.
 * @return {string} Shortcode, or '' without text.
 */
const getTipShortcode = (tipStyle) => {
    const text = tipStyle && tipStyle.tip_text ? tipStyle.tip_text.trim() : '';

    if ( ! text ) {
        return '';
    }

    const atts = [];
    [
        [ 'style', 'tip_style' ],
        [ 'icon', 'tip_icon' ],
        [ 'accent', 'tip_accent' ],
        [ 'text_color', 'tip_text_color' ],
    ].forEach( ( [ attribute, key ] ) => {
        const value = tipStyle[ key ] ? `${ tipStyle[ key ] }`.trim() : '';

        if ( value ) {
            atts.push( `${ attribute }="${ cleanUpShortcodeAttribute( value ) }"` );
        }
    } );

    const label = tipStyle.tip_label ? encodeLabelAttribute( tipStyle.tip_label ) : '';
    if ( label ) {
        atts.push( `label="${ label }"` );
    }

    let shortcode = '[wprm-tip';
    if ( atts.length ) {
        shortcode += ` ${ atts.join( ' ' ) }`;
    }
    shortcode += `]${ text }[/wprm-tip]`;

    return shortcode;
}

// Whether Notes use the WordPress editor (a setting, for at least one release) instead of
// the editor's own (docs/plans/archive/20.0.0-recipe-modal.md, section 20, item 27).
export const usesWordPressEditor = () => 'undefined' !== typeof wprm_admin
    && wprm_admin.settings
    && 'wordpress' === wprm_admin.settings.recipe_modal_notes_editor
    && !! document.getElementById( 'wprm-admin-modal-notes-placeholder' );

/**
 * What the section's header and its content share: whether the notes show as HTML, and the
 * editor that is open, for "Insert tip". One Notes section is open at a time.
 */
const notesState = {
    html: false,
    editor: null,
    listeners: new Set(),
    setHtml( html ) {
        notesState.html = html;
        notesState.listeners.forEach( ( listener ) => listener() );
    },
    subscribe( listener ) {
        notesState.listeners.add( listener );
        return () => notesState.listeners.delete( listener );
    },
};
const useNotesHtml = () => useSyncExternalStore( notesState.subscribe, () => notesState.html );

// The notes as HTML: the whole field as text, for what the editor has no button for.
const NotesSource = ( props ) => {
    const textarea = useRef( null );

    useEffect( () => {
        notesState.editor = {
            insertContent: ( text ) => {
                const field = textarea.current;
                const value = field.value || '';
                const start = 'number' === typeof field.selectionStart ? field.selectionStart : value.length;
                const end = 'number' === typeof field.selectionEnd ? field.selectionEnd : value.length;

                props.onChange( `${ value.slice( 0, start ) }${ text }${ value.slice( end ) }` );
                field.focus();
                window.requestAnimationFrame( () => field.setSelectionRange( start + text.length, start + text.length ) );
            },
            getSelectionHtml: () => {
                const field = textarea.current;
                return field && 'number' === typeof field.selectionStart ? ( field.value || '' ).slice( field.selectionStart, field.selectionEnd ) : '';
            },
        };
        props.onReady( notesState.editor );

        return () => {
            notesState.editor = null;
            props.onReady( false );
        };
    }, [] );

    return (
        <textarea
            ref={ textarea }
            className="wprm-admin-modal-field-notes-source"
            aria-label={ __wprm( 'Recipe notes as HTML' ) }
            spellCheck={ false }
            rows={ Math.min( 24, Math.max( 8, `${ props.value || '' }`.split( '\n' ).length + 2 ) ) }
            value={ props.value || '' }
            onChange={ ( e ) => props.onChange( e.target.value ) }
            onBlur={ ( e ) => props.onBlur( e.target.value ) }
        />
    );
};

/**
 * The tip's dialog for inserting a tip into an editor that takes notes: the recipe's Notes,
 * or a custom field that is written like them. Open it with useTipStyleDialog().
 *
 * @param {Function} getEditor   Returns the editor to insert into once the tip is chosen.
 * @param {Object}   tipDefaults What the tip's default options are on the recipe card
 *                               (recipe/tips.js getTipDefaults): the Notes block's for the
 *                               recipe's notes. Left out for a custom field, which shows a
 *                               tip with the plugin's own defaults.
 * @return {Object} Props of the tip's dialog.
 */
export const insertTipOptions = ( getEditor, tipDefaults ) => ( {
    insert: true,
    tip_defaults: tipDefaults,
    onSave: ( tipStyle ) => {
        const editor = getEditor();
        const shortcode = getTipShortcode( tipStyle );

        if ( ! editor || ! shortcode ) {
            return;
        }

        // A tip is a block: in the editor's own it gets a paragraph of its own. The shortcode is
        // text, not HTML: the WordPress editor takes it as text (FieldTinymce.insertText()),
        // and "Edit as HTML" as typed.
        if ( editor.insertBlock ) {
            editor.insertBlock( `<p>${ shortcode.replace( /&/g, '&amp;' ).replace( /</g, '&lt;' ).replace( />/g, '&gt;' ) }</p>` );
        } else if ( editor.insertText ) {
            editor.insertText( shortcode );
        } else {
            editor.insertContent( shortcode );
        }
    },
} );

// The open Notes editor, for "Insert tip" in the header of Notes and "/tip" in its editor.
const getNotesEditor = () => notesState.editor;

/**
 * The links in the header of Notes: "Insert tip", "Edit as HTML" and Snippets.
 *
 * @param {Object}   props
 * @param {Function} props.openSecondaryModal Passed inside the recipe editor, where the tip's dialog can open.
 * @param {string}   props.recipeType         Type of the recipe, for the defaults of a tip in its notes.
 */
export const NotesHeaderActions = ( props ) => {
    const html = useNotesHtml();
    const [ openTipDialog, tipDialog ] = useTipStyleDialog();
    const editSession = useContext( EditSessionContext );

    // A block source still open with changes goes in first, so the HTML shows it.
    const onToggleHtml = () => {
        if ( editSession ) {
            editSession.flush( { commitDrafts: true } );
        }
        notesState.setHtml( ! html );
    };

    const onInsertTip = ( e ) => {
        focusTrigger( e );
        openTipDialog( insertTipOptions( getNotesEditor, getTipDefaults( props.recipeType, 'notes' ) ), e.currentTarget );
    };

    return (
        <Fragment>
            {
                props.openSecondaryModal
                &&
                <button type="button" className="button-link wprm-recipe-editor-header-link" onClick={ onInsertTip }>{ __wprm( 'Insert tip' ) }</button>
            }
            {
                // The WordPress editor has its own Text tab.
                ! usesWordPressEditor()
                &&
                <button type="button" className="button-link wprm-recipe-editor-header-link" aria-pressed={ html } onClick={ onToggleHtml }>
                    { html ? __wprm( 'Back to the editor' ) : __wprm( 'Edit as HTML' ) }
                </button>
            }
            <NotesSnippets />
            { tipDialog }
        </Fragment>
    );
};

const RecipeNotes = (props) => {
    const snippets = useSnippets();
    const html = useNotesHtml();
    const [ openTipDialog, tipDialog ] = useTipStyleDialog();

    // Every recipe starts in the editor.
    useEffect( () => () => {
        notesState.html = false;
        notesState.editor = null;
    }, [] );

    const onReady = ( editor ) => {
        notesState.editor = editor || null;
        if ( snippets ) { snippets.notesEditor.current = editor; }
    };
    const onChange = ( notes ) => {
        props.onRecipeChange( { notes }, {
            historyMode: 'debounced',
            historyKey: 'notes:content',
        } );
    };
    const onBlur = ( notes ) => {
        props.onRecipeChange( { notes }, {
            historyMode: 'debounced',
            historyBoundary: true,
            historyKey: 'notes:content',
        } );
    };

    let field;
    if ( usesWordPressEditor() ) {
        field = <FieldTinymce id="recipe-notes" value={ props.notes } onReady={ onReady } onChange={ onChange } onBlur={ onBlur } />;
    } else if ( html ) {
        // The section's name says what this is.
        return <NotesSource value={ props.notes } onReady={ onReady } onChange={ onChange } onBlur={ onBlur } />;
    } else {
        // "/tip" opens the tip's dialog from the editor, which has focus.
        return (
            <Fragment>
                <FieldNotes
                    aria-label={ __wprm( 'Recipe Notes' ) }
                    value={ props.notes }
                    onReady={ onReady }
                    onChange={ onChange }
                    onBlur={ onBlur }
                    onInsertTip={ props.openSecondaryModal ? () => openTipDialog( insertTipOptions( getNotesEditor, getTipDefaults( props.recipeType, 'notes' ) ) ) : undefined }
                    placeholder={ __wprm( 'Tips, substitutions, how to store it…' ) }
                />
                { tipDialog }
            </Fragment>
        );
    }

    return (
        <FieldContainer label={ __wprm( 'Recipe Notes' ) }>
            { field }
        </FieldContainer>
    );
}
export default RecipeNotes;
