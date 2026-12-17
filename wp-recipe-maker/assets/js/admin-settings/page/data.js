/**
 * What the server gave the Settings page: wprm_settings (structure, settings, defaults) as
 * before, and wprm_settings_page (WPRM_Settings_Page::get_data()) for the rest.
 */
import { setTemplateNames } from '../model/values';

const settingsData = window.wprm_settings || { structure: [], settings: {}, defaults: {} };
const pageData = window.wprm_settings_page || {};

// Ids edited on their own page (Email Collection's form and list): kept out of the page's state.
export const HIDDEN = [ ...new Set( [ ...( pageData.hidden || [] ), ...( settingsData.hidden || [] ) ] ) ];

const withoutHidden = ( values ) => {
    const result = { ...values };
    HIDDEN.forEach( ( id ) => delete result[ id ] );
    return result;
};

export const STRUCTURE = settingsData.structure || [];
export const INITIAL_SETTINGS = withoutHidden( settingsData.settings || {} );
export const DEFAULTS = settingsData.defaults || {};
export const ADDONS = ( window.wprm_admin && window.wprm_admin.addons ) || { premium: false, pro: false, elite: false };
export const EDITION = pageData.edition || 'free';
export const LICENSE = pageData.license || { status: 'none', product: '' };
export const SECRETS = new Set( pageData.secrets || [] );
export const SET_BY_CODE = pageData.set_by_code || {};
export const ATTENTION = pageData.attention || [];
export const ROLES = pageData.roles || [];
export const EXPORT_EXCLUDED = new Set( pageData.export_excluded || [] );
export const PROOF_IDS = new Set( pageData.proof_ids || [] );
export const PREFERENCES = pageData.preferences || {};
export const SERVICES = pageData.services || {};
export const RECIPES = pageData.recipes || [];
export const INITIAL_HISTORY = pageData.history || [];
export const CATALOG = pageData.catalog || {};
export const SITE = pageData.site || { name: '', url: '', version: '' };
export const URLS = pageData.urls || {};
export const ENDPOINT = ( pageData.endpoints && pageData.endpoints.page ) || '';
// After a save: settings that change the rewrite rules, and the active page cache plugin (WPRM_Settings_Follow_Up).
export const FOLLOW_UP = { rewrite_ids: [], cache_plugin: '', ...( pageData.follow_up || {} ) };
// "Worth a look": checks on the saved settings and the ids dismissed on this site (WPRM_Settings_Checks).
export const CHECKS = { items: [], dismissed: [], ...( pageData.checks || {} ) };

// Template choices show the template's name (the dropdowns' own list), not its slug.
setTemplateNames( window.wprm_admin && window.wprm_admin.recipe_templates );
// The modern templates by slug, for the note under a template setting that holds another kind of template.
export const TEMPLATES = ( window.wprm_admin && window.wprm_admin.recipe_templates && window.wprm_admin.recipe_templates.modern ) || {};
// Settings with a page, user or category picker, and what their saved values point to (B2).
export const PICKERS = pageData.pickers || { kinds: {}, known: {} };
// Settings the author check takes unsaved values of (B3).
export const AUTHOR_CHECK_IDS = pageData.author_check_ids || [];

/**
 * Notices other parts of the plugin show on this page (location wprm_settings), like the
 * template fonts notice.
 *
 * @return {Array}
 */
export const getNotices = () => {
    const modal = window.wprm_admin_modal;
    if ( ! modal || ! Array.isArray( modal.notices ) ) {
        return [];
    }
    return modal.notices.filter( ( notice ) => Array.isArray( notice.location ) && notice.location.includes( 'wprm_settings' ) );
};
