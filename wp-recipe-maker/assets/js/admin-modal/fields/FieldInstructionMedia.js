import React from 'react';
const { hooks } = WPRecipeMakerAdmin['wp-recipe-maker/dist/shared'];

import Icon from 'Shared/Icon';
import Tooltip from 'Shared/Tooltip';
import { __wprm } from 'Shared/Translations';

import Media from '../general/Media';
import RowMenu from '../general/RowMenu';

const immediate = { historyMode: 'immediate', historyBoundary: true };

/**
 * The photo or video of a step, as one tile next to its text (docs/plans/archive/20.0.0-recipe-modal.md,
 * section 20, item 23).
 *
 * A press on the tile adds or changes the photo, the most used action by far. Everything
 * else is in the menu attached to it: the video, "part of the main video", removing, and
 * what add-ons add through `modalRecipeInstructionMediaActions`, like Premium's photo link
 * and tooltip. A step has a photo or a video, never both; a photo can go with a part of the
 * main video. The fields of an embedded video and of a video part show under the step's
 * text (FieldInstruction.js).
 *
 * @param {Object} props Props of the step, see FieldInstruction.js.
 * @param {Object} props.video Video of the step, never undefined.
 */
const FieldInstructionMedia = ( props ) => {
    const { video } = props;
    const hasImage = 0 < props.image;
    const hasVideo = 'upload' === video.type || 'embed' === video.type;
    const isPart = 'part' === video.type;
    const context = { hasImage, video };

    const selectImage = () => Media.selectImage( ( attachment ) => props.onChangeImage( attachment.id, attachment.url ) );
    const selectVideo = () => Media.selectVideo( ( attachment ) => props.onChangeVideo( {
        ...video,
        type: 'upload',
        id: attachment.attributes.id,
        thumb: attachment.attributes.thumb.src,
    }, immediate ) );
    const removeVideo = () => props.onChangeVideo( { ...video, type: 'none', id: 0, thumb: '', embed: '' }, immediate );

    const items = [];

    if ( ! hasVideo ) {
        items.push( { id: 'photo', label: hasImage ? __wprm( 'Change photo' ) : __wprm( 'Add photo' ), keepFocus: false, onSelect: selectImage } );
    }
    if ( hasImage ) {
        const actions = hooks.applyFilters( 'modalRecipeInstructionMediaActions', [], props, context );
        items.push( ...( Array.isArray( actions ) ? actions : [] ).filter( ( action ) => action && action.id && action.label && action.onSelect ) );
    } else {
        if ( 'embed' !== video.type ) {
            items.push( { id: 'upload', label: 'upload' === video.type ? __wprm( 'Change video' ) : __wprm( 'Upload video' ), keepFocus: false, onSelect: selectVideo } );
        }
        if ( ! hasVideo ) {
            items.push( { id: 'embed', label: __wprm( 'Embed video' ), keepFocus: false, onSelect: () => props.onChangeVideo( { ...video, type: 'embed' }, immediate ) } );
        }
    }
    if ( props.allowVideo && ! hasVideo ) {
        items.push( {
            id: 'part',
            label: isPart ? __wprm( 'Not part of the main video' ) : __wprm( 'Part of the main video' ),
            keepFocus: false,
            onSelect: () => props.onChangeVideo( { ...video, type: isPart ? 'none' : 'part', start: '', end: '', name: '' }, immediate ),
        } );
    }
    if ( hasImage ) {
        items.push( { id: 'remove-photo', label: __wprm( 'Remove photo' ), onSelect: () => props.onChangeImage( 0, '' ) } );
    }
    if ( hasVideo ) {
        items.push( { id: 'remove-video', label: __wprm( 'Remove video' ), onSelect: removeVideo } );
    }

    // Premium before 20.0.0 adds icons for the photo link and tooltip instead of menu
    // entries. `mediaMenu` tells a newer Premium to leave them out.
    const legacyProps = { ...props, mediaMenu: true };
    const legacyIcons = hooks.applyFilters( 'modalRecipeInstructionMediaIcons', [], legacyProps, context );
    const legacyLink = hasImage ? hooks.applyFilters( 'modalRecipeInstructionImageLinkIcon', false, legacyProps, context ) : false;

    let tile;
    if ( hasImage || 'upload' === video.type ) {
        const preview = hasImage ? props.image_url : video.thumb;
        tile = {
            label: hasImage ? __wprm( 'Change step photo' ) : __wprm( 'Change step video' ),
            onClick: hasImage ? selectImage : selectVideo,
            content: preview
                ? <img src={ preview } alt="" />
                : <span className="wprm-recipe-editor-step-media-empty"><Icon type={ hasImage ? 'photo' : 'movie' } /></span>,
        };
    } else if ( 'embed' === video.type ) {
        tile = {
            label: __wprm( 'Embedded video' ),
            // Its URL or embed code is the field under the step's text.
            onClick: ( e ) => {
                const field = e.currentTarget.closest( '.wprm-admin-modal-field-instruction' ).querySelector( '.wprm-admin-modal-field-instruction-video-container textarea' );
                if ( field ) {
                    field.focus();
                }
            },
            content: <span className="wprm-recipe-editor-step-media-empty"><Icon type="movie" /><span>{ __wprm( 'Video' ) }</span></span>,
        };
    } else {
        // Without a photo or video it's a small camera button, named by its tooltip.
        tile = {
            label: __wprm( 'Add step photo' ),
            onClick: selectImage,
            content: <span className="wprm-recipe-editor-step-media-empty"><Icon type="photo" /></span>,
        };
    }

    return (
        <div className={ `wprm-recipe-editor-step-media${ hasImage || hasVideo ? ' wprm-recipe-editor-step-media-set' : '' }` }>
            {
                ( 0 < legacyIcons.length || ( legacyLink && legacyLink.onClick ) )
                &&
                <span className="wprm-recipe-editor-step-media-icons">
                    { legacyIcons }
                    { legacyLink && legacyLink.onClick && <Icon key="instruction-image-link" { ...legacyLink } /> }
                </span>
            }
            <Tooltip content={ tile.label }>
                <button
                    type="button"
                    className="wprm-recipe-editor-step-media-tile"
                    aria-label={ tile.label }
                    onClick={ tile.onClick }
                >
                    { tile.content }
                    {
                        ( 'upload' === video.type || isPart )
                        && <span className="wprm-recipe-editor-step-media-play" aria-hidden="true"></span>
                    }
                </button>
            </Tooltip>
            <RowMenu
                label={ __wprm( 'Photo and video' ) }
                buttonLabel={ __wprm( 'Photo and video' ) }
                buttonClassName="wprm-recipe-editor-step-media-more"
                buttonContent={ <svg viewBox="0 0 10 6" width="10" height="6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg> }
                items={ items }
            />
        </div>
    );
};

export default FieldInstructionMedia;
