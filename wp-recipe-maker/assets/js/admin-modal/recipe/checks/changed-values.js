/**
 * Values that were set for an ingredient or equipment row as it was then: a converted amount
 * and a product amount (docs/plans/archive/20.0.0-recipe-modal.md, section 20, item 26). The row
 * keeps a snapshot of itself from when the value was set; a row that differs from its
 * snapshot may have a value that is out of date. Pure, so it can be tested without the
 * editor.
 */

const text = ( value ) => undefined === value || null === value ? '' : `${ value }`;
const isBlank = ( value ) => '' === text( value ).trim();
const convertedOf = ( row ) => row.converted && row.converted[2] ? row.converted[2] : {};
const hasConversion = ( row ) => ! isBlank( convertedOf( row ).amount );
const namedRows = ( rows, type ) => ( Array.isArray( rows ) ? rows : [] )
    .filter( ( row ) => row && ( ! type || type === row.type ) && ! isBlank( row.name ) );

/**
 * A row as its values were set for, to compare a later row with.
 *
 * @param {Object}  row      Ingredient or equipment row.
 * @param {Array}   keys     The fields the value depends on.
 * @param {number}  now      Timestamp.
 * @return {Object} Snapshot.
 */
export const snapshotOf = ( row, keys, now = Date.now() ) => {
    const snapshot = { timestamp: now };
    keys.forEach( ( key ) => {
        snapshot[ key ] = text( row[ key ] );
    } );

    return snapshot;
};

export const CONVERSION_KEYS = [ 'amount', 'unit' ];
export const productKeys = ( kind ) => 'equipment' === kind ? [ 'amount', 'name', 'notes' ] : [ 'amount', 'unit', 'name', 'notes' ];

/**
 * The amount a value becomes when only the row's amount changed: in proportion.
 *
 * @param {string}   before        Amount in the snapshot.
 * @param {string}   after         Amount now.
 * @param {string}   value         The value that was set for `before`.
 * @param {Function} parseQuantity Reads an amount like "1 1/2".
 * @return {number|null} Null when it can't be worked out.
 */
export const getProportionalValue = ( before, after, value, parseQuantity ) => {
    const numbers = [ before, after, value ].map( ( amount ) => parseQuantity( text( amount ) ) );

    if ( numbers.some( ( number ) => ! number || isNaN( number ) || ! isFinite( number ) || 0 > number ) ) {
        return null;
    }

    return numbers[2] * numbers[1] / numbers[0];
};

/**
 * Ingredients whose converted amount may be out of date.
 *
 * @param {Array}    ingredients   The recipe's ingredients_flat.
 * @param {Object}   options
 * @param {Function} options.parseQuantity Reads an amount.
 * @return {Array} { uid, name, missing, from, to, converted, proportional }: `missing` for an
 *                 ingredient with an amount that was added after the others were converted;
 *                 `from` and `to` are { amount, unit } then and now; `proportional` is the
 *                 converted amount in proportion, when only the amount changed.
 */
export const getConversionChanges = ( ingredients, { parseQuantity } ) => {
    const rows = namedRows( ingredients, 'ingredient' );
    const inUse = rows.some( hasConversion );

    return rows.map( ( row ) => {
        const snapshot = row.conversion_item_snapshot;
        const now = { amount: text( row.amount ), unit: text( row.unit ) };
        const converted = { amount: text( convertedOf( row ).amount ), unit: text( convertedOf( row ).unit ) };

        // Added after the conversion: nothing was converted for it. An ingredient without an
        // amount needs none, and one with a conversion but no snapshot is older data.
        if ( ! snapshot ) {
            return inUse && ! hasConversion( row ) && ! isBlank( row.amount )
                ? { uid: row.uid, name: row.name, missing: true, from: null, to: now, converted, proportional: null }
                : null;
        }

        if ( ! hasConversion( row ) || ( text( snapshot.amount ) === now.amount && text( snapshot.unit ) === now.unit ) ) {
            return null;
        }

        return {
            uid: row.uid,
            name: row.name,
            missing: false,
            from: { amount: text( snapshot.amount ), unit: text( snapshot.unit ) },
            to: now,
            converted,
            proportional: text( snapshot.unit ) === now.unit ? getProportionalValue( snapshot.amount, now.amount, converted.amount, parseQuantity ) : null,
        };
    } ).filter( Boolean );
};

/**
 * Ingredient or equipment rows whose product amount may be out of date.
 *
 * @param {Array}  rows The recipe's ingredients_flat or equipment.
 * @param {string} kind 'ingredient' or 'equipment'.
 * @return {Array} { uid, name, product, amount, changed, proportional }: `changed` lists
 *                 { key, from, to } for the fields that differ; `proportional` is the
 *                 product amount in proportion, when only the amount changed.
 */
export const getProductChanges = ( rows, kind ) => namedRows( rows, 'ingredient' === kind ? 'ingredient' : null ).map( ( row ) => {
    const snapshot = row.product_item_snapshot;
    const amount = parseFloat( row.product_amount );

    if ( ! row.product || ! snapshot || isNaN( amount ) || 0 >= amount ) {
        return null;
    }

    const changed = productKeys( kind )
        .filter( ( key ) => text( snapshot[ key ] ) !== text( row[ key ] ) )
        .map( ( key ) => ( { key, from: text( snapshot[ key ] ), to: text( row[ key ] ) } ) );

    if ( ! changed.length ) {
        return null;
    }

    const onlyAmount = 1 === changed.length && 'amount' === changed[0].key;
    const proportional = onlyAmount ? getProportionalValue( snapshot.amount, row.amount, row.product_amount, parseFloat ) : null;

    return {
        uid: row.uid,
        name: row.name,
        product: row.product,
        amount: text( row.product_amount ),
        changed,
        // Three decimals, like the Products view.
        proportional: null === proportional ? null : Math.round( proportional * 1000 ) / 1000,
    };
} ).filter( Boolean );

/**
 * A copy of the rows with one of them changed.
 *
 * @param {Array}    rows   Rows.
 * @param {*}        uid    Uid of the row to change.
 * @param {Function} change Gets a copy of the row and returns the changed row.
 * @return {Array}
 */
export const changeRow = ( rows, uid, change ) => ( Array.isArray( rows ) ? rows : [] )
    .map( ( row ) => row && `${ row.uid }` === `${ uid }` && 'group' !== row.type ? change( JSON.parse( JSON.stringify( row ) ) ) : row );

/**
 * A row with its converted amount or unit set, right for the row as it is now. The stamp
 * makes the row's fields read the new value.
 *
 * @param {Object} row     Ingredient row.
 * @param {Object} values  { amount, unit }, either or both.
 * @param {number} now     Timestamp.
 * @return {Object} Row.
 */
export const withConversion = ( row, values, now = Date.now() ) => ( {
    ...row,
    converted: { ...( row.converted || {} ), 2: { amount: '', unit: '', ...convertedOf( row ), ...values } },
    conversion_item_snapshot: snapshotOf( row, CONVERSION_KEYS, now ),
    externalUpdate: now,
} );

/**
 * A row with its product amount set, right for the row as it is now.
 *
 * @param {Object} row    Ingredient or equipment row.
 * @param {string} kind   'ingredient' or 'equipment'.
 * @param {string} amount Product amount; left as it is when undefined.
 * @param {number} now    Timestamp.
 * @return {Object} Row.
 */
export const withProductAmount = ( row, kind, amount, now = Date.now() ) => ( {
    ...row,
    ...( undefined === amount ? {} : { product_amount: text( amount ), product_amount_default: false } ),
    product_item_snapshot: snapshotOf( row, productKeys( kind ), now ),
} );
