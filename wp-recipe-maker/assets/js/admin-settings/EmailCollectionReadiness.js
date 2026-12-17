import React from 'react';
import { __wprm } from '../shared/Translations';
import '../../css/admin/settings/email-collection.scss';

/**
 * What still stands between the saved settings and readers seeing the signup prompt.
 * Uses the status from page load; it reflects saved settings only.
 */
export const readinessItems = ( meta ) => {
    const reasons = meta.capture && Array.isArray( meta.capture.reasons ) ? meta.capture.reasons : [];
    const warnings = Array.isArray( meta.warnings ) ? meta.warnings : [];
    const items = [];

    if ( reasons.includes( 'not_entitled' ) ) {
        items.push( { type: 'blocking', text: __wprm( 'Showing the prompt requires WP Recipe Maker Premium. Collected emails stay available on the Manage page without it.' ) } );
    }
    if ( reasons.includes( 'privacy_url_missing' ) ) {
        items.push( { type: 'blocking', text: __wprm( 'Add a privacy policy link: enter its URL in the signup form, or select a privacy policy page in Settings > Privacy.' ), link: meta.editor_url, linkText: __wprm( 'Edit signup form' ) } );
    }
    if ( reasons.includes( 'print_disabled' ) ) {
        items.push( { type: 'blocking', text: __wprm( 'Printing is disabled, so there is no print button to show the prompt before.' ), link: meta.print_settings_url, linkText: __wprm( 'Print settings' ) } );
    }
    if ( reasons.includes( 'no_place' ) ) {
        items.push( { type: 'blocking', text: __wprm( 'Choose where to ask: switch on at least one place under Where to Ask whose feature is available on this website.' ), link: meta.settings_url, linkText: __wprm( 'Where to Ask settings' ), settingsPage: true } );
    }
    if ( reasons.includes( 'storage_not_ready' ) ) {
        if ( meta.storage_known ) {
            // Set up before and not usable now: saving again is not what fixes it. The Collected Emails page checks and repairs the storage.
            // Nothing is paused while the prompt is switched off.
            if ( meta.enabled ) items.push( { type: 'blocking', text: __wprm( 'Signup requests cannot be stored right now, so the prompt is paused. Open Collected Emails to check the storage again.' ), link: meta.manage_url, linkText: __wprm( 'Collected Emails' ) } );
        } else {
            items.push( { type: 'info', text: __wprm( 'Storage for signup requests is created when you save these settings with the prompt enabled.' ) } );
        }
    }
    if ( reasons.includes( 'storage_not_transactional' ) ) {
        items.push( { type: 'blocking', text: __wprm( 'Your database tables do not support the safe storage this feature needs (InnoDB), so the prompt stays inactive.' ) } );
    }
    if ( warnings.includes( 'withdrawal_contact_missing' ) ) {
        items.push( { type: 'warning', text: __wprm( 'Recommended: add a contact for signups, so readers can reach you to unsubscribe or ask for deletion.' ), link: meta.editor_url, linkText: __wprm( 'Edit signup form' ) } );
    }
    if ( warnings.includes( 'low_contrast_button' ) || warnings.includes( 'low_contrast_text' ) ) {
        items.push( { type: 'warning', text: __wprm( 'Some form colors have low contrast. Aim for at least 4.5:1 so everyone can read them.' ), link: meta.editor_url, linkText: __wprm( 'Edit signup form' ) } );
    }

    return items;
};

export default function EmailCollectionReadiness() {
    const meta = window.wprm_admin && wprm_admin.email_collection;
    if ( ! meta || ! meta.can_manage ) {
        return null;
    }

    // First-time storage setup happens automatically when the toggle is saved.
    const items = readinessItems( meta ).filter( item => 'blocking' === item.type || ( meta.enabled && 'info' === item.type ) );
    if ( ! items.length ) {
        return null;
    }

    return (
        <div className="wprm-email-setup-hint" aria-live="polite">
            { items.map( item => (
                <p key={ item.text }>
                    { item.text }
                    { item.link && ! item.settingsPage && <>{ ' ' }<a href={ item.link }>{ item.linkText }</a></> }
                </p>
            ) ) }
        </div>
    );
}

/**
 * Why a switched-on place cannot ask on this website, one short line each, with where to change that.
 *
 * @param {Object} place Place status from wprm_admin.email_collection.places.
 * @param {Object} meta  wprm_admin.email_collection.
 * @param {Array}  omit  Reasons said already elsewhere on screen.
 */
export const placeNotes = ( place, meta, omit = [] ) => {
    const notes = ( place && Array.isArray( place.reasons ) ? place.reasons : [] ).filter( ( reason ) => ! omit.includes( reason ) ).map( ( reason ) => {
        switch ( reason ) {
            case 'premium_required':
                return { text: __wprm( 'Not available: asking readers needs WP Recipe Maker Premium.' ) };
            case 'print_disabled':
                return { text: __wprm( 'Not available: printing is disabled on this website.' ), link: meta.print_settings_url, linkText: __wprm( 'Print settings' ) };
            case 'pdf_download_disabled':
                return { text: __wprm( 'Not available: PDF Download is disabled.' ), link: meta.pdf_settings_url, linkText: __wprm( 'PDF Download settings' ) };
            case 'elite_required':
                return { text: __wprm( 'Not available: Recipe Collections are part of the Elite Bundle.' ) };
            case 'collection_print_disabled':
                return { text: __wprm( 'Not available: no print buttons are enabled for Recipe Collections.' ), link: meta.collections_settings_url, linkText: __wprm( 'Recipe Collections settings' ) };
            default:
                return { text: __wprm( 'Not available on this website.' ) };
        }
    } );
    // The list of addresses that asked not to get recipe emails cannot be read: requests fail until the owner decides.
    if ( place && 'email_recipe' === place.id && meta.recipe_emails_paused ) {
        notes.push( { text: __wprm( 'Paused: earlier requests not to get recipe emails can no longer be read on this website, so no recipe emails are sent.' ), link: meta.data_settings_url, linkText: __wprm( 'See what you can do' ) } );
    }
    // Readers start this place themselves, from a button the recipe template must show.
    if ( place && 'request' === place.kind && ! notes.length ) {
        notes.push( { text: __wprm( 'Add the "Email Me" button to your recipe template.' ), link: meta.template_editor_url, linkText: __wprm( 'Template Editor' ) } );
    }
    return notes;
};

/**
 * Notes under a switched-on place on the settings page. Uses the status from page load.
 *
 * @param {Object} props
 * @param {string} props.placeId Place ID.
 * @param {Array}  props.omit    Reasons said already elsewhere on screen.
 */
export function EmailCollectionPlaceNote( { placeId, omit = [] } ) {
    const meta = window.wprm_admin && wprm_admin.email_collection;
    const place = meta && meta.can_manage && Array.isArray( meta.places ) ? meta.places.find( ( item ) => item.id === placeId ) : null;
    const notes = place ? placeNotes( place, meta, omit ) : [];
    if ( ! notes.length ) {
        return null;
    }

    return (
        <div className="wprm-email-setup-hint wprm-email-place-note">
            { notes.map( ( note ) => (
                <p key={ note.text }>
                    { note.text }
                    { note.link && <>{ ' ' }<a href={ note.link }>{ note.linkText }</a></> }
                </p>
            ) ) }
        </div>
    );
}
