/**
 * Fields of a row that belong to its term, not to the recipe, and that the editor saved to the
 * term itself: Premium's equipment affiliate fields (`affiliate`), saved one field at a time from
 * the Affiliate fields view. The recipe's history holds rows as they were, so Undo, Redo and the
 * answer to a recipe save that was sent before would show older values than the term has. The
 * editor keeps what it saved here, for as long as it is open, and gives it to the rows again.
 *
 * Every field is kept with when it was known: an answer that was asked for before a save answered
 * can't bring back the value from before it, two answers that arrive in the other order can't
 * either (also of a field never saved here), and saves of other fields of the same term never undo
 * each other. Only fields saved here are given to rows again; a field only seen keeps when it was
 * seen, to order what comes later. Rows match a term by the id their looked-up fields have (also a
 * row with another name of it, like its slug), or else by name as the site compares names
 * (termNameKey()).
 */
import { termNameKey } from './product-rows';

// Terms kept per field: the oldest goes first. One editor rarely saves more than a few.
export const TERM_FIELDS_LIMIT = 100;

const sameValue = ( a, b ) => JSON.stringify( undefined === a ? null : a ) === JSON.stringify( undefined === b ? null : b );

// The term of a row, as its looked-up fields have it: those are of the name it has now. Not the
// row's `id`, which is the term it had when the recipe was saved (renamed, or a term gone since).
const rowTermId = ( row, cache ) => ( row[ cache ] && 'object' === typeof row[ cache ] ? parseInt( row[ cache ].term_id, 10 ) || 0 : 0 );

const findEntry = ( memory, termId, keys ) => {
    if ( termId && memory.has( `id:${ termId }` ) ) {
        return [ `id:${ termId }`, memory.get( `id:${ termId }` ) ];
    }

    for ( const key of keys ) {
        const entry = memory.get( `name:${ key }` );
        if ( entry && ( ! termId || ! entry.termId || entry.termId === termId ) ) {
            return [ `name:${ key }`, entry ];
        }
    }

    return [ false, null ];
};

/**
 * Note fields of a term: saved by the editor, or seen in an answer (a lookup, a save that was
 * refused because the term changed). Something seen is only newer when it was asked after what is
 * known of that field was known; a save when it was answered after (saves of one field are answered
 * in the order they were made: the Affiliate fields view makes them one at a time).
 *
 * @param {Map}     memory           The notes so far, of one field of the recipe.
 * @param {Object}  note
 * @param {number}  note.termId      The term's id, 0 when not known.
 * @param {Array}   note.names       Names of rows of the term.
 * @param {Object}  note.values      The fields, like { html }.
 * @param {number}  note.at          When it was known: for a save, when it was answered; for
 *                                   something seen, when it was asked (performance.now()).
 * @param {boolean} note.seen        Seen, not saved.
 * @return {Array} The fields of the note that are the newest known: those to give to the rows.
 */
export const noteTermFields = ( memory, note ) => {
    if ( ! memory || ! note || ! note.values || 'object' !== typeof note.values ) {
        return [];
    }

    const termId = parseInt( note.termId, 10 ) || 0;
    const keys = ( Array.isArray( note.names ) ? note.names : [] ).map( termNameKey ).filter( Boolean );
    const at = Number( note.at ) || 0;

    if ( ! termId && ! keys.length ) {
        return Object.keys( note.values );
    }

    let [ mapKey, entry ] = findEntry( memory, termId, keys );

    if ( ! entry ) {
        entry = { termId, keys: new Set(), values: {} };
    }

    const accepted = [];
    Object.keys( note.values ).forEach( ( field ) => {
        const known = entry.values[ field ];

        if ( known && ( note.seen ? at <= known.at : at < known.at ) ) {
            return;
        }

        // A field saved here stays one: what is seen of it later is given to rows too.
        entry.values[ field ] = { value: note.values[ field ], at, saved: ! note.seen || !! ( known && known.saved ) };
        accepted.push( field );
    } );

    if ( ! accepted.length ) {
        return accepted;
    }

    if ( termId && ! entry.termId ) {
        entry.termId = termId;
    }
    keys.forEach( ( key ) => entry.keys.add( key ) );

    // Newest last, under its id when known.
    if ( mapKey ) {
        memory.delete( mapKey );
    }
    memory.set( entry.termId ? `id:${ entry.termId }` : `name:${ keys[ 0 ] || [ ...entry.keys ][ 0 ] }`, entry );

    while ( memory.size > TERM_FIELDS_LIMIT ) {
        memory.delete( memory.keys().next().value );
    }

    return accepted;
};

/**
 * noteTermFields(), giving the map back.
 *
 * @param {Map}    memory The notes so far.
 * @param {Object} note   See noteTermFields().
 * @return {Map} The same map.
 */
export const rememberTermFields = ( memory, note ) => {
    noteTermFields( memory, note );
    return memory;
};

/**
 * The rows with the fields the editor saved to their term. Only rows that know their fields
 * (`cache` is an object): the others are looked up, and get the term's fields that way.
 *
 * @param {Array}  rows   Rows of the field.
 * @param {Map}    memory From rememberTermFields().
 * @param {string} cache  Where a row keeps the term's fields, like 'affiliate'.
 * @return {Array} The same array when no row changes, else a copy.
 */
export const applyTermFields = ( rows, memory, cache ) => {
    if ( ! Array.isArray( rows ) || ! memory || ! memory.size ) {
        return rows;
    }

    const entries = Array.from( memory.values() ).reverse();
    let changed = false;

    const result = rows.map( ( row ) => {
        if ( ! row || ! row.name || ! row[ cache ] || 'object' !== typeof row[ cache ] ) {
            return row;
        }

        const key = termNameKey( row.name );
        const termId = rowTermId( row, cache );
        // Its name, or another name of the same term (like its slug, which the site resolves too).
        const entry = entries.find( ( candidate ) => ( termId && candidate.termId === termId ) || ( candidate.keys.has( key ) && ( ! termId || ! candidate.termId ) ) );

        if ( ! entry ) {
            return row;
        }

        const fields = Object.keys( entry.values ).filter( ( field ) => entry.values[ field ].saved && ! sameValue( row[ cache ][ field ], entry.values[ field ].value ) );
        if ( ! fields.length ) {
            return row;
        }

        changed = true;
        const values = { ...row[ cache ] };
        fields.forEach( ( field ) => {
            values[ field ] = entry.values[ field ].value;
        } );
        return { ...row, [ cache ]: values };
    } );

    return changed ? result : rows;
};
