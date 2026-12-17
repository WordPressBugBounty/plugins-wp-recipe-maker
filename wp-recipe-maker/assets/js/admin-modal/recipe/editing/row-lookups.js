/**
 * Some of what a row shows belongs to its ingredient or equipment, not to the recipe: an
 * ingredient's global link, an equipment's affiliate fields, the product of either. The
 * editor looks those up by name and keeps them on the row. A row that was never looked up
 * doesn't have the field; one that was renamed has `false`.
 * The Edit view shows a mark on a row with a link or a product, so they are looked up when
 * the editor opens and after a name changes, not only when their own view opens.
 */

/**
 * The kinds of lookup: the recipe field with the rows, where the answer is kept on a row,
 * which rows have one, what to send for a name and where the answers are in the response.
 * With `put` a kind says what a row becomes with its answer, when that is more than the answer.
 */
export const GLOBAL_LINKS = {
    field: 'ingredients_flat',
    cache: 'globalLink',
    isRow: ( row ) => 'ingredient' === row.type,
    ask: ( name ) => ( { name } ),
    answers: ( data ) => data && data.links,
};
export const EQUIPMENT_AFFILIATE = {
    field: 'equipment',
    cache: 'affiliate',
    isRow: () => true,
    ask: ( name ) => name,
    answers: ( data ) => data && data.affiliate,
};

// Whether a row has its own product amount: without one the site's default decides.
const usesDefaultAmount = ( row ) => undefined === row.product_amount
    || null === row.product_amount
    || '' === row.product_amount
    || !! row.product_amount_default;

/**
 * The lookup of the products of a section's rows. The site gives a row's product with the
 * recipe, so only the rows that got their name in the editor are asked about: a new row,
 * which has no ingredient or equipment id yet, and a renamed one, which has `product: false`.
 * And only when the recipe would show the product: the row has an amount needed above 0, or
 * it has none of its own and the site gives a linked product the amount 1.
 *
 * @param {string}  field     'ingredients_flat' or 'equipment'.
 * @param {boolean} byDefault Whether a linked product gets the amount 1 on this site.
 * @return {Object} The kind, for getRowLookups(), applyRowLookups() and createRowLookup().
 */
export const productsLookup = ( field, byDefault ) => ( {
    field,
    cache: 'product',
    isRow: ( row ) => ( 'ingredients_flat' !== field || 'ingredient' === row.type )
        && ( false === row.product || ! row.id )
        && ( usesDefaultAmount( row ) ? !! byDefault : 0 < parseFloat( row.product_amount ) ),
    ask: ( name ) => ( { name } ),
    answers: ( data ) => data && data.products,
    // As the Products view does: the default amount shows, so it can be changed there.
    put: ( row, product ) => ( {
        ...row,
        product,
        ...( byDefault && usesDefaultAmount( row ) ? { product_amount: '1', product_amount_default: true } : {} ),
    } ),
} );

const needsLookup = ( row, kind ) => !! row
    && kind.isRow( row )
    && !! row.name
    && ( ! Object.prototype.hasOwnProperty.call( row, kind.cache ) || false === row[ kind.cache ] );

/**
 * What to look up: the named rows without a known answer.
 *
 * @param {Array}  rows Rows of the recipe's ingredients or equipment.
 * @param {Object} kind GLOBAL_LINKS, EQUIPMENT_AFFILIATE or a productsLookup().
 * @param {Set}    skip Names not to ask for, like those a lookup failed on.
 * @return {Object} The name to look up by the row's uid.
 */
export const getRowLookups = ( rows, kind, skip = false ) => {
    const lookups = {};

    ( rows || [] ).filter( ( row ) => needsLookup( row, kind ) ).forEach( ( row ) => {
        if ( ! skip || ! skip.has( row.name ) ) {
            lookups[ row.uid ] = row.name;
        }
    } );

    return lookups;
};

/**
 * Put what was looked up on its rows. A row that was renamed or removed while the lookup
 * was on its way is left alone: the answer is for another name.
 *
 * @param {Array}  rows    Rows of the recipe, as they are now.
 * @param {Object} kind    GLOBAL_LINKS, EQUIPMENT_AFFILIATE or a productsLookup().
 * @param {Object} lookups What was asked, from getRowLookups().
 * @param {Object} answers What came back, by the same uids.
 * @return {Array} The same array when no row got an answer, else a copy with them.
 */
export const applyRowLookups = ( rows, kind, lookups, answers ) => {
    let changed = false;

    const result = ( rows || [] ).map( ( row ) => {
        const asked = !! row && Object.prototype.hasOwnProperty.call( lookups || {}, row.uid );
        const answer = asked && answers ? answers[ row.uid ] : false;

        if ( ! asked || ! answer || 'object' !== typeof answer || ! needsLookup( row, kind ) || row.name !== lookups[ row.uid ] ) {
            return row;
        }

        changed = true;
        return kind.put ? kind.put( row, answer ) : { ...row, [ kind.cache ]: answer };
    } );

    return changed ? result : rows;
};

/**
 * Looks up what the rows don't know yet, a moment after they settle: one request at a
 * time, without an error message, and without asking again for a name that got no answer.
 * The answer is no change to the recipe, so it gets no step in the history.
 *
 * @param {Object}   kind                   GLOBAL_LINKS, EQUIPMENT_AFFILIATE or a productsLookup().
 * @param {Object}   options
 * @param {Function} options.getRows        The rows as they are now.
 * @param {Function} options.getLookUp      The function that asks the server (takes what to
 *                                          ask by uid, gives a promise), or false when
 *                                          nothing should be looked up now.
 * @param {Function} options.onRecipeChange The editor's onRecipeChange.
 * @param {Function} [options.onUnavailableChange] Whether a currently needed answer could not be obtained.
 * @return {Object} { run( delay ), stop() }: run after every change of the rows.
 */
export const createRowLookup = ( kind, { getRows, getLookUp, onRecipeChange, onUnavailableChange } ) => {
    const state = { timer: null, busy: false, stopped: false, failed: new Set() };

    let unavailable = false;
    const setUnavailable = ( next ) => {
        if ( unavailable !== next && onUnavailableChange ) {
            onUnavailableChange( next );
        }
        unavailable = next;
    };

    const run = ( delay = 600 ) => {
        clearTimeout( state.timer );

        if ( state.busy || state.stopped ) {
            return;
        }

        const needed = Object.values( getRowLookups( getRows(), kind ) );
        if ( ! needed.some( ( name ) => ! state.failed.has( name ) ) || 'function' !== typeof getLookUp() ) {
            setUnavailable( needed.length > 0 );
            return;
        }

        // Rich text fields publish their value half a second after the last key: wait for
        // a name to settle instead of asking for every part of it.
        setUnavailable( false );
        state.timer = setTimeout( () => {
            const lookUp = getLookUp();
            const asked = getRowLookups( getRows(), kind, state.failed );

            if ( 'function' !== typeof lookUp || ! Object.keys( asked ).length ) {
                setUnavailable( ( getRows() || [] ).some( ( row ) => needsLookup( row, kind ) ) );
                return;
            }

            const request = {};
            Object.keys( asked ).forEach( ( uid ) => {
                request[ uid ] = kind.ask( asked[ uid ] );
            } );

            state.busy = true;
            Promise.resolve( lookUp( request ) ).catch( () => false ).then( ( data ) => {
                state.busy = false;

                if ( state.stopped ) {
                    return;
                }

                const answers = kind.answers( data ) || {};

                // No answer for a name: don't keep asking for it.
                Object.keys( asked ).forEach( ( uid ) => {
                    if ( ! answers[ uid ] || 'object' !== typeof answers[ uid ] ) {
                        state.failed.add( asked[ uid ] );
                    }
                } );

                // An answer about a row as the recipe was opened is what the site would have
                // given with it, like the product of a row without an ingredient id: the
                // editor applies it to the recipe as opened too, so it doesn't count as a change.
                onRecipeChange( ( recipe ) => {
                    const rows = recipe && recipe[ kind.field ] ? recipe[ kind.field ] : [];
                    const result = applyRowLookups( rows, kind, asked, answers );

                    return result === rows ? null : { [ kind.field ]: result };
                }, { historyMode: 'none', asOpened: true } );

                // Names that changed while this lookup was on its way.
                run();
            } );
        }, delay );
    };

    return {
        run,
        stop: () => {
            clearTimeout( state.timer );
            state.stopped = true;
        },
    };
};
