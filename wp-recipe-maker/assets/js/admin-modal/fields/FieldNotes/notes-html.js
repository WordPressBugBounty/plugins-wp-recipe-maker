/**
 * Recipe notes as stored HTML, and the blocks the Notes editor works with
 * (docs/plans/archive/20.0.0-recipe-modal.md, section 20, item 27). Pure: no DOM, no editor.
 *
 * The editor knows paragraphs, headings, flat lists, links and a few marks. Anything else
 * at the top level of a note is cut out of the stored HTML as it is and kept as an HTML
 * block, so it is written back character for character.
 */

const VOID_TAGS = new Set( [ 'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr' ] );
const RAW_TEXT_TAGS = new Set( [ 'script', 'style', 'textarea', 'title' ] );

// Elements that are part of a line of text. Not all of them are known to the editor: a
// line with one it doesn't know is kept as an HTML block as a whole.
export const INLINE_TAGS = new Set( [ 'a', 'abbr', 'b', 'br', 'cite', 'code', 'del', 'em', 'i', 'img', 'ins', 'kbd', 'mark', 'q', 's', 'small', 'span', 'strike', 'strong', 'sub', 'sup', 'u' ] );

const TAG = /<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/y;

/**
 * The tag that starts at a position.
 *
 * @param {string} html  HTML.
 * @param {number} index Position of a "<".
 * @return {Object|null} { name, end, closing, selfClosing }, or null when it isn't a tag.
 */
const readTag = ( html, index ) => {
    TAG.lastIndex = index;
    const match = TAG.exec( html );

    if ( ! match ) {
        return null;
    }

    const name = match[ 2 ].toLowerCase();

    return {
        name,
        end: index + match[ 0 ].length,
        closing: '/' === match[ 1 ],
        selfClosing: VOID_TAGS.has( name ) || /\/\s*$/.test( match[ 3 ] ),
    };
};

// Where the content of a script, style or textarea ends: it isn't HTML.
const findRawTextEnd = ( html, from, name ) => {
    const close = new RegExp( `</${ name }\\s*>`, 'ig' );
    close.lastIndex = from;
    const match = close.exec( html );

    return match ? match.index + match[ 0 ].length : html.length;
};

/**
 * Where the element that starts at a position ends. An element that is never closed runs
 * to the end: what follows is kept with it, untouched.
 */
const findElementEnd = ( html, tag ) => {
    if ( tag.selfClosing ) {
        return tag.end;
    }
    if ( RAW_TEXT_TAGS.has( tag.name ) ) {
        return findRawTextEnd( html, tag.end, tag.name );
    }

    let depth = 1;
    let index = tag.end;

    while ( index < html.length ) {
        const next = html.indexOf( '<', index );

        if ( -1 === next ) {
            break;
        }
        if ( html.startsWith( '<!--', next ) ) {
            const end = html.indexOf( '-->', next + 4 );
            index = -1 === end ? html.length : end + 3;
            continue;
        }

        const inner = readTag( html, next );
        if ( ! inner ) {
            index = next + 1;
            continue;
        }

        if ( inner.closing ) {
            depth--;
            if ( 0 === depth ) {
                return inner.end;
            }
            index = inner.end;
        } else if ( inner.selfClosing ) {
            index = inner.end;
        } else if ( RAW_TEXT_TAGS.has( inner.name ) ) {
            index = findRawTextEnd( html, inner.end, inner.name );
        } else {
            depth++;
            index = inner.end;
        }
    }

    return html.length;
};

/**
 * Cut a note into its top-level pieces, each with the exact text it has in the note.
 *
 * @param {string} html Stored notes.
 * @return {Array} Pieces: { kind: 'text' | 'element' | 'comment', raw, tag }.
 */
export const splitTopLevel = ( html ) => {
    const source = 'string' === typeof html ? html : '';
    const chunks = [];
    let index = 0;
    let textStart = 0;

    const pushText = ( end ) => {
        if ( end > textStart ) {
            chunks.push( { kind: 'text', raw: source.slice( textStart, end ) } );
        }
    };

    while ( index < source.length ) {
        if ( '<' !== source[ index ] ) {
            index++;
            continue;
        }

        if ( source.startsWith( '<!--', index ) ) {
            pushText( index );
            const end = source.indexOf( '-->', index + 4 );
            const stop = -1 === end ? source.length : end + 3;
            chunks.push( { kind: 'comment', raw: source.slice( index, stop ) } );
            index = stop;
            textStart = stop;
            continue;
        }

        const tag = readTag( source, index );
        if ( ! tag ) {
            // A "<" that starts no tag is text.
            index++;
            continue;
        }

        pushText( index );
        // A closing tag without its opening tag is kept as it is.
        const stop = tag.closing ? tag.end : findElementEnd( source, tag );
        chunks.push( { kind: 'element', tag: tag.closing ? `/${ tag.name }` : tag.name, raw: source.slice( index, stop ) } );
        index = stop;
        textStart = stop;
    }

    pushText( source.length );

    return chunks;
};

/**
 * Group the pieces of a note: lines of text (text and inline elements next to each other),
 * block elements and comments, without the whitespace between them.
 *
 * @param {string} html Stored notes.
 * @return {Array} Groups: { kind: 'inline' | 'element' | 'raw', raw, tag }.
 */
export const groupTopLevel = ( html ) => {
    const groups = [];
    let run = '';

    const flushRun = () => {
        if ( '' !== run.trim() ) {
            groups.push( { kind: 'inline', raw: run.trim() } );
        }
        run = '';
    };

    splitTopLevel( html ).forEach( ( chunk ) => {
        if ( 'text' === chunk.kind || ( 'element' === chunk.kind && INLINE_TAGS.has( chunk.tag ) ) ) {
            run += chunk.raw;
        } else if ( 'comment' === chunk.kind ) {
            flushRun();
            groups.push( { kind: 'raw', raw: chunk.raw } );
        } else {
            flushRun();
            groups.push( { kind: 'element', tag: chunk.tag, raw: chunk.raw } );
        }
    } );
    flushRun();

    return groups;
};

/**
 * Text for stored notes. Quotes stay as they are, so a shortcode keeps its attributes; a
 * line break in the text is a <br />, a no-break space its entity, as the WordPress editor
 * writes them.
 */
export const escapeText = ( text ) => `${ text }`
    .replace( /&/g, '&amp;' )
    .replace( /</g, '&lt;' )
    .replace( />/g, '&gt;' )
    .replace( / /g, '&nbsp;' )
    .replace( /\n/g, '<br />' );

const escapeAttribute = ( value ) => `${ value }`
    .replace( /&/g, '&amp;' )
    .replace( /"/g, '&quot;' )
    .replace( /</g, '&lt;' )
    .replace( />/g, '&gt;' );

const MARKS = [ [ 'bold', 'strong' ], [ 'italic', 'em' ], [ 'underline', 'u' ], [ 'strikethrough', 'del' ], [ 'subscript', 'sub' ], [ 'superscript', 'sup' ] ];

const serializeInline = ( node ) => {
    if ( 'string' === typeof node.text ) {
        if ( '' === node.text ) {
            return '';
        }

        return MARKS.reduce( ( html, [ mark, tag ] ) => ( node[ mark ] ? `<${ tag }>${ html }</${ tag }>` : html ), escapeText( node.text ) );
    }

    const children = ( node.children || [] ).map( serializeInline ).join( '' );

    if ( 'link' === node.type ) {
        const wanted = [ ...( node.noFollow ? [ 'nofollow' ] : [] ), ...( node.sponsored ? [ 'sponsored' ] : [] ), ...( Array.isArray( node.relExtra ) ? node.relExtra : [] ) ];
        // In the order they were written in; what was switched on since comes last.
        const written = ( Array.isArray( node.relOrder ) ? node.relOrder : [] ).filter( ( token ) => wanted.includes( token ) );
        const rel = [ ...written, ...wanted.filter( ( token ) => ! written.includes( token ) ) ];

        return `<a href="${ escapeAttribute( node.url || '' ) }"${ node.newTab ? ' target="_blank"' : '' }${ rel.length ? ` rel="${ escapeAttribute( rel.join( ' ' ) ) }"` : '' }>${ children }</a>`;
    }
    if ( 'affiliate-link' === node.type ) {
        return `<a href="${ escapeAttribute( node.url || '' ) }" data-eafl-id="${ escapeAttribute( node.id ) }" class="eafl-link">${ children }</a>`;
    }

    return children;
};

const isEmptyBlock = ( node ) => 'html' !== node.type && '' === ( node.children || [] ).map( serializeInline ).join( '' );

const serializeBlock = ( node ) => {
    switch ( node.type ) {
        case 'html':
            return node.html || '';
        case 'bulleted-list':
        case 'numbered-list': {
            const tag = 'numbered-list' === node.type ? 'ol' : 'ul';
            const items = ( node.children || [] ).map( ( item ) => `<li>${ ( item.children || [] ).map( serializeInline ).join( '' ) }</li>` );

            return items.length ? `<${ tag }>\n${ items.join( '\n' ) }\n</${ tag }>` : '';
        }
        default: {
            const heading = /^heading-([1-6])$/.exec( node.type || '' );
            const tag = heading ? `h${ heading[ 1 ] }` : 'p';
            const inner = ( node.children || [] ).map( serializeInline ).join( '' );

            // An empty line between two others stays, as the WordPress editor keeps it.
            return `<${ tag }>${ '' === inner ? '&nbsp;' : inner }</${ tag }>`;
        }
    }
};

/**
 * Write the editor's blocks as stored notes: one block per line, as the WordPress editor
 * does, without empty lines at the start and the end.
 *
 * @param {Array} blocks The editor's blocks.
 * @return {string} HTML, '' for notes without anything.
 */
export const serializeNotes = ( blocks ) => {
    const list = Array.isArray( blocks ) ? [ ...blocks ] : [];

    while ( list.length && isEmptyBlock( list[ 0 ] ) ) {
        list.shift();
    }
    while ( list.length && isEmptyBlock( list[ list.length - 1 ] ) ) {
        list.pop();
    }

    return list.map( serializeBlock ).filter( ( html ) => '' !== html ).join( '\n' );
};

const IMAGE_BLOCK = /^(?:<p>\s*)?(?:<a\s[^>]*>\s*)?<img\s((?:[^>"']|"[^"]*"|'[^']*')*)>(?:\s*<\/a>)?(?:\s*<\/p>)?$/i;

const readAttribute = ( attributes, name ) => {
    const match = new RegExp( `(?:^|\\s)${ name }\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i' ).exec( attributes );

    if ( ! match ) {
        return '';
    }

    return ( undefined !== match[ 1 ] ? match[ 1 ] : match[ 2 ] ).replace( /&quot;/g, '"' ).replace( /&lt;/g, '<' ).replace( /&gt;/g, '>' ).replace( /&amp;/g, '&' );
};

/**
 * The image of an HTML block that is nothing but an image, with or without its paragraph
 * and link: the editor shows it as a picture.
 *
 * @param {string} html HTML of the block.
 * @return {Object|null} { src, alt, name }, or null when the block is something else.
 */
export const getImage = ( html ) => {
    const match = IMAGE_BLOCK.exec( `${ html || '' }`.trim() );

    if ( ! match ) {
        return null;
    }

    const src = readAttribute( match[ 1 ], 'src' );
    if ( ! src ) {
        return null;
    }

    return {
        src,
        alt: readAttribute( match[ 1 ], 'alt' ),
        name: decodeURIComponentSafe( src.split( /[?#]/ )[ 0 ].split( '/' ).pop() ),
    };
};

function decodeURIComponentSafe( value ) {
    try {
        return decodeURIComponent( value );
    } catch ( e ) {
        return value;
    }
}

/**
 * The HTML of an image from the media library, as WordPress inserts one.
 *
 * @param {Object} image { id, url, alt, width, height, size }.
 * @return {string} HTML of its block.
 */
export const getImageHtml = ( image ) => {
    const id = parseInt( image.id ) || 0;
    const size = 0 < parseInt( image.width ) && 0 < parseInt( image.height ) ? ` width="${ parseInt( image.width ) }" height="${ parseInt( image.height ) }"` : '';

    return `<p><img class="alignnone size-${ /^[a-z0-9_-]+$/i.test( image.size || '' ) ? image.size : 'full' }${ id ? ` wp-image-${ id }` : '' }" src="${ escapeAttribute( image.url || '' ) }" alt="${ escapeAttribute( image.alt || '' ) }"${ size } /></p>`;
};

/**
 * One line that says what an HTML block is: its first tag, and its last when it has one.
 *
 * @param {string} html HTML of the block.
 * @return {string} Like '<table class="spice-levels">…</table>'.
 */
export const summarizeHtml = ( html ) => {
    const source = `${ html || '' }`.trim().replace( /\s+/g, ' ' );

    if ( source.length <= 80 ) {
        return source;
    }

    const first = /^<[^>]{1,70}>/.exec( source );
    const last = /<\/[a-zA-Z][a-zA-Z0-9:-]*>$/.exec( source );

    return first ? `${ first[ 0 ] }…${ last ? last[ 0 ] : '' }` : `${ source.slice( 0, 70 ) }…`;
};
