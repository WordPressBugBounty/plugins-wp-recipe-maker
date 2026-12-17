/**
 * Places a block can go ("spots"): the lines between blocks of the template, and the inside of an
 * empty container. The Add window, its "Change place" list, the plus between blocks on the canvas
 * and "Move to…" all work with them. No React, no DOM.
 *
 * A spot is { key, parent, index, depth, prev, next }: the parent block (null for the top of the
 * template), the index among that parent's block children as insertBlock and moveBlock count them
 * (without the block being moved), the depth as the outline indents it, and the blocks before and
 * after it (null at the start or end).
 *
 * A spot's key is made of the blocks around it (parent, before, after), not of its index: a place
 * chosen in a window stays "after Notes" while Notes is there, whatever an undo, a redo or another
 * add changes elsewhere (resolveSpot).
 */
import { blockChildren, canHoldChildren, contains, sharesLine } from '../source';
import { t } from '../i18n';
import { blockInfo, containerSummary, describeNode, layoutInfo, outlineChildren } from './describe';

// Elements that hold blocks the way a container does. A heading or a paragraph holds text, so
// blocks never go inside one.
const BOX_TAGS = [ 'div', 'section', 'article', 'header', 'footer', 'aside', 'main', 'figure', 'details', 'nav' ];

/**
 * Whether blocks can go inside a block: containers, columns, boxes and the enclosing shortcodes
 * that hold blocks (Expandable, Condition). A column container holds only its columns, and a
 * block written in a way only the code can change takes nothing.
 *
 * @param {object} part HTML part.
 * @param {string} id Block id.
 * @return {boolean} Whether it does.
 */
export function takesBlocks( part, id ) {
	const node = part.nodes[ id ];
	if ( ! node || node.codeOnly || ! canHoldChildren( node ) ) {
		return false;
	}
	if ( 'layout' === node.kind ) {
		return 'column-container' !== node.layout;
	}
	if ( 'shortcode' === node.kind ) {
		return true === blockInfo( node.name ).encloses;
	}
	return 'element' === node.kind && BOX_TAGS.includes( node.tagName.toLowerCase() );
}

/**
 * The block the whole template sits in, when there is exactly one: blocks go inside it, never
 * next to it.
 *
 * @param {object} part HTML part.
 * @return {string|null} Id.
 */
export function outerBlock( part ) {
	const roots = outlineChildren( part, null );
	if ( 1 === roots.length && 'shortcode' !== part.nodes[ roots[ 0 ] ].kind && takesBlocks( part, roots[ 0 ] ) ) {
		return roots[ 0 ];
	}
	return null;
}

/**
 * Key of a spot: the blocks around it.
 *
 * @param {string|null} parent Parent id.
 * @param {string|null} prev Block before it.
 * @param {string|null} next Block after it.
 * @return {string} Key.
 */
export const spotKey = ( parent, prev, next ) => `${ parent || 'top' }|${ prev || '' }|${ next || '' }`;

/**
 * What a spot is anchored to, to find it again after the document changed.
 *
 * @param {object} spot Spot.
 * @return {object} { parent, prev, next }.
 */
export const spotAnchor = ( spot ) => ( { parent: spot.parent ?? null, prev: spot.prev || null, next: spot.next || null } );

/**
 * Whether a block is a column container the editor can change.
 *
 * @param {object} part HTML part.
 * @param {string} id Block id.
 * @return {boolean} Whether it is.
 */
function isColumns( part, id ) {
	const node = part.nodes[ id ];
	return !! node && 'layout' === node.kind && 'column-container' === node.layout && ! node.codeOnly;
}

/**
 * Whether a block is a column (of a column container).
 *
 * @param {object} part HTML part.
 * @param {string} id Block id.
 * @return {boolean} Whether it is.
 */
export function isColumn( part, id ) {
	const node = part.nodes[ id ];
	return !! node && 'layout' === node.kind && 'column' === node.layout;
}

/**
 * Every place in reading order, with the rows of the blocks between them, as the "Where should
 * it go?" list shows them: [ { type: 'row', id, depth } | { type: 'here', id, depth } |
 * { type: 'spot', ...spot } ].
 *
 * While a block is moved, its own row is in the list as 'here' (where it is now), and the places
 * that would not move it are left out: the two right next to it, and those with only text on the
 * same line between them and it (it changes places around that text, see reorderAroundText). The
 * places inside it are left out too. A column goes only among the columns of a column container;
 * every other block never goes directly into a column container, only into its columns.
 *
 * @param {object} part HTML part.
 * @param {object} options { moving: id of a block being moved }.
 * @return {Array} Entries.
 */
export function spotEntries( part, { moving = null } = {} ) {
	const entries = [];
	const outer = outerBlock( part );
	const movingColumn = !! moving && isColumn( part, moving );
	const visit = ( parent, depth ) => {
		const children = outlineChildren( part, parent );
		const all = blockChildren( part, parent );
		const others = children.filter( ( id ) => id !== moving );
		const counted = all.filter( ( id ) => id !== moving );
		let offers;
		if ( movingColumn ) {
			offers = null !== parent && isColumns( part, parent );
		} else {
			offers = null === parent ? ! outer : takesBlocks( part, parent );
		}
		// Where the moved block is among the others, when it is in this parent: the gap it fills.
		const hereAt = moving ? children.indexOf( moving ) : -1;
		const hereGap = hereAt;
		// A gap that would not move the block: next to it, or only text on its line between.
		const still = ( gap ) => {
			if ( hereGap < 0 ) {
				return false;
			}
			if ( gap === hereGap ) {
				return true;
			}
			const between = gap < hereGap ? others.slice( gap, hereGap ) : others.slice( hereGap, gap );
			if ( ! between.every( ( id ) => 'text' === part.nodes[ id ].kind ) ) {
				return false;
			}
			const from = all.indexOf( moving );
			const to = all.indexOf( gap < hereGap ? between[ 0 ] : between[ between.length - 1 ] );
			return sharesLine( part, all, Math.min( from, to ), Math.max( from, to ) );
		};
		const spot = ( gap ) => {
			const prev = others[ gap - 1 ] || null;
			const next = others[ gap ] || null;
			const index = next ? counted.indexOf( next ) : ( prev ? counted.indexOf( prev ) + 1 : counted.length );
			entries.push( { type: 'spot', key: spotKey( parent, prev, next ), parent, index, depth, prev, next } );
		};
		const gapAt = ( gap ) => {
			if ( gap === hereGap ) {
				entries.push( { type: 'here', id: moving, depth } );
			}
			if ( offers && ! still( gap ) ) {
				spot( gap );
			}
		};
		others.forEach( ( id, at ) => {
			gapAt( at );
			entries.push( { type: 'row', id, depth } );
			// Into blocks that take blocks, and into a column container to reach its columns.
			if ( takesBlocks( part, id ) || isColumns( part, id ) ) {
				visit( id, depth + 1 );
			}
		} );
		gapAt( others.length );
	};
	visit( null, 0 );
	return entries;
}

/**
 * Every place in reading order.
 *
 * @param {object} part HTML part.
 * @param {object} options { moving }.
 * @return {Array} Spots.
 */
export function spotList( part, options = {} ) {
	return spotEntries( part, options ).filter( ( entry ) => 'spot' === entry.type );
}

/**
 * The place right after a block (in its parent), or null when nothing can go there.
 *
 * @param {object} part HTML part.
 * @param {string} id Block id.
 * @return {object|null} Spot.
 */
export function spotAfter( part, id ) {
	const node = part.nodes[ id ];
	if ( ! node ) {
		return null;
	}
	return spotList( part ).find( ( spot ) => spot.prev === id && spot.parent === ( node.parent ?? null ) ) || null;
}

/**
 * The place at the end of the template: inside the block it sits in, when there is one.
 *
 * @param {object} part HTML part.
 * @return {object} Spot.
 */
export function endSpot( part ) {
	const outer = outerBlock( part );
	const spots = spotList( part ).filter( ( spot ) => spot.parent === outer );
	return spots[ spots.length - 1 ] || { key: spotKey( outer, null, null ), parent: outer, index: 0, depth: outer ? 1 : 0, prev: null, next: null };
}

/**
 * Where "Add block" puts a block before anyone chose a place: after the selected block, or at the
 * end of the template when nothing (or a block that takes nothing next to it) is selected.
 *
 * @param {object} part HTML part.
 * @param {string|null} selection Selected id.
 * @return {object} Spot.
 */
export function defaultSpot( part, selection ) {
	const after = selection ? spotAfter( part, selection ) : null;
	return after || endSpot( part );
}

/**
 * The spot with a key in the current document (null when there is none).
 *
 * @param {object} part HTML part.
 * @param {string} key Spot key.
 * @param {object} options { moving }.
 * @return {object|null} Spot.
 */
export function findSpot( part, key, options = {} ) {
	return spotList( part, options ).find( ( spot ) => spot.key === key ) || null;
}

/**
 * A place chosen earlier, found again after the document changed: the same blocks around it, or
 * else still right after the block it was after, or right before the block it was before. Null
 * when the blocks it was anchored to are all gone.
 *
 * @param {object} part HTML part.
 * @param {object} anchor spotAnchor().
 * @param {object} options { moving }.
 * @return {object|null} Spot.
 */
export function resolveSpot( part, anchor, options = {} ) {
	if ( ! anchor ) {
		return null;
	}
	const list = spotList( part, options );
	const key = spotKey( anchor.parent, anchor.prev, anchor.next );
	const exact = list.find( ( spot ) => spot.key === key );
	if ( exact ) {
		return exact;
	}
	if ( anchor.prev && part.nodes[ anchor.prev ] ) {
		const after = list.find( ( spot ) => spot.prev === anchor.prev );
		if ( after ) {
			return after;
		}
	}
	if ( anchor.next && part.nodes[ anchor.next ] ) {
		const before = list.find( ( spot ) => spot.next === anchor.next );
		if ( before ) {
			return before;
		}
	}
	if ( ! anchor.prev && ! anchor.next && ( null === anchor.parent || part.nodes[ anchor.parent ] ) ) {
		// An empty container that holds blocks now: at its end.
		const inside = list.filter( ( spot ) => spot.parent === anchor.parent );
		return inside[ inside.length - 1 ] || null;
	}
	return null;
}

/**
 * Where a block is now: { key, parent, index, prev, next } as a spot of the list made while
 * moving it would be (that list leaves it out, see spotEntries).
 *
 * @param {object} part HTML part.
 * @param {string} id Block id.
 * @return {object|null} Spot.
 */
export function currentSpot( part, id ) {
	const node = part.nodes[ id ];
	if ( ! node ) {
		return null;
	}
	const parent = node.parent ?? null;
	const index = blockChildren( part, parent ).indexOf( id );
	const siblings = outlineChildren( part, parent );
	const at = siblings.indexOf( id );
	const prev = siblings[ at - 1 ] || null;
	const next = siblings[ at + 1 ] || null;
	return { key: spotKey( parent, prev, next ), parent, index, prev, next };
}

/**
 * The operation that moves a block to a spot of the list made while moving it, or null when the
 * spot is where the block is, or inside it.
 *
 * @param {object} part HTML part.
 * @param {string} id Block id.
 * @param {object} spot Spot.
 * @return {object|null} moveBlock operation.
 */
export function moveToSpot( part, id, spot ) {
	if ( ! spot || ! part.nodes[ id ] || ( spot.parent && contains( part, id, spot.parent ) ) ) {
		return null;
	}
	const here = currentSpot( part, id );
	if ( here && here.parent === ( spot.parent ?? null ) && here.index === spot.index ) {
		return null;
	}
	return { type: 'moveBlock', id, parent: spot.parent, index: spot.index };
}

/**
 * Names of a list of things: "A", "A and B", "A, B and C".
 *
 * @param {Array} names Names.
 * @return {string} Text.
 */
export function joinNames( names ) {
	if ( names.length < 2 ) {
		return names[ 0 ] || '';
	}
	return t( '%list% and %last%', { list: names.slice( 0, -1 ).join( ', ' ), last: names[ names.length - 1 ] } );
}

/**
 * Whether a block's name says nothing about it ("Container", "Box", "Column"): such a block is
 * named after what it holds.
 *
 * @param {object} part HTML part.
 * @param {string} id Block id.
 * @return {boolean} Whether it does.
 */
function genericName( part, id ) {
	const node = part.nodes[ id ];
	const info = describeNode( part, id );
	if ( 'layout' === node.kind ) {
		return [ layoutInfo( node.layout ).name, t( 'Container' ) ].includes( info.name );
	}
	return 'element' === node.kind && ( [ t( 'Box' ), t( 'Section' ) ].includes( info.name ) || info.name.startsWith( '<' ) );
}

/**
 * What a container holds, in at most two names: "Ingredients and Instructions" ('' when it holds
 * nothing with a name).
 *
 * @param {object} part HTML part.
 * @param {string} id Container id.
 * @return {string} Names.
 */
export function contentNames( part, id ) {
	const summary = containerSummary( part, id, 2 );
	return summary ? joinNames( summary.split( ', ' ).filter( ( name ) => '…' !== name ) ) : '';
}

/**
 * Whether a block is named after what it holds in the place sentences (a container without a
 * name of its own).
 *
 * @param {object} part HTML part.
 * @param {string} id Block id.
 * @return {boolean} Whether it is.
 */
function namedByContents( part, id ) {
	const node = part.nodes[ id ];
	return 'shortcode' !== node.kind && canHoldChildren( node ) && genericName( part, id ) && '' !== contentNames( part, id );
}

/**
 * A block's name for the place sentences: its own name, or for a container without a name of its
 * own, what it holds, with at most two names ("the section with Ingredients and Instructions",
 * "the column with Image and Name").
 *
 * @param {object} part HTML part.
 * @param {string} id Block id.
 * @return {string} Name.
 */
export function blockName( part, id ) {
	if ( ! namedByContents( part, id ) ) {
		return describeNode( part, id ).name;
	}
	const names = contentNames( part, id );
	if ( isColumn( part, id ) ) {
		return t( 'the column with %names%', { names } );
	}
	if ( isColumns( part, id ) ) {
		return t( 'the columns with %names%', { names } );
	}
	return t( 'the section with %names%', { names } );
}

/**
 * Number of a column among the columns of its container (1 for the first).
 *
 * @param {object} part HTML part.
 * @param {string} id Column id.
 * @return {number} Number.
 */
function columnNumber( part, id ) {
	const node = part.nodes[ id ];
	return outlineChildren( part, node.parent ?? null ).filter( ( other ) => isColumn( part, other ) ).indexOf( id ) + 1;
}

/**
 * Where a block is, in words, for the block a spot is inside: "in the column with Instructions",
 * "in the section with Print and Pinterest", "inside Expandable", or null for the card itself.
 *
 * @param {object} part HTML part.
 * @param {string|null} parent Parent id.
 * @return {string|null} Words, starting with a small letter.
 */
export function insidePhrase( part, parent ) {
	if ( ! parent || parent === outerBlock( part ) || ! part.nodes[ parent ] ) {
		return null;
	}
	const names = contentNames( part, parent );
	if ( isColumn( part, parent ) ) {
		return names ? t( 'in the column with %names%', { names } ) : t( 'in column %number%', { number: Math.max( 1, columnNumber( part, parent ) ) } );
	}
	if ( isColumns( part, parent ) ) {
		return names ? t( 'among the columns with %names%', { names } ) : t( 'among the columns' );
	}
	if ( genericName( part, parent ) ) {
		return names ? t( 'in the section with %names%', { names } ) : t( 'in an empty section' );
	}
	return t( 'inside %name%', { name: describeNode( part, parent ).name } );
}

const capital = ( text ) => ( text ? text.charAt( 0 ).toUpperCase() + text.slice( 1 ) : text );

/**
 * What a spot is, in words, for the place bar, the list and the messages:
 * { kind, first, second, inside, detail, text }. kind says how the place bar's headline goes:
 * between (two blocks), after, before, end and start (of the card), inside (an empty block) or
 * empty (an empty card); first and second are the block names the headline is built around
 * (shown bold); inside says which block the spot is in; detail is the second line; text is the
 * whole place in one line ("between Ingredients and Notes").
 *
 * A container named after what it holds never goes into a headline next to another name (that
 * reads as one long list): the headline names the block on the other side, the second line the
 * container.
 *
 * @param {object} part HTML part.
 * @param {object} spot Spot.
 * @return {object} Description.
 */
export function describeSpot( part, spot ) {
	const first = spot.prev ? blockName( part, spot.prev ) : null;
	const second = spot.next ? blockName( part, spot.next ) : null;
	const inside = insidePhrase( part, spot.parent );
	const onCard = ! spot.parent || spot.parent === outerBlock( part );
	const where = ( text ) => capital( [ text, inside ].filter( Boolean ).join( ', ' ) );
	let kind;
	let text;
	let detail;
	if ( first && second ) {
		const firstLong = namedByContents( part, spot.prev );
		const secondLong = namedByContents( part, spot.next );
		if ( ! firstLong && ! secondLong ) {
			kind = 'between';
			text = t( 'between %first% and %second%', { first, second } );
			detail = inside ? capital( inside ) : t( 'On your card, not inside another block' );
		} else if ( secondLong ) {
			kind = 'after';
			text = t( 'after %first%, before %second%', { first, second } );
			detail = where( t( 'before %second%', { second } ) );
		} else {
			kind = 'before';
			text = t( 'before %second%, after %first%', { first, second } );
			detail = where( t( 'after %first%', { first } ) );
		}
	} else if ( first && onCard ) {
		kind = 'end';
		text = t( 'at the end of your card' );
		detail = capital( t( 'after %first%', { first } ) );
	} else if ( second && onCard ) {
		kind = 'start';
		text = t( 'at the start of your card' );
		detail = capital( t( 'before %second%', { second } ) );
	} else if ( first ) {
		kind = 'after';
		text = t( 'after %first%', { first } );
		detail = capital( t( '%where%, at the end', { where: inside } ) );
	} else if ( second ) {
		kind = 'before';
		text = t( 'before %second%', { second } );
		detail = capital( t( '%where%, at the start', { where: inside } ) );
	} else if ( inside ) {
		kind = 'inside';
		text = inside;
		detail = t( 'Nothing is in there yet' );
	} else {
		kind = 'empty';
		text = t( 'on your card' );
		detail = t( 'Your card is empty now' );
	}
	return { kind, first, second, inside, detail, text };
}
