import { __wprm } from 'Shared/Translations';

/**
 * Words for what a write did (docs/plans/archive/20.0.0-settings-page.md, section 3.8): the confirmation
 * after it, and the states of one that is not settled (checking, not applied, not known, failed,
 * refused). Each says only what the server answered or the saved settings show.
 */

/**
 * Why the site did not store a setting, or several with the same reason.
 *
 * @param {string}  reason Reason code from the server.
 * @param {boolean} plural For more than one setting.
 * @return {string}
 */
export const reasonText = ( reason, plural = false ) => {
    switch ( reason ) {
        case 'invalid':
            return plural ? __wprm( 'they are not valid values' ) : __wprm( 'it is not a valid value' );
        case 'wprm_settings_busy':
            return __wprm( 'the settings were being saved elsewhere at the same time' );
        case 'wprm_settings_storage_failed':
            return __wprm( 'the database did not store the settings' );
        case 'edition':
            return plural ? __wprm( 'they belong to a higher edition' ) : __wprm( 'it belongs to a higher edition' );
        default:
            return plural ? __wprm( 'the site did not store them (another plugin may have changed them back)' ) : __wprm( 'the site did not store it (another plugin may have changed it back)' );
    }
};

/**
 * The reason of a list of refused settings: the one they share, or a general one.
 *
 * @param {Array} refused [ { id, reason } ].
 * @return {string}
 */
export const refusedReason = ( refused ) => {
    const list = refused || [];
    const reasons = [ ...new Set( list.map( ( item ) => item.reason || 'not_written' ) ) ];
    return 1 === reasons.length ? reasonText( reasons[ 0 ], 1 < list.length ) : __wprm( 'the site did not store them' );
};

/**
 * The confirmation after a write that settled.
 *
 * @param {Object} lastSave From the settings state.
 * @return {string}
 */
export const confirmationText = ( lastSave ) => {
    const source = lastSave.source;

    if ( lastSave.checked ) {
        // No answer within the limit; the saved settings were read again. An import that did not
        // arrive stays an open operation (operationText), so here it arrived.
        if ( 'import' === source ) {
            return __wprm( 'The import got no answer within 30 seconds. The saved settings were read again: it was applied.' );
        }
        return 0 === lastSave.kept
            ? __wprm( 'The save got no answer within 30 seconds. The saved settings were read again: all your changes arrived.' )
            : __wprm( 'The save got no answer within 30 seconds, so it is not known whether it arrived. The saved settings were read again: %count% of your changes are not in them and stay unsaved.' ).replace( '%count%', lastSave.kept );
    }

    const changed = lastSave.changed.length;
    const unchanged = lastSave.unchanged.length;
    const refused = lastSave.refused.length;
    const parts = [];

    if ( changed ) {
        parts.push( 1 === changed ? __wprm( 'Setting saved.' ) : __wprm( '%count% settings saved.' ).replace( '%count%', changed ) );
        if ( unchanged ) {
            parts.push( 1 === unchanged ? __wprm( '1 already had this value.' ) : __wprm( '%count% already had these values.' ).replace( '%count%', unchanged ) );
        }
    } else if ( unchanged ) {
        parts.push( __wprm( 'Nothing changed: the settings already had these values.' ) );
    } else {
        parts.push( __wprm( 'Nothing changed.' ) );
    }

    if ( refused ) {
        parts.push( ( 1 === refused ? __wprm( '1 setting was not saved: %reason%.' ) : __wprm( '%count% settings were not saved: %reason%.' ).replace( '%count%', refused ) ).replace( '%reason%', refusedReason( lastSave.refused ) ) );
    }

    const skipped = lastSave.skipped.filter( ( item ) => 'edition' === item.reason ).length;
    if ( skipped ) {
        parts.push( 1 === skipped ? __wprm( '1 setting of a higher edition was left as it is.' ) : __wprm( '%count% settings of a higher edition were left as they are.' ).replace( '%count%', skipped ) );
    }

    if ( changed && 'failed' === lastSave.history ) {
        parts.push( __wprm( 'This save could not be added to History, so it cannot be undone from there.' ) );
    }

    return parts.join( ' ' );
};

/**
 * A write that is not settled, in words, with the action it offers.
 *
 * @param {Object} operation From the settings state: { kind, op, missing, refused }.
 * @return {Object} { text, action: retry | check | false, tone: status | alert }
 */
export const operationText = ( operation ) => {
    const source = operation.op.source;
    const imported = 'import' === source;

    switch ( operation.kind ) {
        case 'checking':
            return {
                text: imported ? __wprm( 'No answer after 30 seconds. Checking whether the import arrived…' ) : __wprm( 'No answer after 30 seconds. Checking which changes arrived…' ),
                action: false,
                tone: 'status',
            };
        case 'missing': {
            const total = Object.keys( operation.op.expected || {} ).length;
            const count = operation.missing.length;
            const text = count < total
                ? __wprm( 'The import got no answer within 30 seconds. The saved settings were read again: %count% of its settings are not in them.' ).replace( '%count%', count )
                : __wprm( 'The import got no answer within 30 seconds. The saved settings were read again: it was not applied.' );
            return { text, action: 'retry', tone: 'alert' };
        }
        case 'unknown':
            return {
                text: imported
                    ? __wprm( 'The import got no answer within 30 seconds, and the saved settings could not be read again, so it is not known whether it was applied.' )
                    : __wprm( 'The save got no answer within 30 seconds, and the saved settings could not be read again, so it is not known whether your changes arrived. They are kept here.' ),
                action: 'check',
                tone: 'alert',
            };
        case 'refused': {
            const count = operation.refused.length;
            const reason = refusedReason( operation.refused );
            const text = ( 1 === count ? __wprm( 'Not imported: 1 setting was not saved: %reason%.' ) : __wprm( 'Not imported: %count% settings were not saved: %reason%.' ).replace( '%count%', count ) ).replace( '%reason%', reason );
            return { text, action: 'retry', tone: 'alert' };
        }
        default:
            // failed: the request itself failed; RequestFailureInline words it.
            return {
                text: imported ? __wprm( 'Couldn’t import: %reason%' ) : __wprm( 'Couldn’t save: %reason%' ),
                action: 'retry',
                tone: 'alert',
            };
    }
};
