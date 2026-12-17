/**
 * Columns stored in a layout that the table shows as one (a table's options.foldColumns =
 * { into, ids }, or a list of them), like the five older Amazon columns of Equipment that show
 * as its one Amazon Product column, or a recipe's Number of ratings that shows in its Rating
 * column. `into` can be a column of its own (Amazon Product) or one of the stored columns
 * (Rating, which took the other one in). Several folds of one table each work on their own ids
 * and compose: foldIds() and unfoldIds() take a list too.
 *
 * Only what the table shows changes: the stored layout keeps its ids, so its filters, sorts,
 * widths and CSV export (which follows the stored columns) stay what they were, and nothing is written back until the user changes the columns themselves.
 *
 * Pure functions, also loaded by tests/checks/manage-equipment-amazon.test.cjs and
 * tests/checks/manage-column-folds.test.cjs.
 */

const isFold = ( fold ) => !! ( fold && fold.into && Array.isArray( fold.ids ) );

/**
 * The folds of a table: one, a list, or none.
 *
 * @param {Object|Array} folds { into, ids } or a list of them.
 * @return {Array} Folds.
 */
export const getFolds = ( folds ) => ( Array.isArray( folds ) ? folds : [ folds ] ).filter( isFold );

/**
 * Related header filters include the fields folded into the column. Use the same
 * available filters as the picker, including older fields only when offered.
 */
export const withHeaderFilters = ( shown, filterColumns, folds ) => {
    const available = new Map( filterColumns.filter( ( field ) => field.filterDef ).map( ( field ) => [ field.id, field ] ) );
    return shown.map( ( column ) => {
        const fold = folds.find( ( entry ) => entry.into === column.id );
        const declared = Array.isArray( column.headerFilters ) ? column.headerFilters.filter( ( spec ) => spec && spec.id ) : [];
        if ( ! fold && ! declared.length ) {
            return column.headerFilters ? { ...column, headerFilters: [] } : column;
        }
        const related = new Map( declared.map( ( spec ) => [ spec.id, spec ] ) );
        for ( const id of fold?.ids || [] ) {
            if ( ! related.has( id ) ) {
                related.set( id, { id } );
            }
        }
        const headerFilters = [];
        for ( const [ id, spec ] of related ) {
            const field = available.get( id );
            if ( field && id !== column.id ) {
                headerFilters.push( { ...spec, label: spec.label || field.label, field } );
            }
        }
        return { ...column, headerFilters };
    } );
};

/**
 * The ids a table shows for its stored ids: the folded ones as one `into` column, at the place
 * of the first of them, or at its own place when `into` is stored too.
 *
 * @param {Array}  ids  Stored column ids, in order.
 * @param {Object|Array} fold { into, ids }, or a list of them.
 * @return {Array} Ids to show.
 */
export const foldIds = ( ids, fold ) => {
    if ( Array.isArray( fold ) ) {
        return getFolds( fold ).reduce( ( shown, one ) => foldIds( shown, one ), Array.isArray( ids ) ? ids : [] );
    }
    if ( ! Array.isArray( ids ) || ! fold || ! fold.into || ! Array.isArray( fold.ids ) ) {
        return Array.isArray( ids ) ? ids : [];
    }
    const first = ids.findIndex( ( id ) => fold.ids.includes( id ) );
    if ( -1 === first ) {
        return ids;
    }
    const hasInto = ids.includes( fold.into );
    const shown = [];
    ids.forEach( ( id, index ) => {
        if ( fold.ids.includes( id ) ) {
            if ( index === first && ! hasInto ) {
                shown.push( fold.into );
            }
            return;
        }
        shown.push( id );
    } );
    return shown;
};

/**
 * The stored ids after a change to the shown ones. A column hidden or added changes only that
 * in the stored order (hiding the folded column hides every column in it); a new order moves
 * the folded columns together, in their stored order, to the place of the folded column.
 *
 * @param {Array}  shown  Ids shown after the change.
 * @param {Array}  stored Stored ids before the change.
 * @param {Object|Array} fold { into, ids }, or a list of them.
 * @return {Array} Stored ids.
 */
export const unfoldIds = ( shown, stored, fold ) => {
    if ( ! Array.isArray( shown ) ) {
        return [];
    }
    if ( Array.isArray( fold ) ) {
        // Folded one after the other: unfolded the other way around, each fold against the ids
        // it was given.
        const folds = getFolds( fold );
        const steps = [ Array.isArray( stored ) ? stored : [] ];
        folds.forEach( ( one, index ) => steps.push( foldIds( steps[ index ], one ) ) );
        return folds.reduceRight( ( ids, one, index ) => unfoldIds( ids, steps[ index ], one ), shown );
    }
    if ( ! Array.isArray( stored ) || ! fold || ! fold.into || ! Array.isArray( fold.ids ) || ! stored.some( ( id ) => fold.ids.includes( id ) ) ) {
        return shown;
    }
    const inFold = ( id ) => id === fold.into || fold.ids.includes( id );
    const before = foldIds( stored, fold );
    const removed = before.filter( ( id ) => ! shown.includes( id ) );
    const added = shown.filter( ( id ) => ! before.includes( id ) );

    // Only hidden or added columns: the rest stays where it is stored.
    const kept = stored.filter( ( id ) => ! removed.includes( id ) && ! ( removed.includes( fold.into ) && inFold( id ) ) );
    const candidate = [ ...kept, ...added ];
    const same = ( a, b ) => a.length === b.length && a.every( ( id, index ) => id === b[ index ] );
    if ( same( foldIds( candidate, fold ), shown ) ) {
        return candidate;
    }

    // A new order: the folded columns move as one.
    const group = stored.filter( inFold );
    const result = [];
    shown.forEach( ( id ) => {
        if ( id === fold.into ) {
            result.push( ...group );
        } else if ( ! fold.ids.includes( id ) ) {
            result.push( id );
        }
    } );
    return result;
};

/**
 * The widths of the shown columns for the stored widths. A folded column shown for older
 * columns only (`into` not stored) and without a width of its own takes the first width set on
 * one of them, in the stored order, so a layout that had its Image Size column made wider shows
 * the Image column that wide. A width of its own (the user resized the folded column) wins. The
 * stored widths aren't changed.
 *
 * @param {Object}       widths Stored widths: { id: width }.
 * @param {Array}        stored Stored ids, in order.
 * @param {Object|Array} fold   { into, ids }, or a list of them.
 * @return {Object} Widths to show: { id: width }.
 */
export const foldWidths = ( widths, stored, fold ) => {
    const result = widths && 'object' === typeof widths && ! Array.isArray( widths ) ? { ...widths } : {};
    if ( ! Array.isArray( stored ) ) {
        return result;
    }
    getFolds( fold ).forEach( ( one ) => {
        if ( stored.includes( one.into ) || 0 < parseInt( result[ one.into ] ) ) {
            return;
        }
        const from = stored.find( ( id ) => one.ids.includes( id ) && 0 < parseInt( result[ id ] ) );
        if ( from ) {
            result[ one.into ] = parseInt( result[ from ] );
        }
    } );
    return result;
};
