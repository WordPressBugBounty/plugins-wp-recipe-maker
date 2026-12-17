import React, { forwardRef, useEffect, useImperativeHandle, useState, useRef } from 'react';
import { __wprm } from 'Shared/Translations';
import '../../../css/admin/modal/general/notice.scss';

/** Inline notices also expose show() for existing class components. */
const Notice = forwardRef( ( { message, type = 'info', invalidSelector = null, onDismiss }, ref ) => {
    const anchor = useRef( null );
    const [ dismissed, setDismissed ] = useState( false );
    const [ local, setLocal ] = useState( null );
    useImperativeHandle( ref, () => ( { show: ( message, type = 'warning', invalidSelector = null ) => { setDismissed( false ); setLocal( { message, type, invalidSelector } ); } } ), [] );
    const current = local || ( message && ! dismissed ? { message, type, invalidSelector } : null );
    const dismiss = () => { setDismissed( true ); setLocal( null ); if ( onDismiss ) { onDismiss(); } };
    useEffect( () => { setDismissed( false ); }, [ message, type ] );
    useEffect( () => {
        if ( current && [ 'info', 'success' ].includes( current.type ) ) {
            const timer = setTimeout( dismiss, 5000 );
            return () => clearTimeout( timer );
        }
    }, [ local, message, type ] );
    useEffect( () => {
        if ( ! current || ! current.invalidSelector || ! anchor.current ) {
            return;
        }
        const scope = anchor.current.closest( '.wprm-admin-modal-field-image, .wprm-admin-modal-field-ingredient, .wprm-admin-modal-field-container' ) || anchor.current.closest( '.wprm-admin-modal' ) || anchor.current.parentElement;
        const controls = Array.from( scope.querySelectorAll( current.invalidSelector ) );
        const cleanups = controls.map( control => {
            const previous = control.getAttribute( 'aria-invalid' );
            const restore = () => {
                if ( null === previous ) { control.removeAttribute( 'aria-invalid' ); }
                else { control.setAttribute( 'aria-invalid', previous ); }
            };
            control.setAttribute( 'aria-invalid', 'true' );
            control.addEventListener( 'input', restore, { once: true } );
            return () => { restore(); control.removeEventListener( 'input', restore ); };
        } );
        return () => cleanups.forEach( cleanup => cleanup() );
    }, [ local, message, type, invalidSelector, dismissed ] );
    return <><span ref={ anchor } hidden />{ current ? (
        <div className={ `wprm-modal-notice wprm-modal-notice-${ current.type }` } aria-live="polite">
            <span>{ current.message }</span>
            <button type="button" onClick={ dismiss } aria-label={ __wprm( 'Dismiss this notice' ) }>×</button>
        </div>
    ) : null }</>;
} );
export default Notice;
