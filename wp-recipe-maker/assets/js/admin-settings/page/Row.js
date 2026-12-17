import React from 'react';

import { __wprm } from 'Shared/Translations';

import { editionName } from '../model/chapters';
import { templateMismatch } from '../model/template-kind';
import { formatValue, sameValue } from '../model/values';
import { usePage } from './context';
import { DEFAULTS, SECRETS, SET_BY_CODE, TEMPLATES, URLS } from './data';
import { getControl, ReadOnlyText, READONLY_TYPES, WRAPPED_TYPES, WIDE_TYPES } from './controls';
import { reasonText } from './operation';
import { getRowExtras } from './extras';
import { getPlaceholders } from './previews';
import Menu from './Menu';
import ErrorBoundary from '../general/ErrorBoundary';
import EarlierValues from './EarlierValues';
import { DiffersDot } from './Dot';
import { Hints, hintDomId, useHints } from './Hints';
import InformationButton from '../settings/information/Button';
import SettingAmazonQueue from '../settings/special/AmazonQueue';
import SettingKitchenConnection from '../settings/special/KitchenConnection';
import LinkedText from './LinkedText';
import { pickerKind } from './Picker';

const SPECIALS = {
    amazonQueue: SettingAmazonQueue,
    kitchenConnection: SettingKitchenConnection,
};

/**
 * Copy a text, with a fallback for pages without the Clipboard API.
 *
 * @param {string} text Text.
 */
export const copyText = ( text ) => {
    if ( navigator.clipboard && navigator.clipboard.writeText ) {
        return navigator.clipboard.writeText( text ).catch( () => false );
    }
    const area = document.createElement( 'textarea' );
    area.value = text;
    document.body.appendChild( area );
    area.select();
    document.execCommand( 'copy' );
    document.body.removeChild( area );
    return Promise.resolve();
};

export const rowDomId = ( id ) => `wprm-sp-row-${ id }`;
export const controlDomId = ( id, scope = '' ) => `wprm-sp-control-${ scope }${ id }`;

/**
 * Everything a setting's row needs, shared by the normal row and the compact table and grid
 * (section 3.4): its value, states, notes and row menu.
 *
 * @param {Object} row   Built row.
 * @param {Object} state From rowState().
 * @param {string} scope Id prefix.
 * @return {Object}
 */
export const useRowModel = ( row, state = { state: 'active' }, scope = '' ) => {
    const { values, saved, edits, errors, settings, setDialog, built } = usePage();
    const id = row.id;
    // A setting only a higher edition registers has no value on this site: show its default.
    const value = undefined === values[ id ] && row.fromCatalog ? row.default : values[ id ];
    const unsaved = Object.prototype.hasOwnProperty.call( edits, id );
    const secret = SECRETS.has( id );
    const hasDefault = Object.prototype.hasOwnProperty.call( DEFAULTS, id );
    const paid = 'paid' === state.state;
    const chapter = built.chapters[ row.chapter ];
    // In a chapter this edition does not include, the chapter's note says so once; rows have no tag.
    const inUpgradeChapter = !! chapter && ! chapter.available;
    // The value as it stands on the page (the unsaved one when there is one), not the saved one:
    // a setting changed back to its default no longer differs, even before it is saved.
    const differs = hasDefault && ! row.fromCatalog && ! sameValue( value, DEFAULTS[ id ] ) && ! secret && ! inUpgradeChapter;
    // What the default is, for the dot's tooltip. The row does not show it: the dot says the
    // setting is changed, its tooltip and "Reset to …" in the menu say what from.
    const defaultText = differs && ! paid ? formatValue( row, DEFAULTS[ id ], { max: 80 } ) : '';
    // A template of another kind than the setting is for, on the value as it stands on the page.
    const otherKind = paid || row.fromCatalog ? false : templateMismatch( row, value, TEMPLATES );
    const error = errors[ id ];
    const notSaved = settings.state.notSaved && settings.state.notSaved[ id ];
    const setByCode = Object.prototype.hasOwnProperty.call( SET_BY_CODE, id );
    const controlId = controlDomId( id, scope );

    const change = ( next ) => settings.edit( { [ id ]: next } );

    const menuItems = [];
    if ( hasDefault && ! sameValue( value, DEFAULTS[ id ] ) && ! paid && ! secret ) {
        menuItems.push( { id: 'reset', label: __wprm( 'Reset to %value%' ).replace( '%value%', formatValue( row, DEFAULTS[ id ], { max: 30 } ) ), onSelect: () => change( DEFAULTS[ id ] ) } );
    }
    menuItems.push( { id: 'link', label: __wprm( 'Copy link to this setting' ), onSelect: () => copyText( `${ URLS.settings || window.location.href.split( '#' )[0] }#${ row.chapter }/${ id }` ) } );
    if ( ! secret ) {
        menuItems.push( { id: 'earlier', label: __wprm( 'Earlier values' ), onSelect: () => setDialog( { render: ( close ) => <EarlierValues row={ row } onClose={ close } /> } ) } );
    }
    menuItems.push( { id: 'id', note: `${ __wprm( 'ID' ) }: ${ id }` } );

    return {
        id,
        value,
        savedValue: saved[ id ],
        unsaved,
        secret,
        paid,
        inUpgradeChapter,
        differs,
        defaultText,
        otherKind,
        error,
        notSaved,
        setByCode,
        controlId,
        change,
        menuItems,
        undo: () => settings.undo( [ id ] ),
    };
};

/**
 * A setting's description, the same in full rows and compact cells: as text, never as HTML
 * (registered descriptions are plain text, and the old Settings page showed them as text too).
 *
 * @param {Object}  props
 * @param {Object}  props.row    Built row.
 * @param {string}  props.id     Element id, for aria-describedby.
 * @param {boolean} props.hidden Hidden until asked for (compact cells).
 */
export const RowDescription = ( { row, id, hidden = false } ) => (
    row.description ? <div className="wprm-sp-row-description" id={ id } hidden={ hidden }><LinkedText text={ String( row.description ) } setting={ row.id } /></div> : null
);

/**
 * Whether a row has notes to show under its control.
 *
 * @param {Object} model From useRowModel().
 * @return {boolean}
 */
export const hasRowNotes = ( model ) => !! ( model.unsaved || model.error || model.notSaved || model.setByCode || model.otherKind );

/**
 * A kind of template as it reads in a sentence.
 *
 * @param {string} kind recipe, snippet, roundup or favorites.
 * @return {string}
 */
const kindPhrase = ( kind ) => ( {
    snippet: __wprm( 'a snippet template' ),
    roundup: __wprm( 'a roundup template' ),
    favorites: __wprm( 'a favorites template' ),
}[ kind ] || __wprm( 'a full recipe template' ) );

/**
 * The notes under a control: what is wrong, the saved value of an unsaved change, set by code,
 * not saved.
 */
export const RowNotes = ( { row, model, noteId } ) => {
    const { saved } = usePage();
    const { id, unsaved, secret, error, notSaved, setByCode, otherKind, value } = model;
    let savedText;
    if ( secret ) {
        savedText = '' === value ? __wprm( 'The saved key is removed when you save.' ) : __wprm( 'A saved key is replaced when you save.' );
    } else {
        savedText = __wprm( 'Current saved value: %value%' ).replace( '%value%', formatValue( row, saved[ id ], { max: 40 } ) );
    }
    return (
        <div id={ noteId } className="wprm-sp-row-notes">
            { error && <div className="wprm-sp-row-error">{ error }</div> }
            {
                otherKind
                && <div className="wprm-sp-row-warning">
                    <span className="wprm-sp-dot wprm-sp-dot-attention" aria-hidden="true" />
                    <span>
                        {
                            __wprm( '“%template%” is %kind%. This setting usually takes %expected%.' )
                                .replace( '%template%', otherKind.name )
                                .replace( '%kind%', kindPhrase( otherKind.actual ) )
                                .replace( '%expected%', kindPhrase( otherKind.expected ) )
                        }
                    </span>
                </div>
            }
            { notSaved && <div className="wprm-sp-row-error">{ __wprm( 'Not saved: %reason%. Your change is kept.' ).replace( '%reason%', reasonText( 'string' === typeof notSaved ? notSaved : 'not_written' ) ) }</div> }
            {
                unsaved
                && <div className="wprm-sp-row-saved">
                    { savedText }
                    { ' · ' }
                    <button type="button" className="button-link" onClick={ model.undo } aria-label={ __wprm( 'Undo the change to %name%' ).replace( '%name%', row.name || id ) }>{ __wprm( 'Undo' ) }</button>
                </div>
            }
            {
                setByCode
                && <div className="wprm-sp-row-code">{ __wprm( 'Your theme or another plugin sets this to %value% with code. The value saved here is kept, but not used.' ).replace( '%value%', formatValue( row, SET_BY_CODE[ id ], { max: 40 } ) ) }</div>
            }
        </div>
    );
};

/**
 * Placeholder chips that insert into a text setting.
 */
export const Placeholders = ( { row, model, className = '' } ) => {
    const placeholders = model.paid ? [] : getPlaceholders( row );
    if ( ! placeholders.length ) {
        return null;
    }
    const { value, controlId, change } = model;
    return (
        <div className={ `wprm-sp-placeholders ${ className }` }>
            <span id={ `${ controlId }-insert` }>{ __wprm( 'Insert:' ) }</span>
            {
                placeholders.map( ( placeholder ) => (
                    <button
                        key={ placeholder }
                        type="button"
                        className="wprm-sp-placeholder"
                        aria-describedby={ `${ controlId }-insert` }
                        // Keep the text field focused, so the chips stay shown in a compact table.
                        onMouseDown={ ( e ) => e.preventDefault() }
                        onClick={ () => {
                            change( `${ value || '' }${ value && ! / $/.test( value ) ? ' ' : '' }${ placeholder }` );
                            const input = document.getElementById( controlId );
                            if ( input ) {
                                input.focus();
                            }
                        } }
                    >{ placeholder }</button>
                ) )
            }
        </div>
    );
};

/**
 * One setting (section 3.4): name and description, the control, and its state: differs from the
 * default, unsaved, waits for another setting, higher edition, invalid, set by code.
 *
 * @param {Object}  props
 * @param {Object}  props.row     Built row.
 * @param {Object}  props.state   From rowState().
 * @param {string}  props.scope   Id prefix, so a row in search results and its chapter don't share ids.
 * @param {boolean} props.focusTarget Whether this row is where a link pointed.
 * @param {Node}    props.note    A line across the row, above its name and control (search: what an inactive setting waits for).
 * @param {string}  props.editionShown The edition the section or block above names already: no tag for it on the row.
 */
const RowContent = ( { row, state = { state: 'active' }, scope = '', focusTarget = false, note = null, editionShown = false } ) => {
    const { values, edits } = usePage();

    if ( 'special' === row.kind && SPECIALS[ row.type ] ) {
        const Special = SPECIALS[ row.type ];
        return (
            // Focusable by script, like every row: search sends Enter here when the panel has nothing to operate.
            <div className="wprm-sp-row wprm-sp-row-special" id={ scope ? undefined : rowDomId( row.key ) } tabIndex={ -1 }>
                <Special setting={ row } settings={ values } settingsChanged={ 0 < Object.keys( edits ).length } />
            </div>
        );
    }

    if ( 'button' === row.kind ) {
        return (
            <div className="wprm-sp-row wprm-sp-row-button" id={ scope || ! row.id ? undefined : rowDomId( row.id ) } tabIndex={ -1 }>
                <div className="wprm-sp-row-label">
                    { row.name && <div className="wprm-sp-row-name">{ row.name }</div> }
                    { row.description && <div className="wprm-sp-row-description">{ row.description }</div> }
                </div>
                <div className="wprm-sp-row-control">
                    { 'button' === row.type && row.link && <InformationButton setting={ row } settingsChanged={ 0 < Object.keys( edits ).length } /> }
                </div>
            </div>
        );
    }

    return <SettingRow row={ row } state={ state } scope={ scope } focusTarget={ focusTarget } note={ note } editionShown={ editionShown } />;
};

const SettingRow = ( { row, state, scope, focusTarget, note, editionShown } ) => {
    const { values, edits } = usePage();
    const model = useRowModel( row, state, scope );
    const { id, value, unsaved, paid, inUpgradeChapter, differs, error, notSaved, setByCode, controlId } = model;
    const Control = getControl( row );
    const waiting = 'waiting' === state.state;
    const descriptionId = `${ controlId }-description`;
    const noteId = `${ controlId }-note`;
    const hints = useHints( id );
    const describedBy = [ row.description ? descriptionId : '', ( unsaved || error || setByCode || notSaved ) ? noteId : '', hints.length ? hintDomId( controlId ) : '' ].filter( Boolean ).join( ' ' ) || undefined;
    const readOnly = paid && inUpgradeChapter && READONLY_TYPES.includes( row.type ) && ! model.secret;
    const wide = WIDE_TYPES.includes( row.type ) && ! readOnly;
    const labelled = Control && ! WRAPPED_TYPES.includes( row.type ) && ! readOnly;
    const Extras = getRowExtras( row );
    const isTemplate = [ 'dropdownTemplateModern', 'dropdownTemplateLegacy' ].includes( row.type );

    const classes = [
        'wprm-sp-row',
        wide ? 'wprm-sp-row-wide' : '',
        // A block of text goes under the label; one line of text stays beside it.
        readOnly && 'text' !== row.type ? 'wprm-sp-row-readonly' : '',
        unsaved ? 'is-unsaved' : '',
        differs ? 'is-differs' : '',
        waiting ? 'is-waiting' : '',
        paid ? 'is-paid' : '',
        error || notSaved ? 'is-invalid' : '',
        focusTarget ? 'is-target' : '',
        row.nameless ? 'wprm-sp-row-nameless' : '',
    ].filter( Boolean ).join( ' ' );

    // The dot stays outside the label, so the control's name is the setting's name alone.
    const label = row.name || id;

    let control;
    if ( readOnly ) {
        control = <ReadOnlyText row={ row } value={ value } />;
    } else if ( Control ) {
        control = <Control row={ row } id={ controlId } value={ value } savedValue={ model.savedValue } onChange={ model.change } disabled={ paid } describedBy={ describedBy } invalid={ !! ( error || notSaved ) } values={ values } hasEdits={ 0 < Object.keys( edits ).length } />;
    } else {
        control = <span className="wprm-sp-control-note">{ formatValue( row, value ) }</span>;
    }

    return (
        <div className={ classes } id={ scope ? undefined : rowDomId( id ) } data-setting={ id } tabIndex={ -1 }>
            { note && <div className="wprm-sp-row-note">{ note }</div> }
            <div className="wprm-sp-row-label">
                <div className={ row.nameless ? 'wprm-sp-row-name screen-reader-text' : 'wprm-sp-row-name' }>
                    { differs && <DiffersDot value={ model.defaultText } /> }
                    { labelled ? <label htmlFor={ controlId }>{ label }</label> : <span id={ `${ controlId }-label` }>{ label }</span> }
                    { unsaved && <span className="wprm-sp-tag wprm-sp-tag-unsaved">{ __wprm( 'Unsaved' ) }</span> }
                    { paid && ! inUpgradeChapter && editionShown !== ( state.edition || row.required ) && <span className="wprm-sp-tag wprm-sp-tag-quiet">{ editionName( state.edition || row.required ) }</span> }
                    { setByCode && <span className="wprm-sp-tag wprm-sp-tag-code">{ __wprm( 'Set by code' ) }</span> }
                </div>
                <RowDescription row={ row } id={ descriptionId } />
                {
                    row.documentation
                    && <a className="wprm-sp-row-doc" href={ row.documentation } target="_blank" rel="noopener noreferrer">{ row.documentation_text || __wprm( 'Learn more' ) }</a>
                }
                <Placeholders row={ row } model={ model } />
            </div>
            <div className="wprm-sp-row-control" role={ labelled || readOnly ? undefined : 'group' } aria-labelledby={ labelled || readOnly ? undefined : `${ controlId }-label` }>
                { /* A picker has its notes under its field, inside the control: the menu stays beside the field. */ }
                <div className={ pickerKind( row ) && ! readOnly ? 'wprm-sp-row-control-line wprm-sp-row-control-line-top' : 'wprm-sp-row-control-line' }>
                    { control }
                    { ! paid && <Menu label={ __wprm( 'More for %name%' ).replace( '%name%', row.name || id ) } items={ model.menuItems } /> }
                </div>
                <RowNotes row={ row } model={ model } noteId={ noteId } />
                {
                    isTemplate && URLS.template_editor
                    && <a className="wprm-sp-row-link" href={ URLS.template_editor }>{ __wprm( 'Open in the Template Editor' ) }</a>
                }
                { Extras.map( ( Extra, index ) => <Extra key={ index } row={ row } value={ value } values={ values } inUpgradeChapter={ inUpgradeChapter } /> ) }
            </div>
            <Hints row={ row } hints={ hints } controlId={ controlId } />
        </div>
    );
};

/**
 * A row that crashes shows the shared crash notice in its place; the other rows keep working.
 */
const Row = ( props ) => {
    const { edits } = usePage();
    return (
        <ErrorBoundary settingId={ props.row.id || props.row.key } settingsChanged={ 0 < Object.keys( edits ).length }>
            <RowContent { ...props } />
        </ErrorBoundary>
    );
};

export default Row;
