// The visitor scrolling themselves stops a running scroll.
const userInputEvents = [ 'wheel', 'touchstart', 'mousedown', 'keydown' ];
let cancelActive = null;

/**
 * Smoothly scroll the window to an element or a vertical position.
 *
 * Small stand-in for the animated-scroll-to package with the options WP Recipe Maker uses. It stays
 * available as window.WPRMRuntime.v1.frontend.animateScrollTo for Premium bundles that import that package.
 *
 * @param {Element|number|number[]} target  Element, vertical position or [x, y] coordinates.
 * @param {Object}                  options verticalOffset (px added to the position) and speed (ms per 1000px).
 * @return {Promise<boolean>} Resolves true when the scroll is done, false when there is nothing to scroll to or the
 *                            scroll was cancelled (by a newer scroll or by the visitor scrolling themselves).
 */
export default function animateScrollTo( target, options = {} ) {
	// A newer scroll takes over from one still running.
	if ( cancelActive ) {
		cancelActive();
	}

	let top = Array.isArray( target ) ? target[1] : target;

	if ( top && top.getBoundingClientRect ) {
		top = top.getBoundingClientRect().top + window.pageYOffset;
	}

	if ( 'number' !== typeof top || ! Number.isFinite( top ) ) {
		return Promise.resolve( false );
	}

	const start = window.pageYOffset;
	const distance = Math.max( 0, top + ( options.verticalOffset || 0 ) ) - start;
	// Every frame sets the position itself, a theme's smooth scroll-behavior would fight it.
	const scrollTo = ( y ) => window.scrollTo( { top: y, left: window.pageXOffset, behavior: 'instant' } );
	const reduceMotion = window.matchMedia && window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches;

	if ( ! distance || reduceMotion || ! window.requestAnimationFrame ) {
		scrollTo( start + distance );
		return Promise.resolve( true );
	}

	const duration = Math.min( Math.max( Math.abs( distance ) / 1000 * ( options.speed || 500 ), 250 ), 3000 );

	return new Promise( ( resolve ) => {
		let startTime = null;
		let frame = null;
		const stop = ( done ) => {
			userInputEvents.forEach( ( name ) => window.removeEventListener( name, cancel, { passive: true } ) );
			if ( cancelActive === cancel ) {
				cancelActive = null;
			}
			resolve( done );
		};
		const cancel = () => {
			if ( null !== frame && window.cancelAnimationFrame ) {
				window.cancelAnimationFrame( frame );
			}
			frame = null;
			stop( false );
		};
		const step = ( now ) => {
			if ( cancelActive !== cancel ) {
				return;
			}
			startTime = null === startTime ? now : startTime;
			const progress = Math.min( 1, ( now - startTime ) / duration );
			// Ease in and out (cubic).
			const eased = progress < 0.5 ? 4 * progress * progress * progress : 1 - Math.pow( -2 * progress + 2, 3 ) / 2;

			scrollTo( start + distance * eased );

			if ( progress < 1 ) {
				frame = window.requestAnimationFrame( step );
			} else {
				stop( true );
			}
		};

		cancelActive = cancel;
		userInputEvents.forEach( ( name ) => window.addEventListener( name, cancel, { passive: true } ) );
		frame = window.requestAnimationFrame( step );
	} );
}
