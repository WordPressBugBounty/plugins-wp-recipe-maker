import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { __wprm } from 'Shared/Translations';
import Api from 'Shared/Api';
import { confirmDialog } from 'Modal/general/Dialog';

import { rememberSiteDefaults } from '../../config/site-defaults';
import usePreferences from '../../config/usePreferences';
import {
    resetPreferences,
    setItemPreference,
    showEverythingPreferences,
    updatePreferences,
} from '../../config/preferences';
import { getSiteDefaultsFromPreferences, resolveItem } from '../../config/resolve';
import { getSectionElementId } from '../registry/aliases';
import { createLatches, getSectionGroups, isLatched, latch, unlatch } from './membership';

// Parts of the editor itself that Editor preferences can switch off (plan section 20, items
// 24, 35 and 37). Stored with the tools, so "Show everything", the site default and a reset
// cover them. No recipe data is behind them, so they never show because a recipe uses them.
export const EDITOR_SWITCHES = [ 'shell.toolbar', 'shell.quick-entry', 'shell.preview', 'shell.history', 'shell.checks', 'shell.rail', 'shell.upgrades' ];

const EMPTY_ARRAY = [];

// PHP sends empty maps as [].
export const normalizeSiteDefaults = ( defaults ) => {
    const map = ( value ) => value && 'object' === typeof value && ! Array.isArray( value ) ? value : {};

    return {
        ...defaults,
        sections: map( defaults.sections ),
        tools: map( defaults.tools ),
        fields: map( defaults.fields ),
    };
};

/**
 * Editor preferences, site defaults, session latches, resolved section/tool/field visibility,
 * section views, and stable memoized per-section metadata (docs/plans/archive/20.0.0-recipe-modal.md).
 *
 * @param {Object}   options
 * @param {Object}   options.config          Modal config.
 * @param {Object}   options.contentContext  { userId, defaultLanguage }.
 * @param {Object}   options.registry        Current recipe registry.
 * @param {Object}   options.registryRef     Ref to the current recipe registry.
 * @param {Object}   options.snapshot        Debounced recipe snapshot.
 * @param {Object}   options.propsRef        Ref to latest Shell props.
 * @param {boolean}  options.preferencesOpen Whether the preferences panel is open.
 * @param {boolean}  options.historyEnabled  Whether site-level history is enabled.
 * @param {Function} options.setNotice       Show a shell notice.
 * @return {Object} Preference state, derived metadata, and stable handlers.
 */
const useEditorPreferences = ( {
    config,
    contentContext,
    registry,
    registryRef,
    snapshot,
    propsRef,
    preferencesOpen,
    historyEnabled,
    setNotice,
} ) => {
    const preferences = usePreferences();
    const [ siteDefaults, setSiteDefaults ] = useState( config.siteDefaults );
    const sources = useMemo( () => ( { preferences, siteDefaults } ), [ preferences, siteDefaults ] );
    const sourcesRef = useRef( sources );
    sourcesRef.current = sources;

    const sectionHasContent = useCallback(
        ( section, data ) => !! section.hasContent( data, { contentContext, config } ),
        [ contentContext, config ]
    );

    // What the recipe uses, per section, tool and field. Computed once per snapshot: these
    // rules scan the recipe, and typing must not run them on every render (risk 1).
    const contentFlags = useMemo( () => {
        const flags = { sections: {}, tools: {}, fields: {}, counts: {} };

        registry.sections.forEach( ( section ) => {
            flags.sections[ section.id ] = sectionHasContent( section, snapshot );
            flags.counts[ section.id ] = section.count ? section.count( snapshot ) : undefined;
            section.tools.forEach( ( tool ) => {
                flags.tools[ tool.id ] = !! tool.hasContent( snapshot );
            } );
            section.fields.forEach( ( field ) => {
                flags.fields[ field.id ] = !! field.hasContent( snapshot );
            } );
        } );

        return flags;
    }, [ registry, snapshot, sectionHasContent ] );

    // Session latches: what had content or was added stays where it is.
    const [ latches, setLatches ] = useState( createLatches );
    useEffect( () => {
        setLatches( ( current ) => {
            const ids = ( map ) => Object.keys( map ).filter( ( id ) => map[ id ] );
            let next = latch( current, 'section', ids( contentFlags.sections ) );
            next = latch( next, 'tool', ids( contentFlags.tools ) );
            next = latch( next, 'field', ids( contentFlags.fields ) );
            return next;
        } );
    }, [ contentFlags ] );

    const latchTarget = useCallback( ( section, resolvedTarget ) => {
        setLatches( ( current ) => {
            let next = latch( current, 'section', [ section.id ] );
            const fieldId = resolvedTarget.field ? `${ section.id }.${ resolvedTarget.field }` : null;

            if ( fieldId && section.fields.some( ( field ) => field.id === fieldId ) ) {
                next = latch( next, 'field', [ fieldId ] );
            }
            // So does a tool it names, like step photos that were switched off.
            if ( resolvedTarget.tool && section.tools.some( ( tool ) => tool.id === resolvedTarget.tool ) ) {
                next = latch( next, 'tool', [ resolvedTarget.tool ] );
            }
            return next;
        } );
    }, [] );

    const editorSwitch = ( id ) => !! resolveItem( 'tool', id, { builtIn: true }, sources ).configured.value;

    const toolbarShown = editorSwitch( 'shell.toolbar' );
    const separateFields = ! editorSwitch( 'shell.quick-entry' );
    const previewShown = editorSwitch( 'shell.preview' );
    const historyChosen = editorSwitch( 'shell.history' );
    const historyShown = !! historyEnabled && historyChosen;
    const checksShown = editorSwitch( 'shell.checks' );
    const railShown = editorSwitch( 'shell.rail' );
    const upgradesShown = editorSwitch( 'shell.upgrades' );

    const resolved = useMemo( () => {
        const result = { sections: {}, tools: {}, fields: {} };

        registry.sections.forEach( ( section ) => {
            result.sections[ section.id ] = resolveItem( 'section', section.id, {
                builtIn: section.placement,
                fixed: section.fixed,
                hasContent: contentFlags.sections[ section.id ],
                revealed: isLatched( latches, 'section', section.id ),
            }, sources );

            section.tools.forEach( ( tool ) => {
                result.tools[ tool.id ] = resolveItem( 'tool', tool.id, {
                    builtIn: tool.default,
                    available: tool.available,
                    hasContent: contentFlags.tools[ tool.id ],
                    revealed: isLatched( latches, 'tool', tool.id ),
                }, sources );
            } );

            section.fields.forEach( ( field ) => {
                result.fields[ field.id ] = resolveItem( 'field', field.id, {
                    builtIn: field.default,
                    available: field.available,
                    hasContent: contentFlags.fields[ field.id ],
                    revealed: isLatched( latches, 'field', field.id ),
                }, sources );
            } );
        } );

        return result;
    }, [ registry, contentFlags, latches, sources ] );

    const groups = useMemo( () => getSectionGroups( registry.sections, ( section ) => resolved.sections[ section.id ] ), [ registry, resolved ] );

    // Precompute per-section views, tools and fields once per registry/resolved change so
    // memoized Section components keep stable references across scroll and UI toggles.
    const sectionMeta = useMemo( () => {
        const meta = {};

        registry.sections.forEach( ( section ) => {
            const views = section.views.filter( ( view ) => ! view.tool || ( resolved.tools[ view.tool ] && resolved.tools[ view.tool ].effective.visible ) );
            const toolsList = section.tools
                .filter( ( tool ) => resolved.tools[ tool.id ] && resolved.tools[ tool.id ].available )
                .map( ( tool ) => ( {
                    id: tool.id,
                    label: tool.label,
                    view: tool.view,
                    configured: resolved.tools[ tool.id ].configured.value,
                    visible: resolved.tools[ tool.id ].effective.visible,
                    reason: resolved.tools[ tool.id ].effective.reason,
                } ) );
            const toolsMap = {};
            toolsList.forEach( ( tool ) => {
                toolsMap[ tool.id ] = tool;
            } );

            const fieldsMap = {};
            section.fields.forEach( ( field ) => {
                const fieldResolution = resolved.fields[ field.id ];
                fieldsMap[ field.id ] = {
                    available: fieldResolution.available,
                    visible: fieldResolution.effective.visible,
                    reason: fieldResolution.effective.reason,
                };
            } );

            meta[ section.id ] = { views, toolsList, toolsMap, fieldsMap };
        } );

        return meta;
    }, [ registry, resolved ] );

    // Views: the choice made while this recipe is open, else the plain view. Every recipe
    // opens on the plain view, so nothing is remembered between opens.
    const [ chosenViews, setChosenViews ] = useState( {} );
    const getView = ( section ) => {
        const chosen = Object.prototype.hasOwnProperty.call( chosenViews, section.id ) ? chosenViews[ section.id ] : 'edit';
        const views = sectionMeta[ section.id ] ? sectionMeta[ section.id ].views : section.views;
        return views.some( ( view ) => view.id === chosen ) ? chosen : 'edit';
    };

    const changeView = useCallback( ( sectionId, viewId ) => propsRef.current.applyPendingEdits().then( () => {
        setChosenViews( ( current ) => ( { ...current, [ sectionId ]: viewId } ) );
    } ), [ propsRef ] );

    // A view opened from a row's mark shows that row: its views mark their rows with
    // data-row-uid. The view renders after this, so look for the row for a few frames.
    const openViewAtRow = useCallback( ( sectionId, viewId, uid ) => changeView( sectionId, viewId ).then( () => {
        let tries = 0;
        const find = () => {
            const section = document.getElementById( getSectionElementId( sectionId ) );
            const row = section ? section.querySelector( `[data-row-uid="${ uid }"]` ) : null;

            if ( ! row ) {
                if ( 30 > ++tries ) {
                    window.requestAnimationFrame( find );
                }
                return;
            }

            row.scrollIntoView( { block: 'nearest' } );
            // A row without a field of its own takes the focus itself, when it can.
            const field = row.querySelector( 'input:not([disabled]), [contenteditable="true"], select, button' )
                || ( row.hasAttribute( 'tabindex' ) ? row : null );
            if ( field ) {
                field.focus( { preventScroll: true } );
            }
            row.classList.add( 'wprm-recipe-editor-row-target' );
            window.setTimeout( () => row.classList.remove( 'wprm-recipe-editor-row-target' ), 1600 );
        };

        window.requestAnimationFrame( find );
    } ), [ changeView ] );

    // Actions on sections, tools and fields.
    const setPlacement = useCallback( ( sectionId, value ) => {
        const section = registryRef.current.sections.find( ( candidate ) => candidate.id === sectionId );
        const leaves = 'optional' === value && section && ! sectionHasContent( section, propsRef.current.recipe );

        // Fields of a section that leaves publish what was typed first.
        ( leaves ? propsRef.current.applyPendingEdits() : Promise.resolve() ).then( () => {
            setItemPreference( 'section', sectionId, value );
            if ( leaves ) {
                setLatches( ( current ) => unlatch( current, 'section', sectionId ) );
            }
        } );
    }, [ registryRef, propsRef, sectionHasContent ] );

    const toggleTool = useCallback( ( toolId, on ) => {
        const owner = registryRef.current.sections.find( ( section ) => section.tools.some( ( tool ) => tool.id === toolId ) );
        const tool = owner ? owner.tools.find( ( candidate ) => candidate.id === toolId ) : null;
        const hides = ! on && tool && ! tool.hasContent( propsRef.current.recipe );

        ( hides ? propsRef.current.applyPendingEdits() : Promise.resolve() ).then( () => {
            setItemPreference( 'tool', toolId, on );
            if ( hides ) {
                setLatches( ( current ) => unlatch( current, 'tool', toolId ) );
            }
        } );
    }, [ registryRef, propsRef ] );

    const setField = useCallback( ( fieldId, value ) => {
        const owner = registryRef.current.sections.find( ( section ) => section.fields.some( ( field ) => field.id === fieldId ) );
        const field = owner ? owner.fields.find( ( candidate ) => candidate.id === fieldId ) : null;
        const hides = 'used' === value && field && ! field.hasContent( propsRef.current.recipe );

        ( hides ? propsRef.current.applyPendingEdits() : Promise.resolve() ).then( () => {
            setItemPreference( 'field', fieldId, value );
            if ( hides ) {
                setLatches( ( current ) => unlatch( current, 'field', fieldId ) );
            }
        } );
    }, [ registryRef, propsRef ] );

    // Reset: back to the site default, keeping only what the recipe uses.
    const reset = useCallback( () => {
        propsRef.current.applyPendingEdits().then( () => {
            resetPreferences();
            setLatches( () => {
                const sections = registryRef.current.sections;
                const currentRecipe = propsRef.current.recipe;
                let next = latch( createLatches(), 'section', sections.filter( ( section ) => sectionHasContent( section, currentRecipe ) ).map( ( section ) => section.id ) );
                sections.forEach( ( section ) => {
                    next = latch( next, 'tool', section.tools.filter( ( tool ) => tool.hasContent( currentRecipe ) ).map( ( tool ) => tool.id ) );
                    next = latch( next, 'field', section.fields.filter( ( field ) => field.hasContent( currentRecipe ) ).map( ( field ) => field.id ) );
                } );
                return next;
            } );
        } );
    }, [ registryRef, propsRef, sectionHasContent ] );

    const saveSiteDefault = useCallback( () => {
        confirmDialog( {
            title: __wprm( 'Use as site default?' ),
            message: __wprm( 'Users who haven\'t changed these settings themselves will see the editor like this. Their own choices stay.' ),
            confirmLabel: __wprm( 'Use as site default' ),
        } ).then( ( confirmed ) => {
            if ( ! confirmed ) {
                return;
            }

            const items = [];
            registryRef.current.sections.forEach( ( section ) => {
                items.push( { kind: 'section', id: section.id, builtIn: section.placement, fixed: section.fixed } );
                section.tools.filter( ( tool ) => tool.available ).forEach( ( tool ) => items.push( { kind: 'tool', id: tool.id, builtIn: tool.default } ) );
                section.fields.filter( ( field ) => field.available ).forEach( ( field ) => items.push( { kind: 'field', id: field.id, builtIn: field.default } ) );
            } );
            EDITOR_SWITCHES.forEach( ( id ) => items.push( { kind: 'tool', id, builtIn: true } ) );

            Api.modal.saveSiteDefaults( getSiteDefaultsFromPreferences( items, sourcesRef.current ) ).then( ( saved ) => {
                if ( saved ) {
                    rememberSiteDefaults( saved );
                    setSiteDefaults( normalizeSiteDefaults( saved ) );
                    setNotice( { message: __wprm( 'Saved as the site default.' ), type: 'success' } );
                } else {
                    setNotice( { message: __wprm( 'The site default could not be saved.' ), type: 'error' } );
                }
            } );
        } );
    }, [ registryRef, setNotice ] );

    const clearSiteDefault = useCallback( () => {
        confirmDialog( {
            title: __wprm( 'Clear the site default?' ),
            message: __wprm( 'Users who haven\'t changed these settings themselves will see the built-in defaults.' ),
            confirmLabel: __wprm( 'Clear' ),
            destructive: true,
        } ).then( ( confirmed ) => {
            if ( ! confirmed ) {
                return;
            }

            Api.modal.clearSiteDefaults().then( ( cleared ) => {
                if ( cleared ) {
                    rememberSiteDefaults( cleared );
                    setSiteDefaults( normalizeSiteDefaults( cleared ) );
                }
            } );
        } );
    }, [] );

    const dismiss = useCallback( ( id ) => {
        updatePreferences( ( current ) => ( { ...current, dismissed: [ ...new Set( [ ...( current.dismissed || [] ), id ] ) ] } ) );
    }, [] );

    const dismissTip = useCallback( ( tipId ) => {
        updatePreferences( ( current ) => ( { ...current, dismissed: [ ...( current.dismissed || [] ), `tip-${ tipId }` ] } ) );
    }, [] );

    const showEverything = useCallback( () => {
        propsRef.current.applyPendingEdits().then( showEverythingPreferences );
    }, [ propsRef ] );

    const toggleEditor = useCallback( ( key, on ) => {
        setItemPreference( 'tool', `shell.${ key }`, on );
    }, [] );

    const setSeparateFields = useCallback( ( on ) => {
        setItemPreference( 'tool', 'shell.quick-entry', ! on );
    }, [] );

    // Only built while the panel is open.
    const preferencesItems = useMemo( () => ( preferencesOpen ? registry.sections.map( ( section ) => ( {
        id: section.id,
        label: section.label,
        fixed: section.fixed,
        placement: resolved.sections[ section.id ].configured,
        hasContent: contentFlags.sections[ section.id ],
        tools: section.tools.filter( ( tool ) => tool.available ).map( ( tool ) => ( {
            id: tool.id,
            label: tool.label,
            // The tab's plain name: what it shows can hold a count.
            viewLabel: tool.viewName || ( 'string' === typeof tool.viewLabel ? tool.viewLabel : tool.toolLabel ),
            view: !! tool.view,
            value: resolved.tools[ tool.id ].configured.value,
            hasContent: contentFlags.tools[ tool.id ],
        } ) ),
        fields: section.fields.filter( ( field ) => resolved.fields[ field.id ].available ).map( ( field ) => ( {
            id: field.id,
            label: field.label,
            value: resolved.fields[ field.id ].configured.value,
            hasContent: contentFlags.fields[ field.id ],
        } ) ),
    } ) ) : EMPTY_ARRAY ), [ preferencesOpen, registry, resolved, contentFlags ] );

    const dismissed = Array.isArray( preferences.dismissed ) ? preferences.dismissed : EMPTY_ARRAY;
    const siteDefaultSet = !! ( siteDefaults && siteDefaults.source );

    return {
        preferences,
        dismissed,
        contentFlags,
        latches,
        latchTarget,
        resolved,
        groups,
        sectionMeta,
        toolbarShown,
        separateFields,
        previewShown,
        historyChosen,
        historyShown,
        checksShown,
        railShown,
        upgradesShown,
        getView,
        changeView,
        openViewAtRow,
        setPlacement,
        toggleTool,
        setField,
        reset,
        saveSiteDefault,
        clearSiteDefault,
        dismiss,
        dismissTip,
        showEverything,
        toggleEditor,
        setSeparateFields,
        preferencesItems,
        siteDefaultSet,
    };
};

export default useEditorPreferences;
