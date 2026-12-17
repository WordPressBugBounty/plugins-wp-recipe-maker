/**
 * Pickers for settings that store a page URL, a user id or a category name (B2). The picker
 * stores exactly what the plain text box stored. These functions decide how a stored value is
 * shown: as the page, user or category it points to, or, when it matches nothing on the site,
 * as the custom value it is.
 */
import { __wprm } from 'Shared/Translations';

export const KINDS = [ 'page', 'user', 'category' ];

/**
 * What the server knows about values, per kind: value => match, false for a value that matches
 * nothing. Seeded from the page data, added to by searches and lookups.
 *
 * @param {Object} known { page: { value: match|false }, user: {...}, category: {...} }.
 * @return {Object}
 */
export const createKnown = ( known = {} ) => {
    const result = {};
    KINDS.forEach( ( kind ) => {
        result[ kind ] = { ...( known && known[ kind ] && 'object' === typeof known[ kind ] && ! Array.isArray( known[ kind ] ) ? known[ kind ] : {} ) };
    } );
    return result;
};

const text = ( value ) => ( null === value || undefined === value ? '' : String( value ) );

/**
 * What a value points to.
 *
 * @param {Object} known From createKnown().
 * @param {string} kind  page, user or category.
 * @param {*}      value Stored or unsaved value.
 * @return {Object|false|null|undefined} The match; false when it matches nothing; null for an
 *                                       empty value; undefined when it is not known yet.
 */
export const matchOf = ( known, kind, value ) => {
    const key = text( value );
    if ( ! key.trim() ) {
        return null;
    }
    const list = known[ kind ] || {};
    return Object.prototype.hasOwnProperty.call( list, key ) ? list[ key ] : undefined;
};

/**
 * Remember what a value points to.
 *
 * @param {Object}       known From createKnown().
 * @param {string}       kind  Kind.
 * @param {string}       value Value.
 * @param {Object|false} match Match, or false.
 */
export const remember = ( known, kind, value, match ) => {
    const key = text( value );
    if ( ! key.trim() || ! known[ kind ] ) {
        return;
    }
    // The match keeps its own value (a user's id where a username is stored), to find it in a list.
    known[ kind ][ key ] = match ? { value: text( match.value ) || key, label: text( match.label ), sub: text( match.sub ), url: text( match.url ), note: text( match.note ) } : false;
};

/**
 * How the control opens for a value.
 *
 * @param {*}       value  Value.
 * @param {*}       match  From matchOf().
 * @param {boolean} custom Whether the person chose "Use a custom …".
 * @return {string} picked (the picker with a match), empty (the picker, nothing chosen),
 *                  custom (the plain field: chosen, or a value that matches nothing) or
 *                  checking (the plain field while the server is asked).
 */
export const pickerMode = ( value, match, custom = false ) => {
    if ( custom ) {
        return 'custom';
    }
    if ( null === match ) {
        return 'empty';
    }
    if ( undefined === match ) {
        return 'checking';
    }
    return match ? 'picked' : 'custom';
};

/**
 * The choices of a picker: the list with what is chosen now in it, under the stored value itself.
 * A match in a slightly different form (a URL without its last slash, a username where the list
 * has the id) takes the place of its line in the list, so it shows once and is never rewritten
 * by only looking.
 *
 * @param {Array}  list    Choices from a search: [ { value, label, sub, url } ].
 * @param {string} current The value on the page.
 * @param {*}      match   From matchOf() for that value.
 * @return {Array}
 */
export const pickerOptions = ( list, current, match ) => {
    const options = ( list || [] ).map( ( option ) => ( match && option.value === match.value ? { ...option, value: current } : option ) );
    if ( match && ! options.some( ( option ) => option.value === current ) ) {
        options.unshift( { ...match, value: current } );
    }
    return options;
};

/**
 * The path of a URL of this site, for short text ("/favorites/"); the URL itself otherwise.
 *
 * @param {string} url  URL.
 * @param {string} home The site's address.
 * @return {string}
 */
export const shortUrl = ( url, home = '' ) => {
    const value = text( url );
    try {
        const parsed = new URL( value );
        const site = home ? new URL( home ) : null;
        if ( site && parsed.host === site.host ) {
            return `${ parsed.pathname }${ parsed.search }${ parsed.hash }`;
        }
    } catch ( e ) {
        // Not a full URL: as it is.
    }
    return value;
};

/**
 * A value as readable text for Review, History, "Different from defaults" and search: the name
 * of what it points to, with the stored value. False when it points to nothing known.
 *
 * @param {string} kind  Kind.
 * @param {*}      value Value.
 * @param {*}      match From matchOf().
 * @param {string} home  The site's address.
 * @return {string|false}
 */
export const readableValue = ( kind, value, match, home = '' ) => {
    if ( ! match ) {
        return false;
    }
    const stored = text( value );
    if ( 'page' === kind ) {
        return `${ match.label } (${ shortUrl( stored, home ) })`;
    }
    if ( 'user' === kind ) {
        return /^\d+$/.test( stored ) ? `${ match.label } (#${ stored })` : `${ match.label } (${ stored })`;
    }
    return match.label === stored ? stored : `${ match.label } (${ stored })`;
};

/**
 * The words of a picker, per kind.
 *
 * @param {string} kind Kind.
 * @return {Object} { none, custom, browse, unknown }
 */
export const pickerTexts = ( kind ) => {
    if ( 'user' === kind ) {
        return {
            none: __wprm( 'No user chosen' ),
            custom: __wprm( 'Use a custom value…' ),
            browse: __wprm( 'Choose from the site' ),
            unknown: __wprm( 'No user on this site has this ID or username.' ),
        };
    }
    if ( 'category' === kind ) {
        return {
            none: __wprm( 'No category chosen' ),
            custom: __wprm( 'Use a custom value…' ),
            browse: __wprm( 'Choose from the site' ),
            unknown: __wprm( 'There is no category with this name yet. It is made when the first post is created.' ),
        };
    }
    return {
        none: __wprm( 'No page chosen' ),
        custom: __wprm( 'Use a custom URL…' ),
        browse: __wprm( 'Choose from the site' ),
        unknown: '',
    };
};
