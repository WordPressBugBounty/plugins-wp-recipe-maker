import React from 'react';
import CopyToClipboard from 'react-copy-to-clipboard';

import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';
import Loader from 'Shared/Loader';
import { asSentence, inlineFailureText, showRequestFailureDetails } from 'Shared/RequestFailure';

import { outgoingJSON } from '../editing/outgoing';
import { formatAgo } from './time';

/**
 * A save whose request failed (offline, logged out, blocked, a server error): why, in the case's
 * short words; that what was typed is kept, only when its backup was written; and Try again, Log in
 * again and Details (the shared notice for this failure, with the technical details).
 *
 * @param {Object} props  The save status props.
 * @param {Object} backup The backup status.
 * @return {{ status: Object, keptNote: Object|null, failureActions: Object }}
 */
const failedSave = ( props, backup ) => {
    const failure = props.saveFailure;
    const text = failure ? inlineFailureText( failure ) : null;

    return {
        status: (
            <span className="wprm-admin-modal-save-error wprm-recipe-editor-status-failed">
                { text && text.summary ? asSentence( formatText( __wprm( 'Couldn\'t save: %reason%' ), { reason: text.summary } ) ) : __wprm( 'Couldn\'t save.' ) }
            </span>
        ),
        keptNote: props.changesMade && 'saved' === backup.status ? <span>{ __wprm( 'What you typed is kept on this device.' ) }</span> : null,
        failureActions: (
            <span className="wprm-recipe-editor-status-actions">
                {
                    text && text.login && text.loginUrl
                    && <a href={ text.loginUrl } target="_blank" rel="noopener noreferrer">{ __wprm( 'Log in again' ) }</a>
                }
                {
                    props.onRetrySave
                    && <button type="button" className="button-link" onClick={ () => props.onRetrySave() }>{ __wprm( 'Try again' ) }</button>
                }
                {
                    failure
                    && <button type="button" className="button-link" onClick={ () => showRequestFailureDetails( failure ) }>{ __wprm( 'Details' ) }</button>
                }
            </span>
        ),
    };
};

/**
 * The same failed save as one message, for the shell's notice on short screens, which have no
 * save status line.
 */
export const SaveFailureMessage = ( props ) => {
    const { status, keptNote, failureActions } = failedSave( props, props.backupStatus || {} );
    return <>{ status } { keptNote } { failureActions }</>;
};

/**
 * The save status (docs/plans/archive/20.0.0-recipe-modal.md, section 8.1): saved to the site, backed
 * up on this device and live on a published post are different things and are shown as such.
 * It sits next to the recipe's name in the top bar, and above the bottom bar on phones.
 */
const SaveStatus = ( props ) => {
    const copyLink = ( text, explain = true ) => (
        <CopyToClipboard
            text={ outgoingJSON( props.recipe ) }
            onCopy={ ( copied, result ) => props.onNotice(
                result
                    ? { message: __wprm( 'The recipe has been copied. Restore it with "Restore from backup" in the "⋯" menu.' ), type: 'success' }
                    : { message: __wprm( 'Your browser did not let us copy the recipe. Try again, or try in another browser.' ), type: 'error' }
            ) }
        >
            <button type="button" className="button-link">{ text }{ explain ? ` ${ __wprm( 'Click to copy the recipe to your clipboard.' ) }` : '' }</button>
        </CopyToClipboard>
    );

    // Save status (docs/plans/archive/20.0.0-recipe-modal.md, section 8.1): saved to the site,
    // backed up on this device and live on a published post are different things.
    const backup = props.backupStatus || {};
    const parentPost = props.parentPost;
    let status = null;
    let failureActions = null;
    // After a failed save, saying that what was typed is kept takes the place of the backup line.
    let keptNote = null;

    // A save that runs long is still saving; it says so and offers the copy.
    if ( props.savingChanges && 'waiting' === props.saveResult ) {
        status = <span>{ copyLink( __wprm( 'This is taking a long time. Maybe something went wrong?' ) ) } <Loader /></span>;
    } else if ( props.savingChanges ) {
        status = <span className="wprm-recipe-editor-status-saving"><Loader /> { __wprm( 'Saving…' ) }</span>;
    } else if ( 'failed' === props.saveResult ) {
        ( { status, keptNote, failureActions } = failedSave( props, backup ) );
    } else if ( 'locked' === props.saveResult ) {
        status = <span className="wprm-admin-modal-save-error">{ __wprm( 'Couldn\'t save: this recipe is being saved somewhere else. Try again in a moment.' ) }</span>;
    } else if ( 'conflict' === props.saveResult && props.changesMade ) {
        status = <span className="wprm-admin-modal-save-error">{ __wprm( 'Couldn\'t save: this recipe was changed somewhere else.' ) }</span>;
    } else if ( 'not_saved' === props.saveResult ) {
        status = <span className="wprm-admin-modal-save-error">{ props.saveErrorMessage ? props.saveErrorMessage : __wprm( 'Not everything could be saved.' ) }</span>;
    } else if ( 'warning' === props.saveResult ) {
        // Saved, but not everything could be stored; the warnings follow. What the site didn't
        // take stays in the editor as unsaved, with its backup.
        status = <span className="wprm-recipe-editor-status-warning">{ __wprm( 'Saved with warnings:' ) }</span>;
    } else if ( props.changesMade ) {
        status = <span>{ __wprm( 'Unsaved changes' ) }</span>;
    } else if ( props.example ) {
        status = <span>{ __wprm( 'Example · nothing is saved on your site' ) }</span>;
    } else if ( props.recipe && props.recipe.id ) {
        status = <span>{ __wprm( 'Saved to your site' ) }</span>;
    } else {
        status = <span>{ __wprm( 'Not saved yet' ) }</span>;
    }

    let backupNote = null;
    if ( props.changesMade && ! props.savingChanges && ! keptNote && ! props.example ) {
        if ( 'saved' === backup.status ) {
            backupNote = <span>{ formatText( __wprm( 'Backup on this device, %time%' ), { time: formatAgo( backup.savedAt ) } ) }</span>;
        } else if ( 'unavailable' === backup.status ) {
            backupNote = <span className="wprm-admin-modal-save-warning">{ __wprm( 'Backup unavailable on this device.' ) } { copyLink( __wprm( 'Copy recipe data' ), false ) }</span>;
        }
    }

    // Saving changes the live page when the recipe is in a published post.
    const liveNote = parentPost && 'publish' === parentPost.status && parentPost.title
        ? <span>{ __wprm( 'Live on %post%' ).split( '%post%' ).map( ( part, index ) => (
            <React.Fragment key={ index }>
                { 0 < index && ( parentPost.url ? <a href={ parentPost.url } target="_blank" rel="noopener noreferrer">{ parentPost.title }</a> : parentPost.title ) }{ part }
            </React.Fragment>
        ) ) }</span>
        : null;

    return (
            <div className={ `wprm-recipe-editor-status${ failureActions ? ' wprm-recipe-editor-status-has-failure' : '' }` } aria-live="polite">
                { status }
                { keptNote }
                { failureActions }
                { backupNote && <span aria-hidden="true">·</span> }
                { backupNote }
                { liveNote && <span aria-hidden="true">·</span> }
                { liveNote }
                {
                    props.onAddToPost
                    &&
                    <span className="wprm-recipe-editor-status-not-in-post">
                        <span aria-hidden="true">·</span> { __wprm( 'Not in a post yet' ) } <span aria-hidden="true">·</span> <button type="button" className="button-link" onClick={ props.onAddToPost }>{ __wprm( 'Add to a post' ) }</button>
                    </span>
                }
                {
                    ( 'warning' === props.saveResult || 'not_saved' === props.saveResult )
                    && props.saveWarnings && 0 < props.saveWarnings.length
                    &&
                    <span className="wprm-admin-modal-save-warning">{ props.saveWarnings.join( ' ' ) }</span>
                }
                {
                    props.historyLimitNotice
                    &&
                    <span className="wprm-admin-modal-recipe-history-notice">{ props.historyLimitNotice }</span>
                }
            </div>
    );
};
export default SaveStatus;
