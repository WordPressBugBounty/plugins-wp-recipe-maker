import React, { useEffect, useRef, useState } from 'react';
import { createEmailForm } from '../shared/email-form';
import { emailRequest } from '../shared/email-collection-api';
import { formatText } from '../shared/placeholders';
import { __wprm } from '../shared/Translations';
import '../../css/admin/settings/email-collection.scss';

const prefix = 'email_collection_';

// Unsaved values for the preview endpoint, without the email_collection_ prefix.
export const previewValues = ( values ) => {
    const result = {};

    Object.keys( values ).forEach( ( id ) => {
        if ( 0 === id.indexOf( prefix ) && 'string' === typeof values[ id ] && 'email_collection_placement' !== id ) {
            result[ id.slice( prefix.length ) ] = values[ id ];
        }
    } );

    return result;
};

// Resolve unsaved values exactly like the reader's form in a place, without saving or collecting anything.
export const fetchPreview = ( meta, values, signal, placement = 'before_print' ) => emailRequest( meta.endpoints.preview, { settings: previewValues( values ), placement }, signal );

/**
 * Live preview of the signup form, rendered by the same code readers get.
 *
 * @param {Object}   props
 * @param {Object}   props.values    Current (unsaved) setting values, keyed by setting ID.
 * @param {string}   props.placement Place to show the form for (its button labels).
 * @param {Function} props.placeLabel Optional: name of a place by ID, shown above the preview for the
 *                                     place of the form actually shown (which lags behind a place change).
 * @param {Function} props.onResult  Optional: receives the resolved preview for these values.
 */
export default function EmailCollectionPreview( { values, placement = 'before_print', placeLabel = null, onResult = null } ) {
    const meta = window.wprm_admin.email_collection;
    const container = useRef( null );
    const [ base, setBase ] = useState( null );
    const [ mobile, setMobile ] = useState( false );
    const [ message, setMessage ] = useState( '' );

    useEffect( () => {
        if ( ! meta || ! meta.can_manage ) return;
        const controller = new AbortController();
        const timer = setTimeout( () => {
            setMessage( __wprm( 'Updating preview…' ) );
            fetchPreview( meta, values, controller.signal, placement ).then( ( result ) => {
                if ( controller.signal.aborted ) return;
                setBase( result.form ); setMessage( '' );
                if ( onResult ) onResult( result, values );
            } ).catch( () => {
                if ( ! controller.signal.aborted ) setMessage( __wprm( 'Preview could not be updated. The previous preview may be out of date. Reload this page to try again.' ) );
            } );
        }, 250 );
        return () => { clearTimeout( timer ); controller.abort(); };
    }, [ JSON.stringify( values ), placement ] );

    useEffect( () => {
        if ( ! base || ! container.current ) return;
        const ui = createEmailForm( base, { preview: true } );
        ui.root.dataset.preview = 'true';
        container.current.replaceChildren( ui.root );
        return () => { if ( container.current ) container.current.replaceChildren(); };
    }, [ base ] );

    if ( ! meta || ! meta.can_manage ) return null;

    return <div className="wprm-email-settings-preview">
        <header>
            <div>
                <h2>{ __wprm( 'Form preview' ) }</h2>
                { placeLabel && base && <p className="wprm-email-preview-place">{ formatText( __wprm( 'Showing the form: %place%' ), { place: placeLabel( base.placement ) } ) }</p> }
            </div>
            <div className="wprm-email-preview-size" role="group" aria-label={ __wprm( 'Preview size' ) }>
                <button type="button" className="button" aria-pressed={ ! mobile } onClick={ () => setMobile( false ) }>{ __wprm( 'Desktop' ) }</button>
                <button type="button" className="button" aria-pressed={ mobile } onClick={ () => setMobile( true ) }>{ __wprm( 'Mobile' ) }</button>
            </div>
        </header>
        <div className={ `wprm-email-preview-stage${ mobile ? ' wprm-email-preview-stage-mobile' : '' }` }>
            <div ref={ container } className="wprm-email-preview-frame" style={ { width: mobile ? 360 : 540, maxWidth: '100%' } }/>
        </div>
        <p className="wprm-email-preview-note">{ __wprm( 'Preview only — no addresses are collected. Match site uses your website’s fonts on the recipe page.' ) }</p>
        <p role="status" className="wprm-email-preview-message">{ message }</p>
    </div>;
}
