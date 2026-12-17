/**
 * Taking changes of a draft back, one line of "Your draft" (History panel) at a time, or all of
 * them. No React.
 *
 * A line of readerChanges() names what it is about (its `ref`). From that, a reverted draft is
 * built on the draft's text with the published document's ids (comparableDocs()), so the block
 * the line names is found again. A revert is only offered when it is clean: the draft that comes
 * out lists exactly the other lines. Where taking one line back alone is not well defined (it
 * depends on another line, or the text cannot be put back as it was), the line gets no revert;
 * "Undo all changes" always works.
 */
import { applyOperation, blockChildren, contains, describeChanges, serialize } from '../source';
import { editPart } from '../source/document';
import { diffReplacements, isOwnLine, lineEnd, lineEnding, lineIndent, lineStart } from '../source/text';
import { comparableDocs, readerChanges } from './changes';
import { getFontsAfterCssChange } from './template-fonts';

/**
 * The opening tag of a block: [ start, end ] in its part's source.
 *
 * @param {object} node Shortcode, layout or element node.
 * @return {Array|null} Range, or null for other nodes.
 */
function openingTag( node ) {
	if ( 'shortcode' === node.kind && node.open ) {
		return [ node.start, node.open.end ];
	}
	if ( ( 'layout' === node.kind || 'element' === node.kind ) && node.startTag ) {
		return [ node.startTag.start, node.startTag.end ];
	}
	return null;
}

/**
 * Where a block of the published document goes back to in the draft: its parent there and the
 * position among that parent's blocks, after the last block that is before it in the published
 * document and still under the same parent in the draft.
 *
 * @param {object} before Published HTML part.
 * @param {object} after Draft HTML part (same ids).
 * @param {string} id Block id in the published document.
 * @param {string|null} draftId The same block's id in the draft, when it is there.
 * @param {Map} counterparts Draft id => published id of the blocks on both sides (describeChanges()).
 * @return {object|null} { parent, index } (parent as a draft id), or null when its parent is not in
 *                       the draft.
 */
function placeOf( before, after, id, draftId, counterparts ) {
	const toAfter = new Map( Array.from( counterparts, ( [ afterId, beforeId ] ) => [ beforeId, afterId ] ) );
	const published = before.nodes[ id ].parent;
	const parent = null === published ? null : toAfter.get( published );
	if ( undefined === parent || ( null !== parent && ! after.nodes[ parent ] ) ) {
		return null;
	}
	const siblings = blockChildren( before, published );
	const there = blockChildren( after, parent ).filter( ( other ) => other !== draftId ).map( ( other ) => counterparts.get( other ) );
	let index = 0;
	for ( const other of siblings.slice( 0, siblings.indexOf( id ) ) ) {
		const at = there.indexOf( other );
		if ( -1 !== at ) {
			index = at + 1;
		}
	}
	return { parent, index };
}

/**
 * The edit that puts a removed block back with the published text around it: its own lines as
 * they were published, indentation included, next to the block it follows or precedes in the
 * draft. Null when the block did not have its own lines, or its neighbours in the draft do not.
 *
 * @param {object} before Published HTML part.
 * @param {object} after Draft HTML part.
 * @param {object} node The published block.
 * @param {object} place { parent, index } from placeOf().
 * @return {object|null} Edit { start, end, text }.
 */
function reinsertEdit( before, after, node, place ) {
	if ( ! isOwnLine( before.source, node.start, node.end ) ) {
		return null;
	}
	const text = before.source.slice( lineStart( before.source, node.start ), lineEnd( before.source, node.end ) ).replace( /\r$/, '' );
	const draft = after.source;
	const eol = lineEnding( draft );
	const siblings = blockChildren( after, place.parent );
	if ( place.index < siblings.length ) {
		const next = after.nodes[ siblings[ place.index ] ];
		if ( isOwnLine( draft, next.start, next.end ) ) {
			const at = lineStart( draft, next.start );
			return { start: at, end: at, text: text + eol };
		}
		return null;
	}
	if ( siblings.length ) {
		const previous = after.nodes[ siblings[ siblings.length - 1 ] ];
		if ( isOwnLine( draft, previous.start, previous.end ) ) {
			let at = lineEnd( draft, previous.end );
			at -= '\r' === draft[ at - 1 ] ? 1 : 0;
			return { start: at, end: at, text: eol + text };
		}
		return null;
	}
	if ( null !== place.parent ) {
		// The only block of its container: on its own line before the closing tag's line.
		const parent = after.nodes[ place.parent ];
		const content = draft.slice( parent.contentStart, parent.contentEnd );
		const at = lineStart( draft, parent.contentEnd );
		if ( content.includes( '\n' ) && '' === content.trim() && at > parent.contentStart ) {
			return { start: at, end: at, text: text + eol };
		}
	}
	return null;
}

/**
 * Whether two HTML texts differ only in the whitespace between tags (and shortcodes).
 *
 * @param {string} a HTML.
 * @param {string} b HTML.
 * @return {boolean} Whether they do.
 */
function sameBesidesWhitespace( a, b ) {
	const squeeze = ( html ) => html.replace( /([>\]])\s+(?=[<[])/g, '$1' ).trim();
	return squeeze( a ) === squeeze( b );
}

/**
 * An HTML text as its pieces and the whitespace between them: a piece ends at a tag's or
 * shortcode's end that the next one follows, so gaps[ i ] (possibly empty) is between text[ i ]
 * and text[ i + 1 ]. The whitespace around the whole text is lead and trail.
 *
 * @param {string} html HTML.
 * @return {object} { text, gaps, lead, trail }.
 */
function pieces( html ) {
	const lead = /^\s*/.exec( html )[ 0 ];
	const body = html.slice( lead.length ).replace( /\s+$/, '' );
	const text = [];
	const gaps = [];
	const boundary = /([>\]])(\s*)(?=[<[])/g;
	let from = 0;
	let match;
	while ( ( match = boundary.exec( body ) ) ) {
		text.push( body.slice( from, match.index + 1 ) );
		gaps.push( match[ 2 ] );
		from = match.index + 1 + match[ 2 ].length;
	}
	text.push( body.slice( from ) );
	return { text, gaps, lead, trail: html.slice( lead.length + body.length ) };
}

/**
 * For each piece of one text, the piece of another text it is (its index there), or -1. Pieces in
 * the same order on both sides are paired first; what is left between two pairs is paired one to
 * one when both sides have as many (a tag that changed).
 *
 * @param {Array} a Pieces.
 * @param {Array} b Pieces of the other text.
 * @return {Array} Index in b for each piece of a.
 */
function pairPieces( a, b ) {
	const table = Array.from( { length: a.length + 1 }, () => new Uint32Array( b.length + 1 ) );
	for ( let i = a.length - 1; i >= 0; i-- ) {
		for ( let j = b.length - 1; j >= 0; j-- ) {
			table[ i ][ j ] = a[ i ] === b[ j ] ? table[ i + 1 ][ j + 1 ] + 1 : Math.max( table[ i + 1 ][ j ], table[ i ][ j + 1 ] );
		}
	}
	const at = new Array( a.length ).fill( -1 );
	const pairRest = ( fromA, toA, fromB, toB ) => {
		if ( toA - fromA === toB - fromB ) {
			for ( let k = 0; k < toA - fromA; k++ ) {
				at[ fromA + k ] = fromB + k;
			}
		}
	};
	let i = 0;
	let j = 0;
	let restA = 0;
	let restB = 0;
	while ( i < a.length && j < b.length ) {
		if ( a[ i ] === b[ j ] ) {
			pairRest( restA, i, restB, j );
			at[ i ] = j;
			i++;
			j++;
			restA = i;
			restB = j;
		} else if ( table[ i + 1 ][ j ] >= table[ i ][ j + 1 ] ) {
			i++;
		} else {
			j++;
		}
	}
	pairRest( restA, a.length, restB, b.length );
	return at;
}

/**
 * Whether the whitespace in which a reverted HTML still differs from the published HTML all comes
 * from the revert itself (a block put back next to neighbours that are indented otherwise).
 * Whitespace that was in the draft before, between the same two pieces, is the person's own edit
 * in the code (a space typed between two tags): with it, the reverted HTML is kept as it is.
 *
 * @param {string} published Published HTML.
 * @param {string} draft The draft's HTML before the revert.
 * @param {string} reverted The HTML after it, the same as the published one besides whitespace.
 * @return {boolean} Whether the published HTML can take its place.
 */
function spacingIsFromRevert( published, draft, reverted ) {
	if ( draft === reverted ) {
		return false;
	}
	const before = pieces( published );
	const old = pieces( draft );
	const now = pieces( reverted );
	if ( before.text.length !== now.text.length || now.text.length * old.text.length > 4000000 ) {
		return false;
	}
	const at = pairPieces( now.text, old.text );
	const last = now.text.length - 1;
	if ( now.lead !== before.lead && 0 === at[ 0 ] && now.lead === old.lead ) {
		return false;
	}
	if ( now.trail !== before.trail && old.text.length - 1 === at[ last ] && now.trail === old.trail ) {
		return false;
	}
	return ! now.gaps.some( ( gap, index ) => gap !== before.gaps[ index ] && -1 !== at[ index ] && at[ index + 1 ] === at[ index ] + 1 && gap === old.gaps[ at[ index ] ] );
}

/**
 * A block's published text, its later lines without the published indentation (the insert adds
 * the draft's).
 *
 * @param {object} before Published HTML part.
 * @param {object} node Node.
 * @return {string} Text.
 */
function unindented( before, node ) {
	const text = before.source.slice( node.start, node.end );
	const indent = lineIndent( before.source, node.start );
	return indent ? text.replace( new RegExp( '\\n' + indent.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' ), 'g' ), '\n' ) : text;
}

/**
 * The draft with one line taken back, before checking it.
 *
 * @param {object} published { name, html, css }.
 * @param {object} content { name, doc }.
 * @param {object} line Line of readerChanges().
 * @param {object} options Parser options.
 * @return {object|null} { name, html, css } or null.
 */
function candidate( published, content, line, options ) {
	const ref = line.ref || {};
	if ( 'name' === ref.kind ) {
		return { name: published.name || '', html: content.doc.html.source, css: content.doc.css.source };
	}
	const { before, after } = comparableDocs( published, content.doc, options );
	const counterparts = describeChanges( before, after ).counterparts;
	let doc = null;
	switch ( ref.kind ) {
		case 'property':
			doc = applyOperation( after, { type: 'setProperty', property: ref.id, value: ref.from } );
			break;
		case 'block': {
			const node = after.html.nodes[ ref.id ];
			const old = before.html.nodes[ ref.id ];
			if ( ! node ) {
				return null;
			}
			const range = openingTag( node );
			const oldRange = old && old.kind === node.kind ? openingTag( old ) : null;
			if ( range && oldRange ) {
				// The opening tag as it was, character for character.
				doc = editPart( after, 'html', [ { start: range[ 0 ], end: range[ 1 ], text: before.html.source.slice( oldRange[ 0 ], oldRange[ 1 ] ) } ] );
			} else if ( 'shortcode' === node.kind && ref.attributes.every( ( attribute ) => attribute.name ) ) {
				// Moved by hand in the code (paired by name): its settings set back one by one.
				doc = after;
				for ( const attribute of ref.attributes ) {
					doc = applyOperation( doc, null === attribute.from
						? { type: 'removeAttribute', id: ref.id, name: attribute.name }
						: { type: 'setAttribute', id: ref.id, name: attribute.name, value: attribute.from } );
				}
			}
			break;
		}
		case 'added':
			doc = after.html.nodes[ ref.id ] ? applyOperation( after, { type: 'removeBlock', id: ref.id } ) : null;
			break;
		case 'removed': {
			// Back with the published text around it; where that cannot be placed, with the draft's
			// indentation.
			const node = before.html.nodes[ ref.id ];
			const place = node ? placeOf( before.html, after.html, ref.id, null, counterparts ) : null;
			if ( place ) {
				const edit = reinsertEdit( before.html, after.html, node, place );
				doc = edit
					? editPart( after, 'html', [ edit ] )
					: applyOperation( after, { type: 'insertBlock', parent: place.parent, index: place.index, text: unindented( before.html, node ) } );
			}
			break;
		}
		case 'moved': {
			// Back under its published parent, after the same block as there. A block moved by
			// hand in the code has another id in the draft (ref.id) than published (ref.from).
			const from = ref.from || ref.id;
			if ( before.html.nodes[ from ] && after.html.nodes[ ref.id ] ) {
				const place = placeOf( before.html, after.html, from, ref.id, counterparts );
				if ( place && ! ( null !== place.parent && contains( after.html, ref.id, place.parent ) ) ) {
					doc = applyOperation( after, { type: 'moveBlock', id: ref.id, parent: place.parent, index: place.index } );
				}
			}
			break;
		}
		case 'otherHtml':
			// Only listed when nothing else in the HTML changed: the published HTML.
			doc = { ...after, html: before.html };
			break;
		case 'otherCss': {
			// The published CSS, with the template styles as the draft has them.
			doc = { ...after, css: before.css };
			for ( const property of getChangedProperties( published, content, options ) ) {
				doc = applyOperation( doc, { type: 'setProperty', property: property.ref.id, value: property.to } );
			}
			break;
		}
		default:
			return null;
	}
	if ( ! doc ) {
		return null;
	}
	// Only the whitespace between tags differs from the published HTML, and the revert left it (a
	// block put back where its neighbours are indented otherwise): the published HTML, so nothing
	// is left to review. Whitespace the person changed in the code stays.
	const publishedHtml = published.html || '';
	const html = doc.html.source !== publishedHtml && sameBesidesWhitespace( doc.html.source, publishedHtml ) && spacingIsFromRevert( publishedHtml, after.html.source, doc.html.source ) ? publishedHtml : doc.html.source;
	return { name: content.name || '', html, css: doc.css.source };
}

/**
 * The template style lines of the draft.
 *
 * @param {object} published Published template.
 * @param {object} content Draft content.
 * @param {object} options Parser options.
 * @return {Array} Lines with ref.kind "property".
 */
function getChangedProperties( published, content, options ) {
	return readerChanges( published, content, options ).filter( ( line ) => line.ref && 'property' === line.ref.kind );
}

const lineKey = ( line ) => `${ line.title }\u0000${ line.detail }`;

/**
 * Whether the reverted draft lists exactly the other lines. A change in the code that another
 * line hid ("Other changes made in the code" is only listed when nothing else is) may show up.
 *
 * @param {Array} lines Lines before.
 * @param {object} line The line taken back.
 * @param {Array} next Lines after.
 * @return {boolean} Whether it is clean.
 */
function onlyThatLine( lines, line, next ) {
	const expected = lines.filter( ( other ) => other !== line ).map( lineKey ).sort();
	const got = next.filter( ( other ) => ! ( other.ref && [ 'otherHtml', 'otherCss' ].includes( other.ref.kind ) && ! lines.some( ( old ) => old.ref && old.ref.kind === other.ref.kind ) ) ).map( lineKey ).sort();
	return expected.length === got.length && expected.every( ( key, index ) => key === got[ index ] );
}

/**
 * Lines of the draft, each with `revert`: the draft's { name, html, css } with that line taken
 * back, or null when it cannot be taken back alone.
 *
 * @param {object} published Published template ({ name, html, css }).
 * @param {object} content Draft content ({ name, doc }).
 * @param {object} options Parser options ({ shortcodes, data }).
 * @return {Array} Lines.
 */
export function revertibleChanges( published, content, options = {} ) {
	const lines = readerChanges( published, content, options );
	return lines.map( ( line ) => {
		let reverted = null;
		try {
			reverted = candidate( published, content, line, options );
		} catch ( error ) {
			reverted = null;
		}
		if ( reverted ) {
			const next = readerChanges( published, { name: reverted.name, doc: { html: { source: reverted.html }, css: { source: reverted.css } } }, options );
			if ( ! onlyThatLine( lines, line, next ) ) {
				reverted = null;
			}
		}
		return { ...line, revert: reverted };
	} );
}

/**
 * Put new text into the editor's document, keeping the ids of everything that did not change (so
 * the selection and the outline stay).
 *
 * @param {object} doc The editor's document.
 * @param {object} text { html, css }.
 * @return {object} Document.
 */
export function withText( doc, text ) {
	let next = editPart( doc, 'html', diffReplacements( doc.html.source, text.html ) );
	next = editPart( next, 'css', diffReplacements( next.css.source, text.css ) );
	return next;
}

/**
 * The content change that takes one line back.
 *
 * The fonts the template loads follow its CSS, as when a font is changed in the inspector: a font
 * the reverted CSS starts using again is loaded again, one it no longer uses is dropped
 * (getFontsAfterCssChange()). When the result loads the published fonts, or the whole template is
 * the published one again, it is the published list.
 *
 * @param {object} published Published template ({ name, html, css, fonts }).
 * @param {object} content Draft content.
 * @param {object} reverted { name, html, css } from revertibleChanges().
 * @param {object} fonts { families: font key => family name, start: the list a change starts from
 *                       (loadedFonts()) } or null to leave the fonts out.
 * @return {object} Changed keys of the content: { name, doc }, and fonts when they change.
 */
export function revertChange( published, content, reverted, fonts = null ) {
	const changed = { name: reverted.name, doc: withText( content.doc, reverted ) };
	const publishedFonts = Array.isArray( published.fonts ) ? published.fonts : [];
	if ( reverted.name === ( published.name || '' ) && reverted.html === ( published.html || '' ) && reverted.css === ( published.css || '' ) ) {
		// The last change of the template taken back: the fonts it loads follow.
		changed.fonts = publishedFonts;
		return changed;
	}
	if ( fonts && fonts.families ) {
		const list = Array.isArray( content.fonts ) ? content.fonts : [];
		const next = getFontsAfterCssChange( {
			fonts: list,
			start: Array.isArray( fonts.start ) ? fonts.start : list,
			cssBefore: serialize( content.doc ).css,
			cssAfter: reverted.css,
			families: fonts.families,
		} );
		if ( next !== list ) {
			const same = next.length === publishedFonts.length && next.every( ( font ) => publishedFonts.includes( font ) );
			changed.fonts = same ? publishedFonts : next;
		}
	}
	return changed;
}

/**
 * The content change that puts the whole draft back to what readers see: the template, and the
 * places and site styles it would change.
 *
 * @param {object} base The published template as editor content (contentFrom( template )).
 * @param {object} content Draft content.
 * @return {object} Changed keys of the content.
 */
export function revertAll( base, content ) {
	return {
		name: base.name,
		doc: withText( content.doc, serialize( base.doc ) ),
		fonts: base.fonts,
		places: base.places,
		siteStyles: base.siteStyles,
	};
}
