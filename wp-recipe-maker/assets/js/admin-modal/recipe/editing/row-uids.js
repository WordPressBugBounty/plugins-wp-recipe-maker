/**
 * Unique row ids in the recipe editor. Without React, so it can be tested with node
 * (tests/checks/nutrition-calculation.test.cjs).
 */
export const ROW_LIST_FIELDS = [ 'ingredients_flat', 'equipment', 'instructions_flat' ];

const hasUid = ( row ) => undefined !== row.uid && null !== row.uid && '' !== row.uid;

// A whole number from 0, also as text: what the site keeps for a row (WPRM_Recipe_Sanitizer).
const isWholeUid = ( uid ) => {
    const number = 'string' === typeof uid && /^\d+$/.test( uid ) ? Number( uid ) : uid;
    return Number.isSafeInteger( number ) && 0 <= number && number < Number.MAX_SAFE_INTEGER;
};

/**
 * Ensure every row in ingredients_flat, equipment, and instructions_flat has a unique
 * defined uid, and every ingredient line a whole number of its own: the nutrition calculation
 * stored with the recipe knows its lines by it (docs/plans/archive/nutrition-calculation.md, stage 3).
 * Directly supplied recipes, imported JSON or restored backups may omit uids, have duplicates
 * or other values; normalizing on entry and on every change keeps React keys, drag ids, and
 * per-uid callbacks exact.
 *
 * @param {Object} data Recipe object, or the fields of a change.
 * @return {Object} The same object when all uids are already valid and unique, else a copy.
 */
export const ensureRowUids = ( data ) => {
    if ( ! data || 'object' !== typeof data ) {
        return data;
    }

    let result = data;

    ROW_LIST_FIELDS.forEach( ( field ) => {
        const rows = result[ field ];
        if ( ! Array.isArray( rows ) || ! rows.length ) {
            return;
        }

        // An ingredient line, not a group: it needs a whole number.
        const needsWhole = ( row ) => 'ingredients_flat' === field && 'group' !== row.type;
        const isValid = ( row ) => hasUid( row ) && ( ! needsWhole( row ) || isWholeUid( row.uid ) );

        const seen = new Set();
        let needsFix = false;
        let maxSafeUid = -1;

        for ( let i = 0; i < rows.length; i++ ) {
            const row = rows[ i ];
            if ( ! row || 'object' !== typeof row ) {
                continue;
            }
            const key = hasUid( row ) ? String( row.uid ) : null;
            if ( null !== key && /^\d+$/.test( key ) ) {
                const parsed = Number( key );
                if ( Number.isSafeInteger( parsed ) && parsed < Number.MAX_SAFE_INTEGER && parsed > maxSafeUid ) {
                    maxSafeUid = parsed;
                }
            }
            if ( ! isValid( row ) || seen.has( key ) ) {
                needsFix = true;
            } else {
                seen.add( key );
            }
        }

        if ( ! needsFix ) {
            return;
        }

        const used = new Set();
        let nextUid = maxSafeUid + 1;
        const allocateUid = () => {
            while ( used.has( String( nextUid ) ) || seen.has( String( nextUid ) ) ) {
                nextUid = nextUid < Number.MAX_SAFE_INTEGER ? nextUid + 1 : 0;
            }
            const assigned = nextUid;
            nextUid = nextUid < Number.MAX_SAFE_INTEGER ? nextUid + 1 : 0;
            used.add( String( assigned ) );
            return assigned;
        };

        const normalized = rows.map( ( row ) => {
            if ( ! row || 'object' !== typeof row ) {
                return row;
            }
            const key = hasUid( row ) ? String( row.uid ) : null;
            if ( isValid( row ) && ! used.has( key ) ) {
                used.add( key );
                return row;
            }
            return { ...row, uid: allocateUid() };
        } );

        result = { ...result, [ field ]: normalized };
    } );

    return result;
};
