import { failureText, plainSentence } from './RequestFailureMessages';

// For screens that show a failure in their own status (the onFailure option of the wrappers):
// the same words as the shared notice. See inlineFailureText().
export { failureText };

/**
 * One description of a failed admin request, shared by ApiWrapper (REST) and AjaxWrapper (admin-ajax.php).
 * Deciding what kind of failure happened lives in the wrappers, its texts in RequestFailureMessages.js,
 * and showing it in the notice host (RequestFailureNotice.js), reached through showRequestFailure().
 *
 * Shape:
 * {
 *     transport:     'rest' | 'ajax'
 *     kind:          'network'          fetch rejected: offline, DNS, CORS, timeout, connection reset
 *                    'invalid-response' a 2xx answer whose body could not be read as the expected JSON,
 *                                       like a PHP warning before the output or a firewall's HTML page
 *                    'logged-out'       the session or nonce expired
 *                    'http'             the server answered with an error: an HTTP error status, or a
 *                                       WordPress AJAX error ({ success: false }) with any status
 *     method:        request method as sent ('GET', 'POST', or the overridden 'PUT' / 'DELETE')
 *     endpoint:      REST endpoint that was requested, or false for AJAX
 *     action:        AJAX action, or false for REST
 *     url:           final response URL, or the requested URL when there was no response
 *     redirected:    whether the response came from a redirect
 *     status:        HTTP status, or 0 when there was no response
 *     statusText:    HTTP status text, or ''
 *     code:          error code from the body (REST "code", AJAX "data.code"), or false
 *     serverMessage: error message from the body, or false
 *     wordpressError: whether the body is WordPress' own error format, so code and serverMessage come
 *                    from WordPress or a plugin rather than a firewall or proxy: for REST a JSON object
 *                    with a string "code", for AJAX the { success: false } envelope
 *     bodyText:      raw response body, or '' when there was none or it could not be read
 *     errorMessage:  message of the JavaScript error (network failure, unreadable body), or false
 * }
 *
 * @param {Object} details Known details of the failure.
 * @returns {Object} The complete failure description.
 */
export function describeRequestFailure( details ) {
    const response = details.response || null;

    return {
        transport: details.transport,
        kind: details.kind,
        method: details.method || 'GET',
        endpoint: details.endpoint || false,
        action: details.action || false,
        url: response && response.url ? response.url : ( details.url || '' ),
        redirected: !! ( response && response.redirected ),
        status: response ? parseInt( response.status ) || 0 : 0,
        statusText: response && response.statusText ? response.statusText : '',
        code: details.code || false,
        serverMessage: details.serverMessage || false,
        wordpressError: isWordPressError( details.transport, details.bodyText ),
        bodyText: 'string' === typeof details.bodyText ? details.bodyText : '',
        errorMessage: details.error ? String( details.error.message || details.error ) : false,
    };
}

/**
 * Whether a response body is WordPress' own error format (see describeRequestFailure()).
 *
 * @param {string} transport 'rest' or 'ajax'.
 * @param {string} bodyText Body text.
 * @returns {boolean}
 */
export function isWordPressError( transport, bodyText ) {
    const parsed = 'string' === typeof bodyText && bodyText ? parseJson( bodyText ) : { ok: false };
    const json = parsed.ok && parsed.json && 'object' === typeof parsed.json && ! Array.isArray( parsed.json ) ? parsed.json : null;

    if ( ! json ) {
        return false;
    }
    return 'ajax' === transport ? false === json.success : 'string' === typeof json.code && '' !== json.code;
}

/**
 * Whether a failed request ended on WordPress' login page, which only happens when the session is gone.
 *
 * @param {Response|null} response The response, if any.
 * @returns {boolean}
 */
export function isLoginRedirect( response ) {
    return !! ( response && response.redirected && /\/wp-login\.php(\?|$)/.test( response.url || '' ) );
}

/**
 * Error code and message from a JSON error body, for REST ({ code, message }) and AJAX ({ data: { code, message } }).
 *
 * @param {*} json Parsed body.
 * @returns {{ code: string|false, serverMessage: string|false }}
 */
export function errorDetailsFromJson( json ) {
    const source = json && 'object' === typeof json ? ( json.data && 'object' === typeof json.data ? json.data : json ) : {};
    const fallback = json && 'object' === typeof json ? json : {};
    const code = 'string' === typeof source.code ? source.code : ( 'string' === typeof fallback.code ? fallback.code : false );
    const serverMessage = 'string' === typeof source.message ? source.message : ( 'string' === typeof fallback.message ? fallback.message : false );

    return { code, serverMessage };
}

/**
 * Parse JSON without throwing.
 *
 * @param {string} text Body text.
 * @returns {{ ok: boolean, json: *, error: Error|null }}
 */
export function parseJson( text ) {
    try {
        return { ok: true, json: JSON.parse( text ), error: null };
    } catch ( error ) {
        return { ok: false, json: null, error };
    }
}

export const REQUEST_FAILURE_EVENT = 'wprm:request-failure';

/**
 * Show a failed request to the user: the single entry point for both wrappers.
 *
 * Free and Premium bundles each compile their own copy of this file, so it never renders anything
 * itself. It hands the failure to the one notice host in the wprm-shared bundle
 * (RequestFailureNotice.js) through a DOM event, which the host answers synchronously by setting
 * detail.handled. Without an answer (an old cached shared bundle, a blocked script) it falls back to
 * a native alert() with the plain sentence, so a failure never goes unreported.
 *
 * @param {Object} failure Description from describeRequestFailure().
 */
export function showRequestFailure( failure ) {
    openNotice( failure, false );
}

/**
 * Open the shared notice for a failure that a screen already shows in its own status, from its
 * "Details" link: the same notice, with the technical details, Copy details and the support address
 * already open.
 *
 * @param {Object} failure Description the onFailure option received.
 */
export function showRequestFailureDetails( failure ) {
    openNotice( failure, true );
}

/**
 * What a screen's own status says for a failure: the shared notice's title, its text as said next to
 * a "Details" button (no "the details below"), a short summary for a status line (the server's own
 * sentence when there is one, otherwise the title), and where to log in again when the session is gone.
 *
 * @param {Object} failure Description the onFailure option received.
 * @returns {{ type: string, title: string, message: string, summary: string, login: boolean, loginUrl: string }}
 */
export function inlineFailureText( failure ) {
    let text;
    try {
        text = failureText( failure );
    } catch ( error ) {
        text = { type: 'generic', title: '', message: plainSentence( failure ), login: false };
    }
    const admin = 'undefined' !== typeof window && window.wprm_admin ? window.wprm_admin : {};
    const info = admin.request_failure || {};
    const { inline, ...rest } = text;

    return {
        ...rest,
        message: inline || text.message,
        summary: 'server-message' === text.type ? text.message : ( text.title || text.message ),
        loginUrl: text.login && 'string' === typeof info.login_url ? info.login_url : '',
    };
}

/**
 * A text as a sentence: with a full stop unless it already ends in one (a title like "Your site could
 * not be reached" has none, a server's message usually has), for when another sentence follows.
 *
 * @param {string} text Text.
 * @returns {string}
 */
export function asSentence( text ) {
    const trimmed = String( text || '' ).trim();
    return ! trimmed || /[.!?。！？…]$/.test( trimmed ) ? trimmed : `${ trimmed }.`;
}

function openNotice( failure, details ) {
    const detail = { failure, details, handled: false };

    try {
        if ( 'undefined' !== typeof document && 'function' === typeof CustomEvent ) {
            document.dispatchEvent( new CustomEvent( REQUEST_FAILURE_EVENT, { detail } ) );
        }
    } catch ( error ) {
        detail.handled = false;
    }

    if ( ! detail.handled ) {
        alert( plainSentence( failure ) );
    }
}
