import React from 'react';

import { __wprm } from 'Shared/Translations';

import { usePage } from './context';
import { reveal } from './Chapter';
import { formatTime } from './time';

/**
 * The services the plugin talks to, as cards (the connections mockup). A card states facts the
 * plugin knows from the saved settings, "Enabled", "Key saved", "Not set up", and a service's
 * last stored answer where the plugin keeps one (Amazon). It never says "Connected": none of
 * these services has a check the plugin can run.
 *
 * main: the switch that turns it on. keys: settings that must hold a key for it to work.
 */
const SERVICES = [
    { name: 'Instacart', main: 'integration_instacart', description: __wprm( 'A “Get ingredients” button on recipes and on the Collections shopping list.' ) },
    { name: 'Jupiter', main: 'integration_jupiter', keys: [ 'jupiter_access_token' ], description: __wprm( 'Access exclusive brands; adds Print and Shop Ingredients buttons.' ) },
    { name: 'Walmart', main: 'emeals_walmart_button', description: __wprm( 'A “Shop Ingredients with Walmart” button.' ) },
    { name: 'Chicory', main: 'integration_chicory_activate', description: __wprm( 'In-recipe ads and a shoppable button from food advertisers.' ) },
    { name: 'SmartWithFood', main: 'integration_smartwithfood', keys: [ 'integration_smartwithfood_token' ], description: __wprm( 'A shopping button for Belgian supermarkets.' ) },
    { name: 'MyShopping.Help', main: 'integration_myshoppinghelp_add', description: __wprm( 'Readers add recipes to their own meal plan and shopping list.' ) },
    { name: 'CookPal', main: 'integration_cookpal_add', description: __wprm( 'Readers open the CookPal assistant from the recipe card.' ) },
    // Services that only need a key, set in their own chapter.
    { name: 'YouTube', keys: [ 'metadata_youtube_api_key' ], description: __wprm( 'Video details for the recipe metadata of YouTube videos.' ) },
    { name: 'Amazon', service: 'amazon', keys: [ 'amazon_credential_id', 'amazon_credential_secret' ], altKeys: [ 'amazon_access_key', 'amazon_secret_key' ], description: __wprm( 'Product details and prices for equipment and ingredient links.' ) },
    { name: 'Google Translate', main: 'translate_enabled', keys: [ 'translate_api_key' ], description: __wprm( 'Translates ingredients for the nutrition and unit conversion APIs.' ) },
    { name: 'Microlink', keys: [ 'microlink_api_key' ], description: __wprm( 'Title, summary and image of external links in a recipe roundup.' ) },
    { name: 'reCAPTCHA', main: 'recipe_submission_recaptcha', keys: [ 'recipe_submission_recaptcha_site_key', 'recipe_submission_recaptcha_secret_key' ], description: __wprm( 'Invisible spam check on the recipe submission form.' ) },
];

/**
 * What the saved settings say about a service.
 *
 * @param {Object} service From SERVICES.
 * @param {Object} saved   Saved settings.
 * @return {Object} { used, facts: [ { text, tone } ] }
 */
export const serviceFacts = ( service, saved, state = {} ) => {
    const facts = [];
    const enabled = service.main ? !! saved[ service.main ] : null;
    const hasAll = ( ids ) => !! ids && 0 < ids.length && ids.every( ( id ) => saved[ id ] && '' !== String( saved[ id ] ).trim() );
    const keySaved = hasAll( service.keys ) || hasAll( service.altKeys );
    const anyKey = [ ...( service.keys || [] ), ...( service.altKeys || [] ) ].some( ( id ) => saved[ id ] && '' !== String( saved[ id ] ).trim() );

    if ( enabled ) {
        facts.push( { text: __wprm( 'Enabled' ), tone: 'green' } );
    }
    if ( service.keys ) {
        if ( keySaved ) {
            facts.push( { text: __wprm( 'Key saved' ), tone: enabled === false ? '' : 'green' } );
        } else if ( anyKey ) {
            facts.push( { text: __wprm( 'Key incomplete' ), tone: 'amber' } );
        } else if ( enabled ) {
            facts.push( { text: __wprm( 'No key saved' ), tone: 'amber' } );
        }
    }
    const answer = service.service && state[ service.service ];
    if ( answer ) {
        if ( answer.paused ) {
            facts.push( { text: __wprm( 'Requests paused' ), tone: 'amber' } );
        }
        if ( answer.code ) {
            const text = __wprm( 'Last answer from %name%: %code%' ).replace( '%name%', service.name ).replace( '%code%', answer.code );
            facts.push( { text: answer.time ? `${ text } (${ formatTime( answer.time ) })` : text, tone: 'red' } );
        }
    }

    const used = !! enabled || keySaved || anyKey;
    if ( ! used ) {
        facts.push( { text: __wprm( 'Not set up' ), tone: '' } );
    }
    return { used, facts };
};

const Integrations = () => {
    const { built, saved, details, included, openSetting, settings } = usePage();
    // The services' stored answers, from the server and refreshed by every write.
    const answers = settings.state.facts.services || {};
    const chapter = built.chapters.integrations;
    if ( ! chapter ) {
        return null;
    }

    const cards = SERVICES.map( ( service ) => {
        const target = service.main || service.keys[0];
        // Only services this edition has.
        if ( ! details[ target ] || ! included( target ) ) {
            return null;
        }
        const section = chapter.sections.find( ( s ) => s.rows.some( ( row ) => row.id === target ) );
        const where = section ? null : details[ target ].chapterName;
        return { ...service, target, section, where, ...serviceFacts( service, saved, answers ) };
    } ).filter( Boolean );

    const open = ( item ) => {
        if ( item.section ) {
            reveal( document.getElementById( `wprm-sp-section-${ item.section.id }` ), { smooth: true } );
        } else {
            openSetting( item.target );
        }
    };

    const card = ( item ) => (
        <li key={ item.name } className="wprm-sp-card wprm-sp-service">
            <div className="wprm-sp-service-head">
                <h3>{ item.name }</h3>
            </div>
            <p className="wprm-sp-muted">{ item.description }</p>
            <ul className="wprm-sp-service-facts">
                { item.facts.map( ( fact ) => <li key={ fact.text } className={ `wprm-sp-chip${ fact.tone ? ` wprm-sp-chip-${ fact.tone }` : '' }` }>{ fact.text }</li> ) }
            </ul>
            <div className="wprm-sp-service-foot">
                <button type="button" className="button button-compact" onClick={ () => open( item ) } aria-label={ ( item.used ? __wprm( 'Options for %name%' ) : __wprm( 'Set up %name%' ) ).replace( '%name%', item.name ) }>
                    { item.used ? __wprm( 'Options' ) : __wprm( 'Set up' ) }
                </button>
                { item.where && <span className="wprm-sp-muted">{ __wprm( 'In %chapter%' ).replace( '%chapter%', item.where ) }</span> }
            </div>
        </li>
    );

    const used = cards.filter( ( item ) => item.used );
    const unused = cards.filter( ( item ) => ! item.used );

    return (
        <div className="wprm-sp-services">
            <p className="wprm-sp-muted">{ __wprm( 'What the saved settings say about each service. The plugin cannot check from here whether a key works.' ) }</p>
            {
                0 < used.length
                && <section aria-labelledby="wprm-sp-services-on">
                    <h3 className="wprm-sp-overline" id="wprm-sp-services-on">{ __wprm( 'Set up' ) }</h3>
                    <ul className="wprm-sp-service-grid">{ used.map( card ) }</ul>
                </section>
            }
            {
                0 < unused.length
                && <section aria-labelledby="wprm-sp-services-off">
                    <h3 className="wprm-sp-overline" id="wprm-sp-services-off">{ __wprm( 'Not set up' ) }</h3>
                    <ul className="wprm-sp-service-grid">{ unused.map( card ) }</ul>
                </section>
            }
            <h3 className="wprm-sp-overline wprm-sp-services-all">{ __wprm( 'All options' ) }</h3>
        </div>
    );
};

export default Integrations;
