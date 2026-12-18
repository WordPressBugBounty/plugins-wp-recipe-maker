/**
 * Where the user left each table, for this browser session (docs/plans/archive/20.0.0-manage-page.md,
 * feedback round, item 7): the open view, filters, search, sort, page and the columns as they
 * were, also when those are unsaved changes of the view. Opening the table again (its tab,
 * "All tables", the browser's Back button) returns to it.
 *
 * A table and the same table with a link's fixed filter (#/rating/recipe_id=12) are different
 * places, each with its own entry. Kept in sessionStorage: it goes with the tab, and any read or
 * write that fails leaves the table at its default.
 *
 * Everything is kept per site and per user (review 7, finding 3): another account signed in in
 * the same tab, or another site on the same address, doesn't see it.
 */

const place = window.wprm_admin_manage && wprm_admin_manage.place ? wprm_admin_manage.place : {};
const SCOPE = `${ place.site || 'site' }-${ place.user || 0 }`;
const PREFIX = `wprm-manage-place-${ SCOPE }-`;
const HISTORY_KEY = 'wprmManage';

const read = ( key ) => {
    try {
        const value = window.sessionStorage.getItem( key );
        return value ? JSON.parse( value ) : null;
    } catch ( error ) {
        return null;
    }
};

const write = ( key, value ) => {
    try {
        if ( null === value ) {
            window.sessionStorage.removeItem( key );
        } else {
            window.sessionStorage.setItem( key, JSON.stringify( value ) );
        }
    } catch ( error ) {
        // Storage full or blocked: the table just won't be remembered.
    }
};

/**
 * The place of a table: its key, and the fixed filter of a link when there is one.
 *
 * @param {string}      type   Table key.
 * @param {Array|false} filter Fixed filter [ key, value ].
 * @return {string} Place.
 */
export const getPlace = ( type, filter ) => ( Array.isArray( filter ) && 2 === filter.length ? `${ type }/${ filter[0] }=${ filter[1] }` : `${ type }` );

export const getTableState = ( place ) => {
    const state = read( `${ PREFIX }${ place }` );
    return state && 'object' === typeof state && ! Array.isArray( state ) ? state : null;
};

export const setTableState = ( place, state ) => write( `${ PREFIX }${ place }`, state );

/*
 * Where the user came from to a page with a fixed filter, for its "Back to …" (review 7,
 * finding 7). Kept with the entry of the browser's history the link made (history.state), so
 * Back and Forward bring it along, and it is gone with the entry when a new link replaces the
 * Forward branch. The entry before such an entry is always the page it came from: "Back to …"
 * can go back in the history.
 */

// WordPress replaces the entry's state with null when an admin page loads (its canonical URL
// script), which would drop where this entry came from on a reload or a Back from another page
// (review 8, finding 2). The page keeps a copy before that script runs (WPRM_Manage::
// keep_history_state()); put it back. A link opened in a new tab has no state, so no copy.
try {
    const kept = window.wprmManageHistoryState;
    const current = window.history.state && 'object' === typeof window.history.state ? window.history.state : {};
    if ( kept && 'object' === typeof kept && ! current[ HISTORY_KEY ] ) {
        window.history.replaceState( { ...current, [ HISTORY_KEY ]: kept }, '' );
    }
} catch ( error ) {
    // Without it there is no "Back to …"; the browser's Back still works.
}

/**
 * Where the user came from to this entry of the browser's history.
 *
 * @param {string} path Path of the page now shown.
 * @return {Object|null} { from, previous }: the path, and whether it is the entry before this one.
 */
export const getCameFrom = ( path ) => {
    let stored = null;
    try {
        stored = window.history.state && window.history.state[ HISTORY_KEY ];
    } catch ( error ) {
        stored = null;
    }
    if ( ! stored || stored.scope !== SCOPE || stored.path !== path || 'string' !== typeof stored.from ) {
        return null;
    }
    return { from: stored.from, previous: !! stored.previous };
};

/**
 * Keep where the user came from with the entry of the history that is shown now.
 *
 * @param {string}  path     Path of the page now shown.
 * @param {string}  from     Path the user came from.
 * @param {boolean} previous Whether that is the entry before this one.
 */
export const setCameFrom = ( path, from, previous = true ) => {
    try {
        const current = window.history.state && 'object' === typeof window.history.state ? window.history.state : {};
        window.history.replaceState( { ...current, [ HISTORY_KEY ]: { scope: SCOPE, path, from, previous } }, '' );
    } catch ( error ) {
        // Without it there is no "Back to …"; the browser's Back still works.
    }
};
