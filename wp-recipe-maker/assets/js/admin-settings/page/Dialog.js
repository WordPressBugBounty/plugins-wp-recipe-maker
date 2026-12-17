import React, { useRef } from 'react';

import { __wprm } from 'Shared/Translations';
import { useLayer } from 'Modal/recipe/shell/layers';

/**
 * A dialog of the Settings page: title, a body that scrolls, a footer with the actions. Focus
 * stays inside until it closes and goes back to what opened it; Escape closes it.
 *
 * @param {Object}   props
 * @param {string}   props.id           Id prefix.
 * @param {string}   props.title        Title.
 * @param {Node}     props.aside        Optional text next to the title.
 * @param {Function} props.onClose      Close without doing anything.
 * @param {Node}     props.footer       Actions.
 * @param {string}   props.className    Extra class, for the width.
 * @param {string}   props.initialFocus Selector of what gets focus first.
 * @param {string}   props.variant      'dialog' (centred) or 'sheet' (from the side).
 */
const Dialog = ( props ) => {
    const panel = useRef( null );
    const titleId = `wprm-sp-dialog-${ props.id }-title`;

    useLayer( panel, {
        onDismiss: props.busy ? () => {} : props.onClose,
        trapFocus: true,
        initialFocus: props.initialFocus || null,
    } );

    return (
        <div
            className={ `wprm-sp-dialog-overlay wprm-sp-dialog-overlay-${ props.variant || 'dialog' }` }
            onMouseDown={ ( e ) => {
                if ( e.target === e.currentTarget && ! props.busy ) {
                    props.onClose();
                }
            } }
        >
            <div
                ref={ panel }
                className={ `wprm-sp-dialog wprm-sp-dialog-${ props.variant || 'dialog' }${ props.className ? ` ${ props.className }` : '' }` }
                role="dialog"
                aria-modal="true"
                aria-labelledby={ titleId }
                tabIndex={ -1 }
            >
                <div className="wprm-sp-dialog-header">
                    <h2 id={ titleId }>{ props.title }</h2>
                    { props.aside && <span className="wprm-sp-dialog-aside">{ props.aside }</span> }
                    <button type="button" className="wprm-sp-icon-button wprm-sp-dialog-close" aria-label={ __wprm( 'Close' ) } onClick={ props.onClose } disabled={ !! props.busy }>
                        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m12 13.06 5.47 5.47 1.06-1.06L13.06 12l5.47-5.47-1.06-1.06L12 10.94 6.53 5.47 5.47 6.53 10.94 12l-5.47 5.47 1.06 1.06z" /></svg>
                    </button>
                </div>
                <div className="wprm-sp-dialog-body">
                    { props.children }
                </div>
                {
                    props.footer
                    && <div className="wprm-sp-dialog-footer">{ props.footer }</div>
                }
            </div>
        </div>
    );
};

export default Dialog;

/**
 * Ask before doing something that is hard to take back.
 *
 * @param {Object} props { title, text, confirm, onConfirm, onClose, danger }
 */
export const ConfirmDialog = ( { title, text, confirm, onConfirm, onClose, danger } ) => (
    <Dialog
        id="confirm"
        title={ title }
        onClose={ onClose }
        className="wprm-sp-dialog-small"
        initialFocus=".wprm-sp-dialog-cancel"
        footer={ (
            <>
                <span className="wprm-sp-grow" />
                <button type="button" className="button button-compact wprm-sp-dialog-cancel" onClick={ onClose }>{ __wprm( 'Cancel' ) }</button>
                <button type="button" className={ `button button-primary button-compact${ danger ? ' wprm-sp-danger' : '' }` } onClick={ () => {
                    onClose();
                    onConfirm();
                } }>{ confirm }</button>
            </>
        ) }
    >
        <p>{ text }</p>
    </Dialog>
);
