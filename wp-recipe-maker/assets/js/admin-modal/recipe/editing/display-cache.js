/**
 * Global links, equipment affiliate data and products are fetched for the editor, not stored on
 * the recipe. Keep them across a successful save's remount so reloading the same data
 * cannot look like a new edit while a queue reads its next recipe. Only matching rows
 * inherit a cache; renamed/replaced rows and values returned by the server win.
 * This runs on save responses, never on keystrokes.
 */
const FIELD_CACHES = [
    { field: 'ingredients_flat', caches: [ 'globalLink', 'product' ] },
    { field: 'equipment', caches: [ 'affiliate', 'product' ] },
];

// The product of an ingredient or equipment comes from its term every time the recipe is shown
// (Premium's WPRMPP_Meta::add_product_information()), and the recipe never stores it, nor a
// default Amount Needed (WPRM_Recipe_Sanitizer): both are looked up for the editor too. An Amount
// Needed someone typed, and the row as it was when its product was picked, are the recipe's own.
const isDefaultProductAmount = ( row ) => !! row.product_amount_default;

const hasDisplayData = ( row, caches ) => caches.some( ( cache ) => Object.prototype.hasOwnProperty.call( row, cache ) ) || isDefaultProductAmount( row );

const strippedCache = new WeakMap();

/**
 * The recipe without what was looked up for the editor: looking up the global links or products
 * of its ingredients is not a change to the recipe. Cached per recipe object reference in a
 * WeakMap so comparing multiple recipes or having multiple modals open never thrashes.
 *
 * @param {Object} recipe Recipe in the editor.
 * @return {Object} The same recipe when it has none of that, else a copy without it.
 */
export const withoutDisplayCaches = ( recipe ) => {
    if ( ! recipe || 'object' !== typeof recipe ) {
        return recipe;
    }
    if ( strippedCache.has( recipe ) ) {
        return strippedCache.get( recipe );
    }

    let result = recipe;
    FIELD_CACHES.forEach( ( { field, caches } ) => {
        const rows = recipe[ field ];

        if ( ! Array.isArray( rows ) || ! rows.some( ( row ) => row && hasDisplayData( row, caches ) ) ) {
            return;
        }

        result = {
            ...result,
            [ field ]: rows.map( ( row ) => {
                if ( ! row || ! hasDisplayData( row, caches ) ) {
                    return row;
                }

                const copy = { ...row };
                caches.forEach( ( cache ) => {
                    delete copy[ cache ];
                } );
                if ( isDefaultProductAmount( row ) ) {
                    delete copy.product_amount;
                    delete copy.product_amount_default;
                }
                return copy;
            } ),
        };
    } );

    strippedCache.set( recipe, result );
    return result;
};

export const retainDisplayCaches = ( saved, submitted ) => {
    const recipe = { ...saved };
    FIELD_CACHES.forEach( ( { field, caches } ) => {
        if ( ! Array.isArray( recipe[ field ] ) || ! Array.isArray( submitted[ field ] ) ) { return; }
        const previous = new Map( submitted[ field ].filter( ( row ) => row && undefined !== row.uid ).map( ( row ) => [ String( row.uid ), row ] ) );
        recipe[ field ] = recipe[ field ].map( ( row ) => {
            const source = row && previous.get( String( row.uid ) );

            if ( ! source || source.name !== row.name || source.type !== row.type ) {
                return row;
            }

            let next = row;
            const keep = ( key ) => {
                if ( Object.prototype.hasOwnProperty.call( source, key ) && ! Object.prototype.hasOwnProperty.call( row, key ) ) {
                    next = next === row ? { ...row } : next;
                    next[ key ] = source[ key ];
                }
            };

            caches.forEach( keep );
            // A default Amount Needed isn't saved: it stays as long as no amount came back.
            if ( isDefaultProductAmount( source ) && ! Object.prototype.hasOwnProperty.call( row, 'product_amount' ) ) {
                keep( 'product_amount' );
                keep( 'product_amount_default' );
            }

            return next;
        } );
    } );
    return recipe;
};
