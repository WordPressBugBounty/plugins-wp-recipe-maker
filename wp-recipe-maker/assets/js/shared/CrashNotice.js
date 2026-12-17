import React, { useId, useState } from 'react';

import { __wprm } from './Translations';
import { crashReport, environment, mailtoHref } from './RequestFailureMessages';
import TechnicalDetails, { ContactSupport } from './TechnicalDetails';

/**
 * What an error boundary shows when part of the interface crashed (ErrorBoundary.js): a plain
 * sentence, what happens to unsaved work when that can be known, Reload, and the same collapsed
 * technical details as the failed-request notice, with Copy details and the support address, and
 * Contact support next to Reload.
 * It has the notice's look (request-failure.scss), in the page instead of over it.
 *
 * @param {Object} props
 * @param {Error}  props.error          The error.
 * @param {string} props.componentStack React's component stack.
 * @param {string} props.module         Which part of the interface, for the report.
 * @param {string} props.title          Optional title instead of the default.
 * @param {string} props.message        Optional text instead of the default.
 * @param {string} props.workNote       Optional sentence about unsaved work.
 * @param {Object} props.win            The window, or a stand-in in tests.
 */
const CrashNotice = ( { error, componentStack, module, title, message, workNote, win = window } ) => {
    const [ detailsOpen, setDetailsOpen ] = useState( false );
    const id = useId();
    const report = crashReport( { error, componentStack, module }, environment( win ) );

    return (
        <div className="wprm-request-failure-inline">
            <div className="wprm-request-failure wprm-crash-notice" role="alert">
                <h2>{ title || __wprm( 'This part of the page stopped working' ) }</h2>
                <p>{ message || __wprm( 'Reloading the page usually helps.' ) }</p>
                { workNote && <p>{ workNote }</p> }
                <TechnicalDetails
                    id={ `wprm-crash-details-${ id.replace( /:/g, '' ) }` }
                    text={ report.text }
                    open={ detailsOpen }
                    onToggle={ () => setDetailsOpen( ! detailsOpen ) }
                    win={ win }
                />
                <div className="wprm-request-failure-actions">
                    <ContactSupport href={ mailtoHref( report, 'WP Recipe Maker interface error' ) } onContact={ () => setDetailsOpen( true ) } />
                    <button type="button" className="wprm-request-failure-button wprm-request-failure-button-primary" onClick={ () => win.location.reload() }>{ __wprm( 'Reload' ) }</button>
                </div>
            </div>
        </div>
    );
};
export default CrashNotice;
