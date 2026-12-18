import React, { useState } from 'react';

import '../../../../css/admin/modal/recipe/site-checks.scss';

import { __wprm } from 'Shared/Translations';

import EditorDialog from '../shell/EditorDialog';
import { getGoogleLevel, getRowDefault } from './site-checks';

/**
 * "What to check" (docs/plans/archive/20.0.0-recipe-modal.md, section 9.2): the site's list of what
 * every recipe should have, for administrators. Two parts, like the Checks panel: what Google's
 * recipe results ask for, under their switch, and what this site adds to that. Where a row is
 * says what it starts as: one Google asks for is ticked, one the site adds is not. With Google
 * off nothing starts ticked. The list describes food recipes; How-to instructions differ in a
 * few rows.
 *
 * @param {Object}   props
 * @param {Array}    props.rows     Rows (site-check-rows.js).
 * @param {Array}    props.groups   Groups of the rows a site adds, in order: [ { id, label } ].
 * @param {Object}   props.settings Normalized choices: { google, fields }.
 * @param {Function} props.onSave   Called with the edited choices; resolves to whether they were saved.
 * @param {Function} props.onClose  Close without saving.
 */
const SiteChecksDialog = ( props ) => {
    const [ draft, setDraft ] = useState( () => ( { google: props.settings.google, fields: { ...props.settings.fields } } ) );
    const [ saving, setSaving ] = useState( false );
    const [ failed, setFailed ] = useState( false );

    const isOn = ( row ) => ( 'boolean' === typeof draft.fields[ row.id ] ? draft.fields[ row.id ] : getRowDefault( row, draft.google ) );

    // Back at its default, a row is no longer a choice of the site: switched off and on again
    // by mistake, it follows Google again when Google is switched off.
    const setRow = ( row, on ) => setDraft( ( current ) => {
        const fields = { ...current.fields };

        if ( on === getRowDefault( row, current.google ) ) {
            delete fields[ row.id ];
        } else {
            fields[ row.id ] = on;
        }

        return { ...current, fields };
    } );

    const save = () => {
        setSaving( true );
        setFailed( false );
        props.onSave( draft ).then( ( saved ) => {
            // A saved list closes the dialog, which unmounts it.
            if ( ! saved ) {
                setSaving( false );
                setFailed( true );
            }
        } );
    };

    // What Google asks for in a food recipe, and what a site adds to that.
    const googleRows = props.rows.filter( ( row ) => getGoogleLevel( row, 'food' ) );
    const ownRows = props.rows.filter( ( row ) => ! getGoogleLevel( row, 'food' ) );

    // Groups of the site's rows in their order, then any an add-on brings.
    const groups = [ ...props.groups ];
    ownRows.forEach( ( row ) => {
        if ( ! groups.some( ( group ) => group.id === row.group ) ) {
            groups.push( { id: row.group, label: row.groupLabel || row.group } );
        }
    } );

    // What a row needs said with it: what it looks for, what kind of field it is, and what
    // Google does with it when that isn't what its place in the list says.
    const noteOf = ( row ) => {
        if ( draft.google && 'required' === getGoogleLevel( row, 'food' ) ) {
            return __wprm( 'Required by Google' );
        }
        if ( row.hint ) {
            return row.hint;
        }
        if ( row.typeLabel ) {
            return row.typeLabel;
        }
        if ( draft.google && ! getGoogleLevel( row, 'food' ) && getGoogleLevel( row, 'howto' ) ) {
            return __wprm( 'Google asks for it in how-tos' );
        }
        return '';
    };

    const item = ( row ) => {
        const id = `wprm-site-checks-row-${ row.id.replace( /[^a-z0-9_-]/gi, '-' ) }`;
        const note = noteOf( row );

        return (
            <label key={ row.id } className="wprm-site-checks-item" data-check={ row.id }>
                <input
                    type="checkbox"
                    checked={ isOn( row ) }
                    aria-labelledby={ id }
                    aria-describedby={ note ? `${ id }-note` : undefined }
                    onChange={ ( e ) => setRow( row, e.target.checked ) }
                />
                <span className="wprm-site-checks-item-text">
                    <span id={ id } className="wprm-site-checks-item-name">{ row.label }</span>
                    { note && <small id={ `${ id }-note` }>{ note }</small> }
                </span>
            </label>
        );
    };

    return (
        <EditorDialog
            id="site-checks"
            className="wprm-site-checks"
            title={ __wprm( 'What to check' ) }
            initialFocus=".wprm-site-checks-google input"
            onClose={ props.onClose }
            footer={ <>
                {
                    failed
                    &&
                    <span className="wprm-site-checks-error" role="alert">{ __wprm( 'What to check could not be saved.' ) }</span>
                }
                <span className="wprm-recipe-editor-dialog-grow"></span>
                <button type="button" className="button-link" onClick={ () => setDraft( { google: true, fields: {} } ) }>{ __wprm( 'Reset' ) }</button>
                <button type="button" className="button button-compact" onClick={ props.onClose }>{ __wprm( 'Cancel' ) }</button>
                <button type="button" className="button button-primary button-compact" disabled={ saving } onClick={ save }>{ __wprm( 'Save for this site' ) }</button>
            </> }
        >
            <p className="wprm-site-checks-intro">{ __wprm( 'For every recipe on this site, and for everyone who edits them. Nothing here stops a recipe from being saved.' ) }</p>

            <section className={ `wprm-site-checks-part wprm-site-checks-part-google${ draft.google ? '' : ' wprm-site-checks-part-off' }` } role="group" aria-labelledby="wprm-site-checks-google-title">
                <label className="wprm-site-checks-google">
                    <span className="wprm-recipe-editor-switch">
                        <input
                            type="checkbox"
                            role="switch"
                            checked={ draft.google }
                            aria-labelledby="wprm-site-checks-google-title"
                            aria-describedby="wprm-site-checks-google-text"
                            onChange={ ( e ) => setDraft( ( current ) => ( { ...current, google: e.target.checked } ) ) }
                        />
                        <span className="wprm-recipe-editor-switch-track" aria-hidden="true"></span>
                    </span>
                    <span>
                        <strong id="wprm-site-checks-google-title">{ __wprm( 'Google recipe results' ) }</strong>
                        <span id="wprm-site-checks-google-text" className="wprm-site-checks-part-text">
                            {
                                draft.google
                                ? __wprm( 'Check what Google needs to show a recipe as a rich result, with a preview of that result.' )
                                : __wprm( 'Off: nothing is checked for Google and its preview is gone. For recipes that search engines don\'t see.' )
                            }
                        </span>
                    </span>
                </label>
                {
                    0 < googleRows.length
                    &&
                    <>
                        <p className="wprm-site-checks-lead">
                            {
                                draft.google
                                ? __wprm( 'Google asks for these. Untick one to stop checking it.' )
                                : __wprm( 'What Google would ask for. Tick what this site expects anyway.' )
                            }
                        </p>
                        <div className="wprm-site-checks-items">{ googleRows.map( item ) }</div>
                    </>
                }
            </section>

            {
                0 < ownRows.length
                &&
                <section className="wprm-site-checks-part wprm-site-checks-part-own" role="group" aria-labelledby="wprm-site-checks-own-title">
                    <div className="wprm-site-checks-part-header">
                        <strong id="wprm-site-checks-own-title">{ __wprm( 'Expected on this site' ) }</strong>
                        <span className="wprm-site-checks-part-text">{ __wprm( 'Tick what every recipe on this site should also have.' ) }</span>
                    </div>
                    {
                        groups.map( ( group ) => {
                            const rows = ownRows.filter( ( row ) => row.group === group.id );

                            if ( ! rows.length ) {
                                return null;
                            }

                            return (
                                <div key={ group.id } className="wprm-site-checks-group" role={ group.label ? 'group' : undefined } aria-labelledby={ group.label ? `wprm-site-checks-group-${ group.id }` : undefined }>
                                    { group.label && <h3 id={ `wprm-site-checks-group-${ group.id }` }>{ group.label }</h3> }
                                    <div className="wprm-site-checks-items">{ rows.map( item ) }</div>
                                </div>
                            );
                        } )
                    }
                </section>
            }
        </EditorDialog>
    );
};

export default SiteChecksDialog;
