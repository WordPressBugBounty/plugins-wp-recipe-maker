/**
 * Plain text as the recipe editor's fields store it (fields/FieldRichText): escaped, so what
 * was typed or pasted reads the same in the field, in the saved recipe and after reopening.
 * "Salt & pepper" is stored as "Salt &amp; pepper", "<sifted>" as "&lt;sifted&gt;". Used by the
 * entry line (QuickEntry.js), the write flow in Instructions (steps.js) and the paste dialog
 * (paste-list/lines.js).
 */
import escapeHtml from 'escape-html';

/**
 * Text for a field that holds HTML, as typing it into the field stores it.
 *
 * @param {string} text Plain text.
 * @return {string} HTML.
 */
export const textToHtml = ( text ) => escapeHtml( `${ undefined === text || null === text ? '' : text }` );

/**
 * Text for a step, as typing it stores it: a paragraph per line, as Enter makes one.
 *
 * @param {string} text Plain text, with line breaks.
 * @return {string} HTML.
 */
export const textToParagraphs = ( text ) => `${ text || '' }`
    .split( /\r\n|\r|\n/ )
    .map( ( line ) => line.trim() )
    .filter( Boolean )
    .map( ( line ) => `<p>${ textToHtml( line ) }</p>` )
    .join( '' );
