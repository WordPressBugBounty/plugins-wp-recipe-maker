import ApiWrapper from 'Shared/ApiWrapper';

import { shortenedLimit } from '../model/limits';
import { withQuery } from '../model/rest';
import { ENDPOINT } from './data';

// A save or import that has no answer after this long is given up on: the page then reads
// the saved settings again to learn what arrived. That reading has its own, shorter limit.
export const SAVE_TIMEOUT = 30000;
export const REREAD_TIMEOUT = 15000;

/**
 * The limits in ms. Browser tests shorten them with window.wprmSettingsPageLimits = { save, reread }
 * instead of waiting 30 seconds; they can only shorten them (R3-6).
 *
 * @return {Object} { save, reread }
 */
export const limits = () => {
    const test = 'undefined' !== typeof window && window.wprmSettingsPageLimits ? window.wprmSettingsPageLimits : {};
    return {
        save: shortenedLimit( test.save, SAVE_TIMEOUT ),
        reread: shortenedLimit( test.reread, REREAD_TIMEOUT ),
    };
};

/**
 * A call with a time limit: { timedOut: true } when it has no answer in time.
 *
 * @param {string} route   Route under the page's endpoint.
 * @param {string} method  GET or POST.
 * @param {Object} body    Body, or false.
 * @param {Object} options ApiWrapper options, and timeout in ms.
 * @return {Promise<Object|false>}
 */
const limited = ( route, method, body, options ) => {
    const controller = 'undefined' !== typeof AbortController ? new AbortController() : null;
    let timedOut = false;
    const timer = controller ? window.setTimeout( () => {
        timedOut = true;
        controller.abort();
    }, options.timeout ) : null;
    const { timeout, ...rest } = options;

    return ApiWrapper.call( `${ ENDPOINT }/${ route }`, method, body, {
        ...rest,
        signal: controller ? controller.signal : undefined,
    } ).then( ( result ) => {
        window.clearTimeout( timer );
        return timedOut ? { timedOut: true } : result;
    } );
};

/**
 * A save-like call: a conflict comes back as { conflicts }, a time-out as { timedOut: true }.
 *
 * @param {string} route   Route under the page's endpoint.
 * @param {Object} body    Body.
 * @param {Object} options ApiWrapper options.
 * @return {Promise<Object|false>}
 */
const write = ( route, body, options = {} ) => limited( route, 'POST', body, {
    ...options,
    timeout: limits().save,
    suppressErrorCodes: [ 'wprm_settings_conflict' ],
    returnSuppressedError: true,
} ).then( ( result ) => {
    if ( result && result.suppressedErrorCode ) {
        const data = result.suppressedErrorData || {};
        return {
            conflicts: Array.isArray( data.conflicts ) ? data.conflicts : [],
            skipped: Array.isArray( data.skipped ) ? data.skipped : [],
            refused: Array.isArray( data.refused ) ? data.refused : [],
        };
    }
    return result;
} );

/**
 * The Settings page's REST routes (WPRM_Api_Settings_Page). Every call takes ApiWrapper
 * options, like onFailure, so the page shows a failure in its own place.
 */
export default {
    /**
     * Save changed settings.
     *
     * @param {Object} body    { changes, base, resolve, source, label }.
     * @param {Object} options ApiWrapper options.
     * @return {Promise<Object|false>} { settings, entry, written, unchanged, refused, skipped, history_status, history, facts }, { conflicts }, { timedOut } or false.
     */
    save( body, options = {} ) {
        return write( 'save', body, options );
    },
    /**
     * The saved settings, History and the server's facts, read again.
     *
     * @param {Object} options ApiWrapper options.
     * @return {Promise<Object|false>} { settings, history, facts }, { timedOut } after the re-read limit, or false.
     */
    settings( options = {} ) {
        return limited( 'settings', 'GET', false, { ...options, timeout: limits().reread } );
    },
    history( options = {} ) {
        return ApiWrapper.call( `${ ENDPOINT }/history`, 'GET', false, options );
    },
    importPreview( settings, options = {} ) {
        return ApiWrapper.call( `${ ENDPOINT }/import-preview`, 'POST', { settings }, options );
    },
    proof( recipe, changes, options = {} ) {
        return ApiWrapper.call( `${ ENDPOINT }/proof`, 'POST', { recipe, changes }, options );
    },
    recipes( search, options = {} ) {
        return ApiWrapper.call( withQuery( `${ ENDPOINT }/recipes`, { search } ), 'GET', false, options );
    },
    /**
     * Picker choices for a search, or what one value points to (B2).
     *
     * @param {Object} query   { kind, search } or { kind, value }.
     * @param {Object} options ApiWrapper options.
     * @return {Promise<Object|false>} { options } or { value, match }.
     */
    picker( query, options = {} ) {
        return ApiWrapper.call( withQuery( `${ ENDPOINT }/picker`, query ), 'GET', false, options );
    },
    /**
     * Where a recipe gets its author, saved and with the unsaved author settings (B3).
     *
     * @param {number} recipe  Recipe id, or 0 for the recently changed published recipe.
     * @param {Object} changes Unsaved author settings.
     * @param {Object} options ApiWrapper options.
     * @return {Promise<Object|false>} { recipe, saved, edits }.
     */
    authorCheck( recipe, changes, options = {} ) {
        return ApiWrapper.call( `${ ENDPOINT }/author-check`, 'POST', { recipe, changes }, options );
    },
    preferences( preferences ) {
        return ApiWrapper.call( `${ ENDPOINT }/preferences`, 'POST', { preferences }, { silent: true } );
    },
    /**
     * What the starting points must not change on this site: setting ids by chapter slug.
     *
     * @return {Promise<Object|false>} { locks } or false.
     */
    startingPointLocks() {
        return ApiWrapper.call( `${ ENDPOINT }/starting-point-locks`, 'GET', false, { silent: true } );
    },
    /**
     * Build the rewrite rules again (the saved notice's "Refresh permalinks now").
     *
     * @param {Object} options ApiWrapper options.
     * @return {Promise<Object|false>} { refreshed } or false.
     */
    refreshPermalinks( options = {} ) {
        return ApiWrapper.call( `${ ENDPOINT }/refresh-permalinks`, 'POST', {}, options );
    },
    /**
     * Dismiss a "Worth a look" check on this site, or bring it back.
     *
     * @param {string}  id        Check id.
     * @param {boolean} dismissed Whether it is dismissed.
     * @param {Object}  options   ApiWrapper options.
     * @return {Promise<Object|false>} { checks } or false.
     */
    checksDismissed( id, dismissed, options = {} ) {
        return ApiWrapper.call( `${ ENDPOINT }/checks-dismissed`, 'POST', { id, dismissed }, options );
    },
};
