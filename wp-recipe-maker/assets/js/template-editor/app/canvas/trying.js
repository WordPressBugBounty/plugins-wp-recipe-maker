/**
 * Trying a block on the canvas (round 8): a click on the block that is already selected does what
 * a visitor's click does (the share popup opens, a switch turns on, 2x is chosen, a section
 * collapses). The canvas frame's guard (templates/admin/template-editor-canvas-guard.js) makes sure
 * nothing of it is saved or leaves the editor.
 *
 * This file holds what the canvas needs to know about the card's clickable things:
 * - TARGETS: per kind of block, the thing a visitor clicks first (the bar's Try button clicks it);
 * - HELD: things that open over the whole page or in another window on the site; their click is
 *   held back here, and the bar's button says so;
 * - where a clicked element is inside its block (pathOf, elementAt), so it can be found again after
 *   the card is drawn anew;
 * - stateOf: a short text for whether the element (or what it belongs to) is open, on or chosen, to
 *   tell after a redraw whether it went back to how it was drawn.
 *
 * The DOM is only read through a few properties (classList, getAttribute, parentElement, children,
 * nextSibling), so the logic tests can pass plain objects.
 */
import { t } from '../../i18n';

// The thing a visitor clicks, per kind of block, in the order the bar's Try button looks for them.
// kind: what the click does, for the button's tooltip.
export const TARGETS = [
	{ selector: '.wprm-recipe-share-options-popup', kind: 'popup' },
	{ selector: '.wprm-expandable-button-show, .wprm-expandable-button-hide', kind: 'expand' },
	{ selector: '.wprm-toggle-switch', kind: 'switch' },
	{ selector: '.wprm-toggle-container .wprm-toggle:not(.wprm-toggle-active)', kind: 'choose' },
	{ selector: '.wprm-recipe-favorite', kind: 'favorite' },
	{ selector: '.wprm-private-notes-placeholder a, .wprm-private-notes-container', kind: 'notes' },
	{ selector: '.wprm-recipe-servings-adjustable-tooltip', kind: 'popup' },
	{ selector: '.wprm-recipe-servings-change', kind: 'choose' },
	{ selector: '.wprm-recipe-ingredient-notes .wprm-tooltip, .wprm-tooltip', kind: 'popup' },
	{ selector: '.wprm-checkbox-container input, .wprm-checkbox-container label', kind: 'check' },
	{ selector: '.wprm-timer', kind: 'timer' },
];

// What opens over the whole page, or in another window, on the site: held back on the canvas.
// words: the second half of the bar button's tooltip.
export const HELD = [
	{ selector: '.wprm-recipe-cook-mode', kind: 'page' },
	// Email Me the Recipe: a window over the page where the visitor leaves an address.
	{ selector: '.wprm-recipe-email-me', kind: 'page' },
	{ selector: '.wprm-recipe-add-to-collection, .wprm-recipe-add-to-shopping-list', kind: 'saves' },
	{ selector: '.wprm-recipe-user-ratings-modal, .wprm-cta-rating-modal, .wprm-recipe-user-rating-modal, .wprm-user-rating-modal, .wprm-recipe-rating .wprm-rating-star, .wprm-user-rating', kind: 'page' },
	{ selector: '.wprm-recipe-print, .wprm-recipe-download-pdf', kind: 'window' },
	{ selector: '.wprm-recipe-pin, .wprm-recipe-facebook-share, .wprm-recipe-twitter-share, .wprm-recipe-bluesky-share, .wprm-recipe-mastodon-share, .wprm-recipe-tumblr-share, .wprm-recipe-messenger-share, .wprm-recipe-whatsapp-share, .wprm-recipe-email-share, .wprm-recipe-text-share', kind: 'window' },
	{ selector: '.wprm-recipe-shop-instacart, .wprm-recipe-add-products-to-cart, .wprm-recipe-chicory, .wprm-recipe-emeals, .wprm-recipe-cookpal, .wprm-recipe-my-shopping-help, .wprm-recipe-smart-with-food, .wprm-recipe-slickstream', kind: 'window' },
];

/**
 * The words of the bar's Try button for a kind.
 *
 * @param {string} kind From TARGETS or HELD.
 * @return {string} Tooltip.
 */
export function tryTip( kind ) {
	const again = t( 'Clicking the selected block on the card does the same. Nothing is saved.' );
	switch ( kind ) {
		case 'popup':
			return `${ t( 'Try it: opens the pop-up as a visitor sees it.' ) } ${ again }`;
		case 'expand':
			return `${ t( 'Try it: opens or closes the hidden part as a visitor does.' ) } ${ again }`;
		case 'switch':
			return `${ t( 'Try it: turns the switch on or off as a visitor does.' ) } ${ again }`;
		case 'choose':
			return `${ t( 'Try it: picks the next choice as a visitor does.' ) } ${ again }`;
		case 'favorite':
			return `${ t( 'Try it: shows the block as after a visitor\'s click.' ) } ${ again }`;
		case 'notes':
			return `${ t( 'Try it: opens the notes field as a visitor sees it.' ) } ${ again }`;
		case 'check':
			return `${ t( 'Try it: ticks the box as a visitor does.' ) } ${ again }`;
		case 'timer':
			return `${ t( 'Try it: starts the timer as a visitor does.' ) } ${ again }`;
		case 'saves':
			return t( 'This saves to the visitor\'s account on your site, so it cannot be tried here. Nothing is saved.' );
		case 'page':
			return t( 'This opens over the whole page on your site, so it is not opened here. "Check in a real post" shows it.' );
		case 'window':
			return t( 'This opens another window or site, so it is not opened here. "Check in a real post" shows it.' );
	}
	return again;
}

/**
 * Whether an element matches a selector, without throwing on odd input.
 *
 * @param {Element} element Element.
 * @param {string} selector Selector.
 * @return {boolean} Whether it does.
 */
function matches( element, selector ) {
	try {
		return !! ( element && element.matches && element.matches( selector ) );
	} catch ( e ) {
		return false;
	}
}

/**
 * The entry of HELD for a clicked element (it or one of its ancestors up to the block), if any.
 *
 * @param {Element} element Clicked element.
 * @return {object|null} Entry.
 */
export function heldFor( element ) {
	for ( let node = element; node && 1 === node.nodeType; node = node.parentElement ) {
		const entry = HELD.find( ( held ) => matches( node, held.selector ) );
		if ( entry ) {
			return entry;
		}
		if ( 'wprm-template-canvas-content' === node.id ) {
			break;
		}
	}
	return null;
}

/**
 * The elements of a block: the element nodes between its two marks (top level).
 *
 * @param {object} mark { start, end } from readMarks().
 * @return {Array} Elements.
 */
export function blockElements( mark ) {
	const list = [];
	if ( ! mark || ! mark.start ) {
		return list;
	}
	for ( let node = mark.start.nextSibling; node && node !== mark.end; node = node.nextSibling ) {
		if ( 1 === node.nodeType ) {
			list.push( node );
		}
	}
	return list;
}

/**
 * Whether an element is shown (not display: none, has a box).
 *
 * @param {Element} element Element.
 * @return {boolean} Whether it is.
 */
function shown( element ) {
	if ( ! element || ! element.getClientRects ) {
		return false;
	}
	return element.getClientRects().length > 0;
}

/**
 * What the bar's Try button clicks for a block: the first shown thing of HELD (for its tooltip),
 * else the first shown target of TARGETS, else nothing. Only the block's own parts count, not the
 * blocks inside it (a container has nothing to try of its own).
 *
 * @param {object} mark { start, end }.
 * @param {Function} own Whether an element belongs to this block and not to a block inside it.
 * @return {object|null} { element, kind, held }.
 */
export function tryTarget( mark, own = () => true ) {
	const roots = blockElements( mark );
	if ( ! roots.length ) {
		return null;
	}
	const find = ( entries, held ) => {
		for ( const entry of entries ) {
			for ( const root of roots ) {
				const candidates = matches( root, entry.selector ) ? [ root ] : [];
				try {
					candidates.push( ...root.querySelectorAll( entry.selector ) );
				} catch ( e ) {
					// A selector this browser does not read.
				}
				const element = candidates.find( ( candidate ) => shown( candidate ) && own( candidate ) );
				if ( element ) {
					return { element, kind: entry.kind, held };
				}
			}
		}
		return null;
	};
	return find( HELD, true ) || find( TARGETS, false );
}

/**
 * Where an element is inside its block: the index of the block's top element, then the child
 * indexes down to it. Null when it is not inside the block.
 *
 * @param {object} mark { start, end }.
 * @param {Element} element Element.
 * @return {Array|null} Path.
 */
export function pathOf( mark, element ) {
	const roots = blockElements( mark );
	const path = [];
	let node = element;
	while ( node && ! roots.includes( node ) ) {
		const parent = node.parentElement;
		if ( ! parent ) {
			return null;
		}
		path.unshift( Array.prototype.indexOf.call( parent.children, node ) );
		node = parent;
	}
	if ( ! node ) {
		return null;
	}
	path.unshift( roots.indexOf( node ) );
	return path;
}

/**
 * The element at a path inside a block (pathOf), or null.
 *
 * @param {object} mark { start, end }.
 * @param {Array} path Path.
 * @return {Element|null} Element.
 */
export function elementAt( mark, path ) {
	if ( ! Array.isArray( path ) || ! path.length ) {
		return null;
	}
	let node = blockElements( mark )[ path[ 0 ] ] || null;
	for ( let index = 1; node && index < path.length; index++ ) {
		node = node.children[ path[ index ] ] || null;
	}
	return node;
}

// Class names that say a state (open, on, chosen, shown): only these count, so a setting that
// changes a class (a style) is not taken for a state.
const STATE_CLASS = /(^|-)(active|inactive|expanded|collapsed|checked|selected|open|opened|closed|shown|hidden|visible|added|in-collection|not-in-collection|running|paused|on|off)($|-)/;

/**
 * A short text for the state of an element and the elements around it up to the card: its state
 * classes, its aria states, checked, open, an inline display, and whether a pop-up of it shows.
 * Two equal texts: the element is in the same state.
 *
 * @param {Element} element Element.
 * @return {string} State.
 */
export function stateOf( element ) {
	const parts = [];
	for ( let node = element; node && 1 === node.nodeType; node = node.parentElement ) {
		if ( 'wprm-template-canvas-content' === node.id ) {
			break;
		}
		const bits = [];
		if ( node.classList ) {
			for ( const name of Array.from( node.classList ) ) {
				if ( STATE_CLASS.test( name ) ) {
					bits.push( name );
				}
			}
		}
		for ( const name of [ 'aria-expanded', 'aria-pressed', 'aria-checked', 'aria-selected', 'open' ] ) {
			const value = node.getAttribute ? node.getAttribute( name ) : null;
			// "false" is the same as not set: a pop-up library writes aria-expanded="false" when its
			// pop-up closes, on an element that had none when drawn.
			if ( null !== value && undefined !== value && 'false' !== value ) {
				bits.push( `${ name }=${ value }` );
			}
		}
		if ( 'INPUT' === node.tagName ) {
			bits.push( node.checked ? 'checked' : 'unchecked' );
		}
		if ( node.control && 'INPUT' === node.control.tagName ) {
			bits.push( node.control.checked ? 'control-checked' : 'control-unchecked' );
		}
		if ( node.style && node.style.display ) {
			bits.push( `display=${ node.style.display }` );
		}
		// Only an open pop-up counts: a redraw makes the pop-up anew (closed), and a closed one
		// must look the same as none at all, or it would be opened again.
		// eslint-disable-next-line no-underscore-dangle
		if ( node._tippy && node._tippy.state && node._tippy.state.isVisible ) {
			bits.push( 'popup-open' );
		}
		parts.push( bits.sort().join( ' ' ) );
	}
	return parts.join( '|' );
}

/**
 * The pop-ups and panels a click opened that float over the card: tippy boxes that show and the
 * plugin's own pop-up windows. Their boxes, in the frame's viewport.
 *
 * @param {Document} docEl Frame document.
 * @return {Array} [ { top, left, width, height } ].
 */
export function openLayers( docEl ) {
	const boxes = [];
	if ( ! docEl ) {
		return boxes;
	}
	docEl.querySelectorAll( '[data-tippy-root], .wprm-popup-modal.is-open .wprm-popup-modal__container, .wprm-timers:not([hidden])' ).forEach( ( element ) => {
		const box = element.querySelector && element.matches( '[data-tippy-root]' ) ? element.querySelector( '.tippy-box' ) || element : element;
		if ( box.getAttribute && 'hidden' === box.getAttribute( 'data-state' ) ) {
			return;
		}
		const rect = box.getBoundingClientRect();
		if ( rect.width > 0 && rect.height > 0 ) {
			boxes.push( { top: rect.top, left: rect.left, width: rect.width, height: rect.height } );
		}
	} );
	return boxes;
}

/**
 * Whether two boxes overlap.
 *
 * @param {object} a { top, left, width, height }.
 * @param {object} b { top, left, width, height }.
 * @return {boolean} Whether they do.
 */
export function overlaps( a, b ) {
	return a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;
}

/**
 * A clip-path that cuts the given boxes out of a layer (the editor's marks never cover a pop-up).
 *
 * @param {Array} boxes Boxes in the layer's coordinates.
 * @return {string|undefined} CSS clip-path, or nothing when there is nothing to cut out.
 */
export function clipAround( boxes ) {
	if ( ! boxes.length ) {
		return undefined;
	}
	const outer = 'M-100000 -100000 H100000 V100000 H-100000 Z';
	const holes = boxes.map( ( box ) => `M${ Math.round( box.left - 2 ) } ${ Math.round( box.top - 2 ) } h${ Math.round( box.width + 4 ) } v${ Math.round( box.height + 4 ) } h${ -Math.round( box.width + 4 ) } Z` ).join( ' ' );
	return `path(evenodd, "${ outer } ${ holes }")`;
}
