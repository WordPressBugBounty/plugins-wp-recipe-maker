import React, { useState } from 'react';

import { __wprm } from 'Shared/Translations';

import { compactParts } from '../model/compact';
import { usePage } from './context';
import { SECRETS } from './data';
import { getControl, isCapabilitySetting } from './controls';
import { pickerKind } from './Picker';
import Menu from './Menu';
import { DiffersDot } from './Dot';
import ErrorBoundary from '../general/ErrorBoundary';
import { Hints, hintDomId, useHints } from './Hints';
import { getRowAfter, getRowBefore } from './extras';
import Row, { useRowModel, RowNotes, RowDescription, Placeholders, rowDomId, hasRowNotes } from './Row';
import LinkedText from './LinkedText';

/**
 * Split rows for the compact layout; keys and capabilities keep their own rows.
 *
 * @param {Array} items [ { row, state } ].
 * @return {Object|null}
 */
export const splitCompact = ( items ) => compactParts( items, ( row ) => ! SECRETS.has( row.id ) && ! isCapabilitySetting( row ) && ! pickerKind( row ) );

const rowClasses = ( base, model, extra = [] ) => [
    base,
    model.unsaved ? 'is-unsaved' : '',
    model.differs ? 'is-differs' : '',
    model.error || model.notSaved ? 'is-invalid' : '',
    ...extra,
].filter( Boolean ).join( ' ' );

/**
 * The visible "About" control of a compact cell, which shows its description.
 */
const InfoButton = ( { name, expanded, controls, onClick } ) => (
    <button
        type="button"
        className="wprm-sp-info"
        aria-expanded={ expanded }
        aria-controls={ controls }
        aria-label={ __wprm( 'About %name%' ).replace( '%name%', name ) }
        onClick={ onClick }
    >
        <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 15h-2v-6h2zm0-8h-2V7h2z" /></svg>
    </button>
);

/**
 * One text in the table: where it shows, and the text. The cell is the text field itself, so a
 * click or Tab edits it; placeholders show while it has focus, the description on demand.
 */
const TextRow = ( { row, state, focusTarget } ) => {
    const model = useRowModel( row, state );
    const [ described, setDescribed ] = useState( false );
    const { id, value, controlId, unsaved } = model;
    const waiting = state && 'waiting' === state.state;
    const descriptionId = `${ controlId }-description`;
    const noteId = `${ controlId }-note`;
    const hasNotes = hasRowNotes( model );
    const hints = useHints( id );
    const describedBy = [ described && row.description ? descriptionId : '', hasNotes ? noteId : '', hints.length ? hintDomId( controlId ) : '' ].filter( Boolean ).join( ' ' ) || undefined;

    return (
        <tr className={ rowClasses( 'wprm-sp-text-row', model, [ waiting ? 'is-waiting' : '', focusTarget ? 'is-target' : '' ] ) } id={ rowDomId( id ) } data-setting={ id } tabIndex={ -1 }>
            <th scope="row">
                <div className="wprm-sp-text-name">
                    { model.differs && <DiffersDot value={ model.defaultText } /> }
                    <label htmlFor={ controlId }>{ row.name || id }</label>
                    { row.description && <InfoButton name={ row.name || id } expanded={ described } controls={ descriptionId } onClick={ () => setDescribed( ! described ) } /> }
                    { unsaved && <span className="wprm-sp-tag wprm-sp-tag-unsaved">{ __wprm( 'Unsaved' ) }</span> }
                    { model.setByCode && <span className="wprm-sp-tag wprm-sp-tag-code">{ __wprm( 'Set by code' ) }</span> }
                </div>
                <RowDescription row={ row } id={ descriptionId } hidden={ ! described } />
            </th>
            <td className="wprm-sp-text-cell">
                <input
                    id={ controlId }
                    type="text"
                    className="wprm-sp-cell-input"
                    value={ null === value || undefined === value ? '' : value }
                    placeholder={ row.placeholder || __wprm( 'Empty' ) }
                    aria-describedby={ describedBy }
                    aria-invalid={ model.error || model.notSaved ? true : undefined }
                    onChange={ ( e ) => model.change( e.target.value ) }
                />
                <Placeholders row={ row } model={ model } className="wprm-sp-cell-placeholders" />
                { hasNotes && <RowNotes row={ row } model={ model } noteId={ noteId } /> }
                <Hints row={ row } hints={ hints } controlId={ controlId } />
            </td>
            <td className="wprm-sp-text-menu">
                <Menu label={ __wprm( 'More for %name%' ).replace( '%name%', row.name || id ) } items={ model.menuItems } />
            </td>
        </tr>
    );
};

/**
 * One colour or size in the grid: the name above the control.
 */
const LookCell = ( { row, state, focusTarget } ) => {
    const { values, edits } = usePage();
    const model = useRowModel( row, state );
    const [ described, setDescribed ] = useState( false );
    const Control = getControl( row );
    const { id, controlId, unsaved } = model;
    const waiting = state && 'waiting' === state.state;
    const descriptionId = `${ controlId }-description`;
    const noteId = `${ controlId }-note`;
    const hasNotes = hasRowNotes( model );
    const hints = useHints( id );
    const describedBy = [ row.description ? descriptionId : '', hasNotes ? noteId : '', hints.length ? hintDomId( controlId ) : '' ].filter( Boolean ).join( ' ' ) || undefined;

    return (
        <div className={ rowClasses( 'wprm-sp-look', model, [ waiting ? 'is-waiting' : '', focusTarget ? 'is-target' : '' ] ) } id={ rowDomId( id ) } data-setting={ id } tabIndex={ -1 }>
            <div className="wprm-sp-look-name">
                { model.differs && <DiffersDot value={ model.defaultText } /> }
                <label htmlFor={ controlId }>{ row.name || id }</label>
                { row.description && <InfoButton name={ row.name || id } expanded={ described } controls={ descriptionId } onClick={ () => setDescribed( ! described ) } /> }
                { unsaved && <span className="wprm-sp-tag wprm-sp-tag-unsaved">{ __wprm( 'Unsaved' ) }</span> }
            </div>
            { /* Read out with the control always; shown when asked for. */ }
            { row.description && <div className={ described ? 'wprm-sp-row-description' : 'screen-reader-text' } id={ descriptionId }><LinkedText text={ String( row.description ) } setting={ row.id } /></div> }
            <div className="wprm-sp-look-control">
                {
                    Control
                    && <Control row={ row } id={ controlId } value={ model.value } onChange={ model.change } describedBy={ describedBy } invalid={ !! ( model.error || model.notSaved ) } values={ values } hasEdits={ 0 < Object.keys( edits ).length } />
                }
                <Menu label={ __wprm( 'More for %name%' ).replace( '%name%', row.name || id ) } items={ model.menuItems } />
            </div>
            { hasNotes && <RowNotes row={ row } model={ model } noteId={ noteId } /> }
            <Hints row={ row } hints={ hints } controlId={ controlId } />
        </div>
    );
};

const Guarded = ( { row, children } ) => {
    const { edits } = usePage();
    return <ErrorBoundary settingId={ row.id } settingsChanged={ 0 < Object.keys( edits ).length }>{ children }</ErrorBoundary>;
};

/**
 * A run of rows: compact when it is mostly texts, colours and sizes, one row each otherwise.
 *
 * @param {Object}   props
 * @param {Array}    props.items   [ { row, state } ].
 * @param {string}   props.target  Setting a link points to.
 * @param {string}   props.listKey Unique key prefix.
 * @param {string}   props.editionShown The edition the section or block above already names: rows of it have no tag.
 */
const Rows = ( { items, target, listKey = '', editionShown = false } ) => {
    // The same structure with or without a compact part, so a row stays mounted (and keeps focus)
    // when rows that appear under it turn the run compact.
    const parts = splitCompact( items ) || { other: items, texts: [], looks: [] };
    return (
        <>
            {
                parts.other.map( ( { row, state } ) => (
                    <React.Fragment key={ row.key }>
                        { getRowBefore( row ).map( ( Before, index ) => <ErrorBoundary key={ index } settingId={ row.id } settingsChanged={ false }><Before row={ row } state={ state } /></ErrorBoundary> ) }
                        <Row row={ row } state={ state } focusTarget={ target === row.id } editionShown={ editionShown } />
                        { getRowAfter( row ).map( ( After, index ) => <ErrorBoundary key={ index } settingId={ row.id } settingsChanged={ false }><After row={ row } state={ state } /></ErrorBoundary> ) }
                    </React.Fragment>
                ) )
            }
            {
                0 < parts.texts.length
                && <div className="wprm-sp-compact wprm-sp-compact-texts">
                    <h4 className="wprm-sp-compact-label" id={ `wprm-sp-texts-${ listKey }` }>{ __wprm( 'Texts' ) }</h4>
                    <table className="wprm-sp-texts" aria-labelledby={ `wprm-sp-texts-${ listKey }` }>
                        <thead>
                            <tr>
                                <th scope="col">{ __wprm( 'Where it shows' ) }</th>
                                <th scope="col">{ __wprm( 'Text' ) }</th>
                                <th scope="col"><span className="screen-reader-text">{ __wprm( 'More' ) }</span></th>
                            </tr>
                        </thead>
                        <tbody>
                            { parts.texts.map( ( { row, state } ) => <Guarded key={ row.key } row={ row }><TextRow row={ row } state={ state } focusTarget={ target === row.id } /></Guarded> ) }
                        </tbody>
                    </table>
                </div>
            }
            {
                0 < parts.looks.length
                && <div className="wprm-sp-compact wprm-sp-compact-looks" role="group" aria-labelledby={ `wprm-sp-looks-${ listKey }` }>
                    <h4 className="wprm-sp-compact-label" id={ `wprm-sp-looks-${ listKey }` }>{ __wprm( 'Look' ) }</h4>
                    <div className="wprm-sp-looks">
                        { parts.looks.map( ( { row, state } ) => <Guarded key={ row.key } row={ row }><LookCell row={ row } state={ state } focusTarget={ target === row.id } /></Guarded> ) }
                    </div>
                </div>
            }
        </>
    );
};

export default Rows;
