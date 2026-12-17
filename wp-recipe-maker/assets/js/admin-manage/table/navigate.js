import { setCameFrom } from './sessionState';

/**
 * Moving between the pages of the Manage page through the router (review 7, finding 7), so a
 * link to another table or to a page with a fixed filter makes one entry in the browser's
 * history that knows where it came from.
 */

let router = null;

/**
 * The router's history, set by the App.
 *
 * @param {Object} history History of react-router.
 */
export const setRouterHistory = ( history ) => {
    router = history;
};

/**
 * Open a page of the Manage page, like a link would.
 *
 * @param {string} path Path, like "/rating/recipe_id=12".
 */
export const navigate = ( path ) => {
    const target = `/${ `${ path || '' }`.replace( /^#?\/*/, '' ) }`;
    if ( ! router ) {
        window.location.hash = target;
        return;
    }
    const from = router.location ? router.location.pathname : null;
    if ( from === target ) {
        return;
    }
    router.push( target );
    // The push made the new entry: keep where it came from with it.
    if ( from ) {
        setCameFrom( target, from, true );
    }
};

/**
 * The path a click on a link of this page leads to, when it stays on the Manage page and the
 * router should handle it; otherwise null.
 *
 * @param {MouseEvent} event Click.
 * @return {string|null} Path.
 */
export const getInAppPath = ( event ) => {
    if ( event.defaultPrevented || 0 !== event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ) {
        return null;
    }
    const link = event.target && event.target.closest ? event.target.closest( 'a[href]' ) : null;
    if ( ! link || ( link.target && '_self' !== link.target ) || link.hasAttribute( 'download' ) ) {
        return null;
    }
    let url = null;
    try {
        url = new URL( link.href, window.location.href );
    } catch ( error ) {
        return null;
    }
    const here = window.location;
    if ( url.origin !== here.origin || url.pathname !== here.pathname || url.search !== here.search || ! url.hash || '#' === url.hash ) {
        return null;
    }
    let hash = url.hash.substring( 1 );
    try {
        hash = decodeURIComponent( hash );
    } catch ( error ) {
        // Keep it as it is.
    }
    return `/${ hash.replace( /^\/+/, '' ) }`;
};
