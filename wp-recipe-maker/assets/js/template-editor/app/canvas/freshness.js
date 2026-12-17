/**
 * When what a preview shows may have changed somewhere else: a publication, an Undo or a site
 * style change in this tab (onLiveChange), or anything done in another tab or window (a draft
 * discarded, a recipe edited, a template published), noticed when this window gets focus back.
 *
 * One signal for the whole page. When the window comes back, the page's overview (which template
 * each place uses, which templates have drafts) is fetched again first (setReturnLoader), and only
 * then are the previews drawn again: a place that changed its template draws once, the new one.
 */
import { useEffect, useState } from 'react';

import { onLiveChange } from '../../api';

const listeners = new Set();
let revision = 0;
let loader = null;
let loading = null;
let again = false;

/**
 * Tell every preview to draw again.
 */
function bump() {
	revision += 1;
	listeners.forEach( ( callback ) => callback( revision ) );
}

/**
 * The window came back: fetch the overview again (once, even when focus and visibility both
 * fire), then draw again.
 */
function windowReturned() {
	if ( loading ) {
		// The answer on its way may be older than what changed since: fetch once more after it.
		again = true;
		return;
	}
	if ( ! loader ) {
		bump();
		return;
	}
	let finished;
	try {
		finished = Promise.resolve( loader() );
	} catch ( error ) {
		finished = Promise.resolve();
	}
	loading = finished.catch( () => null ).then( () => {
		loading = null;
		if ( again ) {
			again = false;
			windowReturned();
			return;
		}
		bump();
	} );
}

let installed = false;

/**
 * The window's own listeners, installed once for the page.
 */
function install() {
	if ( installed || 'undefined' === typeof window ) {
		return;
	}
	installed = true;
	onLiveChange( bump );
	// Focus going into one of the page's own frames is not leaving: only a window that really
	// lost focus (another tab, window or app) counts when it comes back.
	let away = false;
	let check = null;
	window.addEventListener( 'blur', () => {
		clearTimeout( check );
		check = setTimeout( () => {
			if ( ! document.hasFocus() ) {
				away = true;
			}
		}, 0 );
	} );
	const back = () => {
		if ( away ) {
			away = false;
			windowReturned();
		}
	};
	window.addEventListener( 'focus', back );
	document.addEventListener( 'visibilitychange', () => {
		if ( 'hidden' === document.visibilityState ) {
			away = true;
		} else {
			back();
		}
	} );
}

/**
 * What to fetch again when the window comes back, before the previews draw again (the App's
 * overview). Returns a function that removes it.
 *
 * @param {Function} next Returns a promise.
 * @return {Function} Remove.
 */
export function setReturnLoader( next ) {
	install();
	loader = next;
	return () => {
		if ( loader === next ) {
			loader = null;
		}
	};
}

/**
 * Call a function each time previews should draw again (after the overview is in). Returns a
 * function that stops it.
 *
 * @param {Function} callback Called with the new revision.
 * @return {Function} Stop.
 */
export function onFreshness( callback ) {
	install();
	listeners.add( callback );
	return () => listeners.delete( callback );
}

/**
 * A number that goes up each time previews should be drawn again.
 *
 * @return {number} Revision.
 */
export default function useFreshness() {
	const [ value, setValue ] = useState( revision );
	useEffect( () => {
		// A change between the first render and now counts too.
		setValue( revision );
		return onFreshness( setValue );
	}, [] );
	return value;
}
