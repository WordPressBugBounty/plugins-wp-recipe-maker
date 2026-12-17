window.WPRecipeMaker = typeof window.WPRecipeMaker === "undefined" ? {} : window.WPRecipeMaker;

window.WPRecipeMaker.media = {
	init: () => {
		// The print page has its own instruction media toggle in the header.
		if ( WPRecipeMaker.media.isPrintPage() ) {
			return;
		}

		document.addEventListener( 'click', function(e) {
			const target = e.target.closest ? e.target.closest( '.wprm-recipe-media-toggle, .wprm-recipe-media-toggle-text, .wprm-media-toggle-checkbox' ) : false;
			if ( ! target ) {
				return;
			}

			if ( target.matches( '.wprm-recipe-media-toggle' ) ) {
				WPRecipeMaker.media.onClick( target, e );
			} else if ( target.matches( '.wprm-recipe-media-toggle-text' ) ) {
				WPRecipeMaker.media.onTextClick( target, e );
			} else if ( target.matches( '.wprm-media-toggle-checkbox' ) ) {
				WPRecipeMaker.media.onSwitch( target, e );
			}
        }, false );

        // Set starting state.
        WPRecipeMaker.media.setState( wprm_public.settings.instruction_media_toggle_default );
        WPRecipeMaker.media.initialized = true;
	},
	isPrintPage: () => {
		return !! ( document.body && document.body.classList.contains( 'wprm-print' ) );
	},
	onClick: ( el, e ) => {
		e.preventDefault();

        const newState = el.dataset.state;
        WPRecipeMaker.media.setState( newState, el );
    },
    onTextClick: ( el, e ) => {
        e.preventDefault();

        // A single control that always does the opposite of the current state.
        const newState = 'off' === WPRecipeMaker.media.state ? 'on' : 'off';
        WPRecipeMaker.media.setState( newState, el );
    },
    onSwitch: ( el, e ) => {
        // Check if checkbox is enabled.
        const newState = el.checked ? 'on' : 'off';
        WPRecipeMaker.media.setState( newState, el );
    },
    setState: ( newState, el = false ) => {
        const currentState = WPRecipeMaker.media.state;

        if ( ( 'on' === newState || 'off' === newState ) && newState !== currentState ) {
            // Check position of element in the viewport before toggle.
            let elTopBefore = 0;
            if ( el ) {
                elTopBefore = el.getBoundingClientRect().top;
            }

            // Toggle images.
            WPRecipeMaker.media.applyMediaDisplay( newState );

            // Check position of element in the viewport after toggle.
            // Browsers with scroll anchoring may already have kept it in place.
            let elTopAfter = 0;
            if ( el ) {
                elTopAfter = el.getBoundingClientRect().top;
            }

            // Scroll up/down as needed so element stays in view.
            const scrollDiff = elTopAfter - elTopBefore;
            if ( scrollDiff ) {
                scrollBy( 0, scrollDiff );
            }

            // Toggle buttons and switches.
            WPRecipeMaker.media.syncControls( newState );

            // Update current state.
            WPRecipeMaker.media.state = newState;
        }
    },
    applyMediaDisplay: ( state ) => {
        const medias = document.querySelectorAll( '.wprm-recipe-instruction-media' );

        for ( let media of medias ) {
            if ( 'off' === state ) {
                media.style.display = 'none';
            } else {
                media.style.display = '';
            }
        }
    },
    syncControls: ( state ) => {
        const buttons = document.querySelectorAll( '.wprm-recipe-media-toggle' );

        for ( let button of buttons ) {
            if ( state === button.dataset.state ) {
                button.classList.add( 'wprm-toggle-active' );
			} else {
				button.classList.remove( 'wprm-toggle-active' );
			}
        }

        const switches = document.querySelectorAll( '.wprm-media-toggle-checkbox' );

        for ( let switchEl of switches ) {
            switchEl.checked = state === 'on';
        }

        // Text controls show the action that is available in the current state.
        const texts = document.querySelectorAll( '.wprm-recipe-media-toggle-text' );

        for ( let text of texts ) {
            text.dataset.state = state;

            const hide = text.querySelector( '.wprm-recipe-media-toggle-text-hide' );
            const show = text.querySelector( '.wprm-recipe-media-toggle-text-show' );

            if ( hide ) {
                hide.hidden = 'on' !== state;
            }
            if ( show ) {
                show.hidden = 'on' === state;
            }
        }
    },
    refresh: () => {
        // Apply the current state to media and controls that were added after init.
        if ( ! WPRecipeMaker.media.initialized || WPRecipeMaker.media.isPrintPage() ) {
            return;
        }

        const state = WPRecipeMaker.media.state;

        WPRecipeMaker.media.syncControls( state );

        // Media is visible by default, so only newly added media needs hiding.
        if ( 'off' === state ) {
            WPRecipeMaker.media.applyMediaDisplay( state );
        }
    },
    initialized: false,
    state: 'on',
};

ready(() => {
	window.WPRecipeMaker.media.init();
});

function ready( fn ) {
    if (document.readyState != 'loading'){
        fn();
    } else {
        document.addEventListener('DOMContentLoaded', fn);
    }
}
