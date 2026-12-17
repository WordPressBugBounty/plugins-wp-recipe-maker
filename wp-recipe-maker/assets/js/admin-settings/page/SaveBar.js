import React, { useEffect, useRef, useState } from 'react';

import Tooltip from 'Shared/Tooltip';
import { __wprm } from 'Shared/Translations';
import RequestFailureInline from 'Shared/RequestFailureInline';

import { usePage } from './context';
import { ConfirmDialog } from './Dialog';
import { refusedReason } from './operation';
import OperationStatus from './OperationStatus';

/**
 * Names of chapters in a sentence: "A", "A and B", "A, B and C", "A, B and 3 more".
 *
 * @param {Array} names Names.
 * @return {string}
 */
export const listNames = ( names ) => {
    if ( 4 < names.length ) {
        return __wprm( '%list% and %count% more' ).replace( '%list%', names.slice( 0, 2 ).join( ', ' ) ).replace( '%count%', names.length - 2 );
    }
    if ( 1 < names.length ) {
        return __wprm( '%list% and %last%' ).replace( '%list%', names.slice( 0, -1 ).join( ', ' ) ).replace( '%last%', names[ names.length - 1 ] );
    }
    return names[ 0 ] || '';
};

/**
 * The bar at the bottom while there are unsaved changes: how many, in which chapters, Discard,
 * Review and Save (section 3.1).
 */
const SaveBar = ( { onReview } ) => {
    const { settings, editedChapters, built, errors, openSetting } = usePage();
    const { state } = settings;
    const [ confirmDiscard, setConfirmDiscard ] = useState( false );
    const count = Object.keys( state.edits ).length;
    const invalid = Object.keys( errors );
    const notSaved = Object.keys( state.notSaved || {} );
    // The unsaved changes' own write that is not settled (checking, or not known).
    const operation = state.operation && state.operation.op.fromEdits ? state.operation : null;

    // Ctrl+S or Cmd+S saves the unsaved changes, as the Save button does: not while saving, and a
    // value that needs fixing is shown instead. Without unsaved changes the browser keeps the keys.
    const shortcut = useRef( null );
    shortcut.current = () => {
        if ( state.saving ) {
            return;
        }
        if ( invalid.length ) {
            openSetting( invalid[ 0 ] );
            return;
        }
        settings.save();
    };
    useEffect( () => {
        const onKeyDown = ( event ) => {
            if ( ! ( event.ctrlKey || event.metaKey ) || event.altKey || event.shiftKey || 's' !== String( event.key ).toLowerCase() ) {
                return;
            }
            // Not underneath a window: this page's own, or one of WordPress (the command palette).
            // Open ones only: the link window of the text editor is always in the page, hidden.
            const target = event.target && event.target.closest ? event.target : null;
            if ( ! count || document.querySelector( '.wprm-sp-dialog-overlay, .components-modal__screen-overlay' ) || ( target && target.closest( '[role="dialog"]' ) ) ) {
                return;
            }
            event.preventDefault();
            shortcut.current();
        };
        document.addEventListener( 'keydown', onKeyDown );
        return () => document.removeEventListener( 'keydown', onKeyDown );
    }, [ count ] );

    // Only for the unsaved changes: an import shows its state in its dialog.
    if ( ! count && ! operation && ! ( state.saving && state.submitted && Object.keys( state.submitted ).length ) ) {
        return null;
    }

    const names = editedChapters.map( ( slug ) => ( built.chapters[ slug ] ? built.chapters[ slug ].name : __wprm( 'Other settings' ) ) );

    return (
        <div className="wprm-sp-savebar" role="region" aria-label={ __wprm( 'Unsaved changes' ) }>
            <div className="wprm-sp-savebar-text">
                <span className="wprm-sp-dot wprm-sp-dot-unsaved" aria-hidden="true" />
                <strong>{ 1 === count ? __wprm( '1 unsaved change' ) : __wprm( '%count% unsaved changes' ).replace( '%count%', count ) }</strong>
                { 0 < names.length && <span className="wprm-sp-savebar-where">{ __wprm( 'in %chapters%' ).replace( '%chapters%', listNames( names ) ) }</span> }
                {
                    0 < invalid.length
                    && <span className="wprm-sp-savebar-invalid" role="alert">
                        { 1 === invalid.length ? __wprm( '1 value needs fixing before saving.' ) : __wprm( '%count% values need fixing before saving.' ).replace( '%count%', invalid.length ) }
                        { ' ' }
                        <button type="button" className="button-link" onClick={ () => openSetting( invalid[ 0 ] ) }>{ __wprm( 'Show' ) }</button>
                    </span>
                }
                {
                    operation
                    && <OperationStatus
                        operation={ operation }
                        busy={ state.saving }
                        className="wprm-sp-savebar-invalid"
                        onRetry={ () => settings.save() }
                        onCheck={ () => settings.checkAgain() }
                    />
                }
                {
                    0 < notSaved.length
                    && <span className="wprm-sp-savebar-invalid" role="alert">
                        { ( 1 === notSaved.length ? __wprm( '1 change was not saved: %reason%. It is kept here.' ) : __wprm( '%count% changes were not saved: %reason%. They are kept here.' ).replace( '%count%', notSaved.length ) ).replace( '%reason%', refusedReason( notSaved.map( ( id ) => ( { id, reason: state.notSaved[ id ] } ) ) ) ) }
                        { ' ' }
                        <button type="button" className="button-link" onClick={ () => openSetting( notSaved[ 0 ] ) }>{ __wprm( 'Show' ) }</button>
                    </span>
                }
                {
                    state.failure
                    && <RequestFailureInline
                        failure={ true === state.failure ? null : state.failure }
                        fallback={ __wprm( 'The settings could not be saved. Your changes are kept.' ) }
                        lead={ __wprm( 'Couldn’t save: %reason%' ) }
                        note={ __wprm( 'Your changes are kept.' ) }
                        short
                        className="wprm-sp-save-failure"
                        onRetry={ () => settings.save() }
                    />
                }
            </div>
            <div className="wprm-sp-savebar-actions">
                <button type="button" className="button-link wprm-sp-savebar-discard" disabled={ state.saving } onClick={ () => setConfirmDiscard( true ) }>{ __wprm( 'Discard' ) }</button>
                <button type="button" className="button button-compact" disabled={ state.saving } onClick={ onReview }>{ 1 === count ? __wprm( 'Review change' ) : __wprm( 'Review changes' ) }</button>
                <Tooltip content={ __wprm( 'Save changes (Ctrl+S or ⌘S)' ) }>
                    <button type="button" className="button button-primary button-compact" disabled={ state.saving || 0 < invalid.length } onClick={ () => settings.save() } aria-keyshortcuts="Control+S Meta+S">
                        { state.saving ? __wprm( 'Saving…' ) : __wprm( 'Save changes' ) }
                    </button>
                </Tooltip>
            </div>
            {
                confirmDiscard
                && <ConfirmDialog
                    title={ __wprm( 'Discard your changes?' ) }
                    text={ 1 === count ? __wprm( 'The change you made is not saved and will be lost.' ) : __wprm( 'The %count% changes you made are not saved and will be lost.' ).replace( '%count%', count ) }
                    confirm={ __wprm( 'Discard' ) }
                    danger
                    onConfirm={ () => settings.discard() }
                    onClose={ () => setConfirmDiscard( false ) }
                />
            }
        </div>
    );
};

export default SaveBar;
