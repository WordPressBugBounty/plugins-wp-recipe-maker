import { hasContent, isCustomFieldFilled, isFilled } from '../registry/has-content';

/**
 * Checks a site chooses itself (docs/plans/archive/20.0.0-recipe-modal.md, section 9.2).
 *
 * A row is one field the editor has, with a stable id: "name", "image", "summary",
 * "servings", "cost", "pin_image", "video", "times", "ingredients", "instructions",
 * "equipment", "notes", "calories", "category:<taxonomy key>" and "custom:<field key>".
 * A row can also be a feature a recipe uses or not: "ingredient_links" (a link on an
 * ingredient), "unit_conversion" (amounts in the second unit system), "products" (a product
 * with an ingredient or equipment), "step_images" (a photo with a step),
 * "associated_ingredients" (ingredients listed under a step), "inline_ingredients" (an
 * ingredient typed in a step's text) and "nutrition_facts" (more than calories).
 * Each row is on or off. Its default is on when Google checks are on and Google asks for
 * the field for the recipe's type; the site stores only what differs from that, plus the
 * Google switch (WPRM_Modal_Checks).
 *
 * A row that is on and that Google asks for stays one of Google's checks, with Google's
 * level. Any other row that is on is a site check: listed under "Expected on this site"
 * while it's empty, unless the recipe sets it aside. A row that is off drops its Google
 * issues. The rules only read the recipe, so a PHP evaluator for the Manage page can follow
 * them later.
 *
 * Row shape: { id, label, hint (optional), group, target: { section, field, view, tool },
 *              google: [ issue ids ], related: [ issue ids that go with it ],
 *              isFilled( recipe ) (optional), applies( recipe ) (optional) }
 */

// What Google asks for, by recipe type, as the server checker (WPRM_Seo_Checker) finds it.
// Recipes of type Other get no Google checks.
export const GOOGLE_LEVELS = {
    food: {
        name: 'required',
        image: 'required',
        summary: 'recommended',
        servings: 'recommended',
        times: 'recommended',
        ingredients: 'recommended',
        instructions: 'recommended',
        course: 'recommended',
        cuisine: 'recommended',
        keyword: 'recommended',
        calories: 'recommended',
    },
    howto: {
        name: 'required',
        instructions: 'required',
        image: 'recommended',
        summary: 'recommended',
        cost: 'recommended',
        times: 'recommended',
        equipment: 'recommended',
        ingredients: 'recommended',
    },
};

// The issue ids of all Google checks, server and client, so a switched-off Google drops them.
export const GOOGLE_ISSUE_IDS = [ ...new Set( [ ...Object.keys( GOOGLE_LEVELS.food ), ...Object.keys( GOOGLE_LEVELS.howto ), 'image_size' ] ) ];

export const CHECK_ID_PATTERN = /^[a-z][a-z0-9_]*(?::[a-z0-9_-]+)?$/;

const text = ( value ) => String( null === value || undefined === value ? '' : value ).replace( /<[^>]*>/g, '' ).replace( /&nbsp;/g, ' ' ).trim();
const positive = ( value ) => 0 < parseFloat( String( value || '' ).replace( ',', '.' ) );
const list = ( value ) => {
    if ( ! value || 'object' !== typeof value ) {
        return [];
    }
    return Array.isArray( value ) ? value : Object.values( value );
};

const namedIngredients = ( recipe ) => list( recipe.ingredients_flat ).filter( ( row ) => row && 'group' !== row.type && '' !== text( row.name ) );
const hasLink = ( link ) => !! link && 'object' === typeof link && ( '' !== text( link.url ) || 0 < parseInt( link.eafl, 10 ) );

/**
 * Whether a recipe has a field filled in, by check id. Close to what Google's checks read, so
 * a field that is a site check on one site and a Google check on another is filled in alike.
 */
export const FILLED_RULES = {
    name: ( recipe ) => '' !== text( recipe.name ),
    // A media library photo, or an external one as imports can leave (client-checks.js).
    image: ( recipe ) => 0 < parseInt( recipe.image_id, 10 ) || ( 'url' === recipe.image_id && /^https?:\/\//i.test( `${ recipe.image_url || '' }` ) ),
    summary: ( recipe ) => isFilled( recipe.summary ),
    servings: ( recipe ) => positive( recipe.servings ),
    cost: ( recipe ) => isFilled( recipe.cost ),
    pin_image: ( recipe ) => hasContent( recipe, 'general.pin_image' ),
    video: ( recipe ) => hasContent( recipe, 'general.video' ),
    // The total, or prep and cook time.
    times: ( recipe ) => positive( recipe.total_time ) || ( positive( recipe.prep_time ) && positive( recipe.cook_time ) ),
    ingredients: ( recipe ) => list( recipe.ingredients_flat ).some( ( row ) => row && 'group' !== row.type && '' !== text( row.name ) ),
    instructions: ( recipe ) => list( recipe.instructions_flat ).some( ( row ) => row && 'group' !== row.type && 'tip' !== row.type && '' !== text( row.text ) ),
    equipment: ( recipe ) => hasContent( recipe, 'equipment' ),
    notes: ( recipe ) => isFilled( recipe.notes ),
    calories: ( recipe ) => !! recipe.nutrition && 'object' === typeof recipe.nutrition && isFilled( recipe.nutrition.calories ),
    // A link on at least one ingredient: its own in a recipe with custom links, otherwise the
    // link of the ingredient everywhere, which the editor looks up (editing/row-lookups.js).
    ingredient_links: ( recipe ) => 'custom' === recipe.ingredient_links_type
        ? hasContent( recipe, 'ingredients.ingredient-links' )
        : namedIngredients( recipe ).some( ( row ) => hasLink( row.globalLink ) ),
    // A product with at least one ingredient or equipment.
    products: ( recipe ) => hasContent( recipe, 'ingredients.products' ) || hasContent( recipe, 'equipment.products' ),
    // An amount in the second unit system. Ingredients that were left out of a conversion are
    // a card under "Changed since it was set" (changed-values.js).
    unit_conversion: ( recipe ) => hasContent( recipe, 'ingredients.unit-conversion' ),
    // A photo with at least one step.
    step_images: ( recipe ) => list( recipe.instructions_flat ).some( ( row ) => row && 'group' !== row.type && 0 < parseInt( row.image, 10 ) ),
    // Two features of their own: the ingredients a step lists under its text, and an
    // ingredient typed in the text with "@". A site that uses one doesn't need the other.
    associated_ingredients: ( recipe ) => hasContent( recipe, 'instructions.associated-ingredients' ),
    inline_ingredients: ( recipe ) => hasContent( recipe, 'instructions.inline-ingredients' ),
    // More than calories: a nutrient of the label. The serving size is a setting of the label.
    nutrition_facts: ( recipe ) => !! recipe.nutrition && 'object' === typeof recipe.nutrition && ! Array.isArray( recipe.nutrition )
        && Object.keys( recipe.nutrition ).some( ( nutrient ) => ! [ 'calories', 'serving_size', 'serving_unit' ].includes( nutrient ) && isFilled( recipe.nutrition[ nutrient ] ) ),
};

/**
 * Rows that are not asked of every recipe, by check id. A recipe whose ingredients have no
 * amounts has nothing to convert; until it has ingredients the row is listed, so what the
 * site expects shows from the start. Links of ingredients everywhere are not part of the
 * recipe: until the editor has looked them up, nobody can say one is missing.
 */
export const APPLIES_RULES = {
    ingredient_links: ( recipe ) => 'custom' === recipe.ingredient_links_type
        || namedIngredients( recipe ).every( ( row ) => Object.prototype.hasOwnProperty.call( row, 'globalLink' ) ),
    unit_conversion: ( recipe ) => {
        const named = namedIngredients( recipe );

        return ! named.length || named.some( ( row ) => '' !== text( row.amount ) );
    },
};

/**
 * Whether a row applies to the recipe at all.
 *
 * @param {Object} row    Row.
 * @param {Object} recipe Recipe as it is in the editor.
 * @return {boolean}
 */
export const isRowApplicable = ( row, recipe ) => {
    if ( 'function' === typeof row.applies ) {
        return !! row.applies( recipe );
    }
    return APPLIES_RULES[ row.id ] ? !! APPLIES_RULES[ row.id ]( recipe ) : true;
};

/**
 * Whether the recipe has what a row checks for.
 *
 * @param {Object} row    Row.
 * @param {Object} recipe Recipe as it is in the editor.
 * @return {boolean}
 */
export const isRowFilled = ( row, recipe ) => {
    if ( ! recipe ) {
        return false;
    }
    if ( 'function' === typeof row.isFilled ) {
        return !! row.isFilled( recipe );
    }
    if ( FILLED_RULES[ row.id ] ) {
        return !! FILLED_RULES[ row.id ]( recipe );
    }

    const [ kind, key ] = row.id.split( ':' );
    if ( 'category' === kind ) {
        return 0 < list( recipe.tags && recipe.tags[ key ] ).length;
    }
    if ( 'custom' === kind ) {
        return !! recipe.custom_fields && 'object' === typeof recipe.custom_fields && isCustomFieldFilled( recipe.custom_fields[ key ] );
    }
    return false;
};

/**
 * The site's choices, as localized or returned by the server. PHP sends an empty map as [].
 *
 * @param {Object} stored { google, fields, modified }.
 * @return {Object} { google, fields }.
 */
export const normalizeSiteChecks = ( stored ) => {
    const source = stored && 'object' === typeof stored ? stored : {};
    const fields = {};

    if ( source.fields && 'object' === typeof source.fields && ! Array.isArray( source.fields ) ) {
        Object.keys( source.fields ).forEach( ( id ) => {
            if ( 'boolean' === typeof source.fields[ id ] && CHECK_ID_PATTERN.test( id ) ) {
                fields[ id ] = source.fields[ id ];
            }
        } );
    }

    return { google: false !== source.google, fields };
};

/**
 * How much Google asks for a row on a recipe of this type.
 *
 * @param {Object} row  Row.
 * @param {string} type Recipe type: food, howto or other.
 * @return {string|null} 'required', 'recommended' or null.
 */
export const getGoogleLevel = ( row, type = 'food' ) => {
    const levels = GOOGLE_LEVELS[ type ] || {};
    const found = ( row.google || [] ).map( ( id ) => levels[ id ] ).filter( Boolean );

    if ( found.includes( 'required' ) ) {
        return 'required';
    }
    return found.length ? 'recommended' : null;
};

/**
 * A row's default: on when Google checks are on and Google asks for the field.
 *
 * @param {Object}  row    Row.
 * @param {boolean} google Whether Google checks are on.
 * @param {string}  type   Recipe type.
 * @return {boolean}
 */
export const getRowDefault = ( row, google, type = 'food' ) => !! google && null !== getGoogleLevel( row, type );

/**
 * Whether a row is checked: what the site chose, else its default.
 *
 * @param {Object} row      Row.
 * @param {Object} settings Normalized choices.
 * @param {string} type     Recipe type.
 * @return {boolean}
 */
export const isRowOn = ( row, settings, type = 'food' ) => {
    const chosen = settings.fields[ row.id ];

    return 'boolean' === typeof chosen ? chosen : getRowDefault( row, settings.google, type );
};

/**
 * What to store: the Google switch and the rows that differ from their default. The dialog
 * describes food recipes, so that is the type defaults are compared with. Choices for rows
 * this editor doesn't show, like a custom field while its add-on is off, are kept.
 *
 * @param {Object} draft { google, fields } as edited.
 * @param {Array}  rows  Rows the dialog showed.
 * @return {Object} { google, fields }.
 */
export const pruneSiteChecks = ( draft, rows ) => {
    const fields = {};

    Object.keys( draft.fields || {} ).forEach( ( id ) => {
        const value = draft.fields[ id ];
        const row = rows.find( ( candidate ) => candidate.id === id );

        if ( 'boolean' !== typeof value || ! CHECK_ID_PATTERN.test( id ) ) {
            return;
        }
        if ( ! row || value !== getRowDefault( row, draft.google, 'food' ) ) {
            fields[ id ] = value;
        }
    } );

    return { google: false !== draft.google, fields };
};

/**
 * Whether choices are the defaults, so storing them is the same as a reset.
 *
 * @param {Object} settings Normalized or pruned choices.
 * @return {boolean}
 */
export const isDefaultSiteChecks = ( settings ) => false !== settings.google && 0 === Object.keys( settings.fields || {} ).length;

/**
 * The site checks of a recipe: rows that are on, that apply to it and that Google doesn't
 * already check here.
 *
 * @param {Object} recipe   Recipe as it is in the editor.
 * @param {Array}  rows     Rows that exist for this recipe.
 * @param {Object} settings Normalized choices.
 * @return {Array} [ { id, label, sectionLabel, target, filled, setAside } ], in row order.
 */
export const getSiteCheckItems = ( recipe, rows, settings ) => {
    if ( ! recipe ) {
        return [];
    }

    const type = recipe.type || 'food';
    const setAside = Array.isArray( recipe.checks_set_aside ) ? recipe.checks_set_aside : [];

    return rows
        .filter( ( row ) => isRowOn( row, settings, type ) && ! ( settings.google && getGoogleLevel( row, type ) ) && isRowApplicable( row, recipe ) )
        .map( ( row ) => ( {
            id: row.id,
            label: row.label,
            sectionLabel: row.sectionLabel || '',
            target: row.target,
            filled: isRowFilled( row, recipe ),
            setAside: setAside.includes( row.id ),
        } ) );
};

/**
 * What still needs a look: site checks that are empty and not set aside.
 *
 * @param {Array} items From getSiteCheckItems().
 * @return {Array}
 */
export const getMissingSiteChecks = ( items ) => items.filter( ( item ) => ! item.filled && ! item.setAside );

/**
 * Google's issues as this site wants them: none with Google off, and none for a row the
 * site switched off.
 *
 * @param {Array}  issues   Google's issues, from the client and server checks.
 * @param {Array}  rows     Rows that exist for this recipe.
 * @param {Object} settings Normalized choices.
 * @param {string} type     Recipe type.
 * @return {Array}
 */
export const filterGoogleIssues = ( issues, rows, settings, type = 'food' ) => {
    if ( ! settings.google ) {
        return [];
    }

    const off = new Set();
    rows.forEach( ( row ) => {
        if ( ! isRowOn( row, settings, type ) ) {
            [ ...( row.google || [] ), ...( row.related || [] ) ].forEach( ( id ) => off.add( id ) );
        }
    } );

    return ( issues || [] ).filter( ( issue ) => ! off.has( issue.id ) );
};

/**
 * Set a site check aside for one recipe, or bring it back.
 *
 * @param {Array}   current Ids set aside now.
 * @param {string}  id      Check id.
 * @param {boolean} aside   Whether to set it aside.
 * @return {Array}
 */
export const setCheckAside = ( current, id, aside ) => {
    const ids = Array.isArray( current ) ? current.filter( ( candidate ) => candidate !== id ) : [];

    return aside ? [ ...ids, id ] : ids;
};
