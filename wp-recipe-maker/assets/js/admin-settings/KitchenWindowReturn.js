import React, { useEffect, useState } from 'react';

import { __wprm } from 'Shared/Translations';
import { callKitchen } from 'Shared/KitchenConnect';
import { showRequestFailureDetails } from 'Shared/RequestFailure';

/**
 * The WPRM Kitchen page in the small window of the connect window (Shared/KitchenConnect.js):
 * Kitchen sent this window back with the one-time code, and the callback added
 * wprm_kitchen_window=1 because the pairing was started there. The page under it stays as it is;
 * this covers it with a short message, finishes the connection as the page does, and closes the
 * window. The page that opened it sees the connection on its next check.
 *
 * @return {JSX.Element}
 */
const KitchenWindowReturn = ( { onNothingToFinish } ) => {
    const [ state, setState ] = useState( { step: 'finishing', error: null } );

    useEffect( () => {
        let stopped = false;
        let tries = 0;
        const connected = () => {
            setState( { step: 'connected', error: null } );
            window.setTimeout( () => window.close(), 1200 );
        };
        const failed = ( error ) => setState( { step: 'failed', error } );
        // The page that opened this window is finishing it: ask again until that is done.
        const later = ( next, error ) => {
            tries += 1;
            if ( tries > 60 ) {
                failed( error );
                return;
            }
            window.setTimeout( () => ! stopped && next(), 1000 );
        };
        const check = () => {
            callKitchen().then( ( status ) => {
                if ( stopped ) {
                    return null;
                }
                if ( status.connected ) {
                    connected();
                    return null;
                }
                if ( 'completing' === status.state ) {
                    later( check, null );
                    return null;
                }
                if ( 'complete' !== status.action_required ) {
                    if ( 'disconnected' === status.state && onNothingToFinish ) {
                        // Nothing to finish here and no connection: not a return from Kitchen.
                        onNothingToFinish();
                        return null;
                    }
                    failed( { message: status.error && status.error.message ? status.error.message : __wprm( 'The WPRM Kitchen connection could not be completed.' ) } );
                    return null;
                }
                return callKitchen( '/complete', 'POST' ).then( connected ).catch( ( error ) => {
                    // The page that opened this window may have finished it first, or is finishing it.
                    callKitchen().then( ( again ) => {
                        if ( again && again.connected ) {
                            connected();
                        } else if ( again && 'completing' === again.state ) {
                            later( check, error );
                        } else {
                            failed( error );
                        }
                    } ).catch( () => failed( error ) );
                } );
            } ).catch( failed );
        };
        check();
        return () => {
            stopped = true;
        };
    }, [] );

    return (
        <div className="wprm-kitchen-window-cover" role="status">
            <div className="wprm-kitchen-window-message">
                <strong>WPRM Kitchen</strong>
                {
                    'finishing' === state.step
                    && <p>{ __wprm( 'Finishing the connection…' ) }</p>
                }
                {
                    'connected' === state.step
                    && <p>{ __wprm( 'Connected. You can close this window.' ) }</p>
                }
                {
                    'failed' === state.step
                    &&
                    <p>
                        { state.error && state.error.message ? state.error.message : __wprm( 'The WPRM Kitchen connection could not be completed.' ) }
                        { state.error && state.error.failure ? <> <button type="button" className="button-link" onClick={ () => showRequestFailureDetails( state.error.failure ) }>{ __wprm( 'Details' ) }</button></> : null }
                        { ' ' }
                        { __wprm( 'Close this window and try again from where you started.' ) }
                    </p>
                }
            </div>
        </div>
    );
};

export default KitchenWindowReturn;
