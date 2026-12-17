import React, { useEffect, useRef, useState } from 'react';

import { __wprm } from 'Shared/Translations';

import { createKnown, matchOf, pickerMode, pickerOptions, pickerTexts, readableValue, remember } from '../model/pickers';
import { setValueNamer } from '../model/values';
import Api from './api';
import Combobox from './Combobox';
import { PICKERS, SITE } from './data';

/**
 * Pickers for settings that store a page URL, a user id or a category name (B2): a searchable
 * dropdown (Combobox) with "Use a custom …" as its last choice, which turns the control into the
 * plain field it was, with a link back to the dropdown. Picking stores exactly what typing it did.
 */

const CUSTOM = '__custom';

// What values point to, shared by every picker and by formatValue().
const KNOWN = createKnown( PICKERS.known );
const KINDS = PICKERS.kinds || {};

export const pickerKind = ( row ) => ( row && row.id && 'text' === row.type && KINDS[ row.id ] ) || false;

setValueNamer( ( setting, value ) => {
    const kind = pickerKind( setting );
    return kind ? readableValue( kind, value, matchOf( KNOWN, kind, value ), SITE.url ) : false;
} );

// Values asked about, so one value is asked once per page load.
const asked = {};

/**
 * Ask the server what a value points to, once.
 *
 * @param {string} kind  Kind.
 * @param {string} value Value.
 * @return {Promise<boolean>} Whether the answer is known now.
 */
const lookUp = ( kind, value ) => {
    const key = `${ kind }:${ value }`;
    if ( ! asked[ key ] ) {
        asked[ key ] = Api.picker( { kind, value }, { silent: true } ).then( ( result ) => {
            if ( result && Object.prototype.hasOwnProperty.call( result, 'match' ) ) {
                remember( KNOWN, kind, value, result.match || false );
                return true;
            }
            delete asked[ key ];
            return false;
        } );
    }
    return asked[ key ];
};

const Picker = ( { row, id, value, onChange, disabled, describedBy, invalid } ) => {
    const kind = pickerKind( row );
    const texts = pickerTexts( kind );
    const current = null === value || undefined === value ? '' : String( value );
    const [ , setVersion ] = useState( 0 );
    const [ chosenCustom, setChosenCustom ] = useState( false );
    // In custom mode: the dropdown shown again, the custom value kept (and shown when the list
    // closes) until something is picked; "Use a custom URL…" goes back to the plain field.
    const [ browsing, setBrowsing ] = useState( false );
    const field = useRef( null );

    const match = matchOf( KNOWN, kind, current );
    const mode = pickerMode( current, match, chosenCustom );
    const custom = 'custom' === mode || 'checking' === mode;

    // A value nobody asked about yet (put back by Undo or History, or typed): ask once.
    useEffect( () => {
        if ( undefined !== match ) {
            return undefined;
        }
        let stale = false;
        const timer = window.setTimeout( () => {
            lookUp( kind, current ).then( ( known ) => {
                if ( known && ! stale ) {
                    setVersion( ( version ) => version + 1 );
                }
            } );
        }, 400 );
        return () => {
            stale = true;
            window.clearTimeout( timer );
        };
    }, [ kind, current, match ] );

    // The choices from the server, remembered for the names of stored values.
    const load = ( words ) => {
        let failed = false;
        return Api.picker( { kind, search: words }, { onFailure: ( result ) => {
            failed = result || true;
        } } ).then( ( result ) => {
            if ( failed || ! result || ! Array.isArray( result.options ) ) {
                return { failure: failed || true };
            }
            result.options.forEach( ( option ) => remember( KNOWN, kind, option.value, option ) );
            return { options: result.options };
        } );
    };

    // The list with what is chosen now in it; a match in a slightly different form takes the
    // stored value, so it shows as chosen and is never rewritten by only looking.
    // Only users have a second, quieter text: their role or username.
    const shape = ( list, searching ) => ( searching
        ? list.map( ( option ) => ( match && option.value === match.value ? { ...option, value: current } : option ) )
        : pickerOptions( list, current, match ) ).map( ( option ) => ( 'user' === kind || ! option.sub ? option : { ...option, sub: '' } ) );

    const toCustom = () => {
        setChosenCustom( true );
        setBrowsing( false );
        window.setTimeout( () => field.current && field.current.focus(), 0 );
    };

    const choose = ( next ) => {
        if ( CUSTOM === next ) {
            toCustom();
            return;
        }
        setChosenCustom( false );
        setBrowsing( false );
        onChange( next );
    };

    let note = null;
    if ( 'picked' === mode && 'page' === kind ) {
        // The stored address, as the link to the page itself.
        const address = <span className="wprm-sp-picker-value">{ current }</span>;
        note = (
            <span className="wprm-sp-picker-note">
                { match.url ? <a href={ match.url } target="_blank" rel="noopener noreferrer">{ address }<span className="screen-reader-text"> { __wprm( '(opens in a new tab)' ) }</span></a> : address }
            </span>
        );
    } else if ( 'picked' === mode && 'user' === kind ) {
        note = <span className="wprm-sp-picker-note"><span className="wprm-sp-picker-value">{ /^\d+$/.test( current ) ? __wprm( 'User ID %id%' ).replace( '%id%', current ) : __wprm( 'Username %name%' ).replace( '%name%', current ) }</span></span>;
    } else if ( 'picked' === mode && match.note ) {
        // A category name several categories share: which one a submission goes into (from the server).
        note = <span className="wprm-sp-control-note">{ match.note }</span>;
    } else if ( 'picked' === mode && match.label !== current ) {
        note = <span className="wprm-sp-picker-note"><span className="wprm-sp-picker-value">{ current }</span></span>;
    } else if ( 'custom' === mode && false === match && texts.unknown ) {
        note = <span className="wprm-sp-control-note">{ texts.unknown }</span>;
    }
    const noteId = `${ id }-picked`;
    const describe = [ describedBy, note ? noteId : '' ].filter( Boolean ).join( ' ' ) || undefined;

    // One control at a time: the dropdown, or the plain field of a custom value.
    const showList = ! custom || browsing;

    return (
        <span className="wprm-sp-picker">
            {
                showList
                && <Combobox
                    id={ id }
                    selected={ custom ? CUSTOM : current }
                    selectedLabel={ custom ? current : ( match ? match.label : '' ) }
                    placeholder={ texts.none }
                    load={ load }
                    shape={ shape }
                    none={ texts.none }
                    extra={ { value: CUSTOM, label: texts.custom } }
                    onChoose={ choose }
                    autoOpen={ browsing }
                    disabled={ disabled }
                    describedBy={ describe }
                    invalid={ invalid }
                    listLabel={ row.name || row.id }
                />
            }
            {
                ! showList
                && <input
                    ref={ field }
                    id={ id }
                    type="text"
                    className="wprm-sp-input wprm-sp-input-wide"
                    value={ current }
                    placeholder={ row.placeholder || '' }
                    disabled={ disabled }
                    aria-describedby={ describe }
                    aria-invalid={ invalid ? true : undefined }
                    spellCheck={ false }
                    onChange={ ( e ) => {
                        // Typing keeps the plain field, also when the text becomes a page's address.
                        setChosenCustom( true );
                        onChange( e.target.value );
                    } }
                />
            }
            {
                ! showList && ! disabled
                && <span className="wprm-sp-picker-browse">
                    <button type="button" className="button-link" onClick={ () => setBrowsing( true ) }>{ texts.browse }</button>
                </span>
            }
            { note && <span id={ noteId }>{ note }</span> }
        </span>
    );
};

export default Picker;
