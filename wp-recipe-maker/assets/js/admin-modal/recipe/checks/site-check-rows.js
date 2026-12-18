import { __wprm } from 'Shared/Translations';
const { hooks } = WPRecipeMakerAdmin['wp-recipe-maker/dist/shared'];

import { CHECK_ID_PATTERN } from './site-checks';

/**
 * The rows of "What to check": one per field the editor has on this site
 * (docs/plans/archive/20.0.0-recipe-modal.md, section 9.2). The editor's registry decides what
 * exists, so a row whose section, field or feature this site doesn't have is left out, like
 * the pin image without Premium or unit conversion without Pro. Rows are in the order of the
 * editor's sections, which is also the order of the Checks panel.
 *
 * Add-ons add rows with the modalRecipeCheckRows filter ( rows, context ), in the shape of
 * site-checks.js. A row without isFilled() uses the rule for its id; "custom:<key>" rows
 * read the recipe's custom field <key>. An add-on group needs a groupLabel.
 */

/**
 * Groups of the rows a site adds itself, in order. The editor's own rows need no name;
 * categories and custom fields are the site's own, so they get theirs.
 *
 * @return {Array} [ { id, label } ]
 */
export const getSiteCheckGroups = () => [
    { id: 'recipe', label: '' },
    { id: 'categories', label: __wprm( 'Categories' ) },
    { id: 'custom', label: __wprm( 'Custom fields' ) },
];

// Google issues each category stands for.
const CATEGORY_GOOGLE = { course: [ 'course' ], cuisine: [ 'cuisine' ], keyword: [ 'keyword' ] };

/**
 * The rows for this editor.
 *
 * @param {Object} context
 * @param {Array}  context.sections Registry sections, with their resolved fields.
 * @param {Object} context.config   Modal configuration.
 * @param {Object} context.recipe   Recipe the registry was built for.
 * @return {Array} Rows, each with the label of the section it is in.
 */
export const getSiteCheckRows = ( { sections, config, recipe } ) => {
    const section = ( id ) => sections.find( ( candidate ) => candidate.id === id );
    const general = section( 'general' );
    // An optional field of Recipe that this site has.
    const hasField = ( id ) => !! general && general.fields.some( ( field ) => field.id === id && false !== field.available );
    // A tool of a section that this site has, like unit conversion with Pro.
    const hasTool = ( sectionId, id ) => !! section( sectionId ) && ( section( sectionId ).tools || [] ).some( ( tool ) => tool.id === id && false !== tool.available );
    const categories = config.modal && config.modal.categories && 'object' === typeof config.modal.categories ? config.modal.categories : {};
    // Free has calories only; the other nutrition facts come with Premium.
    const hasNutritionLabel = !! ( config.addons && config.addons.premium );

    const rows = [
        { id: 'name', label: __wprm( 'Name' ), group: 'recipe', target: { section: 'general', field: 'name' }, google: [ 'name' ] },
        { id: 'image', label: __wprm( 'Photo' ), group: 'recipe', target: { section: 'general', field: 'photo' }, google: [ 'image' ], related: [ 'image_size' ] },
        { id: 'summary', label: __wprm( 'Summary' ), group: 'recipe', target: { section: 'general', field: 'summary' }, google: [ 'summary' ] },
        { id: 'servings', label: __wprm( 'Servings' ), group: 'recipe', target: { section: 'general', field: 'servings' }, google: [ 'servings' ] },
        hasField( 'general.cost' ) && { id: 'cost', label: __wprm( 'Estimated cost' ), group: 'recipe', target: { section: 'general', field: 'cost' }, google: [ 'cost' ] },
        hasField( 'general.pin_image' ) && { id: 'pin_image', label: __wprm( 'Pin image' ), group: 'recipe', target: { section: 'general', field: 'pin_image' }, google: [] },
        hasField( 'general.video' ) && { id: 'video', label: __wprm( 'Video' ), group: 'recipe', target: { section: 'general', field: 'video' }, google: [] },
        { id: 'times', label: __wprm( 'Prep and cook time, or total' ), group: 'recipe', target: { section: 'times' }, google: [ 'times' ] },
        { id: 'equipment', label: __wprm( 'Equipment' ), group: 'recipe', target: { section: 'equipment' }, google: [ 'equipment' ] },
        { id: 'ingredients', label: __wprm( 'Ingredients' ), group: 'recipe', target: { section: 'ingredients' }, google: [ 'ingredients' ] },
        hasTool( 'ingredients', 'ingredients.ingredient-links' ) && {
            id: 'ingredient_links',
            label: __wprm( 'Ingredient links' ),
            hint: __wprm( 'On at least one ingredient' ),
            group: 'recipe',
            target: { section: 'ingredients', view: 'ingredient-links' },
            google: [],
        },
        hasTool( 'ingredients', 'ingredients.unit-conversion' ) && {
            id: 'unit_conversion',
            label: __wprm( 'Unit conversion' ),
            hint: __wprm( 'Amounts in a second unit system' ),
            group: 'recipe',
            target: { section: 'ingredients', view: 'unit-conversion' },
            google: [],
        },
        ( hasTool( 'ingredients', 'ingredients.products' ) || hasTool( 'equipment', 'equipment.products' ) ) && {
            id: 'products',
            label: __wprm( 'Products' ),
            hint: __wprm( 'With an ingredient or equipment' ),
            group: 'recipe',
            // Opens the ingredients' view, where most products are; a site can have products for equipment only.
            target: hasTool( 'ingredients', 'ingredients.products' ) ? { section: 'ingredients', view: 'products' } : { section: 'equipment', view: 'products' },
            google: [],
        },
        { id: 'instructions', label: __wprm( 'Instructions' ), group: 'recipe', target: { section: 'instructions' }, google: [ 'instructions' ] },
        hasTool( 'instructions', 'instructions.step-media' ) && {
            id: 'step_images',
            label: __wprm( 'Step photos' ),
            hint: __wprm( 'On at least one step' ),
            group: 'recipe',
            target: { section: 'instructions', tool: 'instructions.step-media' },
            google: [],
        },
        hasTool( 'instructions', 'instructions.associated-ingredients' ) && {
            id: 'associated_ingredients',
            label: __wprm( 'Associated ingredients' ),
            hint: __wprm( 'Under at least one step' ),
            group: 'recipe',
            target: { section: 'instructions', tool: 'instructions.associated-ingredients' },
            google: [],
        },
        // Typed with "@" in a step: every editor has them.
        {
            id: 'inline_ingredients',
            label: __wprm( 'Inline ingredients' ),
            hint: __wprm( 'In the text of at least one step' ),
            group: 'recipe',
            target: { section: 'instructions' },
            google: [],
        },
        { id: 'notes', label: __wprm( 'Notes' ), group: 'recipe', target: { section: 'notes' }, google: [] },
        ...Object.keys( categories ).map( ( key ) => ( {
            id: `category:${ key }`,
            label: categories[ key ] && categories[ key ].label ? `${ categories[ key ].label }` : key,
            group: 'categories',
            target: { section: 'categories', field: key },
            google: CATEGORY_GOOGLE[ key ] || [],
        } ) ),
        { id: 'calories', label: __wprm( 'Calories' ), group: 'recipe', target: { section: 'nutrition', field: 'calories' }, google: [ 'calories' ] },
        hasNutritionLabel && {
            id: 'nutrition_facts',
            label: __wprm( 'Nutrition facts' ),
            hint: __wprm( 'More than calories' ),
            group: 'recipe',
            target: { section: 'nutrition' },
            google: [],
        },
    ].filter( Boolean );

    const filtered = hooks.applyFilters( 'modalRecipeCheckRows', rows, { sections, config, recipe } );
    const seen = new Set();

    // Rows for a section this recipe or site doesn't have are left out.
    return ( Array.isArray( filtered ) ? filtered : [] )
        .filter( ( row ) => {
            if ( ! row || 'string' !== typeof row.id || ! CHECK_ID_PATTERN.test( row.id ) || seen.has( row.id ) || ! row.label || ! row.target || ! section( row.target.section ) ) {
                return false;
            }
            seen.add( row.id );
            return true;
        } )
        .map( ( row ) => ( {
            group: 'custom',
            google: [],
            ...row,
            sectionLabel: section( row.target.section ).label,
        } ) );
};
