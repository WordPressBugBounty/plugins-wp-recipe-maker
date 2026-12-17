/**
 * Template documents: parsed HTML and CSS with stable node ids for one editing session.
 *
 * A document is a plain object and never changes; operations return a new document. Ids are
 * strings ("h12" for HTML nodes, "c7" for CSS nodes) that stay the same for a node while it
 * exists in the session, also when text before it changes or when it moves. They are not
 * stored anywhere: reopening the template gives new ids.
 */

import { applyEdits, mapToOld } from './edits';
import { parseCssTree } from './css';
import { parseHtmlTree } from './html';
import { minimalReplacement } from './text';

/**
 * Give every node of a freshly parsed tree an id, reusing ids of the previous document where the
 * position map says the node was there before.
 *
 * @param {object} tree Parsed tree { source, roots, warnings }.
 * @param {string} prefix Id prefix.
 * @param {object|null} carry { previous, map } or null.
 * @param {number} nextId First free id number.
 * @return {object} Document part.
 */
function index( tree, prefix, carry, nextId ) {
	const nodes = {};
	const order = [];
	const used = new Set();
	let counter = nextId;

	const previousByStart = new Map();
	if ( carry ) {
		for ( const id of carry.previous.order ) {
			const node = carry.previous.nodes[ id ];
			previousByStart.set( node.kind + ':' + node.start, node );
		}
	}

	const sameThing = ( before, node ) => {
		if ( before.kind !== node.kind ) {
			return false;
		}
		if ( 'shortcode' === node.kind ) {
			return before.name === node.name;
		}
		if ( 'element' === node.kind || 'layout' === node.kind ) {
			return before.tagName === node.tagName;
		}
		if ( 'declaration' === node.kind ) {
			return before.property === node.property;
		}
		return true;
	};

	const visit = ( list, parent ) => {
		const ids = [];
		for ( const raw of list ) {
			let id = null;
			if ( carry ) {
				const old = mapToOld( carry.map, raw.start );
				if ( null !== old ) {
					const before = previousByStart.get( raw.kind + ':' + old );
					if ( before && ! used.has( before.id ) && sameThing( before, raw ) ) {
						id = before.id;
					}
				}
			}
			if ( ! id ) {
				id = prefix + counter++;
			}
			used.add( id );

			const node = { ...raw, id, parent };
			delete node.children;
			const codeOnly = codeOnlyReason( raw );
			if ( codeOnly ) {
				node.codeOnly = codeOnly;
			}
			if ( node.propertyComment ) {
				node.propertyComment = null; // Filled below with the comment's id.
			}
			nodes[ id ] = node;
			order.push( id );
			raw.id = id;
			if ( raw.children ) {
				node.children = visit( raw.children, id );
			}
			ids.push( id );
		}
		return ids;
	};

	const roots = visit( tree.roots, null );

	// Property comment links by id.
	const link = ( list ) => {
		for ( const raw of list ) {
			if ( raw.propertyComment ) {
				nodes[ raw.id ].propertyComment = raw.propertyComment.id;
				nodes[ raw.propertyComment.id ].declaration = raw.id;
			}
			if ( raw.children ) {
				link( raw.children );
			}
		}
	};
	link( tree.roots );

	return {
		source: tree.source,
		roots,
		nodes,
		order,
		warnings: tree.warnings,
		nextId: counter,
	};
}

/**
 * Why a node can only be changed as code, or null: raw text, an element whose end was inferred
 * (no end tag), a shortcode that one more bracket would turn into text, a shortcode with half an
 * HTML element in it.
 *
 * @param {object} node Parsed node.
 * @return {string|null} Reason.
 */
function codeOnlyReason( node ) {
	if ( 'raw' === node.kind ) {
		return node.reason || 'raw';
	}
	if ( node.implicitEnd ) {
		return 'inferred-end';
	}
	if ( node.escapeAdjacent ) {
		return 'escape';
	}
	if ( node.htmlCrosses ) {
		return 'html-crosses-shortcode';
	}
	return null;
}

/**
 * Parse template HTML into a document part.
 *
 * @param {string} source HTML.
 * @param {object} options { shortcodes } or { isShortcode }, see parseHtmlTree().
 * @param {object|null} carry Previous part and position map.
 * @param {number} nextId First free id number.
 * @return {object} HTML document part.
 */
export function parseHtml( source, options = {}, carry = null, nextId = 1 ) {
	const part = index( parseHtmlTree( source, options ), 'h', carry, nextId );
	part.options = options;
	return part;
}

/**
 * Parse template CSS into a document part.
 *
 * @param {string} source CSS.
 * @param {object|null} carry Previous part and position map.
 * @param {number} nextId First free id number.
 * @return {object} CSS document part.
 */
export function parseCss( source, carry = null, nextId = 1 ) {
	return index( parseCssTree( source ), 'c', carry, nextId );
}

/**
 * Parse a template.
 *
 * @param {object} template { html, css }.
 * @param {object} options { shortcodes }: the shortcode names registered on the site, which the
 *                         editor gets from the overview route. Without it, the shortcodes of
 *                         blocks.json count.
 * @return {object} Document { html, css }.
 */
export function parseTemplate( template, options = {} ) {
	return {
		html: parseHtml( template.html || '', options ),
		css: parseCss( template.css || '' ),
	};
}

/**
 * Apply text edits to one part of a document and parse again, keeping ids.
 *
 * @param {object} doc Document.
 * @param {string} which "html" or "css".
 * @param {Array} edits Edits in the part's current offsets.
 * @return {object} New document.
 */
export function editPart( doc, which, edits ) {
	if ( ! edits.length ) {
		return doc;
	}
	const part = doc[ which ];
	const { source, map } = applyEdits( part.source, edits );
	const carry = { previous: part, map };
	const next = 'html' === which
		? parseHtml( source, part.options, carry, part.nextId )
		: parseCss( source, carry, part.nextId );
	return { ...doc, [ which ]: next };
}

/**
 * Replace the whole source of one part, keeping ids outside the changed range.
 *
 * @param {object} doc Document.
 * @param {string} which "html" or "css".
 * @param {string} text New source.
 * @return {object} New document.
 */
export function setPartSource( doc, which, text ) {
	const replacement = minimalReplacement( doc[ which ].source, text );
	return replacement ? editPart( doc, which, [ replacement ] ) : doc;
}

/**
 * The template text of a document.
 *
 * @param {object} doc Document.
 * @return {object} { html, css }.
 */
export function serialize( doc ) {
	return { html: doc.html.source, css: doc.css.source };
}

/**
 * Source text of a node.
 *
 * @param {object} part Document part.
 * @param {string} id Node id.
 * @return {string} Text.
 */
export function nodeText( part, id ) {
	const node = part.nodes[ id ];
	return part.source.slice( node.start, node.end );
}

/**
 * Whether a node is a block: something the outline shows and that can be moved. Whitespace-only
 * text is formatting, not a block.
 *
 * @param {object} part HTML document part.
 * @param {object} node Node.
 * @return {boolean} Whether it is a block.
 */
export function isBlock( part, node ) {
	if ( 'text' === node.kind ) {
		return '' !== part.source.slice( node.start, node.end ).trim();
	}
	return true;
}

/**
 * Block children of a parent (or of the root when parentId is null).
 *
 * @param {object} part HTML document part.
 * @param {string|null} parentId Parent id.
 * @return {Array} Child ids that are blocks.
 */
export function blockChildren( part, parentId ) {
	const ids = null === parentId ? part.roots : ( part.nodes[ parentId ].children || [] );
	return ids.filter( ( id ) => isBlock( part, part.nodes[ id ] ) );
}

/**
 * Whether a node can hold children: elements with an end tag, layout elements and enclosing
 * shortcodes.
 *
 * @param {object} node Node.
 * @return {boolean} Whether children can be added.
 */
export function canHoldChildren( node ) {
	if ( 'shortcode' === node.kind ) {
		return !! node.close;
	}
	if ( 'element' === node.kind || 'layout' === node.kind ) {
		return !! node.endTag;
	}
	return false;
}

/**
 * Whether ancestorId is the node itself or one of its ancestors.
 *
 * @param {object} part Document part.
 * @param {string} ancestorId Possible ancestor.
 * @param {string|null} id Node id.
 * @return {boolean} Whether it contains the node.
 */
export function contains( part, ancestorId, id ) {
	let current = id;
	while ( current ) {
		if ( current === ancestorId ) {
			return true;
		}
		current = part.nodes[ current ].parent;
	}
	return false;
}

/**
 * Node ids at an offset, outermost first.
 *
 * @param {object} part Document part.
 * @param {number} offset Offset.
 * @return {Array} Ids.
 */
export function nodesAt( part, offset ) {
	const path = [];
	let list = part.roots;
	while ( list ) {
		const id = list.find( ( candidate ) => {
			const node = part.nodes[ candidate ];
			return node.start <= offset && offset < node.end;
		} );
		if ( ! id ) {
			break;
		}
		path.push( id );
		list = part.nodes[ id ].children;
	}
	return path;
}
