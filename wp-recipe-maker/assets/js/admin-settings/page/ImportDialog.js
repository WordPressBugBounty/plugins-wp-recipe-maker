import React, { Fragment, useEffect, useRef, useState } from 'react';

import { __wprm } from 'Shared/Translations';
import RequestFailureInline from 'Shared/RequestFailureInline';

import { carryImportChoices, importBase, importSelection } from '../model/tools';
import { formatValue } from '../model/values';
import Api from './api';
import { usePage } from './context';
import { DEFAULTS } from './data';
import Dialog from './Dialog';
import OperationStatus from './OperationStatus';

const FIRST = 10;

/**
 * A value in full, for comparing an old and a new value that are too long for one line.
 *
 * @param {*} value Value.
 * @return {string}
 */
const fullText = ( value ) => {
    if ( null === value || undefined === value || '' === value ) {
        return '—';
    }
    return 'object' === typeof value ? JSON.stringify( value, null, 2 ) : String( value );
};

/**
 * Whether the short form of a value leaves something out.
 *
 * @param {Object} row   Setting.
 * @param {*}      value Value.
 * @return {boolean}
 */
const isLong = ( row, value ) => {
    if ( null === value || undefined === value || 'boolean' === typeof value ) {
        return false;
    }
    if ( 'object' === typeof value ) {
        return true;
    }
    const text = String( value );
    return 40 < text.length || /\n/.test( text );
};

/**
 * Import with a look at what changes first (section 3.9): what will change (untick to leave
 * out), what is the same, what is left out, and settings that point to a template or recipe
 * this site does not have. Applied as one save.
 */
const ImportDialog = ( { file, onClose: close } ) => {
    const { details, settings, built } = usePage();
    // The import's own write, while it is not settled: the dialog says what is true and stays open.
    const operation = settings.state.operation && 'import' === settings.state.operation.op.source ? settings.state.operation : null;
    const onClose = () => {
        if ( operation ) {
            settings.dismissOperation();
        }
        close();
    };
    const [ preview, setPreview ] = useState( null );
    const [ failure, setFailure ] = useState( false );
    const [ unticked, setUnticked ] = useState( new Set() );
    const [ choices, setChoices ] = useState( {} );
    const [ all, setAll ] = useState( false );
    const [ applying, setApplying ] = useState( false );
    const [ compare, setCompare ] = useState( {} );
    const [ fresh, setFresh ] = useState( new Set() );
    // What each line was reviewed against, and what was chosen, across previews read again.
    const memory = useRef( { reviewed: {}, unticked: new Set(), choices: {}, first: true } );
    memory.current.unticked = unticked;
    memory.current.choices = choices;

    const load = () => {
        setFailure( false );
        Api.importPreview( file.settings, { onFailure: setFailure } ).then( ( result ) => {
            if ( result && result.changes ) {
                // Read again: what was chosen stays chosen, new lines start unticked (R3-1).
                const carried = carryImportChoices( memory.current, result );
                memory.current = { ...memory.current, reviewed: carried.reviewed, first: false };
                setPreview( result );
                setUnticked( carried.unticked );
                setChoices( carried.choices );
                setFresh( carried.fresh );
            }
        } );
    };
    useEffect( load, [] );

    const name = ( id ) => ( details[ id ] ? details[ id ].name || id : id );
    const where = ( id ) => ( details[ id ] && built.chapters[ details[ id ].chapter ] ? built.chapters[ details[ id ].chapter ].name : '' );

    const selection = preview ? importSelection( preview, unticked, choices ) : {};
    const count = Object.keys( selection ).length;

    const apply = () => {
        if ( ! preview || ! count ) {
            return;
        }
        const base = importBase( selection, memory.current.reviewed );
        setApplying( true );
        settings.save( { changes: selection, base, source: 'import', label: file.name } ).then( ( ok ) => {
            setApplying( false );
            if ( ok ) {
                close();
            } else {
                // Refused, not applied or not known: the dialog stays with what is true now.
                load();
            }
        } );
    };

    const checkAgain = () => {
        setApplying( true );
        settings.checkAgain().then( ( ok ) => {
            setApplying( false );
            if ( ok ) {
                close();
            } else {
                load();
            }
        } );
    };

    const reasons = {
        secret: __wprm( 'keys, the license and connections are never copied from a file' ),
        unknown: __wprm( 'not a setting on this site' ),
        hidden: __wprm( 'edited on its own page' ),
        invalid: __wprm( 'not a valid value' ),
        edition: __wprm( 'not active on this edition, so left as it is' ),
    };

    const status = operation && <OperationStatus operation={ operation } busy={ applying } className="wprm-sp-import-status" onRetry={ apply } onCheck={ checkAgain } />;

    let body = null;
    if ( failure ) {
        body = <RequestFailureInline failure={ failure } onRetry={ load } />;
    } else if ( ! preview ) {
        body = <p>{ __wprm( 'Reading the file…' ) }</p>;
    } else {
        const changes = all ? preview.changes : preview.changes.slice( 0, FIRST );
        const editionCount = preview.left_out.filter( ( item ) => 'edition' === item.reason ).length;
        body = (
            <>
                <ul className="wprm-sp-chips" aria-label={ __wprm( 'Summary' ) }>
                    <li className="wprm-sp-chip wprm-sp-chip-blue">{ __wprm( '%count% will change' ).replace( '%count%', preview.changes.length ) }</li>
                    <li className="wprm-sp-chip">{ __wprm( '%count% already the same' ).replace( '%count%', preview.same ) }</li>
                    { 0 < preview.left_out.length && <li className="wprm-sp-chip wprm-sp-chip-amber">{ __wprm( '%count% left out' ).replace( '%count%', preview.left_out.length ) }</li> }
                    { 0 < editionCount && <li className="wprm-sp-chip">{ 1 === editionCount ? __wprm( '1 of a higher edition left alone' ) : __wprm( '%count% of a higher edition left alone' ).replace( '%count%', editionCount ) }</li> }
                    { 0 < preview.choices.length && <li className="wprm-sp-chip wprm-sp-chip-red">{ __wprm( '%count% need a choice' ).replace( '%count%', preview.choices.length ) }</li> }
                </ul>
                {
                    0 < fresh.size
                    && <p className="wprm-sp-import-fresh" role="status">
                        { 1 === fresh.size ? __wprm( '1 line is new since you looked: it is not ticked.' ) : __wprm( '%count% lines are new since you looked: they are not ticked.' ).replace( '%count%', fresh.size ) }
                    </p>
                }
                {
                    0 < preview.changes.length
                    && <>
                        <h3 className="wprm-sp-dialog-subtitle">{ __wprm( 'Will change' ) }</h3>
                        <table className="wprm-sp-table">
                            <thead>
                                <tr>
                                    <td />
                                    <th scope="col">{ __wprm( 'Setting' ) }</th>
                                    <th scope="col">{ __wprm( 'This site now' ) }</th>
                                    <th scope="col">{ __wprm( 'In the file' ) }</th>
                                </tr>
                            </thead>
                            <tbody>
                                {
                                    changes.map( ( change ) => {
                                        const row = details[ change.id ] || { id: change.id };
                                        const id = `wprm-sp-import-${ change.id }`;
                                        const long = isLong( row, change.current ) || isLong( row, change.incoming );
                                        const comparing = !! compare[ change.id ];
                                        return (
                                            <Fragment key={ change.id }>
                                            <tr>
                                                <td><input type="checkbox" id={ id } checked={ ! unticked.has( change.id ) } onChange={ ( e ) => {
                                                    const next = new Set( unticked );
                                                    if ( e.target.checked ) {
                                                        next.delete( change.id );
                                                    } else {
                                                        next.add( change.id );
                                                    }
                                                    setUnticked( next );
                                                } } /></td>
                                                <th scope="row"><label htmlFor={ id }>{ name( change.id ) }</label> <span className="wprm-sp-muted">{ where( change.id ) }</span>{ fresh.has( change.id ) && <> <span className="wprm-sp-tag wprm-sp-tag-unsaved">{ __wprm( 'New' ) }</span></> }</th>
                                                <td>{ formatValue( row, change.current, { max: 40 } ) }</td>
                                                <td>
                                                    { formatValue( row, change.incoming, { max: 40 } ) }
                                                    {
                                                        long
                                                        && <> <button type="button" className="button-link" aria-expanded={ comparing } onClick={ () => setCompare( { ...compare, [ change.id ]: ! comparing } ) }>{ comparing ? __wprm( 'Hide' ) : __wprm( 'Compare' ) }</button></>
                                                    }
                                                </td>
                                            </tr>
                                            {
                                                long && comparing
                                                && <tr className="wprm-sp-compare-row">
                                                    <td />
                                                    <td colSpan={ 3 }>
                                                        <div className="wprm-sp-compare">
                                                            <div><div className="wprm-sp-overline">{ __wprm( 'This site now' ) }</div><pre>{ fullText( change.current ) }</pre></div>
                                                            <div><div className="wprm-sp-overline">{ __wprm( 'In the file' ) }</div><pre>{ fullText( change.incoming ) }</pre></div>
                                                        </div>
                                                    </td>
                                                </tr>
                                            }
                                            </Fragment>
                                        );
                                    } )
                                }
                            </tbody>
                        </table>
                        {
                            ! all && FIRST < preview.changes.length
                            && <button type="button" className="button-link wprm-sp-more" onClick={ () => setAll( true ) }>{ __wprm( 'Show %count% more' ).replace( '%count%', preview.changes.length - FIRST ) }</button>
                        }
                    </>
                }
                {
                    0 < preview.choices.length
                    && <>
                        <h3 className="wprm-sp-dialog-subtitle">{ __wprm( 'Needs a choice' ) }</h3>
                        <ul className="wprm-sp-card wprm-sp-list">
                            {
                                preview.choices.map( ( choice ) => {
                                    const row = details[ choice.id ] || { id: choice.id };
                                    const id = `wprm-sp-import-choice-${ choice.id }`;
                                    const value = Object.prototype.hasOwnProperty.call( choices, choice.id ) ? 'default' : 'keep';
                                    return (
                                        <li key={ choice.id } className="wprm-sp-list-item wprm-sp-import-choice">
                                            <span className="wprm-sp-import-choice-text">
                                                <label htmlFor={ id }><strong>{ name( choice.id ) }</strong></label>
                                                <span id={ `${ id }-reason` }>{ choice.text || ( 'recipe' === choice.reason ? __wprm( 'The file points to a recipe that does not exist here.' ) : __wprm( 'The file points to a template that does not exist here.' ) ) }</span>
                                            </span>
                                            <select id={ id } className="wprm-sp-select" aria-describedby={ `${ id }-reason` } value={ value } onChange={ ( e ) => {
                                                const next = { ...choices };
                                                if ( 'default' === e.target.value ) {
                                                    next[ choice.id ] = DEFAULTS[ choice.id ];
                                                } else {
                                                    delete next[ choice.id ];
                                                }
                                                setChoices( next );
                                            } }>
                                                <option value="keep">{ __wprm( 'Keep “%value%”' ).replace( '%value%', formatValue( row, choice.current, { max: 30 } ) ) }</option>
                                                <option value="default">{ __wprm( 'Use the default: %value%' ).replace( '%value%', formatValue( row, DEFAULTS[ choice.id ], { max: 30 } ) ) }</option>
                                            </select>
                                        </li>
                                    );
                                } )
                            }
                        </ul>
                    </>
                }
                {
                    0 < preview.left_out.length
                    && <>
                        <h3 className="wprm-sp-dialog-subtitle">{ __wprm( 'Left out' ) }</h3>
                        <ul className="wprm-sp-left-out">
                            {
                                Object.keys( reasons ).map( ( reason ) => {
                                    const ids = preview.left_out.filter( ( item ) => item.reason === reason ).map( ( item ) => item.id );
                                    if ( ! ids.length ) {
                                        return null;
                                    }
                                    return <li key={ reason }>{ ids.map( name ).slice( 0, 6 ).join( ', ' ) }{ 6 < ids.length ? ` ${ __wprm( '+%count% more' ).replace( '%count%', ids.length - 6 ) }` : '' }: { reasons[ reason ] }.</li>;
                                } )
                            }
                        </ul>
                    </>
                }
            </>
        );
    }

    return (
        <Dialog
            id="import"
            title={ __wprm( 'Import settings from %file%' ).replace( '%file%', file.name ) }
            onClose={ onClose }
            busy={ applying }
            className="wprm-sp-dialog-wide"
            footer={ (
                <>
                    <span className="wprm-sp-muted wprm-sp-grow">{ __wprm( 'Applied as one save. You can restore the old values from History.' ) }</span>
                    <button type="button" className="button button-compact" onClick={ onClose } disabled={ applying }>{ __wprm( 'Cancel' ) }</button>
                    <button type="button" className="button button-primary button-compact" disabled={ ! count || applying } onClick={ apply }>
                        { applying ? __wprm( 'Applying…' ) : ( 1 === count ? __wprm( 'Apply 1 change' ) : __wprm( 'Apply %count% changes' ).replace( '%count%', count ) ) }
                    </button>
                </>
            ) }
        >
            { status }
            { body }
        </Dialog>
    );
};

export default ImportDialog;
