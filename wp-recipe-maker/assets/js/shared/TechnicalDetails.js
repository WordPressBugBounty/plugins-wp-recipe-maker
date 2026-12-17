import React, { useEffect, useRef, useState } from 'react';

import { __wprm } from './Translations';
import { SUPPORT_EMAIL } from './RequestFailureMessages';

/**
 * The collapsed "Technical details" part of the failed-request notice (RequestFailureNotice.js) and
 * of the error boundaries (ErrorBoundary.js, CrashNotice.js): the report in a read-only field,
 * Copy details and the support address. Styled by request-failure.scss. The way to support that is
 * always in sight is ContactSupport below, among the notice's buttons.
 *
 * @param {Object}   props
 * @param {string}   props.id       Id of the details part, for aria-controls.
 * @param {string}   props.text     The report.
 * @param {boolean}  props.open     Whether the details are shown.
 * @param {Function} props.onToggle Show or hide them.
 * @param {boolean}  props.unstyled Without the stylesheet: keep the field usable with inline styles.
 * @param {Object}   props.win      The window, or a stand-in in tests.
 * @param {Object}   props.fieldRef Optional ref for the field, which the notice focuses.
 */
const TechnicalDetails = ( { id, text, open, onToggle, unstyled = false, win = window, fieldRef = null } ) => {
    const [ copied, setCopied ] = useState( '' );
    const ownField = useRef( null );
    const field = fieldRef || ownField;
    const mounted = useRef( false );
    const current = useRef( text );
    current.current = text;

    useEffect( () => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, [] );

    // "Copied" is about the text as it was: another failure changes it.
    useEffect( () => {
        setCopied( '' );
    }, [ text ] );

    const copy = () => {
        const copiedText = text;
        // Only say so while the details are shown and still hold the text that was copied.
        const say = ( message ) => {
            if ( mounted.current && current.current === copiedText ) {
                setCopied( message );
            }
        };
        const select = () => {
            const node = field.current;
            if ( ! mounted.current || ! node || current.current !== copiedText ) {
                return;
            }
            node.focus();
            node.select();
            let worked = false;
            try {
                worked = win.document.execCommand( 'copy' );
            } catch ( error ) {
                worked = false;
            }
            say( worked ? __wprm( 'Copied' ) : __wprm( 'Selected. Press Ctrl+C or Cmd+C to copy.' ) );
        };

        const clipboard = win.navigator && win.navigator.clipboard;
        if ( clipboard && 'function' === typeof clipboard.writeText && win.isSecureContext ) {
            clipboard.writeText( copiedText ).then( () => say( __wprm( 'Copied' ) ), select );
        } else {
            select();
        }
    };

    return (
        <>
            <button
                type="button"
                className="wprm-request-failure-toggle"
                aria-expanded={ open }
                aria-controls={ id }
                onClick={ onToggle }
            >
                <svg className="wprm-request-failure-toggle-icon" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" focusable="false">
                    <path d="M3 1.5 6.5 5 3 8.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
                </svg>
                { __wprm( 'Technical details' ) }
            </button>
            <div id={ id } className="wprm-request-failure-details" hidden={ ! open }>
                <textarea
                    ref={ field }
                    readOnly
                    rows={ 8 }
                    value={ text }
                    aria-label={ __wprm( 'Technical details' ) }
                    spellCheck={ false }
                    style={ unstyled ? { boxSizing: 'border-box', width: '100%' } : undefined }
                />
                <div className="wprm-request-failure-copy">
                    <button type="button" className="wprm-request-failure-button" onClick={ copy }>{ __wprm( 'Copy details' ) }</button>
                    <span role="status">{ copied }</span>
                </div>
                <p>
                    { __wprm( 'To get help, paste the details in an email to:' ) }
                    <br />
                    <strong>{ SUPPORT_EMAIL }</strong>
                </p>
            </div>
        </>
    );
};
export default TechnicalDetails;

/**
 * "Contact support" among a notice's buttons: opens an email to support with as much of the report
 * as fits a link. It also shows the technical details, so that someone without an email program
 * set up finds Copy details and the address right there.
 *
 * @param {Object}   props
 * @param {string}   props.href      mailto: link with as much of the report as fits.
 * @param {Function} props.onContact Called on click, to show the technical details.
 * @param {boolean}  props.unstyled  Without the stylesheet: keep it apart from the other buttons.
 */
export const ContactSupport = ( { href, onContact, unstyled = false } ) => (
    <a
        className="wprm-request-failure-button wprm-request-failure-contact"
        href={ href }
        style={ unstyled ? { marginRight: 'auto' } : undefined }
        onClick={ () => onContact && onContact() }
    >{ __wprm( 'Contact support' ) }</a>
);
