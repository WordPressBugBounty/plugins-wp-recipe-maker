/**
 * What changed since the nutrition facts were set (docs/plans/archive/20.0.0-recipe-modal.md,
 * section 20, item 26). Pure, so it can be tested without the editor.
 */

const isSet = ( value ) => false !== value && '' !== value && null !== value && undefined !== value;
const amountOf = ( row ) => [ row.amount, row.unit ].filter( Boolean ).join( ' ' );
const namedIngredients = ( rows ) => ( Array.isArray( rows ) ? rows : [] )
    .filter( ( row ) => row && 'ingredient' === row.type && row.name && '' !== `${ row.name }`.trim() && undefined !== row.uid );

/**
 * Whether the recipe has nutrition facts someone set: calculated nutrients and the serving
 * size don't count.
 *
 * @param {Object} nutrition  The recipe's nutrition.
 * @param {Array}  calculated Ids of the nutrients the editor calculates itself.
 * @return {boolean}
 */
export const hasNutritionFacts = ( nutrition, calculated = [] ) => !! nutrition && 'object' === typeof nutrition && ! Array.isArray( nutrition )
    && Object.keys( nutrition ).some( ( nutrient ) => ! [ 'serving_size', 'serving_unit' ].includes( nutrient ) && ! calculated.includes( nutrient ) && isSet( nutrition[ nutrient ] ) );

/**
 * The state the nutrition facts were right for.
 *
 * @param {Object} recipe Recipe.
 * @return {Object} { ingredients, servings, servingsNutrition }.
 */
export const getNutritionState = ( recipe ) => ( {
    ingredients: ( recipe.ingredients_flat || [] ).map( ( row ) => ( row && 'object' === typeof row ? { ...row } : row ) ),
    servings: { amount: recipe.servings, unit: recipe.servings_unit, unit_plural: recipe.servings_unit_plural },
    servingsNutrition: recipe.servings_nutrition,
} );

/**
 * What changed in the recipe since its nutrition facts were set.
 *
 * @param {Object}      recipe   Recipe as it is in the editor.
 * @param {Object|null} baseline What getNutritionState() gave when the facts were right.
 * @param {Object}      options
 * @param {Array}       options.calculated         Ids of calculated nutrients.
 * @param {Function}    options.getServingsUnit    The unit a servings object shows.
 * @param {Function}    options.parseNutritionServings Reads the "nutrition servings" field.
 * @return {Object|null} Null when nothing changed or there are no facts, or
 *                       { servings: { from, to } | null, nutritionServings: boolean,
 *                         changed: [ { name, from, to } ], added: [ { name, amount } ],
 *                         removed: [ { name, amount } ] }; '' stands for "not set".
 */
export const getNutritionChanges = ( recipe, baseline, options = {} ) => {
    const getServingsUnit = options.getServingsUnit || ( ( servings ) => servings.unit || '' );
    const parseNutritionServings = options.parseNutritionServings || ( ( value ) => value || false );

    if ( ! recipe || ! baseline || ! hasNutritionFacts( recipe.nutrition, options.calculated || [] ) ) {
        return null;
    }

    // Read only: no need for the copy getNutritionState() makes.
    const current = {
        ingredients: recipe.ingredients_flat || [],
        servings: { amount: recipe.servings, unit: recipe.servings_unit, unit_plural: recipe.servings_unit_plural },
        servingsNutrition: recipe.servings_nutrition,
    };
    const before = { amount: '', unit: '', ...( baseline.servings || {} ) };
    const servingsText = ( servings ) => [ servings.amount, getServingsUnit( servings ) ].filter( Boolean ).join( ' ' );
    const changes = {
        servings: null,
        nutritionServings: parseNutritionServings( current.servingsNutrition ) !== parseNutritionServings( baseline.servingsNutrition ),
        changed: [],
        added: [],
        removed: [],
    };

    // The unit as the recipe shows it, so moving a unit to the plural isn't a change.
    if ( current.servings.amount !== before.amount || getServingsUnit( current.servings ) !== getServingsUnit( before ) ) {
        changes.servings = { from: servingsText( before ), to: servingsText( current.servings ) };
    }

    const now = namedIngredients( current.ingredients );
    const then = namedIngredients( baseline.ingredients );
    const thenByUid = new Map( then.map( ( row ) => [ `${ row.uid }`, row ] ) );
    const nowUids = new Set( now.map( ( row ) => `${ row.uid }` ) );

    now.forEach( ( row ) => {
        const original = thenByUid.get( `${ row.uid }` );

        if ( ! original ) {
            changes.added.push( { name: row.name, amount: amountOf( row ) } );
        } else if ( ( row.amount || '' ) !== ( original.amount || '' ) || ( row.unit || '' ) !== ( original.unit || '' ) ) {
            changes.changed.push( { name: original.name, from: amountOf( original ), to: amountOf( row ) } );
        }
    } );
    then.filter( ( row ) => ! nowUids.has( `${ row.uid }` ) ).forEach( ( row ) => changes.removed.push( { name: row.name, amount: amountOf( row ) } ) );

    return changes.servings || changes.nutritionServings || changes.changed.length || changes.added.length || changes.removed.length ? changes : null;
};
