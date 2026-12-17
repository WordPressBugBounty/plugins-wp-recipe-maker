import React from 'react';

import { __wprm } from './Translations';
import { formatText } from './placeholders';
import { asSentence, inlineFailureText, showRequestFailureDetails } from './RequestFailure';

/**
 * A failed request shown in a screen's own status or error area, for callers that pass the
 * wrappers' onFailure option: the shared notice's words, then "Log in again" when the session is
 * gone, "Try again" when the caller can retry, and "Details", which opens the shared notice with
 * the technical details, Copy details and the support address.
 *
 * @param {Object}   props
 * @param {Object}   props.failure Description the onFailure option received.
 * @param {string}   props.lead    Optional first words with %reason%, like "Couldn't save: %reason%".
 *                                 Without it the notice's title leads.
 * @param {boolean}  props.short   Leave out the notice's longer text, for a narrow place.
 * @param {string}   props.note    Optional sentence after it, like what is kept.
 * @param {Function} props.onRetry Optional: run the request again.
 * @param {string}   props.className Optional class for the wrapper.
 * @param {string}   props.as      'div' (default), or 'span' inside a paragraph.
 * @param {string}   props.fallback Optional text when there is no failure description, like an
 *                                  answer that was not what was asked for. Followed by "Try again"
 *                                  when the caller can retry.
 */
const RequestFailureInline = ( { failure, lead = '', short = false, note = '', onRetry = null, className = '', as = 'div', fallback = '' } ) => {
    const Wrapper = 'span' === as ? 'span' : 'div';

    if ( ! failure ) {
        if ( ! fallback ) {
            return null;
        }
        if ( 'function' !== typeof onRetry ) {
            return <span>{ fallback }</span>;
        }

        // No details to show, but the request can still be tried again.
        return (
            <Wrapper className={ `wprm-request-failure-status${ 'span' === as ? ' wprm-request-failure-status-plain' : '' }${ className ? ` ${ className }` : '' }` } role="alert">
                { fallback }
                <span className="wprm-request-failure-status-actions">
                    <button type="button" className="button-link" onClick={ () => onRetry() }>{ __wprm( 'Try again' ) }</button>
                </span>
            </Wrapper>
        );
    }

    const text = inlineFailureText( failure );
    const title = lead ? formatText( lead, { reason: text.summary } ) : text.title;
    // With a lead the server's own sentence is already the reason.
    const message = short || ( lead && 'server-message' === text.type ) ? '' : text.message;

    return (
        <Wrapper className={ `wprm-request-failure-status${ 'span' === as ? ' wprm-request-failure-status-plain' : '' }${ className ? ` ${ className }` : '' }` } role="alert">
            <strong>{ message || note ? asSentence( title ) : title }</strong>
            { message ? ` ${ message }` : '' }
            { note ? ` ${ note }` : '' }
            <span className="wprm-request-failure-status-actions">
                {
                    text.login && text.loginUrl
                    && <a href={ text.loginUrl } target="_blank" rel="noopener noreferrer">{ __wprm( 'Log in again' ) }</a>
                }
                {
                    // Refused in the onboarding's example: trying again or sending details would not help.
                    'function' === typeof onRetry && ! text.example
                    && <button type="button" className="button-link" onClick={ () => onRetry() }>{ __wprm( 'Try again' ) }</button>
                }
                {
                    ! text.example
                    && <button type="button" className="button-link" onClick={ () => showRequestFailureDetails( failure ) }>{ __wprm( 'Details' ) }</button>
                }
            </span>
        </Wrapper>
    );
};
export default RequestFailureInline;
