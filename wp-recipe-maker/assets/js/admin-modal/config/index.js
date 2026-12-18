import React, { createContext, useContext } from 'react';

/**
 * Everything the modal needs from its surroundings, in one place.
 *
 * New modal code reads configuration through getModalConfig() or useModalConfig()
 * instead of the wprm_admin and wprm_admin_modal globals, so the editor can be hosted
 * outside wp-admin later without touching that code again.
 * See docs/plans/archive/20.0.0-recipe-modal.md, section 15.
 *
 * Built on every call because tests and integrations change the globals at runtime.
 *
 * @return {Object} Modal configuration.
 */
export const getModalConfig = () => {
    const admin = window.wprm_admin || {};
    const modal = window.wprm_admin_modal || {};

    const siteDefaults = modal.site_defaults && 'object' === typeof modal.site_defaults ? modal.site_defaults : {};
    const map = ( value ) => value && 'object' === typeof value && ! Array.isArray( value ) ? value : {};

    return {
        userId: parseInt( modal.user_id, 10 ) || 0,
        siteName: modal.site_name || '',
        settings: admin.settings || {},
        addons: admin.addons || {},
        endpoints: admin.endpoints || {},
        manageUrl: admin.manage_url || '',
        preferences: modal.preferences || {},
        // PHP sends empty maps as [].
        siteDefaults: {
            ...siteDefaults,
            sections: map( siteDefaults.sections ),
            tools: map( siteDefaults.tools ),
            fields: map( siteDefaults.fields ),
        },
        canManageSiteDefaults: !! modal.can_manage_site_defaults,
        // AI features need the Elite Bundle and the AI assistant setting on, like Shared/Button.
        aiAvailable: !! ( admin.addons && admin.addons.elite ) && ! ( admin.settings && false === admin.settings.ai_assistant_enabled ),
        modal,
    };
};

const ModalConfigContext = createContext( null );

/**
 * Provide the modal configuration to function components below it.
 *
 * @param {Object} props          Component props.
 * @param {Object} props.config   Optional configuration, defaults to getModalConfig().
 * @param {*}      props.children Children.
 */
export const ModalConfigProvider = ( props ) => (
    <ModalConfigContext.Provider value={ props.config || getModalConfig() }>
        { props.children }
    </ModalConfigContext.Provider>
);

/**
 * Get the modal configuration in a function component.
 *
 * @return {Object} Modal configuration.
 */
export const useModalConfig = () => useContext( ModalConfigContext ) || getModalConfig();
