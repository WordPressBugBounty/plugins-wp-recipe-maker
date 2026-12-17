import React, { useEffect, useRef, useState } from 'react';

import { __wprm } from 'Shared/Translations';

import Helpers from '../general/Helpers';
import SettingCode from '../settings/setting/Code';
import SettingDropdownMultiselect from '../settings/setting/DropdownMultiselect';
import SettingDropdownRecipe from '../settings/setting/DropdownRecipe';
import SettingDropdownTemplateLegacy from '../settings/setting/DropdownTemplateLegacy';
import SettingDropdownTemplateModern from '../settings/setting/DropdownTemplateModern';
import SettingRichTextarea from '../settings/setting/RichTextarea';
import SettingUnitConversionUnits from '../settings/special/UnitConversionUnits';
import SettingJupiterAccessToken from '../settings/special/JupiterAccessToken';

import Picker, { pickerKind } from './Picker';

import { ROLES, SECRETS } from './data';

/**
 * The control of a row. Plain controls are native elements with the row's label; the richer
 * ones (code, rich text, template and recipe pickers, unit tables) are today's components.
 *
 * Every control gets: { row, id, value, onChange, disabled, describedBy, invalid }.
 */

const Toggle = ( { id, value, onChange, disabled, describedBy } ) => (
    <button
        type="button"
        id={ id }
        role="switch"
        aria-checked={ !! value }
        aria-describedby={ describedBy }
        className={ `wprm-sp-switch${ value ? ' is-on' : '' }` }
        disabled={ disabled }
        onClick={ () => onChange( ! value ) }
    >
        <span className="wprm-sp-switch-track" aria-hidden="true"><span className="wprm-sp-switch-thumb" /></span>
        <span className="wprm-sp-switch-text">{ value ? __wprm( 'On' ) : __wprm( 'Off' ) }</span>
    </button>
);

const Select = ( { row, id, value, onChange, disabled, describedBy } ) => {
    const options = row.options || {};
    const known = Object.prototype.hasOwnProperty.call( options, value );
    return (
        <select id={ id } className="wprm-sp-select" value={ known ? value : '' } disabled={ disabled } aria-describedby={ describedBy } onChange={ ( e ) => onChange( e.target.value ) }>
            { ! known && <option value="" disabled>{ String( value || '' ) || '—' }</option> }
            { Object.keys( options ).map( ( option ) => <option key={ option } value={ option }>{ options[ option ] }</option> ) }
        </select>
    );
};

const Text = ( { row, id, value, onChange, disabled, describedBy, invalid, type = 'text' } ) => (
    <input
        id={ id }
        type={ type }
        className={ `wprm-sp-input${ 'email' === type ? ' wprm-sp-input-wide' : '' }` }
        value={ null === value || undefined === value ? '' : value }
        placeholder={ row.placeholder || '' }
        disabled={ disabled }
        aria-describedby={ describedBy }
        aria-invalid={ invalid ? true : undefined }
        onChange={ ( e ) => onChange( e.target.value ) }
    />
);

const NumberInput = ( { row, id, value, onChange, disabled, describedBy, invalid } ) => (
    <span className="wprm-sp-number">
        <input
            id={ id }
            type="text"
            inputMode="decimal"
            className="wprm-sp-input wprm-sp-input-number"
            value={ null === value || undefined === value ? '' : value }
            disabled={ disabled }
            aria-describedby={ describedBy }
            aria-invalid={ invalid ? true : undefined }
            onChange={ ( e ) => onChange( e.target.value ) }
        />
        { row.suffix && <span className="wprm-sp-suffix">{ row.suffix }</span> }
    </span>
);

const Textarea = ( { row, id, value, onChange, disabled, describedBy } ) => (
    <textarea
        id={ id }
        className="wprm-sp-textarea"
        rows={ 4 }
        value={ Helpers.beforeSettingDisplay( row.id, { [ row.id ]: value } ) || '' }
        placeholder={ row.placeholder || '' }
        disabled={ disabled }
        aria-describedby={ describedBy }
        onChange={ ( e ) => onChange( Helpers.beforeSettingSave( e.target.value, row.id, {} ) ) }
    />
);

export const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/**
 * A colour: a swatch that opens the browser's picker and the hex code as text. The text is the
 * pending change, also while it is unfinished, so the field and Save always agree: an unfinished
 * or invalid code is marked at the field and blocks Save (validate.js).
 */
const Color = ( { row, id, value, onChange, disabled, describedBy, invalid } ) => {
    const text = null === value || undefined === value ? '' : String( value );
    const full = HEX.test( text ) ? ( 4 === text.length ? `#${ text[1] }${ text[1] }${ text[2] }${ text[2] }${ text[3] }${ text[3] }` : text ) : '#000000';
    return (
        <span className="wprm-sp-color">
            <input
                type="color"
                className="wprm-sp-color-swatch"
                value={ full.toLowerCase() }
                disabled={ disabled }
                aria-label={ __wprm( 'Pick a colour for %name%' ).replace( '%name%', row.name || row.id ) }
                onChange={ ( e ) => onChange( e.target.value ) }
            />
            <input
                id={ id }
                type="text"
                className="wprm-sp-input wprm-sp-color-text"
                value={ text }
                disabled={ disabled }
                aria-describedby={ describedBy }
                aria-invalid={ invalid ? true : undefined }
                spellCheck={ false }
                onChange={ ( e ) => onChange( e.target.value.trim() ) }
            />
        </span>
    );
};

/**
 * A key or password: masked, with Show, Replace and Remove (section 3.4). Replace stages nothing
 * until something is typed; removing a key is its own action.
 */
const Secret = ( { row, id, value, savedValue, onChange, disabled, describedBy } ) => {
    const [ shown, setShown ] = useState( false );
    const [ replacing, setReplacing ] = useState( false );
    const [ draft, setDraft ] = useState( '' );
    const name = row.name || row.id;

    // The replacement was saved: back to the masked key. A refused replacement (the saved key did
    // not change) or a newer draft typed meanwhile (it differs from the new saved key) stays open.
    const lastSaved = useRef( savedValue );
    useEffect( () => {
        if ( lastSaved.current === savedValue ) {
            return;
        }
        lastSaved.current = savedValue;
        if ( replacing && value === savedValue ) {
            setReplacing( false );
            setDraft( '' );
            setShown( false );
        }
    }, [ savedValue, value, replacing ] );

    // No key saved: a plain field, typing stages the new key.
    if ( ! savedValue ) {
        return (
            <span className="wprm-sp-secret">
                <input
                    id={ id }
                    type="text"
                    className="wprm-sp-input wprm-sp-input-wide wprm-sp-mono"
                    value={ value || '' }
                    autoComplete="off"
                    spellCheck={ false }
                    disabled={ disabled }
                    aria-describedby={ describedBy }
                    onChange={ ( e ) => onChange( e.target.value ) }
                />
            </span>
        );
    }

    // The saved key is removed when the person saves (Undo in the row notes).
    if ( '' === value ) {
        return (
            <span className="wprm-sp-secret">
                <span className="wprm-sp-input wprm-sp-input-wide wprm-sp-secret-value is-removed" id={ id } aria-describedby={ describedBy } tabIndex={ -1 }>{ __wprm( 'Removed when you save' ) }</span>
            </span>
        );
    }

    if ( replacing ) {
        const stop = () => {
            setReplacing( false );
            setDraft( '' );
            onChange( savedValue );
        };
        return (
            <span className="wprm-sp-secret">
                <input
                    id={ id }
                    type="text"
                    className="wprm-sp-input wprm-sp-input-wide wprm-sp-mono"
                    value={ draft }
                    placeholder={ __wprm( 'Type or paste the new key' ) }
                    autoComplete="off"
                    spellCheck={ false }
                    disabled={ disabled }
                    aria-describedby={ describedBy }
                    onChange={ ( e ) => {
                        setDraft( e.target.value );
                        // Nothing typed is no change: the saved key stays.
                        onChange( '' === e.target.value.trim() ? savedValue : e.target.value );
                    } }
                    onKeyDown={ ( e ) => {
                        if ( 'Escape' === e.key ) {
                            e.preventDefault();
                            stop();
                        }
                    } }
                    // eslint-disable-next-line jsx-a11y/no-autofocus
                    autoFocus
                />
                <button type="button" className="button-link" onClick={ stop } aria-label={ __wprm( 'Keep the saved %name%' ).replace( '%name%', name ) }>{ __wprm( 'Cancel' ) }</button>
            </span>
        );
    }

    const staged = value !== savedValue;
    return (
        <span className="wprm-sp-secret">
            <span className="wprm-sp-input wprm-sp-input-wide wprm-sp-mono wprm-sp-secret-value" id={ id } aria-describedby={ describedBy } tabIndex={ -1 }>
                { shown ? value : '•'.repeat( Math.min( 16, Math.max( 8, String( value ).length ) ) ) }
                <span className="screen-reader-text">{ shown ? '' : ( staged ? __wprm( 'New key, hidden' ) : __wprm( 'Saved, hidden' ) ) }</span>
            </span>
            <button type="button" className="button-link" disabled={ disabled } onClick={ () => setShown( ! shown ) } aria-label={ shown ? __wprm( 'Hide %name%' ).replace( '%name%', name ) : __wprm( 'Show %name%' ).replace( '%name%', name ) }>
                { shown ? __wprm( 'Hide' ) : __wprm( 'Show' ) }
            </button>
            <button type="button" className="button-link" disabled={ disabled } onClick={ () => {
                setDraft( '' );
                setReplacing( true );
            } } aria-label={ __wprm( 'Replace %name%' ).replace( '%name%', name ) }>{ __wprm( 'Replace' ) }</button>
            <button type="button" className="button-link wprm-sp-danger-link" disabled={ disabled } onClick={ () => onChange( '' ) } aria-label={ __wprm( 'Remove %name%' ).replace( '%name%', name ) }>{ __wprm( 'Remove' ) }</button>
        </span>
    );
};

/**
 * Who may open an admin page: the standard WordPress roles instead of capability names, storing
 * the same capability strings as before (section 3.11).
 */
export const CAPABILITY_CHOICES = [
    { value: 'manage_options', label: __wprm( 'Administrators' ) },
    { value: 'edit_others_posts', label: __wprm( 'Editors and Administrators' ) },
    { value: 'publish_posts', label: __wprm( 'Authors, Editors and Administrators' ) },
    { value: 'edit_posts', label: __wprm( 'Contributors and everyone above' ) },
];

export const isCapabilitySetting = ( row ) => !! row.id && 'text' === row.type && /^features_.+_access$/.test( row.id );

/**
 * The roles of this site that have a capability, worked out from the roles the page got.
 *
 * @param {string} capability Capability.
 * @param {Array}  roles      [ { slug, name, capabilities } ].
 * @return {Array} Role names.
 */
export const rolesWith = ( capability, roles = ROLES ) => ( capability ? roles.filter( ( role ) => ( role.capabilities || [] ).includes( capability ) ).map( ( role ) => role.name ) : [] );

const Capability = ( { row, id, value, onChange, disabled, describedBy } ) => {
    const known = CAPABILITY_CHOICES.some( ( choice ) => choice.value === value );
    const [ custom, setCustom ] = useState( ! known );
    const roles = rolesWith( value );
    const listId = `${ id }-roles`;
    let rolesText;
    if ( ! value ) {
        rolesText = __wprm( 'Type the name of a capability.' );
    } else if ( ! roles.length ) {
        rolesText = __wprm( 'No role on this site has this capability. Only users given it one by one have access.' );
    } else {
        rolesText = __wprm( 'Roles with it on this site: %roles%.' ).replace( '%roles%', roles.join( ', ' ) );
    }

    return (
        <span className="wprm-sp-capability">
            <select
                id={ id }
                className="wprm-sp-select"
                value={ custom ? '__custom' : value }
                disabled={ disabled }
                aria-describedby={ [ describedBy, listId ].filter( Boolean ).join( ' ' ) }
                onChange={ ( e ) => {
                    if ( '__custom' === e.target.value ) {
                        setCustom( true );
                    } else {
                        setCustom( false );
                        onChange( e.target.value );
                    }
                } }
            >
                <optgroup label={ __wprm( 'Standard WordPress roles' ) }>
                    { CAPABILITY_CHOICES.map( ( choice ) => <option key={ choice.value } value={ choice.value }>{ choice.label }</option> ) }
                </optgroup>
                <optgroup label={ __wprm( 'Other' ) }>
                    <option value="__custom">{ __wprm( 'Custom capability…' ) }</option>
                </optgroup>
            </select>
            {
                custom
                && <input
                    type="text"
                    className="wprm-sp-input wprm-sp-mono"
                    value={ value || '' }
                    disabled={ disabled }
                    aria-label={ __wprm( 'Capability for %name%' ).replace( '%name%', row.name ) }
                    aria-describedby={ listId }
                    spellCheck={ false }
                    onChange={ ( e ) => onChange( e.target.value.replace( /[,\s]/g, '' ) ) }
                />
            }
            {
                // A standard role says what it is; only its capability name, small, for developers.
                custom
                ? <span className="wprm-sp-control-note" id={ listId }>{ rolesText }</span>
                : <span className="wprm-sp-capability-name" id={ listId }>{ value }</span>
            }
        </span>
    );
};

// Text settings of a chapter this edition does not include that show as text to read.
export const READONLY_TYPES = [ 'code', 'richTextarea', 'textarea', 'text' ];

/**
 * A text, rich text or code setting of a chapter this edition does not include: its content to
 * read and select, instead of a dead editor. Nothing for an empty one. A plain text stays on one
 * line. Keys never come here: they keep their masked control.
 */
export const ReadOnlyText = ( { row, value } ) => {
    const text = 'richTextarea' === row.type ? String( value || '' ).replace( /<[^>]+>/g, ' ' ).replace( /\s+/g, ' ' ).trim() : String( value || '' ).trim();
    if ( ! text ) {
        return <span className="wprm-sp-muted wprm-sp-readonly-empty">{ __wprm( 'Empty' ) }</span>;
    }
    if ( 'text' === row.type ) {
        return <span className="wprm-sp-readonly wprm-sp-readonly-line">{ text }</span>;
    }
    return <pre className={ `wprm-sp-readonly${ 'code' === row.type ? ' wprm-sp-mono' : '' }` }>{ text }</pre>;
};

// Today's components take { setting, settings, value, onValueChange, settingsChanged }.
const legacy = ( Component, options = {} ) => {
    const Wrapped = ( { row, value, onChange, disabled, values, hasEdits } ) => (
        <div className={ `wprm-sp-legacy-control${ disabled ? ' is-disabled' : '' }` } inert={ disabled ? '' : undefined }>
            <Component
                setting={ row }
                settings={ values }
                settingsChanged={ !! hasEdits }
                value={ options.display ? Helpers.beforeSettingDisplay( row.id, { [ row.id ]: value } ) : value }
                onValueChange={ ( next ) => onChange( options.display ? Helpers.beforeSettingSave( next, row.id, values ) : next ) }
            />
        </div>
    );
    return Wrapped;
};

const TYPES = {
    toggle: Toggle,
    dropdown: Select,
    text: Text,
    email: ( props ) => <Text { ...props } type="email" />,
    number: NumberInput,
    textarea: Textarea,
    color: Color,
    code: legacy( SettingCode ),
    richTextarea: legacy( SettingRichTextarea ),
    dropdownMultiselect: legacy( SettingDropdownMultiselect ),
    dropdownRecipe: legacy( SettingDropdownRecipe ),
    dropdownTemplateLegacy: legacy( SettingDropdownTemplateLegacy ),
    dropdownTemplateModern: legacy( SettingDropdownTemplateModern ),
    unitConversionUnits: legacy( SettingUnitConversionUnits, { display: true } ),
    jupiterAccessToken: legacy( SettingJupiterAccessToken ),
};

/**
 * The control component of a row.
 *
 * @param {Object} row Row.
 * @return {Function|null}
 */
export const getControl = ( row ) => {
    if ( isCapabilitySetting( row ) ) {
        return Capability;
    }
    if ( row.id && SECRETS.has( row.id ) && [ 'text', 'textarea' ].includes( row.type ) ) {
        return Secret;
    }
    if ( pickerKind( row ) ) {
        return Picker;
    }
    return TYPES[ row.type ] || null;
};

// Controls whose label cannot point at one element: the row label is not a <label for>.
export const WRAPPED_TYPES = [ 'code', 'richTextarea', 'dropdownMultiselect', 'dropdownRecipe', 'dropdownTemplateLegacy', 'dropdownTemplateModern', 'unitConversionUnits', 'jupiterAccessToken' ];

// Wide controls go under the label instead of next to it.
export const WIDE_TYPES = [ 'code', 'richTextarea', 'textarea', 'unitConversionUnits', 'jupiterAccessToken' ];
