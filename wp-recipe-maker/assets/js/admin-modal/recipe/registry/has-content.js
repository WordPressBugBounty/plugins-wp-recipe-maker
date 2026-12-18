/**
 * Whether a recipe has content for a section, tool or optional field.
 *
 * "Has content" means the recipe differs from what a new recipe gets, not merely that a
 * value is set (docs/plans/archive/20.0.0-recipe-modal.md, section 4.2). The editor uses these
 * rules to show everything a recipe uses, whatever the preferences say. The 20.0.0
 * migration runs the same rules in PHP (WPRM_Modal_Usage); the fixtures in
 * tests/fixtures/modal-usage/ keep both in agreement.
 *
 * The rules are pure: they only read the recipe (as returned by WPRM_Recipe::get_data( 'api' ))
 * and the context, so they can run in tests and outside wp-admin.
 *
 * Context:
 * - userId:          Current user, for "another author".
 * - defaultLanguage: Site default language code, for "another language".
 */

// PHP encodes empty maps as [], so treat arrays and objects alike.
const values = ( map ) => {
    if ( ! map || 'object' !== typeof map ) {
        return [];
    }

    return Array.isArray( map ) ? map : Object.values( map );
};

const entries = ( map ) => {
    if ( ! map || 'object' !== typeof map || Array.isArray( map ) ) {
        return [];
    }

    return Object.entries( map );
};

const stripTags = ( value ) => String( value ).replace( /<[^>]*>/g, '' );

/**
 * Whether a field value counts as filled in: false, null, empty strings and markup
 * without text don't, any number does.
 *
 * @param {*} value Value to check.
 * @return {boolean}
 */
export const isFilled = ( value ) => {
    if ( null === value || undefined === value || false === value ) {
        return false;
    }

    if ( 'number' === typeof value ) {
        return ! isNaN( value );
    }

    if ( 'string' === typeof value ) {
        return '' !== stripTags( value ).replace( /&nbsp;/g, ' ' ).trim();
    }

    if ( Array.isArray( value ) ) {
        return value.some( isFilled );
    }

    if ( 'object' === typeof value ) {
        return values( value ).some( isFilled );
    }

    return !! value;
};

const isPositive = ( value ) => 0 < parseInt( value, 10 );

/**
 * Whether a custom field's value is filled in. An image field keeps { id: 0, url: '' } once
 * its image is removed, and that is not an image.
 *
 * @param {*} value Value of one custom field.
 * @return {boolean}
 */
export const isCustomFieldFilled = ( value ) => {
    if ( value && 'object' === typeof value && ! Array.isArray( value ) && Object.prototype.hasOwnProperty.call( value, 'id' ) ) {
        return isPositive( value.id ) || isFilled( value.url );
    }

    return isFilled( value );
};

/**
 * How many custom fields a recipe fills in, for the count in the rail.
 *
 * @param {Object|Array} fields Values by field key.
 * @return {number}
 */
export const countFilled = ( fields ) => values( fields ).filter( isCustomFieldFilled ).length;

const ingredientRows = ( recipe ) => values( recipe.ingredients_flat ).filter( ( row ) => row && 'group' !== row.type );
const instructionRows = ( recipe ) => values( recipe.instructions_flat ).filter( ( row ) => row && 'group' !== row.type );
const equipmentRows = ( recipe ) => values( recipe.equipment ).filter( Boolean );
const stepRows = ( recipe ) => instructionRows( recipe ).filter( ( row ) => 'tip' !== row.type );

// A recipe from before 20.0.0 has only the single custom time fields (editing/time-text.js getCustomTimes()).
const customTimes = ( recipe ) => Array.isArray( recipe.custom_times )
    ? recipe.custom_times.filter( Boolean )
    : [ { label: recipe.custom_time_label, time: recipe.custom_time, zero: recipe.custom_time_zero } ];

const NUTRITION_SETTINGS = [ 'serving_size', 'serving_unit' ];
const NON_DEFAULT_STATUSES = [ 'private', 'pending', 'future' ];

/**
 * The rules, by item id. Section ids are bare, tools and fields are prefixed with their
 * section ("instructions.inline-ingredients", "general.cost").
 */
export const hasContentRules = {
    // Sections.
    equipment: ( recipe ) => equipmentRows( recipe ).some( ( item ) => isFilled( item.name ) ),
    nutrition: ( recipe ) => entries( recipe.nutrition ).some( ( [ key, value ] ) => ! NUTRITION_SETTINGS.includes( key ) && isFilled( value ) ),
    'custom-fields': ( recipe ) => values( recipe.custom_fields ).some( isFilled ),
    postType: ( recipe, context = {} ) => {
        // A slug or draft status alone doesn't count: WordPress fills those in.
        if ( isFilled( recipe.post_password ) || NON_DEFAULT_STATUSES.includes( recipe.post_status ) ) {
            return true;
        }

        if ( context.userId && isPositive( recipe.post_author ) && parseInt( recipe.post_author, 10 ) !== parseInt( context.userId, 10 ) ) {
            return true;
        }

        return !! ( context.defaultLanguage && recipe.language && recipe.language !== context.defaultLanguage );
    },

    // Optional fields of Times and Recipe details.
    'times.custom_time': ( recipe ) => customTimes( recipe ).some( ( customTime ) => isPositive( customTime.time ) || !! customTime.zero || isFilled( customTime.label ) ),
    // New recipes are food recipes.
    'general.type': ( recipe ) => isFilled( recipe.type ) && 'food' !== recipe.type,
    'general.advanced_servings': ( recipe ) => !! recipe.servings_advanced_enabled,
    'general.cost': ( recipe ) => isFilled( recipe.cost ),
    'general.pin_image': ( recipe ) => isPositive( recipe.pin_image_id ) || isFilled( recipe.pin_image_repin_id ),
    'general.video': ( recipe ) => isPositive( recipe.video_id ) || isFilled( recipe.video_embed ),

    // Tools.
    'instructions.step-media': ( recipe ) => instructionRows( recipe ).some( ( row ) => isPositive( row.image ) || ( row.video && row.video.type && 'none' !== row.video.type ) ),
    'instructions.metadata': ( recipe ) => stepRows( recipe ).some( ( row ) => isFilled( row.name ) ),
    'instructions.associated-ingredients': ( recipe ) => stepRows( recipe ).some( ( row ) => 0 < values( row.ingredients ).length ),
    // Saved steps hold the [wprm-ingredient] shortcode; steps edited in the modal hold the tag.
    'instructions.inline-ingredients': ( recipe ) => instructionRows( recipe ).some( ( row ) => /<wprm-ingredient[\s>]|\[wprm-ingredient[\s\]]/.test( row.text || '' ) ),
    'instructions.associated-equipment': ( recipe ) => stepRows( recipe ).some( ( row ) => 0 < values( row.equipment ).length ),
    'ingredients.ingredient-links': ( recipe ) => ingredientRows( recipe ).some( ( row ) => row.link && ( isFilled( row.link.url ) || isPositive( row.link.eafl ) ) ),
    'ingredients.unit-conversion': ( recipe ) => ingredientRows( recipe ).some( ( row ) => row.converted && row.converted[ 2 ] && isFilled( row.converted[ 2 ].amount ) ),
    'ingredients.products': ( recipe ) => ingredientRows( recipe ).some( ( row ) => row.product && isPositive( row.product.id ) ),
    // Affiliate fields are stored on the equipment term, not in the recipe.
    'equipment.equipment-affiliate': () => false,
    'equipment.products': ( recipe ) => equipmentRows( recipe ).some( ( row ) => row.product && isPositive( row.product.id ) ),
};

/**
 * Whether the recipe has content for an item.
 *
 * @param {Object} recipe  Recipe data.
 * @param {string} itemId  Section, tool or field id.
 * @param {Object} context userId and defaultLanguage.
 * @return {boolean} False for items without a rule.
 */
export const hasContent = ( recipe, itemId, context = {} ) => {
    const rule = hasContentRules[ itemId ];

    return !! ( recipe && rule && rule( recipe, context ) );
};
