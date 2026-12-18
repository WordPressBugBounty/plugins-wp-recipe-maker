import React, { useEffect, useRef, useState } from 'react';
import { __wprm } from 'Shared/Translations';
import ApiWrapper from 'Shared/ApiWrapper';
import { formatText } from 'Shared/placeholders';
import { openRecipeQueue } from '../../admin-modal/recipe/queue/open';
import '../../../css/admin/dashboard/returning.scss';

export const Kitchen = ( { kitchen, premium, refresh } ) => {
    const [ connected, setConnected ] = useState( kitchen.connected );
    const connect = () => window.WPRM_Modal.open( 'kitchen-connect', {
        entryPoint: 'dashboard',
        onConnected: () => {
            setConnected( true );
            refresh();
        },
    } );
    return <section className="wprm-home-card wprm-home-small" aria-labelledby="wprm-home-kitchen-title">
        <div className="wprm-home-card-header">
            <h2 id="wprm-home-kitchen-title">WPRM Kitchen</h2>
            { connected && <span className="wprm-home-pill wprm-home-pill-good">{ __wprm( 'Connected' ) }</span> }
        </div>
        <div>
            <p>{ premium
                ? __wprm( 'Manage recipes, explore new templates and compare daily activity across your sites.' )
                : __wprm( 'Browse free recipe card designs in WPRM Kitchen and add your favorites to this site.' ) }</p>
            <div className="wprm-home-next-actions">
                { connected ? <>
                    <a className="button button-compact" target="_blank" rel="noopener noreferrer" href={ kitchen.url }>{ __wprm( 'Open WPRM Kitchen' ) }</a>
                    <a href={ kitchen.manage }>{ __wprm( 'Manage connection' ) }</a>
                </> : <button type="button" className="button button-compact" onClick={ connect }>{ __wprm( 'Connect to WPRM Kitchen' ) }</button> }
            </div>
        </div>
    </section>;
};

export const Improve = ( { batch, actions } ) => {
    const [ busy, setBusy ] = useState( false );
    const [ error, setError ] = useState( '' );
    const mounted = useRef( false );
    useEffect( () => {
        mounted.current = true;
        return () => { mounted.current = false; };
    }, [] );
    const review = async () => {
        setBusy( true );
        setError( '' );
        try {
            const opened = await openRecipeQueue( {
                ids: batch.ids, label: batch.title, showChecks: true,
                checks: [ batch.issue ],
                start: 'empty_step' === batch.issue ? { section: 'instructions' } : null,
                isCurrent: () => mounted.current,
                editorArgs: { closeCallback: actions.refresh },
            } );
            if ( false === opened ) setError( __wprm( 'These recipes are no longer available to edit.' ) );
        } catch ( e ) {
            setError( __wprm( 'The list could not be loaded. Please try again.' ) );
        } finally {
            if ( mounted.current ) setBusy( false );
        }
    };
    const count = batch.limited && 1 < batch.count ? __wprm( 'At least %count% published recipes to review' )
        : 1 === batch.count ? __wprm( '1 published recipe to review' ) : __wprm( '%count% published recipes to review' );
    return <section className="wprm-home-card wprm-home-small" aria-labelledby="wprm-home-improve-title">
        <div className="wprm-home-card-header"><h2 id="wprm-home-improve-title">{ __wprm( 'Improve your recipes' ) }</h2></div>
        <div>
            <strong>{ batch.title }</strong>
            <p><a href={ batch.url }>{ formatText( count, { count: batch.count } ) }</a></p>
            <div className="wprm-home-next-actions">
                <button type="button" className="button button-compact" disabled={ busy } onClick={ review }>
                    { 1 === batch.ids.length ? __wprm( 'Review recipe' ) : formatText( __wprm( 'Review next %count%' ), { count: batch.ids.length } ) }
                </button>
                <button type="button" className="button-link" onClick={ () => actions.snooze( batch.id ) }>{ __wprm( 'Not now' ) }</button>
            </div>
            { error && <p className="wprm-home-error" role="alert">{ error }</p> }
        </div>
    </section>;
};

// Switching between Overview and Features in this page is still the same visit.
let activity;
export const ReaderActivity = ( { manage } ) => {
    const [ data, setData ] = useState( null );
    useEffect( () => {
        if ( ! activity ) activity = ApiWrapper.call( `${ wprm_admin.endpoints.dashboard }/activity`, 'POST', false, { silent: true } );
        activity.then( setData );
    }, [] );
    if ( ! data || !( data.ratings || data.pending || data.review ) ) return null;
    const { ratings, reviews, review, pending, first } = data;
    return <section className="wprm-home-card wprm-home-small" aria-labelledby="wprm-home-reader-title">
        <div className="wprm-home-card-header">
            <h2 id="wprm-home-reader-title">{ __wprm( 'Reader activity' ) }</h2>
            { undefined !== ratings && <a className="wprm-home-card-header-action" href={ `${ manage }#/rating` }>{ __wprm( 'All ratings' ) }</a> }
        </div>
        <div>
            { !! ratings && <p>
                <strong>{ first ? __wprm( 'Last 7 days' ) : __wprm( 'Since your last visit' ) }</strong> · { 1 === ratings ? __wprm( '1 new rating' ) : formatText( __wprm( '%count% new ratings' ), { count: ratings.toLocaleString() } ) }
                { !! reviews && <> · { 1 === reviews ? __wprm( '1 with a review' ) : formatText( __wprm( '%count% with reviews' ), { count: reviews.toLocaleString() } ) }</> }
            </p> }
            { !! pending && <p><a href={ `${ manage }#/recipe-submission` }>{ 1 === pending ? __wprm( '1 submission awaiting review' ) : formatText( __wprm( '%count% submissions awaiting review' ), { count: pending.toLocaleString() } ) }</a></p> }
            { review && <div className="wprm-home-review">
                { review.image && <img src={ review.image } alt="" /> }
                <div>
                    <div className="wprm-home-muted">{ __wprm( 'Latest positive review' ) } · { review.date }</div>
                    <strong><a href={ review.url } target="_blank" rel="noopener noreferrer">{ review.name }</a></strong> · { review.rating }/5
                    <blockquote>{ review.text }</blockquote>
                </div>
            </div> }
        </div>
    </section>;
};
