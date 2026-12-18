/**
 * Links into the Settings page from the rest of the plugin's admin
 * (docs/plans/archive/20.0.0-settings-page.md, section 11.10). The address is built here only, from
 * wprm_admin.settings_url (WPRM_Settings_Page::localize_admin()), which is empty for someone who
 * cannot open the Settings page: they get the text without a link.
 *
 * The Settings page opens the chapter of a setting id and marks its row; it also takes a chapter
 * slug or "chapter/setting_id".
 */
import React, { Fragment } from 'react';

/**
 * The Settings page's address for the current user, '' when they cannot open it.
 *
 * @param {Object} admin wprm_admin, the page's by default.
 * @return {string}
 */
const baseUrl = ( admin ) => {
    const data = undefined === admin ? ( 'undefined' !== typeof window ? window.wprm_admin : null ) : admin;
    return data && 'string' === typeof data.settings_url ? data.settings_url : '';
};

/**
 * The address of a setting or chapter on the Settings page.
 *
 * @param {string} target Setting id, chapter slug or "chapter/setting_id". Empty for the Overview.
 * @param {Object} admin  wprm_admin, the page's by default.
 * @return {string} '' when the current user cannot open the Settings page.
 */
export const settingsUrl = ( target = '', admin ) => {
    const base = baseUrl( admin );
    if ( ! base ) {
        return '';
    }
    const clean = String( target || '' ).replace( /[^A-Za-z0-9_/-]/g, '' );
    return clean ? `${ base }#${ clean }` : base;
};

/**
 * Words that name a setting, as a link to it for someone who can open Settings, plain text for
 * anyone else. From a window that holds unsaved work (the recipe editor and its dialogs, also
 * in the front-end frame), `newTab` opens Settings in a new tab, so nothing is lost and the link
 * leaves the frame.
 *
 * @param {Object}  props
 * @param {string}  props.setting   Setting id or chapter slug.
 * @param {boolean} props.newTab    Open in a new tab.
 * @param {string}  props.className Class of the link.
 * @param {Node}    props.children  The words.
 */
const SettingsLink = ( { setting, newTab = false, className, children } ) => {
    const url = settingsUrl( setting );
    if ( ! url ) {
        return <Fragment>{ children }</Fragment>;
    }
    return (
        <a
            href={ url }
            className={ className }
            target={ newTab ? '_blank' : undefined }
            rel={ newTab ? 'noopener noreferrer' : undefined }
        >{ children }</a>
    );
};

/**
 * A sentence with the words that name a setting in it: `text` holds "%setting%" where `words`
 * go, as the link (or plain words, see SettingsLink).
 *
 * @param {Object}  props
 * @param {string}  props.text    Translated sentence with %setting%.
 * @param {string}  props.words   Translated words that name the setting.
 * @param {string}  props.setting Setting id or chapter slug.
 * @param {boolean} props.newTab  Open in a new tab.
 */
export const SettingsSentence = ( { text, words, setting, newTab = false } ) => {
    const [ before, after = '' ] = String( text ).split( '%setting%' );
    return (
        <Fragment>
            { before }
            <SettingsLink setting={ setting } newTab={ newTab }>{ words }</SettingsLink>
            { after }
        </Fragment>
    );
};

export default SettingsLink;
