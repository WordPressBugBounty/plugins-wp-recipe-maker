import React from 'react';
import { __wprm } from 'Shared/Translations';

const DripForm = () => (
    <section id="wprm-faq-email-signup" className="wprm-help-card-pad wprm-faq-signup-form" aria-labelledby="wprm-help-course">
        <h2 id="wprm-help-course">{ __wprm( 'Get WP Recipe Maker tips by email' ) }</h2>
        <p>{ __wprm( 'Five free lessons on setting up and customizing your recipe cards.' ) }</p>
        <form action="https://www.getdrip.com/forms/917801565/submissions" method="post" className="wprm-drip-form" data-drip-embedded-form="917801565" target="_blank" rel="noopener noreferrer">
            <label className="screen-reader-text" htmlFor="drip-email">{ __wprm( 'Email Address' ) }</label>
            <input type="email" id="drip-email" placeholder={ __wprm( 'Email Address' ) } name="fields[email]" autoComplete="email" required defaultValue={ wprm_faq.user.email } />
            <input type="hidden" name="fields[customer_website]" value={ wprm_faq.user.website } />
            <div className="wprm-help-check-line">
                <input type="checkbox" name="fields[eu_consent]" id="drip-eu-consent" required value="granted" />
                <label htmlFor="drip-eu-consent">{ __wprm( 'I understand and agree to the' ) } <a href="https://www.iubenda.com/privacy-policy/82708778" target="_blank" rel="noopener noreferrer">{ __wprm( 'privacy policy' ) }</a></label>
            </div>
            <input type="hidden" name="fields[eu_consent_message]" value={ __wprm( 'I understand and agree to the privacy policy (https://www.iubenda.com/privacy-policy/82708778)' ) } />
            <input type="submit" name="submit" value={ __wprm( 'Send me the free course' ) } className="button button-primary" data-drip-attribute="sign-up-button" />
        </form>
    </section>
);

export default DripForm;
