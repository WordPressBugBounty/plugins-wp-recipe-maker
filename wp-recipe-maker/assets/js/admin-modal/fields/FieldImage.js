import React from 'react';

import Media from '../general/Media';
import Button from 'Shared/Button';
import { __wprm } from 'Shared/Translations';
import Notice from 'Modal/general/Notice';

import FieldMediaTile from './FieldMediaTile';
 
const FieldImage = (props) => {
    const notice = React.useRef( null );

    const hasImage = props.id > 0 || !! props.url;

    const selectImage = (e) => {
        e.preventDefault();

        Media.selectImage((attachment) => {
            if ( props.hasOwnProperty( 'requirements' ) ) {
                let warnings = [];

                if ( props.requirements.hasOwnProperty( 'width' ) && attachment.width && attachment.width < props.requirements.width ) {
                    warnings.push( `${ __wprm( 'The image should have at least this width:' ) } ${ props.requirements.width }px` );
                }
                if ( props.requirements.hasOwnProperty( 'height' ) && attachment.height && attachment.height < props.requirements.height ) {
                    warnings.push( `${ __wprm( 'The image should have at least this height:' ) } ${ props.requirements.height }px` );
                }

                if ( warnings.length ) {
                    notice.current.show( `${ __wprm( 'Warning! We recommend making sure the image meets the following requirements:' ) }\n\n${ warnings.join( '\n' ) }`, 'warning', '[data-wprm-image-control]' );
                }
            }

            props.onChange( attachment.id, attachment.url );
        });
    }

    return (
        <div className="wprm-admin-modal-field-image">
            <Notice ref={ notice } />
            {
                props.tile
                ?
                // While empty, the tile itself says what to do; once set, its actions follow it.
                // A small tile (`tile="small"`) has no room for that: its action sits next to it.
                <FieldMediaTile
                    icon="photo"
                    image={ hasImage && props.url }
                    onClick={ selectImage }
                    action={ ! hasImage && 'small' !== props.tile && <button type="button" className="button-link" onClick={ selectImage }>{ __wprm( 'Select Image' ) }</button> }
                >
                    { ! hasImage && 'small' === props.tile && <button type="button" className="button-link" onClick={ selectImage }>{ __wprm( 'Select Image' ) }</button> }
                    { hasImage && <button type="button" className="button-link" onClick={ selectImage }>{ __wprm( 'Change Image' ) }</button> }
                    { hasImage && <button type="button" className="button-link" onClick={ () => props.onChange( 0, '' ) }>{ __wprm( 'Remove Image' ) }</button> }
                </FieldMediaTile>
                :
                hasImage
                ?
                <div className="wprm-admin-modal-field-image-preview">
                    <button
                        type="button"
                        className="wprm-admin-modal-field-media-preview-button"
                        aria-label={ __wprm( 'Change Image' ) }
                        tabIndex={ props.disableTab ? '-1' : null }
                        onClick={ selectImage }
                    >
                        <img
                            data-wprm-image-control
                            src={ props.url }
                            alt=""
                        />
                    </button>
                    <button
                        type="button"
                        className="button-link"
                        tabIndex={ props.disableTab ? '-1' : null }
                        onClick={ (e) => {
                            e.preventDefault();
                            props.onChange( 0, '' );
                        } }
                    >{ __wprm( 'Remove Image' ) }</button>
                </div>
                :
                <Button
                    required={ props.required }
                    disableTab={ props.disableTab }
                    onClick={ selectImage }
                    
                >{ __wprm( 'Select Image' ) }</Button>
            }
        </div>
    );
}
export default FieldImage;
