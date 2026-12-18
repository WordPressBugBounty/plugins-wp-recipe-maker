/**
 * "Connect to WPRM Kitchen" in a window, without leaving the page (docs/plans/archive/20.0.0-onboarding.md,
 * round 6, part A). Shared by the onboarding's look step (in the recipe editor's dialog frame) and
 * the Template Editor (in its own dialog); the full WPRM Kitchen page keeps its own panel
 * (admin-settings/settings/special/KitchenConnection.js), which uses callKitchen() too.
 *
 * Kitchen cannot be shown in a frame, so its part (log in or create an account, choose a workspace,
 * approve) runs in a small browser window of its own, opened in the click so popup blockers let it
 * through. The pairing is started with `window: true`: Kitchen sends that small window back to the
 * WPRM Kitchen page, which finishes the connection there and closes itself
 * (admin-settings/KitchenWindowReturn.js). This page asks the plugin for the connection's state
 * every two seconds and when it gets focus. When the callback arrived but the small window is gone
 * before finishing, this page finishes the connection itself (the server allows that once).
 */
import React, { useEffect, useRef, useState } from 'react';

import ApiWrapper from 'Shared/ApiWrapper';
import '../../css/admin/shared/kitchen-connect.scss';
import { __wprm } from 'Shared/Translations';
import { inlineFailureText, showRequestFailureDetails } from 'Shared/RequestFailure';

const fill = ( text, values ) => text.replace( /%([a-z]+)%/g, ( match, key ) => ( Object.prototype.hasOwnProperty.call( values, key ) ? values[ key ] : match ) );

const WINDOW_NAME = 'wprm-kitchen-connect';
const WINDOW_FEATURES = 'popup=yes,width=560,height=760';
// How often the state is asked while waiting.
const POLL = 2000;
// After the callback arrived: how long the small window gets to finish, once closed or still open.
const GRACE_CLOSED = 3000;
const GRACE_OPEN = 15000;

/**
 * A request to the plugin's own Kitchen endpoint (wp-recipe-maker/v1/app/kitchen). A failure is
 * shown by the caller, with Details, instead of the shared notice: it rejects with the server's
 * message (Kitchen's errors are written for the user) or the shared notice's words, its code, and
 * the failure for Details.
 *
 * @param {string}       path   Path after app/kitchen, like '/connect'.
 * @param {string}       method HTTP method.
 * @param {Object|false} body   JSON body.
 * @return {Promise<Object>} The status.
 */
export const callKitchen = ( path = '', method = 'GET', body = false ) => {
    const endpoints = window.wprm_admin && window.wprm_admin.endpoints ? window.wprm_admin.endpoints : {};
    let failure = false;

    return ApiWrapper.call( `${ endpoints.app }/kitchen${ path }`, method, body, {
        onFailure: ( description ) => {
            failure = description;
        },
    } ).then( ( answer ) => {
        if ( failure || ! answer ) {
            const text = failure ? inlineFailureText( failure ) : null;
            const requestError = new Error( text ? text.summary : __wprm( 'WPRM Kitchen could not complete the request.' ) );
            requestError.code = failure && failure.code ? failure.code : 'wprm_kitchen_unknown_error';
            requestError.failure = failure;
            throw requestError;
        }

        return true === answer ? {} : answer;
    } );
};

/**
 * Whether an address is on Kitchen's origin as the plugin has it: the small window is only ever
 * sent to the authorize address the plugin's server returned.
 *
 * @param {string} url    Address.
 * @param {string} origin Kitchen's origin from the status.
 * @return {boolean}
 */
const onKitchen = ( url, origin ) => {
    try {
        return !! origin && new URL( url ).origin === new URL( origin ).origin;
    } catch ( e ) {
        return false;
    }
};

/**
 * Open the small window, empty, in the click itself. It says what is coming until its address is
 * set, and gets no way back to this page (no opener).
 *
 * @return {Window|null} The window, or null when the browser blocked it.
 */
const openSmallWindow = () => {
    let opened = null;
    try {
        opened = window.open( '', WINDOW_NAME, WINDOW_FEATURES );
    } catch ( e ) {
        opened = null;
    }
    if ( ! opened ) {
        return null;
    }
    try {
        opened.opener = null;
        opened.document.title = 'WPRM Kitchen';
        opened.document.body.style.cssText = 'font: 15px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #50575e; padding: 32px;';
        opened.document.body.textContent = __wprm( 'Opening WPRM Kitchen…' );
    } catch ( e ) {
        // A window left open by an earlier try may already show Kitchen.
    }
    return opened;
};

/**
 * The connection's steps and what each does.
 *
 * @param {Function} onConnected Called once connected, with the status.
 * @param {string}   entryPoint  Which screen starts the connection ('template_editor', 'onboarding',
 *                               'dashboard'), passed on to Kitchen for its signup attribution.
 * @return {Object}
 */
export const useKitchenConnect = ( onConnected, entryPoint = '' ) => {
    const [ phase, setPhase ] = useState( 'loading' );
    const [ status, setStatus ] = useState( null );
    const [ failure, setFailure ] = useState( null );
    const [ blocked, setBlocked ] = useState( false );
    const [ authorizeUrl, setAuthorizeUrl ] = useState( '' );
    // Re-render while waiting, so "Show" and "Open again" follow the small window.
    const [ , setTick ] = useState( 0 );
    const small = useRef( null );
    const callbackSeen = useRef( 0 );
    // Answers in a row that say nothing is pending, after the callback was seen or while the small
    // window is open: one can fall between the steps of a completion elsewhere, so it is not final.
    const strays = useRef( 0 );
    const asking = useRef( false );
    const finished = useRef( false );
    const mounted = useRef( true );
    const connectedCallback = useRef( onConnected );
    connectedCallback.current = onConnected;

    useEffect( () => () => {
        mounted.current = false;
    }, [] );

    const fail = ( error ) => {
        if ( ! mounted.current ) {
            return;
        }
        setFailure( {
            message: error && error.message ? error.message : __wprm( 'WPRM Kitchen could not complete the request.' ),
            failure: error && error.failure ? error.failure : null,
        } );
        setPhase( 'failed' );
    };

    const done = ( data ) => {
        if ( finished.current || ! mounted.current ) {
            return;
        }
        finished.current = true;
        setStatus( data );
        setPhase( 'connected' );
        // The small window closes itself; one left open (a slow browser) is closed here.
        if ( small.current && ! small.current.closed ) {
            try {
                small.current.close();
            } catch ( e ) {
                // Not ours to close any more.
            }
        }
        // A moment to read "Connected", then on to what the person wanted.
        window.setTimeout( () => {
            if ( mounted.current && connectedCallback.current ) {
                connectedCallback.current( data );
            }
        }, 900 );
    };

    // Finish the connection from this page: the callback arrived and nothing finished it. When the
    // small window finished it in the meantime, the server refuses the second try and the state
    // says connected.
    const complete = () => {
        setPhase( 'finishing' );
        callKitchen( '/complete', 'POST' ).then( done ).catch( ( error ) => {
            callKitchen().then( ( data ) => {
                if ( data && data.connected ) {
                    done( data );
                } else if ( data && 'completing' === data.state ) {
                    // The small window is finishing it: wait for that.
                    setStatus( data );
                    setPhase( 'waiting' );
                } else {
                    fail( error );
                }
            } ).catch( () => fail( error ) );
        } );
    };

    const read = ( data ) => {
        setStatus( data );
        if ( data.connected ) {
            done( data );
            return;
        }
        if ( 'completing' === data.state ) {
            // Finishing somewhere else (the small window): keep waiting for the connection.
            strays.current = 0;
            if ( ! callbackSeen.current ) {
                callbackSeen.current = Date.now();
            }
            return;
        }
        if ( 'disconnected' === data.state && strays.current < 1 && ( callbackSeen.current || ( small.current && ! small.current.closed ) ) ) {
            strays.current += 1;
            return;
        }
        strays.current = 0;
        if ( 'callback_received' === data.state ) {
            if ( ! callbackSeen.current ) {
                callbackSeen.current = Date.now();
            }
            const waited = Date.now() - callbackSeen.current;
            const gone = ! small.current || small.current.closed;
            if ( ( gone && waited >= GRACE_CLOSED ) || waited >= GRACE_OPEN ) {
                complete();
            }
            return;
        }
        if ( 'awaiting_kitchen' === data.state ) {
            if ( data.authorize_url && onKitchen( data.authorize_url, data.kitchen_origin ) ) {
                setAuthorizeUrl( data.authorize_url );
            }
            return;
        }
        // The pairing ended somewhere else: cancelled, expired or refused.
        fail( { message: data.error && data.error.message ? data.error.message : __wprm( 'The connection was not finished. Try again.' ) } );
    };

    // The state when the window opens: an attempt of a moment ago goes on where it was.
    useEffect( () => {
        callKitchen().then( ( data ) => {
            if ( ! mounted.current ) {
                return;
            }
            setStatus( data );
            if ( data.connected ) {
                done( data );
            } else if ( 'awaiting_kitchen' === data.state && data.authorize_url && onKitchen( data.authorize_url, data.kitchen_origin ) ) {
                setAuthorizeUrl( data.authorize_url );
                setPhase( 'waiting' );
            } else if ( 'callback_received' === data.state || 'completing' === data.state ) {
                setPhase( 'waiting' );
            } else {
                setPhase( 'ready' );
            }
        } ).catch( fail );
    }, [] );

    // While waiting: ask every two seconds and when this page gets focus.
    useEffect( () => {
        if ( 'waiting' !== phase ) {
            return undefined;
        }
        const ask = () => {
            setTick( ( tick ) => tick + 1 );
            if ( asking.current ) {
                return;
            }
            asking.current = true;
            callKitchen().then( ( data ) => {
                asking.current = false;
                if ( mounted.current ) {
                    read( data );
                }
            } ).catch( () => {
                // A missed answer: the next one decides.
                asking.current = false;
            } );
        };
        const timer = window.setInterval( ask, POLL );
        window.addEventListener( 'focus', ask );
        return () => {
            window.clearInterval( timer );
            window.removeEventListener( 'focus', ask );
        };
    }, [ phase ] );

    const connect = () => {
        // In the click: a window opened after the answer would be blocked.
        small.current = openSmallWindow();
        setBlocked( ! small.current );
        setFailure( null );
        setPhase( 'starting' );
        callbackSeen.current = 0;
        strays.current = 0;
        callKitchen( '/connect', 'POST', entryPoint ? { window: true, entry_point: entryPoint } : { window: true } ).then( ( data ) => {
            setStatus( data );
            if ( ! data.authorize_url || ! onKitchen( data.authorize_url, data.kitchen_origin ) ) {
                if ( small.current && ! small.current.closed ) {
                    small.current.close();
                }
                fail( { message: __wprm( 'WPRM Kitchen did not return a login URL. Please try again.' ) } );
                return;
            }
            setAuthorizeUrl( data.authorize_url );
            if ( small.current && ! small.current.closed ) {
                small.current.location.href = data.authorize_url;
                small.current.focus();
            } else {
                setBlocked( true );
            }
            setPhase( 'waiting' );
        } ).catch( ( error ) => {
            if ( small.current && ! small.current.closed ) {
                small.current.close();
            }
            fail( error );
        } );
    };

    // Bring the small window to the front, or open it again (also after a blocked one).
    const showSmallWindow = () => {
        if ( small.current && ! small.current.closed ) {
            small.current.focus();
            return;
        }
        // As the first time: opened empty without a way back to this page, then sent to the
        // address the server gave.
        const opened = authorizeUrl && onKitchen( authorizeUrl, status && status.kitchen_origin ) ? openSmallWindow() : null;
        if ( opened ) {
            try {
                opened.location.href = authorizeUrl;
                opened.focus();
            } catch ( e ) {
                // It goes on in the window as it is.
            }
        }
        small.current = opened;
        setBlocked( ! opened );
        setTick( ( tick ) => tick + 1 );
    };

    const cancel = () => {
        if ( small.current && ! small.current.closed ) {
            small.current.close();
        }
        small.current = null;
        setPhase( 'starting' );
        return callKitchen( '/cancel', 'POST' ).then( ( data ) => {
            setStatus( data );
            setBlocked( false );
            setAuthorizeUrl( '' );
            setPhase( 'ready' );
        } ).catch( fail );
    };

    return {
        phase,
        status,
        failure,
        blocked,
        authorizeUrl,
        smallWindowOpen: !! small.current && ! small.current.closed,
        connect,
        cancel,
        showSmallWindow,
    };
};

/**
 * The window's title, content and buttons for each step, drawn by the caller's own window frame.
 *
 * @param {Object}   props
 * @param {string}   props.designName  The design the person wants, or ''.
 * @param {string}   props.entryPoint  Which screen starts the connection (see useKitchenConnect).
 * @param {Function} props.onConnected Once connected, with the status.
 * @param {Function} props.children    ( { title, content, actions, busy, waiting, cancel } ) => frame.
 * @return {JSX.Element}
 */
export const KitchenConnectPanel = ( { designName = '', entryPoint = '', onConnected, children } ) => {
    const connection = useKitchenConnect( onConnected, entryPoint );
    const { phase, status, failure, blocked, authorizeUrl } = connection;
    const busy = [ 'loading', 'starting', 'finishing' ].includes( phase );
    // Finishing here, or in the small window (the server says "completing"): nothing to cancel.
    const finishing = 'finishing' === phase || ( 'waiting' === phase && status && 'completing' === status.state );

    let title = __wprm( 'Connect to WPRM Kitchen' );
    let content = null;
    let actions = null;

    if ( 'connected' === phase ) {
        const workspace = status && status.connection && status.connection.workspace_name ? status.connection.workspace_name : '';
        title = __wprm( 'Connected to WPRM Kitchen' );
        content = (
            <div className="wprm-kitchen-connect" role="status">
                <p className="wprm-kitchen-connect-lead">{ __wprm( 'Connected to WPRM Kitchen.' ) }</p>
                { workspace && <p>{ __wprm( 'Workspace: %s' ).replace( /%(?:1\$)?s/g, () => workspace ) }</p> }
                { designName && <p>{ fill( __wprm( 'Next: %name% is added to your site.' ), { name: designName } ) }</p> }
            </div>
        );
    } else if ( 'waiting' === phase || ( 'finishing' === phase ) ) {
        content = (
            <div className="wprm-kitchen-connect" role="status">
                <p className="wprm-kitchen-connect-lead">
                    <span className="wprm-kitchen-connect-spinner" aria-hidden="true" />
                    { finishing ? __wprm( 'Finishing the connection…' ) : __wprm( 'Waiting for WPRM Kitchen…' ) }
                </p>
                <p>{ __wprm( 'Log in or create a free account in the small window, choose a workspace and approve. This window goes on by itself when you are done.' ) }</p>
                {
                    blocked && authorizeUrl
                    &&
                    <p className="wprm-kitchen-connect-blocked">
                        { __wprm( 'Your browser did not open the small window.' ) }{ ' ' }
                        <a href={ authorizeUrl } target="_blank" rel="noopener noreferrer">{ __wprm( 'Open WPRM Kitchen in a new tab' ) }</a>
                    </p>
                }
            </div>
        );
        if ( 'waiting' === phase && ! finishing ) {
            actions = (
                <>
                    <button type="button" className="button" onClick={ connection.cancel }>{ __wprm( 'Cancel' ) }</button>
                    {
                        ! blocked
                        &&
                        <button type="button" className="button button-primary" onClick={ connection.showSmallWindow }>
                            { connection.smallWindowOpen ? __wprm( 'Show the WPRM Kitchen window' ) : __wprm( 'Open the WPRM Kitchen window again' ) }
                        </button>
                    }
                </>
            );
        }
    } else {
        const error = 'failed' === phase && failure ? failure : ( 'ready' === phase && status && status.error && status.error.message ? { message: status.error.message } : null );
        content = (
            <div className="wprm-kitchen-connect">
                <p className="wprm-kitchen-connect-lead">
                    {
                        designName
                        ? fill( __wprm( '%name% comes from WPRM Kitchen, the online workspace for WP Recipe Maker sites. Its templates are added to your site from there, so this site needs to be connected first.' ), { name: designName } )
                        : __wprm( 'WPRM Kitchen is the online workspace for WP Recipe Maker sites. Its templates are added to your site from there, so this site needs to be connected first.' )
                    }
                </p>
                <p>{ __wprm( 'A small window opens where you log in to WPRM Kitchen or create a free account, and choose a workspace. This page stays where it is.' ) }</p>
                {
                    // What connecting shares, as it is on this site: recipes and analytics counts
                    // only with Premium active (the app routes for them need it).
                    status
                    &&
                    <p className="wprm-kitchen-connect-muted">
                        {
                            false === status.premium_active
                            ? __wprm( 'Connecting lets WPRM Kitchen add its templates to this site. Your recipes and the daily analytics counts per recipe, post and action are only shared with WPRM Kitchen once WP Recipe Maker Premium is active. Individual events, visitor identifiers, IP addresses and user agents stay in WordPress.' )
                            : __wprm( 'Connecting grants WPRM Kitchen access to recipes, templates and other supported features, and syncs daily analytics counts per recipe, post and action. Individual events, visitor identifiers, IP addresses and user agents stay in WordPress.' )
                        }
                    </p>
                }
                {
                    error
                    &&
                    <p className="wprm-kitchen-connect-error" role="alert">
                        { error.message }
                        { error.failure ? <> <button type="button" className="button-link" onClick={ () => showRequestFailureDetails( error.failure ) }>{ __wprm( 'Details' ) }</button></> : null }
                    </p>
                }
            </div>
        );
        actions = (
            <button type="button" className="button button-primary" onClick={ connection.connect } disabled={ busy }>
                { busy ? __wprm( 'Working…' ) : __wprm( 'Connect to WPRM Kitchen' ) }
            </button>
        );
    }

    return children( {
        title,
        content,
        actions,
        busy: busy && 'loading' !== phase,
        // Closing the window now cancels the pairing (not while it is being finished).
        waiting: 'waiting' === phase && ! finishing,
        cancel: connection.cancel,
    } );
};
