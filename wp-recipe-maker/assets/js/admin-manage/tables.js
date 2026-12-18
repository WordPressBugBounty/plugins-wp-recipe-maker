import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';

/**
 * The four groups of "All tables" (docs/plans/archive/20.0.0-manage-page.md, decision 1).
 * A table says its group with `group`; tables from before 20.0.0, like ones added by
 * Premium or another plugin through the `datatables` filter, are placed by key or by
 * their old menu parent.
 */
export const getGroups = () => [
    { id: 'recipes', label: __wprm( 'Recipes' ) },
    { id: 'fields', label: __wprm( 'Recipe fields' ) },
    { id: 'readers', label: __wprm( 'Readers' ) },
    { id: 'site', label: __wprm( 'Site' ) },
];

const groupByKey = {
    recipe: 'recipes',
    idea: 'recipes',
    revision: 'recipes',
    lists: 'recipes',
    trash: 'recipes',
    ingredient: 'fields',
    ingredientUnit: 'fields',
    equipment: 'fields',
    glossary: 'fields',
    rating: 'readers',
    'recipe-submission': 'readers',
    collections: 'readers',
    'user-collections': 'readers',
    'email-contacts': 'readers',
    analytics: 'readers',
    taxonomies: 'site',
    'custom-fields': 'site',
    nutrition: 'site',
    nutrients: 'site',
    changelog: 'site',
};

/**
 * Group of a table.
 *
 * @param {string} key     Table key.
 * @param {Object} options Table options.
 * @return {string} Group id.
 */
export const getTableGroup = ( key, options ) => {
    if ( options.group ) {
        return options.group;
    }
    if ( groupByKey[ key ] ) {
        return groupByKey[ key ];
    }
    if ( 0 === key.indexOf( 'tag_' ) ) {
        return 'fields';
    }
    if ( options.parent === __wprm( 'Recipe Fields' ) ) {
        return 'fields';
    }
    if ( options.parent === __wprm( 'Your Custom Fields' ) ) {
        return 'site';
    }
    if ( options.parent === __wprm( 'Features' ) || options.parent === __wprm( 'Analytics' ) ) {
        return 'readers';
    }
    return 'site';
};

/**
 * Name of a table in the navigation, like "Ratings". The recipes table is "All recipes" in
 * the list and "Recipes" as the first tab.
 *
 * @param {string} key     Table key.
 * @param {Object} options Table options.
 * @return {string} Name.
 */
export const getTableName = ( key, options ) => {
    if ( options.navLabel ) {
        return options.navLabel;
    }
    if ( 'recipe' === key ) {
        return __wprm( 'All recipes' );
    }
    if ( 'trash' === key ) {
        return __wprm( 'Trash' );
    }
    // Tables that were the "Overview" of their own menu, like Analytics and Changelog, keep that name.
    if ( options.parent && options.title === __wprm( 'Overview' ) ) {
        return options.parent;
    }
    return options.label ? options.label.plural : key;
};

// Counts as the server last gave them, by table key: the page's own numbers are from when it
// loaded, and trashing a recipe or approving a submission changes them.
const liveCounts = {};
const liveSince = {};
const countListeners = new Set();

const has = ( object, key ) => !! object && 'object' === typeof object && Object.prototype.hasOwnProperty.call( object, key );

// What came in since this user last opened a table (Ratings, Collected Emails), from the page
// load: the tables the server counts for this user, and from when each count runs.
const newCounts = () => ( window.wprm_admin_manage && wprm_admin_manage.nav_counts ? wprm_admin_manage.nav_counts : {} );
const newSince = () => ( window.wprm_admin_manage && wprm_admin_manage.nav_since ? wprm_admin_manage.nav_since : {} );

/**
 * Whether a table says which of its rows are new since this user last opened it
 * (WPRM_Manage_Seen): its count is what came in since, and opening it sets it to none.
 *
 * @param {string} key Table key.
 * @return {boolean} Whether it does.
 */
export const tracksNewRows = ( key ) => has( newCounts(), key );

/**
 * Tables whose count is the number of their rows: opening one gives its count again.
 */
const COUNTS_ITS_ROWS = [ 'trash', 'recipe-submission' ];

export const countsItsRows = ( key ) => COUNTS_ITS_ROWS.includes( key );

/**
 * Set the count next to a table's name, as the server gave it now.
 *
 * @param {string} key   Table key.
 * @param {number} count Count.
 * @param {string} since For a count of new rows, from when it runs: 'visit', 'update' or 'start'.
 */
export const setTableCount = ( key, count, since ) => {
    const next = parseInt( count ) || 0;
    const nextSince = since || liveSince[ key ];
    if ( liveCounts[ key ] === next && liveSince[ key ] === nextSince ) {
        return;
    }
    liveCounts[ key ] = next;
    liveSince[ key ] = nextSince;
    countListeners.forEach( ( listener ) => listener() );
};

/**
 * Hear about a changed count.
 *
 * @param {Function} listener Called after a change.
 * @return {Function} Stops listening.
 */
export const subscribeTableCounts = ( listener ) => {
    countListeners.add( listener );
    return () => countListeners.delete( listener );
};

/**
 * A count next to a table's name, like the recipes in the trash.
 *
 * @param {string} key     Table key.
 * @param {Object} options Table options.
 * @return {number} Count, 0 for none.
 */
export const getTableCount = ( key, options ) => {
    if ( 'function' === typeof options.navCount ) {
        return options.navCount();
    }
    if ( has( liveCounts, key ) ) {
        return liveCounts[ key ];
    }
    if ( tracksNewRows( key ) ) {
        return parseInt( newCounts()[ key ] ) || 0;
    }
    if ( 'trash' === key && window.wprm_admin_manage ) {
        return parseInt( wprm_admin_manage.trash ) || 0;
    }
    if ( 'recipe-submission' === key && window.wprmp_admin && wprmp_admin.manage ) {
        return parseInt( wprmp_admin.manage.recipe_submissions ) || 0;
    }
    return 0;
};

/**
 * What a table's new rows are new since: this user's last visit, this site's update to
 * version 20 (for who never opened the table), or the start of a site that began on it.
 *
 * @param {string} key Table key.
 * @return {string} 'visit', 'update' or 'start'.
 */
export const getNewSince = ( key ) => liveSince[ key ] || newSince()[ key ] || 'visit';

/**
 * What the count next to a table's name counts, for its tooltip.
 *
 * @param {string} key     Table key.
 * @param {Object} options Table options; a table with its own navCount can say it with navCountText( count ).
 * @param {number} count   The count.
 * @return {string} Text, empty when unknown.
 */
export const getTableCountText = ( key, options, count ) => {
    const one = 1 === count;
    const values = { count: count.toLocaleString() };

    if ( 'function' === typeof options.navCountText ) {
        return options.navCountText( count );
    }
    if ( 'function' === typeof options.navCount ) {
        return '';
    }
    if ( 'trash' === key ) {
        return one ? __wprm( '1 recipe in the trash' ) : formatText( __wprm( '%count% recipes in the trash' ), values );
    }
    if ( 'recipe-submission' === key ) {
        return one ? __wprm( '1 pending recipe submission' ) : formatText( __wprm( '%count% pending recipe submissions' ), values );
    }

    const since = getNewSince( key );
    if ( 'rating' === key ) {
        if ( 'update' === since ) {
            return one ? __wprm( '1 new rating since updating to WP Recipe Maker 20' ) : formatText( __wprm( '%count% new ratings since updating to WP Recipe Maker 20' ), values );
        }
        if ( 'start' === since ) {
            return one ? __wprm( '1 new rating' ) : formatText( __wprm( '%count% new ratings' ), values );
        }
        return one ? __wprm( '1 new rating since your last visit' ) : formatText( __wprm( '%count% new ratings since your last visit' ), values );
    }
    if ( 'email-contacts' === key ) {
        if ( 'update' === since ) {
            return one ? __wprm( '1 new collected email since updating to WP Recipe Maker 20' ) : formatText( __wprm( '%count% new collected emails since updating to WP Recipe Maker 20' ), values );
        }
        if ( 'start' === since ) {
            return one ? __wprm( '1 new collected email' ) : formatText( __wprm( '%count% new collected emails' ), values );
        }
        return one ? __wprm( '1 new collected email since your last visit' ) : formatText( __wprm( '%count% new collected emails since your last visit' ), values );
    }
    return '';
};

/**
 * What the mark on a new row says.
 *
 * @param {string} since 'visit', 'update' or 'start'.
 * @return {string} Text.
 */
export const getNewRowText = ( since ) => {
    if ( 'update' === since ) {
        return __wprm( 'New since updating to WP Recipe Maker 20' );
    }
    return 'start' === since ? __wprm( 'New' ) : __wprm( 'New since your last visit' );
};

/**
 * Whether this site has what a table needs, like the Pro Bundle.
 *
 * @param {Object} options Table options.
 * @return {boolean} Whether it can be opened.
 */
export const isTableAvailable = ( options ) => {
    if ( ! options.required ) {
        return true;
    }
    return !! ( wprm_admin.addons && true === wprm_admin.addons[ options.required ] );
};

/**
 * Tables pinned when a user hasn't chosen any.
 */
export const DEFAULT_PINS = [ 'recipe-checks', 'ingredient', 'rating' ];
