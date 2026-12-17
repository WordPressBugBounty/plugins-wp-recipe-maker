import { settingsUrl } from 'Shared/SettingsLink';

/**
 * Checks whose fix is a setting, by their target: the setting it opens (the same as
 * WPRM_Seo_Checker::get_fix_urls()). Opened in a new tab, so the recipe is not lost.
 */
export const SETTINGS_TARGETS = {
    settings_metadata: 'metadata_only_show_for_first_recipe',
    settings_ratings: 'features_comment_ratings',
};

/**
 * Whether a check's target can be fixed here: always, unless its fix is a setting and the
 * current user cannot open the Settings page.
 *
 * @param {*} target A check's target.
 * @return {boolean}
 */
export const canFixTarget = ( target ) => ! ( 'string' === typeof target && target.startsWith( 'settings_' ) ) || !! settingsUrl( SETTINGS_TARGETS[ target ] || '' );
