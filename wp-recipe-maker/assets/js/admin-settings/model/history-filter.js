/**
 * The History filter: a text field "Filter by setting", a dropdown with the chapters and one
 * with the people (or other sources) of the saves that are loaded. All three narrow together.
 * Words are compared after the search's own normalisation (model/search.js), so a translated
 * name matches as it is shown.
 */
import { normalize } from './search';

/**
 * Whether the filter narrows anything.
 *
 * @param {Object} filter { text, chapter, person }.
 * @return {boolean}
 */
export const filterActive = ( filter ) => !! filter && ( !! normalize( filter.text || '' ).trim() || !! filter.chapter || !! filter.person );

/**
 * The saves that pass the filter, each with the changes that match.
 *
 * - person: only the saves of that person (or source); a save found by its person alone keeps
 *   all its changes.
 * - chapter: only the changes of settings in that chapter.
 * - text: every word must be in the change's setting name, id or section.
 *
 * @param {Array}  entries  History entries.
 * @param {Object} filter   { text, chapter, person }.
 * @param {Object} describe { change: ( change ) => text (name, id, section), chapter: ( change ) => chapter slug or '', person: ( entry ) => key }.
 * @return {Array|false} [ { entry, matches: [ change ids ] } ], or false without a filter.
 */
export const filterHistory = ( entries, filter, describe ) => {
    if ( ! filterActive( filter ) ) {
        return false;
    }
    const words = normalize( filter.text || '' ).split( ' ' ).filter( Boolean );
    const result = [];
    entries.forEach( ( entry ) => {
        if ( filter.person && describe.person( entry ) !== filter.person ) {
            return;
        }
        const matches = ( entry.changes || [] ).filter( ( change ) => {
            if ( filter.chapter && describe.chapter( change ) !== filter.chapter ) {
                return false;
            }
            if ( ! words.length ) {
                return true;
            }
            const text = normalize( describe.change( change ) );
            return words.every( ( word ) => text.includes( word ) );
        } ).map( ( change ) => change.id );
        if ( matches.length ) {
            result.push( { entry, matches } );
        }
    } );
    return result;
};

/**
 * The choices of the two dropdowns, from the saves that are loaded.
 *
 * @param {Array}  entries  History entries.
 * @param {Object} describe { chapter: ( change ) => slug or '', person: ( entry ) => key, personName: ( entry ) => text }.
 * @param {Array}  order    Chapters in the page's order: [ { slug, name } ].
 * @return {Object} { chapters: [ { value, label } ], people: [ { value, label } ] } (people in
 *                  the order they first appear, the latest save first).
 */
export const historyChoices = ( entries, describe, order ) => {
    const slugs = new Set();
    const people = [];
    const seen = new Set();
    entries.forEach( ( entry ) => {
        ( entry.changes || [] ).forEach( ( change ) => {
            const slug = describe.chapter( change );
            if ( slug ) {
                slugs.add( slug );
            }
        } );
        const key = describe.person( entry );
        if ( key && ! seen.has( key ) ) {
            seen.add( key );
            people.push( { value: key, label: describe.personName( entry ) } );
        }
    } );
    return {
        chapters: order.filter( ( chapter ) => slugs.has( chapter.slug ) ).map( ( chapter ) => ( { value: chapter.slug, label: chapter.name } ) ),
        people,
    };
};
