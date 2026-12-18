import { Editor, Node, Path, Range, Transforms } from 'slate';
import { ReactEditor } from 'slate-react';

import { deserialize, serialize } from './html';

import { __wprm } from 'Shared/Translations';
import { promptDialog } from 'Modal/general/Dialog';

/**
 * What the rich text toolbar inserts, for the toolbar and the "/" menu alike
 * (docs/plans/archive/20.0.0-recipe-modal-phase-1.md, section 3.10).
 */

/**
 * Put text before and after the selection, or insert both with the cursor in between.
 *
 * @param {Object} editor Slate editor.
 * @param {string} before Like "[timer minutes=0]".
 * @param {string} after  Like "[/timer]".
 */
export const wrapSelection = ( editor, before = '', after = '' ) => {
    const { selection } = editor;
    const isCollapsed = ! selection || Range.isCollapsed( selection );

    if ( isCollapsed ) {
        editor.insertText( `${ before }${ after }` );
        Transforms.move( editor, { distance: after.length, reverse: true } );
        return;
    }

    let [ start, end ] = Range.edges( selection );

    // In the same text, the end moves by what goes before.
    if ( JSON.stringify( start.path ) === JSON.stringify( end.path ) ) {
        end = {
            ...end,
            offset: end.offset + before.length,
        };
    }

    Transforms.insertText( editor, before, { at: start } );
    Transforms.insertText( editor, after, { at: end } );
    Transforms.collapse( editor, { edge: 'end' } );
};

export const insertCharacter = ( editor, character ) => {
    Editor.insertText( editor, character );
};

/**
 * Add a link, HTML or shortcode, or temperature at the selection, asking for its value.
 *
 * @param {Object} editor Slate editor.
 * @param {string} type   'link', 'code' or 'temperature'.
 * @return {Promise} Resolves once inserted or cancelled.
 */
export const addInline = async ( editor, type ) => {
    const { selection } = editor;
    let promptSelection = selection;
    let isCollapsed = ! selection || Range.isCollapsed( selection );

    let prompt = true;
    if ( 'link' === type ) {
        prompt = await promptDialog( { label: __wprm( 'Enter the URL of the link:' ), value: '' } );
    }
    if ( 'code' === type && isCollapsed ) {
        prompt = await promptDialog( { label: __wprm( 'HTML or Shortcode:' ), value: '' } );
    }
    if ( 'temperature' === type ) {
        if ( ! isCollapsed ) {
            Transforms.collapse( editor, { edge: 'end' } );
            isCollapsed = true;
        }
        promptSelection = editor.selection;
        prompt = await promptDialog( { label: __wprm( 'Temperature value (e.g. 350):' ), value: '' } );
    }

    // Dialog focus restoration can move Slate's selection; restore the saved range.
    if ( promptSelection ) {
        Transforms.select( editor, promptSelection );
    }

    if ( ! prompt ) {
        return;
    }

    let node = {
        type,
        children: isCollapsed ? [ { text: '' } ] : [],
    };

    switch ( type ) {
        case 'link':
            node.url = prompt;
            if ( isCollapsed ) {
                node.children = [ { text: prompt } ];
            }
            break;
        case 'code':
            if ( isCollapsed ) {
                node.children = [ { text: prompt } ];
            }
            break;
        case 'temperature':
            node.icon = '';
            node.unit = wprm_admin.temperature.default_unit;
            node.help = '';
            node.children = [ { text: prompt } ];
            break;
        default:
            if ( isCollapsed ) {
                node.children = [ { text: type } ];
            }
    }

    if ( isCollapsed ) {
        Transforms.insertNodes( editor, node );
    } else {
        Transforms.wrapNodes( editor, node, { split: true } );
        Transforms.collapse( editor, { edge: 'end' } );
    }
};

/**
 * Add an Easy Affiliate Links link at the selection.
 *
 * @param {Object} editor Slate editor.
 */
export const addAffiliateLink = ( editor ) => {
    const { selection } = editor;
    const isCollapsed = ! selection || Range.isCollapsed( selection );

    let selectedText = '';
    if ( ! isCollapsed && window.getSelection ) {
        selectedText = window.getSelection().toString();
    }

    EAFL_Modal.open( 'insert', {
        insertCallback: ( link, text ) => {
            if ( ! text ) {
                text = 'affiliate link';
            }

            const node = {
                type: 'affiliate-link',
                children: isCollapsed ? [ { text } ] : [],
                url: link.url,
                id: link.id,
            };

            if ( isCollapsed ) {
                if ( selection ) {
                    Transforms.select( editor, selection );
                }
                Transforms.insertNodes( editor, node );
            } else {
                Transforms.select( editor, selection );
                Transforms.wrapNodes( editor, node, { split: true } );
                Transforms.collapse( editor, { edge: 'end' } );
            }
        },
        selectedText,
    } );
};

/**
 * Reference an ingredient inline, as the Inline ingredients view does.
 *
 * @param {Object} editor Slate editor.
 * @param {string} uid    Ingredient uid, or "uid:splitId" for a split.
 * @param {string} text   What the reference shows.
 */
export const insertIngredientReference = ( editor, uid, text ) => {
    Transforms.insertNodes( editor, {
        type: 'ingredient',
        uid,
        children: [ { text } ],
    } );
};

/**
 * Puts a cursor that is inside an inline ingredient right after it, so text that is
 * inserted next doesn't become part of the ingredient. Typing does this by itself
 * (RichEditor.js, onKeyDown).
 *
 * @param {Object} editor Slate editor.
 */
export const moveAfterIngredient = ( editor ) => {
    const [ entry ] = editor.selection ? Editor.nodes( editor, { match: ( node ) => 'ingredient' === node.type } ) : [];

    if ( entry ) {
        const after = Path.next( entry[ 1 ] );

        if ( Node.has( editor, after ) ) {
            Transforms.select( editor, Editor.start( editor, after ) );
        }
    }
};

// The toolbar's special characters, with names to find them by.
export const SPECIAL_CHARACTERS = [
    { character: '½', name: 'one half' },
    { character: '⅓', name: 'one third' },
    { character: '⅔', name: 'two thirds' },
    { character: '¼', name: 'one quarter' },
    { character: '¾', name: 'three quarters' },
    { character: '⅕', name: 'one fifth' },
    { character: '⅖', name: 'two fifths' },
    { character: '⅗', name: 'three fifths' },
    { character: '⅘', name: 'four fifths' },
    { character: '⅙', name: 'one sixth' },
    { character: '⅚', name: 'five sixths' },
    { character: '⅐', name: 'one seventh' },
    { character: '⅛', name: 'one eighth' },
    { character: '⅜', name: 'three eighths' },
    { character: '⅝', name: 'five eighths' },
    { character: '⅞', name: 'seven eighths' },
    { character: '°', name: 'degree' },
    { character: '℉', name: 'degree fahrenheit' },
    { character: '℃', name: 'degree celsius' },
    { character: 'Ø', name: 'diameter' },
    { character: '×', name: 'times' },
];

/** Shared editor interface actions, also used by snippet commands and the toolbar. */
export const getSelectionHtml = ( editor ) => {
    // Slate delays selectionchange handling. A toolbar click immediately after Shift+arrow
    // or Select All must use the selection the user can see right now.
    let selection = editor.selection;
    const domSelection = window.getSelection();
    const element = ReactEditor.toDOMNode( editor, editor );
    if ( domSelection && element.contains( domSelection.anchorNode ) && element.contains( domSelection.focusNode ) ) {
        selection = ReactEditor.toSlateRange( editor, domSelection, { exactMatch: false, suppressThrow: true } ) || selection;
    }
    return ! selection || Range.isCollapsed( selection ) ? '' : serialize( { children: Editor.fragment( editor, selection ) } );
};

export const insertHtml = ( editor, html, singleLine = false ) => {
    if ( ! editor.selection ) { Transforms.select( editor, Editor.end( editor, [] ) ); }
    const parsed = new DOMParser().parseFromString( html, 'text/html' );
    Transforms.insertFragment( editor, deserialize( parsed.body, singleLine ) );
};
