/**
 * A frame for a page that changes address (the print page after each saved change): the new
 * address loads in a second frame under the one shown, which stays until the new one is in.
 * No blank or white page in between.
 *
 * - Only the address asked for last can replace the picture: going back to an address that is
 *   still shown drops the ones on their way (A → B → A keeps A).
 * - A page that fails (an error page, nothing in it) or does not load within 30 seconds keeps the
 *   old picture and says so, with Try again.
 */
import React, { useEffect, useRef, useState } from 'react';

import { t } from '../../i18n';

const LOAD_TIMEOUT = 30000;

/**
 * Whether a frame that loaded holds a page to show: the same-origin print page with content, not
 * WordPress's error page or the browser's.
 *
 * @param {HTMLIFrameElement} element Frame.
 * @return {boolean} Usable.
 */
function isUsable( element ) {
	try {
		const doc = element.contentDocument;
		if ( ! doc || ! doc.body || 'about:blank' === doc.location.href ) {
			return false;
		}
		return 'error-page' !== doc.body.id && ! doc.body.classList.contains( 'wp-die-message' ) && doc.body.childElementCount > 0;
	} catch ( error ) {
		// Not readable: an error page of the browser.
		return false;
	}
}

/**
 * The frame.
 *
 * @param {object} props { src (null while there is no address yet), className (sizes the box), title }.
 * @return {JSX.Element} Frames.
 */
export default function SwapFrame( { src, className = '', title } ) {
	// [ { src, attempt, loaded } ]: the shown one (loaded) first, then the one on its way.
	const [ frames, setFrames ] = useState( () => ( src ? [ { src, attempt: 0, loaded: false } ] : [] ) );
	const [ failed, setFailed ] = useState( false );
	const wanted = useRef( src );
	wanted.current = src;

	useEffect( () => {
		if ( ! src ) {
			return;
		}
		setFailed( false );
		setFrames( ( list ) => {
			const shownFrame = list.filter( ( frame ) => frame.loaded ).slice( -1 )[ 0 ];
			if ( shownFrame && shownFrame.src === src ) {
				// Back to what is shown: whatever was on its way is dropped.
				return [ shownFrame ];
			}
			const pending = list.find( ( frame ) => ! frame.loaded && frame.src === src );
			return ( shownFrame ? [ shownFrame ] : [] ).concat( [ pending || { src, attempt: 0, loaded: false } ] );
		} );
	}, [ src ] );

	// A page that never finishes counts as failed; the picture shown stays.
	const pendingKey = frames.filter( ( frame ) => ! frame.loaded ).map( ( frame ) => `${ frame.attempt }|${ frame.src }` ).join( ' ' );
	useEffect( () => {
		if ( ! pendingKey ) {
			return undefined;
		}
		const timer = setTimeout( () => setFailed( true ), LOAD_TIMEOUT );
		return () => clearTimeout( timer );
	}, [ pendingKey ] );

	const loaded = ( frame, element ) => {
		if ( frame.src !== wanted.current ) {
			return;
		}
		if ( ! isUsable( element ) ) {
			setFailed( true );
			return;
		}
		setFailed( false );
		// The frame that came in replaces the one shown.
		setFrames( ( list ) => list.filter( ( entry ) => entry === frame ).map( ( entry ) => ( { ...entry, loaded: true } ) ) );
	};

	const retry = () => {
		setFailed( false );
		setFrames( ( list ) => {
			const shownFrame = list.filter( ( frame ) => frame.loaded ).slice( -1 )[ 0 ];
			const pending = list.find( ( frame ) => ! frame.loaded );
			const again = { src: wanted.current, attempt: ( pending ? pending.attempt : 0 ) + 1, loaded: false };
			return ( shownFrame && shownFrame.src !== wanted.current ? [ shownFrame ] : [] ).concat( [ again ] );
		} );
	};

	const shown = frames.some( ( frame ) => frame.loaded );
	return (
		<div className={ `wprm-te-swap-frame ${ className }` }>
			{ frames.map( ( frame ) => (
				<iframe
					key={ `${ frame.attempt }|${ frame.src }` }
					className={ `wprm-te-swap-frame-item${ frame.loaded ? '' : ' is-loading' }` }
					src={ frame.src }
					title={ title }
					onLoad={ ( event ) => loaded( frame, event.currentTarget ) }
				/>
			) ) }
			{ ! shown && ! failed && <div className="wprm-te-preview-loading wprm-te-swap-frame-loading" role="status">{ t( 'Loading the preview…' ) }</div> }
			{ failed && (
				<div className="wprm-te-canvas-failure wprm-te-swap-frame-failure" role="alert">
					<span>{ t( 'The preview could not be shown.' ) }</span>
					<button type="button" className="button-link" onClick={ retry }>{ t( 'Try again' ) }</button>
				</div>
			) }
		</div>
	);
}
