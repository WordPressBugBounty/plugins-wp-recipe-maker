/**
 * Changes from the Products view (Premium's recipe/Products) to the ingredient or equipment rows.
 * Without React, so it can be tested with node (tests/checks/product-rows.test.cjs).
 *
 * That view only shows named ingredient lines or equipment, and a product can be saved after the
 * rows changed in another view. So its rows are matched to the recipe's current rows by uid and
 * name, and only the product values are taken over: groups, rows it doesn't show and edits made
 * since stay as they are, a row deleted in the meantime stays deleted, and a row renamed in the
 * meantime doesn't get the product of its old name.
 */
export const PRODUCT_ROW_KEYS = [ 'product', 'product_amount', 'product_amount_default', 'product_item_snapshot' ];

// No product yet and no product found (false) are the same: looking one up changes nothing.
const sameValue = ( key, a, b ) => {
    if ( 'product' === key && ! a && ! b ) {
        return true;
    }
    return JSON.stringify( a ) === JSON.stringify( b );
};

/**
 * A product snapshot of a row: what it said when its product was linked (Premium's Products view).
 *
 * @param {Object} row  The recipe's row.
 * @param {Object} sent The snapshot the view made, for its timestamp.
 * @return {Object}
 */
const snapshotOf = ( row, sent ) => ( {
    amount: row.amount || '',
    name: row.name || '',
    notes: row.notes || '',
    ...( Object.prototype.hasOwnProperty.call( row, 'unit' ) ? { unit: row.unit || '' } : {} ),
    timestamp: sent && sent.timestamp ? sent.timestamp : Date.now(),
} );

const hasUid = ( row ) => row && undefined !== row.uid && null !== row.uid && '' !== row.uid;

/**
 * Whether a row has no Amount Needed of its own: then the site's default amount may show.
 * An explicit 0 is the row's own amount: it hides the product in this recipe.
 *
 * @param {Object} row
 * @return {boolean}
 */
export const usesDefaultAmount = ( row ) => ! row
    || undefined === row.product_amount
    || null === row.product_amount
    || '' === row.product_amount
    || !! row.product_amount_default;

/**
 * @param {Array} currentRows Rows of the recipe now.
 * @param {Array} viewRows    Rows as the Products view passed them back.
 * @return {Array} The current rows with the product values of the view's rows; the same array
 *                 when nothing changed.
 */
export const mergeProductRows = ( currentRows, viewRows ) => {
    if ( ! Array.isArray( currentRows ) || ! Array.isArray( viewRows ) ) {
        return currentRows;
    }

    const byUid = new Map();
    viewRows.forEach( ( row ) => {
        if ( hasUid( row ) ) {
            byUid.set( `${ row.uid }`, row );
        }
    } );

    let changed = false;
    const merged = currentRows.map( ( row ) => {
        const viewRow = hasUid( row ) ? byUid.get( `${ row.uid }` ) : undefined;

        // Another ingredient by now: the product was for the old name.
        if ( ! viewRow || ( Object.prototype.hasOwnProperty.call( viewRow, 'name' ) && `${ viewRow.name }` !== `${ row.name }` ) ) {
            return row;
        }

        // The default amount is for a row without an amount of its own, as the row is now: one
        // typed while the product was looked up stays.
        const keepAmount = !! viewRow.product_amount_default && ! usesDefaultAmount( row );

        let next = row;
        PRODUCT_ROW_KEYS.forEach( ( key ) => {
            if ( keepAmount && ( 'product_amount' === key || 'product_amount_default' === key ) ) {
                return;
            }

            if ( Object.prototype.hasOwnProperty.call( viewRow, key ) && ! sameValue( key, row[ key ], viewRow[ key ] ) ) {
                if ( next === row ) {
                    next = { ...row };
                }
                next[ key ] = viewRow[ key ];
            }
        } );

        // A snapshot of the row as it is now, not as it was when its Product window opened:
        // what the Amount Needed was set for.
        if ( viewRow.snapshot_from_row && Object.prototype.hasOwnProperty.call( viewRow, 'product_item_snapshot' ) ) {
            next = { ...next, product_item_snapshot: snapshotOf( row, viewRow.product_item_snapshot ) };
        }

        if ( next !== row ) {
            changed = true;
        }

        return next;
    } );

    return changed ? merged : currentRows;
};

/**
 * Whether rows from the Products view only hold what belongs to the term: the product, or its
 * removal, and a default amount. A saved product also brings the snapshot of the row it was
 * linked for, which the recipe stores; an Amount Needed of the row's own is the recipe's too.
 * Decided from the rows the view sent, not from the recipe, which may change before they arrive.
 *
 * @param {Array} viewRows Rows as the Products view passed them back.
 * @return {boolean}
 */
export const onlyTermValues = ( viewRows ) => Array.isArray( viewRows ) && viewRows.every( ( row ) => !! row
    && ! Object.prototype.hasOwnProperty.call( row, 'product_item_snapshot' )
    && ( ! Object.prototype.hasOwnProperty.call( row, 'product_amount' ) || !! row.product_amount_default ) );

/**
 * Whether the view's rows change what the recipe stores, as they would merge into these rows:
 * a snapshot or Amount Needed for a row that was renamed or deleted since doesn't.
 *
 * @param {Array} currentRows Rows of the recipe now.
 * @param {Array} viewRows    Rows as the Products view passed them back.
 * @return {boolean}
 */
export const changesRecipeValues = ( currentRows, viewRows ) => {
    const merged = mergeProductRows( currentRows, viewRows );

    if ( merged === currentRows ) {
        return false;
    }

    const stored = ( rows ) => JSON.stringify( rows.map( ( row ) => {
        if ( ! row || 'object' !== typeof row ) {
            return row;
        }

        const { product, ...rest } = row;
        if ( usesDefaultAmount( row ) ) {
            delete rest.product_amount;
            delete rest.product_amount_default;
        }
        return rest;
    } ) );

    return stored( currentRows ) !== stored( merged );
};

/**
 * A name as the site compares term names: without case or the spaces around and between words.
 * Accents and other differences stay: under-matching only shows an older product until the
 * editor opens again; over-matching would show the product of another term.
 *
 * @param {string} name A row's name.
 * @return {string}
 */
export const termNameKey = ( name ) => `${ name || '' }`
    .replace( /<[^>]*>/g, '' )
    .replace( /\s+/g, ' ' )
    .trim()
    .toLowerCase();

/**
 * Note a product the Product window saved to a term, newest last.
 *
 * @param {Map}    saved   The saves so far: by term id, or name when the id isn't known.
 * @param {Object} viewRow The row it was saved from: uid, name, product, term_id.
 * @return {Map} The same map.
 */
export const rememberTermProduct = ( saved, viewRow ) => {
    if ( ! viewRow || ! viewRow.name || ! Object.prototype.hasOwnProperty.call( viewRow, 'product' ) ) {
        return saved;
    }

    const key = termNameKey( viewRow.name );
    const termId = parseInt( viewRow.term_id, 10 ) || 0;
    const mapKey = termId ? `id:${ termId }` : `name:${ key }`;

    saved.delete( mapKey );
    saved.set( mapKey, {
        termId,
        key,
        uid: viewRow.uid,
        name: viewRow.name,
        product: viewRow.product || false,
    } );

    return saved;
};

// The save that applies to a row, the newest first: the row it was saved from, a row with the
// same term id and name, or a row without a term yet (a new one) with that name.
const savedFor = ( row, saves ) => {
    const key = termNameKey( row.name );
    const rowId = parseInt( row.id, 10 ) || 0;

    for ( let i = saves.length - 1; 0 <= i; i-- ) {
        const save = saves[ i ];

        if ( undefined !== save.uid && `${ save.uid }` === `${ row.uid }` && save.name === row.name ) {
            return save;
        }
        if ( key !== save.key ) {
            continue;
        }
        if ( rowId ? save.termId === rowId : true ) {
            return save;
        }
    }

    return false;
};

/**
 * The product of an ingredient or equipment belongs to its term, not to the recipe: once the
 * Product window saved one, or removed it, that is the product of the rows of that term.
 * Rows that come back from elsewhere, like with Undo or in the response to a save that was
 * sent before, would otherwise show the product the term had then.
 *
 * @param {string}  field     'ingredients_flat' or 'equipment'.
 * @param {Array}   rows      Rows of that field.
 * @param {Map}     saved     From rememberTermProduct().
 * @param {boolean} byDefault Whether a linked product gets the Amount Needed 1 on this site.
 * @return {Array} The same array when no row changes, else a copy.
 */
export const applyTermProducts = ( field, rows, saved, byDefault = false ) => {
    if ( ! Array.isArray( rows ) || ! saved || ! saved.size ) {
        return rows;
    }

    const saves = Array.from( saved.values() );
    let changed = false;
    const result = rows.map( ( row ) => {
        if ( ! row || ! row.name || ( 'ingredients_flat' === field && 'ingredient' !== row.type ) ) {
            return row;
        }

        const save = savedFor( row, saves );

        if ( ! save ) {
            return row;
        }

        const product = save.product;

        // No product: a row that doesn't know its product yet is looked up, which gives the same.
        if ( sameValue( 'product', row.product, product ) || ( ! product && ! Object.prototype.hasOwnProperty.call( row, 'product' ) ) ) {
            return row;
        }

        changed = true;
        return {
            ...row,
            product,
            // As a looked-up product: the site's default amount for a row without its own.
            ...( product && byDefault && usesDefaultAmount( row ) ? { product_amount: '1', product_amount_default: true } : {} ),
        };
    } );

    return changed ? result : rows;
};
