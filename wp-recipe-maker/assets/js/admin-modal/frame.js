/**
 * The recipe editor on its own page (WPRM_Recipe_Editor_Page), which the admin bar shows in an
 * iframe over the front end (assets/js/editor-frame.js) or opens like any other page.
 *
 * In the frame, the page around it hears when the editor is ready, saved something and closed,
 * to show the saved recipe after closing. Nothing reloads while the
 * editor is open, so a save with errors or warnings stays on screen. On its own, closing the
 * editor goes back to where it was opened from.
 */

// Messages to the page around the frame carry this, to tell them from other messages.
export const FRAME_MESSAGE_SOURCE = 'wprm-recipe-editor';

/**
 * The editor page's settings, when this is that page.
 *
 * @return {Object|false} { recipe_id, return_url } or false.
 */
export const getFrameConfig = () => {
    const modal = window.wprm_admin_modal;
    const frame = modal && modal.frame;

    return frame && 'object' === typeof frame && frame.recipe_id ? frame : false;
};

/**
 * Whether the page is in a frame of a page on the same site. The editor page can't be framed
 * by another site (WordPress sends X-Frame-Options: SAMEORIGIN), and reading another site's
 * location throws.
 *
 * @return {boolean}
 */
const isFramed = () => {
    try {
        return window.parent !== window && window.parent.location.origin === window.location.origin;
    } catch ( e ) {
        return false;
    }
};

/**
 * Open the recipe of the editor page.
 *
 * @param {Object} app    The modal App.
 * @param {Object} config From getFrameConfig().
 * @return {Object} { closed }, to call when the editor closed.
 */
export const startFrame = ( app, config ) => {
    const framed = isFramed();

    const post = ( type, data = {} ) => {
        if ( framed ) {
            window.parent.postMessage( { source: FRAME_MESSAGE_SOURCE, type, ...data }, window.location.origin );
        }
    };

    app.open( 'recipe', {
        recipeId: parseInt( config.recipe_id, 10 ),
        // Also a save with errors: part of it reached the site. Showing it waits for the editor
        // to close. The page around the frame keeps this, also when this page reloads.
        saveCallback: () => post( 'saved' ),
    } );
    post( 'ready' );

    // The frame stays hidden until ready, so the modal couldn't take focus when it opened. When
    // the page around it gives the frame focus, the top window gets it, for keys like Escape.
    if ( framed ) {
        window.addEventListener( 'focus', () => {
            const active = document.activeElement;

            if ( ! active || active === document.body ) {
                const windows = document.querySelectorAll( '.ReactModal__Content' );

                if ( windows.length ) {
                    windows[ windows.length - 1 ].focus();
                }
            }
        } );
    }

    // A link to another page opens where it would from the editor on its own page: in the
    // window, not in the frame. Links the editor handles itself, links to a part of this
    // page and links that open elsewhere stay as they are.
    if ( framed ) {
        document.addEventListener( 'click', ( event ) => {
            if ( event.defaultPrevented || 0 !== event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ) {
                return;
            }

            const link = event.target && event.target.closest ? event.target.closest( 'a[href]' ) : null;
            const target = link ? link.getAttribute( 'target' ) : null;

            if ( ! link || ( target && '_self' !== target ) || '#' === link.getAttribute( 'href' ).charAt( 0 ) || link.hasAttribute( 'download' ) ) {
                return;
            }

            let url;
            try {
                url = new URL( link.href, window.location.href );
            } catch ( e ) {
                return;
            }

            if ( 'http:' !== url.protocol && 'https:' !== url.protocol ) {
                return;
            }

            event.preventDefault();
            window.top.location.href = url.href;
        } );
    }

    // Reloading the page, like after a crash: the page around it waits for the next one.
    window.addEventListener( 'pagehide', () => post( 'leaving' ) );

    return {
        closed: () => {
            if ( framed ) {
                post( 'closed' );
            } else if ( config.return_url ) {
                window.location.href = config.return_url;
            }
        },
    };
};
