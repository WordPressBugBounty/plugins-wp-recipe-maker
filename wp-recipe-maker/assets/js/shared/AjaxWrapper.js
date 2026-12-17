import { describeRequestFailure, errorDetailsFromJson, isLoginRedirect, parseJson, showRequestFailure } from './RequestFailure';

/**
 * Wrapper for WordPress AJAX endpoints using form-urlencoded format.
 * Provides consistent error handling similar to ApiWrapper.
 */
export default {
    /**
     * Call a WordPress AJAX endpoint.
     *
     * @param {string} action The AJAX action name (e.g., 'wprm_create_post_for_recipe').
     * @param {Object} params Additional parameters to send in the request body.
     * @param {Object} options Optional. onFailure( failure ): show a failure yourself instead of the shared
     *                         notice, as for ApiWrapper.call(). The result is false either way.
     * @returns {Promise} Promise that resolves with the response data, or false on any failure after reporting it once. It never rejects.
     */
    call(action, params = {}, options = {}) {
        // Get nonce from admin settings.
        const nonce = wprm_admin.nonce;

        // Build form-urlencoded body.
        const bodyParams = new URLSearchParams({
            action: action,
            security: nonce,
            ...params,
        });

        const args = {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
                'Accept': 'application/json, text/plain, */*',
                'Content-Type': 'application/x-www-form-urlencoded; charset=utf-8',
                // Don't cache AJAX calls.
                'Cache-Control': 'no-cache, no-store, must-revalidate',
                'Pragma': 'no-cache',
                'Expires': '0',
            },
            body: bodyParams.toString(),
        };

        const request = { transport: 'ajax', action, method: 'POST', url: wprm_admin.ajax_url };

        return fetch(wprm_admin.ajax_url, args).then(function (response) {
            return response.text().then(
                (text) => handleResponse(response, text, request, options),
                (error) => reportFailure(describeRequestFailure({ ...request, kind: 'invalid-response', response, error }), options)
            );
        }, function (error) {
            // Network failure or timeout: fetch rejects without a response.
            return reportFailure(describeRequestFailure({ ...request, kind: 'network', error }), options);
        }).catch(function (error) {
            // Never reject to callers.
            console.error('AJAX request failed unexpectedly:', action, error);
            return false;
        });
    },
};

/**
 * What admin-ajax.php sends when the session or nonce is no longer valid:
 * - "-1" (403): check_ajax_referer() with its default $stop.
 * - "0" (400): admin-ajax.php for a logged-out visitor, as WPRM registers no wp_ajax_nopriv_ handlers
 *   for these actions. A missing action for a logged-in user also answers "0" (400), but every action
 *   these wrappers call is registered by Free itself.
 * - "" or "0" (200): the WPRM handlers call check_ajax_referer( 'wprm', 'security', false ) and fall
 *   through to an empty wp_die() when the nonce check fails.
 * - A redirect to wp-login.php.
 * A message containing words like "permission" is not one of them: that is a plain capability error.
 *
 * @param {Response} response The response.
 * @param {string} text The body text.
 * @returns {boolean}
 */
export function isLoggedOutResponse(response, text) {
    const body = text.trim();
    const status = parseInt(response.status);

    if (isLoginRedirect(response) || '-1' === body) {
        return true;
    }
    if ('0' === body && 400 === status) {
        return true;
    }
    return response.ok && ('' === body || '0' === body);
}

/**
 * Whether a parsed answer is the WordPress AJAX envelope: an object with a boolean "success". A
 * jQuery loop that asks for JSON also gets "0" and "-1" (logged out) parsed as numbers, and "null".
 *
 * @param {*} json Parsed answer.
 * @returns {boolean}
 */
export function isAjaxEnvelope(json) {
    return !! json && 'object' === typeof json && ! Array.isArray(json) && 'boolean' === typeof json.success;
}

/**
 * Report a failed admin-ajax.php request that cannot go through call(): file uploads and downloads,
 * and progress loops that read { success: false, data: { redirect } } themselves. Same description,
 * same notice (or the caller's onFailure), resolved to false.
 *
 * @param {string} action  The AJAX action.
 * @param {Object} details { response, text, error } from fetch(), or { jqXHR } from jQuery.ajax().
 *                         No response (or a jqXHR with status 0) is a network failure.
 * @param {Object} options Optional. onFailure( failure ), as for call().
 * @returns {false}
 */
export function reportAjaxFailure(action, details = {}, options = {}) {
    const ajaxUrl = 'undefined' !== typeof wprm_admin && wprm_admin.ajax_url ? wprm_admin.ajax_url : '';
    const request = { transport: 'ajax', action, method: 'POST', url: ajaxUrl };
    let { response = null, text = '', error = null } = details;

    if (details.jqXHR) {
        const status = parseInt(details.jqXHR.status) || 0;
        text = 'string' === typeof details.jqXHR.responseText ? details.jqXHR.responseText : '';
        response = status ? { status, ok: 200 <= status && status < 300, statusText: details.jqXHR.statusText || '', redirected: false, url: ajaxUrl } : null;
    }

    if (! response) {
        return reportFailure(describeRequestFailure({ ...request, kind: 'network', error }), options);
    }

    // A failure is reported in there. An answer that is the envelope with success, but not what the
    // caller needed (no file, say), is an answer that could not be used.
    if (false !== handleResponse(response, text || '', request, options)) {
        return reportFailure(describeRequestFailure({ ...request, kind: 'invalid-response', response, bodyText: text, error }), options);
    }
    return false;
}

/**
 * Turn a response into the result, or a reported failure.
 */
function handleResponse(response, text, request, options) {
    if (isLoggedOutResponse(response, text)) {
        return reportFailure(describeRequestFailure({ ...request, kind: 'logged-out', response, bodyText: text }), options);
    }

    const parsed = parseJson(text);
    const json = parsed.ok ? parsed.json : null;

    // A 2xx answer has to be the WordPress AJAX envelope: JSON with a boolean "success".
    if (response.ok && (! parsed.ok || ! isAjaxEnvelope(json))) {
        return reportFailure(describeRequestFailure({ ...request, kind: 'invalid-response', response, bodyText: text, error: parsed.error }), options);
    }

    if (response.ok && json && json.success) {
        // Return data if available, otherwise return true to indicate success.
        // wp_send_json_success() without data returns {"success": true} without a data property.
        return json.data !== undefined ? json.data : true;
    }

    // HTTP error status, or a WordPress AJAX error response ({ success: false }) with any status.
    const { code, serverMessage } = errorDetailsFromJson(json);
    return reportFailure(describeRequestFailure({ ...request, kind: 'http', response, code, serverMessage, bodyText: text }), options);
}

/**
 * Report a failure once and resolve to false.
 */
function reportFailure(failure, options = {}) {
    // Log errors in console and try to get as much debug information as possible.
    console.log('AJAX Error:', failure);

    const onFailure = options && options.onFailure;
    if ('function' === typeof onFailure) {
        try {
            // The caller shows this failure itself (see ApiWrapper.call()).
            onFailure(failure);
            return false;
        } catch (e) {
            console.error(e);
        }
    }

    try {
        showRequestFailure(failure);
    } catch (e) {
        console.error(e);
    }
    return false;
}
