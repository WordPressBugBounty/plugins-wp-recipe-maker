/**
 * Small pictures of templates, drawn with the chosen recipe: the gallery's grid, the first
 * screen's list of places and the Library's list.
 *
 * Each picture is the template rendered by WordPress in the site's theme, like the canvas, but
 * drawn as a still picture:
 * - the canvas page is fetched once per kind of place and kept as an empty shell (the theme's
 *   styles, no scripts);
 * - the templates are rendered a few at a time in one request each (POST /thumbnails), only once
 *   their picture scrolls into view, and kept for the rest of the visit;
 * - a picture is a sandboxed frame without scripts (sandbox without allow-scripts), filled from
 *   the shell with the rendered markup made inert (inert.js), shrunk with a CSS scale.
 *
 * While a picture is on its way the name and a placeholder show, and the page stays usable.
 */
import React, { useEffect, useRef, useState } from 'react';

import Api, { onLiveChange } from '../../api';
import { t } from '../../i18n';
import { canvasAddress } from '../canvas/Canvas';
import { makeInert } from '../canvas/inert';
import { addressSlug, postWidth } from './common';

// The width the template is drawn at before it is shrunk: about the width of a post's column,
// so the card fills the picture as it fills a post.
export const DRAWN_WIDTH = 700;
const BATCH = 4;
// The breakpoints of assets/js/other/size-conditions.js.
const SIZE_BREAKPOINTS = [ 400, 500, 600, 700, 800, 900 ];
const PARALLEL = 2;

const shells = new Map(); // place => Promise of a shell Document.
const pictures = new Map(); // key => { status: 'ready'|'failed', srcdoc }.
const listeners = new Map(); // key => Set of callbacks.
let waiting = []; // { key, slug, place, recipeId }.
const inFlight = new Set(); // Keys being drawn.
let running = 0;
let scheduled = false;

// Numbers for the report: how long pictures took, and how many requests they needed.
export const thumbnailStats = { requests: 0, rendered: 0, cached: 0, firstAt: null, lastAt: null };
if ( 'undefined' !== typeof window ) {
	window.wprmTemplateThumbnailStats = thumbnailStats;
}

// Pictures show what is live. A publication can change a template it does not name (a site style
// reaches every template that follows it, and such a template keeps its revision), so after one
// every picture is drawn again when it is next looked at.
let generation = 0;
onLiveChange( () => {
	generation++;
	pictures.clear();
} );

const keyOf = ( { slug, place, recipeId, revision } ) => `${ generation }|${ place }|${ recipeId }|${ slug }|${ revision || 0 }`;

/**
 * The canvas page of a kind of place without a template in it, without its scripts: the theme's
 * styles and the markup around the card.
 *
 * @param {string} place Kind of place.
 * @param {string} slug Any template of that place (the page's address needs one).
 * @return {Promise<Document>} Shell.
 */
function shellFor( place, slug ) {
	if ( ! shells.has( place ) ) {
		const promise = Api.urls( addressSlug( slug, place ), { place } ).then( ( result ) => {
			if ( ! result.ok || ! result.data.canvasUrl ) {
				throw new Error( 'no canvas address' );
			}
			thumbnailStats.requests++;
			return window.fetch( canvasAddress( result.data.canvasUrl, { source: 'none', place } ), { credentials: 'same-origin' } );
		} ).then( ( response ) => {
			if ( ! response.ok ) {
				throw new Error( 'canvas page ' + response.status );
			}
			return response.text();
		} ).then( ( text ) => {
			const doc = new window.DOMParser().parseFromString( text, 'text/html' );
			doc.querySelectorAll( 'script, noscript, link[rel="modulepreload"], link[rel="preload"][as="script"]' ).forEach( ( element ) => element.remove() );
			const base = doc.createElement( 'base' );
			base.href = window.location.origin + '/';
			doc.head.prepend( base );
			const still = doc.createElement( 'style' );
			still.textContent = 'html, body { overflow: hidden !important; } body * { animation: none !important; transition: none !important; }';
			doc.head.appendChild( still );
			return doc;
		} );
		promise.catch( () => shells.delete( place ) );
		shells.set( place, promise );
	}
	return shells.get( place );
}

/**
 * A picture's frame content: the shell with the rendered template in it, made inert.
 *
 * @param {Document} shell Shell.
 * @param {object} rendered { html, css }.
 * @return {string} Document for srcdoc.
 */
function pictureDocument( shell, rendered ) {
	const doc = shell.cloneNode( true );
	const style = doc.getElementById( 'wprm-template-canvas-css' );
	if ( style ) {
		style.textContent = rendered.css || '';
	}
	const content = doc.getElementById( 'wprm-template-canvas-content' );
	if ( content ) {
		const parsed = new window.DOMParser().parseFromString( `<!DOCTYPE html><html><body>${ rendered.html || '' }</body></html>`, 'text/html' );
		makeInert( parsed.body );
		// Videos and embedded players would load other sites in every picture: a grey box of the
		// same size stands in for them.
		parsed.body.querySelectorAll( 'iframe, video, audio' ).forEach( ( element ) => {
			const box = parsed.createElement( 'div' );
			box.style.cssText = 'background:#dcdcde;aspect-ratio:16/9;width:100%;max-width:100%;';
			element.replaceWith( box );
		} );
		// The width classes the front end's size script gives a card (wprm-max-600 and the like):
		// pictures run no scripts, so they are set here for the width the card is drawn at.
		const cardWidth = postWidth() ? Math.min( DRAWN_WIDTH, postWidth() ) : DRAWN_WIDTH;
		parsed.body.querySelectorAll( '.wprm-recipe' ).forEach( ( card ) => {
			SIZE_BREAKPOINTS.forEach( ( breakpoint ) => card.classList.add( cardWidth > breakpoint ? `wprm-min-${ breakpoint }` : `wprm-max-${ breakpoint }` ) );
		} );
		content.replaceChildren( ...Array.from( parsed.body.childNodes ).map( ( node ) => doc.importNode( node, true ) ) );
	}
	return '<!DOCTYPE html>' + doc.documentElement.outerHTML;
}

/**
 * A still picture of rendered markup in the place's shell, for other small pictures (the Add
 * window's cards): the same theme styles, inert markup and stand-ins for players.
 *
 * @param {string} place Kind of place.
 * @param {string} slug Template of that place (the shell's address needs one).
 * @param {object} rendered { html, css }.
 * @return {Promise<string>} Document for srcdoc.
 */
export function stillDocument( place, slug, rendered ) {
	return shellFor( place, slug ).then( ( shell ) => pictureDocument( shell, rendered ) );
}

const settle = ( key, picture ) => {
	inFlight.delete( key );
	pictures.set( key, picture );
	( listeners.get( key ) || [] ).forEach( ( callback ) => callback( picture ) );
	listeners.delete( key );
};

/**
 * Draw what is waiting: a few templates of the same place and recipe per request, a few requests
 * at a time.
 */
function pump() {
	while ( running < PARALLEL && waiting.length ) {
		const first = waiting[ 0 ];
		const batch = waiting.filter( ( entry ) => entry.place === first.place && entry.recipeId === first.recipeId ).slice( 0, BATCH );
		waiting = waiting.filter( ( entry ) => ! batch.includes( entry ) );
		batch.forEach( ( entry ) => inFlight.add( entry.key ) );
		running++;
		thumbnailStats.requests++;
		Promise.all( [
			shellFor( first.place, first.slug ),
			Api.thumbnails( { slugs: batch.map( ( entry ) => entry.slug ), recipeId: first.recipeId, place: first.place } ),
		] ).then( ( [ shell, result ] ) => {
			batch.forEach( ( entry ) => {
				const rendered = result.ok && result.data ? result.data[ entry.slug ] : null;
				if ( rendered && ! rendered.error ) {
					thumbnailStats.rendered++;
					thumbnailStats.firstAt = thumbnailStats.firstAt || Date.now();
					thumbnailStats.lastAt = Date.now();
					settle( entry.key, { status: 'ready', srcdoc: pictureDocument( shell, rendered ) } );
				} else {
					settle( entry.key, { status: 'failed' } );
				}
			} );
		} ).catch( () => {
			batch.forEach( ( entry ) => settle( entry.key, { status: 'failed' } ) );
		} ).finally( () => {
			running--;
			pump();
		} );
	}
}

/**
 * Ask for a picture; the callback gets it when it is drawn (at once when it already is).
 *
 * @param {object} what { slug, place, recipeId, revision }.
 * @param {Function} callback Gets { status, srcdoc }.
 * @return {Function} Stop waiting (the picture is not drawn when nobody waits for it any more).
 */
function request( what, callback ) {
	const key = keyOf( what );
	if ( pictures.has( key ) ) {
		thumbnailStats.cached++;
		callback( pictures.get( key ) );
		return () => {};
	}
	if ( ! listeners.has( key ) ) {
		listeners.set( key, new Set() );
	}
	listeners.get( key ).add( callback );
	if ( ! waiting.some( ( entry ) => entry.key === key ) && ! inFlight.has( key ) ) {
		waiting.push( { ...what, key } );
	}
	// Pictures that come into view together are asked for in the same tick: wait for the end of
	// it so they share requests.
	if ( ! scheduled ) {
		scheduled = true;
		window.setTimeout( () => {
			scheduled = false;
			pump();
		}, 0 );
	}
	return () => {
		const set = listeners.get( key );
		if ( set ) {
			set.delete( callback );
			if ( ! set.size ) {
				listeners.delete( key );
				waiting = waiting.filter( ( entry ) => entry.key !== key );
			}
		}
	};
}

/**
 * A small picture of a template. It is drawn once it scrolls into view.
 *
 * @param {object} props { template: { slug, revision, name }, place, recipeId, className,
 *                       fullCard: draw the full recipe for a scrollable gallery tile, fallback:
 *                       a picture's address shown until the drawing is in, and if it fails;
 *                       failedNote: false keeps the plain placeholder when drawing fails }.
 * @return {JSX.Element} Picture.
 */
export default function Thumbnail( { template, place, recipeId, className = '', fullCard = false, fallback = '', failedNote = true } ) {
	const box = useRef( null );
	const what = { slug: template.slug, place, recipeId, revision: template.revision };
	const key = keyOf( what );
	const [ picture, setPicture ] = useState( () => pictures.get( key ) || null );
	const [ visible, setVisible ] = useState( false );
	const [ size, setSize ] = useState( { width: 0, height: 0 } );

	useEffect( () => {
		const element = box.current;
		if ( ! element ) {
			return undefined;
		}
		const measure = () => setSize( { width: element.clientWidth, height: element.clientHeight } );
		measure();
		const resize = 'undefined' !== typeof ResizeObserver ? new ResizeObserver( measure ) : null;
		if ( resize ) {
			resize.observe( element );
		}
		if ( 'undefined' === typeof IntersectionObserver ) {
			setVisible( true );
			return () => resize && resize.disconnect();
		}
		const observer = new IntersectionObserver( ( entries ) => {
			if ( entries.some( ( entry ) => entry.isIntersecting ) ) {
				setVisible( true );
				observer.disconnect();
			}
		}, { rootMargin: '150px' } );
		observer.observe( element );
		return () => {
			observer.disconnect();
			if ( resize ) {
				resize.disconnect();
			}
		};
	}, [] );

	useEffect( () => {
		setPicture( pictures.get( key ) || null );
		if ( ! visible || pictures.has( key ) ) {
			return undefined;
		}
		return request( what, setPicture );
	}, [ key, visible ] );

	const ready = picture && 'ready' === picture.status && size.width > 0;
	return (
		<span ref={ box } className={ `wprm-te-thumb${ picture && 'ready' === picture.status ? ' is-ready' : '' }${ picture && 'failed' === picture.status ? ' is-failed' : '' } ${ className }` } aria-hidden="true">
			{ ready && <ThumbnailFrame key={ key } srcDoc={ picture.srcdoc } name={ template.name } size={ size } fullCard={ fullCard } /> }
			{ fallback && ! ready && <img className="wprm-te-thumb-fallback" src={ fallback } alt="" loading="lazy" /> }
			{ ! fallback && failedNote && picture && 'failed' === picture.status && <span className="wprm-te-thumb-note">{ t( 'No picture' ) }</span> }
		</span>
	);
}

// Measure the canvas content independently of the frame height so the picture can also
// shrink when the theme's fonts and images finish loading.
function ThumbnailFrame( { srcDoc, name, size, fullCard } ) {
	const [ content, setContent ] = useState( null );
	const [ cardHeight, setCardHeight ] = useState( 0 );
	useEffect( () => {
		if ( ! content ) {
			return undefined;
		}
		const measure = () => setCardHeight( Math.min( 30000, Math.ceil( content.getBoundingClientRect().bottom ) ) );
		measure();
		if ( 'undefined' === typeof ResizeObserver ) {
			return undefined;
		}
		const observer = new ResizeObserver( measure );
		observer.observe( content );
		return () => observer.disconnect();
	}, [ content ] );

	const scale = size.width / DRAWN_WIDTH;
	const height = fullCard ? cardHeight || DRAWN_WIDTH : Math.ceil( size.height / scale ) + 2;
	const frame = (
		<iframe
			className="wprm-te-thumb-frame"
			sandbox="allow-same-origin"
			srcDoc={ srcDoc }
			tabIndex={ -1 }
			title={ t( 'Picture of %name%', { name } ) }
			onLoad={ fullCard ? ( event ) => setContent( event.target.contentDocument.getElementById( 'wprm-template-canvas-content' ) ) : undefined }
			style={ { width: DRAWN_WIDTH, height, transform: `scale(${ scale })` } }
		/>
	);

	// A transform leaves the original frame in the scrollable area. Clip it to its
	// scaled height so scrolling ends exactly at the bottom of the recipe.
	return fullCard ? <span className="wprm-te-thumb-sheet" style={ { height: Math.ceil( height * scale ) } }>{ frame }</span> : frame;
}
