import AjaxWrapper from 'Shared/AjaxWrapper';
import { formatText } from 'Shared/placeholders';
import { __wprm } from 'Shared/Translations';

/**
 * What the picker (Picker.js) lists: the latest items the page was given, and a search on the
 * server with details for each row (`details`, opt-in). A row is { id, name, text, meta }:
 * `name` is what the row shows, `text` the option text callers always got ("123 Name" for a
 * preloaded row, "123 - Name" for a searched one) and `meta` the details under the name.
 */

/**
 * Positive ids as numbers.
 *
 * @param {Array} ids Ids, as numbers or strings.
 * @return {Array} Numbers.
 */
export const toIds = ( ids ) => ( Array.isArray( ids ) ? ids : [] )
    .map( ( id ) => parseInt( id ) )
    .filter( ( id ) => ! isNaN( id ) && 0 < id );

/**
 * Each id once, the first row with it kept. A search for a number finds that id and the
 * names with that number in them, which can be the same post.
 *
 * @param {Array} rows Rows.
 * @return {Array} Rows.
 */
export const uniqueRows = ( rows ) => {
    const seen = new Set();

    return rows.filter( ( row ) => {
        if ( seen.has( row.id ) ) {
            return false;
        }
        seen.add( row.id );
        return true;
    } );
};

/**
 * A row for a preloaded option, like those in `wprm_admin.latest_recipes`: "123 Name".
 *
 * @param {Object} option { id, text }.
 * @return {Object} Row without meta.
 */
export const rowFromOption = ( option ) => {
    const id = parseInt( option.id );
    const text = `${ option.text || '' }`;

    return {
        id,
        name: text.replace( new RegExp( `^${ id }\\s+` ), '' ),
        text,
    };
};

/**
 * A row for a preloaded post, like those in `wprm_admin.latest_posts`: "Post - 123 - Name".
 *
 * @param {Object} option { id, text }.
 * @return {Object} Row with the post type as its first detail.
 */
export const rowFromPostOption = ( option ) => {
    const id = parseInt( option.id );
    const text = `${ option.text || '' }`;
    const parts = text.match( new RegExp( `^(.*?) - ${ id } - ([\\s\\S]*)$` ) );

    return {
        id,
        name: parts ? parts[2] : text,
        text,
        type: parts ? parts[1] : '',
    };
};

/**
 * The rows of a search answer. With `details` they have a date and more; a server without it
 * only has the names.
 *
 * @param {Object} data The answer.
 * @param {string} kind 'recipes' or 'lists'.
 * @return {Object} { rows, detailed }.
 */
export const rowsFromAnswer = ( data, kind ) => {
    const texts = {};
    ( data[ `${ kind }_with_id` ] || [] ).forEach( ( option ) => {
        texts[ parseInt( option.id ) ] = option.text;
    } );

    const detailed = Array.isArray( data.details );
    const items = detailed ? data.details : ( data[ kind ] || [] ).map( ( option ) => ( { id: option.id, name: option.text } ) );

    const rows = items.map( ( item ) => {
        const id = parseInt( item.id );
        const name = `${ item.name || '' }`;

        return {
            ...item,
            id,
            name,
            text: texts.hasOwnProperty( id ) ? texts[ id ] : `${ id } - ${ name }`,
        };
    } );

    return { rows: uniqueRows( rows ), detailed };
};

/**
 * The latest rows once the details for them answer. The answer is the list: its rows, in its
 * order, so a row that was added after the page loaded shows too, and a row the answer leaves
 * out is dropped, as the user may not read it or it is gone. A row that was preloaded keeps
 * its own text ("123 Name"), a new one has the searched text ("123 - Name"). An answer
 * without details, as from an older server, changes nothing.
 *
 * @param {Array}  latest The preloaded rows.
 * @param {Object} answer { rows, detailed }.
 * @return {Array} Rows.
 */
export const mergeLatest = ( latest, answer ) => {
    if ( ! answer || ! answer.detailed ) {
        return latest;
    }

    return answer.rows.map( ( row ) => {
        const preloaded = latest.find( ( other ) => other.id === row.id );
        return preloaded ? { ...row, text: preloaded.text } : row;
    } );
};

/**
 * A source for the picker.
 *
 * @param {Object}   options
 * @param {string}   options.action     The search's AJAX action.
 * @param {string}   options.kind       'recipes' or 'lists', the keys of the answer.
 * @param {Function} options.preloaded  The preloaded options, { id, text }.
 * @param {Function} options.fromOption A row for a preloaded option, rowFromOption() by default.
 * @param {Array}    options.excludeIds Ids that are never listed.
 * @param {Function} options.meta       The details of a row, as texts.
 * @param {Object}   options.labels     Texts for the picker.
 * @return {Object} { latest(), search( text ), labels }.
 */
const createSource = ( { action, kind, preloaded, fromOption = rowFromOption, excludeIds, meta, labels } ) => {
    const excluded = toIds( excludeIds );
    const keep = ( rows ) => uniqueRows( rows )
        .filter( ( row ) => ! isNaN( row.id ) && -1 === excluded.indexOf( row.id ) )
        .map( ( row ) => ( { ...row, meta: meta( row ) } ) );

    return {
        labels,
        /**
         * The preloaded rows, shown at once.
         *
         * @return {Array} Rows.
         */
        latest: () => keep( ( preloaded() || [] ).map( fromOption ) ),
        /**
         * Search on the server. An empty search gives the latest items with their details.
         *
         * @param {string} search
         * @return {Promise} { rows, detailed } or { failure }.
         */
        search: ( search, params = {} ) => {
            let failure = null;

            return AjaxWrapper.call( action, { search, details: '1', ...params }, { onFailure: ( description ) => {
                failure = description;
            } } ).then( ( data ) => {
                if ( ! data ) {
                    return { failure: failure || true };
                }

                const answer = rowsFromAnswer( data, kind );
                return { rows: keep( answer.rows ), detailed: answer.detailed, filters: data.filters, nextOffset: data.next_offset };
            } );
        },
    };
};

/**
 * Recipes (WPRM_Recipe_Manager::ajax_search_recipes()), with their ID, date, status when not
 * published and the post they are in.
 *
 * @param {Object} options
 * @param {Array}  options.excludeIds Recipes that are never listed.
 * @return {Object} The source.
 */
export const recipeSource = ( { excludeIds = [] } = {} ) => createSource( {
    action: 'wprm_search_recipes',
    kind: 'recipes',
    preloaded: () => window.wprm_admin && window.wprm_admin.latest_recipes,
    excludeIds,
    meta: ( row ) => [
        formatText( __wprm( 'ID %id%' ), { id: row.id } ),
        row.date || '',
        row.status || '',
        row.parent ? formatText( __wprm( 'In “%post%”' ), { post: row.parent } ) : '',
    ].filter( Boolean ),
    labels: {
        latest: __wprm( 'Latest recipes' ),
        results: __wprm( 'Search results' ),
        found: ( count ) => ( 1 === count ? __wprm( '1 recipe found' ) : formatText( __wprm( '%count% recipes found' ), { count } ) ),
        none: __wprm( 'No recipes found' ),
        failed: __wprm( 'The recipes could not be searched.' ),
        failedReason: __wprm( 'The recipes could not be searched: %reason%' ),
        unnamed: ( id ) => formatText( __wprm( 'Recipe #%id%' ), { id } ),
    },
} );

/**
 * Lists (WPRM_List_Manager::ajax_search_lists()), with their ID, date, number of entries and
 * status when not published.
 *
 * @param {Object} options
 * @param {Array}  options.excludeIds Lists that are never listed, like the one being edited.
 * @return {Object} The source.
 */
export const listSource = ( { excludeIds = [] } = {} ) => createSource( {
    action: 'wprm_search_lists',
    kind: 'lists',
    preloaded: () => window.wprm_admin && window.wprm_admin.latest_lists,
    excludeIds,
    meta: ( row ) => [
        formatText( __wprm( 'ID %id%' ), { id: row.id } ),
        row.date || '',
        row.hasOwnProperty( 'count' ) ? ( 1 === parseInt( row.count ) ? __wprm( '1 item' ) : formatText( __wprm( '%count% items' ), { count: parseInt( row.count ) || 0 } ) ) : '',
        row.status || '',
    ].filter( Boolean ),
    labels: {
        latest: __wprm( 'Latest lists' ),
        results: __wprm( 'Search results' ),
        found: ( count ) => ( 1 === count ? __wprm( '1 list found' ) : formatText( __wprm( '%count% lists found' ), { count } ) ),
        none: __wprm( 'No lists found' ),
        failed: __wprm( 'The lists could not be searched.' ),
        failedReason: __wprm( 'The lists could not be searched: %reason%' ),
        unnamed: ( id ) => formatText( __wprm( 'List #%id%' ), { id } ),
    },
} );

/**
 * Posts and pages, every public post type but recipes (WPRM_Recipe_Manager::ajax_search_posts()),
 * with their type, ID, date and status when not published.
 *
 * @param {Object} options
 * @param {Array}  options.excludeIds Posts that are never listed.
 * @return {Object} The source.
 */
export const postSource = ( { excludeIds = [] } = {} ) => createSource( {
    action: 'wprm_search_posts',
    kind: 'posts',
    preloaded: () => window.wprm_admin && window.wprm_admin.latest_posts,
    fromOption: rowFromPostOption,
    excludeIds,
    meta: ( row ) => [
        row.type || '',
        formatText( __wprm( 'ID %id%' ), { id: row.id } ),
        row.date || '',
        row.status || '',
    ].filter( Boolean ),
    labels: {
        latest: __wprm( 'Latest posts' ),
        results: __wprm( 'Search results' ),
        found: ( count ) => ( 1 === count ? __wprm( '1 post found' ) : formatText( __wprm( '%count% posts found' ), { count } ) ),
        none: __wprm( 'No posts found' ),
        failed: __wprm( 'The posts could not be searched.' ),
        failedReason: __wprm( 'The posts could not be searched: %reason%' ),
        unnamed: ( id ) => formatText( __wprm( 'Post #%id%' ), { id } ),
    },
} );
