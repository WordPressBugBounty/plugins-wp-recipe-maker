/**
 * Mark where each block starts and ends, so the canvas can tell which part of the rendered page
 * came from which block.
 *
 * The editor sends annotate( doc ) to the render route instead of the template HTML. PHP renders it
 * as usual: shortcodes turn into their output and the HTML comments around them stay, so
 * <!--wprm-block:h12--> ... <!--/wprm-block:h12--> encloses what block h12 printed. A block that
 * prints nothing (a condition that is not met, an empty field) leaves an empty pair. The ids are
 * the session ids of the document, so a click on the canvas selects the right node.
 *
 * Text nodes are not marked: they are part of their parent block. Shortcodes in attributes and in
 * raw text (style, script) are not nodes and are never marked, and neither are nodes that are code
 * only (an escaped shortcode, one next to an escape bracket, an element without end tag).
 *
 * The marks must not change what WordPress runs. annotate() checks that: when the marked HTML gives
 * other shortcodes than the template itself, it returns the template without marks.
 */

import { isBlock } from './document';
import { defaultIsShortcode } from './html';
import { shortcodeTree } from './wordpress';

/**
 * Kinds of nodes that are blocks on the canvas.
 */
const MARKED = [ 'shortcode', 'layout', 'element' ];

/**
 * Template HTML with a comment pair around every block.
 *
 * @param {object} doc Template document (parseTemplate).
 * @param {string} prefix Comment prefix.
 * @return {string} HTML.
 */
export function annotate( doc, prefix = 'wprm-block' ) {
	const part = doc.html;
	const inserts = [];
	part.order.forEach( ( id, index ) => {
		const node = part.nodes[ id ];
		if ( ! MARKED.includes( node.kind ) || ! isBlock( part, node ) || node.codeOnly ) {
			return;
		}
		inserts.push( { pos: node.start, open: true, index, text: `<!--${ prefix }:${ id }-->` } );
		inserts.push( { pos: node.end, open: false, index, text: `<!--/${ prefix }:${ id }-->` } );
	} );

	// Same place: closings before openings; inner blocks close first and outer blocks open first.
	inserts.sort( ( a, b ) => {
		if ( a.pos !== b.pos ) {
			return a.pos - b.pos;
		}
		if ( a.open !== b.open ) {
			return a.open ? 1 : -1;
		}
		return a.open ? a.index - b.index : b.index - a.index;
	} );

	let html = '';
	let last = 0;
	for ( const insert of inserts ) {
		html += part.source.slice( last, insert.pos ) + insert.text;
		last = insert.pos;
	}
	html += part.source.slice( last );

	// Same shortcodes, with the same content once the marks are taken out again.
	const registry = ( part.options && ( part.options.shortcodes || part.options.isShortcode ) ) || defaultIsShortcode;
	const strip = ( tree ) => tree.map( ( entry ) => ( { ...entry, text: stripAnnotations( entry.text, prefix ), children: strip( entry.children ) } ) );
	const before = JSON.stringify( shortcodeTree( part.source, registry ) );
	const after = JSON.stringify( strip( shortcodeTree( html, registry ) ) );
	return before === after ? html : part.source;
}

/**
 * Remove the comments annotate() added.
 *
 * @param {string} html HTML.
 * @param {string} prefix Comment prefix.
 * @return {string} HTML without them.
 */
export function stripAnnotations( html, prefix = 'wprm-block' ) {
	const escaped = prefix.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' );
	return html.replace( new RegExp( `<!--/?${ escaped }:[a-z0-9]+-->`, 'g' ), '' );
}
