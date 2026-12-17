import React, { useEffect, useRef, useState } from 'react';

import ApiWrapper from 'Shared/ApiWrapper';
import { confirmDialog } from 'Shared/DialogRequest';
import RequestFailureInline from 'Shared/RequestFailureInline';
import { formatText } from '../shared/placeholders';
import { __wprm } from '../shared/Translations';
import EmailCollectionPreview, { fetchPreview } from './EmailCollectionPreview';
import { readinessItems } from './EmailCollectionReadiness';
import '../../css/admin/settings/email-collection.scss';

const hexColor = /^#([0-9a-f]{3}){1,2}$/i;
const same = ( a, b ) => JSON.stringify( a ) === JSON.stringify( b );
const pick = ( source, ids ) => ids.reduce( ( result, id ) => ( { ...result, [ id ]: source[ id ] } ), {} );
const settingsConflict = 'wprm_email_collection_settings_conflict';

/**
 * Field problems that would make saving lose or change what was typed.
 *
 * @param {Object} values  Current values.
 * @param {Object} preview Server preview for these values, or false while unknown.
 */
export const validateEmailForm = ( values, preview ) => {
    const errors = {};

    Object.keys( values ).forEach( ( id ) => {
        if ( 0 === id.indexOf( 'email_collection_color_' ) && ! hexColor.test( `${ values[ id ] }`.trim() ) ) {
            errors[ id ] = __wprm( 'Use a color like #1f2937.' );
        }
    } );

    const privacyUrl = `${ values.email_collection_privacy_url || '' }`.trim();
    if ( privacyUrl && ( ! /^(https?:\/\/|\/(?!\/))/i.test( privacyUrl ) || ( preview && ! preview.form.copy.privacy_url ) ) ) {
        errors.email_collection_privacy_url = __wprm( 'Enter a full URL starting with https://, or leave this empty to use your WordPress privacy policy page.' );
    }

    const contact = `${ values.email_collection_withdrawal_contact || '' }`.trim();
    if ( contact && preview && ! preview.form.copy.withdrawal_contact.href ) {
        errors.email_collection_withdrawal_contact = __wprm( 'Enter an email address or a full URL starting with https://.' );
    }

    return errors;
};

function Field( { field, value, error, onChange, defaultValue } ) {
    const id = `wprm-email-field-${ field.id }`;
    const showsDefault = field.required_text && '' === `${ value }`.trim();
    const describedBy = [
        error && `${ id }-error`,
        field.description && `${ id }-description`,
        showsDefault && `${ id }-default`,
    ].filter( Boolean ).join( ' ' ) || undefined;
    const common = { id, name: field.id, 'aria-describedby': describedBy, 'aria-invalid': error ? 'true' : undefined };
    let input;

    switch ( field.type ) {
        case 'textarea':
            input = <textarea { ...common } rows="3" maxLength={ field.max } value={ value } onChange={ ( event ) => onChange( event.target.value ) }/>;
            break;
        case 'dropdown':
            input = <select { ...common } value={ value } onChange={ ( event ) => onChange( event.target.value ) }>
                { Object.keys( field.options ).map( ( key ) => <option value={ key } key={ key }>{ field.options[ key ] }</option> ) }
            </select>;
            break;
        case 'color': {
            // The native picker requires six digits, including for a valid shorthand value.
            const color = value.trim().replace( /^#([a-f0-9])([a-f0-9])([a-f0-9])$/i, '#$1$1$2$2$3$3' );
            input = <span className="wprm-email-editor-color">
                <input type="color" aria-label={ `${ field.name } (${ __wprm( 'color picker' ) })` } value={ hexColor.test( color ) ? color : defaultValue } onChange={ ( event ) => onChange( event.target.value ) }/>
                <input { ...common } type="text" maxLength="7" spellCheck="false" value={ value } onChange={ ( event ) => onChange( event.target.value ) }/>
            </span>;
            break;
        }
        default:
            input = <input { ...common } type={ 'url' === field.input ? 'url' : 'text' } maxLength={ field.max } value={ value } onChange={ ( event ) => onChange( event.target.value ) }
                autoComplete="off" spellCheck={ 'url' !== field.input && 'contact' !== field.input }/>;
    }

    return (
        <div className={ `wprm-email-editor-field wprm-email-editor-field-${ field.type }${ error ? ' wprm-email-editor-field-invalid' : '' }` }>
            { 'textarea' === field.type && field.max && <span className="wprm-email-editor-count">{ `${ value.length }/${ field.max }` }</span> }
            <label htmlFor={ id }>{ field.name }</label>
            { input }
            { error && <p className="wprm-email-editor-error" id={ `${ id }-error` }>{ error }</p> }
            { field.description && <p className="wprm-email-editor-help" id={ `${ id }-description` }>{ field.description }</p> }
            { showsDefault && <p className="wprm-email-editor-help" id={ `${ id }-default` }>{ __wprm( 'Empty: readers see the default text' ) }: “{ defaultValue }”</p> }
        </div>
    );
}

export default function EmailCollectionEditor() {
    const data = window.wprm_email_collection_editor;
    const [ meta, setMeta ] = useState( window.wprm_admin && window.wprm_admin.email_collection );
    const ids = data ? Object.keys( data.settings ) : [];
    const [ saved, setSaved ] = useState( data ? { ...data.settings } : {} );
    const [ values, setValues ] = useState( data ? { ...data.settings } : {} );
    const [ preview, setPreview ] = useState( false );
    const [ errors, setErrors ] = useState( {} );
    const [ saving, setSaving ] = useState( false );
    const [ status, setStatus ] = useState( '' );
    const [ failure, setFailure ] = useState( false );
    const [ active, setActive ] = useState( 0 );
    // Place whose own wording is edited and previewed; everything else is shared.
    // Where to ask (the place switches) is set on the regular settings page.
    const places = meta && Array.isArray( meta.places ) ? meta.places : [];
    const [ placeView, setPlaceView ] = useState( places.length ? places[ 0 ].id : 'before_print' );
    const focusAfterSave = useRef( null );
    const focusSection = useRef( false );

    // The section menu stays pinned while the sidebar scrolls. Start each section at the top.
    // Runs before focusing a field to fix, which then scrolls that field into view.
    const firstRender = useRef( true );
    // Set once leaving without saving was confirmed, so the browser doesn't ask a second time.
    const leaving = useRef( false );
    useEffect( () => {
        if ( firstRender.current ) {
            firstRender.current = false;
            return;
        }
        const form = document.getElementById( 'wprm-email-editor-form' );
        if ( ! form ) return;
        form.parentElement.scrollTop = 0;
        if ( focusSection.current ) {
            focusSection.current = false;
            form.querySelector( 'legend' ).focus();
        }
    }, [ active ] );

    // Runs after the section with the field is shown, so the field exists to receive focus.
    useEffect( () => {
        if ( ! saving && focusAfterSave.current ) {
            const element = document.getElementById( focusAfterSave.current );
            // Not behind an open dialog (like "Leave without saving?"): keyboard focus stays in it.
            if ( element && ! document.querySelector( '.wprm-dialog' ) ) element.focus();
            focusAfterSave.current = null;
        }
    }, [ saving, active ] );
    const dirty = ! same( values, saved );
    const placeLabel = ( id ) => ( places.find( ( place ) => place.id === id ) || { label: id } ).label;
    // A place's own fields share their names across places, so name the place too.
    const fieldNames = data ? data.sections.reduce( ( names, section ) => section.fields.reduce( ( all, field ) => ( { ...all, [ field.id ]: field.place ? `${ field.name } (${ placeLabel( field.place ) })` : field.name } ), names ), {} ) : {};
    const labelPlaceOf = data ? data.sections.reduce( ( found, section ) => section.fields.reduce( ( all, field ) => ( field.place ? { ...all, [ field.id ]: field.place } : all ), found ), {} ) : {};
    // Shared fields the chosen place replaces with its own (like the heading of "Email me this recipe").
    const replaced = data ? data.sections.reduce( ( found, section ) => section.fields.reduce( ( all, field ) => ( field.place === placeView && field.copy ? [ ...all, `email_collection_${ field.copy }` ] : all ), found ), [] ) : [];
    const viewed = places.find( ( place ) => place.id === placeView );
    const sectionOf = data ? data.sections.reduce( ( found, section, index ) => section.fields.reduce( ( all, field ) => ( { ...all, [ field.id ]: index } ), found ), {} ) : {};

    useEffect( () => {
        const warn = ( event ) => {
            if ( dirty && ! leaving.current ) {
                event.preventDefault();
                event.returnValue = '';
            }
        };
        // Back from the browser's back-forward cache after leaving: warn again from here on.
        const restored = ( event ) => {
            if ( event.persisted ) {
                leaving.current = false;
            }
        };
        window.addEventListener( 'beforeunload', warn );
        window.addEventListener( 'pageshow', restored );
        return () => {
            window.removeEventListener( 'beforeunload', warn );
            window.removeEventListener( 'pageshow', restored );
        };
    }, [ dirty ] );

    // Keep field messages in step with the latest preview, without flagging fields still being typed.
    useEffect( () => {
        if ( preview && same( preview.values, values ) ) {
            setErrors( validateEmailForm( values, preview.result ) );
        }
    }, [ preview ] );

    if ( ! data || ! meta || ! meta.can_manage ) {
        return <div className="notice notice-error"><p>{ __wprm( 'You do not have permission to edit the signup form.' ) }</p></div>;
    }

    const change = ( id, value ) => {
        setValues( ( previous ) => ( { ...previous, [ id ]: value } ) );
        setStatus( '' );
        if ( errors[ id ] && 0 === id.indexOf( 'email_collection_color_' ) && hexColor.test( value ) ) {
            setErrors( ( previous ) => { const next = { ...previous }; delete next[ id ]; return next; } );
        }
    };

    const focusFirstError = ( found ) => {
        const first = ids.find( ( id ) => found[ id ] );
        if ( first ) {
            // Only one section is shown at a time: open the one with the first field to fix.
            setActive( sectionOf[ first ] || 0 );
            if ( labelPlaceOf[ first ] ) setPlaceView( labelPlaceOf[ first ] );
            focusAfterSave.current = `wprm-email-field-${ first }`;
        }
    };

    const save = async ( event ) => {
        if ( event ) event.preventDefault();
        if ( saving || ! dirty ) return;

        setSaving( true ); setFailure( false ); setStatus( __wprm( 'Checking…' ) );
        try {
            // Validate with the server's own normalization before anything is written.
            let resolved;
            try {
                resolved = await fetchPreview( meta, values, undefined, placeView );
            } catch ( caught ) {
                setStatus( __wprm( 'The form could not be checked, so nothing was saved. Please try again.' ) );
                return;
            }
            const found = validateEmailForm( values, resolved );
            setErrors( found );
            if ( Object.keys( found ).length ) {
                setStatus( __wprm( 'Nothing was saved. Fix the highlighted fields first.' ) );
                focusFirstError( found );
                return;
            }

            // Only the fields changed here, each with the stored value this page started from. The
            // server saves them only if none of them changed elsewhere in the meantime (in another
            // window or through the settings import), while other settings saves wait.
            const changed = ids.filter( ( id ) => ! same( values[ id ], saved[ id ] ) );
            const request = { changes: pick( values, changed ), base: pick( saved, changed ) };
            const requestOptions = {
                onFailure: ( description ) => setFailure( description ),
                suppressErrorCodes: [ settingsConflict ],
                returnSuppressedError: true,
            };
            let result = await ApiWrapper.call( meta.endpoints.form_settings, 'POST', request, requestOptions );

            if ( result && settingsConflict === result.suppressedErrorCode ) {
                // Name the fields saved elsewhere, and only overwrite those stored values when confirmed.
                const current = await ApiWrapper.call( meta.endpoints.form_settings, 'GET', false, { onFailure: ( description ) => setFailure( description ) } );
                if ( ! current || ! current.settings ) {
                    setStatus( '' );
                    return;
                }
                const conflicts = changed.filter( ( id ) => ! same( current.settings[ id ], saved[ id ] ) && ! same( current.settings[ id ], values[ id ] ) );
                const review = conflicts.map( ( id ) => `${ fieldNames[ id ] || id }: “${ current.settings[ id ] }”` ).join( '\n' );
                if ( conflicts.length && ! await confirmDialog( {
                    title: __wprm( 'Replace these values with your edits?' ),
                    message: [ __wprm( 'Another editor saved the following values:' ), review ].join( '\n\n' ),
                    confirmLabel: __wprm( 'Replace values' ),
                    destructive: true,
                } ) ) {
                    setStatus( __wprm( 'Nothing was saved. Reload this page to see the other changes.' ) );
                    return;
                }

                // Overwrites exactly the stored values just reviewed: if they changed yet again, nothing is saved.
                result = await ApiWrapper.call( meta.endpoints.form_settings, 'POST', { ...request, reviewed: pick( current.settings, conflicts ) }, requestOptions );
                if ( result && settingsConflict === result.suppressedErrorCode ) {
                    setStatus( __wprm( 'The signup form was changed again in another window, so nothing was saved. Save again to review those changes.' ) );
                    return;
                }
            }

            if ( ! result || ! result.settings ) {
                setStatus( '' );
                return;
            }

            // The stored values become the new starting point, including fields saved elsewhere that
            // were not edited here. Edits still unsaved on this page (or made during the save) stay.
            const stored = ids.reduce( ( next, id ) => ( { ...next, [ id ]: Object.prototype.hasOwnProperty.call( result.settings, id ) ? result.settings[ id ] : saved[ id ] } ), {} );
            const started = saved;
            const sent = values;
            if ( result.readiness ) setMeta( { ...meta, ...result.readiness } );
            setSaved( stored );
            setValues( ( previous ) => ids.reduce( ( next, id ) => {
                const editedSince = changed.includes( id ) ? ! same( previous[ id ], sent[ id ] ) : ! same( previous[ id ], started[ id ] );
                return { ...next, [ id ]: editedSince ? previous[ id ] : stored[ id ] };
            }, {} ) );
            setStatus( __wprm( 'Signup form saved.' ) );
        } finally {
            setSaving( false );
        }
    };

    const discard = async () => {
        if ( await confirmDialog( {
            title: __wprm( 'Discard your unsaved changes to the signup form?' ),
            confirmLabel: __wprm( 'Discard changes' ),
            destructive: true,
        } ) ) {
            setValues( { ...saved } ); setErrors( {} ); setStatus( '' ); setFailure( false );
        }
    };

    const resetDefaults = async () => {
        if ( await confirmDialog( {
            title: __wprm( 'Reset all fields to their defaults?' ),
            message: __wprm( 'This is not saved until you click Save changes.' ),
            confirmLabel: __wprm( 'Reset to defaults' ),
        } ) ) {
            setValues( { ...data.defaults } ); setErrors( {} ); setStatus( '' );
        }
    };

    const leave = async ( event ) => {
        // A link opened in a new tab or window leaves nothing behind.
        if ( ! dirty || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || 0 !== event.button ) {
            return;
        }

        event.preventDefault();
        const href = event.currentTarget.href;
        if ( await confirmDialog( {
            title: __wprm( 'Leave without saving?' ),
            message: __wprm( 'You have unsaved changes to the signup form.' ),
            confirmLabel: __wprm( 'Leave page' ),
            cancelLabel: __wprm( 'Stay' ),
            destructive: true,
        } ) ) {
            leaving.current = true;
            window.location.assign( href );
        }
    };

    const items = readinessItems( meta ).filter( ( item ) => 'info' !== item.type );
    const errorCount = Object.keys( errors ).length;
    const live = meta.capture && meta.capture.available;
    const livePlaces = places.filter( ( place ) => place.active ).map( ( place ) => place.label ).join( ', ' );
    const sections = data.sections;
    const current = sections[ active ] ? active : 0;
    const section = sections[ current ];
    const sectionErrors = ( index ) => sections[ index ].fields.filter( ( field ) => errors[ field.id ] ).length;

    const editState = dirty ? __wprm( 'Unsaved changes' ) : __wprm( 'All changes saved' );
    const message = errorCount ? __wprm( 'Some fields need attention before saving.' ) : editState;

    return (
        <div className="wprm-email-editor">
            <div className="wprm-email-editor-heading">
                <a className="wprm-email-editor-back" href={ meta.settings_url } onClick={ leave }>{ __wprm( '← Back to Email Collection settings' ) }</a>
                <h1>{ __wprm( 'Newsletter signup form' ) }</h1>
            </div>
            <div className="wprm-email-editor-buttons">
                <p className={ `wprm-email-editor-state${ dirty && ! saving ? ' wprm-email-editor-state-dirty' : '' }${ errorCount ? ' wprm-email-editor-error' : '' }` } role="status">
                    { status || message }
                </p>
                <div className="wprm-email-editor-actions">
                    <a className="wprm-email-editor-jump" href="#wprm-email-preview">{ __wprm( 'Preview' ) }</a>
                    <button type="button" className="button-link" onClick={ discard } disabled={ saving || ! dirty }>{ __wprm( 'Discard changes' ) }</button>
                    <button type="submit" form="wprm-email-editor-form" className="button button-primary" disabled={ saving || ! dirty }>{ saving ? __wprm( 'Saving…' ) : __wprm( 'Save changes' ) }</button>
                </div>
                { failure && <RequestFailureInline failure={ failure } lead={ __wprm( 'Couldn’t save the signup form: %reason%' ) } onRetry={ () => save() }/> }
            </div>
            <p className={ `wprm-email-editor-live wprm-email-editor-live-${ live ? 'on' : 'off' }` }>
                { live
                    ? formatText( __wprm( 'Live. Readers see this form: %places%. Saved changes apply right away.' ), { places: livePlaces } )
                    : __wprm( 'Readers do not see this form yet. You can set it up now and enable the prompt in the Email Collection settings.' ) }
            </p>
            <div className="wprm-email-editor-sidebar wprm-email-editor-panel" id="wprm-email-fields" tabIndex="-1">
                <nav className="wprm-email-editor-menu" aria-label={ __wprm( 'Signup form sections' ) }>
                    { sections.map( ( item, index ) => {
                        const count = sectionErrors( index );
                        return (
                            <button
                                type="button"
                                key={ index }
                                className={ `wprm-email-editor-menu-item${ index === current ? ' active' : '' }` }
                                aria-current={ index === current ? 'true' : undefined }
                                aria-controls="wprm-email-editor-form"
                                onClick={ () => setActive( index ) }
                            >
                                <span>{ item.name }</span>
                                { 0 < count && <span className="wprm-email-editor-menu-errors"><span className="screen-reader-text">{ __wprm( 'Fields to fix:' ) } </span>{ count }</span> }
                            </button>
                        );
                    } ) }
                </nav>
                <form id="wprm-email-editor-form" className="wprm-email-editor-fields" onSubmit={ save } noValidate>
                    <fieldset className="wprm-email-editor-section" key={ current } disabled={ saving }>
                        <legend tabIndex="-1" className="wprm-email-editor-panel-header">{ section.name }</legend>
                        { section.description && <p className="wprm-email-editor-section-description">{ section.description }</p> }
                        { section.fields.reduce( ( nodes, field, index ) => {
                            const labelsOf = field.place || null;
                            // One place switcher, in front of the first field of any place. It keeps its own
                            // key, so switching places changes only the fields after it and keeps focus.
                            if ( labelsOf && index === section.fields.findIndex( ( other ) => other.place ) ) {
                                nodes.push( <div className="wprm-email-editor-field wprm-email-editor-places" key="wprm-email-editor-place">
                                    <label htmlFor="wprm-email-editor-place">{ __wprm( 'Wording for' ) }</label>
                                    <select id="wprm-email-editor-place" value={ placeView } aria-describedby="wprm-email-editor-place-description" onChange={ ( event ) => setPlaceView( event.target.value ) }>
                                        { places.map( ( place ) => <option value={ place.id } key={ place.id }>
                                            { place.enabled ? place.label : `${ place.label } (${ __wprm( 'Off' ) })` }
                                        </option> ) }
                                    </select>
                                    <p className="wprm-email-editor-help" id="wprm-email-editor-place-description">{ __wprm( 'Each place has its own button labels. The preview shows the place chosen here.' ) }</p>
                                    { viewed && ! viewed.enabled && <p className="wprm-email-editor-help wprm-email-editor-unavailable">
                                        { __wprm( 'This place is switched off.' ) }{ ' ' }<a href={ meta.settings_url.replace( /#.*$/, `#${ viewed.setting }` ) } onClick={ leave }>{ __wprm( 'Where to Ask settings' ) }</a>
                                    </p> }
                                </div> );
                            }
                            // Only the chosen place's own fields, and no shared field it replaces.
                            if ( ( labelsOf && labelsOf !== placeView ) || ( ! labelsOf && replaced.includes( field.id ) ) ) return nodes;
                            nodes.push( <Field
                                key={ field.id }
                                field={ field }
                                value={ null === values[ field.id ] || undefined === values[ field.id ] ? '' : `${ values[ field.id ] }` }
                                defaultValue={ `${ data.defaults[ field.id ] }` }
                                error={ errors[ field.id ] }
                                onChange={ ( value ) => change( field.id, value ) }
                            /> );
                            return nodes;
                        }, [] ) }
                    </fieldset>
                    <div className="wprm-email-editor-footer">
                        <button type="button" className="button-link wprm-email-editor-reset" onClick={ resetDefaults } disabled={ saving }>{ __wprm( 'Reset to defaults' ) }</button>
                        { current < sections.length - 1 && <button type="button" className="button-link wprm-email-editor-next" onClick={ () => {
                            focusSection.current = true;
                            setActive( current + 1 );
                        } }>
                            { formatText( __wprm( 'Next: %section%' ), { section: sections[ current + 1 ].name } ) }
                        </button> }
                    </div>
                </form>
            </div>
            <div className="wprm-email-editor-preview">
                <section className="wprm-email-editor-panel" id="wprm-email-preview" tabIndex="-1" aria-label={ __wprm( 'Form preview' ) }>
                    <EmailCollectionPreview values={ values } placement={ placeView } placeLabel={ placeLabel } onResult={ ( result, forValues ) => setPreview( { result, values: forValues } ) }/>
                </section>
                <a className="wprm-email-editor-jump" href="#wprm-email-fields">{ __wprm( 'Edit signup form' ) }</a>
                { 0 < items.length && <ul className="wprm-email-editor-readiness">
                    { items.map( ( item, index ) => <li key={ index } className={ `wprm-email-readiness-${ item.type }` }>
                        { item.text }
                        { item.link && meta.editor_url !== item.link && <>{ ' ' }<a href={ item.link } onClick={ leave }>{ item.linkText }</a></> }
                    </li> ) }
                </ul> }
            </div>
        </div>
    );
}
