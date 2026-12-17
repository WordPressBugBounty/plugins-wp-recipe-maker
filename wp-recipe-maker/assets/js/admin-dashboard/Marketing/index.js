import React, { useState } from 'react';

import Api from 'Shared/Api';
import { __wprm } from 'Shared/Translations';

import Countdown from './Countdown';

const Marketing = ( { campaign } ) => {
    const [ dismissed, setDismissed ] = useState( false );
    if ( dismissed || campaign.dismissed ) {
        return null;
    }

    const dismiss = async ( event ) => {
        const button = event.currentTarget;
        if ( await Api.general.dismissNotice( `dashboard_${ campaign.id }` ) ) {
            if ( document.activeElement === button ) {
                button.closest( '.wprm-home' )?.querySelector( '.wprm-home-tabs [aria-current], .wprm-home-start button' )?.focus();
            }
            campaign.dismissed = true;
            setDismissed( true );
        }
    };

    return (
        <section className="wprm-admin-dashboard-marketing" aria-labelledby="wprm-offer-title">
            <div>
                <h2 id="wprm-offer-title">{ campaign.page_title }</h2>
                <p dangerouslySetInnerHTML={ { __html: campaign.page_text } } />
                <Countdown countdown={ campaign.countdown } />
            </div>
            <div className="wprm-admin-dashboard-marketing-actions">
                <a className="button button-secondary button-compact" href={ campaign.url } target="_blank" rel="noopener">
                    { __wprm( 'Learn more about the sale' ) }
                </a>
                <button type="button" className="button-link wprm-admin-dashboard-marketing-actions-remove" onClick={ dismiss }>
                    { __wprm( 'Dismiss' ) }
                </button>
            </div>
        </section>
    );
};

export default Marketing;
