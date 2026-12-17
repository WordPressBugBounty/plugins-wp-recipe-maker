import { rowState } from '../model/dependencies';
import { search } from '../model/search';
import { ADDONS } from './data';

// Other results (chapters, things, other screens) shown below the settings.
export const MOST_OTHERS = 12;

/**
 * The row of a setting entry with its state, or false when it is not on the page.
 *
 * @param {Object} entry  A search entry.
 * @param {Object} built  From buildChapters().
 * @param {Object} values Values on the page.
 * @return {Object|false} { chapter, section, row, state }
 */
export const placeOf = ( entry, built, values ) => {
    const chapter = built.chapters[ entry.chapter ];
    const section = chapter && chapter.sections.find( ( s ) => s.id === entry.section );
    const row = section && section.rows.find( ( r ) => r.key === entry.id );
    return row ? { chapter, section, row, state: rowState( row, section, values, ADDONS, built.gates ) } : false;
};

/**
 * What the search results show, and so what the top bar counts: the place the query names
 * exactly on a line of its own (the lead), the setting rows grouped by chapter and section,
 * without rows hidden for this site (the other template mode), then the other results. One
 * function, so the count never says more than the list holds.
 *
 * @param {Array}        results From search().
 * @param {Object}       built   From buildChapters().
 * @param {Object}       values  Values on the page.
 * @param {Object|false} lead    The entry that leads the results, shown apart from the rest.
 * @return {Object} { groups: [ { key, chapter, section, rows: [ { row, state } ] } ], others, count }
 */
export const shownResults = ( results, built, values, lead = false ) => {
    const groups = [];
    const byPlace = {};
    const others = [];
    results.forEach( ( entry ) => {
        if ( entry === lead ) {
            return;
        }
        if ( 'setting' === entry.type || ( 'thing' === entry.type && entry.section ) ) {
            const place = placeOf( entry, built, values );
            if ( ! place || 'hidden' === place.state.state ) {
                return;
            }
            const { chapter, section, row, state } = place;
            const key = `${ chapter.slug }/${ section.id }`;
            if ( ! byPlace[ key ] ) {
                byPlace[ key ] = { key, chapter, section, rows: [] };
                groups.push( byPlace[ key ] );
            }
            byPlace[ key ].rows.push( { row, state } );
        } else {
            others.push( entry );
        }
    } );

    const settingsCount = groups.reduce( ( count, group ) => count + group.rows.length, 0 );
    const shownOthers = others.slice( 0, MOST_OTHERS );
    return { groups, others: shownOthers, count: ( lead ? 1 : 0 ) + settingsCount + shownOthers.length };
};

/**
 * The search as the page runs it: the matches, the lead (a place named exactly by the query,
 * B1) and what is shown of the rest. Used by the results and by the top bar's count.
 *
 * @param {Array}  index  From buildIndex().
 * @param {string} query  What was typed.
 * @param {Object} built  From buildChapters().
 * @param {Object} values Values on the page.
 * @return {Object} { results, lead, groups, others, count }
 */
export const shownSearch = ( index, query, built, values ) => {
    const results = search( index, query, { isShown: ( entry ) => {
        const place = placeOf( entry, built, values );
        return place && 'hidden' !== place.state.state;
    } } );
    const lead = results[ 0 ] && results[ 0 ].strong ? results[ 0 ] : false;
    return { results, lead, ...shownResults( results, built, values, lead ) };
};
