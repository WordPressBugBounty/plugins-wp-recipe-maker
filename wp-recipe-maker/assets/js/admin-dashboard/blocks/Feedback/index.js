import React, { useState } from 'react';

import '../../../../css/admin/dashboard/feedback.scss';

import Api from 'Shared/Api';
import { __wprm } from 'Shared/Translations';

const Feedback = () => {
    const [ rating, setRating ] = useState( 0 );
    const [ pending, setPending ] = useState( false );
    const labels = [ __wprm( '1 star' ), __wprm( '2 stars' ), __wprm( '3 stars' ), __wprm( '4 stars' ), __wprm( '5 stars' ) ];

    const rate = async ( value ) => {
        if ( pending ) {
            return;
        }
        setPending( true );
        if ( await Api.utilities.giveFeedback( value ) ) {
            setRating( value );
        }
        setPending( false );
    };

    return (
        <section className="wprm-home-card wprm-admin-dashboard-feedback-container" aria-labelledby="wprm-feedback-title">
            <div className="wprm-home-card-header">
                <h2 id="wprm-feedback-title">{ __wprm( 'Feedback' ) }</h2>
            </div>
            <div className="wprm-feedback-body">
                {
                    ! rating &&
                    <>
                        <p id="wprm-feedback-question">{ __wprm( 'How would you rate WP Recipe Maker?' ) }</p>
                        <div className="wprm-feedback-stars" role="group" aria-labelledby="wprm-feedback-question" aria-busy={ pending }>
                            { labels.map( ( label, index ) => (
                                <button key={ index } type="button" aria-label={ label } title={ label } aria-disabled={ pending } onClick={ () => rate( index + 1 ) }>
                                    <span className="dashicons dashicons-star-filled" aria-hidden="true" />
                                </button>
                            ) ) }
                        </div>
                    </>
                }
                <div role="status">
                    { rating > 0 && <p>{ __wprm( 'Thanks for your feedback!' ) }</p> }
                    { rating > 0 && rating < 5 && <>
                        <p>{ rating === 4 ? __wprm( 'What would make WP Recipe Maker even better for you?' ) : __wprm( 'What could we improve? Tell us what went wrong or share a suggestion.' ) }</p>
                        <a className="button button-secondary button-compact" href="mailto:support@bootstrapped.ventures">{ __wprm( 'Contact support' ) }</a>
                    </> }
                    { rating === 5 && <>
                        <p>{ __wprm( 'An honest review helps other recipe creators decide if WP Recipe Maker is right for them.' ) }</p>
                        <div className="wprm-feedback-actions">
                            <a className="button button-secondary button-compact" href="https://wordpress.org/support/plugin/wp-recipe-maker/reviews/#new-post" target="_blank" rel="noopener">{ __wprm( 'Review on WordPress.org' ) }</a>
                            <a href="mailto:support@bootstrapped.ventures">{ __wprm( 'Contact support' ) }</a>
                        </div>
                    </> }
                </div>
            </div>
        </section>
    );
};

export default Feedback;
