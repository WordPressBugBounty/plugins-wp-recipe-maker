/**
 * A REST address with query arguments added. With Plain permalinks the page's endpoint already
 * has a query string (index.php?rest_route=/wp-recipe-maker/v1/settings-page), so the arguments
 * go in with URL.searchParams instead of after a second "?".
 *
 * @param {string} url  Address, full or relative to the page.
 * @param {Object} args Arguments: name => value. Undefined and null values are left out.
 * @return {string}
 */
export const withQuery = ( url, args = {} ) => {
    const base = 'undefined' !== typeof window && window.location ? window.location.href : undefined;
    const parsed = new URL( url, base );
    Object.keys( args ).forEach( ( key ) => {
        if ( undefined !== args[ key ] && null !== args[ key ] ) {
            parsed.searchParams.set( key, String( args[ key ] ) );
        }
    } );
    return parsed.toString();
};
