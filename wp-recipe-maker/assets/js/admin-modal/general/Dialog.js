import React, { useEffect, useRef, useState } from 'react';
import Modal from 'react-modal';
import { __wprm } from 'Shared/Translations';
import '../../../css/admin/modal/general/dialog.scss';

import { dialogEventName as eventName } from 'Shared/DialogRequest';

// Callers ask through Shared/DialogRequest (these stay exported here for existing imports). Without
// this host on the page, a request falls back to the browser's own pop-up.
export { confirmDialog, alertDialog, promptDialog } from 'Shared/DialogRequest';

export default function DialogHost() {
    const [ request, setRequest ] = useState( null );
    const [ value, setValue ] = useState( '' );
    const queue = useRef( [] );
    const active = useRef( null );
    const closing = useRef( false );
    const safeAction = useRef( null );
    const input = useRef( null );
    const content = useRef( null );

    // The dialog that is closing and the answer it closes with, settled once react-modal has
    // closed it and given focus back (onAfterClose).
    const settling = useRef( null );

    // Prompts start in their field with the text selected, like the browser's prompt;
    // other dialogs start on the safe action. Never move focus that is already inside
    // the dialog, so typing that started right away isn't redirected.
    const focusInitial = () => {
        const node = content.current;
        if ( ! node || ( node.contains( document.activeElement ) && node !== document.activeElement ) ) {
            return;
        }

        const target = input.current || safeAction.current;
        if ( target ) {
            target.focus();
            if ( target === input.current ) {
                target.select();
            }
        }
    };

    const next = () => {
        if ( active.current || closing.current || ! queue.current.length ) {
            return;
        }
        const item = queue.current.shift();
        active.current = item;
        setValue( item.options.value || '' );
        setRequest( item );
    };

    useEffect( () => {
        const receive = ( event ) => {
            // Tells the caller a host is here, so it doesn't fall back to the browser's pop-up.
            event.detail.received = true;
            queue.current.push( event.detail );
            next();
        };
        document.addEventListener( eventName, receive );
        return () => {
            document.removeEventListener( eventName, receive );
            if ( settling.current ) {
                settling.current.item.resolve( settling.current.result );
                settling.current = null;
            }
            [ active.current, ...queue.current ].filter( Boolean ).forEach( item => {
                item.resolve( 'prompt' === item.type ? null : 'alert' === item.type ? undefined : false );
            } );
        };
    }, [] );

    const finish = ( confirmed ) => {
        const item = active.current;
        if ( ! item ) {
            return;
        }
        active.current = null;
        closing.current = true;
        // Keep the answer now: the prompt's value is part of this render.
        settling.current = {
            item,
            result: 'prompt' === item.type ? ( confirmed ? value : null ) : 'alert' === item.type ? undefined : confirmed,
        };
        setRequest( null );
    };

    // After react-modal closed the dialog and restored the caller's focus: answer the caller
    // right away, so a key pressed next (like a second Escape) reaches a caller that is done.
    const afterClose = () => {
        const done = settling.current;
        settling.current = null;
        closing.current = false;

        if ( done ) {
            done.item.resolve( done.result );
        }
        next();
    };

    const options = request ? request.options : {};
    const type = request ? request.type : 'alert';
    const title = options.title || ( 'confirm' === type ? __wprm( 'Are you sure?' ) : 'prompt' === type ? __wprm( 'Edit' ) : __wprm( 'Notice' ) );

    return (
        <Modal
            isOpen={ !! request }
            onRequestClose={ () => finish( false ) }
            onAfterOpen={ focusInitial }
            onAfterClose={ afterClose }
            contentRef={ ( node ) => { content.current = node; } }
            shouldCloseOnOverlayClick={ false }
            role={ 'confirm' === type ? 'alertdialog' : 'dialog' }
            aria={ { labelledby: 'wprm-dialog-title', describedby: options.message ? 'wprm-dialog-message' : undefined, modal: true } }
            overlayClassName="wprm-dialog-overlay"
            className="wprm-dialog wp-core-ui"
        >
            { /* Enter activates the focused button, so Enter on the initially focused Cancel never confirms. Enter in a prompt's field submits the form. */ }
            <form onSubmit={ ( event ) => { event.preventDefault(); finish( true ); } }>
                <h2 id="wprm-dialog-title">{ title }</h2>
                { options.message && <p id="wprm-dialog-message">{ options.message }</p> }
                { 'prompt' === type && <>
                    <label htmlFor="wprm-dialog-input">{ options.label }</label>
                    <input id="wprm-dialog-input" ref={ input } type="text" placeholder={ options.placeholder } value={ value } onChange={ event => setValue( event.target.value ) } />
                </> }
                <div className="wprm-dialog-actions">
                    { 'alert' !== type && <button type="button" ref={ safeAction } className="button button-compact" onClick={ () => finish( false ) }>{ options.cancelLabel || __wprm( 'Cancel' ) }</button> }
                    <button type="submit" ref={ 'alert' === type ? safeAction : undefined } className={ `button button-primary button-compact${ options.destructive ? ' wprm-dialog-destructive' : '' }` }>{ options.confirmLabel || __wprm( 'OK' ) }</button>
                </div>
            </form>
        </Modal>
    );
}
