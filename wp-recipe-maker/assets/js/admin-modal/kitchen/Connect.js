import React, { forwardRef, useImperativeHandle, useRef } from 'react';

import { KitchenConnectPanel } from 'Shared/KitchenConnect';
import DialogContents from '../general/DialogContents';

/**
 * "Connect to WPRM Kitchen" in the recipe editor's dialog frame, for Home's look step
 * (Shared/KitchenConnect.js has the steps; the Template Editor shows the same in its own dialog).
 *
 * Args:
 * - `designName`: the WPRM Kitchen design the person wants, for the texts.
 * - `entryPoint`: the screen that opened this window ('onboarding', 'dashboard'), for Kitchen.
 * - `onConnected( status )`: once connected; the window has closed itself.
 * - `onClose()`: closed without connecting.
 *
 * Closing while waiting for WPRM Kitchen (X, Escape or any other way) cancels the pairing, as
 * Cancel does.
 *
 * @param {Object} props From the modal App: args, titleId, maybeCloseModal.
 * @param {Object} ref   The modal App's handle on its content.
 * @return {JSX.Element}
 */
const KitchenConnect = forwardRef( ( props, ref ) => {
    const args = props.args || {};
    const closed = useRef( false );
    // The panel's latest waiting state and cancel, for a close that does not come from here.
    const live = useRef( { waiting: false, cancel: null } );

    useImperativeHandle( ref, () => ( {
        // Nothing is lost by leaving the page: the pairing is the site's, and it expires on its own.
        hasUnsavedChanges: () => false,
        // Every way the frame closes this window (X, Escape, the overlay) comes here: while
        // waiting for WPRM Kitchen that cancels the pairing and closes the small window.
        closeAllowed: () => {
            if ( live.current.waiting && live.current.cancel ) {
                live.current.cancel();
            }
            if ( ! closed.current ) {
                closed.current = true;
                if ( 'function' === typeof args.onClose ) {
                    args.onClose();
                }
            }
        },
    } ) );

    const close = ( after ) => {
        if ( closed.current ) {
            return;
        }
        closed.current = true;
        props.maybeCloseModal();
        if ( 'function' === typeof after ) {
            after();
        }
    };

    return (
        <KitchenConnectPanel
            designName={ args.designName || '' }
            entryPoint={ args.entryPoint || '' }
            onConnected={ ( status ) => close( () => args.onConnected && args.onConnected( status ) ) }
        >
            {
                ( { title, content, actions, busy, waiting, cancel } ) => {
                    live.current = { waiting, cancel };
                    return (
                    <DialogContents
                        titleId={ props.titleId }
                        title={ title }
                        busy={ busy }
                        // The frame's closeAllowed() cancels a pairing that is waiting.
                        onClose={ () => close( args.onClose ) }
                        footer={ actions ? <div className="wprm-kitchen-connect-actions">{ actions }</div> : null }
                    >
                        { content }
                    </DialogContents>
                    );
                }
            }
        </KitchenConnectPanel>
    );
} );

KitchenConnect.dialogFrame = true;

export default KitchenConnect;
