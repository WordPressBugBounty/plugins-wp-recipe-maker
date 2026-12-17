/**
 * The pictures on the Add window's cards.
 *
 * Round 5: a picture shows the block as it will look on this card once added. Every block that
 * can be rendered is drawn by WordPress with the site's recipe and the template's own styles,
 * with the text Add puts in (schema/catalog.js): recipe fields, ready-made sections, layout blocks,
 * features, sharing buttons, other services, snippet and roundup fields. Blocks are rendered
 * through the render route (a few per request, only once their card scrolls into view, kept for
 * the rest of the visit) and shown as still pictures like the gallery's (Thumbnail.js: a frame
 * without scripts, inert markup, players replaced by grey boxes).
 *
 * Framing, one rule for the whole grid so it reads as one family:
 * - a block is laid out at the picture's own width and shown at TEXT_SCALE, so text has about the
 *   same size on every card; a block wider than that is scaled down until it fits;
 * - a section (a ready-made section) is laid out at a real card's width and scaled down to the
 *   picture, so it shows the desktop layout;
 * - a photo alone fills the width;
 * - the block sits in the middle with room around it; a taller one starts at its top and fades
 *   out at the bottom.
 *
 * When a block shows nothing (the recipe has nothing for it, a setting is off, it needs setting
 * up first) its fixed drawing (CardSketches.js) is shown with a quiet note saying why.
 */
import React, { useEffect, useRef, useState } from 'react';

import Api from '../../api';
import { t } from '../../i18n';
import Icon from '../Icon';
import { stillDocument } from '../home/Thumbnail';
import SketchDrawing from './CardSketches';

// The size text is shown at, relative to the card (a little smaller than on the card, as in a
// thumbnail), and the room around a block.
export const TEXT_SCALE = 0.85;
const PAD = 14;
// The width sections are laid out at when the editor does not know the card's width.
const CARD_WIDTH = 640;
// The frame is as wide as a desktop window, so the card's desktop layout applies (columns side by
// side, no phone sizes); the block itself gets the width it is laid out at.
const VIEWPORT = 1100;
// Elements whose box is part of the picture (the rest counts by its text).
const PAINTED = /^(img|svg|canvas|video|iframe|picture|hr|input|button|select|textarea)$/i;
const BATCH = 10;
const PARALLEL = 2;
// How long a card stays near the view before its picture is asked for, in ms.
const DWELL = 150;
const SAMPLE = 'wprm-te-sample';
// A block that needs setting up first renders this placeholder on the canvas.
const PLACEHOLDER = '.wprm-template-editor-premium-only';

const drawings = new Map(); // key => { status: 'ready'|'failed', srcdoc }.
const listeners = new Map(); // key => Set of callbacks.
let waiting = []; // { key, sample, html, css, context }.
const inFlight = new Set();
let running = 0;
let scheduled = false;

// Numbers for the tests: how many render requests the pictures needed.
export const pictureStats = { requests: 0, drawn: 0 };
if ( 'undefined' !== typeof window ) {
	window.wprmTemplateCardPictureStats = pictureStats;
}

/**
 * A short hash of a text, for cache keys.
 *
 * @param {string} text Text.
 * @return {string} Hash.
 */
function hash( text ) {
	let value = 0;
	for ( let i = 0; i < text.length; i++ ) {
		// eslint-disable-next-line no-bitwise
		value = ( ( value << 5 ) - value + text.charCodeAt( i ) ) | 0;
	}
	return String( value >>> 0 ); // eslint-disable-line no-bitwise
}

/**
 * What the blocks are drawn with: { slug, place, recipeId, name, css, fonts, siteStyles,
 * cardWidth, key }.
 *
 * @param {object} what { slug, place, recipeId, name, css, fonts, siteStyles, cardWidth }.
 * @return {object} Context with its key.
 */
export function pictureContext( what ) {
	return { ...what, key: `${ what.slug }|${ what.place }|${ what.recipeId }|${ hash( what.css || '' ) }|${ hash( JSON.stringify( what.siteStyles || {} ) + JSON.stringify( what.fonts || [] ) ) }` };
}

const settle = ( key, drawing ) => {
	inFlight.delete( key );
	drawings.set( key, drawing );
	( listeners.get( key ) || [] ).forEach( ( callback ) => callback( drawing ) );
	listeners.delete( key );
};

/**
 * The rendered card with only one sample left in it (the card's own wrapper and classes stay, so
 * the template's styles reach the block).
 *
 * @param {string} html Rendered markup with every sample.
 * @param {string} sample Sample key.
 * @return {string} Markup.
 */
function onlySample( html, sample ) {
	const doc = new window.DOMParser().parseFromString( `<!DOCTYPE html><html><body>${ html }</body></html>`, 'text/html' );
	doc.querySelectorAll( `.${ SAMPLE }` ).forEach( ( element ) => {
		if ( element.getAttribute( 'data-sample' ) !== sample ) {
			element.remove();
		}
	} );
	return doc.body.innerHTML;
}

/**
 * Draw what is waiting: up to BATCH blocks of the same context per request.
 */
function pump() {
	while ( running < PARALLEL && waiting.length ) {
		const first = waiting[ 0 ];
		const batch = waiting.filter( ( entry ) => entry.context.key === first.context.key ).slice( 0, BATCH );
		waiting = waiting.filter( ( entry ) => ! batch.includes( entry ) );
		batch.forEach( ( entry ) => inFlight.add( entry.key ) );
		running++;
		pictureStats.requests++;
		const context = first.context;
		const templateClass = `.wprm-recipe-template-${ context.slug }`;
		const html = batch.map( ( entry ) => `<div class="${ SAMPLE }" data-sample="${ entry.sample }">\n${ entry.html }\n</div>` ).join( '\n' );
		const css = [ context.css || '', ...batch.map( ( entry ) => ( entry.css || '' ).replace( /%template%/g, templateClass ) ) ].join( '\n' );
		Api.render( { slug: context.slug, content: { name: context.name || '', html, css, fonts: context.fonts || [] }, recipeId: context.recipeId, place: context.place, siteStyles: context.siteStyles || {} } ).then( ( result ) => {
			if ( ! result.ok ) {
				throw new Error( 'render' );
			}
			return Promise.all( batch.map( ( entry ) => stillDocument( context.place, context.slug, { html: onlySample( result.data.html, entry.sample ), css: result.data.css } ).then(
				( srcdoc ) => {
					pictureStats.drawn++;
					settle( entry.key, { status: 'ready', srcdoc } );
				},
				() => settle( entry.key, { status: 'failed' } )
			) ) );
		} ).catch( () => {
			batch.forEach( ( entry ) => inFlight.has( entry.key ) && settle( entry.key, { status: 'failed' } ) );
		} ).finally( () => {
			running--;
			pump();
		} );
	}
}

/**
 * Ask for a drawing; the callback gets it when it is in (at once when it already is).
 *
 * @param {object} job { key, sample, html, css, context }.
 * @param {Function} callback Gets { status, srcdoc }.
 * @return {Function} Stop waiting.
 */
function request( job, callback ) {
	if ( drawings.has( job.key ) ) {
		callback( drawings.get( job.key ) );
		return () => {};
	}
	if ( ! listeners.has( job.key ) ) {
		listeners.set( job.key, new Set() );
	}
	listeners.get( job.key ).add( callback );
	if ( ! waiting.some( ( entry ) => entry.key === job.key ) && ! inFlight.has( job.key ) ) {
		waiting.push( job );
	}
	if ( ! scheduled ) {
		scheduled = true;
		window.setTimeout( () => {
			scheduled = false;
			pump();
		}, 0 );
	}
	return () => {
		const set = listeners.get( job.key );
		if ( set ) {
			set.delete( callback );
			if ( ! set.size ) {
				listeners.delete( job.key );
				waiting = waiting.filter( ( entry ) => entry.key !== job.key );
			}
		}
	};
}

/**
 * Keep only the part of a block that shows a feature (an instruction step with a timer in it):
 * everything else of the sample is hidden.
 *
 * @param {Element} sample The sample.
 * @param {object}  focus  { marker, around }.
 * @return {boolean} Whether the block shows the feature.
 */
function keepFocus( sample, focus ) {
	const marker = sample.querySelector( focus.marker );
	if ( ! marker ) {
		return false;
	}
	const around = marker.closest( focus.around ) || marker;
	for ( let node = around; node && node !== sample; node = node.parentElement ) {
		Array.from( node.parentElement ? node.parentElement.children : [] ).forEach( ( sibling ) => {
			if ( sibling !== node ) {
				sibling.style.setProperty( 'display', 'none', 'important' );
			}
		} );
	}
	return true;
}

/**
 * Hide everything of the page around the sample (the post text a snippet sits above, a roundup's
 * neighbours), so a picture shows the block alone. The boxes it sits in stay: they give it its
 * width, font and background.
 *
 * @param {Element} sample The sample.
 */
function isolate( sample ) {
	for ( let node = sample; node && node.parentElement && 'HTML' !== node.parentElement.tagName; node = node.parentElement ) {
		Array.from( node.parentElement.children ).forEach( ( sibling ) => {
			if ( sibling !== node && ! /^(script|style|link|meta|template)$/i.test( sibling.tagName ) ) {
				sibling.style.setProperty( 'display', 'none', 'important' );
			}
		} );
	}
}

/**
 * Call back once the fonts and pictures of a drawing frame are in.
 *
 * @param {Element}  element The iframe.
 * @param {Function} done    Called for the fonts and for each picture that was still loading.
 */
function watchLate( element, done ) {
	let doc = null;
	try {
		doc = element ? element.contentDocument : null;
	} catch ( error ) {
		doc = null;
	}
	if ( ! doc ) {
		return;
	}
	if ( doc.fonts && doc.fonts.ready ) {
		doc.fonts.ready.then( done, () => {} );
	}
	doc.querySelectorAll( 'img' ).forEach( ( image ) => {
		if ( ! image.complete ) {
			image.addEventListener( 'load', done, { once: true } );
		}
	} );
}

/**
 * The note under a fixed drawing that stands in for a live picture.
 *
 * @param {string} why 'recipe' | 'feature' | 'other' | 'setup'.
 * @return {string} Note.
 */
const noteFor = ( why ) => ( {
	recipe: t( 'Empty for the recipe shown here' ),
	feature: t( 'Not in the recipe shown here' ),
	setup: t( 'Not set up on this site yet' ),
} )[ why ] || t( 'Shows nothing with this recipe or settings' );

/**
 * A block drawn with the recipe and the template's styles. A block that shows nothing gets its
 * fixed drawing and says why.
 *
 * @param {object} props { item, context }.
 * @return {JSX.Element} Picture.
 */
function LivePicture( { item, context } ) {
	const box = useRef( null );
	const frame = useRef( null );
	const picture = item.picture;
	const key = `${ context.key }|${ item.key }|${ hash( ( picture.html || '' ) + ( picture.css || '' ) ) }`;
	const wide = 'wide' === picture.shape;
	const [ drawing, setDrawing ] = useState( () => drawings.get( key ) || null );
	const [ visible, setVisible ] = useState( false );
	const [ boxWidth, setBoxWidth ] = useState( 0 );
	const [ fit, setFit ] = useState( null ); // { scale, x, y, height, background, tall } or { empty: why }.
	const later = useRef( [] );
	useEffect( () => () => later.current.forEach( ( id ) => clearTimeout( id ) ), [] );

	// The picture's width, kept up to date (the grid goes from two to three cards a row).
	useEffect( () => {
		const holder = box.current;
		if ( ! holder ) {
			return undefined;
		}
		setBoxWidth( holder.clientWidth );
		if ( 'undefined' === typeof ResizeObserver ) {
			return undefined;
		}
		const observer = new ResizeObserver( () => setBoxWidth( holder.clientWidth ) );
		observer.observe( holder );
		return () => observer.disconnect();
	}, [] );

	// In view: near the visible part of the list for a moment (round 6: the Add window is one long
	// list, so a card scrolled past quickly asks for nothing, and one that leaves the view before
	// its turn drops out of the queue).
	useEffect( () => {
		const element = box.current;
		if ( ! element || 'undefined' === typeof IntersectionObserver ) {
			setVisible( true );
			return undefined;
		}
		let timer = null;
		const observer = new IntersectionObserver( ( entries ) => {
			const inView = entries[ entries.length - 1 ].isIntersecting;
			clearTimeout( timer );
			if ( inView ) {
				timer = setTimeout( () => setVisible( true ), DWELL );
			} else {
				setVisible( false );
			}
		}, { rootMargin: '100px' } );
		observer.observe( element );
		return () => {
			clearTimeout( timer );
			observer.disconnect();
		};
	}, [] );

	useEffect( () => {
		setDrawing( drawings.get( key ) || null );
		setFit( null );
	}, [ key ] );

	useEffect( () => {
		if ( ! visible ) {
			return undefined;
		}
		if ( drawings.has( key ) ) {
			// Drawn while it was out of view.
			setDrawing( drawings.get( key ) );
			return undefined;
		}
		return request( { key, sample: item.key, html: picture.html, css: picture.css || '', context }, setDrawing );
	}, [ key, visible ] );

	// The width the block is laid out at: a section at a card's width (or its own), the rest at
	// the picture's own width at TEXT_SCALE.
	const room = Math.max( 0, boxWidth - ( 2 * PAD ) );
	const cardWidth = Math.max( 480, Math.min( 900, context.cardWidth || CARD_WIDTH ) );
	let drawnWidth = Math.round( room / TEXT_SCALE );
	if ( wide ) {
		drawnWidth = picture.width || cardWidth;
	}

	// Once the picture is in: what the block shows, its background, and how to fit it in the box.
	const measure = () => {
		const element = frame.current;
		const holder = box.current;
		if ( ! element || ! holder ) {
			return;
		}
		let doc = null;
		try {
			doc = element.contentDocument;
		} catch ( error ) {
			doc = null;
		}
		const sample = doc ? doc.querySelector( `.${ SAMPLE }` ) : null;
		if ( ! sample || ! doc.defaultView ) {
			setFit( { empty: picture.empty } );
			return;
		}
		if ( sample.querySelector( PLACEHOLDER ) ) {
			setFit( { empty: 'setup' } );
			return;
		}
		isolate( sample );
		if ( picture.focus && ! keepFocus( sample, picture.focus ) ) {
			setFit( { empty: picture.empty } );
			return;
		}
		const view = doc.defaultView;
		// Without the theme around it, a picture would keep its full size: as on a page, it is no
		// wider than its block. The block gets the width it is laid out at, whatever the card's
		// own width and padding around it.
		let style = doc.getElementById( 'wprm-te-sample-style' );
		if ( ! style ) {
			style = doc.createElement( 'style' );
			style.id = 'wprm-te-sample-style';
			doc.head.appendChild( style );
		}
		const base = `.${ SAMPLE } img { max-width: 100%; height: auto; } html, body { overflow: hidden !important; }`;
		let layoutWidth = drawnWidth;
		if ( wide && sample.parentElement ) {
			// A section is as wide as the post column gives the card, but never wider than the
			// card itself makes it (Chic's card is narrower than the column).
			style.textContent = base;
			const parent = sample.parentElement;
			const parentStyle = view.getComputedStyle( parent );
			const inside = parent.clientWidth - parseFloat( parentStyle.paddingLeft || 0 ) - parseFloat( parentStyle.paddingRight || 0 );
			if ( inside > 200 ) {
				layoutWidth = Math.min( layoutWidth, Math.round( inside ) );
			}
		}
		const rule = `${ base } .${ SAMPLE } { box-sizing: border-box !important; width: ${ layoutWidth }px !important; max-width: none !important; }`;
		if ( style.textContent !== rule ) {
			style.textContent = rule;
		}
		// The boxes around the block never cut it off.
		for ( let around = sample.parentElement; around && 'BODY' !== around.tagName; around = around.parentElement ) {
			around.style.setProperty( 'overflow', 'visible', 'important' );
		}
		let rect = null;
		const add = ( part ) => {
			if ( part.width < 1 || part.height < 1 ) {
				return;
			}
			rect = rect ? { left: Math.min( rect.left, part.left ), top: Math.min( rect.top, part.top ), right: Math.max( rect.right, part.right ), bottom: Math.max( rect.bottom, part.bottom ) } : { left: part.left, top: part.top, right: part.right, bottom: part.bottom };
		};
		// Its text (the lines of each piece of text, not the boxes around them: a heading's box is
		// as wide as the card)...
		const range = doc.createRange();
		const walker = doc.createTreeWalker( sample, view.NodeFilter.SHOW_TEXT );
		let hasText = false;
		for ( let node = walker.nextNode(); node; node = walker.nextNode() ) {
			if ( '' === node.textContent.trim() ) {
				continue;
			}
			const parent = node.parentElement;
			if ( parent && ( 'hidden' === view.getComputedStyle( parent ).visibility || ! parent.getClientRects().length ) ) {
				continue;
			}
			range.selectNodeContents( node );
			const before = rect;
			Array.from( range.getClientRects() ).forEach( add );
			hasText = hasText || before !== rect;
		}
		// ...and the boxes it paints: pictures, and boxes with a background or a border.
		let photoOnly = ! hasText;
		sample.querySelectorAll( '*' ).forEach( ( child ) => {
			const style = view.getComputedStyle( child );
			if ( 'none' === style.display || 'hidden' === style.visibility || ! child.getClientRects().length ) {
				return;
			}
			const filled = ! /^(transparent|rgba\(0, 0, 0, 0\))$/.test( style.backgroundColor ) || 'none' !== style.backgroundImage;
			const bordered = [ 'Top', 'Right', 'Bottom', 'Left' ].filter( ( side ) => 'none' !== style[ `border${ side }Style` ] && parseFloat( style[ `border${ side }Width` ] ) > 0 ).length >= 1;
			if ( PAINTED.test( child.tagName ) || filled || bordered ) {
				add( child.getBoundingClientRect() );
				photoOnly = photoOnly && /^(img|picture)$/i.test( child.tagName );
			}
		} );
		if ( ! rect || rect.right - rect.left < 2 || rect.bottom - rect.top < 2 ) {
			setFit( { empty: picture.empty } );
			return;
		}
		// The background the block sits on: the first one around it. The boxes around the block
		// (the card, the page) take that colour and lose their frames, so only the block shows.
		let background = '';
		for ( let around = sample; around && around.nodeType === 1; around = around.parentElement ) {
			const color = view.getComputedStyle( around ).backgroundColor;
			if ( color && ! /^(transparent|rgba\(0, 0, 0, 0\))$/.test( color ) ) {
				background = color;
				break;
			}
		}
		background = background || '#ffffff';
		for ( let around = sample; around && around.nodeType === 1; around = around.parentElement ) {
			around.style.setProperty( 'background', background, 'important' );
			around.style.setProperty( 'box-shadow', 'none', 'important' );
			around.style.setProperty( 'border-color', 'transparent', 'important' );
			around.style.setProperty( 'outline', 'none', 'important' );
		}
		const width = holder.clientWidth;
		const height = holder.clientHeight;
		const available = width - ( 2 * PAD );
		const blockWidth = rect.right - rect.left;
		const blockHeight = rect.bottom - rect.top;
		let scale = Math.min( TEXT_SCALE, available / blockWidth );
		if ( wide ) {
			scale = Math.min( 1, available / blockWidth );
			// A section a little taller than the box is shown whole, a bit smaller, rather than
			// fading out over its last part (the name at the bottom of "Name over the photo").
			const toFitHeight = ( height - ( 2 * PAD ) ) / blockHeight;
			if ( toFitHeight < scale && toFitHeight >= scale * 0.7 ) {
				scale = toFitHeight;
			}
		} else if ( photoOnly ) {
			// A picture alone (the photo, a QR code) is shown whole: as large as the box takes.
			scale = Math.min( 4, available / blockWidth, ( height - ( 2 * PAD ) ) / blockHeight );
		}
		const shownWidth = blockWidth * scale;
		const shownHeight = blockHeight * scale;
		const x = ( width - shownWidth ) / 2;
		// A block that fits sits in the middle; a taller one starts at its top and fades out.
		const tall = shownHeight > height - ( 2 * PAD ) + 0.5;
		const y = tall ? PAD : ( height - shownHeight ) / 2;
		setFit( { scale, x: x - ( rect.left * scale ), y: y - ( rect.top * scale ), height: Math.ceil( rect.bottom + ( height / scale ) ), background, tall } );
	};
	const measureNow = useRef( measure );
	measureNow.current = measure;

	const ready = drawing && 'ready' === drawing.status;
	const failed = drawing && 'failed' === drawing.status;
	const empty = fit && fit.empty;
	const drawn = fit && ! fit.empty;

	// Another width, of the block's layout or of the box alone (a section keeps its layout width
	// when the grid goes from one card a row to two): laid out again in the frame, then fitted
	// again.
	const lastWidth = useRef( `${ drawnWidth }|${ boxWidth }` );
	useEffect( () => {
		const widths = `${ drawnWidth }|${ boxWidth }`;
		if ( ! ready || lastWidth.current === widths ) {
			lastWidth.current = widths;
			return undefined;
		}
		lastWidth.current = widths;
		const timer = setTimeout( () => measureNow.current(), 60 );
		return () => clearTimeout( timer );
	}, [ drawnWidth, boxWidth ] );

	if ( empty || failed ) {
		// Nothing to draw: the block's fixed drawing, and why.
		return (
			<span ref={ box } className="wprm-te-card-picture is-sketch is-stand-in" aria-hidden="true">
				<SketchDrawing id={ picture.sketch.id } name={ item.name } />
				{ empty && <span className="wprm-te-card-picture-note">{ noteFor( fit.empty ) }</span> }
			</span>
		);
	}
	return (
		<span ref={ box } className={ `wprm-te-card-picture is-live${ drawn ? ' is-ready' : '' }` } style={ drawn ? { background: fit.background } : undefined } aria-hidden="true">
			{ ready && boxWidth > 0 && (
				<iframe
					ref={ frame }
					className="wprm-te-card-frame"
					sandbox="allow-same-origin"
					srcDoc={ drawing.srcdoc }
					tabIndex={ -1 }
					title={ t( 'Picture of %name%', { name: item.name } ) }
					onLoad={ () => {
						measure();
						// Pictures and fonts arrive a little later: measure again when they are in
						// (a font that arrives late makes the lines wider than first measured).
						later.current.push( setTimeout( () => measureNow.current(), 500 ), setTimeout( () => measureNow.current(), 1500 ) );
						watchLate( frame.current, () => measureNow.current() );
					} }
					style={ drawn ? { width: VIEWPORT, height: fit.height, transform: `translate(${ fit.x }px, ${ fit.y }px) scale(${ fit.scale })` } : { width: VIEWPORT, height: 1200 } }
				/>
			) }
			{ drawn && fit.tall && <span className="wprm-te-card-fade" style={ { background: `linear-gradient(to bottom, transparent, ${ fit.background })` } } /> }
			{ ! drawn && (
				<span className="wprm-te-card-picture-icon">
					<Icon name={ item.icon } size={ 22 } />
				</span>
			) }
		</span>
	);
}

/**
 * A fixed drawing in a card's picture.
 *
 * @param {object} props { id, name }.
 * @return {JSX.Element} Picture.
 */
export function Sketch( { id, name } ) {
	return (
		<span className="wprm-te-card-picture is-sketch" aria-hidden="true">
			<SketchDrawing id={ id } name={ name } />
		</span>
	);
}

/**
 * The picture of a card.
 *
 * @param {object} props { item, context: pictureContext() or null when nothing is drawn live }.
 * @return {JSX.Element} Picture.
 */
export default function CardPicture( { item, context } ) {
	if ( 'live' === item.picture.kind && context ) {
		return <LivePicture item={ item } context={ context } />;
	}
	return <Sketch id={ item.picture.sketch.id } name={ item.name } />;
}
