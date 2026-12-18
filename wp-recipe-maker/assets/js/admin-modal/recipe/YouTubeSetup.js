import React, { createContext, forwardRef, useContext, useImperativeHandle, useState } from 'react';
import { __wprm } from 'Shared/Translations';
import ApiWrapper from 'Shared/ApiWrapper';
import EditorDialog from './shell/EditorDialog';
import DialogContents from '../general/DialogContents';
import '../../../css/admin/modal/recipe/youtube.scss';

export const YouTubeContext = createContext( null );

// Recognize the link locally. Pasting an ID must never initiate a lookup.
const hasLink = value => /(?:^|\/\/|[\s"'=])(?:[a-z0-9-]+\.)*(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^\s"']*&)?v=|(?:embed|shorts|live|v)\/))[a-z0-9_-]{11}(?![a-z0-9_-])|\[lyte\s[^\]]*\bid=["']?[a-z0-9_-]{11}/i.test( String( value || '' ) );

export const hasYouTube = recipe => ( ! ( recipe.video_id > 0 ) && hasLink( recipe.video_embed ) )
    || Object.values( recipe.instructions || {} ).some( group => Object.values( group.instructions || {} ).some( step =>
        step.type !== 'tip' && step.video && step.video.type === 'embed' && hasLink( step.video.embed )
    ) );

export function YouTubeHint( { embed } ) {
    const open = useContext( YouTubeContext );
    if ( ! open || ! hasLink( embed ) ) { return null; }
    return (
        <div className="wprm-youtube-hint">
            { __wprm( 'Video details for search engines are off.' ) }{ ' ' }
            <button type="button" className="button-link" onClick={ () => open() }>{ __wprm( 'Set up YouTube details' ) }</button>
        </div>
    );
}

const submit = data => ApiWrapper.call( wprm_admin.endpoints.modal + '/youtube', 'POST', data, { silent: true } );

// Notices open a top-level modal. Inside a recipe, EditorDialog supplies the nested focus trap.
export const YouTubeSetup = forwardRef( function YouTubeSetup( props, ref ) {
    const { setup = wprm_admin_modal.youtube_setup, recipeId, afterSave, onClose, titleId, maybeCloseModal } = props;
    const fromNotice = !! titleId;
    const Dialog = fromNotice ? DialogContents : EditorDialog;
    const [ choice, setChoice ] = useState( setup.hasKey ? 'personal' : '' );
    const [ key, setKey ] = useState( '' );
    const [ busy, setBusy ] = useState( false );
    const [ failed, setFailed ] = useState( false );
    const needsKey = choice === 'personal' && ! setup.hasKey;
    useImperativeHandle( ref, () => ( {
        hasUnsavedChanges: () => busy,
        allowCloseModal: () => ! busy,
    } ) );
    const later = () => {
        if ( busy ) { return; }
        // Closing a notice leaves it available to reopen and doesn't skip the after-save prompt.
        if ( fromNotice ) {
            maybeCloseModal();
            return;
        }
        // A failed dismissal must never hold up a completed recipe save.
        if ( setup.prompt ) { submit( { choice: 'later' } ); }
        onClose( false );
    };
    const enable = async () => {
        if ( busy || ! choice || ( needsKey && ! key.trim() ) ) { return; }
        setBusy( true );
        const result = await submit( {
            choice, accepted: true, recipeId,
            ...( needsKey ? { key: key.trim() } : {} ),
        } );
        if ( result && result.enabled ) {
            const notify = () => document.dispatchEvent( new Event( 'wprm:youtube-enabled' ) );
            if ( fromNotice ) {
                wprm_admin_modal.youtube_setup = false;
                // Let react-modal return focus to the opener before the notice moves it on.
                window.WPRM_Modal.close( () => requestAnimationFrame( notify ) );
            } else {
                onClose( true );
                notify();
            }
        } else {
            setFailed( true );
            setBusy( false );
        }
    };
    return (
        <Dialog
            titleId={ titleId }
            busy={ busy }
            id="youtube-setup"
            title={ __wprm( 'Enable YouTube video details?' ) }
            className="wprm-youtube-setup"
            initialFocus="input[type=radio]"
            onClose={ later }
            footer={ <>
                <button type="button" className="button-link" onClick={ later } disabled={ busy }>{ __wprm( 'Maybe later' ) }</button>
                <span className="wprm-recipe-editor-dialog-grow" />
                <button type="button" className="button button-primary" disabled={ busy || ! choice || ( needsKey && ! key.trim() ) } onClick={ enable }>
                    { busy ? __wprm( 'Saving…' ) : __wprm( 'Agree and enable for this site' ) }
                </button>
            </> }
        >
            { afterSave && <strong>{ __wprm( 'Recipe saved.' ) }</strong> }
            <p>{ __wprm( 'Help search engines understand the videos in your recipes. Videos will still play if you skip this step.' ) }</p>
            <fieldset disabled={ busy }>
                <legend className="screen-reader-text">{ __wprm( 'Choose a YouTube metadata service' ) }</legend>
                <label className="wprm-youtube-option">
                    <input type="radio" autoFocus={ fromNotice } name="wprm-youtube-choice" checked={ choice === 'personal' } onChange={ () => setChoice( 'personal' ) } />
                    <span><strong>{ setup.hasKey ? __wprm( 'Use my saved API key' ) : __wprm( 'Use my own API key' ) }</strong>
                        <small>{ __wprm( 'Recommended. Your server sends the video ID, site address and key directly to Google. Your quota is independent of other sites.' ) }</small>
                    </span>
                </label>
                { needsKey && <div className="wprm-youtube-key">
                    <label>{ __wprm( 'YouTube Data API key' ) }
                        <input type="password" autoComplete="new-password" value={ key } onChange={ event => setKey( event.target.value ) } />
                    </label>
                    <a href="https://help.bootstrapped.ventures/article/260-setting-your-own-youtube-data-api-key" target="_blank" rel="noopener noreferrer">{ __wprm( 'How to create a key' ) }</a>
                </div> }
                <label className="wprm-youtube-option">
                    <input type="radio" name="wprm-youtube-choice" checked={ choice === 'proxy' } onChange={ () => setChoice( 'proxy' ) } />
                    <span><strong>{ __wprm( 'Use the free WP Recipe Maker service' ) }</strong>
                        <small>{ __wprm( 'Bootstrapped Ventures receives the video ID, plugin version and server IP address. This service uses a shared quota.' ) }</small>
                    </span>
                </label>
            </fieldset>
            <p>{ __wprm( 'By enabling this feature, you agree to the following terms and privacy policy.' ) }</p>
            <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer">{ __wprm( 'YouTube Terms of Service' ) }</a>
            { ' · ' }<a href={ setup.policy } target="_blank" rel="noopener noreferrer">{ __wprm( 'Video metadata privacy policy' ) }</a>
            { failed && <p role="alert">{ __wprm( 'Could not enable video details. Check your key or review Video Metadata in Settings.' ) }</p> }
        </Dialog>
    );
} );

YouTubeSetup.dialogFrame = true;
