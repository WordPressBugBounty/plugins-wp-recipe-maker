/**
 * Operations on ingredient and equipment rows that more than one editor needs: the table,
 * quick entry and later Text view (docs/plans/archive/20.0.0-recipe-modal-phase-1.md, section 3.10).
 *
 * Every function takes rows and returns new rows; none changes its input.
 */

/**
 * Create a safe-integer UID allocator for a list of rows. Each call reserves and returns
 * the next unused non-negative safe integer, wrapping safely around Number.MAX_SAFE_INTEGER
 * so multi-row additions (Quick Entry, group conversion, step splitting) never produce
 * duplicate or unsafe UIDs.
 *
 * @param {Array} rows Current rows.
 * @return {Function} () => number
 */
export const createUidAllocator = ( rows ) => {
    const used = new Set();
    let maxUid = -1;

    ( Array.isArray( rows ) ? rows : [] ).forEach( ( row ) => {
        if ( ! row || 'object' !== typeof row || undefined === row.uid || null === row.uid || '' === row.uid ) {
            return;
        }
        const key = String( row.uid );
        used.add( key );

        if ( /^\d+$/.test( key ) ) {
            const parsed = Number( key );
            if ( Number.isSafeInteger( parsed ) && parsed < Number.MAX_SAFE_INTEGER && parsed > maxUid ) {
                maxUid = parsed;
            }
        }
    } );

    let candidate = maxUid + 1;

    return () => {
        while ( used.has( String( candidate ) ) ) {
            candidate = candidate < Number.MAX_SAFE_INTEGER ? candidate + 1 : 0;
        }
        const assigned = candidate;
        used.add( String( assigned ) );
        candidate = candidate < Number.MAX_SAFE_INTEGER ? candidate + 1 : 0;
        return assigned;
    };
};

/**
 * The uid for the next new row.
 *
 * @param {Array} rows Ingredient, equipment, or instruction rows.
 * @return {number} Unused safe integer uid, 0 for no rows.
 */
export const getNextUid = ( rows ) => createUidAllocator( rows )();

// Whether a value holds anything: text, a number other than 0, true, or such a value inside.
const hasValue = ( value ) => {
    if ( Array.isArray( value ) ) {
        return value.some( hasValue );
    }
    if ( value && 'object' === typeof value ) {
        return Object.keys( value ).some( ( key ) => hasValue( value[ key ] ) );
    }
    if ( 'string' === typeof value ) {
        return '' !== value.trim();
    }

    return !! value;
};

// Keys that say where a row is, not what it holds.
const ROW_KEYS = [ 'uid', 'type', 'externalUpdate' ];

/**
 * Whether a row has nothing in it, like the first row of a new recipe: no text and no other
 * data, like a unit conversion, link or product. Groups never count: an empty group still
 * divides the list.
 *
 * @param {Object} row Ingredient or equipment row.
 * @return {bool}
 */
export const isEmptyRow = ( row ) => !! row
    && 'group' !== row.type
    && Object.keys( row ).every( ( key ) => ROW_KEYS.includes( key ) || ! hasValue( row[ key ] ) );

/**
 * Add rows at the end. Empty rows at the end are used first, keeping their uid, so a new
 * recipe's empty first row doesn't stay above what was typed; the others get new uids.
 *
 * @param {Array}    rows    Current rows.
 * @param {Array}    newRows Rows to add, without uid.
 * @param {number}   stamp   externalUpdate for reused rows, so their fields remount.
 * @param {Function} isEmpty Whether a row counts as empty; isEmptyRow() by default.
 * @return {Object} { rows: all rows, added: the added rows with their uid }.
 */
export const appendRows = ( rows, newRows, stamp = Date.now(), isEmpty = isEmptyRow ) => {
    let firstEmpty = rows.length;
    while ( 0 < firstEmpty && isEmpty( rows[ firstEmpty - 1 ] ) ) {
        firstEmpty--;
    }

    const kept = rows.slice( 0, firstEmpty );
    const empty = rows.slice( firstEmpty );
    const allocateUid = createUidAllocator( rows );

    const added = newRows.map( ( row, index ) => (
        index < empty.length
        ? { ...row, uid: empty[ index ].uid, externalUpdate: stamp }
        : { ...row, uid: allocateUid() }
    ) );

    return {
        rows: [ ...kept, ...added, ...empty.slice( added.length ) ],
        added,
    };
};

/**
 * Fill in a row from a parse result, if the row still is what was sent to the parser.
 *
 * A row the user edited, deleted or undid since keeps what it has: the parse is about text
 * that isn't there anymore. Comparing the fields covers every way a row can change, including
 * a uid that a later row reuses.
 *
 * The filled row gets `externalUpdate`, like steps changed from outside: its fields only read
 * their value when they mount, and a new key remounts them.
 *
 * @param {Array}  rows     Current rows.
 * @param {number} uid      Row the parse is for.
 * @param {Object} expected Fields the row had when it was sent, like { name: '2 cups flour' }.
 * @param {Object} parsed   Fields from the parser.
 * @param {number} stamp    Value for externalUpdate.
 * @return {Array|false} New rows, or false to leave the rows as they are.
 */
export const applyParsedRow = ( rows, uid, expected, parsed, stamp = Date.now() ) => {
    const index = rows.findIndex( ( row ) => row && `${ row.uid }` === `${ uid }` );

    if ( -1 === index || ! parsed ) {
        return false;
    }

    const row = rows[ index ];
    const unchanged = Object.keys( expected ).every( ( key ) => ( undefined === row[ key ] ? '' : row[ key ] ) === expected[ key ] );

    if ( ! unchanged ) {
        return false;
    }

    const filled = { ...row };
    [ 'amount', 'unit', 'name', 'notes' ].forEach( ( key ) => {
        if ( 'string' === typeof parsed[ key ] ) {
            filled[ key ] = parsed[ key ];
        }
    } );

    // The parser always returns a name; never empty a row because of it.
    if ( ! filled.name ) {
        return false;
    }

    if ( [ 'amount', 'unit', 'name', 'notes' ].every( ( key ) => filled[ key ] === row[ key ] ) ) {
        return false;
    }

    filled.externalUpdate = stamp;

    const newRows = [ ...rows ];
    newRows[ index ] = filled;

    return newRows;
};

/**
 * Move a row to another index.
 *
 * @param {Array}  rows Current rows.
 * @param {number} from Index of the row.
 * @param {number} to   Index it gets.
 * @return {Array} New rows, the same rows when nothing moves.
 */
export const moveRow = ( rows, from, to ) => {
    if ( from === to || from < 0 || from >= rows.length || to < 0 || to >= rows.length ) {
        return rows;
    }

    const newRows = [ ...rows ];
    const [ row ] = newRows.splice( from, 1 );
    newRows.splice( to, 0, row );

    return newRows;
};

/**
 * Group headers among the rows, with the index each one's rows end at.
 *
 * @param {Array} rows Ingredient or instruction rows.
 * @return {Array} { uid, name, index, end } per group, end being the index after its last row.
 */
export const getGroups = ( rows ) => {
    const groups = [];

    rows.forEach( ( row, index ) => {
        if ( row && 'group' === row.type ) {
            if ( groups.length ) {
                groups[ groups.length - 1 ].end = index;
            }
            groups.push( { uid: row.uid, name: row.name || '', index, end: rows.length } );
        }
    } );

    return groups;
};

/**
 * Move a row to the end of a group.
 *
 * @param {Array}  rows     Current rows.
 * @param {number} from     Index of the row.
 * @param {number} groupUid Uid of the group header.
 * @return {Array} New rows.
 */
export const moveToGroup = ( rows, from, groupUid ) => {
    const group = getGroups( rows ).find( ( candidate ) => `${ candidate.uid }` === `${ groupUid }` );

    if ( ! group || from < 0 || from >= rows.length || 'group' === rows[ from ].type ) {
        return rows;
    }

    // Removing the row first shifts the group's end when the row was before it.
    const to = from < group.end ? group.end - 1 : group.end;
    return moveRow( rows, from, to );
};

/**
 * Find a row by uid, falling back to `fallbackIndex` only when `uid` is missing/empty.
 *
 * @param {Array}  rows          Current rows.
 * @param {*}      uid           Row uid.
 * @param {number} fallbackIndex Optional fallback index (-1 for none).
 * @return {number} Row index, or -1 if not found.
 */
export const findRowIndex = ( rows, uid, fallbackIndex = -1 ) => {
    if ( ! Array.isArray( rows ) ) {
        return -1;
    }

    if ( undefined !== uid && null !== uid && '' !== uid ) {
        return rows.findIndex( ( row ) => row && uid === row.uid );
    }

    return 0 <= fallbackIndex && fallbackIndex < rows.length ? fallbackIndex : -1;
};

/**
 * Return a shallow-copied array with a single row updated immutably.
 * Unchanged rows retain their original object references.
 *
 * @param {Array}           rows          Current rows.
 * @param {*}               uid           Row uid.
 * @param {Object|Function} patchOrUpdate Object patch or ( rowCopy, index ) => updatedRow.
 * @param {number}          fallbackIndex Optional fallback index.
 * @return {Object|null} { rows, row, index } or null when the row wasn't found.
 */
export const updateRow = ( rows, uid, patchOrUpdate, fallbackIndex = -1 ) => {
    const index = findRowIndex( rows, uid, fallbackIndex );
    if ( -1 === index ) {
        return null;
    }

    const current = rows[ index ];
    const updated = 'function' === typeof patchOrUpdate
        ? patchOrUpdate( { ...current }, index )
        : { ...current, ...patchOrUpdate };

    if ( ! updated ) {
        return null;
    }

    const newRows = rows.slice();
    newRows[ index ] = updated;

    return { rows: newRows, row: updated, index };
};

/**
 * Return a shallow-copied array with a single row removed.
 *
 * @param {Array}  rows          Current rows.
 * @param {*}      uid           Row uid.
 * @param {number} fallbackIndex Optional fallback index.
 * @return {Object|null} { rows, removed, index } or null when the row wasn't found.
 */
export const removeRow = ( rows, uid, fallbackIndex = -1 ) => {
    const index = findRowIndex( rows, uid, fallbackIndex );
    if ( -1 === index ) {
        return null;
    }

    const newRows = rows.slice();
    const [ removed ] = newRows.splice( index, 1 );

    return { rows: newRows, removed, index };
};

/**
 * Return a shallow-copied array with a new row inserted, assigned the next unique uid.
 *
 * @param {Array}          rows       Current rows.
 * @param {Object}         newRow     Row template (not mutated).
 * @param {number|boolean} afterIndex Index to insert after, or false to append.
 * @return {Object} { rows, row, index }.
 */
export const insertRow = ( rows, newRow, afterIndex = false ) => {
    const list = Array.isArray( rows ) ? rows : [];
    const newRows = list.slice();
    const row = { ...newRow, uid: getNextUid( newRows ) };
    let index;

    if ( false === afterIndex ) {
        newRows.push( row );
        index = newRows.length - 1;
    } else {
        index = afterIndex + 1;
        newRows.splice( index, 0, row );
    }

    return { rows: newRows, row, index };
};
