/**
 * How the Notes editor behaves (docs/plans/archive/20.0.0-recipe-modal.md, section 20, item 27):
 * flat lists, HTML blocks that can't be typed in, line breaks, and paste.
 */
import { Editor, Element as SlateElement, Node, Path, Point, Range, Transforms } from 'slate';
import { ReactEditor } from 'slate-react';

import { cleanPastedHtml, deserializeNotes, emptyParagraph, htmlBlock } from './parse';
import { serializeNotes } from './notes-html';

const LISTS = [ 'bulleted-list', 'numbered-list' ];
const INLINES = [ 'link', 'affiliate-link' ];

const isList = ( node ) => SlateElement.isElement( node ) && LISTS.includes( node.type );
const isType = ( type ) => ( node ) => SlateElement.isElement( node ) && type === node.type;

// The block the cursor is in: a paragraph, heading, list item or HTML block.
const getBlock = ( editor, at = editor.selection ) => ( at
    ? Editor.above( editor, { at, match: ( node ) => SlateElement.isElement( node ) && Editor.isBlock( editor, node ) && ! isList( node ), mode: 'lowest' } )
    : undefined );

/**
 * Take over the selection the browser shows. The editor follows it a moment later by
 * itself; a button pressed right after selecting with the keyboard must not act on where
 * the cursor was before. Only for buttons: while the editor is changing its text, what the
 * browser shows is behind.
 *
 * @param {Object} editor Editor.
 */
export const syncSelection = ( editor ) => {
    try {
        const root = ReactEditor.findDocumentOrShadowRoot( editor );
        const domSelection = root.getSelection ? root.getSelection() : null;

        if ( ! domSelection || ! domSelection.rangeCount || ! ReactEditor.hasDOMNode( editor, domSelection.anchorNode ) || ! ReactEditor.hasDOMNode( editor, domSelection.focusNode ) ) {
            return;
        }

        const range = ReactEditor.toSlateRange( editor, domSelection, { exactMatch: false, suppressThrow: true } );

        if ( range && ( ! editor.selection || ! Range.equals( range, editor.selection ) ) ) {
            Transforms.select( editor, range );
        }
    } catch ( e ) {
        // Without a usable selection the editor's own stands.
    }
};

/**
 * Whether the cursor is in a list of a type.
 *
 * @param {Object} editor Editor.
 * @param {string} type   'bulleted-list' or 'numbered-list'.
 * @return {boolean}
 */
export const isListActive = ( editor, type ) => {
    if ( ! editor.selection ) {
        return false;
    }

    const [ match ] = Editor.nodes( editor, { at: Editor.unhangRange( editor, editor.selection ), match: isType( type ) } );

    return !! match;
};

// List items in the selection become paragraphs, out of their list.
const unwrapItems = ( editor ) => {
    Editor.withoutNormalizing( editor, () => {
        Transforms.setNodes( editor, { type: 'paragraph' }, { match: isType( 'list-item' ) } );
        Transforms.liftNodes( editor, {
            match: ( node, path ) => SlateElement.isElement( node ) && 'paragraph' === node.type && 2 === path.length,
        } );
    } );
};

/**
 * Make the selected lines a list, another kind of list, or lines again.
 *
 * @param {Object} editor Editor.
 * @param {string} type   'bulleted-list' or 'numbered-list'.
 */
export const toggleList = ( editor, type ) => {
    if ( ! editor.selection ) {
        Transforms.select( editor, Editor.end( editor, [] ) );
    }

    const other = LISTS.find( ( list ) => list !== type );
    const [ start, end ] = Range.edges( Editor.unhangRange( editor, editor.selection ) );
    const selected = editor.children.slice( start.path[ 0 ], end.path[ 0 ] + 1 ).filter( ( node ) => 'html' !== node.type );

    // Lines again only when everything selected is this kind of list already.
    const allThisList = 0 < selected.length && selected.every( ( node ) => type === node.type );

    Editor.withoutNormalizing( editor, () => {
        if ( allThisList ) {
            unwrapItems( editor );
            return;
        }

        Transforms.setNodes( editor, { type }, { match: isType( other ) } );

        // Paragraphs and headings become items; HTML blocks stay what they are.
        const isLine = ( node, path ) => 1 === path.length && SlateElement.isElement( node ) && 'html' !== node.type && ! isList( node );
        const [ line ] = Editor.nodes( editor, { match: isLine } );

        if ( line ) {
            Transforms.setNodes( editor, { type: 'list-item' }, { match: isLine } );
            Transforms.unsetNodes( editor, 'level', { match: isType( 'list-item' ) } );
            Transforms.wrapNodes( editor, { type, children: [] }, { match: ( node, path ) => 1 === path.length && isType( 'list-item' )( node ) } );
        }
    } );
};

/**
 * Add an HTML block after the block the cursor is in, or in its place when that is empty.
 *
 * @param {Object} editor Editor.
 * @param {string} html   HTML of the block.
 * @param {Object} range  Optional. Where it goes instead of the cursor.
 */
export const insertHtmlBlock = ( editor, html, range ) => {
    insertBlocks( editor, [ htmlBlock( html ) ], range );
};

/**
 * Add blocks after the top-level block the cursor is in, or in its place when that is an
 * empty line. The cursor goes to the end of what was added, on a line of its own after an
 * HTML block.
 *
 * One edit: nothing is selected first, so Undo takes the blocks back in one step.
 *
 * @param {Object} editor Editor.
 * @param {Array}  blocks Blocks.
 * @param {Object} range  Optional. Where they go instead of the cursor; the end of the notes
 *                        without either.
 */
export const insertBlocks = ( editor, blocks, range ) => {
    if ( ! blocks.length ) {
        return;
    }

    const index = getInsertIndex( editor, range );
    const current = editor.children[ index ];
    const replace = current && 'paragraph' === current.type && Editor.isEmpty( editor, current );
    const at = [ replace ? index : index + 1 ];
    const added = 'html' === blocks[ blocks.length - 1 ].type ? [ ...blocks, emptyParagraph() ] : blocks;

    Editor.withoutNormalizing( editor, () => {
        if ( replace ) {
            Transforms.removeNodes( editor, { at: [ index ] } );
        }
        Transforms.insertNodes( editor, added, { at } );
    } );

    Transforms.select( editor, Editor.end( editor, [ at[ 0 ] + added.length - 1 ] ) );
};

/**
 * The top-level block that blocks added at a range go after (insertBlocks()): the one the
 * range ends in, or the last one.
 *
 * @param {Object} editor Editor.
 * @param {Object} range  Optional. The range; the cursor without one.
 * @return {number} Index of the block.
 */
export const getInsertIndex = ( editor, range = editor.selection ) => {
    const last = Math.max( 0, editor.children.length - 1 );

    return range ? Math.min( last, Range.end( range ).path[ 0 ] ) : last;
};

/**
 * The first point to type at from a top-level block on: HTML blocks can't be typed in, so
 * those are passed. The notes always end with a line to type on (normalizeNode()).
 *
 * @param {Object} editor Editor.
 * @param {number} index  Index of the first top-level block to look at.
 * @return {Object} Point.
 */
export const getTextPointFrom = ( editor, index ) => {
    for ( let at = Math.max( 0, index ); at < editor.children.length; at++ ) {
        if ( 'html' !== editor.children[ at ].type ) {
            return Editor.start( editor, [ at ] );
        }
    }

    return Editor.end( editor, [] );
};

/**
 * Notes HTML at the cursor: one line of text goes into the line, anything more becomes
 * blocks after it.
 *
 * @param {Object} editor Editor.
 * @param {string} html   Notes HTML, like a snippet.
 */
export const insertNotesHtml = ( editor, html ) => {
    const blocks = deserializeNotes( html, false );

    if ( ! editor.selection ) {
        Transforms.select( editor, Editor.end( editor, [] ) );
    }

    const block = getBlock( editor );
    if ( 1 === blocks.length && 'paragraph' === blocks[ 0 ].type && block && 'html' !== block[ 0 ].type ) {
        Transforms.insertFragment( editor, blocks[ 0 ].children );
        return;
    }

    insertBlocks( editor, blocks );
};

/**
 * The selection as notes HTML, '' without one.
 *
 * @param {Object} editor Editor.
 * @return {string}
 */
export const getSelectionNotesHtml = ( editor ) => {
    if ( ! editor.selection || Range.isCollapsed( editor.selection ) ) {
        return '';
    }

    const fragment = Editor.fragment( editor, editor.selection );

    // A selection inside one line is that text, not a paragraph.
    if ( 1 === fragment.length && 'paragraph' === fragment[ 0 ].type ) {
        return serializeNotes( fragment ).replace( /^<p>([\s\S]*)<\/p>$/, '$1' );
    }

    return serializeNotes( fragment );
};

/**
 * Give an editor the behaviour of Notes.
 *
 * @param {Object} editor Slate editor.
 * @return {Object} The editor.
 */
const withNotes = ( editor ) => {
    const { deleteBackward, insertBreak, insertData, insertText, isInline, isVoid, normalizeNode, setFragmentData } = editor;

    // Copy and cut take what the page shows between the selected lines. An open composer of a
    // new HTML block (blocks.js) sits there without being part of the notes: leave it out.
    editor.setFragmentData = ( data, originEvent ) => {
        setFragmentData( data, originEvent );

        const html = data.getData( 'text/html' );
        if ( ! html || -1 === html.indexOf( 'data-notes-composer' ) ) {
            return;
        }

        const container = document.createElement( 'div' );
        container.innerHTML = html;
        container.querySelectorAll( '[data-notes-composer]' ).forEach( ( composer ) => composer.remove() );
        data.setData( 'text/html', container.innerHTML );

        // The text from the notes themselves: a line per block, an HTML block as its HTML.
        const lines = [];
        const addLines = ( node ) => {
            if ( 'html' === node.type ) {
                lines.push( node.html || '' );
            } else if ( isList( node ) ) {
                ( node.children || [] ).forEach( addLines );
            } else {
                lines.push( Node.string( node ) );
            }
        };
        if ( editor.selection ) {
            Editor.fragment( editor, editor.selection ).forEach( addLines );
            data.setData( 'text/plain', lines.join( '\n' ) );
        }
    };

    editor.isInline = ( element ) => INLINES.includes( element.type ) || isInline( element );
    editor.isVoid = ( element ) => 'html' === element.type || isVoid( element );

    // Shift+Enter is a line break in the same paragraph or item.
    editor.insertSoftBreak = () => {
        editor.insertText( '\n' );
    };

    editor.insertBreak = () => {
        const { selection } = editor;
        const block = getBlock( editor );

        if ( ! selection || ! block ) {
            insertBreak();
            return;
        }

        const [ node, path ] = block;

        // After an HTML block: a line to type on.
        if ( 'html' === node.type ) {
            const at = Path.next( path );
            Transforms.insertNodes( editor, emptyParagraph(), { at } );
            Transforms.select( editor, Editor.start( editor, at ) );
            return;
        }

        if ( Range.isCollapsed( selection ) ) {
            // Enter on an empty item ends the list.
            if ( 'list-item' === node.type && Editor.isEmpty( editor, node ) ) {
                unwrapItems( editor );
                return;
            }

            // Enter at the end of a heading goes on with a paragraph.
            if ( /^heading-/.test( node.type ) && Point.equals( selection.anchor, Editor.end( editor, path ) ) ) {
                const at = Path.next( path );
                Transforms.insertNodes( editor, emptyParagraph(), { at } );
                Transforms.select( editor, Editor.start( editor, at ) );
                return;
            }
        }

        insertBreak();
    };

    editor.deleteBackward = ( unit ) => {
        const { selection } = editor;
        const block = getBlock( editor );

        if ( selection && Range.isCollapsed( selection ) && block && 'html' !== block[ 0 ].type && Point.equals( selection.anchor, Editor.start( editor, block[ 1 ] ) ) ) {
            const [ node, path ] = block;

            // Backspace at the start of an item makes it a line again.
            if ( 'list-item' === node.type ) {
                unwrapItems( editor );
                return;
            }

            // Before an HTML block: select it first, so it isn't removed by accident. On an
            // empty line that line goes instead.
            const top = [ path[ 0 ] ];
            if ( 0 < top[ 0 ] && 'html' === editor.children[ top[ 0 ] - 1 ].type ) {
                if ( Editor.isEmpty( editor, node ) && top[ 0 ] < editor.children.length - 1 ) {
                    Transforms.removeNodes( editor, { at: top } );
                }
                Transforms.select( editor, [ top[ 0 ] - 1 ] );
                return;
            }
        }

        deleteBackward( unit );
    };

    // "- " or "* " at the start of a line starts a bulleted list, "1. " a numbered one.
    editor.insertText = ( text ) => {
        const { selection } = editor;

        if ( ' ' === text && selection && Range.isCollapsed( selection ) ) {
            const block = getBlock( editor );

            if ( block && 'paragraph' === block[ 0 ].type && 1 === block[ 1 ].length ) {
                const start = Editor.start( editor, block[ 1 ] );
                const before = Editor.string( editor, { anchor: start, focus: selection.anchor } );
                const type = /^[-*]$/.test( before ) ? 'bulleted-list' : ( /^1[.)]$/.test( before ) ? 'numbered-list' : false );

                if ( type ) {
                    Transforms.delete( editor, { at: { anchor: start, focus: selection.anchor } } );
                    toggleList( editor, type );
                    return;
                }
            }
        }

        insertText( text );
    };

    editor.insertData = ( data ) => {
        const html = data.getData( 'text/html' );

        // Copied in this editor: its own blocks.
        if ( data.getData( 'application/x-slate-fragment' ) ) {
            insertData( data );
            return;
        }

        if ( html ) {
            const cleaned = cleanPastedHtml( html );

            if ( '' !== cleaned ) {
                insertNotesHtml( editor, cleaned );
                return;
            }
        }

        insertData( data );
    };

    editor.normalizeNode = ( entry ) => {
        const [ node, path ] = entry;

        if ( 0 === path.length ) {
            // Always a block, and a line to type on after an HTML block.
            if ( ! editor.children.length || 'html' === editor.children[ editor.children.length - 1 ].type ) {
                Transforms.insertNodes( editor, emptyParagraph(), { at: [ editor.children.length ] } );
                return;
            }

            // Two lists of the same kind after each other are one list.
            for ( let index = 1; index < editor.children.length; index++ ) {
                const previous = editor.children[ index - 1 ];
                const current = editor.children[ index ];

                if ( isList( current ) && isList( previous ) && current.type === previous.type ) {
                    Transforms.mergeNodes( editor, { at: [ index ] } );
                    return;
                }
            }
        }

        if ( SlateElement.isElement( node ) ) {
            // A list holds items only, and items are only in a list at the top.
            if ( isList( node ) ) {
                if ( 1 !== path.length ) {
                    Transforms.unwrapNodes( editor, { at: path } );
                    return;
                }
                if ( ! node.children.length || ( 1 === node.children.length && ! SlateElement.isElement( node.children[ 0 ] ) ) ) {
                    Transforms.removeNodes( editor, { at: path } );
                    return;
                }
                for ( const [ child, childPath ] of Node.children( editor, path ) ) {
                    if ( ! SlateElement.isElement( child ) || 'list-item' !== child.type ) {
                        if ( SlateElement.isElement( child ) && 'html' !== child.type && ! isList( child ) ) {
                            Transforms.setNodes( editor, { type: 'list-item' }, { at: childPath } );
                        } else {
                            Transforms.liftNodes( editor, { at: childPath } );
                        }
                        return;
                    }
                }
            } else if ( 'list-item' === node.type && ( 2 !== path.length || ! isList( Node.parent( editor, path ) ) ) ) {
                Transforms.setNodes( editor, { type: 'paragraph' }, { at: path } );
                return;
            }

            // Blocks hold text, not other blocks.
            if ( 0 < path.length && ! isList( node ) && Editor.isBlock( editor, node ) ) {
                for ( const [ child, childPath ] of Node.children( editor, path ) ) {
                    if ( SlateElement.isElement( child ) && Editor.isBlock( editor, child ) ) {
                        Transforms.unwrapNodes( editor, { at: childPath } );
                        return;
                    }
                }
            }
        }

        normalizeNode( entry );
    };

    return editor;
};

export default withNotes;
