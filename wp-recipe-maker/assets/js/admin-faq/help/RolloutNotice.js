import React, { useState } from 'react';

import { __wprm } from 'Shared/Translations';
import Api from 'Shared/Api';
import { fill, help } from './shared';

/**
 * The notice on top of Help after a major update (WPRM_Whats_New::help_notice()): what changed
 * and "Go back to version 10.9", for the people who may go back, until they close it. Help is
 * where someone looks once the splash is behind them and the new screens come at a bad moment.
 *
 * The go-back link is opened by the click handler in admin/whats-new.js (data-wprm-go-back).
 *
 * @return {JSX.Element|null}
 */
// Closed on this page load: Help draws this again when the person comes back from "What's new",
// with the data the page was loaded with.
let closedHere = false;

const RolloutNotice = () => {
    const notice = ( help().whatsNew || {} ).notice;
    const [ closed, setClosed ] = useState( closedHere );

    if ( ! notice || closed ) {
        return null;
    }

    return (
        <section className="wprm-help-rollout-notice" aria-labelledby="wprm-help-rollout-notice-title">
            <div className="wprm-help-rollout-notice-text">
                <h2 id="wprm-help-rollout-notice-title">{ fill( __wprm( 'WP Recipe Maker %version% has a new look' ), { version: notice.version } ) }</h2>
                <p>{ __wprm( 'Not a good moment to switch? You can go back to the previous version and update again when it suits you.' ) }</p>
            </div>
            <div className="wprm-help-rollout-notice-actions">
                <a className="button button-compact" href={ notice.beforeAfterUrl }>{ __wprm( 'See before and after' ) }</a>
                <a href={ notice.goBackUrl } data-wprm-go-back="1">{ notice.goBackLabel }</a>
                <button
                    type="button"
                    className="wprm-help-rollout-notice-close"
                    aria-label={ __wprm( 'Hide this notice' ) }
                    onClick={ () => {
                        closedHere = true;
                        setClosed( true );
                        Api.rollout.seen( notice.id );
                        // The button is gone: the keyboard goes on from the page's heading.
                        const heading = document.querySelector( '.wprm-help > .wprm-help-header h1' );
                        if ( heading ) {
                            heading.focus();
                        }
                    } }
                ><span className="dashicons dashicons-no-alt" aria-hidden="true"></span></button>
            </div>
        </section>
    );
};

export default RolloutNotice;
