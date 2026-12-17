import { __wprm } from './Translations';

/**
 * What the failed-request notice says, as pure functions of the failure description from
 * describeRequestFailure() (RequestFailure.js). The notice component and the alert() fallback
 * both read their texts from here, so every bundle words a failure the same way.
 */

export const SUPPORT_EMAIL = 'support@bootstrapped.ventures';

// The response body can be a whole login or firewall page; support only needs its start.
const BODY_EXCERPT_LENGTH = 500;
// Mail clients drop or cut longer mailto: links, some already around 2,000 characters.
export const MAILTO_MAX_LENGTH = 1200;
// More than this many different failures at once adds nothing for support.
const MAX_ENTRIES = 10;

// Server messages that are not written for the user, or that hide the more helpful case text.
const GENERIC_CODES = [ 'rest_no_route', 'rest_invalid_json', 'rest_cookie_invalid_nonce', 'internal_server_error', 'rest_invalid_param', 'rest_missing_callback_param' ];

// Names of query parameters and body fields that can carry a secret or personal data: nonces, tokens,
// keys, passwords, licenses, cookies, email addresses. "auth" only as a word of its own, not in "author".
const SECRET_NAME = 'nonce|token|secret|passw|pwd|security|session|phpsessid|wordpress_sec|signature|licen[cs]e|cookie|e-?mail|bearer|api[_-]?key|private[_-]?key|logged_in';
const SECRET_PARAMETER = new RegExp( `(${ SECRET_NAME }|(^|[_-])(key|o?auth|authorization|authentication|hash)([_-]|$))`, 'i' );

// Scripts written without spaces between words: a sentence in them has no whitespace to look for.
const SPACELESS_SCRIPT = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}\p{Script=Tibetan}]{2,}/u;

// Email addresses, also URL-encoded (%40), so none ends up in a report sent to support.
const EMAIL = /[\w.+-]+(?:@|%40)[\w-]+(?:\.[\w-]+)+/gi;

/**
 * Which case a failure is, in the order the notice checks them.
 *
 * @param {Object} failure Failure description.
 * @returns {string} 'example' | 'logged-out' | 'network' | 'redirect' | 'server-message' | 'blocked' | 'not-found' | 'server-error' | 'invalid-response' | 'generic'
 */
export function failureCase( failure ) {
    const status = failure.status || 0;

    // Refused on purpose while the onboarding's example is open (Shared/exampleGuard.js): nothing
    // went wrong, so there is nothing to try again or to send to support.
    if ( 'wprm_example' === failure.code ) {
        return 'example';
    }

    // A 401 from WordPress itself means it no longer knows who this is. A 401 from something in front of
    // it (a host's password protection, an authentication plugin) is a block, and logging in does not help.
    if ( 'logged-out' === failure.kind || ( 401 === status && failure.wordpressError ) ) {
        return 'logged-out';
    }
    if ( 'network' === failure.kind ) {
        return 'network';
    }
    // A redirect that fetch() did not follow, or one that ended on something that could not be read.
    // A redirect that ended in an error status is that status' case.
    if ( ( 300 <= status && status <= 399 ) || ( failure.redirected && 'invalid-response' === failure.kind ) ) {
        return 'redirect';
    }
    // Only a message that certainly comes from WordPress or a plugin: a firewall's own JSON can have one too.
    if ( 'http' === failure.kind && failure.wordpressError && status < 500 && readableServerMessage( failure ) ) {
        return 'server-message';
    }
    if ( 401 === status || 403 === status ) {
        return 'blocked';
    }
    if ( 404 === status ) {
        return 'not-found';
    }
    if ( 500 <= status && status <= 599 ) {
        return 'server-error';
    }
    if ( 'invalid-response' === failure.kind ) {
        return 'invalid-response';
    }
    return 'generic';
}

/**
 * The server's own message, when it is a sentence written for people rather than code or a page.
 *
 * @param {Object} failure Failure description.
 * @returns {string|false}
 */
export function readableServerMessage( failure ) {
    if ( 'string' !== typeof failure.serverMessage || ( failure.code && GENERIC_CODES.includes( failure.code ) ) ) {
        return false;
    }

    const message = failure.serverMessage.trim();

    if ( message.length < 4 || message.length > 300 || /[<>{}]|\b(stack trace|fatal error|exception)\b/i.test( message ) ) {
        return false;
    }
    // Words with spaces between them, or a run of a script written without spaces (Chinese, Japanese, Thai).
    // A short Latin message needs 8 characters, so a code like "invalid_param" or a bare "Sorry." is not one.
    const sentence = ( 8 <= message.length && /\p{L}{2,}\s+\S/u.test( message ) ) || SPACELESS_SCRIPT.test( message );
    return sentence ? message : false;
}

/**
 * Title and plain text for a failure.
 *
 * @param {Object} failure Failure description.
 * @returns {{ type: string, title: string, message: string, login: boolean }}
 */
export function failureText( failure ) {
    const type = failureCase( failure );
    const texts = {
        example: [
            __wprm( 'Not available in the example' ),
            __wprm( 'Nothing is saved on your site while you look around the example. Start your own recipe to use this for real.' ),
        ],
        'logged-out': [
            __wprm( 'You have been logged out' ),
            __wprm( 'Log in again in a new tab, then come back here and try again. Anything you typed on this page is still here.' ),
        ],
        network: [
            __wprm( 'Your site could not be reached' ),
            __wprm( 'Check your internet connection and try again.' ),
        ],
        redirect: [
            __wprm( 'Your site redirected this request' ),
            __wprm( 'A redirect on your site sent this request to another address, so it did not go through. A redirect plugin or a rule set up by your host is often the cause.' ),
        ],
        'server-message': [
            __wprm( 'This did not go through' ),
            readableServerMessage( failure ),
        ],
        blocked: [
            __wprm( 'Blocked by your site\'s security' ),
            __wprm( 'Your site\'s security blocked this request. Your host or security plugin (for example Cloudflare or Wordfence) can allow it. The details below tell them what to allow.' ),
        ],
        'not-found': [
            __wprm( 'This could not be found' ),
            __wprm( 'WordPress could not find the address this request was sent to. Going to Settings > Permalinks and clicking Save Changes often fixes this.' ),
        ],
        'server-error': [
            __wprm( 'Your server ran into an error' ),
            __wprm( 'This did not go through. Wait a moment and try again. If it keeps happening, your host can find the cause with the details below.' ),
        ],
        'invalid-response': [
            __wprm( 'Your site sent an unreadable answer' ),
            __wprm( 'This did not go through. This is often caused by a warning from another plugin or the theme. Try again, and if it keeps happening, send us the details below.' ),
        ],
        generic: [
            __wprm( 'This did not go through' ),
            __wprm( 'Something went wrong while talking to your site. Try again, and if it keeps happening, send us the details below.' ),
        ],
    };
    const [ title, message ] = texts[ type ];

    return { type, title, message, inline: inlineMessage( type, message ), login: 'logged-out' === type, example: 'example' === type };
}

/**
 * The text for a failure shown in a screen's own status (RequestFailureInline.js), next to a
 * "Details" button instead of under the technical details: the notice's text where it does not
 * point at "the details below", its own short words where it does.
 *
 * @param {string} type    Case from failureCase().
 * @param {string} message The notice's text.
 * @returns {string}
 */
function inlineMessage( type, message ) {
    const texts = {
        blocked: __wprm( 'Your host or security plugin (for example Cloudflare or Wordfence) can allow it. Details tells them what to allow.' ),
        'server-error': __wprm( 'Wait a moment and try again. If it keeps happening, Details helps your host find the cause.' ),
        'invalid-response': __wprm( 'This is often caused by a warning from another plugin or the theme. Try again, and if it keeps happening, send us the Details.' ),
        generic: __wprm( 'Something went wrong while talking to your site. Try again, and if it keeps happening, send us the Details.' ),
    };
    return texts[ type ] || message;
}

/**
 * The plain sentence for a failure, for the alert() fallback. Never throws: when even the texts
 * cannot be built, it is the generic sentence.
 *
 * @param {Object} failure Failure description.
 * @returns {string}
 */
export function plainSentence( failure ) {
    try {
        const text = failureText( failure ).message;
        if ( 'string' === typeof text && text ) {
            return text;
        }
    } catch ( error ) {
        // Fall through to the generic sentence.
    }
    return 'Something went wrong while talking to your site. Try again.';
}

/**
 * Cut a string to at most length UTF-16 units without splitting a surrogate pair (an emoji, say).
 *
 * @param {string} text Text.
 * @param {number} length Most units to keep.
 * @returns {string}
 */
export function cutText( text, length ) {
    if ( text.length <= length ) {
        return text;
    }
    const code = text.charCodeAt( length - 1 );
    return text.substring( 0, 0xD800 <= code && code <= 0xDBFF ? length - 1 : length );
}

/**
 * Replace lone surrogates with U+FFFD, so encodeURIComponent() never throws on the text.
 *
 * @param {string} text Text.
 * @returns {string}
 */
export function wellFormed( text ) {
    return String( text ).replace( /([\uD800-\uDBFF][\uDC00-\uDFFF])|[\uD800-\uDFFF]/g, ( match, pair ) => pair || '\uFFFD' );
}

/**
 * Mask email addresses.
 *
 * @param {string} text Text.
 * @returns {string}
 */
export function maskEmails( text ) {
    return String( text ).replace( EMAIL, '[email removed]' );
}

/**
 * Remove query parameters that can carry a secret, and the fragment, also from addresses nested in a
 * parameter's value.
 *
 * @param {string} url Absolute or relative URL.
 * @param {number} depth How deep this address is nested, to stop at three levels.
 * @returns {string}
 */
export function stripSecrets( url, depth = 0 ) {
    if ( 'string' !== typeof url || ! url ) {
        return '';
    }

    const [ withoutHash ] = url.split( '#' );
    const index = withoutHash.indexOf( '?' );

    if ( -1 === index ) {
        return withoutHash;
    }

    const decode = ( value ) => {
        try {
            return decodeURIComponent( value.replace( /\+/g, ' ' ) );
        } catch ( error ) {
            return value;
        }
    };

    const kept = withoutHash.substring( index + 1 ).split( '&' ).filter( ( pair ) => pair && ! SECRET_PARAMETER.test( decode( pair.split( '=' )[ 0 ] ) ) ).map( ( pair ) => {
        const equals = pair.indexOf( '=' );
        if ( -1 === equals || depth >= 3 ) {
            return pair;
        }

        // A value that is itself an address or a query, like redirect_to=/wp-admin/post.php?_wpnonce=…
        const value = decode( pair.substring( equals + 1 ) );
        if ( ! /[?&=#]/.test( value ) ) {
            return pair;
        }
        const query = -1 === value.indexOf( '?' ) && -1 !== value.indexOf( '=' );
        const stripped = stripSecrets( query ? `?${ value }` : value, depth + 1 );
        const cleaned = query ? stripped.substring( 1 ) : stripped;
        return cleaned === value ? pair : `${ pair.substring( 0, equals ) }=${ encodeURIComponent( wellFormed( cleaned ) ) }`;
    } );

    return withoutHash.substring( 0, index ) + ( kept.length ? `?${ kept.join( '&' ) }` : '' );
}

/**
 * The REST route of an endpoint URL, like "/wp-recipe-maker/v1/recipe/12", with its safe query.
 *
 * @param {string} endpoint Requested URL.
 * @returns {string}
 */
export function restRoute( endpoint ) {
    const url = stripSecrets( endpoint );
    const plain = url.match( /\/wp-json(\/[^?]*)(\?.*)?$/ );

    if ( plain ) {
        return plain[ 1 ] + ( plain[ 2 ] || '' );
    }

    // Sites without pretty permalinks: ?rest_route=/wp-recipe-maker/v1/...
    const query = url.match( /[?&]rest_route=([^&]*)/ );
    if ( query ) {
        try {
            return decodeURIComponent( query[ 1 ] );
        } catch ( error ) {
            return query[ 1 ];
        }
    }
    return url;
}

/**
 * Two failures are the same when kind, route or action, and status match.
 *
 * @param {Object} failure Failure description.
 * @returns {string}
 */
export function failureKey( failure ) {
    const target = 'ajax' === failure.transport ? failure.action : restRoute( failure.endpoint || '' ).split( '?' )[ 0 ];
    return [ failure.kind, failure.method, target, failure.status ].join( '|' );
}

/**
 * The failures an open notice shows, before the first one.
 *
 * @returns {{ entries: Array, more: { keys: string[], count: number } }}
 */
export function emptyFailures() {
    return { entries: [], more: { keys: [], count: 0 } };
}

/**
 * Add a failure to the ones the open notice shows: a repeat raises its count, a different one is added.
 * Past MAX_ENTRIES different failures, further ones are only counted, in "more".
 *
 * @param {Object} failures From emptyFailures() or an earlier addFailure(): { entries: [ { key, failure, count } ], more }.
 * @param {Object} failure New failure description.
 * @returns {Object} New failures.
 */
export function addFailure( failures, failure ) {
    const { entries, more } = failures;
    const key = failureKey( failure );
    const index = entries.findIndex( ( entry ) => entry.key === key );

    if ( -1 !== index ) {
        return { entries: entries.map( ( entry, i ) => i === index ? { ...entry, count: entry.count + 1 } : entry ), more };
    }
    if ( entries.length >= MAX_ENTRIES ) {
        return { entries, more: { keys: more.keys.includes( key ) ? more.keys : [ ...more.keys, key ], count: more.count + 1 } };
    }
    return { entries: [ ...entries, { key, failure, count: 1 } ], more };
}

// A secret-looking name and its value, as JSON ("api_key": "…"), a query or form (license=…) or a header (Cookie: …).
const SECRET_VALUE = new RegExp( `("?[\\w-]*(?:${ SECRET_NAME }|(?<![a-z])(?:key|hash|o?auth|authorization|authentication)(?![a-z]))[\\w-]*"?\\s*[:=]\\s*)("[^"]*"|'[^']*'|[^\\s,;&}]+)`, 'gi' );

/**
 * A response body as plain text: no scripts, styles or tags, single spaces, nothing that looks like a token.
 *
 * @param {string} text Body text.
 * @returns {string}
 */
export function bodyExcerpt( text ) {
    if ( 'string' !== typeof text || ! text ) {
        return '';
    }

    const plain = maskEmails( text
        .replace( /<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ' )
        // A script or style cut off before its closing tag: everything after it is its content.
        .replace( /<(script|style)\b[\s\S]*$/i, ' ' )
        .replace( /<!--[\s\S]*?(-->|$)/g, ' ' )
        .replace( /<[^>]*>/g, ' ' )
        .replace( /&nbsp;/g, ' ' )
        // A whole Cookie header: every cookie on the line, not only the first.
        .replace( /\b((?:set-)?cookie\s*:)[^\r\n]*/gi, '$1 [removed]' )
        // What follows Bearer is a token. After Basic it is one when it has a digit or a base64 sign:
        // "Basic authentication required" is a sentence.
        .replace( /\b(bearer)\s+[\w.~+/=-]{8,}/gi, '$1 [removed]' )
        .replace( /\b(basic)\s+(?=[\w.~+/=-]*[\d+/=])[\w.~+/=-]{8,}/gi, '$1 [removed]' )
        .replace( SECRET_VALUE, '$1[removed]' )
        .replace( /\s+/g, ' ' )
        .trim() );

    return plain.length > BODY_EXCERPT_LENGTH ? `${ cutText( plain, BODY_EXCERPT_LENGTH ) }…` : plain;
}

const KIND_LABELS = {
    'logged-out': 'Logged out',
    network: 'Network error',
    'invalid-response': 'Unreadable response',
    http: 'HTTP error',
};

/**
 * One line for what failed: kind, method, route or action, status, redirect.
 * Kept in English, like the rest of the report, since it is meant for support and hosts.
 *
 * @param {Object} failure Failure description.
 * @returns {string}
 */
export function failureLine( failure ) {
    const target = 'ajax' === failure.transport ? `admin-ajax.php action ${ failure.action }` : `REST ${ restRoute( failure.endpoint || failure.url ) }`;
    const status = failure.status ? `${ failure.status }${ failure.statusText ? ` ${ failure.statusText }` : '' }` : 'no response';
    const redirected = failure.redirected ? `redirected to ${ stripSecrets( failure.url ) }` : 'not redirected';

    return `${ KIND_LABELS[ failure.kind ] || failure.kind }: ${ failure.method } ${ target } (${ status }, ${ redirected })`;
}

/**
 * What the report says about the site and browser, from wprm_admin and the window.
 *
 * @param {Object} win The window, or a stand-in in tests.
 * @returns {{ page: string, versions: string, browser: string }} Empty strings for what is not known.
 */
export function environment( win ) {
    const admin = win && win.wprm_admin ? win.wprm_admin : {};
    const info = admin.request_failure || {};
    const addons = admin.addons || {};
    const versions = [];

    if ( info.version ) {
        versions.push( `WP Recipe Maker ${ info.version }` );
    }
    if ( info.premium_version ) {
        const edition = addons.elite ? 'Elite' : addons.pro ? 'Pro' : 'Premium';
        versions.push( `Premium ${ info.premium_version } (${ edition })` );
    }
    if ( info.wp_version ) {
        versions.push( `WordPress ${ info.wp_version }` );
    }
    if ( info.php_version ) {
        versions.push( `PHP ${ info.php_version }` );
    }

    return {
        page: stripSecrets( win && win.location ? String( win.location.href ) : '' ),
        versions: versions.join( ', ' ),
        browser: win && win.navigator ? String( win.navigator.userAgent || '' ) : '',
    };
}

function entryLines( entry ) {
    const { failure } = entry;
    const lines = [ failureLine( failure ) ];

    if ( failure.code ) {
        lines.push( `Error code: ${ failure.code }` );
    }
    if ( failure.serverMessage ) {
        lines.push( `Server message: ${ bodyExcerpt( failure.serverMessage ) }` );
    }
    if ( failure.errorMessage && 'network' === failure.kind ) {
        lines.push( `Browser error: ${ failure.errorMessage }` );
    }
    if ( entry.count > 1 ) {
        lines.push( `Happened ${ entry.count } times` );
    }

    return lines;
}

/**
 * The plain-text report, in two parts: the lines support always needs, and the response excerpts.
 *
 * @param {Object} failures From addFailure().
 * @param {Object} env From environment().
 * @returns {{ essential: string, responses: string, text: string }}
 */
export function buildReport( failures, env ) {
    const { entries, more } = failures;
    const essential = [];

    entries.forEach( ( entry, index ) => {
        if ( index ) {
            essential.push( '' );
        }
        essential.push( ...entryLines( entry ) );
    } );

    if ( more.keys.length ) {
        const different = 1 === more.keys.length ? 'and 1 more failed request' : `and ${ more.keys.length } more failed requests`;
        essential.push( '', more.count > more.keys.length ? `${ different }, ${ more.count } times in all` : different );
    }

    // Leave out what is not known rather than an empty label.
    const site = [ [ 'Page', env.page ], [ 'Versions', env.versions ], [ 'Browser', env.browser ] ].filter( ( [ , value ] ) => value );
    if ( site.length ) {
        essential.push( '', ...site.map( ( [ label, value ] ) => `${ label }: ${ value }` ) );
    }

    const responses = entries
        .map( ( entry, index ) => {
            const excerpt = bodyExcerpt( entry.failure.bodyText );
            return excerpt ? `Response${ entries.length > 1 ? ` ${ index + 1 }` : '' }: ${ excerpt }` : '';
        } )
        .filter( Boolean )
        .join( '\n' );

    // No email address of the user or anyone else goes to support, wherever it came from.
    const essentialText = maskEmails( essential.join( '\n' ) );

    return {
        essential: essentialText,
        responses,
        text: responses ? `${ essentialText }\n\n${ responses }` : essentialText,
    };
}

function mailtoFor( subject, body ) {
    return `mailto:${ SUPPORT_EMAIL }?subject=${ encodeURIComponent( wellFormed( subject ) ) }&body=${ encodeURIComponent( wellFormed( body ) ) }`;
}

// Lines of a stack that are enough for support to find where it happened.
const STACK_LINES = 12;

/**
 * Text that may hold addresses and values from the page, like an error message or a stack, made safe
 * for a report: no email addresses, no secret query parameters in addresses, nothing that looks like
 * a token after a secret-looking name.
 *
 * @param {string} text Text.
 * @returns {string}
 */
export function scrubText( text ) {
    if ( 'string' !== typeof text || ! text ) {
        return '';
    }
    const withoutSecrets = text
        .replace( /\bhttps?:\/\/[^\s"'()<>]+/gi, ( url ) => stripSecrets( url ) )
        .replace( SECRET_VALUE, '$1[removed]' );
    return maskEmails( withoutSecrets );
}

/**
 * The first lines of a stack, without blank lines and indentation.
 *
 * @param {string} stack Stack text.
 * @returns {string[]}
 */
function stackLines( stack ) {
    const lines = String( stack || '' ).split( '\n' ).map( ( line ) => line.trim() ).filter( Boolean );
    return lines.length > STACK_LINES ? [ ...lines.slice( 0, STACK_LINES ), '…' ] : lines;
}

/**
 * The report for a crash an error boundary caught: what broke and where, then the same page,
 * versions and browser lines as a failed request, scrubbed the same way.
 *
 * @param {Object} crash { error, componentStack, module }.
 * @param {Object} env From environment().
 * @returns {{ essential: string, responses: string, text: string }}
 */
export function crashReport( crash, env ) {
    const error = crash && crash.error;
    const lines = [];
    let message = '';

    try {
        message = error ? String( error.name && error.message ? `${ error.name }: ${ error.message }` : error ) : 'Unknown error';
    } catch ( e ) {
        message = 'Unknown error';
    }

    lines.push( `Interface error${ crash && crash.module ? ` in ${ crash.module }` : '' }: ${ message }` );

    const errorStack = error && 'string' === typeof error.stack ? stackLines( error.stack ).filter( ( line ) => line !== message ) : [];
    if ( errorStack.length ) {
        lines.push( 'Stack:', ...errorStack );
    }
    const components = stackLines( crash && crash.componentStack );
    if ( components.length ) {
        lines.push( 'Component stack:', ...components );
    }

    const site = [ [ 'Page', env.page ], [ 'Versions', env.versions ], [ 'Browser', env.browser ] ].filter( ( [ , value ] ) => value );
    if ( site.length ) {
        lines.push( '', ...site.map( ( [ label, value ] ) => `${ label }: ${ value }` ) );
    }

    const text = scrubText( lines.join( '\n' ) );
    return { essential: text, responses: '', text };
}

/**
 * A mailto: link with as much of the report as fits in MAILTO_MAX_LENGTH characters: the essential
 * lines first, then the response excerpts, cut where needed.
 *
 * @param {Object} report From buildReport().
 * @returns {string}
 */
export function mailtoHref( report, subject = 'WP Recipe Maker request failed' ) {
    const intro = 'Hello, this happened on my site:\n\n';
    const cut = '\n[…]';
    const full = wellFormed( intro + report.text );

    if ( mailtoFor( subject, full ).length <= MAILTO_MAX_LENGTH ) {
        return mailtoFor( subject, full );
    }

    // Longest start of the body that still fits, found by halving: encoding makes lengths uneven.
    let low = 0;
    let high = full.length;
    while ( low < high ) {
        const middle = Math.ceil( ( low + high ) / 2 );
        if ( mailtoFor( subject, cutText( full, middle ) + cut ).length <= MAILTO_MAX_LENGTH ) {
            low = middle;
        } else {
            high = middle - 1;
        }
    }

    // cutText() never ends in the middle of a surrogate pair, which encodeURIComponent() refuses.
    return mailtoFor( subject, cutText( full, low ) + cut );
}

/**
 * The quiet lines under the main text: how often the first one happened, and how many different other
 * requests failed. How often each of those happened is only in the technical details.
 *
 * @param {Object} failures From addFailure().
 * @returns {string[]}
 */
export function repeatLines( failures ) {
    const { entries, more } = failures;
    const lines = [];

    if ( entries.length && entries[ 0 ].count > 1 ) {
        lines.push( __wprm( 'This happened %count% times.' ).replace( '%count%', entries[ 0 ].count ) );
    }

    const others = Math.max( 0, entries.length - 1 ) + more.keys.length;
    if ( 1 === others ) {
        lines.push( __wprm( 'Another request failed too. It is in the technical details.' ) );
    } else if ( others > 1 ) {
        lines.push( __wprm( '%count% other requests failed too. They are in the technical details.' ).replace( '%count%', others ) );
    }

    return lines;
}
