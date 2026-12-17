import React, { useEffect, useRef, useState } from 'react';

import Api from 'Shared/Api';
import { __wprm } from 'Shared/Translations';
import ItemCompatibility from '../../admin-dashboard/blocks/HealthCheck/ItemCompatibility';
import ItemDuplicateNames from '../../admin-dashboard/blocks/HealthCheck/ItemDuplicateNames';
import ItemMissingThumbnails from '../../admin-dashboard/blocks/HealthCheck/ItemMissingThumbnails';
import ItemMultipleParents from '../../admin-dashboard/blocks/HealthCheck/ItemMultipleParents';
import ItemSeoTypes from '../../admin-dashboard/blocks/HealthCheck/ItemSeoTypes';
import { addToPost, fill, help, siteDetailsText } from './shared';
import '../../../css/admin/dashboard/health-check.scss';

const HEALTH_ITEMS = {
    compatibility: ItemCompatibility,
    duplicate_names: ItemDuplicateNames,
    missing_thumbnails: ItemMissingThumbnails,
    multiple_parents: ItemMultipleParents,
    seo_types: ItemSeoTypes,
};

// "Checked just now" or "Checked at 14:02", and how long it took.
const checkedLine = ( check ) => {
    const seconds = Math.max( 0, Math.round( Date.now() / 1000 ) - parseInt( check.checkedAt || 0, 10 ) );
    const when = seconds < 60
        ? __wprm( 'Checked just now' )
        : fill( __wprm( 'Checked at %time%' ), { time: new Date( check.checkedAt * 1000 ).toLocaleTimeString( [], { hour: '2-digit', minute: '2-digit' } ) } );
    const took = parseFloat( check.took || 0 );
    return `${ when } · ${ took < 1 ? __wprm( 'took less than a second' ) : fill( __wprm( 'took %seconds% seconds' ), { seconds: `${ Math.round( took * 10 ) / 10 }` } ) }`;
};

/**
 * The site check (mockup s-check), for people who may manage options. Worked out when the page
 * opens, and again with "Check again". "Copy for support" shows the site details the support
 * form sends, then copies exactly those. The Health Check (the old Dashboard's card) is part of
 * it: its stored results from its last run, and the button that runs it again.
 *
 * @param {Object}   props
 * @param {Object}   props.details   Site details for support (label => value), or null: the page's
 *                                   one value, which the support form uses too.
 * @param {Function} props.onDetails Called with the details Check again found.
 * @return {JSX.Element|null}
 */
const SiteCheck = ( { details, onDetails } ) => {
    const data = help();
    const [ check, setCheck ] = useState( data.check );
    const [ checking, setChecking ] = useState( false );
    const [ failed, setFailed ] = useState( false );
    const [ copyOpen, setCopyOpen ] = useState( false );
    const [ copied, setCopied ] = useState( '' );
    const report = useRef( null );
    const healthRow = useRef( null );
    useEffect( () => {
        // Home links directly to the Health Check, including before React has mounted.
        const showHealth = () => {
            if ( '#wprm-health-check' === window.location.hash && healthRow.current ) {
                report.current.open = true;
                healthRow.current.focus( { preventScroll: true } );
                healthRow.current.scrollIntoView( { block: 'center' } );
            }
        };
        showHealth();
        window.addEventListener( 'hashchange', showHealth );
        return () => window.removeEventListener( 'hashchange', showHealth );
    }, [] );
    if ( ! check ) {
        return null;
    }

    const checkAgain = () => {
        setChecking( true );
        setFailed( false );
        Api.onboarding.getHelpCheck().then( ( answer ) => {
            setChecking( false );
            if ( answer && answer.check ) {
                setCheck( answer.check );
                if ( answer.siteDetails ) {
                    onDetails( answer.siteDetails );
                }
            } else {
                setFailed( true );
            }
        } );
    };

    const copy = () => {
        const text = siteDetailsText( details );
        if ( navigator.clipboard ) {
            navigator.clipboard.writeText( text ).then( () => setCopied( 'yes' ), () => setCopied( 'no' ) );
        } else {
            setCopied( 'no' );
        }
    };
    const health = check.health || {};
    const items = health.items || {};
    const healthOk = ! health.finding && [ 'ok', 'fair' ].includes( health.urgency );
    const findings = check.rows.filter( ( row ) => 'look' === row.state ).length + ( healthOk ? 0 : 1 );
    const summary = 0 === findings ? __wprm( 'No issues found' )
        : 1 === findings ? __wprm( '1 item to review' ) : fill( __wprm( '%count% items to review' ), { count: findings } );
    const healthTypes = Object.keys( items ).filter( ( type ) => HEALTH_ITEMS[ type ] );
    if ( health.finding && healthTypes.includes( health.finding ) ) {
        healthTypes.splice( healthTypes.indexOf( health.finding ), 1 );
        healthTypes.unshift( health.finding );
    }

    const action = ( row ) => {
        if ( 'not-in-post' === row.id && row.recipe && data.can.home && data.can.createPosts ) {
            return <button type="button" className="button button-small" onClick={ () => addToPost( { id: row.recipe.id, name: row.recipe.name, image_url: '' } ) }>{ __wprm( 'Add to a post' ) }</button>;
        }
        if ( 'google' === row.id && row.recipe ) {
            return <button type="button" className="button button-small" onClick={ () => window.WPRM_Modal.open( 'recipe', { recipeId: row.recipe.id } ) }>{ __wprm( 'Fill in' ) }</button>;
        }
        if ( row.source && data.can.home && data.can.import ) {
            return <a className="button button-small" href={ `${ data.urls.home }#/import/${ row.source.uid }` }>{ __wprm( 'Preview one' ) }</a>;
        }
        if ( 'licence' === row.id && 'look' === row.state && data.can.settings ) {
            return <a className="button button-small" href={ `${ data.urls.settings }#license-key` }>{ __wprm( 'Activate' ) }</a>;
        }
        if ( 'other-plugin' === row.id && 'look' === row.state && data.can.import ) {
            return <a className="button button-small" href={ data.urls.import }>{ __wprm( 'Import Recipes' ) }</a>;
        }
        if ( row.link ) {
            return <a href={ row.link.url }>{ row.link.label }</a>;
        }
        return null;
    };

    return (
        <details ref={ report } className="wprm-help-report">
            <summary className="wprm-help-toggle">
                <strong>{ __wprm( 'Site check' ) }</strong>
                <span className="wprm-help-muted">{ summary }</span>
                <span className="dashicons dashicons-arrow-down-alt2" aria-hidden="true" />
            </summary>
            <div className="wprm-help-card-header wprm-help-check-header">
                <span className="wprm-help-muted" role="status">{ checking ? __wprm( 'Checking...' ) : checkedLine( check ) }</span>
                <div className="wprm-help-actions">
                    <button type="button" className="button" onClick={ checkAgain } disabled={ checking }>{ __wprm( 'Check again' ) }</button>
                    { details && <button type="button" className="button" aria-expanded={ copyOpen } onClick={ () => {
                        setCopyOpen( ! copyOpen );
                        setCopied( '' );
                    } }>{ __wprm( 'Copy for support' ) }</button> }
                </div>
            </div>
            { failed && <p className="wprm-home-error wprm-help-card-pad" role="alert">{ __wprm( 'The site could not be checked again. Reload the page to try again.' ) }</p> }
            {
                copyOpen && details
                &&
                <div className="wprm-help-copy">
                    <p>{ __wprm( 'These are the site details the support form sends along. Copy them to paste in an email or a forum post.' ) }</p>
                    <pre>{ siteDetailsText( details ) }</pre>
                    <button type="button" className="button button-primary button-small" onClick={ copy }>{ __wprm( 'Copy these details' ) }</button>
                    { 'yes' === copied && <span className="wprm-help-muted" role="status"> { __wprm( 'Copied.' ) }</span> }
                    { 'no' === copied && <span className="wprm-help-muted" role="status"> { __wprm( 'Copying is not possible in this browser. Select the text above and copy it.' ) }</span> }
                </div>
            }
            <ul className="wprm-help-checks">
                { check.rows.map( ( row ) => {
                    const button = action( row );
                    return (
                        <li key={ row.id } className={ `wprm-help-check-${ row.state }` }>
                            <span className="screen-reader-text">{ 'ok' === row.state ? __wprm( 'Fine:' ) : __wprm( 'Needs a look:' ) } </span>
                            <div>
                                <strong>{ row.title }</strong>
                                { row.text && <span>{ row.text }</span> }
                            </div>
                            { button && <div className="wprm-help-check-action">{ button }</div> }
                        </li>
                    );
                } ) }
                <li id="wprm-health-check" ref={ healthRow } tabIndex="-1" className={ `wprm-help-check-${ healthOk ? 'ok' : 'look' } wprm-help-check-health` }>
                    <span className="screen-reader-text">{ healthOk ? __wprm( 'Fine:' ) : __wprm( 'Needs a look:' ) } </span>
                    <div>
                        <strong>{ __wprm( 'Health Check' ) }</strong>
                        <span>
                            {
                                'never' === health.urgency
                                ? __wprm( 'Never run on this site. It goes through every recipe and post, which takes a few minutes.' )
                                : fill( __wprm( 'Stored results of its last run, on %date%. Check again does not run it: it takes a few minutes.' ), { date: health.date_formatted } )
                            }
                            { health.updated && ` ${ __wprm( 'The check was improved since then.' ) }` }
                        </span>
                        {
                            0 < healthTypes.length
                            &&
                            <div className="wprm-help-health-items wprm-admin-dashboard-health-check-container">
                                { healthTypes.map( ( type ) => {
                                    const Item = HEALTH_ITEMS[ type ];
                                    return <Item key={ type } item={ items[ type ] } />;
                                } ) }
                            </div>
                        }
                    </div>
                    {
                        data.can.tools
                        &&
                        <div className="wprm-help-check-action">
                            <a className="button button-small" href={ health.tool || data.urls.healthCheck }>{ 'never' === health.urgency ? __wprm( 'Run it' ) : __wprm( 'Run again' ) }</a>
                        </div>
                    }
                </li>
            </ul>
            <p className="wprm-help-muted wprm-help-card-footer">
                { data.can.manage && <><a href={ `${ data.urls.manage }#/recipe-checks` }>{ __wprm( 'Review published recipes in Manage' ) }</a> · </> }
                <a href="https://help.bootstrapped.ventures/article/306-health-check" target="_blank" rel="noopener noreferrer">{ __wprm( 'Learn more about the Health Check feature' ) }</a>
            </p>
        </details>
    );
};

export default SiteCheck;
