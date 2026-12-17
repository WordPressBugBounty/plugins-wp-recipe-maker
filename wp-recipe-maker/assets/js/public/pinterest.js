window.WPRecipeMaker = typeof window.WPRecipeMaker === "undefined" ? {} : window.WPRecipeMaker;

const pinitUrl = 'https://assets.pinterest.com/js/pinit.js';
const pinUtilsTimeout = 5000;
const popupFeatures = 'toolbar=no,location=no,status=no,menubar=no,scrollbars=yes,resizable=yes,width=500,height=500';

window.WPRecipeMaker.pinterest = {
	pinitPromise: null,
	init() {
		document.addEventListener( 'click', function(e) {
			const target = e.target.closest ? e.target.closest( '.wprm-recipe-pin' ) : false;
			if ( target ) {
				WPRecipeMaker.pinterest.onClick( target, e );
			}
		}, false );

		// "Load pinit.js only when a visitor goes to use the Pin Recipe button": start loading it on the way there.
		if ( this.isLazy() ) {
			const preload = ( e ) => {
				if ( e.target && e.target.closest && e.target.closest( '.wprm-recipe-pin' ) ) {
					WPRecipeMaker.pinterest.preloadPinit();
				}
			};

			document.addEventListener( 'pointerover', preload, { passive: true } );
			document.addEventListener( 'focusin', preload );
			document.addEventListener( 'touchstart', preload, { passive: true } );
		}
	},
	isLazy() {
		return !! ( window.wprm_public && wprm_public.settings && wprm_public.settings.pinterest_pinit_lazy );
	},
	loadPinit() {
		if ( this.getPinUtils() ) {
			return Promise.resolve( this.getPinUtils() );
		}

		if ( ! this.pinitPromise ) {
			this.pinitPromise = new Promise( ( resolve, reject ) => {
				const script = document.createElement( 'script' );
				script.async = true;
				script.src = pinitUrl;
				// pinit.js only starts loading pinit_main.js, which defines PinUtils: wait for it a little.
				script.onload = () => {
					const started = Date.now();
					const check = () => {
						if ( this.getPinUtils() ) {
							resolve( this.getPinUtils() );
						} else if ( Date.now() - started > pinUtilsTimeout ) {
							reject( new Error( 'pinit.js did not load PinUtils.' ) );
						} else {
							setTimeout( check, 50 );
						}
					};
					check();
				};
				script.onerror = () => reject( new Error( 'pinit.js could not be loaded.' ) );
				document.head.appendChild( script );
			} ).catch( ( error ) => {
				// Blocked or offline: the button keeps working as a link. Allow another try later.
				this.pinitPromise = null;
				throw error;
			} );
		}

		return this.pinitPromise;
	},
	// Start loading pinit.js on the way to the button. A failure is handled on click.
	preloadPinit() {
		this.loadPinit().catch( () => {} );
	},
	// The Pinterest page to open when PinUtils is not there (yet). Saving an existing Pin comes first, as with PinUtils.
	getPopupUrl( el ) {
		const repin = el.dataset.repin;

		if ( repin && 'any' !== el.dataset.pinAction ) {
			return 'https://www.pinterest.com/pin/' + encodeURIComponent( repin ) + '/repin/x/';
		}

		return el.href;
	},
	openPopup( el ) {
		window.open( this.getPopupUrl( el ), 'targetWindow', popupFeatures );
	},
	onClick( el, e ) {
		e.preventDefault();

		const pinUtils = this.getPinUtils();

		if ( pinUtils ) {
			if ( el.dataset.hasOwnProperty( 'pinAction' ) && 'any' === el.dataset.pinAction ) {
				pinUtils.pinAny();
			} else {
				const url = el.dataset.url;
				const media = el.dataset.media;
				const description = el.dataset.description;
				const repin = el.dataset.repin;

				if ( repin ) {
					pinUtils.repin( repin );
				} else {
					if ( media ) {
						pinUtils.pinOne({
							url,
							media,
							description,
						});
					}
				}
			}
		} else if ( this.isLazy() && el.dataset.hasOwnProperty( 'pinAction' ) && 'any' === el.dataset.pinAction ) {
			// Picking an image from the page happens on the page itself, so it can wait for pinit.js. When it does
			// not arrive, navigate directly instead of calling window.open(), which popup blockers block after an async wait.
			this.loadPinit().then( ( loaded ) => loaded.pinAny() ).catch( () => {
				const href = el.getAttribute( 'href' );
				if ( href && '#' !== href ) {
					window.location.assign( el.href );
				}
			} );
		} else {
			// Default popup to open when pinit.js is not loaded (yet). Opened right away, as part of the click,
			// so popup blockers allow it.
			this.openPopup( el );

			if ( this.isLazy() ) {
				this.preloadPinit();
			}
		}
	},
	getPinUtils() {
		if ( window.hasOwnProperty( 'PinUtils' ) ) {
			return window.PinUtils;
		}

		return false;
	},
};

ready(() => {
	window.WPRecipeMaker.pinterest.init();
});

function ready( fn ) {
    if (document.readyState != 'loading'){
        fn();
    } else {
        document.addEventListener('DOMContentLoaded', fn);
    }
}
