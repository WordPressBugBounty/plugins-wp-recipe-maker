/**
 * The canvas: the template rendered by WordPress in the site's theme, in an iframe that loads
 * once. Changes are rendered through the render route and swapped into the page, with block
 * marks around every block, so clicks and hovers map to blocks of the document and the editor can
 * draw the selection and the hover outline on top.
 *
 * Places between blocks (schema/spots.js): in "add" mode, pointing at the space between two blocks
 * shows a line with a plus that adds a block there; in "pick" mode (the place picker), the place
 * chosen now is marked "Here" and a click anywhere on the card picks the nearest place.
 *
 * No flashing: the frame stays hidden until its first picture is in, and from then on the old
 * picture stays until the new one is ready (a new recipe, template, edit or width never empties
 * it). A render that would draw exactly what is shown is skipped.
 *
 * The editable canvas does not scroll inside its frame: the frame is as tall as the card and the
 * stage around it scrolls the frame, the selection, the hover outline and the block toolbar
 * together, so they never lag behind while scrolling.
 *
 * A width wider than the room is drawn at that width and scaled down to fit (fitTo).
 *
 * What is drawn follows changes made elsewhere (freshness.js): a publication, an Undo or a site
 * style change in this tab, and the window getting focus back, draw it again; the old picture
 * stays until the new one is in.
 *
 * Trying a block (round 8, trying.js): a click selects a block; a click on the block that is
 * already selected goes to the card, as a visitor's click (the popup opens, the switch turns on).
 * The frame's guard keeps anything from being saved or leaving the editor. What the click opened
 * is opened again after each redraw while it was still showing, a block inside a closed part
 * (a collapsed Expandable) opens that part while it is selected, and the editor's own marks keep
 * off what is open.
 */
import React, { cloneElement, isValidElement, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import Api from '../../api';
import { annotate, blockChildren, serialize } from '../../source';
import { depthOf, describeNode, outlineChildren } from '../../schema/describe';
import { t } from '../../i18n';
import { blockAt, markRect, readMarks } from './marks';
import Icon from '../Icon';
import { setInertHtml } from './inert';
import useFreshness from './freshness';
import { clipAround, elementAt, heldFor, openLayers, overlaps, pathOf, stateOf, tryTarget } from './trying';

const RENDER_DELAY = 200;
// A render that takes longer than this shows a thin bar at the top; quicker ones show nothing.
const BUSY_DELAY = 400;
// The frame grows with the card, never beyond this (a template sized in vh could grow forever).
// A taller card scrolls inside the frame instead, so all of it can be reached.
const MAX_FRAME_HEIGHT = 30000;
// Before the first picture (or when the frame's page fails) the scaled box has no height of its
// own yet: keep room for "Loading the preview…" and for the failure message with Try again.
const MIN_SCALED_HEIGHT = 200;
// A frame that has not loaded its page by then counts as failed (Try again loads it anew).
const FRAME_TIMEOUT = 30000;

/**
 * Whether the frame holds the canvas page: an error page, a login page or the browser's own
 * error page has no canvas mount, and nothing can be drawn into it.
 *
 * @param {HTMLIFrameElement} element Frame.
 * @return {boolean|null} True: the canvas page. False: another page. Null: nothing loaded yet.
 */
function frameState( element ) {
	try {
		const docEl = element && element.contentDocument;
		if ( ! docEl || 'about:blank' === docEl.location.href ) {
			return null;
		}
		return !! docEl.getElementById( 'wprm-template-canvas-content' );
	} catch ( error ) {
		// Not readable: another origin, or the browser's own error page.
		return false;
	}
}

// In the frame of the editable canvas: the page itself does not scroll (the stage around it
// does), and an exact width is the card's width, without the theme's column limits.
const FRAME_STYLE = `
html.wprm-te-outside, html.wprm-te-outside body { overflow: hidden !important; }
body.wprm-te-wide { padding-left: 0 !important; padding-right: 0 !important; }
.wprm-te-wide :is(#page, .site, .site-main, main, article, .entry-content, .wp-site-blocks, .wp-block-post-content) { max-width: none !important; margin-left: 0 !important; margin-right: 0 !important; padding-left: 0 !important; padding-right: 0 !important; }
.wprm-te-wide #wprm-template-canvas-content { max-width: none !important; width: auto !important; margin-left: 0 !important; margin-right: 0 !important; padding-left: 0 !important; padding-right: 0 !important; }
.wprm-te-empty-box { min-height: 44px !important; outline: 1px dashed #a7aaad; outline-offset: -1px; }
html.wprm-te-replaying .tippy-box { transition-duration: 0s !important; }
html.wprm-te-outside .wprm-timers { bottom: calc(100vh - var(--wprm-te-view-top, 0px) - var(--wprm-te-view-height, 100vh) + 16px) !important; max-height: calc(var(--wprm-te-view-height, 100vh) - 40px) !important; }
`;

// What a click on the card counts as clicking: the control around the clicked spot.
const CLICKABLE = 'a, button, input, select, textarea, label, summary, [role="button"], [tabindex]';
// How many tried things are remembered (the oldest goes first).
const TRIED_LIMIT = 12;

/**
 * Give containers and columns that hold nothing room on the canvas, so there is something to see
 * and a place to add into (only in the editor; never saved).
 *
 * @param {object} part HTML part.
 * @param {object} marks Marks.
 */
function markEmptyBoxes( part, marks ) {
	Object.entries( marks ).forEach( ( [ id, mark ] ) => {
		const node = part.nodes[ id ];
		if ( ! node || 'layout' !== node.kind || ! mark.start.isConnected ) {
			return;
		}
		let element = mark.start.nextSibling;
		while ( element && 1 !== element.nodeType ) {
			element = element.nextSibling;
		}
		if ( element && element.classList ) {
			element.classList.toggle( 'wprm-te-empty-box', 0 === outlineChildren( part, id ).length );
		}
	} );
}

/**
 * Where the line of a place goes: between the block before and after it (a vertical line between
 * two that sit side by side), under the block before it at the end, or across the middle of an
 * empty container.
 *
 * @param {object} spot Spot.
 * @param {object} rects Block rects.
 * @return {object|null} { top, left, width } or { top, left, height, vertical }.
 */
export function spotLine( spot, rects ) {
	const next = spot.next ? rects[ spot.next ] : null;
	const prev = spot.prev ? rects[ spot.prev ] : null;
	// The zone is the space the pointer can be in for this place: the gap, and a little of the
	// blocks on either side.
	if ( next ) {
		if ( prev && prev.left + prev.width <= next.left + 2 && Math.abs( prev.top - next.top ) < next.height / 2 ) {
			const gap = next.left - ( prev.left + prev.width );
			return { top: next.top, left: next.left - Math.max( 2, gap / 2 ) - 1, height: next.height, vertical: true, from: prev.left + prev.width - 6, to: next.left + 6 };
		}
		if ( prev && prev.top + prev.height <= next.top + 1 ) {
			const bottom = prev.top + prev.height;
			return { top: ( bottom + next.top ) / 2, left: Math.min( prev.left, next.left ), width: Math.max( prev.left + prev.width, next.left + next.width ) - Math.min( prev.left, next.left ), from: bottom - 6, to: next.top + 6 };
		}
		return { top: next.top - 2, left: next.left, width: next.width, from: next.top - 10, to: next.top + 6 };
	}
	if ( prev ) {
		const bottom = prev.top + prev.height;
		return { top: bottom + 1, left: prev.left, width: prev.width, from: bottom - 6, to: bottom + 12 };
	}
	if ( spot.parent && rects[ spot.parent ] ) {
		const rect = rects[ spot.parent ];
		return { top: rect.top + ( rect.height / 2 ), left: rect.left + 4, width: Math.max( 40, rect.width - 8 ), inside: true, from: rect.top, to: rect.top + rect.height };
	}
	return null;
}

/**
 * The place whose line is nearest to a point, when it is within a distance.
 *
 * @param {Array} lines [ { spot, line } ].
 * @param {object} point { x, y }.
 * @param {number} reach Largest distance.
 * @return {object|null} { spot, line }.
 */
export function nearestSpot( lines, point, reach ) {
	let best = null;
	let bestDistance = Infinity;
	let bestSize = Infinity;
	for ( const entry of lines ) {
		const line = entry.line;
		let distance;
		let size;
		// In the place's zone counts as on its line.
		if ( line.vertical ) {
			if ( point.y < line.top - 6 || point.y > line.top + line.height + 6 ) {
				continue;
			}
			distance = point.x >= line.from && point.x <= line.to ? 0 : Math.abs( point.x - line.left );
			size = line.height;
		} else {
			if ( point.x < line.left - 8 || point.x > line.left + line.width + 8 ) {
				continue;
			}
			distance = point.y >= line.from && point.y <= line.to ? Math.min( 1, Math.abs( point.y - line.top ) ) : Math.abs( point.y - line.top );
			size = line.width;
		}
		// Two lines as near: the narrower one is the inner place the pointer is over.
		if ( distance < bestDistance - 0.5 || ( Math.abs( distance - bestDistance ) <= 0.5 && size < bestSize ) ) {
			best = entry;
			bestDistance = distance;
			bestSize = size;
		}
	}
	return best && bestDistance <= reach ? best : null;
}

/**
 * The nearest ancestor that scrolls.
 *
 * @param {Element} element Element.
 * @return {Element|null} Scroller.
 */
function scrollParent( element ) {
	let node = element ? element.parentElement : null;
	while ( node && node !== document.body ) {
		const style = window.getComputedStyle( node );
		if ( /auto|scroll/.test( style.overflowY ) && node.scrollHeight > node.clientHeight ) {
			return node;
		}
		node = node.parentElement;
	}
	return null;
}

/**
 * Where a block is on the canvas, from its top. A block that shows nothing (a spacer the card's
 * styles hide) is where the drawn element before it ends.
 *
 * @param {object} mark { start, end } from readMarks().
 * @return {number|null} Top in the frame, or null when it is not on the canvas.
 */
function markTop( mark ) {
	const rect = markRect( mark );
	if ( rect ) {
		return rect.top;
	}
	if ( ! mark || ! mark.start.isConnected ) {
		return null;
	}
	for ( let node = mark.start; node; node = node.previousSibling || node.parentNode ) {
		if ( node.nodeType === 1 && node.getBoundingClientRect ) {
			const box = node.getBoundingClientRect();
			if ( box.width > 0 || box.height > 0 ) {
				return node.contains( mark.start ) ? box.top : box.bottom;
			}
		}
		if ( node.nodeName === 'BODY' ) {
			break;
		}
	}
	return null;
}

/**
 * Address of the canvas page for a source: the editor fills an empty page itself.
 *
 * @param {string} url Canvas address from the open route.
 * @param {object} params Parameters to set.
 * @return {string} Address.
 */
export function canvasAddress( url, params ) {
	try {
		const address = new URL( url, window.location.href );
		Object.entries( params ).forEach( ( [ key, value ] ) => {
			if ( null === value || undefined === value ) {
				address.searchParams.delete( key );
			} else {
				address.searchParams.set( key, value );
			}
		} );
		return address.toString();
	} catch ( e ) {
		return url;
	}
}

/**
 * Run the front end's behaviours again after new HTML went in.
 *
 * @param {Window} win Frame window.
 */
function rerunFrontEnd( win ) {
	try {
		const wprm = win.WPRecipeMaker || {};
		if ( wprm.jumpToSection && wprm.jumpToSection.initDividers ) {
			wprm.jumpToSection.initDividers();
		}
		if ( wprm.manager && wprm.manager.init ) {
			wprm.manager.init();
		}
		// Adjustable servings (the tooltip slider, the text field) and times in the instructions
		// are set up once on a page: again for the new card (round 8: a second click tries them).
		if ( wprm.quantities && wprm.quantities.init ) {
			wprm.quantities.init();
		}
		if ( wprm.timer && wprm.timer.bindTimers ) {
			wprm.timer.bindTimers( win.document.getElementById( 'wprm-template-canvas-content' ) || win.document );
		}
		win.document.dispatchEvent( new win.CustomEvent( 'wprm-template-canvas-updated' ) );
		win.dispatchEvent( new win.Event( 'resize' ) );
	} catch ( e ) {
		// The canvas shows the template either way.
	}
}

/**
 * Stop the kitchen timers a try started in the frame. Their dock is outside the card and they
 * keep counting (and ring) whatever is selected, so they go with the block that started them.
 *
 * @param {Window} win Frame window.
 * @return {boolean} Whether a timer was running.
 */
function stopTimers( win ) {
	let stopped = false;
	try {
		const all = win.WPRecipeMaker && win.WPRecipeMaker.timer && win.WPRecipeMaker.timer.timers;
		if ( all && Array.isArray( all.list ) && 'function' === typeof all.remove ) {
			all.list.slice().forEach( ( timer ) => {
				all.remove( timer.id );
				stopped = true;
			} );
		}
	} catch ( e ) {
		// The card's script changed: nothing to stop from here.
	}
	return stopped;
}

// Everything a reader could focus inside the rendered template.
const FOCUSABLE = 'a[href], button, input, select, textarea, iframe, video, audio, summary, [tabindex], [contenteditable]';

/**
 * Block ids in reading order: a block, then the blocks inside it.
 *
 * @param {object} part Document part.
 * @return {Array} Ids.
 */
export function blockOrder( part ) {
	const order = [];
	const walk = ( parent ) => blockChildren( part, parent ).forEach( ( id ) => {
		order.push( id );
		walk( id );
	} );
	walk( null );
	return order;
}

/**
 * The accent colour of the admin screens, as a value: the frame of the canvas is a page of its
 * own, without the tokens of shared/accent.scss.
 *
 * @return {string} Colour.
 */
function adminAccent() {
	const accent = window.getComputedStyle( document.body ).getPropertyValue( '--wprm-admin-accent' ).trim();
	// Only a colour goes into the frame's style.
	return accent && window.CSS && window.CSS.supports( 'color', accent ) ? accent : '#2271b1';
}

/**
 * Make the editable canvas one stop for Tab: the template's own links, buttons and players are
 * taken out of the tab order, and the content itself takes focus, so arrows move between blocks.
 *
 * @param {Document} docEl Frame document.
 * @param {string} label Name of the stop for screen readers.
 */
function oneTabStop( docEl, label, none = false ) {
	const content = docEl.getElementById( 'wprm-template-canvas-content' );
	if ( ! content ) {
		return;
	}
	docEl.querySelectorAll( FOCUSABLE ).forEach( ( element ) => {
		if ( element !== content ) {
			element.setAttribute( 'tabindex', '-1' );
		}
	} );
	// Browsers also stop on boxes that scroll, like the jump-to-section bar.
	const view = docEl.defaultView;
	content.querySelectorAll( '*' ).forEach( ( element ) => {
		const style = view.getComputedStyle( element );
		if ( /auto|scroll/.test( style.overflowX + style.overflowY ) && ! element.hasAttribute( 'tabindex' ) ) {
			element.setAttribute( 'tabindex', '-1' );
		}
	} );
	// Picking a place: the list next to the card has every place, so the card is no tab stop.
	content.setAttribute( 'tabindex', none ? '-1' : '0' );
	content.setAttribute( 'role', 'application' );
	content.setAttribute( 'aria-roledescription', t( 'template canvas' ) );
	content.setAttribute( 'aria-label', label );
	if ( ! docEl.getElementById( 'wprm-te-canvas-focus' ) ) {
		const style = docEl.createElement( 'style' );
		style.id = 'wprm-te-canvas-focus';
		style.textContent = `#wprm-template-canvas-content:focus { outline: none; } #wprm-template-canvas-content:focus-visible { outline: 2px solid ${ adminAccent() }; outline-offset: 2px; }`;
		docEl.head.appendChild( style );
	}
}

/**
 * The canvas.
 *
 * @param {object} props Props.
 * @return {JSX.Element} Canvas.
 */
export default function Canvas( props ) {
	const {
		slug,
		canvasUrl,
		doc,
		content,
		siteStyles,
		recipeId,
		place,
		width,
		editable = true,
		fullHeight = false,
		selection,
		hover,
		marked: markedBlocks = [],
		markedScroll = null,
		spots = null,
		spotMode = 'add',
		currentSpot = null,
		highlightSpot = null,
		selectedSpot = null,
		selectLabel = '',
		onSpot = null,
		onSpotConfirm = null,
		onEscape = null,
		onSelect,
		onHover,
		onTryHeld = null,
		onRendered,
		onFailed,
		toolbar,
		frameLabel,
		className = '',
		fitTo = null,
		wide = false,
		onCardRoom = null,
		freshness: givenFreshness = null,
		onRetry = null,
	} = props;
	// The editor scrolls the stage. The template library scrolls the whole page.
	const outside = editable || fullHeight;
	const scale = width && fitTo && width > fitTo ? fitTo / width : 1;
	const frame = useRef( null );
	const layer = useRef( null );
	const [ ready, setReady ] = useState( false );
	const [ failure, setFailure ] = useState( null );
	// The frame did not load the canvas page (an error or login page, or no page in time).
	const [ frameFailed, setFrameFailed ] = useState( false );
	// Raised by Try again after a failed page: the frame is made anew and loads again.
	const [ attempt, setAttempt ] = useState( 0 );
	const [ rendering, setRendering ] = useState( false );
	const [ busy, setBusy ] = useState( false );
	// The first picture is in: until then the frame is hidden and "Loading the preview…" shows.
	const [ shown, setShown ] = useState( false );
	const [ frameHeight, setFrameHeight ] = useState( 0 );
	// Taller than MAX_FRAME_HEIGHT: the frame scrolls itself.
	const [ clipped, setClipped ] = useState( false );
	const clippedRef = useRef( false );
	clippedRef.current = clipped;
	// Timers and requests that must not outlive the canvas.
	const later = useRef( new Set() );
	const unmounted = useRef( false );
	useEffect( () => () => {
		unmounted.current = true;
		// A timer that was tried does not follow the person out of the editor.
		if ( frame.current && frame.current.contentWindow ) {
			stopTimers( frame.current.contentWindow );
		}
		later.current.forEach( ( id ) => clearTimeout( id ) );
		later.current.clear();
		clearTimeout( timer.current );
		if ( request.current ) {
			request.current.abort();
			request.current = null;
		}
	}, [] );
	const after = ( callback, delay ) => {
		const id = setTimeout( () => {
			later.current.delete( id );
			if ( ! unmounted.current ) {
				callback();
			}
		}, delay );
		later.current.add( id );
	};
	// A selection whose block was not on the canvas yet (a block just added): scrolled to once
	// its render is in.
	const scrollPending = useRef( null );
	const [ rects, setRects ] = useState( {} );
	// What the frame shows now, and what it is being asked to show: the same render twice is skipped.
	const drawn = useRef( null );
	const asked = useRef( null );
	// Another recipe, place or width: until that render is in, the selection box and the block
	// toolbar are hidden, so they do not hang over a card that is being replaced.
	const [ settling, setSettling ] = useState( false );
	const firstShape = useRef( true );
	useEffect( () => {
		if ( firstShape.current ) {
			firstShape.current = false;
			return;
		}
		setSettling( true );
	}, [ recipeId, place ] );
	const marks = useRef( {} );
	const request = useRef( null );
	const timer = useRef( null );
	const latestDoc = useRef( doc );
	latestDoc.current = doc;
	const selectionRef = useRef( selection );
	selectionRef.current = selection;
	// Where the pointer is over the card (frame coordinates), while places are offered.
	const [ pointer, setPointer ] = useState( null );
	const overPlus = useRef( false );
	const spotsRef = useRef( null );
	const pickRef = useRef( null );
	const confirmRef = useRef( null );
	// Escape inside the frame (it has its own document, so the window around never hears it).
	const escapeRef = useRef( null );
	escapeRef.current = onEscape;
	const pickingRef = useRef( false );
	pickingRef.current = 'pick' === spotMode;
	// Trying (round 8): what the owner clicked on the selected block, by block and place in it
	// (key => { id, path, auto }); auto: opened because a block inside it was selected.
	const tried = useRef( new Map() );
	// A click the canvas makes itself (again after a redraw, or from the bar's Try button).
	const replaying = useRef( false );
	// Pop-ups and panels a click opened, in the frame's viewport.
	const [ layers, setLayers ] = useState( [] );
	const onTryHeldRef = useRef( onTryHeld );
	onTryHeldRef.current = onTryHeld;
	// Where the block bar sits: above its block, below it while a pop-up of the card is where the
	// bar would be, hidden only when a pop-up is in both places.
	const [ barPlace, setBarPlace ] = useState( 'above' );
	const toolbarBox = useRef( null );
	const revealRef = useRef( () => {} );
	// Room under the card for a pop-up that does not fit in the frame (px).
	const layerRoom = useRef( 0 );

	// The page loads once, empty; the editor renders into it.
	const [ src ] = useState( () => canvasAddress( canvasUrl, { source: 'none', recipe: recipeId, place } ) );

	const latestRoom = useRef( null );
	const onCardRoomRef = useRef( onCardRoom );
	onCardRoomRef.current = onCardRoom;
	const measure = useCallback( () => {
		const result = {};
		// A pop-up that sits inside a block (the share popup's) is not part of the block's box.
		const frameDoc = frame.current && frame.current.contentWindow ? frame.current.contentWindow.document : null;
		const popups = frameDoc ? Array.from( frameDoc.querySelectorAll( '[data-tippy-root]' ) ) : [];
		const displays = popups.map( ( popup ) => popup.style.display );
		popups.forEach( ( popup ) => {
			popup.style.display = 'none';
		} );
		for ( const [ id, mark ] of Object.entries( marks.current ) ) {
			const rect = markRect( mark );
			if ( rect ) {
				result[ id ] = rect;
			}
		}
		popups.forEach( ( popup, index ) => {
			popup.style.display = displays[ index ];
		} );
		setRects( result );
		readLayersRef.current();
		const win = frame.current && frame.current.contentWindow;
		const element = win && win.document ? win.document.getElementById( 'wprm-template-canvas-content' ) : null;
		if ( ! element ) {
			return;
		}
		// The frame is as tall as the card, with some of the page under it.
		if ( outside ) {
			const bottom = element.getBoundingClientRect().bottom + win.scrollY;
			// While a pop-up of the card does not fit in the frame, room under the card for it.
			const wanted = Math.ceil( bottom + 40 + layerRoom.current );
			const needed = Math.min( MAX_FRAME_HEIGHT, wanted );
			setFrameHeight( ( height ) => ( Math.abs( height - needed ) > 1 ? needed : height ) );
			const tooTall = wanted > MAX_FRAME_HEIGHT;
			if ( tooTall !== clippedRef.current ) {
				clippedRef.current = tooTall;
				setClipped( tooTall );
			}
		}
		// The room the card has: the column's width inside its padding, and the frame's width.
		if ( onCardRoomRef.current ) {
			const style = win.getComputedStyle( element );
			const room = Math.round( element.clientWidth - parseFloat( style.paddingLeft || 0 ) - parseFloat( style.paddingRight || 0 ) );
			const key = `${ room }|${ win.innerWidth }`;
			if ( room > 0 && key !== latestRoom.current ) {
				latestRoom.current = key;
				onCardRoomRef.current( room, win.innerWidth );
			}
		}
	}, [ outside ] );

	// The frame's own styles, and the classes for outside scrolling and an exact width.
	const prepareFrame = useCallback( () => {
		const win = frame.current && frame.current.contentWindow;
		const docEl = win && win.document;
		if ( ! docEl || ! docEl.head ) {
			return;
		}
		if ( ! docEl.getElementById( 'wprm-te-frame-style' ) ) {
			const style = docEl.createElement( 'style' );
			style.id = 'wprm-te-frame-style';
			style.textContent = FRAME_STYLE;
			docEl.head.appendChild( style );
		}
		docEl.documentElement.classList.toggle( 'wprm-te-outside', outside && ! clippedRef.current );
		if ( docEl.body ) {
			docEl.body.classList.toggle( 'wprm-te-wide', !! wide );
		}
	}, [ outside, wide ] );
	useEffect( () => {
		if ( ready ) {
			prepareFrame();
			measure();
		}
	}, [ ready, prepareFrame, clipped ] );

	const contentElement = () => {
		const win = frame.current && frame.current.contentWindow;
		return win && win.document ? win.document.getElementById( 'wprm-template-canvas-content' ) : null;
	};

	// The pop-ups that show now (part of the round 8 trying), kept when they did not move.
	const readLayers = () => {
		const win = frame.current && frame.current.contentWindow;
		const boxes = win && win.document && editable ? openLayers( win.document ) : [];
		setLayers( ( previous ) => ( JSON.stringify( previous ) === JSON.stringify( boxes ) ? previous : boxes ) );
		// The frame is as tall as the card: a pop-up that does not fit above or under its button
		// gets room under the card (it then opens downwards), kept while anything is open so it
		// does not jump back and forth.
		if ( outside && win ) {
			let room = boxes.length ? layerRoom.current : 0;
			boxes.forEach( ( box ) => {
				if ( box.top < 0 || box.top + box.height > win.innerHeight ) {
					room = Math.max( room, Math.ceil( box.height + 24 ) );
				}
			} );
			if ( room !== layerRoom.current ) {
				layerRoom.current = room;
				after( measure, 0 );
			}
		}
	};
	const readLayersRef = useRef( readLayers );
	readLayersRef.current = readLayers;
	// After a click on the card: the pop-up comes in and takes its place over a few frames.
	const readLayersSoon = () => {
		readLayers();
		after( readLayers, 60 );
		after( readLayers, 400 );
	};

	/**
	 * Click an element of the card as a visitor would, without selecting anything (again after a
	 * redraw, from the bar's Try button, or to open a closed part around the selection).
	 *
	 * @param {Element} element Element in the frame.
	 */
	const replayClick = ( element ) => {
		const win = frame.current && frame.current.contentWindow;
		if ( ! win || ! element || ! element.isConnected ) {
			return;
		}
		const root = win.document.documentElement;
		replaying.current = true;
		// No fade while a pop-up comes back after a redraw.
		root.classList.add( 'wprm-te-replaying' );
		try {
			if ( 'function' === typeof element.click ) {
				element.click();
			} else {
				element.dispatchEvent( new win.MouseEvent( 'click', { bubbles: true, cancelable: true, view: win } ) );
			}
		} catch ( e ) {
			// A script of the card failed: the card shows what it can.
		} finally {
			replaying.current = false;
		}
		after( () => root.classList.remove( 'wprm-te-replaying' ), 450 );
	};

	/**
	 * Remember what was clicked in a block, to open it again after a redraw.
	 *
	 * @param {string} id Block id.
	 * @param {Element} target Clicked element.
	 * @param {boolean} auto Opened by the canvas to show the selection.
	 * @return {string|null} Key of the entry.
	 */
	const rememberTry = ( id, target, auto = false ) => {
		const mark = marks.current[ id ];
		if ( ! mark || ! target ) {
			return null;
		}
		const control = target.closest ? target.closest( CLICKABLE ) : null;
		const element = control && pathOf( mark, control ) ? control : target;
		const path = pathOf( mark, element );
		if ( ! path ) {
			return null;
		}
		const key = `${ id }|${ path.join( '.' ) }`;
		const known = tried.current.get( key );
		tried.current.delete( key );
		tried.current.set( key, { id, path, auto: auto || ( known ? known.auto : false ) } );
		while ( tried.current.size > TRIED_LIMIT ) {
			tried.current.delete( tried.current.keys().next().value );
		}
		return key;
	};

	/**
	 * Before a redraw: the state of everything tried that is still on the card.
	 *
	 * @return {Array} [ { key, entry, state } ].
	 */
	const captureTried = () => {
		const kept = [];
		tried.current.forEach( ( entry, key ) => {
			const element = elementAt( marks.current[ entry.id ], entry.path );
			if ( element ) {
				kept.push( { key, entry, state: stateOf( element ) } );
			} else {
				tried.current.delete( key );
			}
		} );
		return kept;
	};

	/**
	 * After a redraw: what was open, on or chosen just before is clicked again where the new
	 * drawing shows it otherwise. What the owner closed stays closed (it looked as drawn).
	 *
	 * @param {Array} kept From captureTried().
	 */
	const restoreTried = ( kept ) => {
		kept.forEach( ( { key, entry, state } ) => {
			const element = elementAt( marks.current[ entry.id ], entry.path );
			if ( ! element ) {
				tried.current.delete( key );
				return;
			}
			if ( stateOf( element ) !== state ) {
				replayClick( element );
			}
		} );
	};

	/**
	 * Close the pop-ups a click opened (Escape). Whether there was one.
	 *
	 * @return {boolean} Whether something was closed.
	 */
	const closeLayers = () => {
		const win = frame.current && frame.current.contentWindow;
		if ( ! win || ! win.document ) {
			return false;
		}
		let closed = false;
		win.document.querySelectorAll( '[data-tippy-root]' ).forEach( ( root ) => {
			// eslint-disable-next-line no-underscore-dangle
			const instance = root._tippy;
			if ( instance && instance.state && instance.state.isVisible ) {
				instance.hide();
				closed = true;
			}
		} );
		// The kitchen timers a click on a time started.
		if ( stopTimers( win ) ) {
			closed = true;
		}
		if ( closed ) {
			readLayersSoon();
		}
		return closed;
	};
	const closeLayersRef = useRef( closeLayers );
	closeLayersRef.current = closeLayers;

	// Closed parts the canvas opened to show the selection: [ { container, separated } ].
	const revealed = useRef( [] );

	/**
	 * Open or close a part of an Expandable the way its button does (expandable.js), without a
	 * click: the "disappearing" style has no button to close it again.
	 *
	 * @param {Element} container .wprm-expandable-container or -container-separated.
	 * @param {boolean} open Whether to open it.
	 */
	const setExpanded = ( container, open ) => {
		container.classList.toggle( 'wprm-expandable-collapsed', ! open );
		container.classList.toggle( 'wprm-expandable-expanded', open );
		if ( container.classList.contains( 'wprm-expandable-container-separated' ) ) {
			for ( let next = container.nextElementSibling; next; next = next.nextElementSibling ) {
				next.classList.toggle( 'wprm-expandable-separated-content-collapsed', ! open );
			}
		}
	};

	/**
	 * A selected block is never hidden: a closed part of an Expandable around it opens while the
	 * selection is inside it, and closes again when the selection leaves (when the canvas opened it).
	 */
	const reveal = () => {
		const win = frame.current && frame.current.contentWindow;
		const mark = selectionRef.current ? marks.current[ selectionRef.current ] : null;
		const around = [];
		if ( editable && win && mark && mark.start && mark.start.isConnected ) {
			for ( let node = mark.start.parentElement; node && 'wprm-template-canvas-content' !== node.id; node = node.parentElement ) {
				if ( node.classList.contains( 'wprm-expandable-container' ) ) {
					around.push( node );
				}
				// A section header that collapses everything after it (separated style).
				for ( let before = node.previousElementSibling; before; before = before.previousElementSibling ) {
					if ( before.classList.contains( 'wprm-expandable-container-separated' ) ) {
						around.push( before );
						break;
					}
				}
			}
		}
		let changed = false;
		// Closed again: what the canvas opened that is no longer around the selection.
		revealed.current = revealed.current.filter( ( container ) => {
			if ( ! container.isConnected ) {
				return false;
			}
			if ( around.includes( container ) ) {
				return true;
			}
			setExpanded( container, false );
			changed = true;
			return false;
		} );
		around.forEach( ( container ) => {
			if ( container.classList.contains( 'wprm-expandable-collapsed' ) || ( container.nextElementSibling && container.classList.contains( 'wprm-expandable-container-separated' ) && container.nextElementSibling.classList.contains( 'wprm-expandable-separated-content-collapsed' ) ) ) {
				setExpanded( container, true );
				revealed.current.push( container );
				changed = true;
			}
		} );
		if ( changed ) {
			measure();
		}
	};
	revealRef.current = reveal;

	// The frame holds no canvas page: say so, with Try again (which loads the frame anew).
	const onFailedRef = useRef( onFailed );
	onFailedRef.current = onFailed;
	const frameFailedRef = useRef( false );
	frameFailedRef.current = frameFailed;
	const failFrame = () => {
		if ( frameFailedRef.current ) {
			return;
		}
		frameFailedRef.current = true;
		setFrameFailed( true );
		if ( onFailedRef.current ) {
			onFailedRef.current( { ok: false, code: 'wprm_te_frame_failed' } );
		}
	};
	const failFrameRef = useRef( failFrame );
	failFrameRef.current = failFrame;
	// A page that never finishes loading counts as failed too.
	useEffect( () => {
		if ( ready ) {
			return undefined;
		}
		const id = setTimeout( () => failFrameRef.current(), FRAME_TIMEOUT );
		return () => clearTimeout( id );
	}, [ ready, attempt ] );

	// Render the current content and swap it in.
	const render = useCallback( ( force = false ) => {
		clearTimeout( timer.current );

		let body;
		if ( doc ) {
			const { css } = serialize( doc );
			body = { slug, content: { name: content ? content.name : '', html: editable ? annotate( doc ) : doc.html.source, css, fonts: content ? content.fonts : [] }, recipeId, place, siteStyles };
		} else {
			body = { slug, recipeId, place, siteStyles };
		}
		// The same picture as the one shown, or the one on its way: nothing to do. A menu that
		// opens next to the preview re-renders the screen, never the preview.
		const key = JSON.stringify( body );
		if ( ! force && ( ( key === drawn.current && ! request.current ) || ( key === asked.current && request.current ) ) ) {
			setSettling( false );
			return;
		}
		if ( request.current ) {
			request.current.abort();
		}
		const controller = new AbortController();
		request.current = controller;
		asked.current = key;
		setRendering( true );

		Api.render( body, { signal: controller.signal } ).then( ( result ) => {
			if ( controller.signal.aborted ) {
				return;
			}
			request.current = null;
			asked.current = null;
			setRendering( false );
			if ( ! result.ok ) {
				setFailure( result );
				if ( onFailed ) {
					onFailed( result );
				}
				return;
			}
			const win = frame.current && frame.current.contentWindow;
			const element = contentElement();
			if ( ! win || ! element ) {
				// The frame holds another page than the canvas: nothing can be drawn into it.
				failFrame();
				return;
			}
			setFailure( null );
			setSettling( false );
			drawn.current = key;
			const style = win.document.getElementById( 'wprm-template-canvas-css' );
			if ( style ) {
				style.textContent = result.data.css;
			}
			// What was open, on or chosen by a click (round 8), to put back after the new drawing.
			const kept = editable ? captureTried() : [];
			// Pop-ups of the old drawing go with it (one appended to the page would stay behind).
			win.document.querySelectorAll( '[data-tippy-root]' ).forEach( ( root ) => {
				// eslint-disable-next-line no-underscore-dangle
				const instance = root._tippy;
				if ( instance && instance.reference && element.contains( instance.reference ) ) {
					instance.destroy();
				}
			} );
			// The template's own scripts and inline handlers never run in a preview (inert.js).
			setInertHtml( element, result.data.html );
			marks.current = editable ? readMarks( element ) : {};
			if ( editable ) {
				markEmptyBoxes( latestDoc.current.html, marks.current );
			}
			rerunFrontEnd( win );
			if ( editable ) {
				restoreTried( kept );
				revealRef.current();
			}
			if ( editable ) {
				oneTabStop( win.document, t( 'Template canvas. Use the arrow keys to move between blocks.' ), pickingRef.current );
			}
			prepareFrame();
			measure();
			setShown( true );
			// Images and fonts arrive later.
			after( measure, 300 );
			after( measure, 1200 );
			// The selected block was not on the canvas before this render: show it now.
			// After the frame has taken its new height (when the canvas scrolls with it).
			const pending = scrollPending.current;
			if ( pending && marks.current[ pending ] ) {
				scrollPending.current = null;
				after( () => {
					const top = markTop( marks.current[ pending ] );
					if ( null !== top ) {
						scrollSpotRef.current( top, 80 );
					}
				}, 150 );
			}
			if ( onRendered ) {
				onRendered( win, marks.current );
			}
		} );
	}, [ slug, doc, content && content.name, content && content.fonts, siteStyles, recipeId, place, editable ] );

	useEffect( () => {
		if ( ! ready ) {
			return undefined;
		}
		clearTimeout( timer.current );
		timer.current = setTimeout( () => render(), RENDER_DELAY );
		return () => clearTimeout( timer.current );
	}, [ ready, render ] );

	// Changed elsewhere: draw again, keeping the picture until the new one is in.
	// A preview that looks something up first (a draft) says itself when to draw again.
	const pageFreshness = useFreshness();
	const freshness = null === givenFreshness ? pageFreshness : givenFreshness;
	const drawnFreshness = useRef( freshness );
	useEffect( () => {
		if ( ! ready || freshness === drawnFreshness.current ) {
			return;
		}
		drawnFreshness.current = freshness;
		if ( drawn.current || request.current ) {
			render( true );
		}
	}, [ freshness, ready ] );

	// A slow render shows a thin bar at the top, over the old picture; a quick one shows nothing.
	useEffect( () => {
		if ( ! rendering || ! shown ) {
			setBusy( false );
			return undefined;
		}
		const busyTimer = setTimeout( () => setBusy( true ), BUSY_DELAY );
		return () => clearTimeout( busyTimer );
	}, [ rendering, shown ] );

	// Clicks, hovers, scrolling and resizing inside the frame.
	useEffect( () => {
		if ( ! ready ) {
			return undefined;
		}
		const win = frame.current.contentWindow;
		const docEl = win.document;
		const depth = ( id ) => depthOf( latestDoc.current.html, id );
		const find = ( target ) => blockAt( marks.current, target, depth );

		const click = ( event ) => {
			const target = event.target && 1 === event.target.nodeType ? event.target : event.target && event.target.parentElement;
			const link = target && target.closest ? target.closest( 'a, button, input, select, textarea, label, summary' ) : null;
			if ( ! editable ) {
				// Previews that cannot be edited: nothing navigates or submits. The card's own scripts
				// see the click; the frame's guard keeps them from saving anything.
				if ( link ) {
					event.preventDefault();
				}
				// What is held back on the editing canvas (it opens a window or the whole page, or
				// saves for the visitor) does nothing here either: a held "Add to Collection" must
				// not turn into "Go to Collections" as if it had been saved.
				if ( target && heldFor( target ) ) {
					event.preventDefault();
					event.stopPropagation();
				}
				return;
			}
			// Picking a place: the nearest one to the click.
			if ( pickRef.current ) {
				event.preventDefault();
				event.stopPropagation();
				pickRef.current( { x: event.clientX, y: event.clientY } );
				return;
			}
			const content = docEl.getElementById( 'wprm-template-canvas-content' );
			// A pop-up belongs to the block that opened it, wherever the page put it.
			const popupRoot = target && target.closest ? target.closest( '[data-tippy-root]' ) : null;
			// eslint-disable-next-line no-underscore-dangle
			const opener = popupRoot && popupRoot._tippy && popupRoot._tippy.reference;
			const id = opener && opener.isConnected ? find( opener ) : ( target ? find( target ) : null );
			// Outside the card (a pop-up the page holds): it belongs to the selected block when that
			// block opened something.
			const outside = target && content && ! content.contains( target );
			const selected = selectionRef.current;
			const ownsLayer = outside && selected && Array.from( tried.current.values() ).some( ( entry ) => entry.id === selected );
			// A click the canvas makes itself, or a second click on the selected block: the visitor's click.
			if ( replaying.current || ( selected && ( id === selected || ( ! id && ownsLayer ) ) ) ) {
				// Links never navigate (a link of the card or in its pop-up).
				const anchor = target && target.closest ? target.closest( 'a[href]' ) : null;
				if ( anchor ) {
					event.preventDefault();
				}
				// What opens over the whole page or another window on the site is held back here.
				const held = target ? heldFor( target ) : null;
				if ( held ) {
					event.preventDefault();
					event.stopPropagation();
					if ( ! replaying.current && onTryHeldRef.current ) {
						onTryHeldRef.current( held.kind );
					}
					return;
				}
				if ( id && ! replaying.current ) {
					rememberTry( id, target );
				}
				readLayersSoon();
				return;
			}
			// Nothing on the canvas navigates or submits; a click selects.
			event.preventDefault();
			event.stopPropagation();
			if ( onSelect ) {
				onSelect( id, { from: 'canvas' } );
			}
		};
		// Picking a place: a double-click applies the nearest one at once.
		const doubleClick = ( event ) => {
			if ( confirmRef.current ) {
				event.preventDefault();
				confirmRef.current( { x: event.clientX, y: event.clientY } );
			}
		};
		let frameRequest = null;
		const move = ( event ) => {
			if ( ! editable || frameRequest ) {
				return;
			}
			frameRequest = win.requestAnimationFrame( () => {
				frameRequest = null;
				if ( onHover ) {
					onHover( find( event.target ) );
				}
				if ( spotsRef.current ) {
					setPointer( { x: event.clientX, y: event.clientY } );
				}
			} );
		};
		const leave = () => {
			if ( onHover ) {
				onHover( null );
			}
			// The plus sits over the frame: moving onto it leaves the frame without leaving the place.
			after( () => {
				if ( ! overPlus.current ) {
					setPointer( null );
				}
			}, 120 );
		};
		const scroll = () => measure();
		const submit = ( event ) => event.preventDefault();

		// Arrows move the selection between blocks in reading order; Home and End go to the
		// first and last block.
		const key = ( event ) => {
			// Escape closes what a click opened first (round 8), then does what it did before.
			if ( 'Escape' === event.key && editable && closeLayersRef.current() ) {
				event.preventDefault();
				return;
			}
			if ( 'Escape' === event.key && escapeRef.current ) {
				event.preventDefault();
				escapeRef.current();
				return;
			}
			if ( pickingRef.current ) {
				return;
			}
			if ( ! editable || ! onSelect || ! latestDoc.current || event.altKey || event.ctrlKey || event.metaKey ) {
				return;
			}
			const content = docEl.getElementById( 'wprm-template-canvas-content' );
			if ( ! content || event.target !== content ) {
				return;
			}
			const order = blockOrder( latestDoc.current.html );
			if ( ! order.length ) {
				return;
			}
			const at = order.indexOf( selectionRef.current );
			let next = null;
			if ( 'ArrowDown' === event.key || 'ArrowRight' === event.key ) {
				next = order[ -1 === at ? 0 : Math.min( order.length - 1, at + 1 ) ];
			} else if ( 'ArrowUp' === event.key || 'ArrowLeft' === event.key ) {
				next = order[ -1 === at ? 0 : Math.max( 0, at - 1 ) ];
			} else if ( 'Home' === event.key ) {
				next = order[ 0 ];
			} else if ( 'End' === event.key ) {
				next = order[ order.length - 1 ];
			}
			if ( next ) {
				event.preventDefault();
				onSelect( next, { from: 'keyboard' } );
			}
		};
		if ( editable ) {
			oneTabStop( docEl, t( 'Template canvas. Use the arrow keys to move between blocks.' ), pickingRef.current );
		}

		docEl.addEventListener( 'click', click, true );
		docEl.addEventListener( 'dblclick', doubleClick, true );
		docEl.addEventListener( 'submit', submit, true );
		if ( editable ) {
			docEl.addEventListener( 'keydown', key );
		}
		docEl.addEventListener( 'mousemove', move );
		docEl.addEventListener( 'mouseleave', leave );
		win.addEventListener( 'scroll', scroll, { passive: true } );
		win.addEventListener( 'resize', scroll );
		let observer = null;
		if ( win.ResizeObserver ) {
			observer = new win.ResizeObserver( () => measure() );
			observer.observe( docEl.body );
		}
		// Pop-ups come and go (opened, closed by a click elsewhere, by their own buttons).
		let layerRequest = null;
		const layerWatch = win.MutationObserver && editable ? new win.MutationObserver( () => {
			if ( ! layerRequest ) {
				layerRequest = win.requestAnimationFrame( () => {
					layerRequest = null;
					readLayersRef.current();
				} );
			}
		} ) : null;
		if ( layerWatch ) {
			layerWatch.observe( docEl.body, { childList: true, subtree: true, attributes: true, attributeFilter: [ 'data-state', 'style' ] } );
		}
		return () => {
			if ( frameRequest ) {
				win.cancelAnimationFrame( frameRequest );
				frameRequest = null;
			}
			docEl.removeEventListener( 'click', click, true );
			docEl.removeEventListener( 'dblclick', doubleClick, true );
			docEl.removeEventListener( 'submit', submit, true );
			docEl.removeEventListener( 'keydown', key );
			docEl.removeEventListener( 'mousemove', move );
			docEl.removeEventListener( 'mouseleave', leave );
			win.removeEventListener( 'scroll', scroll );
			win.removeEventListener( 'resize', scroll );
			if ( observer ) {
				observer.disconnect();
			}
			if ( layerWatch ) {
				layerWatch.disconnect();
			}
			if ( layerRequest ) {
				win.cancelAnimationFrame( layerRequest );
			}
		};
	}, [ ready, editable, onSelect, onHover ] );

	// A new width reflows the card: the boxes are measured again once it has.
	const firstWidth = useRef( true );
	useLayoutEffect( () => {
		measure();
		if ( firstWidth.current ) {
			firstWidth.current = false;
			return undefined;
		}
		setSettling( true );
		const timer = setTimeout( () => {
			measure();
			setSettling( false );
		}, 350 );
		return () => clearTimeout( timer );
	}, [ width, wide ] );

	/**
	 * Scroll a spot of the frame into view: the stage when the canvas scrolls with it, the frame
	 * itself otherwise.
	 *
	 * @param {number} top Top of the spot in the frame.
	 * @param {number} offset Room to leave above it.
	 */
	const scrollToSpot = ( top, offset, behavior = 'smooth' ) => {
		const element = frame.current;
		if ( ! element ) {
			return;
		}
		if ( ! outside ) {
			const win = element.contentWindow;
			if ( top < 0 || top > win.innerHeight - 60 ) {
				win.scrollBy( { top: top - offset, behavior } );
			}
			return;
		}
		const scroller = scrollParent( element );
		if ( ! scroller ) {
			return;
		}
		const box = scroller.getBoundingClientRect();
		const at = element.getBoundingClientRect().top + ( top * scale ) - box.top;
		if ( at < 0 || at > scroller.clientHeight - 60 ) {
			scroller.scrollBy( { top: at - offset, behavior } );
		}
	};
	const scrollSpotRef = useRef( scrollToSpot );
	scrollSpotRef.current = scrollToSpot;

	// A selection inside a closed part opens it (before it is scrolled to).
	useEffect( () => {
		if ( ready ) {
			revealRef.current();
		}
	}, [ selection, ready ] );

	// What a click opened stays as it is while the owner works in the panel; another block selected
	// closes what the canvas opened for the last one (pop-ups close themselves on a click elsewhere
	// in the frame, but a selection made in the outline never reaches the frame).
	useEffect( () => {
		const win = frame.current && frame.current.contentWindow;
		tried.current.forEach( ( entry, key ) => {
			if ( entry.id !== selection ) {
				tried.current.delete( key );
			}
		} );
		if ( win && win.document ) {
			win.document.querySelectorAll( '[data-tippy-root]' ).forEach( ( root ) => {
				// eslint-disable-next-line no-underscore-dangle
				const instance = root._tippy;
				const mark = selection ? marks.current[ selection ] : null;
				const reference = instance && instance.reference;
				if ( instance && instance.state && instance.state.isVisible && ! ( mark && reference && pathOf( mark, reference ) ) ) {
					instance.hide();
				}
			} );
			// A timer the last block started stops with it: its bar is outside the card, and its
			// buttons would belong to no block.
			stopTimers( win );
			readLayersSoon();
		}
	}, [ selection ] );

	// Another recipe, place or template: what was tried belonged to the card that was shown. The
	// new card starts as a visitor first sees it.
	useEffect( () => {
		tried.current.clear();
		closeLayersRef.current();
	}, [ slug, recipeId, place ] );

	// The visible part of the frame, for what the card fixes to the window (the timer bar): the
	// frame is as tall as the card here, so "the bottom of the window" is the bottom of the view.
	useEffect( () => {
		const element = frame.current;
		const win = element && element.contentWindow;
		if ( ! ready || ! outside || ! win || ! win.document ) {
			return undefined;
		}
		const scroller = scrollParent( element );
		const update = () => {
			const box = element.getBoundingClientRect();
			const view = scroller ? scroller.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
			const top = Math.max( 0, ( view.top - box.top ) / scale );
			const bottom = Math.min( box.height, view.bottom - box.top ) / scale;
			const root = win.document.documentElement;
			root.style.setProperty( '--wprm-te-view-top', `${ Math.round( top ) }px` );
			root.style.setProperty( '--wprm-te-view-height', `${ Math.max( 60, Math.round( bottom - top ) ) }px` );
		};
		update();
		const target = scroller || window;
		target.addEventListener( 'scroll', update, { passive: true } );
		window.addEventListener( 'resize', update );
		return () => {
			target.removeEventListener( 'scroll', update );
			window.removeEventListener( 'resize', update );
		};
	}, [ ready, outside, scale, frameHeight ] );

	// Escape with the focus outside the frame (in the panel) also closes what a click opened first.
	const hasLayers = layers.length > 0;
	useEffect( () => {
		if ( ! hasLayers || ! editable ) {
			return undefined;
		}
		const key = ( event ) => {
			if ( 'Escape' !== event.key || event.defaultPrevented ) {
				return;
			}
			const focused = document.activeElement;
			// A window or a menu of the editor closes first.
			if ( focused && focused.closest && focused.closest( '[role="dialog"], [role="listbox"], [role="menu"], .wprm-te-modal' ) ) {
				return;
			}
			if ( closeLayersRef.current() ) {
				event.preventDefault();
				event.stopPropagation();
			}
		};
		window.addEventListener( 'keydown', key, true );
		return () => window.removeEventListener( 'keydown', key, true );
	}, [ hasLayers, editable ] );

	// The block bar stays inside the canvas: a block near the right edge gets its bar moved left,
	// so its last buttons are not cut off (the Try button made it wider in round 8).
	const [ barRoom, setBarRoom ] = useState( { bar: 0, room: Infinity } );
	useLayoutEffect( () => {
		const anchor = toolbarBox.current;
		const track = anchor && anchor.parentElement;
		const holder = track && track.parentElement;
		if ( ! anchor || ! holder ) {
			return;
		}
		const next = { bar: anchor.offsetWidth, room: holder.clientWidth };
		setBarRoom( ( previous ) => ( previous.bar === next.bar && previous.room === next.room ? previous : next ) );
	} );

	// The block bar steps aside when a pop-up of the card would be under it: it goes below its
	// block, so its buttons (and the keyboard's place on them) stay.
	useLayoutEffect( () => {
		const anchor = toolbarBox.current;
		const element = frame.current;
		const block = selection && rects[ selection ];
		if ( ! hasLayers || ! anchor || ! element || ! block ) {
			setBarPlace( 'above' );
			return;
		}
		const bar = anchor.getBoundingClientRect();
		const box = element.getBoundingClientRect();
		const now = { top: ( bar.top - box.top ) / scale, left: ( bar.left - box.left ) / scale, width: bar.width / scale, height: bar.height / scale };
		// Each place as it is now when the bar is there, as it would be otherwise.
		const above = 'above' === barPlace ? now : { ...now, top: Math.max( 0, block.top - ( 40 / scale ) ) };
		const below = 'below' === barPlace ? now : { ...now, top: block.top + block.height + ( 6 / scale ) };
		const covered = ( place ) => layers.some( ( layerBox ) => overlaps( place, layerBox ) );
		// Below only when the bar is whole there: under the last block of the card it would be cut off.
		const fits = ( place ) => place.top + place.height <= ( box.height / scale ) + 1;
		let next = 'above';
		if ( covered( above ) ) {
			next = covered( below ) || ! fits( below ) ? 'hidden' : 'below';
		}
		if ( next !== barPlace ) {
			setBarPlace( next );
		}
	}, [ layers, rects, selection, scale, barPlace ] );

	// Scroll the selected block into view when it was chosen outside the canvas. A block that is not
	// drawn yet (just added) is scrolled to when its render is in.
	useEffect( () => {
		scrollPending.current = null;
		if ( ! selection ) {
			return;
		}
		if ( ! ready || ! marks.current[ selection ] ) {
			scrollPending.current = selection;
			return;
		}
		const top = markTop( marks.current[ selection ] );
		if ( null !== top ) {
			scrollToSpot( top, 80 );
		}
	}, [ selection, ready ] );

	// Blocks picked in a list of the panel (Copy style): all marked; the one just picked is brought
	// into view once, only when it is out of view.
	const scrollTarget = markedScroll ? markedScroll.id : null;
	const scrollAt = markedScroll ? markedScroll.at : 0;
	useEffect( () => {
		if ( ! scrollTarget || ! ready || ! marks.current[ scrollTarget ] ) {
			return;
		}
		const top = markTop( marks.current[ scrollTarget ] );
		if ( null !== top ) {
			scrollToSpot( top, 80 );
		}
	}, [ scrollTarget, scrollAt, ready ] );

	const selected = ! settling && selection && rects[ selection ];
	const markedList = Array.isArray( markedBlocks ) ? markedBlocks : ( markedBlocks ? [ markedBlocks ] : [] );
	// While a pop-up of the card shows, the hover outline and the plus keep off (round 8).
	const hovered = ! hasLayers && hover && hover !== selection && ! markedList.includes( hover ) && rects[ hover ];
	const picked = settling ? [] : markedList.filter( ( id ) => id !== selection && rects[ id ] ).map( ( id ) => ( { id, rect: rects[ id ] } ) );
	// Places: their lines, the one the pointer is near, the one chosen now and the one pointed at
	// in the picker's list.
	const spotLines = useMemo( () => ( spots && doc ? spots.map( ( spot ) => ( { spot, line: spotLine( spot, rects ) } ) ).filter( ( entry ) => entry.line ) : [] ), [ spots, rects ] );
	spotsRef.current = spots && spots.length ? spots : null;
	pickRef.current = 'pick' === spotMode && onSpot ? ( point ) => {
		const found = nearestSpot( spotLines, point, Infinity );
		if ( found ) {
			onSpot( found.spot.key );
		}
	} : null;
	// Over the selected block the plus and its line keep off, so a second click reaches the block
	// (round 8); its bar has "Add after".
	const overSelected = !! ( selected && pointer && pointer.x >= selected.left && pointer.x <= selected.left + selected.width && pointer.y >= selected.top && pointer.y <= selected.top + selected.height );
	const pointed = pointer && spotLines.length ? nearestSpot( spotLines, pointer, 'pick' === spotMode ? 48 : 12 ) : null;
	confirmRef.current = 'pick' === spotMode && onSpotConfirm ? ( point ) => {
		const found = nearestSpot( spotLines, point, Infinity );
		if ( found ) {
			onSpotConfirm( found.spot.key );
		}
	} : null;
	const lineOf = ( key ) => ( key ? spotLines.find( ( entry ) => entry.spot.key === key ) || null : null );
	const current = 'pick' === spotMode ? lineOf( currentSpot ) : null;
	const chosen = 'pick' === spotMode ? lineOf( selectedSpot ) : null;
	const highlighted = 'pick' === spotMode ? lineOf( highlightSpot ) : null;

	// Picking (round 5): only the selected place is brought into view, and only when it is not
	// comfortably in view; pointing at a row of the list never scrolls. The first time (the picker
	// opens), the place is shown at once; after that, smoothly.
	const target = chosen || current;
	const targetKey = target ? target.spot.key : '';
	const shownOnce = useRef( false );
	useEffect( () => {
		if ( ! target || ! frame.current || ! frame.current.contentWindow ) {
			return;
		}
		scrollToSpot( target.line.top, 120, shownOnce.current ? 'smooth' : 'auto' );
		shownOnce.current = true;
	}, [ targetKey, scale, ready, !! target ] );

	const lineElement = ( entry, kind, label ) => {
		const line = entry.line;
		const style = line.vertical ? { top: line.top, left: line.left, height: line.height } : { top: line.top, left: line.left, width: line.width };
		return (
			<div key={ `${ kind }-${ entry.spot.key }` } className={ `wprm-te-canvas-spot is-${ kind }${ line.vertical ? ' is-vertical' : '' }` } style={ style }>
				{ label && <span>{ label }</span> }
			</div>
		);
	};
	const spotLayer = [];
	const taken = new Set();
	if ( chosen ) {
		spotLayer.push( lineElement( chosen, 'chosen', current && current.spot.key === chosen.spot.key ? t( 'Here' ) : selectLabel ) );
		taken.add( chosen.spot.key );
	}
	if ( current && ! taken.has( current.spot.key ) ) {
		spotLayer.push( lineElement( current, 'current', chosen ? t( 'Here now' ) : t( 'Here' ) ) );
		taken.add( current.spot.key );
	}
	// A row the pointer is on in the list, or the place nearest the pointer on the card: a mark
	// without a label.
	const marked = highlighted || ( 'pick' === spotMode ? pointed : null );
	if ( marked && ! taken.has( marked.spot.key ) ) {
		spotLayer.push( lineElement( marked, 'pointed', '' ) );
	} else if ( 'pick' !== spotMode && pointed && ! overSelected && ! hasLayers ) {
		spotLayer.push( lineElement( pointed, 'hover', '' ) );
	}
	// The plus on the line the pointer is near.
	const plus = 'add' === spotMode && pointed && onSpot && ! settling && ! hasLayers && ! overSelected ? (
		<div className="wprm-te-canvas-plus-layer">
			<button
				type="button"
				className="wprm-te-canvas-plus"
				tabIndex={ -1 }
				aria-label={ t( 'Add a block here' ) }
				data-wprm-te-tip={ t( 'Add a block here' ) }
				style={ pointed.line.vertical ? { top: pointed.line.top + ( pointed.line.height / 2 ), left: pointed.line.left } : { top: pointed.line.top, left: Math.min( Math.max( pointer.x, pointed.line.left + 12 ), pointed.line.left + pointed.line.width - 12 ) } }
				onMouseEnter={ () => {
					overPlus.current = true;
				} }
				onMouseLeave={ () => {
					overPlus.current = false;
					setPointer( null );
				} }
				onClick={ () => {
					overPlus.current = false;
					setPointer( null );
					onSpot( pointed.spot.key );
				} }
			>
				<Icon name="plus" size={ 14 } />
			</button>
		</div>
	) : null;

	// Try again: a frame without the canvas page is made anew (it loads again, then draws); a
	// render that failed is asked again.
	const retry = () => {
		if ( onRetry ) {
			onRetry();
		}
		if ( frameFailed ) {
			if ( request.current ) {
				request.current.abort();
				request.current = null;
			}
			asked.current = null;
			drawn.current = null;
			setFailure( null );
			setFrameFailed( false );
			setReady( false );
			setShown( false );
			setAttempt( ( value ) => value + 1 );
			return;
		}
		render( true );
	};

	// The block toolbar: a box as tall as the block (and the toolbar above it), so the toolbar
	// sticks to the top of the view while the block is scrolled past, and goes with the block.
	// Scaled down, it is placed outside the scaled canvas (in the scaler, at the scaled spot):
	// sticking inside a scaled box follows the scroll at the wrong rate and leaves the view.
	const scaledToolbar = scale < 1;
	// Whether an element of the card belongs to a block itself, not to a block inside it.
	const ownOf = ( id ) => ( element ) => id === blockAt( marks.current, element, ( blockId ) => depthOf( latestDoc.current.html, blockId ) );
	let toolbarTrack = null;
	if ( selected && toolbar ) {
		const top = selected.top * scale;
		// The bar's Try button (round 8): what it clicks, and whether that is held back here.
		const found = editable ? tryTarget( marks.current[ selection ], ownOf( selection ) ) : null;
		const tryIt = found ? {
			kind: found.kind,
			held: found.held,
			onTry: () => {
				// Looked up again: the card may have been drawn anew since.
				const now = tryTarget( marks.current[ selectionRef.current ], ownOf( selectionRef.current ) );
				if ( ! now ) {
					return;
				}
				if ( now.held ) {
					if ( onTryHeldRef.current ) {
						onTryHeldRef.current( now.kind );
					}
					return;
				}
				rememberTry( selectionRef.current, now.element );
				replayClick( now.element );
				readLayersSoon();
			},
		} : null;
		toolbarTrack = (
			<div
				className={ `wprm-te-canvas-toolbar-track${ 'hidden' === barPlace ? ' is-covering' : '' }${ 'below' === barPlace ? ' is-below' : '' }` }
				style={ 'below' === barPlace
					? { top: top + ( selected.height * scale ) + 6, left: Math.max( 4, Math.min( selected.left * scale, barRoom.room - barRoom.bar - 4 ) ), height: 40 }
					: { top: Math.max( 0, top - 40 ), left: Math.max( 4, Math.min( selected.left * scale, barRoom.room - barRoom.bar - 4 ) ), height: ( selected.height * scale ) + Math.min( 40, top ) } }
			>
				<div className="wprm-te-canvas-toolbar-anchor" ref={ toolbarBox }>
					{ isValidElement( toolbar ) ? cloneElement( toolbar, { tryIt } ) : toolbar }
				</div>
			</div>
		);
	}

	const canvasStyle = {};
	if ( width ) {
		canvasStyle.width = width;
	}
	if ( outside && frameHeight ) {
		canvasStyle.height = frameHeight;
	}
	if ( scale < 1 ) {
		canvasStyle.transform = `scale(${ scale })`;
		canvasStyle[ '--wprm-te-unscale' ] = 1 / scale;
		if ( ! outside ) {
			canvasStyle.height = `${ 100 / scale }%`;
		}
	}
	const canvas = (
		<div
			className={ `wprm-te-canvas${ width ? ' has-width' : '' }${ outside ? ' is-outside' : ' is-framed' }${ clipped ? ' is-clipped' : '' }${ scale < 1 ? ' is-scaled' : '' }${ shown ? ' is-shown' : '' }${ className ? ' ' + className : '' }` }
			style={ canvasStyle }
		>
			<iframe
				key={ attempt }
				ref={ frame }
				className="wprm-te-canvas-frame"
				src={ src }
				title={ frameLabel || t( 'Template preview' ) }
				// A preview that cannot be edited is skipped by Tab: its links and videos do nothing
				// here, and keyboard users would have to pass all of them to reach the buttons under it.
				tabIndex={ editable && 'pick' !== spotMode ? undefined : -1 }
				onLoad={ ( event ) => {
					const state = frameState( event.currentTarget );
					if ( null === state ) {
						return;
					}
					// A new page: nothing of it is drawn yet.
					drawn.current = null;
					if ( ! state ) {
						setReady( false );
						failFrame();
						return;
					}
					setFrameFailed( false );
					setReady( true );
					prepareFrame();
				} }
			/>
			{ editable && (
				<div className="screen-reader-text" aria-live="polite">
					{ selection && doc && doc.html.nodes[ selection ] ? t( 'Selected: %block%', { block: describeNode( doc.html, selection ).name } ) : '' }
				</div>
			) }
			<div className="wprm-te-canvas-layer" ref={ layer } aria-hidden="true" style={ hasLayers ? { clipPath: clipAround( layers ) } : undefined }>
				{ hovered && <div className="wprm-te-canvas-hover" style={ boxStyle( hovered ) } /> }
				{ picked.map( ( entry ) => <div key={ entry.id } className="wprm-te-canvas-marked" style={ boxStyle( entry.rect ) } /> ) }
				{ selected && <div className="wprm-te-canvas-selected" style={ boxStyle( selected ) } /> }
				{ spotLayer }
			</div>
			{ plus }
			{ ! scaledToolbar && toolbarTrack }
			{ ( ! ready || ! shown ) && ! failure && ! frameFailed && <div className="wprm-te-canvas-loading" role="status">{ t( 'Loading the preview…' ) }</div> }
			{ busy && <div className="wprm-te-canvas-busy" role="status"><span className="screen-reader-text">{ t( 'Updating the preview…' ) }</span></div> }
			{ ( failure || frameFailed ) && (
				<div className="wprm-te-canvas-failure" role="alert">
					<Icon name="warning" />
					<span>{ ( ! frameFailed && failure.message ) || t( 'The preview could not be shown.' ) }</span>
					<button type="button" className="button-link" onClick={ retry }>{ t( 'Try again' ) }</button>
				</div>
			) }
		</div>
	);
	// Scaled down, a box of the scaled size holds the canvas, so the stage scrolls the right amount.
	// The box is always there (without a box of its own when not scaled): a frame that moves to
	// another parent loads again.
	return (
		<div
			className={ `wprm-te-canvas-scaler${ scale < 1 ? ' is-scaled' : '' }${ outside ? ' is-outside' : '' }` }
			style={ scale < 1 ? { width: Math.floor( width * scale ), height: outside ? Math.max( shown && ! failure && ! frameFailed ? 0 : MIN_SCALED_HEIGHT, Math.ceil( ( frameHeight || 0 ) * scale ) ) : '100%' } : undefined }
		>
			{ canvas }
			{ scaledToolbar && toolbarTrack }
		</div>
	);
}

const boxStyle = ( rect ) => ( { top: rect.top, left: rect.left, width: rect.width, height: rect.height } );

export { describeNode };
