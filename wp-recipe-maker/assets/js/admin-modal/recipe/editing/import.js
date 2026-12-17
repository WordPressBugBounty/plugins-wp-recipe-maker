import { createUidAllocator } from './operations';

// Some older recipes store these switches as the string '0', which JS reads as on.
export const recipeFlags = [ 'prep_time_zero', 'cook_time_zero', 'servings_advanced_enabled' ];

/**
 * Importing a unit replaces its optional plural too. Older backups and AI responses
 * only have servings_unit; keeping the current recipe's plural would mix two units.
 * Imports of other fields, like the ingredients of "Paste your recipe", leave both forms alone.
 */
export const normalizeImportedServings = ( fields ) => ( {
    ...fields,
    ...( Object.prototype.hasOwnProperty.call( fields, 'servings_unit' )
        && ! Object.prototype.hasOwnProperty.call( fields, 'servings_unit_plural' )
        && { servings_unit_plural: '' } ),
} );

/**
 * A step's list of ingredients or equipment for rows that got new uids: what the map knows
 * keeps its place under its new uid, also a part of a split ingredient ("uid:splitId").
 *
 * @param {Array} keys Uids, and "uid:splitId" for parts.
 * @param {Map}   map  Old uid as text => new uid.
 * @return {Array}
 */
const withNewUids = ( keys, map ) => keys.reduce( ( all, key ) => {
    const [ uid, part ] = String( key ).split( ':' );

    if ( map.has( uid ) ) {
        all.push( undefined === part ? map.get( uid ) : `${ map.get( uid ) }:${ part }` );
    }
    return all;
}, [] );

/**
 * The lists that "Paste your recipe" or "Import with AI" replace, ready to go into the recipe.
 * Like replacing a list from its own paste dialog: the new rows get uids none of the current
 * rows had, so nothing that still names an old uid (a step's ingredients and equipment, an
 * ingredient mentioned in a step's text, the nutrition calculation's lines) points at a new
 * row, and the steps that stay let go of the ingredients and equipment that went, as when
 * their rows are deleted by hand.
 *
 * Steps that come in keep the ingredients and equipment they name only when that list comes
 * in with them; the lists they would name otherwise are the recipe's, which they don't know.
 *
 * @param {Object}   recipe  The recipe before the import.
 * @param {Object}   fields  The imported fields.
 * @param {Object}   helpers
 * @param {Function} helpers.withoutIngredientInSteps ( row, steps ) => steps (removed-rows.js).
 * @param {Function} helpers.withoutEquipmentInSteps  ( uids, steps ) => steps (removed-rows.js).
 * @return {Object} The fields, with new uids and the steps that changed.
 */
export const withImportedLists = ( recipe, fields, { withoutIngredientInSteps, withoutEquipmentInSteps } ) => {
    const lists = [ 'ingredients_flat', 'equipment', 'instructions_flat' ].filter( ( list ) => Array.isArray( fields[ list ] ) );

    if ( ! lists.length ) {
        return fields;
    }

    const current = ( list ) => ( recipe && Array.isArray( recipe[ list ] ) ? recipe[ list ] : [] );
    const next = { ...fields };
    const maps = {};

    lists.forEach( ( list ) => {
        const allocateUid = createUidAllocator( current( list ) );
        maps[ list ] = new Map();

        next[ list ] = fields[ list ].map( ( row ) => {
            const uid = allocateUid();
            if ( row && undefined !== row.uid && null !== row.uid && '' !== row.uid ) {
                maps[ list ].set( String( row.uid ), uid );
            }
            return { ...row, uid };
        } );
    } );

    if ( next.instructions_flat ) {
        next.instructions_flat = next.instructions_flat.map( ( row ) => ( {
            ...row,
            ...( Array.isArray( row.ingredients ) && { ingredients: maps.ingredients_flat ? withNewUids( row.ingredients, maps.ingredients_flat ) : [] } ),
            ...( Array.isArray( row.equipment ) && { equipment: maps.equipment ? withNewUids( row.equipment, maps.equipment ) : [] } ),
        } ) );

        return next;
    }

    // The steps stay: they let go of what went.
    let steps = current( 'instructions_flat' );
    if ( next.ingredients_flat ) {
        steps = current( 'ingredients_flat' ).reduce( ( all, row ) => withoutIngredientInSteps( row, all ), steps );
    }
    if ( next.equipment ) {
        steps = withoutEquipmentInSteps( current( 'equipment' ).map( ( row ) => row && row.uid ), steps );
    }

    return steps === current( 'instructions_flat' ) ? next : { ...next, instructions_flat: steps };
};
