import he from 'he';

import ApiWrapper from 'Shared/ApiWrapper';
import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';

// How many terms a search shows. More than fit is a reason to type more.
export const LIMIT = 30;

export const decode = ( text ) => he.decode( `${ undefined === text || null === text ? '' : text }` );

/**
 * How many recipes use a term, as the table counts them: all of them where the table has that
 * number, the published ones otherwise. Null when the row does not say.
 *
 * @param {Object} term A row of a term table.
 * @return {number|null}
 */
export const recipeCount = ( term ) => {
    const count = undefined !== term.total_count ? term.total_count : term.count;

    return undefined === count || null === count ? null : parseInt( count ) || 0;
};

export const recipesText = ( count ) => 1 === count ? __wprm( '1 recipe' ) : formatText( __wprm( '%count% recipes' ), { count } );

/**
 * A page of the terms of one taxonomy, through the route of the term tables. A search on the
 * ID matches every ID with those digits in it: lowest first, so the ID itself is always
 * among the rows. Everything else by name.
 *
 * @param {string}   type      The taxonomy without its prefix, like 'ingredient'.
 * @param {Array}    filtered  The table's filters, like [ { id: 'name', value: 'salt' } ].
 * @param {Function} onFailure Optional, takes over showing a failure.
 * @return {Promise<Object|false>} The route's answer, with `rows`.
 */
export const requestTerms = ( type, filtered, onFailure ) => ApiWrapper.call( `${ wprm_admin.endpoints.manage }/taxonomy`, 'POST', {
    route: 'taxonomy',
    type,
    format: 'full',
    page: 0,
    pageSize: LIMIT,
    sorted: [ { id: filtered.length && 'id' === filtered[0].id ? 'id' : 'name', desc: false } ],
    filtered,
}, onFailure ? { onFailure } : { silent: true } );

/**
 * A term as the merge window and its picker show it.
 *
 * @param {Object} row A row of a term table.
 * @return {Object} { id, name, text, count, fixed, meta }. `fixed` is a term that comes with
 *                  the plugin, like a diet, which can be kept but not merged away.
 */
export const toMergeRow = ( row ) => {
    const id = parseInt( row.term_id );
    const name = decode( row.name );
    const count = recipeCount( row );
    const meta = [ formatText( __wprm( 'ID %id%' ), { id } ) ];

    if ( null !== count ) {
        meta.push( recipesText( count ) );
    }

    return {
        id,
        name,
        text: `${ id } - ${ name }`,
        count,
        fixed: !! row.is_default,
        meta,
    };
};

/**
 * One term by its ID, with what the table knows about it.
 *
 * @param {string} type The taxonomy without its prefix.
 * @param {number} id   The term's ID.
 * @return {Promise<Object|null>} The table's row, or null when it could not be loaded.
 */
export const findTermRow = ( type, id ) => requestTerms( type, [ { id: 'id', value: `${ id }` } ] ).then( ( answer ) => {
    const rows = answer && Array.isArray( answer.rows ) ? answer.rows : [];

    return rows.find( ( row ) => parseInt( row.term_id ) === parseInt( id ) ) || null;
} );
