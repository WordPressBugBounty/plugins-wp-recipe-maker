import { __wprm } from '../shared/Translations';
import { visitorNotice } from '../shared/VisitorDialog';

window.WPRecipeMaker = typeof window.WPRecipeMaker === "undefined" ? {} : window.WPRecipeMaker;

// Source: https://docs.instacart.com/developer_platform_api.
window.WPRecipeMaker.instacart = {
	    init: () => {
	        // Add click listener.
			document.addEventListener( 'click', function(e) {
				const target = e.target.closest ? e.target.closest( '.wprm-recipe-shop-instacart' ) : false;
				if ( target ) {
					WPRecipeMaker.instacart.onClickButton( target, e );
				}
	        }, false );

			// It's a div with role="button": Enter and Space press it, like a real button.
			document.addEventListener( 'keydown', function(e) {
				if ( 'Enter' !== e.key && ' ' !== e.key ) {
					return;
				}
				const target = e.target.closest ? e.target.closest( '.wprm-recipe-shop-instacart' ) : false;
				if ( target && target === e.target ) {
					WPRecipeMaker.instacart.onClickButton( target, e );
				}
			}, false );

        // Javascript is loaded, so make sure to show buttons.
        WPRecipeMaker.instacart.show();
    },
    show: () => {
        const buttons = document.querySelectorAll( '.wprm-recipe-shop-instacart' );

        for ( let button of buttons ) {
            button.style.visibility = '';
        }
    },
	onClickButton: ( el, e ) => {
        e.preventDefault()

        // Prevent double clicks.
        if ( el.classList.contains( 'wprm-recipe-shop-instacart-loading' ) ) {
            return;
        }

        // Get recipe ID.
        const recipeId = parseInt( el.dataset.recipe );

        if ( recipeId ) {
            el.classList.add( 'wprm-recipe-shop-instacart-loading' );

            // Open window immediately on click to prevent popup blocking.
            const newWindow = window.open('about:blank', '_blank');

            // Add loading message with some basic styling (a refused tab: the page itself goes to Instacart).
            if ( newWindow ) newWindow.document.write(`
                <html>
                    <head>
                        <title>Loading Instacart...</title>
                        <style>
                            body {
                                display: flex;
                                align-items: center;
                                justify-content: center;
                                height: 100vh;
                                margin: 0;
                                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                            }
                            .loading {
                                font-size: 24px;
                                color: #333;
                            }
                        </style>
                    </head>
                    <body>
                        <div class="loading">Loading Instacart...</div>
                    </body>
                </html>
            `);

            // Something failed: close the waiting tab and say so on this page.
            const failed = () => {
                el.classList.remove( 'wprm-recipe-shop-instacart-loading' );
                if ( newWindow && ! newWindow.closed ) {
                    newWindow.close();
                }
                visitorNotice( __wprm( 'Something went wrong. Please try again later.' ) );
            };

            window.WPRecipeMaker.manager.getRecipe( recipeId ).then( ( recipe ) => {
                if ( ! recipe ) {
                    failed();
                } else {
                    const servingsSystemCombination = '' + recipe.data.currentServingsParsed + '-' + recipe.data.currentSystem;
                    const data = { recipeId, servingsSystemCombination };
                    const card = el.closest( '[data-wprm-public-post]' );
                    const publicPost = card ? card.dataset.wprmPublicPost : recipe.data.public_render_context?.wprm_public_post;
                    if ( publicPost ) {
                        data.public_render_context = { wprm_public_post: publicPost };
                    }

                    const headers = {
                        'Accept': 'application/json',
                        'Content-Type': 'application/json',
                    };
                    if ( 0 < parseInt( wprm_public.user ) ) {
                        headers['X-WP-Nonce'] = wprm_public.api_nonce;
                    }

                    fetch( `${wprm_public.endpoints.integrations}/instacart`, {
                        method: 'POST',
                        headers,
                        credentials: 'same-origin',
                        body: JSON.stringify( { data } ),
                    } ).then( ( response ) => {
                        if ( response.ok ) {
                            return response.json();
                        } else {
                            return false;
                        }
                    } ).then( ( link ) => {
                        if ( ! link ) {
                            failed();
                            return;
                        }

                        // Remove loading class.
                        el.classList.remove( 'wprm-recipe-shop-instacart-loading' );
                        visitorNotice( '' );

                        // Open link in new tab. A refused tab: this page goes to Instacart. A tab the
                        // visitor closed while waiting: they changed their mind, stay here.
                        if ( ! newWindow ) {
                            window.location.href = link;
                        } else if ( ! newWindow.closed ) {
                            newWindow.location.href = link;
                        }
                    } ).catch( failed );
                }
            } ).catch( failed );
        }
    },
};

ready(() => {
	window.WPRecipeMaker.instacart.init();
});

function ready( fn ) {
    if (document.readyState != 'loading'){
        fn();
    } else {
        document.addEventListener('DOMContentLoaded', fn);
    }
}
