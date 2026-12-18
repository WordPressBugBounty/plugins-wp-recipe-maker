import { __wprm } from './Translations';

/**
 * While the example is open nothing may be written on the site (docs/plans/archive/20.0.0-onboarding.md,
 * 2.5). The example editor keeps everything in memory (admin-modal/config/storage.js,
 * startExampleSession()) and its Save goes to the example (recipe/index.js, saveExample()). This
 * guard is the second line: it answers every other request to this site that could write with a
 * refusal (code wprm_example, shown as "Not available in the example"), before it leaves the
 * browser: fetch, XMLHttpRequest (also jQuery and the media library) and sendBeacon.
 *
 * Both the example screen (Home) and the example editor (admin-modal) start it, from two bundles:
 * the state lives on window, so there is one guard and one count.
 *
 * Reading stays possible: GET requests, and the few POST routes that only read (searching,
 * parsing ingredients, the checks, the preview, the nutrition calculation's lookups).
 */

// POST routes that only read, matched on the address (also ?rest_route=). Some only read when
// their body says so: the unit connector creates the unit when asked to.
const READING_ROUTES = [
    { route: /\/wp-recipe-maker\/v1\/modal\/(suggest|check|ingredient\/parse)(\/|\?|&|$)/ },
    { route: /\/wp-recipe-maker\/v1\/utilities\/preview(\/|\?|&|$)/ },
    { route: /\/wp-recipe-maker\/v1\/manage\/recipe(\/|\?|&|$)/ },
    // Premium: POST reads the links of the recipe's ingredients and equipment, PUT saves them.
    { route: /\/wp-recipe-maker\/v1\/(ingredient-links|equipment-affiliate)(\/|\?|&|$)/ },
    { route: /\/wp-recipe-maker\/v1\/modal\/ingredient-unit\/connector(\/|\?|&|$)/, reads: ( body ) => ! jsonBody( body ).create },
    // Pro: the calculation window reads; only nutrition/remember stores something.
    { route: /\/wp-recipe-maker\/v1\/nutrition\/(prepare|lookup|label|calculated|calculated\/preview)(\/|\?|&|$)/ },
];

// A JSON request body as an object ({} when it is something else).
const jsonBody = ( body ) => {
    if ( 'string' !== typeof body ) {
        return {};
    }
    try {
        const parsed = JSON.parse( body );
        return parsed && 'object' === typeof parsed ? parsed : {};
    } catch ( e ) {
        return {};
    }
};

// The method a request really has: ApiWrapper and wp.apiFetch send PUT and DELETE as POST with
// an override header (or ?_method=).
const realMethod = ( method, url, headers ) => {
    let verb = ( method || 'GET' ).toUpperCase();
    const override = headers ? headers[ 'x-http-method-override' ] : '';
    if ( override ) {
        verb = String( override ).toUpperCase();
    }
    try {
        const fromUrl = new URL( url, window.location.href ).searchParams.get( '_method' );
        if ( fromUrl ) {
            verb = fromUrl.toUpperCase();
        }
    } catch ( e ) {
        // Keep the method.
    }
    return verb;
};

// Request headers as an object with lowercase names.
const headersOf = ( headers ) => {
    const result = {};
    if ( ! headers ) {
        return result;
    }
    if ( 'undefined' !== typeof Headers && headers instanceof Headers ) {
        headers.forEach( ( value, name ) => {
            result[ name.toLowerCase() ] = value;
        } );
        return result;
    }
    Object.keys( headers ).forEach( ( name ) => {
        result[ name.toLowerCase() ] = headers[ name ];
    } );
    return result;
};

// admin-ajax.php actions that only read.
const READING_ACTIONS = [ 'wprm_search_recipes', 'wprm_search_posts', 'wprm_search_lists', 'query-attachments', 'heartbeat' ];

// One guard per page, also when two bundles each have a copy of this file.
const state = ( () => {
    if ( ! window.wprmExampleGuardState ) {
        window.wprmExampleGuardState = { active: 0, original: null, blocked: [] };
    }
    return window.wprmExampleGuardState;
} )();
const blocked = state.blocked;

const sameSite = ( url ) => {
    try {
        return new URL( url, window.location.href ).origin === window.location.origin;
    } catch ( e ) {
        return true;
    }
};

const actionOf = ( url, body ) => {
    try {
        const fromUrl = new URL( url, window.location.href ).searchParams.get( 'action' );
        if ( fromUrl ) {
            return fromUrl;
        }
    } catch ( e ) {
        // Read the body instead.
    }
    if ( ! body ) {
        return '';
    }
    if ( 'undefined' !== typeof FormData && body instanceof FormData ) {
        return body.get( 'action' ) || '';
    }
    if ( body instanceof URLSearchParams ) {
        return body.get( 'action' ) || '';
    }
    if ( 'string' === typeof body ) {
        try {
            return new URLSearchParams( body ).get( 'action' ) || '';
        } catch ( e ) {
            return '';
        }
    }
    return '';
};

/**
 * Whether a request may go out while the example is open.
 *
 * @param {string} method  HTTP method.
 * @param {string} url     Address.
 * @param {*}      body    Body.
 * @param {Object} headers Request headers, lowercase names.
 * @return {boolean}
 */
export const mayPass = ( method, url, body, headers = {} ) => {
    const verb = realMethod( method, url, headers );
    if ( 'GET' === verb || 'HEAD' === verb || 'OPTIONS' === verb || ! sameSite( url ) ) {
        return true;
    }
    let decoded = String( url );
    try {
        decoded = decodeURIComponent( decoded );
    } catch ( e ) {
        // Keep it as it is.
    }
    if ( 'POST' === verb && READING_ROUTES.some( ( { route, reads } ) => route.test( decoded ) && ( ! reads || reads( body ) ) ) ) {
        return true;
    }
    if ( -1 !== decoded.indexOf( 'admin-ajax.php' ) ) {
        return READING_ACTIONS.includes( actionOf( url, body ) );
    }
    return false;
};

const refusal = () => JSON.stringify( { code: 'wprm_example', message: __wprm( 'Not available in the example. Nothing is saved on your site.' ), data: { status: 403 } } );

const install = () => {
    const original = {
        fetch: window.fetch,
        open: XMLHttpRequest.prototype.open,
        setRequestHeader: XMLHttpRequest.prototype.setRequestHeader,
        send: XMLHttpRequest.prototype.send,
        sendBeacon: navigator.sendBeacon,
    };
    state.original = original;

    window.fetch = function( input, init = {} ) {
        const url = 'string' === typeof input || input instanceof URL ? String( input ) : input.url;
        const method = init.method || ( input && 'object' === typeof input && input.method ) || 'GET';
        const headers = headersOf( init.headers || ( input && 'object' === typeof input && input.headers ) );
        if ( ! mayPass( method, url, init.body, headers ) ) {
            blocked.push( { method, url } );
            return Promise.resolve( new Response( refusal(), { status: 403, statusText: 'Forbidden', headers: { 'Content-Type': 'application/json' } } ) );
        }
        return original.fetch.apply( this, arguments );
    };

    XMLHttpRequest.prototype.open = function( method, url ) {
        this.wprmExample = { method, url, headers: {} };
        return original.open.apply( this, arguments );
    };
    XMLHttpRequest.prototype.setRequestHeader = function( name, value ) {
        if ( this.wprmExample ) {
            this.wprmExample.headers[ String( name ).toLowerCase() ] = value;
        }
        return original.setRequestHeader.apply( this, arguments );
    };
    XMLHttpRequest.prototype.send = function( body ) {
        const request = this.wprmExample || {};
        if ( state.active && ! mayPass( request.method, request.url, body, request.headers ) ) {
            blocked.push( { method: request.method, url: request.url } );
            const xhr = this;
            const answer = refusal();
            Object.defineProperty( xhr, 'readyState', { configurable: true, value: 4 } );
            Object.defineProperty( xhr, 'status', { configurable: true, value: 403 } );
            Object.defineProperty( xhr, 'statusText', { configurable: true, value: 'Forbidden' } );
            Object.defineProperty( xhr, 'responseText', { configurable: true, value: answer } );
            Object.defineProperty( xhr, 'response', { configurable: true, value: answer } );
            xhr.getAllResponseHeaders = () => 'content-type: application/json\r\n';
            xhr.getResponseHeader = ( name ) => ( 'content-type' === String( name ).toLowerCase() ? 'application/json' : null );
            window.setTimeout( () => {
                [ 'readystatechange', 'load', 'loadend' ].forEach( ( type ) => {
                    const handler = xhr[ `on${ type }` ];
                    if ( 'function' === typeof handler ) {
                        handler.call( xhr, new Event( type ) );
                    }
                    xhr.dispatchEvent( new Event( type ) );
                } );
            }, 0 );
            return undefined;
        }
        return original.send.apply( this, arguments );
    };

    if ( original.sendBeacon ) {
        navigator.sendBeacon = function( url, data ) {
            if ( ! mayPass( 'POST', url, data ) ) {
                blocked.push( { method: 'POST', url } );
                return true;
            }
            return original.sendBeacon.apply( navigator, arguments );
        };
    }
};

const uninstall = () => {
    const original = state.original;
    window.fetch = original.fetch;
    XMLHttpRequest.prototype.open = original.open;
    XMLHttpRequest.prototype.setRequestHeader = original.setRequestHeader;
    XMLHttpRequest.prototype.send = original.send;
    if ( original.sendBeacon ) {
        navigator.sendBeacon = original.sendBeacon;
    }
    state.original = null;
};

/**
 * Start guarding. Returns the function that stops it again.
 *
 * @return {Function} Stop.
 */
export const guardExample = () => {
    if ( ! state.active ) {
        install();
    }
    state.active++;
    window.wprmExampleGuard = { blocked };

    let stopped = false;
    return () => {
        if ( stopped ) {
            return;
        }
        stopped = true;
        state.active--;
        if ( ! state.active ) {
            uninstall();
        }
    };
};

/**
 * Whether the example guard is on.
 *
 * @return {boolean}
 */
export const isExampleGuarded = () => 0 < state.active;
