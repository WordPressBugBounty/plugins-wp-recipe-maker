/**
 * The rules behind quick entry (docs/plans/archive/20.0.0-recipe-modal.md, section 10.1): which rows
 * typed or pasted lines become, and how ingredient lines reach the parser.
 */
import he from 'he';

import { textToHtml } from './html';
import { getGroupLineName } from './steps';

// List markers in pasted lists, as "Paste ingredients" removes them, plus "-", "*" and the
// bullets and checkboxes of Word and notes apps.
const LIST_MARKER = /^(\d+\)\s+|\d+\.\s+|[a-z]+\)\s+|[•·▪◦‣◻□▢☐☑✓✔]\s*|[-*]\s+|[A-Z]+\.\s+|[IVX]+\.\s+)/;

/**
 * Split entered text into lines.
 *
 * @param {string} text   Typed or pasted text.
 * @param {Object} options
 * @param {bool}   options.pasted Pasted text: list markers like "1." and "•" are removed, and
 *                                HTML tags and entities like "&frac12;", as from a page's
 *                                source. A typed line is kept as typed.
 * @return {Array} Non-empty, trimmed lines.
 */
export const splitLines = ( text, { pasted = false } = {} ) => `${ text }`
    .split( /[\r\n]+/ )
    .map( ( line ) => {
        line = line.trim();

        if ( ! pasted ) {
            return line;
        }

        line = he.decode( line.replace( /<\/?[a-z][a-z0-9]*(?:\s[^>]*)?\/?>/gi, '' ) ).trim();
        return line.replace( LIST_MARKER, '' ).trim();
    } )
    .filter( ( line ) => '' !== line );

/**
 * Whether a line starts a group: it ends in a colon, like "For the filling:". A long line
 * or a sentence ending in a colon is not, as in steps (getGroupLineName()).
 *
 * @param {string} line Trimmed line.
 * @return {string|false} The group name, or false.
 */
export const getGroupName = ( line ) => getGroupLineName( line );

// A first pasted line that heads the whole list, like "Ingredients:", not a group in it.
const LIST_HEADER = /^(?:ingredients|ingredient list|you(?:'|’)ll need|you will need|what you(?:'|’)ll need|what you need|materials|supplies|equipment|ingrediënten|benodigdheden|ingrédients|zutaten|ingredientes|ingredienti|matériel|ausrüstung|equipamiento|attrezzatura)$/i;

/**
 * Pasted lines without a first line that heads the whole list, like "Ingredients:".
 *
 * @param {Array} lines Lines from splitLines().
 * @return {Array}
 */
export const dropListHeader = ( lines ) => 1 < lines.length && LIST_HEADER.test( lines[0].replace( /\s*:+$/, '' ).trim() ) ? lines.slice( 1 ) : lines;

/**
 * How a line of the plain text is matched with a line of the pasted HTML.
 *
 * @param {string} text
 * @return {string}
 */
export const lineKey = ( text ) => `${ text }`.replace( /\s+/g, ' ' ).trim().replace( LIST_MARKER, '' ).trim().replace( /\s*:+$/, '' ).toLowerCase();

const BLOCKS = 'p, div, li, dt, dd, td, th, h1, h2, h3, h4, h5, h6, blockquote, section, article';
const HEADINGS = 'h1, h2, h3, h4, h5, h6';
const BREAK = ' ';

const isList = ( element ) => !! element && ( 'UL' === element.nodeName || 'OL' === element.nodeName );
const isBlank = ( node ) => '' === `${ node.textContent }`.replace( /\s+/g, '' );

/**
 * Whether an inline element makes its text bold: strong, b, or a font-weight of 600 or
 * more, as Google Docs and Word write it. Google Docs wraps a whole paste in a <b> with
 * font-weight normal, which is not.
 *
 * @param {Element} element
 * @return {bool}
 */
const isBoldInline = ( element ) => {
    const style = element.getAttribute( 'style' ) || '';
    const weight = style.match( /font-weight\s*:\s*([a-z0-9]+)/i );

    if ( weight ) {
        return /^(bold|bolder|[6-9]00)$/i.test( weight[1] );
    }

    return 'STRONG' === element.nodeName || 'B' === element.nodeName;
};

/**
 * Whether all of a block's text is bold.
 *
 * @param {Element} element Block that holds one line.
 * @return {bool}
 */
const isAllBold = ( element ) => {
    const clone = element.cloneNode( true );
    const bold = Array.from( clone.querySelectorAll( '*' ) ).filter( isBoldInline );

    if ( ! bold.length ) {
        return false;
    }

    bold.forEach( ( inline ) => inline.remove() );
    return isBlank( clone );
};

/**
 * Whether a list comes right after an element, past empty blocks like <p><br></p>, and past
 * the end of a wrapper it ends, but not out of a list item.
 *
 * @param {Element} element
 * @return {bool}
 */
const isAboveList = ( element ) => {
    let current = element;

    while ( current && 'BODY' !== current.nodeName ) {
        let next = current.nextElementSibling;
        while ( next && ! isList( next ) && isBlank( next ) && ! next.querySelector( 'img' ) ) {
            next = next.nextElementSibling;
        }

        if ( next ) {
            return isList( next ) || isList( next.firstElementChild );
        }

        if ( 'LI' === current.nodeName ) {
            return false;
        }
        current = current.parentElement;
    }

    return false;
};

/**
 * The text of a node in lines: a <br> breaks a line.
 *
 * @param {Node} node
 * @return {Array} Line texts, empty ones included.
 */
const textLines = ( node ) => {
    const clone = node.cloneNode( true );
    if ( clone.querySelectorAll ) {
        clone.querySelectorAll( 'br' ).forEach( ( br ) => br.replaceWith( BREAK ) );
    }

    return `${ clone.textContent }`.split( BREAK );
};

/**
 * The lines of pasted HTML in order, as a web page or document gives it next to the plain
 * text, and which of them are headings: h1 to h6, a recipe card's group name, a line that is
 * all bold outside a list, and a line just above a list. getRowsForLines() matches them with
 * the lines of the plain text, in order, so an ingredient with the same text as a heading
 * stays an ingredient.
 *
 * @param {string}   html  The text/html of the paste, empty when there is none.
 * @param {Function} parse Parses HTML into a document; DOMParser by default.
 * @return {Array} { key, heading } per line, keys from lineKey().
 */
export const getPastedLines = ( html, parse = ( value ) => new DOMParser().parseFromString( value, 'text/html' ) ) => {
    const lines = [];

    if ( ! html ) {
        return lines;
    }

    let body = null;
    try {
        const doc = parse( html );
        body = doc ? doc.body : null;
    } catch ( e ) {
        body = null;
    }

    if ( ! body ) {
        return lines;
    }

    const add = ( texts, heading ) => {
        const keys = texts.map( lineKey ).filter( Boolean );
        keys.forEach( ( key ) => lines.push( { key, heading: heading && 1 === keys.length } ) );
    };

    body.querySelectorAll( BLOCKS ).forEach( ( element ) => {
        const inner = element.querySelector( `${ BLOCKS }, ul, ol, table` );

        if ( inner ) {
            // A wrapper: only its text in front of the first block in it is a line of its
            // own, like "For the crust" in <li>For the crust<ul>…</ul></li>.
            const before = [];
            for ( const child of Array.from( element.childNodes ) ) {
                if ( 1 === child.nodeType && ( child.matches( `${ BLOCKS }, ul, ol, table` ) || child.querySelector( `${ BLOCKS }, ul, ol, table` ) ) ) {
                    add( before.join( '' ).split( BREAK ), isList( child ) );
                    return;
                }
                before.push( textLines( child ).join( BREAK ) );
            }
            return;
        }

        const inList = !! element.closest( 'li' );
        const heading = !! element.closest( `${ HEADINGS }, [class*="group-name"]` )
            || ( ! inList && isAllBold( element ) )
            || ( 'LI' !== element.nodeName && isAboveList( element ) );

        add( textLines( element ), heading );
    } );

    return lines;
};

/**
 * Which lines are headings in the pasted HTML. Each line is matched with the next HTML line
 * with the same text, in order, so an ingredient with the text of a later heading stays one.
 *
 * @param {Array} lines       Lines from splitLines().
 * @param {Array} pastedLines Lines of pasted HTML, from getPastedLines(), or null.
 * @return {Array} Whether each line is a heading.
 */
export const matchPastedHeadings = ( lines, pastedLines ) => {
    let cursor = 0;

    return lines.map( ( line ) => {
        if ( ! pastedLines ) {
            return false;
        }

        const key = lineKey( line );
        for ( let i = cursor; i < pastedLines.length; i++ ) {
            if ( key === pastedLines[ i ].key ) {
                cursor = i + 1;
                return !! pastedLines[ i ].heading;
            }
        }

        return false;
    } );
};

/**
 * The rows lines become, without uid.
 *
 * Ingredient rows start with the line as their name; the parser fills in the fields later.
 * Equipment is parsed right away, on the client. A line ending in a colon is a group; so is
 * a heading of pasted HTML (getPastedLines()) when an ingredient follows it.
 *
 * @param {Array}    lines   Lines from splitLines().
 * @param {Object}   options
 * @param {string}   options.field          'ingredients' or 'equipment'.
 * @param {Function} options.parseEquipment Equipment parser, editing/parse-equipment.js.
 * @param {Array}    options.pastedLines    Lines of pasted HTML, from getPastedLines().
 * @return {Array} Rows; ingredient rows waiting for the parser have `parse` set to their line.
 */
export const getRowsForLines = ( lines, { field, parseEquipment, pastedLines = null } ) => {
    const pastedHeadings = 'equipment' === field ? [] : matchPastedHeadings( lines, pastedLines );
    const headings = lines.map( ( line, index ) => !! pastedHeadings[ index ] && false !== getGroupLineName( line, true ) );

    return lines.map( ( line, index ) => {
        if ( 'equipment' === field ) {
            return { row: parseEquipment( line ) };
        }

        let groupName = getGroupName( line );
        if ( false === groupName && headings[ index ] ) {
            // A heading needs an ingredient after it: a list that is all bold stays a list.
            const next = lines[ index + 1 ];
            if ( next && false === getGroupName( next ) && ! headings[ index + 1 ] ) {
                groupName = getGroupLineName( line, true );
            }
        }

        if ( false !== groupName ) {
            return { row: { type: 'group', name: groupName } };
        }

        return {
            row: { type: 'ingredient', amount: '', unit: '', name: line, notes: '' },
            parse: line,
        };
    } );
};

/**
 * A row from getRowsForLines() as the recipe stores it: its text fields escaped, as typing
 * them into the row's fields would store them (html.js). The lines themselves stay plain, for
 * the parser and the review in the paste dialog.
 *
 * @param {Object} row Group, ingredient or equipment row with plain text.
 * @return {Object} The row with HTML fields.
 */
export const rowToHtml = ( row ) => {
    const result = { ...row };

    [ 'name', 'amount', 'unit', 'notes' ].forEach( ( key ) => {
        if ( 'string' === typeof result[ key ] ) {
            result[ key ] = textToHtml( result[ key ] );
        }
    } );

    return result;
};

/**
 * What the ingredient parser answered for a line, as the recipe stores it. The parser gets
 * plain text and answers in plain text.
 *
 * @param {Object} parsed { amount, unit, name, notes } in plain text.
 * @return {Object|null} The same with HTML fields, or what was given when it isn't an answer.
 */
export const parsedToHtml = ( parsed ) => ( parsed && 'object' === typeof parsed ? rowToHtml( parsed ) : parsed );

/**
 * A queue for the ingredient parser. A line goes out at once; lines entered while a request
 * runs go together in the next one, so a pasted list or fast typing costs one request per
 * round trip and typing never waits on the network.
 *
 * @param {Object}   options
 * @param {Function} options.parse Sends lines: ( lines ) => Promise resolving to { parsed }
 *                                 with a result per index, or something falsy on failure.
 * @param {Function} options.apply Called with ( items, parsed ) once per request, parsed
 *                                 being the results by index or null when the request failed.
 * @return {Object} Queue with add( items ), returning a promise that resolves once the items
 *                  have been applied (or dropped).
 */
export const createParseQueue = ( { parse, apply } ) => {
    let waiting = [];
    let running = false;

    const send = () => {
        if ( running || ! waiting.length ) {
            return;
        }

        const batch = waiting;
        waiting = [];
        running = true;

        Promise.resolve()
            .then( () => parse( batch.map( ( item ) => item.text ) ) )
            .then(
                ( data ) => data && data.parsed ? data.parsed : null,
                () => null
            )
            .then( ( parsed ) => {
                try {
                    apply( batch, parsed );
                } catch ( e ) {
                    console.error( 'WPRM: could not apply parsed ingredients', e );
                }
            } )
            .then( () => {
                running = false;
                batch.forEach( ( item ) => item.done() );
                send();
            } );
    };

    return {
        add( items ) {
            const done = items.map( ( item ) => new Promise( ( resolve ) => {
                waiting.push( { ...item, done: resolve } );
            } ) );
            send();

            return Promise.all( done );
        },
    };
};
