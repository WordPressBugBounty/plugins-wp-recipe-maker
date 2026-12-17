import { describeRequestFailure, errorDetailsFromJson, isLoginRedirect, parseJson, showRequestFailure } from './RequestFailure';

export default {
    // Aborts resolve to false, including aborts while reading the response body.
    // For a handled HTTP error, pass suppressErrorCodes: [ 'code' ] and
    // returnSuppressedError: true to receive { suppressedErrorCode: 'code', suppressedErrorData }.
    // silent takes precedence and returns false for every failure without a message.
    // onFailure( failure ) takes over showing a failure: it receives the description from
    // describeRequestFailure() instead of the shared notice opening, for a screen that shows the
    // failure in its own status (with failureText() and showRequestFailureDetails() from
    // RequestFailure.js for its words and a "Details" link). The result stays false. silent,
    // aborts and suppressed codes still come first; when onFailure throws, the notice opens.
    // Never rejects: network failures, timeouts and unreadable bodies are reported once
    // (see RequestFailure.js) and resolve to false. An empty 204 resolves to true.
    call( endpoint, method = 'GET', body = false, options = {} ) {
        let nonce = wprm_admin.api_nonce;

        if ( 'object' === typeof window.wpApiSettings && window.wpApiSettings.nonce ) {
            nonce = window.wpApiSettings.nonce;
        }

        let args = {
            method,
            headers: {
                'X-WP-Nonce': nonce,
                'Accept': 'application/json',
                // Don't cache API calls.
                'Cache-Control': 'no-cache, no-store, must-revalidate',
                'Pragma': 'no-cache',
                'Expires': '0',
            },
            credentials: 'same-origin',
        };

        if ( options.signal ) {
            args.signal = options.signal;
        }

        // Use POST for PUT and DELETE and emulate for better compatibility.
        if ( 'PUT' === method || 'DELETE' === method ) {
            args.method = 'POST';
            args.headers['X-HTTP-Method-Override'] = method;
        }

        // Add optional body data.
        if ( body ) {
            args.headers['Content-Type'] = 'application/json';
            args.body = JSON.stringify(body);
        }

        // Prevent double ? in endpoint by keeping only the first one.
        let occurrence = 0;

        endpoint = endpoint.replace( /\?/g, function (match) {
            occurrence++;
            return 2 <= occurrence ? "&" : match;
        } );

        const request = { transport: 'rest', endpoint, method, url: endpoint };
        const aborted = () => !! ( options.signal && options.signal.aborted );

        return fetch(endpoint, args).then(function (response) {
            if ( response.ok ) {
                return readSuccess( response, request, options );
            } else if ( options.silent ) {
                // Background calls the user didn't start, like saving preferences, fail quietly.
                return false;
            } else {
                return readError( response, request, options );
            }
        }, (error) => {
            if ( isAbortError( error ) || aborted() ) {
                return false;
            }

            // Network failure or timeout: fetch rejects without a response.
            return reportFailure( describeRequestFailure( { ...request, kind: 'network', error } ), options );
        }).catch((error) => {
            // Never reject to callers: about 180 of them only test the result with if ( data ).
            if ( ! isAbortError( error ) && ! aborted() ) {
                console.error( 'WPRM API request failed unexpectedly:', endpoint, error );
            }
            return false;
        });
    },
};

/**
 * A 2xx response: its JSON body is the result.
 * An empty 204 resolves to true. Any other body that is not JSON (a PHP notice before the output,
 * a firewall or login page) is an invalid response and resolves to false.
 */
function readSuccess( response, request, options ) {
    return response.text().then((text) => {
        if ( 204 === response.status && '' === text.trim() ) {
            return true;
        }

        const parsed = parseJson( text );
        if ( parsed.ok ) {
            return parsed.json;
        }

        if ( options.signal && options.signal.aborted ) {
            return false;
        }

        const kind = isLoginRedirect( response ) ? 'logged-out' : 'invalid-response';
        return reportFailure( describeRequestFailure( { ...request, kind, response, bodyText: text, error: parsed.error } ), options );
    }, (error) => {
        if ( isAbortError( error ) || ( options.signal && options.signal.aborted ) ) {
            return false;
        }
        return reportFailure( describeRequestFailure( { ...request, kind: 'invalid-response', response, error } ), options );
    });
}

/**
 * An HTTP error response. Read its body once, for the suppressed codes and the failure description.
 */
function readError( response, request, options ) {
    return response.text().then(
        (text) => ( { text, error: null } ),
        (error) => ( { text: '', error } )
    ).then(({ text, error }) => {
        if ( ( error && isAbortError( error ) ) || ( options.signal && options.signal.aborted ) ) {
            return false;
        }

        const suppressedErrorCode = error ? false : suppressedCode( text, options );
        if ( suppressedErrorCode ) {
            // Let the caller show its own message for this error, with the error's data.
            if ( ! options.returnSuppressedError ) {
                return false;
            }
            const suppressed = parseJson( text );
            // The error's data, when it has any (like the conflicts of a settings save).
            const suppressedErrorData = suppressed.ok && suppressed.json && 'object' === typeof suppressed.json ? suppressed.json.data : undefined;
            return undefined === suppressedErrorData ? { suppressedErrorCode } : { suppressedErrorCode, suppressedErrorData };
        }

        const parsed = parseJson( text );
        const { code, serverMessage } = errorDetailsFromJson( parsed.json );
        const loggedOut = -1 !== text.indexOf( 'rest_cookie_invalid_nonce' ) || isLoginRedirect( response );

        return reportFailure( describeRequestFailure( {
            ...request,
            kind: loggedOut ? 'logged-out' : 'http',
            response,
            code,
            serverMessage,
            bodyText: text,
            error,
        } ), options );
    });
}

function suppressedCode( text, options = {} ) {
    const suppressErrorCodes = Array.isArray( options.suppressErrorCodes ) ? options.suppressErrorCodes.filter((code) => !! code ) : [];

    if ( ! suppressErrorCodes.length ) {
        return false;
    }

    const index = suppressErrorCodes.findIndex((code) => {
        const escapedCode = String( code ).replace( /[.*+?^${}()|[\]\\]/g, '\\$&' );
        return new RegExp( `"code"\\s*:\\s*"${escapedCode}"` ).test( text );
    });
    return -1 === index ? false : suppressErrorCodes[ index ];
}

/**
 * Report a failure once, unless the call is silent or was aborted, and resolve to false.
 */
function reportFailure( failure, options = {} ) {
    if ( options.silent || ( options.signal && options.signal.aborted ) ) {
        return false;
    }

    // Log errors in console and try to get as much debug information as possible.
    console.log( 'WPRM API request failed:', failure );

    if ( ! handOver( failure, options.onFailure ) ) {
        try {
            showRequestFailure( failure );
        } catch ( e ) {
            console.error( e );
        }
    }
    return false;
}

/**
 * Give a failure to the caller's onFailure option, when it has one.
 *
 * @returns {boolean} Whether the caller took it. When onFailure throws, the shared notice shows it after all.
 */
function handOver( failure, onFailure ) {
    if ( 'function' !== typeof onFailure ) {
        return false;
    }
    try {
        onFailure( failure );
        return true;
    } catch ( e ) {
        console.error( e );
        return false;
    }
}

function isAbortError( error ) {
    return !! ( error && 'AbortError' === error.name );
}
