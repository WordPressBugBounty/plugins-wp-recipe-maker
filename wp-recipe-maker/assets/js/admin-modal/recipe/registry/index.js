import { __wprm } from 'Shared/Translations';
const { hooks } = WPRecipeMakerAdmin['wp-recipe-maker/dist/shared'];

import { hasContent } from './has-content';
import { getDefaultRecipeSections } from './sections';
import { getUpgrades } from './upgrades';
import { isUpgradeNotice } from '../../general/UpgradeNotice';
import { mergeModeTools } from './tools';

/**
 * The recipe editor's registry: sections with their tools and optional fields, and the
 * paid features to list in the upgrade group (docs/plans/archive/20.0.0-recipe-modal.md, section 16).
 *
 * Add-ons change the sections with the modalRecipeSections filter
 * ( sections, recipe, context ). Add-on sections without a placement are Always; their
 * tools and fields follow the same shape as the built-in ones.
 */

/**
 * Resolve a property that can be a value or a function of the context.
 *
 * @param {*}      value   Value or function.
 * @param {Object} context Registry context.
 * @return {*}
 */
export const resolveSectionValue = ( value, context ) => 'function' === typeof value ? value( context ) : value;

/**
 * Build the registry.
 *
 * @param {Object} context recipe, props, config and contentContext ({ userId, defaultLanguage }).
 * @return {Object} { sections, upgrades }, sections in display order, each with id, label,
 *                  placement, fixed, hasContent( recipe ), count, views, tools, fields, render.
 */
export const getRecipeRegistry = ( context ) => {
    const defaults = getDefaultRecipeSections();
    const coreRenderers = new Map( defaults.map( ( section ) => [
        section.id,
        { render: section.render, headerActions: section.headerActions },
    ] ) );
    const filtered = hooks.applyFilters( 'modalRecipeSections', defaults, context.recipe, context );
    const candidates = Array.isArray( filtered ) ? filtered : [];

    const sections = candidates
        .map( ( section, index ) => ( { section, index } ) )
        .filter( ( { section } ) => section
            && section.id
            && 'function' === typeof section.render
            && ( 'function' !== typeof section.when || section.when( context ) )
        )
        .sort( ( a, b ) => ( ( a.section.order || 0 ) - ( b.section.order || 0 ) ) || ( a.index - b.index ) )
        .map( ( { section } ) => section );

    // Views from the legacy mode filters come first: tools are derived from them.
    const modes = {};
    sections.forEach( ( section ) => {
        if ( 'function' === typeof section.modes ) {
            modes[ section.id ] = section.modes( context );
        }
    } );

    const registryContext = { ...context, modes };
    const modeUpgrades = [];
    const registeredSections = sections.map( ( section ) => {
        const sectionModes = modes[ section.id ];
        const merged = mergeModeTools( section.id, resolveSectionValue( section.tools, registryContext ) || [], sectionModes || { views: [], upgrades: [] }, {
            addons: context.config.addons || {},
            isPlaceholder: isUpgradeNotice,
        } );
        modeUpgrades.push( ...merged.upgrades );
        const tools = merged.tools.map( ( tool ) => ( {
            view: true,
            default: true,
            requires: null,
            available: true,
            hasContent: ( recipe ) => hasContent( recipe, tool.id, context.contentContext ),
            ...tool,
        } ) );
        const fields = ( resolveSectionValue( section.fields, registryContext ) || [] ).map( ( field ) => ( {
            default: 'used',
            requires: null,
            available: true,
            hasContent: ( recipe ) => hasContent( recipe, field.id, context.contentContext ),
            ...field,
        } ) );

        // The plain view first, then one view per tool with a view. A tab sits under the
        // section's name, so it can use a shorter viewLabel than the tool's menu label.
        const plainView = sectionModes && sectionModes.views.length && ! sectionModes.views[ 0 ].tool ? sectionModes.views[ 0 ].mode : null;
        const views = [ { id: 'edit', label: plainView ? ( plainView.viewLabel || plainView.label ) : __wprm( 'Edit' ), tool: null } ]
            .concat( tools.filter( ( tool ) => tool.view ).map( ( tool ) => ( {
                id: tool.id.substring( tool.id.indexOf( '.' ) + 1 ),
                label: tool.viewLabel || tool.label,
                labelClass: tool.labelClass,
                help: tool.help,
                tool: tool.id,
            } ) ) );

        const core = coreRenderers.get( section.id );
        const usesCoreRender = !! core && core.render === section.render && core.headerActions === section.headerActions;

        return {
            placement: 'always',
            fixed: false,
            hasContent: () => false,
            ...section,
            usesCoreRender,
            label: resolveSectionValue( section.label, registryContext ),
            tools,
            fields,
            views,
            render: ( renderContext ) => section.render( { ...renderContext, blocks: merged.blocks } ),
        };
    } );
    return {
        sections: registeredSections,
        upgrades: getUpgrades( {
            modeUpgrades,
            addons: context.config.addons || {},
            settings: context.config.settings || {},
        } ),
    };
};
