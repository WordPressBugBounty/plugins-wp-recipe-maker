/**
 * The site default of the recipe editor, shared by every editor opened on this page.
 *
 * The page localizes it once (wprm_admin_modal.site_defaults). After an admin saves or clears
 * it, the next editor on the same page must use the new value without a reload, so the
 * localized copy is replaced too; getModalConfig() reads it on every call.
 */

/**
 * Remember a site default the server returned.
 *
 * @param {Object} defaults { sections, tools, fields, modified, source }.
 */
export const rememberSiteDefaults = ( defaults ) => {
    if ( window.wprm_admin_modal && defaults && 'object' === typeof defaults ) {
        window.wprm_admin_modal.site_defaults = defaults;
    }
};
