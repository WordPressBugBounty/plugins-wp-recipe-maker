/**
 * Reading pasted code in the Shortcode Generator. No React, no DOM.
 */

/**
 * The shortcode in pasted text, if it is one the generator knows.
 *
 * @param {string} input Pasted text.
 * @param {object} known Shortcode id => attributes.
 * @return {string|null} Shortcode text.
 */
export function findShortcode( input, known ) {
	const text = String( input || '' ).trim();
	const match = /^\[?\s*([a-z0-9-]+)([\s\S]*?)\]?$/i.exec( text );
	if ( ! match || ! known[ match[ 1 ] ] ) {
		return null;
	}
	const body = text.startsWith( '[' ) ? text : `[${ text }`;
	return body.endsWith( ']' ) ? body : `${ body }]`;
}
