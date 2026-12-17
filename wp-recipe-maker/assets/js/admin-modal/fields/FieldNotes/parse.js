/**
 * Stored notes to the blocks of the Notes editor, and pasted HTML to notes the editor
 * knows. Needs a DOM; what doesn't is in notes-html.js.
 */
import { escapeText, groupTopLevel } from './notes-html';

const MARK_TAGS = {
    STRONG: 'bold',
    B: 'bold',
    EM: 'italic',
    I: 'italic',
    U: 'underline',
    DEL: 'strikethrough',
    S: 'strikethrough',
    STRIKE: 'strikethrough',
    SUB: 'subscript',
    SUP: 'superscript',
};

// How the WordPress editor (TinyMCE) writes underline and strikethrough: a span with nothing
// but that style. Written back as <u> and <del> once the notes are edited.
const SPAN_MARK_STYLES = {
    underline: 'underline',
    'line-through': 'strikethrough',
};

/**
 * The mark of a span the WordPress editor wrote for underline or strikethrough.
 *
 * @param {Element} element A SPAN.
 * @return {string|false} The mark, or false for any other span.
 */
const spanMark = ( element ) => {
    if ( 1 !== element.attributes.length || ! element.hasAttribute( 'style' ) ) {
        return false;
    }

    const match = element.getAttribute( 'style' ).match( /^\s*text-decoration\s*:\s*([a-z-]+)\s*;?\s*$/i );

    const style = match ? match[ 1 ].toLowerCase() : '';

    return Object.prototype.hasOwnProperty.call( SPAN_MARK_STYLES, style ) ? SPAN_MARK_STYLES[ style ] : false;
};

// Thrown for anything the editor doesn't know: its block is kept as HTML.
const UNKNOWN = new Error( 'Unknown notes HTML' );

const parseFragment = ( html ) => new DOMParser().parseFromString( `<body>${ html }</body>`, 'text/html' ).body;

const attributeNames = ( element ) => Array.from( element.attributes ).map( ( attribute ) => attribute.name.toLowerCase() );

const readLink = ( element, children ) => {
    const names = attributeNames( element );
    const href = element.getAttribute( 'href' );

    if ( null === href || children.some( ( child ) => 'string' !== typeof child.text ) ) {
        throw UNKNOWN;
    }

    const linkChildren = children.length ? children : [ { text: '' } ];

    // Easy Affiliate Links.
    if ( names.includes( 'data-eafl-id' ) ) {
        if ( names.some( ( name ) => ! [ 'href', 'data-eafl-id', 'class' ].includes( name ) ) || 'eafl-link' !== element.getAttribute( 'class' ) ) {
            throw UNKNOWN;
        }

        return { type: 'affiliate-link', url: href, id: parseInt( element.getAttribute( 'data-eafl-id' ) ), children: linkChildren };
    }

    if ( names.some( ( name ) => ! [ 'href', 'target', 'rel' ].includes( name ) ) ) {
        throw UNKNOWN;
    }

    const target = element.getAttribute( 'target' );
    if ( null !== target && '_blank' !== target ) {
        throw UNKNOWN;
    }

    const rel = ( element.getAttribute( 'rel' ) || '' ).split( /\s+/ ).filter( Boolean );
    const relExtra = rel.filter( ( token ) => 'nofollow' !== token && 'sponsored' !== token );

    return {
        type: 'link',
        url: href,
        newTab: '_blank' === target,
        noFollow: rel.includes( 'nofollow' ),
        sponsored: rel.includes( 'sponsored' ),
        // The order the values were written in, for when the notes are written again.
        ...( relExtra.length ? { relExtra, relOrder: rel } : {} ),
        children: linkChildren,
    };
};

/**
 * A DOM node as inline content of the editor.
 *
 * @param {Node}    node     DOM node.
 * @param {Object}  marks    Marks of the elements around it.
 * @param {boolean} collapse Whether whitespace collapses, as inside a paragraph. Outside
 *                           one a line break in the text is a line break.
 * @param {boolean} inLink   Whether it is inside a link.
 * @return {Array} Text leaves and links.
 */
const readInline = ( node, marks, collapse, inLink = false ) => {
    if ( 3 === node.nodeType ) {
        const text = collapse ? node.textContent.replace( /[ \t\r\n\f]+/g, ' ' ) : node.textContent.replace( /\r/g, '' );

        return '' === text ? [] : [ { ...marks, text } ];
    }
    if ( 1 !== node.nodeType ) {
        throw UNKNOWN;
    }

    const name = node.nodeName;
    const readChildren = ( childMarks, childInLink ) => Array.from( node.childNodes ).reduce( ( all, child ) => all.concat( readInline( child, childMarks, collapse, childInLink ) ), [] );

    if ( 'BR' === name ) {
        if ( node.attributes.length ) {
            throw UNKNOWN;
        }

        return [ { ...marks, text: '\n' } ];
    }
    if ( MARK_TAGS[ name ] ) {
        if ( node.attributes.length ) {
            throw UNKNOWN;
        }

        return readChildren( { ...marks, [ MARK_TAGS[ name ] ]: true }, inLink );
    }
    if ( 'SPAN' === name && spanMark( node ) ) {
        return readChildren( { ...marks, [ spanMark( node ) ]: true }, inLink );
    }
    if ( 'A' === name ) {
        if ( inLink ) {
            throw UNKNOWN;
        }

        return [ readLink( node, readChildren( marks, true ) ) ];
    }

    throw UNKNOWN;
};

const sameMarks = ( a, b ) => {
    const keys = ( leaf ) => Object.keys( leaf ).filter( ( key ) => 'text' !== key ).sort().join( ',' );

    return keys( a ) === keys( b );
};

/**
 * Inline content as the children of a block: neighbouring leaves with the same marks as
 * one, no space around a line break or at the ends, and text around every link, as the
 * editor needs it.
 *
 * @param {Array}   nodes      Text leaves and links.
 * @param {boolean} keepBreaks Whether every line break in the text is a <br> of the note, as
 *                             in a paragraph, where whitespace collapses. Those are kept at
 *                             the ends too: a <br> there is a visible empty line. Outside a
 *                             paragraph a line break at the ends is how the note was laid out.
 * @return {Array} Children of the block.
 */
const toChildren = ( nodes, keepBreaks = false ) => {
    const merged = [];

    nodes.forEach( ( node ) => {
        const previous = merged[ merged.length - 1 ];

        if ( 'string' === typeof node.text && previous && 'string' === typeof previous.text && sameMarks( previous, node ) ) {
            merged[ merged.length - 1 ] = { ...previous, text: previous.text + node.text };
        } else {
            merged.push( { ...node } );
        }
    } );

    // Space next to a line break, also across leaves.
    merged.forEach( ( node, index ) => {
        if ( 'string' !== typeof node.text ) {
            return;
        }

        node.text = node.text.replace( / *\n */g, '\n' );

        const previous = merged[ index - 1 ];
        if ( previous && 'string' === typeof previous.text && previous.text.endsWith( '\n' ) ) {
            node.text = node.text.replace( /^ +/, '' );
        }
        const next = merged[ index + 1 ];
        if ( next && 'string' === typeof next.text && next.text.startsWith( '\n' ) ) {
            node.text = node.text.replace( / +$/, '' );
        }
    } );

    const first = merged[ 0 ];
    if ( first && 'string' === typeof first.text ) {
        first.text = first.text.replace( keepBreaks ? /^ +/ : /^[ \n]+/, '' );
    }
    const last = merged[ merged.length - 1 ];
    if ( last && 'string' === typeof last.text ) {
        last.text = last.text.replace( keepBreaks ? / +$/ : /[ \n]+$/, '' );
    }

    const children = [];
    merged.filter( ( node ) => 'string' !== typeof node.text || '' !== node.text ).forEach( ( node ) => {
        if ( 'string' !== typeof node.text && ( ! children.length || 'string' !== typeof children[ children.length - 1 ].text ) ) {
            children.push( { text: '' } );
        }
        children.push( node );
    } );
    if ( ! children.length || 'string' !== typeof children[ children.length - 1 ].text ) {
        children.push( { text: '' } );
    }

    // A paragraph with only a no-break space is the empty line the WordPress editor writes.
    if ( 1 === children.length && ' ' === children[ 0 ].text ) {
        return [ { text: '' } ];
    }

    return children;
};

// Whitespace collapses in a block, so each line break in its text is one of its <br>s.
const readChildren = ( element ) => toChildren( Array.from( element.childNodes ).reduce( ( all, child ) => all.concat( readInline( child, {}, true ) ), [] ), true );

// A block element of the note as a block of the editor; throws for one it doesn't know.
const readBlock = ( raw ) => {
    const nodes = Array.from( parseFragment( raw ).childNodes ).filter( ( node ) => ! ( 3 === node.nodeType && '' === node.textContent.trim() ) );

    if ( 1 !== nodes.length || 1 !== nodes[ 0 ].nodeType || nodes[ 0 ].attributes.length ) {
        throw UNKNOWN;
    }

    const element = nodes[ 0 ];
    const name = element.nodeName;

    if ( 'P' === name ) {
        return { type: 'paragraph', children: readChildren( element ) };
    }
    if ( /^H[1-6]$/.test( name ) ) {
        const level = parseInt( name[ 1 ] );

        return { type: `heading-${ level }`, level, children: readChildren( element ) };
    }
    if ( 'UL' === name || 'OL' === name ) {
        const items = Array.from( element.childNodes ).filter( ( node ) => ! ( 3 === node.nodeType && '' === node.textContent.trim() ) );

        if ( ! items.length || items.some( ( item ) => 1 !== item.nodeType || 'LI' !== item.nodeName || item.attributes.length ) ) {
            throw UNKNOWN;
        }

        return {
            type: 'UL' === name ? 'bulleted-list' : 'numbered-list',
            children: items.map( ( item ) => ( { type: 'list-item', children: readChildren( item ) } ) ),
        };
    }

    throw UNKNOWN;
};

// Text and inline elements outside a paragraph: an empty line starts a new paragraph, as
// WordPress does when it shows such notes.
const readLines = ( raw ) => {
    const nodes = Array.from( parseFragment( raw ).childNodes ).reduce( ( all, child ) => all.concat( readInline( child, {}, false ) ), [] );
    const paragraphs = [ [] ];

    nodes.forEach( ( node ) => {
        if ( 'string' !== typeof node.text ) {
            paragraphs[ paragraphs.length - 1 ].push( node );
            return;
        }

        node.text.split( /\n[ \t]*\n\s*/ ).forEach( ( text, index ) => {
            if ( 0 < index ) {
                paragraphs.push( [] );
            }
            if ( '' !== text ) {
                paragraphs[ paragraphs.length - 1 ].push( { ...node, text } );
            }
        } );
    } );

    return paragraphs
        .map( ( paragraph ) => toChildren( paragraph ) )
        .filter( ( children ) => 1 < children.length || '' !== children[ 0 ].text )
        .map( ( children ) => ( { type: 'paragraph', children } ) );
};

export const htmlBlock = ( html ) => ( { type: 'html', html, children: [ { text: '' } ] } );
export const emptyParagraph = () => ( { type: 'paragraph', children: [ { text: '' } ] } );

/**
 * Stored notes as blocks of the editor. What the editor doesn't know becomes an HTML block
 * with the exact text it has in the note.
 *
 * @param {string}  html           Stored notes.
 * @param {boolean} forEditor      Whether to end with a line to type on.
 * @return {Array} Blocks.
 */
export const deserializeNotes = ( html, forEditor = true ) => {
    const blocks = [];

    groupTopLevel( html ).forEach( ( group ) => {
        if ( 'raw' === group.kind ) {
            blocks.push( htmlBlock( group.raw ) );
            return;
        }

        try {
            if ( 'inline' === group.kind ) {
                blocks.push( ...readLines( group.raw ) );
            } else {
                blocks.push( readBlock( group.raw ) );
            }
        } catch ( error ) {
            if ( UNKNOWN !== error ) {
                throw error;
            }
            blocks.push( htmlBlock( group.raw ) );
        }
    } );

    // Always a line to type on, also after an HTML block. Empty lines at the end are not saved.
    if ( forEditor && ( ! blocks.length || 'html' === blocks[ blocks.length - 1 ].type ) ) {
        blocks.push( emptyParagraph() );
    }

    return blocks;
};

const PASTE_BLOCKS = new Set( [ 'ADDRESS', 'ARTICLE', 'ASIDE', 'BLOCKQUOTE', 'DD', 'DIV', 'DL', 'DT', 'FIGCAPTION', 'FIGURE', 'FOOTER', 'HEADER', 'MAIN', 'NAV', 'P', 'PRE', 'SECTION', 'TABLE', 'TBODY', 'TD', 'TH', 'THEAD', 'TR' ] );
const PASTE_SKIP = new Set( [ 'HEAD', 'IFRAME', 'META', 'NOSCRIPT', 'OBJECT', 'SCRIPT', 'STYLE', 'SVG', 'TITLE', 'IMG', 'VIDEO', 'AUDIO', 'CANVAS' ] );
const PASTE_TAGS = { bold: 'strong', italic: 'em', underline: 'u', strikethrough: 'del', subscript: 'sub', superscript: 'sup' };

/**
 * Pasted HTML as notes the editor knows: paragraphs, headings, flat lists, links and
 * marks. Everything else is left out, with its text kept.
 *
 * @param {string} html Pasted HTML.
 * @return {string} Notes.
 */
export const cleanPastedHtml = ( html ) => {
    const lines = [];
    let current = '';
    let kind = 'p';

    const flush = () => {
        const text = current.replace( /^(?:\s|<br \/>)+|(?:\s|<br \/>)+$/g, '' );

        if ( '' !== text ) {
            lines.push( { kind, html: text } );
        }
        current = '';
    };

    const walk = ( node, marks, list, inLink ) => {
        if ( 3 === node.nodeType ) {
            const text = node.textContent.replace( /[ \t\r\n\f]+/g, ' ' );

            if ( '' !== text ) {
                current += Object.keys( PASTE_TAGS ).reduce( ( inner, mark ) => ( marks[ mark ] ? `<${ PASTE_TAGS[ mark ] }>${ inner }</${ PASTE_TAGS[ mark ] }>` : inner ), escapeText( text ) );
            }
            return;
        }
        if ( 1 !== node.nodeType || PASTE_SKIP.has( node.nodeName.toUpperCase() ) ) {
            return;
        }

        const name = node.nodeName.toUpperCase();
        const children = ( childMarks = marks, childList = list, childInLink = inLink ) => Array.from( node.childNodes ).forEach( ( child ) => walk( child, childMarks, childList, childInLink ) );

        if ( 'BR' === name ) {
            current += '<br />';
            return;
        }

        // What it looks like counts too: text editors style a span instead of using a tag.
        const style = node.getAttribute( 'style' ) || '';
        let ownMarks = marks;
        if ( MARK_TAGS[ name ] ) {
            ownMarks = { ...ownMarks, [ MARK_TAGS[ name ] ]: true };
        }
        if ( /font-weight:\s*(bold|[6-9]00)/i.test( style ) ) {
            ownMarks = { ...ownMarks, bold: true };
        } else if ( /font-weight:\s*(normal|[1-4]00)/i.test( style ) ) {
            ownMarks = { ...ownMarks, bold: false };
        }
        if ( /font-style:\s*italic/i.test( style ) ) {
            ownMarks = { ...ownMarks, italic: true };
        }

        if ( 'A' === name && ! inLink && /^(https?:|mailto:|tel:|\/|#)/i.test( node.getAttribute( 'href' ) || '' ) ) {
            const before = current;
            current = '';
            children( ownMarks, list, true );
            const inner = current;
            current = before + ( '' !== inner.trim() ? `<a href="${ node.getAttribute( 'href' ).replace( /&/g, '&amp;' ).replace( /"/g, '&quot;' ).replace( /</g, '&lt;' ).replace( />/g, '&gt;' ) }">${ inner.replace( /<br \/>/g, ' ' ) }</a>` : '' );
            return;
        }

        const heading = /^H([1-6])$/.exec( name );
        if ( ! inLink && ( heading || 'LI' === name || 'UL' === name || 'OL' === name || PASTE_BLOCKS.has( name ) ) ) {
            flush();
            const outer = kind;

            if ( heading ) {
                kind = `h${ heading[ 1 ] }`;
            } else if ( 'LI' === name ) {
                kind = 'OL' === list ? 'ol' : 'ul';
            } else if ( 'UL' !== name && 'OL' !== name && ! [ 'ol', 'ul' ].includes( kind ) ) {
                kind = 'p';
            }

            children( ownMarks, 'UL' === name || 'OL' === name ? name : list );
            flush();
            kind = outer;
            return;
        }

        children( ownMarks );
    };

    walk( parseFragment( html ), {}, null, false );
    flush();

    const blocks = [];
    lines.forEach( ( line, index ) => {
        if ( 'ul' === line.kind || 'ol' === line.kind ) {
            const previous = lines[ index - 1 ];
            const next = lines[ index + 1 ];

            blocks.push( `${ previous && previous.kind === line.kind ? '' : `<${ line.kind }>\n` }<li>${ line.html }</li>${ next && next.kind === line.kind ? '' : `\n</${ line.kind }>` }` );
        } else {
            blocks.push( `<${ line.kind }>${ line.html }</${ line.kind }>` );
        }
    } );

    return blocks.join( '\n' );
};
