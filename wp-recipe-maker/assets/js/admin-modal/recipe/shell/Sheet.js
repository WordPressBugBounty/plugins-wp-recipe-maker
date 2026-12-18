import React, { useRef } from 'react';

import { __wprm } from 'Shared/Translations';
import Icon from 'Shared/Icon';

import { useLayer } from './layers';

/**
 * A sheet from the bottom of the editor, for phones and short screens
 * (docs/plans/archive/20.0.0-recipe-modal.md, section 14), like the Sections sheet.
 * Focus stays inside until it closes; Escape, the close button and the backdrop close it.
 *
 * @param {Object}   props
 * @param {string}   props.id           Id prefix.
 * @param {string}   props.title        Heading.
 * @param {Function} props.onClose      Close it.
 * @param {string}   props.initialFocus Selector of what gets focus when it opens.
 */
const Sheet = ( props ) => {
    const sheet = useRef( null );

    useLayer( sheet, {
        onDismiss: props.onClose,
        trapFocus: true,
        initialFocus: props.initialFocus || null,
    } );

    return (
        <div
            className="wprm-recipe-editor-sheet-backdrop"
            onMouseDown={ ( e ) => {
                if ( e.target === e.currentTarget ) {
                    props.onClose();
                }
            } }
        >
            <div
                ref={ sheet }
                className={ `wprm-recipe-editor-sheet wprm-recipe-editor-sheet-${ props.id }` }
                role="dialog"
                aria-modal="true"
                aria-labelledby={ `wprm-recipe-editor-sheet-${ props.id }-title` }
            >
                <div className="wprm-recipe-editor-sheet-header">
                    <h2 id={ `wprm-recipe-editor-sheet-${ props.id }-title` }>{ props.title }</h2>
                    <button
                        type="button"
                        className="wprm-recipe-editor-close"
                        aria-label={ __wprm( 'Close' ) }
                        onClick={ props.onClose }
                    >
                        <Icon type="close" title={ __wprm( 'Close' ) } />
                    </button>
                </div>
                <div className="wprm-recipe-editor-sheet-content">
                    { props.children }
                </div>
            </div>
        </div>
    );
};

export default Sheet;
