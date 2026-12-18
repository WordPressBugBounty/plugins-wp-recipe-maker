import React from 'react';

import { __wprm } from 'Shared/Translations';
import { isUpgradeNotice } from '../../general/UpgradeNotice';

import RecipeDetails from '../edit/RecipeDetails';
import RecipeHeaderFields from '../edit/RecipeHeaderFields';
import RecipeTimes from '../edit/RecipeTimes';
import RecipePostType from '../edit/RecipePostType';
import RecipeCategories, { CategoriesHeaderActions } from '../edit/RecipeCategories';
import RecipeIngredients, { getIngredientModes } from '../edit/RecipeIngredients';
import { getConnectorDefault, hasConnectorApi } from '../../fields/FieldIngredient';
import RecipeEquipment, { getEquipmentModes } from '../edit/RecipeEquipment';
import RecipeInstructions from '../edit/RecipeInstructions';
import RecipeNutrition, { NutritionHeaderActions } from '../edit/RecipeNutrition';
import { getNutritionState } from '../checks/nutrition-changes';
import RecipeCustomFields, { CustomFieldsHeaderActions } from '../edit/RecipeCustomFields';
import RecipeNotes, { NotesHeaderActions } from '../edit/RecipeNotes';

import { countFilled, hasContent } from './has-content';
import { getModeTools } from './tools';

/**
 * Built-in sections of the recipe editor (docs/plans/archive/20.0.0-recipe-modal.md, section 4.1 and
 * section 20, item 18). The editor is one sheet: every section sits in its place, in this
 * order, and stays light while the recipe doesn't use it.
 *
 * Each section:
 * - id:         Group id. Also used by scrollToGroup(), the SEO checker's targets and admin
 *               URLs, so existing ids never change.
 * - order:      Fixed position; lower comes first.
 * - label:      Rail and header text, or a function of the context.
 * - placement:  Built-in default: 'always'. A user or the site default can set a section to
 *               'optional', which hides it unless the recipe uses it.
 * - fixed:      Always shown, can't be hidden.
 * - when:       Optional condition; the section doesn't exist when it returns false.
 * - hasContent: Whether the recipe uses the section (has-content.js).
 * - count:      Optional number for the rail.
 * - modes:      For sections with views from the legacy mode filters: getModeTools()'s result.
 * - tools:      Tools of the section, or a function of the context returning them.
 * - fields:     Optional fields, or a function of the context returning them.
 * - headerActions: Optional render function for section header actions, with the same context.
 * - tips:       Optional tips as { id, when( recipe ), text }: one line inside the section,
 *               shown while when() holds and until it is dismissed (plan section 7 and
 *               section 20, item 31).
 * - render:     The section's content. The context has view, onViewChange, tools and fields
 *               resolved for this section.
 */

const usesContent = ( id ) => ( recipe, context ) => hasContent( recipe, id, context.contentContext );

const namedRows = ( rows, type ) => ( rows || [] ).filter( ( row ) => row && ( ! type || type === row.type ) && row.name && String( row.name ).replace( /<[^>]*>/g, '' ).trim() );

const countSteps = ( recipe ) => ( recipe.instructions_flat || [] ).filter( ( row ) => row && 'instruction' === row.type && String( row.text || '' ).replace( /<[^>]*>/g, '' ).trim() ).length;

// Paid modes of a section, split into owned views and upgrade entries.
const modesFor = ( sectionId, getModes ) => ( context ) => getModeTools( sectionId, getModes( context ), {
    addons: context.config.addons || {},
    isPlaceholder: isUpgradeNotice,
    // The Products view shows a live count; the tool's name doesn't.
    toolLabels: { products: __wprm( 'Products' ) },
} );

const toolsFromModes = ( sectionId ) => ( context ) => ( context.modes[ sectionId ] ? context.modes[ sectionId ].views : [] )
    .filter( ( view ) => view.tool )
    .map( ( view ) => ( {
        ...view.tool,
        // The tool's own name: a view's label can hold a live count.
        toolLabel: view.tool.label,
        label: view.mode.label,
        viewLabel: view.mode.viewLabel,
        viewName: view.mode.viewName,
        labelClass: view.mode.labelClass,
        view: true,
    } ) );

export const getDefaultRecipeSections = () => [
    {
        id: 'general',
        order: 10,
        label: __wprm( 'Recipe' ),
        headerActions: ( context ) => (
            <RecipeHeaderFields
                recipe={ context.recipe }
                showType={ ! context.fields[ 'general.type' ] || context.fields[ 'general.type' ].visible }
                onRecipeChange={ context.props.onRecipeChange }
            />
        ),
        placement: 'always',
        fixed: true,
        hasContent: () => true,
        fields: ( { config, recipe, contentContext } ) => {
            const owned = ( tier ) => !! ( config.addons && config.addons[ tier ] );
            const has = ( id ) => hasContent( recipe, id, contentContext );

            return [
                // The select in the section's header. A how-to or "other" recipe uses it.
                { id: 'general.type', label: __wprm( 'Recipe type' ), default: 'always' },
                { id: 'general.advanced_servings', label: __wprm( 'Baking pan' ), default: 'always', available: owned( 'premium' ) || has( 'general.advanced_servings' ) },
                { id: 'general.cost', label: __wprm( 'Estimated cost' ), default: 'always' },
                { id: 'general.video', label: __wprm( 'Video' ), default: 'always' },
                {
                    id: 'general.pin_image',
                    label: __wprm( 'Pin image' ),
                    default: 'always',
                    available: ( owned( 'premium' ) && 'recipe_image' !== config.settings.pinterest_use_for_image ) || has( 'general.pin_image' ),
                },
            ];
        },
        render: ( context ) => (
            <RecipeDetails
                recipe={ context.recipe }
                fields={ context.fields }
                mentionUpgrades={ context.mentionUpgrades }
                onRevealField={ context.revealField }
                onRecipeChange={ context.props.onRecipeChange }
                onImportJSON={ context.props.onImportJSON }
                openSecondaryModal={ context.props.openSecondaryModal }
                onStartFrom={ context.startFrom }
                isNewRecipe={ ! context.recipe.id }
            />
        ),
    },
    {
        id: 'times',
        order: 15,
        label: __wprm( 'Times' ),
        placement: 'always',
        hasContent: ( recipe ) => [ 'prep', 'cook', 'total' ].some( ( time ) => 0 < parseInt( recipe[ `${ time }_time` ] ) || !! recipe[ `${ time }_time_zero` ] )
            || hasContent( recipe, 'times.custom_time' ),
        fields: [
            { id: 'times.custom_time', label: __wprm( 'Custom time' ), default: 'always' },
        ],
        tools: [
            // Not a view: whether the total follows the other times (edit/RecipeTimes.js).
            { id: 'times.auto-total', label: __wprm( 'Add up the total time' ), view: false, default: true, hasContent: () => false },
        ],
        render: ( context ) => (
            <RecipeTimes
                recipe={ context.recipe }
                fields={ context.fields }
                autoTotal={ ! context.tools[ 'times.auto-total' ] || context.tools[ 'times.auto-total' ].visible }
                onRevealField={ context.revealField }
                onRecipeChange={ context.props.onRecipeChange }
            />
        ),
    },
    {
        id: 'ingredients',
        order: 30,
        label: ( { recipe } ) => 'howto' === recipe.type ? __wprm( 'Materials' ) : __wprm( 'Ingredients' ),
        placement: 'always',
        // Every recipe has them: not a section to switch off.
        fixed: true,
        hasContent: ( recipe ) => 0 < namedRows( recipe.ingredients_flat, 'ingredient' ).length,
        count: ( recipe ) => namedRows( recipe.ingredients_flat, 'ingredient' ).length,
        modes: modesFor( 'ingredients', ( { recipe } ) => getIngredientModes( { type: recipe.type, ingredients: recipe.ingredients_flat, linkType: recipe.ingredient_links_type } ) ),
        tools: ( context ) => toolsFromModes( 'ingredients' )( context ).concat( [
            // Not a view: the connector button between unit and name ("de" in "1 dente de
            // alho"). Starts on where the site's setting says so; a row whose unit already
            // has a connector shows it either way (fields/FieldIngredient.js).
            { id: 'ingredients.connector', label: __wprm( 'Connector between unit and name' ), view: false, default: getConnectorDefault(), available: hasConnectorApi(), hasContent: () => false },
        ] ),
        render: ( { recipe, props, config, view, blocks, tools, openRow, separateFields } ) => (
            <RecipeIngredients
                blocks={ blocks }
                view={ view }
                separateFields={ separateFields }
                connectorControl={ !! ( tools[ 'ingredients.connector' ] && tools[ 'ingredients.connector' ].visible ) }
                rowViews={ {
                    links: !! ( tools[ 'ingredients.ingredient-links' ] && tools[ 'ingredients.ingredient-links' ].visible ),
                    products: !! ( tools[ 'ingredients.products' ] && tools[ 'ingredients.products' ].visible ),
                } }
                onOpenView={ openRow }
                type={ recipe.type }
                language={ recipe.language || (
                    ! recipe.id && 'public' !== config.settings.post_type_structure && config.modal.multilingual
                        ? config.modal.multilingual.current || config.modal.multilingual.default
                        : false
                ) }
                ingredients={ recipe.ingredients_flat }
                instructions={ recipe.instructions_flat }
                linkType={ recipe.ingredient_links_type }
                system={ recipe.unit_system }
                onRecipeChange={ props.onRecipeChange }
                openSecondaryModal={ props.openSecondaryModal }
                setUids={ props.setUids }
            />
        ),
    },
    {
        id: 'equipment',
        order: 20,
        label: __wprm( 'Equipment' ),
        placement: 'always',
        hasContent: usesContent( 'equipment' ),
        count: ( recipe ) => namedRows( recipe.equipment ).length,
        modes: modesFor( 'equipment', ( { recipe } ) => getEquipmentModes( { equipment: recipe.equipment } ) ),
        tools: toolsFromModes( 'equipment' ),
        render: ( { recipe, props, view, blocks, tools, openRow, separateFields } ) => (
            <RecipeEquipment
                blocks={ blocks }
                view={ view }
                separateFields={ separateFields }
                rowViews={ {
                    affiliate: !! ( tools[ 'equipment.equipment-affiliate' ] && tools[ 'equipment.equipment-affiliate' ].visible ),
                    products: !! ( tools[ 'equipment.products' ] && tools[ 'equipment.products' ].visible ),
                } }
                onOpenView={ openRow }
                type={ recipe.type }
                equipment={ recipe.equipment }
                onRecipeChange={ props.onRecipeChange }
                openSecondaryModal={ props.openSecondaryModal }
            />
        ),
    },
    {
        id: 'instructions',
        order: 40,
        label: __wprm( 'Instructions' ),
        placement: 'always',
        fixed: true,
        hasContent: ( recipe ) => ( recipe.instructions_flat || [] ).some( ( row ) => row && 'group' !== row.type && String( row.text || '' ).replace( /<[^>]*>/g, '' ).trim() ),
        count: countSteps,
        // What a step uses is on a line under its text and inline ingredients are typed with
        // "@", so these are settings and Instructions has no views (plan section 20, item 23).
        tools: ( { config, recipe } ) => [
            { id: 'instructions.step-media', label: __wprm( 'Step photos and videos' ), view: false, default: true },
            {
                id: 'instructions.metadata',
                label: __wprm( 'Step name' ),
                view: false,
                default: true,
                available: 'ignore' !== config.settings.metadata_instruction_name && 'other' !== recipe.type,
            },
            { id: 'instructions.associated-ingredients', label: __wprm( 'Associated ingredients' ), view: false, default: true },
            { id: 'instructions.associated-equipment', label: __wprm( 'Associated equipment' ), view: false, default: true },
        ],
        // After enough progress, until the recipe has an inline ingredient or the tip is dismissed.
        tips: [
            {
                id: 'instructions.inline-ingredients',
                when: ( data ) => 3 <= namedRows( data.ingredients_flat, 'ingredient' ).length && 3 <= countSteps( data ) && ! hasContent( data, 'instructions.inline-ingredients' ),
                text: __wprm( 'Type @ in a step to add an ingredient with its amount. It then follows the servings.' ),
            },
        ],
        render: ( { recipe, props, view, tools, hasVideo } ) => (
            <RecipeInstructions
                view={ view }
                stepMedia={ !! ( tools[ 'instructions.step-media' ] && tools[ 'instructions.step-media' ].visible ) }
                stepIngredients={ !! ( tools[ 'instructions.associated-ingredients' ] && tools[ 'instructions.associated-ingredients' ].visible ) }
                stepEquipment={ !! ( tools[ 'instructions.associated-equipment' ] && tools[ 'instructions.associated-equipment' ].visible ) }
                stepNames={ !! ( tools[ 'instructions.metadata' ] && tools[ 'instructions.metadata' ].visible ) }
                type={ recipe.type }
                ingredients={ recipe.ingredients_flat }
                equipment={ recipe.equipment }
                instructions={ recipe.instructions_flat }
                onRecipeChange={ props.onRecipeChange }
                allowVideo={ hasVideo && 'other' !== recipe.type }
                openSecondaryModal={ props.openSecondaryModal }
                setUids={ props.setUids }
            />
        ),
    },
    {
        id: 'nutrition',
        order: 70,
        label: __wprm( 'Nutrition' ),
        headerActions: ( { recipe, props, onNutritionBaselineChange } ) => (
            <NutritionHeaderActions
                recipe={ recipe }
                onRecipeChange={ props.onRecipeChange }
                openSecondaryModal={ props.openSecondaryModal }
                // The calculated facts are right for the recipe as it is after them.
                onCalculated={ ( updated ) => onNutritionBaselineChange( getNutritionState( updated || recipe ) ) }
            />
        ),
        placement: 'always',
        // Only for food recipes.
        when: ( { recipe } ) => 'howto' !== recipe.type,
        hasContent: usesContent( 'nutrition' ),
        render: ( { recipe, props, nutritionBaseline, onNutritionBaselineChange, dismissed, dismiss, mentionUpgrades } ) => (
            <RecipeNutrition
                baseline={ nutritionBaseline }
                onBaselineChange={ onNutritionBaselineChange }
                nutrition={ recipe.nutrition }
                servingsNutrition={ recipe.servings_nutrition }
                servings={{
                    amount: recipe.servings,
                    unit: recipe.servings_unit,
                    unit_plural: recipe.servings_unit_plural,
                }}
                ingredients={ recipe.ingredients_flat }
                recipe={ recipe }
                onRecipeChange={ props.onRecipeChange }
                openSecondaryModal={ props.openSecondaryModal }
                premiumLine={ false !== mentionUpgrades && ! dismissed.includes( 'upsell-nutrition' ) }
                onHidePremiumLine={ () => dismiss( 'upsell-nutrition' ) }
            />
        ),
    },
    {
        id: 'categories',
        order: 60,
        label: __wprm( 'Categories' ),
        headerActions: ( { recipe, props } ) => (
            <CategoriesHeaderActions
                recipe={ recipe }
                onRecipeChange={ props.onRecipeChange }
                openSecondaryModal={ props.openSecondaryModal }
            />
        ),
        placement: 'always',
        hasContent: ( recipe ) => Object.values( recipe.tags || {} ).some( ( terms ) => terms && 0 < terms.length ),
        render: ( { recipe, props } ) => (
            <RecipeCategories
                tags={ recipe.tags }
                recipe={ recipe }
                onRecipeChange={ props.onRecipeChange }
                openSecondaryModal={ props.openSecondaryModal }
            />
        ),
    },
    {
        id: 'notes',
        headerActions: ( { recipe, props } ) => <NotesHeaderActions openSecondaryModal={ props.openSecondaryModal } recipeType={ recipe.type } />,
        order: 50,
        label: __wprm( 'Notes' ),
        placement: 'always',
        hasContent: ( recipe ) => !! String( recipe.notes || '' ).replace( /<[^>]*>/g, '' ).trim(),
        render: ( { recipe, props } ) => (
            <RecipeNotes
                notes={ recipe.notes }
                recipeType={ recipe.type }
                onRecipeChange={ props.onRecipeChange }
                openSecondaryModal={ props.openSecondaryModal }
            />
        ),
    },
    {
        id: 'custom-fields',
        headerActions: () => <CustomFieldsHeaderActions />,
        order: 80,
        label: __wprm( 'Custom fields' ),
        placement: 'always',
        // Only when Premium defines at least one custom field.
        when: ( { config } ) => !! (
            config.modal.custom_fields
            && config.modal.custom_fields.fields
            && 0 < Object.keys( config.modal.custom_fields.fields ).length
        ),
        hasContent: usesContent( 'custom-fields' ),
        // How many of the fields this recipe fills in. Not "2 of 6": the fields are optional.
        count: ( recipe ) => countFilled( recipe.custom_fields ),
        render: ( { recipe, props } ) => (
            <RecipeCustomFields
                fields={ recipe.custom_fields }
                openSecondaryModal={ props.openSecondaryModal }
                onFieldChange={( field, value, changeOptions = {} ) => {
                    props.onRecipeChange((current) => ({
                        custom_fields: {
                            ...( current.custom_fields || {} ),
                            [ field ]: value,
                        },
                    }), {
                        historyMode: changeOptions.historyMode ? changeOptions.historyMode : 'debounced',
                        historyBoundary: !! changeOptions.historyBoundary,
                        historyKey: `custom_fields:${ field }`,
                    });
                }}
            />
        ),
    },
    {
        id: 'postType',
        order: 90,
        label: __wprm( 'Post settings' ),
        placement: 'always',
        when: ( { config } ) => 'public' === config.settings.post_type_structure
            || 'manual' === config.settings.recipe_use_author
            || ( config.modal.multilingual && 'polylang' === config.modal.multilingual.plugin ),
        hasContent: usesContent( 'postType' ),
        render: ( { recipe, props } ) => (
            <RecipePostType
                slug={ recipe.slug }
                post_status={ recipe.post_status }
                date={ recipe.date }
                post_password={ recipe.post_password }
                post_author={ recipe.post_author }
                language={ recipe.language }
                onRecipeChange={ props.onRecipeChange }
            />
        ),
    },
];
