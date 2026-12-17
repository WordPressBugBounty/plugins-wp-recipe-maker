import React, { useEffect, useRef, useState } from 'react';

import { __wprm } from 'Shared/Translations';

import { usePage } from './context';
import { visitorsSee } from '../model/chapters';
import Api from './api';
import { FOLLOW_UP, URLS } from './data';
import { nextSteps } from './impact';
import { restorable } from './history';
import { confirmationText } from './operation';

const CLOSE_ICON = <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m12 13.06 5.47 5.47 1.06-1.06L13.06 12l5.47-5.47-1.06-1.06L12 10.94 6.53 5.47 5.47 6.53 10.94 12l-5.47 5.47 1.06 1.06z" /></svg>;

/**
 * After a write: a short confirmation of what it did, with Undo, and the next step where a
 * setting needs one (section 3.8). Undo puts the values from before what the save really
 * changed (its History entry) back as unsaved changes, like "Restore earlier values" in
 * History: the save bar shows them, Review lists them, and nothing is written until Save.
 *
 * An import that is not settled shows in its own dialog; the save bar shows the unsaved
 * changes' own.
 */
const SavedNotice = () => {
    const { settings, included, values, built } = usePage();
    const { lastSave } = settings.state;
    const [ undone, setUndone ] = useState( false );
    // The permalink refresh of this save: idle, busy, done or failed.
    const [ refresh, setRefresh ] = useState( 'idle' );
    const refreshed = useRef( null );

    const changed = lastSave ? lastSave.changed : [];
    const steps = changed.length ? nextSteps( changed, URLS, FOLLOW_UP.rewrite_ids, settings.state.saved ) : [];
    // A reminder only: the cache plugin that is active, when the save changes what visitors see.
    const cacheLine = changed.length && FOLLOW_UP.cache_plugin && visitorsSee( built, changed )
        ? __wprm( 'Clear the %plugin% cache if visitors don\'t see this right away.' ).replace( '%plugin%', FOLLOW_UP.cache_plugin )
        : '';

    useEffect( () => {
        setUndone( false );
        setRefresh( 'idle' );
    }, [ lastSave ] );

    useEffect( () => {
        if ( 'done' === refresh && refreshed.current ) {
            refreshed.current.focus();
        }
    }, [ refresh ] );

    useEffect( () => {
        // After Undo the notice below has its own, shorter time.
        if ( ! lastSave || undone ) {
            return undefined;
        }
        // With a next step or a problem it stays; otherwise it goes away by itself.
        if ( steps.length || lastSave.refused.length || lastSave.skipped.length || lastSave.checked || 'failed' === lastSave.history ) {
            return undefined;
        }
        const timer = window.setTimeout( () => settings.dismissSave(), 12000 );
        return () => window.clearTimeout( timer );
    }, [ lastSave, undone ] );

    // After Undo, the notice says where the earlier values went, then goes away: at once when
    // those unsaved changes are gone again (discarded, or saved).
    const unsavedCount = Object.keys( settings.state.edits ).length;
    useEffect( () => {
        if ( ! undone ) {
            return undefined;
        }
        if ( ! unsavedCount ) {
            settings.dismissSave();
            return undefined;
        }
        const timer = window.setTimeout( () => settings.dismissSave(), 8000 );
        return () => window.clearTimeout( timer );
    }, [ undone, ! unsavedCount ] );

    if ( ! lastSave ) {
        return null;
    }

    if ( undone ) {
        return (
            <div className="wprm-sp-saved" role="status">
                <span className="wprm-sp-grow">{ __wprm( 'The earlier values are back as unsaved changes. Review them, then save to keep them.' ) }</span>
                <button type="button" className="wprm-sp-icon-button" aria-label={ __wprm( 'Close' ) } onClick={ settings.dismissSave }>{ CLOSE_ICON }</button>
            </div>
        );
    }

    // One next step at a time: the first, and after the permalinks are refreshed the next one.
    const permalinks = steps.length && 'permalinks' === steps[0].id ? steps[0] : null;
    const step = permalinks && 'done' === refresh ? steps[1] || null : steps[0] || null;
    const text = confirmationText( lastSave );
    const warning = lastSave.checked || lastSave.refused.length || 'failed' === lastSave.history;
    // Undo puts back what this save changed, from its History entry; never keys.
    const canUndo = lastSave.entry && 0 < Object.keys( restorable( lastSave.entry, values, included ) ).length;

    const refreshPermalinks = () => {
        setRefresh( 'busy' );
        Api.refreshPermalinks( { onFailure: () => {} } ).then( ( result ) => setRefresh( result && result.refreshed ? 'done' : 'failed' ) );
    };

    let stepText = step ? step.text : '';
    // Light buttons on the dark notice (wprm-sp-saved-action), readable and with a focus ring.
    let action = step ? <a className="button button-compact wprm-sp-saved-action" href={ step.url }>{ step.label }</a> : null;
    if ( permalinks && step === permalinks ) {
        if ( 'failed' === refresh ) {
            stepText = __wprm( 'The permalinks could not be refreshed.' );
            action = (
                <>
                    <button type="button" className="button button-compact wprm-sp-saved-action" onClick={ refreshPermalinks }>{ __wprm( 'Try again' ) }</button>
                    { permalinks.url && <a className="wprm-sp-saved-link" href={ permalinks.url }>{ __wprm( 'Open the Permalinks screen' ) }</a> }
                </>
            );
        } else {
            action = (
                <button type="button" className="button button-compact wprm-sp-saved-action" onClick={ refreshPermalinks } disabled={ 'busy' === refresh }>
                    { 'busy' === refresh ? __wprm( 'Refreshing permalinks…' ) : permalinks.label }
                </button>
            );
        }
    }

    const undo = () => {
        settings.restore( lastSave.entry, included );
        setUndone( true );
    };

    return (
        <div className={ `wprm-sp-saved${ warning ? ' is-warning' : '' }` } role="status">
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-1.2 14.2-4-4 1.4-1.4 2.6 2.6 5.4-5.4 1.4 1.4z" /></svg>
            <span className="wprm-sp-grow">
                { text }
                { permalinks && 'done' === refresh && <> <span className="wprm-sp-saved-done" tabIndex={ -1 } ref={ refreshed }>{ __wprm( 'Permalinks refreshed.' ) }</span></> }
                { stepText ? ` ${ stepText }` : '' }
                { cacheLine && <span className="wprm-sp-saved-cache">{ cacheLine }</span> }
            </span>
            { action }
            { canUndo && <button type="button" className="button-link" onClick={ undo }>{ __wprm( 'Undo' ) }</button> }
            <button type="button" className="wprm-sp-icon-button" aria-label={ __wprm( 'Close' ) } onClick={ settings.dismissSave }>{ CLOSE_ICON }</button>
        </div>
    );
};

export default SavedNotice;
