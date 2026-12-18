import React, { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { __wprm } from 'Shared/Translations';
import { callKitchen } from 'Shared/KitchenConnect';
import { showRequestFailureDetails } from 'Shared/RequestFailure';
import { alertDialog, confirmDialog } from 'Shared/DialogRequest';

const KitchenConnection = (props) => {
    const [status, setStatus] = useState(false);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');
    // The failed request behind the message, for Details: { message, failure }.
    const [failure, setFailure] = useState(false);
    const completionStarted = useRef(false);

    const updateStatus = (data) => {
        setStatus(data);
        setLoading(false);
        if ( props.onStatusChange ) {
            props.onStatusChange(data);
        }
    };

    const handleError = (error) => {
        const text = error && error.message ? error.message : __wprm( 'WPRM Kitchen could not complete the request.' );
        setMessage(text);
        setFailure(error && error.failure ? { message: text, failure: error.failure } : false);
        setBusy(false);
        setLoading(false);
    };

    const refreshStatus = () => {
        setLoading(true);
        callKitchen().then(updateStatus).catch(handleError);
    };

    useEffect(() => {
        refreshStatus();
    }, []);

    useEffect(() => {
        if ( status && 'complete' === status.action_required && ! completionStarted.current ) {
            completionStarted.current = true;
            setBusy(true);
            setMessage(__wprm( 'Finishing the secure connection...' ));
            callKitchen('/complete', 'POST').then((data) => {
                setMessage(__wprm( 'WPRM Kitchen is connected.' ));
                setBusy(false);
                updateStatus(data);
            }).catch(handleError);
        }
    }, [status]);

    // Being finished somewhere else (the connect window's small window): ask again shortly.
    useEffect(() => {
        if ( ! status || 'completing' !== status.state ) {
            return undefined;
        }
        const timer = window.setTimeout(() => {
            callKitchen().then(updateStatus).catch(handleError);
        }, 1500);
        return () => window.clearTimeout(timer);
    }, [status]);

    const ensureSettingsSaved = () => {
        if ( props.settingsChanged ) {
            alertDialog( {
                title: __wprm( 'Save your changes first' ),
                message: __wprm( 'Please save or cancel your settings changes before managing the WPRM Kitchen connection.' ),
            } );
            return false;
        }

        return true;
    };

    const connect = () => {
        if ( ! ensureSettingsSaved() ) {
            return;
        }

        setBusy(true);
        setMessage(__wprm( 'Creating a secure WPRM Kitchen pairing...' ));
        callKitchen('/connect', 'POST', { entry_point: props.entryPoint || 'settings' }).then((data) => {
            updateStatus(data);
            if ( data.authorize_url ) {
                window.location.assign(data.authorize_url);
            } else {
                setBusy(false);
                setMessage(__wprm( 'WPRM Kitchen did not return a login URL. Please try again.' ));
            }
        }).catch(handleError);
    };

    const approve = () => {
        if ( ! ensureSettingsSaved() ) {
            return;
        }

        setBusy(true);
        setMessage(__wprm( 'Approving and exchanging credentials securely...' ));
        callKitchen('/approve', 'POST').then((data) => {
            setBusy(false);
            setMessage(__wprm( 'WPRM Kitchen is connected.' ));
            updateStatus(data);
            if ( data.kitchen_return_url ) {
                window.location.assign(data.kitchen_return_url);
            }
        }).catch(handleError);
    };

    const cancel = () => {
        setBusy(true);
        callKitchen('/cancel', 'POST').then((data) => {
            setBusy(false);
            setMessage(__wprm( 'The pending pairing was cancelled.' ));
            updateStatus(data);
        }).catch(handleError);
    };

    const testConnection = () => {
        setBusy(true);
        setMessage(__wprm( 'Testing the signed connection...' ));
        callKitchen('/test', 'POST').then((data) => {
            setBusy(false);
            setMessage(data.test && data.test.ok ? __wprm( 'The signed WPRM Kitchen connection is working.' ) : __wprm( 'The connection test completed.' ));
            updateStatus(data);
        }).catch(handleError);
    };

    const disconnect = async () => {
        if ( ! ensureSettingsSaved() || ! await confirmDialog( {
            title: __wprm( 'Disconnect WPRM Kitchen?' ),
            message: __wprm( 'Its access to this site stops right away.' ),
            confirmLabel: __wprm( 'Disconnect' ),
            destructive: true,
        } ) ) {
            return;
        }

        setBusy(true);
        setMessage(__wprm( 'Revoking the WPRM Kitchen connection...' ));
        callKitchen('', 'DELETE').then((data) => {
            setBusy(false);
            setMessage(data.warning ? __wprm( 'Disconnected locally. %s' ).replace( /%(?:1\$)?s/g, () => data.warning.message ) : __wprm( 'WPRM Kitchen was disconnected.' ));
            updateStatus(data);
        }).catch(handleError);
    };

    if ( loading ) {
        return <div className="wprm-setting-kitchen-connection" role="status">{ __wprm( 'Loading WPRM Kitchen connection...' ) }</div>;
    }

    const state = status ? status.state : 'error';
    const error = status && status.error ? status.error.message : '';

    const connection = status && status.connection;
    const free = status && false === status.premium_active;
    let notice;
    if ( 'connected' === state ) {
        notice = free
            ? __wprm( 'WPRM Kitchen can add templates to this site. Sharing recipes and analytics requires WP Recipe Maker Premium. Disconnect to revoke access.' )
            : __wprm( 'This connection grants WPRM Kitchen access to recipes, templates and other supported features, and syncs daily analytics counts per recipe, post and action. Individual events, visitor identifiers, IP addresses and user agents stay in WordPress. Disconnect to revoke access and stop syncing.' );
    } else {
        notice = free
            ? __wprm( 'Connecting lets WPRM Kitchen add its templates to this site. Your recipes and the daily analytics counts per recipe, post and action are only shared with WPRM Kitchen once WP Recipe Maker Premium is active. Individual events, visitor identifiers, IP addresses and user agents stay in WordPress.' )
            : __wprm( 'Connecting grants WPRM Kitchen access to recipes, templates and other supported features, and syncs daily analytics counts per recipe, post and action. Individual events, visitor identifiers, IP addresses and user agents stay in WordPress.' );
    }

    const details = failure && failure.message === message ? <button type="button" className="button-link" onClick={() => showRequestFailureDetails(failure.failure)}>{ __wprm( 'Details' ) }</button> : null;
    const statusError = 'error' === state ? error || message || __wprm( 'The WPRM Kitchen connection could not be completed.' ) : '';

    return (
        <div className="wprm-setting-kitchen-connection">
            <div role="status" className={`wprm-setting-kitchen-status wprm-setting-kitchen-status-${state}`}>
                {
                    'connected' === state
                    ?
                    <React.Fragment>
                        <strong>{ __wprm( 'Connected' ) }</strong>
                        {connection && connection.workspace_name ? <span>{ __wprm( 'Workspace: %s' ).replace( /%(?:1\$)?s/g, () => connection.workspace_name ) }</span> : null}
                        {connection && connection.connected_at ? <span>{ __wprm( 'Since %s' ).replace( /%(?:1\$)?s/g, () => connection.connected_at ) }</span> : null}
                    </React.Fragment>
                    : null
                }
                {
                    'awaiting_kitchen' === state
                    ?
                    <React.Fragment>
                        <strong>{ __wprm( 'Waiting for WPRM Kitchen approval' ) }</strong>
                        <span>{ __wprm( 'Log in and choose a workspace to continue. This pairing expires shortly.' ) }</span>
                    </React.Fragment>
                    : null
                }
                {
                    'awaiting_approval' === state
                    ?
                    <React.Fragment>
                        <strong>{ __wprm( 'Approval required' ) }</strong>
                        <span>{ __wprm( 'WPRM Kitchen is requesting access to this site. Only approve if you started this connection.' ) }</span>
                    </React.Fragment>
                    : null
                }
                {
                    'callback_received' === state || 'completing' === state
                    ?
                    <React.Fragment>
                        <strong>{ __wprm( 'Finishing connection' ) }</strong>
                        <span>{ __wprm( 'The one-time Kitchen approval was received and is being exchanged securely.' ) }</span>
                    </React.Fragment>
                    : null
                }
                {
                    'error' === state
                    ?
                    <React.Fragment>
                        <strong>{ __wprm( 'Connection error' ) }</strong>
                        <span>{statusError} {statusError === message && details}</span>
                    </React.Fragment>
                    : null
                }
                {
                    'disconnected' === state
                    ?
                    <React.Fragment>
                        <strong>{ __wprm( 'Not connected' ) }</strong>
                        <span>{ __wprm( 'Connect this WordPress site to a WPRM Kitchen workspace.' ) }</span>
                    </React.Fragment>
                    : null
                }
            </div>
            <div className="wprm-setting-kitchen-notice">
                {notice}
            </div>
            {message && message !== statusError ? <div role="status" className={`wprm-setting-kitchen-message${details ? ' wprm-setting-kitchen-message-error' : ''}`}>
                {message} {details}
            </div> : null}
            <div className="wprm-setting-kitchen-actions">
                {
                    'disconnected' === state || 'error' === state
                    ?
                    <button className="button button-primary button-compact" disabled={busy} onClick={(event) => { event.preventDefault(); connect(); }}>
                        {busy ? __wprm( 'Working...' ) : __wprm( 'Connect to WPRM Kitchen' )}
                    </button>
                    : null
                }
                {
                    'awaiting_kitchen' === state && status.authorize_url
                    ?
                    <a className="button button-primary button-compact" href={status.authorize_url}>{ __wprm( 'Continue in WPRM Kitchen' ) }</a>
                    : null
                }
                {
                    'awaiting_approval' === state
                    ?
                    <button className="button button-primary button-compact" disabled={busy} onClick={(event) => { event.preventDefault(); approve(); }}>
                        {busy ? __wprm( 'Working...' ) : __wprm( 'Approve connection' )}
                    </button>
                    : null
                }
                {
                    [ 'awaiting_kitchen', 'awaiting_approval', 'callback_received' ].includes(state)
                    ?
                    <button className="button button-secondary button-compact" disabled={busy} onClick={(event) => { event.preventDefault(); cancel(); }}>{ __wprm( 'Cancel' ) }</button>
                    : null
                }
                {
                    'connected' === state
                    ?
                    <React.Fragment>
                        <button className="button button-secondary button-compact" disabled={busy} onClick={(event) => { event.preventDefault(); testConnection(); }}>{ __wprm( 'Test connection' ) }</button>
                        <button className="button button-secondary button-compact" disabled={busy} onClick={(event) => { event.preventDefault(); disconnect(); }}>{ __wprm( 'Disconnect' ) }</button>
                    </React.Fragment>
                    : null
                }
            </div>
        </div>
    );
};

KitchenConnection.propTypes = {
    settingsChanged: PropTypes.bool.isRequired,
    onStatusChange: PropTypes.func,
    // Which screen this is, for Kitchen's signup attribution: 'kitchen_page' on the WPRM Kitchen
    // page, 'settings' (the default) in the settings.
    entryPoint: PropTypes.string,
};

export default KitchenConnection;
