/**
 * Reading the block marks (source/annotate.js) in the rendered canvas page: which part of the
 * page came from which block, where it is, and which block a click landed in.
 */

const MARK = /^(\/?)wprm-block:([a-z0-9]+)$/;

/**
 * Find every block's pair of marks.
 *
 * @param {Node} root Element holding the rendered template.
 * @return {object} id => { start, end } comment nodes.
 */
export function readMarks( root ) {
	const marks = {};
	if ( ! root || ! root.ownerDocument ) {
		return marks;
	}
	const doc = root.ownerDocument;
	const walker = doc.createTreeWalker( root, 128 /* NodeFilter.SHOW_COMMENT */ );
	const open = {};
	let node = walker.nextNode();
	while ( node ) {
		const match = MARK.exec( node.data );
		if ( match ) {
			if ( ! match[ 1 ] ) {
				open[ match[ 2 ] ] = node;
			} else if ( open[ match[ 2 ] ] ) {
				marks[ match[ 2 ] ] = { start: open[ match[ 2 ] ], end: node };
			}
		}
		node = walker.nextNode();
	}
	return marks;
}

/**
 * Where a block is on the canvas, in the frame's viewport, or null when it shows nothing.
 *
 * @param {object} mark { start, end }.
 * @return {object|null} { top, left, width, height }.
 */
export function markRect( mark ) {
	if ( ! mark || ! mark.start.isConnected || ! mark.end.isConnected ) {
		return null;
	}
	const range = mark.start.ownerDocument.createRange();
	try {
		range.setStartAfter( mark.start );
		range.setEndBefore( mark.end );
	} catch ( e ) {
		return null;
	}
	let top = Infinity;
	let left = Infinity;
	let right = -Infinity;
	let bottom = -Infinity;
	for ( const rect of Array.from( range.getClientRects() ) ) {
		if ( rect.width < 1 && rect.height < 1 ) {
			continue;
		}
		top = Math.min( top, rect.top );
		left = Math.min( left, rect.left );
		right = Math.max( right, rect.right );
		bottom = Math.max( bottom, rect.bottom );
	}
	if ( top === Infinity ) {
		return null;
	}
	return { top, left, width: right - left, height: bottom - top };
}

/**
 * Whether a node lies between a block's marks.
 *
 * @param {object} mark { start, end }.
 * @param {Node} node Node.
 * @return {boolean} Whether it does.
 */
function inside( mark, node ) {
	// eslint-disable-next-line no-bitwise
	return !! ( mark.start.compareDocumentPosition( node ) & 4 ) && !! ( mark.end.compareDocumentPosition( node ) & 2 );
}

/**
 * The innermost block a node belongs to.
 *
 * @param {object} marks Marks from readMarks().
 * @param {Node} node Clicked node.
 * @param {Function} depth id => nesting depth in the document.
 * @return {string|null} Block id.
 */
export function blockAt( marks, node, depth ) {
	let best = null;
	let bestDepth = -1;
	for ( const [ id, mark ] of Object.entries( marks ) ) {
		if ( inside( mark, node ) ) {
			const d = depth( id );
			if ( d > bestDepth ) {
				best = id;
				bestDepth = d;
			}
		}
	}
	return best;
}
