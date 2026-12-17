import { ensureStyle } from './ensure-style';

window.WPRecipeMaker = typeof window.WPRecipeMaker === "undefined" ? {} : window.WPRecipeMaker;

function isUsableDimension( value ) {
	return Number.isFinite( value ) && value > 0;
}

function parseAllowedFacadeUrl( value ) {
	if ( ! value || 'string' !== typeof value ) {
		return null;
	}

	let url;
	try {
		// Require an absolute URL (no base URL) so relative or executable schemes are rejected.
		url = new URL( value );
	} catch ( error ) {
		return null;
	}

	if ( 'https:' !== url.protocol && 'http:' !== url.protocol ) {
		return null;
	}

	const host = url.hostname.toLowerCase();
	const isYoutube = ( 'youtube.com' === host || 'www.youtube.com' === host || 'youtube-nocookie.com' === host || 'www.youtube-nocookie.com' === host )
		&& /^\/embed\/[A-Za-z0-9_-]{11}$/.test( url.pathname );
	const isVimeo = 'player.vimeo.com' === host
		&& /^\/video\/\d+(?:\/.*)?$/.test( url.pathname );

	return isYoutube || isVimeo ? url : null;
}

// A regular iframe can load video.js before a grid inserts the first click-to-play preview.
const styleFacades = ( root = document ) => {
	const selector = '.wprm-recipe-video-facade';
	if ( ( root.matches && root.matches( selector ) ) || root.querySelector( selector ) ) {
		ensureStyle( 'wprm-public-video-facade', 'public-video-facade.css' );
		return true;
	}
	return false;
};

// Source: twentytwenty.intrinsicRatioVideos
window.WPRecipeMaker.video = {
	load() {
		window.addEventListener( 'resize', function() {
			this.forceRatio();
        }.bind( this ) );

		window.WPRecipeMaker.video.init();
	},
	init() {
		this.forceRatio();
    },
	initFacades() {
		// Stop looking as soon as the first preview has its stylesheet.
		const loader = window.WPRecipeMaker.publicLoader;
		const enabled = window.wprm_public && wprm_public.settings && wprm_public.settings.performance_video_facade;
		if ( ! styleFacades() && false !== enabled ) {
			if ( loader && loader.registerDetector ) {
				loader.registerDetector( styleFacades );
			} else if ( enabled && window.MutationObserver ) {
				// Combined bundles have no shared observer. Only watch on sites that opted in.
				const observer = new MutationObserver( ( mutations ) => {
					for ( const mutation of mutations ) {
						for ( const node of mutation.addedNodes ) {
							if ( 1 === node.nodeType && styleFacades( node ) ) {
								observer.disconnect();
								return;
							}
						}
					}
				} );
				observer.observe( document.documentElement, { childList: true, subtree: true } );
			} else {
				// Cached pages may predate the localized setting.
				document.addEventListener( 'wprmRecipeInit', () => styleFacades() );
			}
		}

		document.addEventListener( 'click', ( e ) => {
			const button = e.target.closest ? e.target.closest( '.wprm-recipe-video-facade-button' ) : false;
			if ( button && ! e._wprmVideoQueued ) {
				e.preventDefault();
				this.playFacade( button );
			}
		} );
	},
	// Swap the preview image for the player. Also used by the split bundle for a click while this file was loading.
	playFacade( button ) {
		const facade = button.closest( '.wprm-recipe-video-facade' );
		if ( ! facade || ! facade.parentNode ) {
			return;
		}

		const data = facade.dataset;
		const src = parseAllowedFacadeUrl( data.src );
		if ( ! src ) {
			return;
		}
		src.searchParams.set( 'autoplay', '1' );

		// The click started the video: let the player play it.
		const allow = ( data.allow || 'accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share' ).split( ';' ).map( ( feature ) => feature.trim() ).filter( Boolean );
		if ( ! allow.includes( 'autoplay' ) ) {
			allow.push( 'autoplay' );
		}

		const iframe = document.createElement( 'iframe' );
		iframe.src = src.toString();
		iframe.title = data.title || '';
		// Only real pixel sizes. The preview's box keeps the ratio and size, the player fills it.
		if ( isUsableDimension( Number( data.width ) ) && isUsableDimension( Number( data.height ) ) ) {
			iframe.width = data.width;
			iframe.height = data.height;
		}
		iframe.setAttribute( 'frameborder', '0' );
		iframe.setAttribute( 'allow', allow.join( '; ' ) );
		iframe.setAttribute( 'allowfullscreen', '' );
		iframe.setAttribute( 'referrerpolicy', data.referrerpolicy || 'strict-origin-when-cross-origin' );
		if ( data.class ) {
			iframe.className = data.class;
		}
		// The box sizes the player: forceRatio() leaves it alone.
		iframe.classList.add( 'intrinsic-ignore' );

		// Keep the preview's box, with its ratio, around the player.
		facade.classList.add( 'wprm-recipe-video-facade-playing' );
		facade.textContent = '';
		facade.appendChild( iframe );
		iframe.focus();
	},
	forceRatio() {
		document.querySelectorAll( '.wprm-recipe iframe, .wprm-recipe object, .wprm-recipe video, .wprm-recipe-video-container iframe, .wprm-recipe-video-container object, .wprm-recipe-video-container video' ).forEach( function( video ) {
			const container = video.parentNode;

			if ( video.classList.contains( 'intrinsic-ignore' ) || container.classList.contains( 'intrinsic-ignore' )
				|| video.matches( '.wprm-recipe-container .raptive-player-container video[title="Advertisement"]' ) ) {
				return;
			}

			const targetWidth = container.offsetWidth;
			if ( ! isUsableDimension( targetWidth ) ) {
				return;
			}

			let originalWidth = Number( video.dataset.origwidth );
			let originalHeight = Number( video.dataset.origheight );
			const hasProportions = isUsableDimension( originalWidth ) && isUsableDimension( originalHeight );
			if ( ! hasProportions ) {
				originalWidth = Number( video.width );
				originalHeight = Number( video.height );
				if ( ! isUsableDimension( originalWidth ) || ! isUsableDimension( originalHeight ) ) {
					return;
				}
			}

			const targetHeight = originalHeight * ( targetWidth / originalWidth );
			if ( ! isUsableDimension( targetHeight ) ) {
				return;
			}

			if ( ! hasProportions ) {
				video.dataset.origwidth = originalWidth;
				video.dataset.origheight = originalHeight;
			}
			video.style.width = targetWidth + 'px';
			video.style.height = targetHeight + 'px';
		} );
    },
};

window.WPRecipeMaker.video.initFacades();

ready(() => {
    if ( wprm_public.settings.video_force_ratio ) {
        window.WPRecipeMaker.video.load();
    }
});

function ready( fn ) {
    if (document.readyState != 'loading'){
        fn();
    } else {
        document.addEventListener('DOMContentLoaded', fn);
    }
}
