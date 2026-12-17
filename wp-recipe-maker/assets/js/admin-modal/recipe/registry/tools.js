/**
 * Tools of the Ingredients and Equipment sections, from their legacy mode filters.
 *
 * Both sections still build a `modes` object with Free's upgrade placeholders and run it
 * through modalRecipeIngredients / modalRecipeEquipment, so Premium 10.9.x keeps merging
 * its blocks into the known keys. This module turns the filtered result into tools:
 *
 * - The plain view ("edit") is always there and is not a tool.
 * - A known paid mode is an owned tool only when the site owns its plan and the block is a
 *   real component. Premium registers Products on every Premium site, so the block alone
 *   doesn't prove the plan is owned. Otherwise the mode becomes an upgrade entry.
 * - Unknown modes come from add-ons and become tools that are on by default.
 */

/**
 * Plan needed per known paid mode.
 */
export const MODE_TIERS = {
    'ingredient-links': 'premium',
    'equipment-affiliate': 'premium',
    'unit-conversion': 'pro',
    products: 'elite',
};

/**
 * Split filtered modes into views and upgrade entries.
 *
 * @param {string}   sectionId     'ingredients' or 'equipment'.
 * @param {Object}   modes         Filtered modes, keyed by mode id, each { label, block, ... }.
 * @param {Object}   options
 * @param {Object}   options.addons        Owned plans, as wprm_admin.addons.
 * @param {Function} options.isPlaceholder Whether a block is an upgrade placeholder.
 * @param {Object}   options.toolLabels    Names for tools whose view label changes, like
 *                                         "Products (3/9)", keyed by mode id.
 * @return {Object} { views: [ { id, mode, tool } ], upgrades: [ { id, tier, label } ] }, views
 *                  in the filter's order with the plain view first. `tool` is null for the
 *                  plain view, otherwise { id, label, default: true, requires }.
 */
export const getModeTools = ( sectionId, modes, { addons = {}, isPlaceholder = () => false, toolLabels = {} } = {} ) => {
    const views = [];
    const upgrades = [];

    Object.keys( modes || {} ).forEach( ( modeId ) => {
        const mode = modes[ modeId ];

        if ( ! mode ) {
            return;
        }

        if ( 'edit' === modeId ) {
            views.unshift( { id: 'edit', mode, tool: null } );
            return;
        }

        const tier = MODE_TIERS.hasOwnProperty( modeId ) ? MODE_TIERS[ modeId ] : null;
        const hasRealBlock = !! mode.block && ! isPlaceholder( mode.block );
        const owned = hasRealBlock && ( ! tier || true === addons[ tier ] );

        if ( owned ) {
            views.push( {
                id: modeId,
                mode,
                tool: {
                    id: `${ sectionId }.${ modeId }`,
                    label: toolLabels[ modeId ] || mode.label,
                    default: true,
                    requires: tier,
                },
            } );
        } else if ( tier ) {
            upgrades.push( { id: `${ sectionId }.${ modeId }`, tier, label: toolLabels[ modeId ] || mode.label, mode } );
        }
    } );

    return { views, upgrades, order: Object.keys( modes || {} ) };
};

/** Merge registry blocks with legacy modes, retaining labels and enforcing plan ownership. */
export const mergeModeTools = ( sectionId, tools, modes, { addons = {}, isPlaceholder = () => false } = {} ) => {
    const byId = new Map();
    tools.forEach( ( tool ) => {
        if ( tool && tool.id ) { byId.set( tool.id, { ...byId.get( tool.id ), ...tool } ); }
    } );
    const blocks = {};
    const resolved = [];
    byId.forEach( ( tool ) => {
        if ( ! tool.block ) { resolved.push( tool ); return; }
        const modeId = tool.id.substring( sectionId.length + 1 );
        const tier = MODE_TIERS.hasOwnProperty( modeId ) ? MODE_TIERS[ modeId ] : null;
        if ( isPlaceholder( tool.block ) || ( tier && true !== addons[ tier ] ) ) { return; }
        const view = modes.views.find( ( entry ) => entry.id === modeId );
        const upgrade = modes.upgrades.find( ( entry ) => entry.id === tool.id );
        const mode = ( view && view.mode ) || ( upgrade && upgrade.mode ) || {};
        const registered = { label: mode.label, viewLabel: mode.viewLabel, labelClass: mode.labelClass, requires: tier, ...tool };
        resolved.push( registered );
        blocks[ modeId ] = { ...mode, label: registered.label, block: registered.block };
    } );
    // Promoting a placeholder keeps its original position among Free-owned views.
    // Unknown add-on ids keep their registration order after the built-in modes.
    const order = modes.order || [];
    const rank = ( tool ) => {
        const index = order.indexOf( tool.id.substring( sectionId.length + 1 ) );
        return 0 > index ? order.length : index;
    };
    resolved.sort( ( a, b ) => rank( a ) - rank( b ) );
    return {
        tools: resolved,
        blocks,
        upgrades: modes.upgrades.filter( ( entry ) => ! resolved.some( ( tool ) => tool.id === entry.id && tool.block && false !== tool.available ) ),
    };
};
