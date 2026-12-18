import React, { Fragment } from 'react';

import Media from '../general/Media';
import FieldMediaTile from './FieldMediaTile';
import { YouTubeHint } from '../recipe/YouTubeSetup';
import FieldTextarea from './FieldTextarea';

import { __wprm } from 'Shared/Translations';
 
const FieldVideo = (props) => {
    const hasUpload = props.id > 0;
    const hasEmbed = ! hasUpload && ( -1 == props.id || props.embed );
    const hasVideo = hasUpload || hasEmbed;

    const selectVideo = (e) => {
        e.preventDefault();

        Media.selectVideo((attachment) => {
            props.onChange( attachment.attributes.id, attachment.attributes.thumb.src );
        });
    }

    return (
        <div className="wprm-admin-modal-field-video">
            {
                props.tile && ! hasEmbed
                ?
                <FieldMediaTile icon="movie" image={ hasUpload && ( props.thumb || wprm_admin_modal.images.video ) } onClick={ selectVideo }>
                    <button type="button" className="button-link" onClick={ selectVideo }>{ hasUpload ? __wprm( 'Change Video' ) : __wprm( 'Upload Video' ) }</button>
                    {
                        hasUpload
                        ?
                        <button type="button" className="button-link" onClick={ () => props.onChange( 0, '' ) }>{ __wprm( 'Remove Video' ) }</button>
                        :
                        <button type="button" className="button-link" onClick={ () => props.onChange( -1, '' ) }>{ __wprm( 'Embed Video' ) }</button>
                    }
                </FieldMediaTile>
                :
                hasVideo
                ?
                <Fragment>
                    {
                        hasUpload
                        ?
                        <div className="wprm-admin-modal-field-video-preview">
                            <button
                                type="button"
                                className="wprm-admin-modal-field-media-preview-button"
                                aria-label={ __wprm( 'Change Video' ) }
                                onClick={ selectVideo }
                            >
                                <img
                                    src={ props.thumb || wprm_admin_modal.images.video }
                                    alt=""
                                />
                            </button>
                            <button
                                type="button"
                                className="button-link"
                                onClick={ (e) => {
                                    e.preventDefault();
                                    props.onChange( 0, '' );
                                } }
                            >{ __wprm( 'Remove Video' ) }</button>
                        </div>
                        :
                        <Fragment>
                            <FieldTextarea
                                value={ props.embed }
                                onChange={(embed) => {
                                    props.onChange( -1, '', embed );
                                }}
                                placeholder={ __wprm( 'Use URL to the video (e.g. https://www.youtube.com/watch?v=dQw4w9WgXcQ) or the full embed code.' ) }
                            />
                            <YouTubeHint embed={ props.embed } />
                            <button
                                type="button"
                                className="button-link"
                                onClick={ (e) => {
                                    e.preventDefault();
                                    props.onChange( 0, '', '' );
                                } }
                            >{ __wprm( 'Remove Video' ) }</button>
                        </Fragment>
                    }
                </Fragment>
                :
                <Fragment>
                    <button
                        type="button"
                        className="button button-secondary button-compact"
                        onClick={ selectVideo }
                    >{ __wprm( 'Upload Video' ) }</button>
                    <button
                        type="button"
                        className="button button-secondary button-compact"
                        onClick={ (e) => {
                            e.preventDefault();
                            props.onChange( -1, '' );
                        } }
                    >{ __wprm( 'Embed Video' ) }</button>
                </Fragment>
            }
        </div>
    );
}
export default FieldVideo;