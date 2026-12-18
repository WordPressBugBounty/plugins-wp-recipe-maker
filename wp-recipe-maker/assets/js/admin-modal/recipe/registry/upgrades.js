import { __wprm } from 'Shared/Translations';

/**
 * Paid features for the rail's upgrade line and the panel it opens
 * (docs/plans/archive/20.0.0-recipe-modal.md, section 4.3 and section 20, item 32).
 *
 * Paid features never show up as locked controls inside the sections. A site that doesn't
 * own a feature sees it listed in the panel instead, with a short explanation. Owned
 * features are tools or fields in their section and are not listed.
 */

export const UPGRADE_URL = 'https://bootstrapped.ventures/wp-recipe-maker/get-the-plugin/';

export const TIER_LABELS = {
    premium: 'Premium',
    pro: 'Pro',
    elite: 'Elite',
};

/**
 * Every paid feature the modal knows, in the order the group lists them.
 *
 * - modes: tool ids from the legacy mode filters (registry/tools.js); the entry shows when
 *          one of them is an upgrade entry there.
 * - when:  for features that aren't tools, whether the site lacks the feature.
 *
 * @return {Array} Entries as { id, label, tier, description, url, modes, when }.
 */
export const getUpgradeDefinitions = () => [
    {
        id: 'ingredient-links',
        label: __wprm( 'Ingredient links' ),
        tier: 'premium',
        description: __wprm( 'Link ingredients to a product or shop page, for example with affiliate links.' ),
        modes: [ 'ingredients.ingredient-links' ],
    },
    {
        id: 'equipment-affiliate',
        label: __wprm( 'Equipment links' ),
        tier: 'premium',
        description: __wprm( 'Add affiliate links, images and buttons to the equipment you use.' ),
        modes: [ 'equipment.equipment-affiliate' ],
    },
    {
        id: 'advanced-servings',
        label: __wprm( 'Baking pan' ),
        tier: 'premium',
        description: __wprm( 'Let readers scale a recipe to the size of their baking pan, round or rectangular.' ),
        when: ( { addons } ) => ! addons.premium,
    },
    {
        id: 'pin-image',
        label: __wprm( 'Pin image' ),
        tier: 'premium',
        description: __wprm( 'Use a different image for the Pin button than the recipe photo.' ),
        when: ( { addons, settings } ) => ! addons.premium && 'recipe_image' !== settings.pinterest_use_for_image,
    },

    {
        id: 'unit-conversion',
        label: __wprm( 'Unit conversion' ),
        tier: 'pro',
        description: __wprm( 'Let readers switch between US customary and metric amounts.' ),
        modes: [ 'ingredients.unit-conversion' ],
    },
    {
        id: 'custom-fields',
        label: __wprm( 'Custom fields' ),
        tier: 'pro',
        description: __wprm( 'Add your own fields to recipes, like a wine pairing or a difficulty level.' ),
        when: ( { addons } ) => ! addons.pro,
    },
    {
        id: 'nutrition-calculation',
        label: __wprm( 'Nutrition calculation' ),
        tier: 'pro',
        description: __wprm( 'Calculate nutrition facts from the ingredients instead of looking them up yourself.' ),
        when: ( { addons } ) => ! addons.pro,
    },
    {
        id: 'products',
        label: __wprm( 'Products' ),
        tier: 'elite',
        description: __wprm( 'Link ingredients and equipment to the products in your own WooCommerce shop.' ),
        modes: [ 'ingredients.products', 'equipment.products' ],
    },
    {
        id: 'ai-assistant',
        label: __wprm( 'AI assistant' ),
        tier: 'elite',
        description: __wprm( 'Import a recipe from any text and get tag suggestions with AI.' ),
        // Not listed when the site turned the AI assistant off.
        when: ( { addons, settings } ) => ! addons.elite && false !== settings.ai_assistant_enabled,
    },
].map( ( entry ) => ( { url: UPGRADE_URL, ...entry } ) );

/**
 * The upgrade entries to list for this site.
 *
 * @param {Object} context
 * @param {Array}  context.modeUpgrades Upgrade entries from registry/tools.js, as { id }.
 * @param {Object} context.addons       Owned plans, as wprm_admin.addons.
 * @param {Object} context.settings     Plugin settings.
 * @return {Array} Entries to list.
 */
export const getUpgrades = ( { modeUpgrades = [], addons = {}, settings = {} } ) => {
    const upgradeModes = modeUpgrades.map( ( upgrade ) => upgrade.id );

    return getUpgradeDefinitions().filter( ( entry ) => {
        if ( entry.modes ) {
            return entry.modes.some( ( mode ) => upgradeModes.includes( mode ) );
        }

        return entry.when( { addons, settings } );
    } );
};
