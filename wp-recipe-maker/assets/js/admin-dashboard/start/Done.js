import React, { useEffect, useState } from 'react';

import Api from 'Shared/Api';
import { __wprm } from 'Shared/Translations';
import Screen from './Screen';

const fill = ( text, values ) => text.replace( /%([a-z]+)%/g, ( match, key ) => ( values.hasOwnProperty( key ) ? values[ key ] : match ) );

/**
 * Minutes as "1 hr 15 mins".
 *
 * @param {number} minutes Minutes.
 * @return {string}
 */
const formatTime = ( minutes ) => {
    const hours = Math.floor( minutes / 60 );
    const rest = minutes % 60;
    const parts = [];
    if ( hours ) {
        parts.push( fill( __wprm( '%count% hr' ), { count: hours } ) );
    }
    if ( rest ) {
        parts.push( fill( __wprm( '%count% mins' ), { count: rest } ) );
    }
    return parts.join( ' ' );
};

/**
 * "Next time": the everyday way to add a recipe, for this site's editor.
 */
const NextTime = ( { editor } ) => {
    let text = null;
    let picture = (
        <div className="wprm-home-done-block" aria-hidden="true">
            <span className="wprm-home-done-block-plus">+</span>
            <span><strong>WPRM Recipe</strong><span /></span>
        </div>
    );

    if ( editor && editor.builder ) {
        text = <p>{ __wprm( 'Create the recipe under WP Recipe Maker → Manage, then add it to a post with "Add to a post". Your page builder shows it with the post\'s content.' ) }</p>;
        picture = null;
    } else if ( editor && 'classic' === editor.editor ) {
        text = <p>{ __wprm( 'In a post, click the WP Recipe Maker button above the editor and choose Create new recipe. Or start under WP Recipe Maker → Manage. Both end in the same place.' ) }</p>;
        picture = (
            <div className="wprm-home-done-block" aria-hidden="true">
                <span className="wprm-home-done-block-plus">+</span>
                <span><strong>WP Recipe Maker</strong><span /></span>
            </div>
        );
    } else {
        text = <p>{ __wprm( 'In a post, add the WPRM Recipe block and choose Create new recipe. Or start under WP Recipe Maker → Manage. Both end in the same place.' ) }</p>;
    }

    return (
        <section className="wprm-home-card wprm-home-done-next" aria-labelledby="wprm-home-done-next-title">
            <div className="wprm-home-card-header">
                <h2 id="wprm-home-done-next-title">{ __wprm( 'Next time' ) }</h2>
                <span className="wprm-home-muted">{ __wprm( 'The everyday way, without this guide' ) }</span>
            </div>
            <div className="wprm-home-done-next-body">
                { picture }
                { text }
            </div>
        </section>
    );
};

/**
 * One unticked line for the email course: nothing is sent without the tick and the button. The
 * address goes to the same sign-up as before 20.0.0 (Drip), in a new tab.
 */
const EmailCourse = ( { home } ) => {
    const [ ticked, setTicked ] = useState( false );
    const [ sent, setSent ] = useState( false );

    return (
        <form
            className="wprm-home-card wprm-home-done-email"
            action={ home.urls.emailCourse }
            method="post"
            target="_blank"
            data-drip-embedded-form={ home.emailCourse.formId }
            onSubmit={ ( event ) => {
                if ( ! ticked ) {
                    event.preventDefault();
                    return;
                }
                setSent( true );
            } }
        >
            <input type="hidden" name="fields[email]" value={ home.user.email } />
            <input type="hidden" name="fields[customer_website]" value={ home.emailCourse.website } />
            <input type="hidden" name="fields[eu_consent]" value={ ticked ? 'granted' : 'denied' } />
            <input type="hidden" name="fields[eu_consent_message]" value={ __wprm( 'I understand and agree to the privacy policy (https://www.iubenda.com/privacy-policy/82708778)' ) } />
            <label>
                <input type="checkbox" checked={ ticked } onChange={ ( event ) => setTicked( event.target.checked ) } disabled={ sent } />
                <span>
                    <strong>{ __wprm( 'Send me five short emails with tips' ) }</strong>
                    <span>
                        { fill( __wprm( 'One a week, to %email%. Unsubscribe in one click.' ), { email: home.user.email } ) }
                        { ' ' }
                        <a href={ home.urls.privacy } target="_blank" rel="noopener noreferrer">{ __wprm( 'Privacy policy' ) }</a>
                    </span>
                </span>
            </label>
            {
                sent
                ? <span className="wprm-home-muted" role="status">{ __wprm( 'Confirm in the tab that opened.' ) }</span>
                : <button type="submit" className="button" disabled={ ! ticked }>{ __wprm( 'Send me the tips' ) }</button>
            }
        </form>
    );
};

/**
 * How Google can show it: a drawn search result from the recipe's real data, and the checks.
 */
const Google = ( { done, home, onEdit } ) => {
    const { recipe, post } = done;
    const meta = [];
    if ( recipe.totalTime ) {
        meta.push( formatTime( recipe.totalTime ) );
    }
    if ( recipe.calories ) {
        meta.push( fill( __wprm( '%count% cal' ), { count: recipe.calories } ) );
    }
    const path = post && post.slug ? `${ home.site.host } › ${ post.slug }` : home.site.host;
    const summary = recipe.summary.length > 150 ? `${ recipe.summary.slice( 0, 150 ).trim() }…` : recipe.summary;

    return (
        <div className="wprm-home-done-google">
            <div className="wprm-home-eyebrow">{ __wprm( 'How Google can show it' ) }</div>
            <div className="wprm-home-card wprm-home-serp" aria-label={ __wprm( 'Drawing of a search result' ) } role="img">
                <div className="wprm-home-serp-site">
                    <span className="wprm-home-serp-icon" aria-hidden="true" />
                    <span>
                        <span>{ home.site.name }</span>
                        <span className="wprm-home-muted">{ path }</span>
                    </span>
                </div>
                <div className="wprm-home-serp-body">
                    <div>
                        <div className="wprm-home-serp-title">{ recipe.name }</div>
                        { 0 < meta.length && <div className="wprm-home-muted">{ meta.join( ' · ' ) }</div> }
                        { summary && <p>{ summary }</p> }
                    </div>
                    { recipe.image && <img src={ recipe.image } alt="" /> }
                </div>
            </div>
            <ul className="wprm-home-card wprm-home-done-checks">
                {
                    0 === done.required.length
                    ?
                    <li className="wprm-home-check-good">
                        <strong>{ __wprm( 'Everything Google requires is filled in' ) }</strong>
                        <span>{ __wprm( 'Name, photo, ingredients and instructions.' ) }</span>
                    </li>
                    :
                    <li className="wprm-home-check-bad">
                        <strong>{ 1 === done.required.length ? __wprm( '1 thing Google requires is missing' ) : fill( __wprm( '%count% things Google requires are missing' ), { count: done.required.length } ) }</strong>
                        <span>{ done.required.join( ', ' ) }</span>
                        <button type="button" className="button-link" onClick={ onEdit }>{ __wprm( 'Show me' ) }</button>
                    </li>
                }
                {
                    0 < done.recommended.length
                    &&
                    <li className="wprm-home-check-info">
                        <strong>{ 1 === done.recommended.length ? __wprm( '1 thing Google recommends is empty' ) : fill( __wprm( '%count% things Google recommends are empty' ), { count: done.recommended.length } ) }</strong>
                        <span>{ done.recommended.join( ', ' ) }. { __wprm( 'Fine to leave for now.' ) }</span>
                        <button type="button" className="button-link" onClick={ onEdit }>{ __wprm( 'Show me' ) }</button>
                    </li>
                }
                {
                    done.ratings
                    &&
                    <li className="wprm-home-check-star">
                        <strong>{ __wprm( 'Stars appear after your first reader rating' ) }</strong>
                        <span>{ __wprm( 'Ratings are on. Readers rate in the comments.' ) }</span>
                    </li>
                }
            </ul>
            <p className="wprm-home-muted">{ __wprm( 'A drawing of a possible search result. Google decides what it shows.' ) }</p>
        </div>
    );
};

/**
 * The end of the guided start (mockup c4c).
 *
 * @param {Object}   props
 * @param {Object}   props.home      Home's data.
 * @param {number}   props.recipeId  The person's recipe.
 * @param {boolean}  props.lookUsed  The look step ended with "Use this look" (route …/look).
 * @param {Function} props.onHome    Back to Home.
 * @param {Function} props.onEdit    Open the recipe in the editor.
 * @return {JSX.Element}
 */
const Done = ( { home, recipeId, lookUsed = false, onHome, onEdit } ) => {
    const [ done, setDone ] = useState( null );
    const [ failed, setFailed ] = useState( false );

    useEffect( () => {
        Api.onboarding.getDone( recipeId ).then( ( answer ) => {
            if ( answer ) {
                setDone( answer );
                // The guided start is finished once this screen shows, also when the person leaves
                // through "Open the post" instead of going back to Home.
                Api.onboarding.record( 'finish' );
            } else {
                setFailed( true );
            }
        } );
    }, [ recipeId ] );

    const toHome = <button type="button" className="button-link" onClick={ onHome }>{ __wprm( 'Go to Home' ) }</button>;
    const noLook = ! home.user.can.changeLook;
    // The path really taken: no tick for a step that was left out.
    const skipped = [];
    if ( done && ! done.post ) {
        skipped.push( 2 );
    }
    if ( ! noLook && ! lookUsed ) {
        skipped.push( 3 );
    }

    if ( ! done ) {
        return (
            <Screen label={ __wprm( 'Done' ) } step={ 4 } noLook={ noLook } skipped={ skipped } ready={ failed ? 'failed' : 'loading' } right={ toHome }>
                <div className="wprm-home-screen-loading">
                    <h1>{ __wprm( 'Done' ) }</h1>
                    <p>{ failed ? __wprm( 'This could not be loaded. Your recipe and post are saved.' ) : __wprm( 'Loading…' ) }</p>
                </div>
            </Screen>
        );
    }

    const post = done.post;
    let heading = __wprm( 'Your first recipe post is ready' );
    let text = __wprm( 'It is a draft. Write your story above the recipe, then publish when you are happy with it.' );
    if ( ! post ) {
        heading = __wprm( 'Your first recipe is ready' );
        text = __wprm( 'It is not in a post yet. Readers and Google see it once it is: use "Add to a post" on Home when you are ready.' );
    } else if ( 'publish' === post.status ) {
        text = __wprm( 'The post is published. Readers can see your recipe now.' );
    }

    return (
        <Screen label={ __wprm( 'Done' ) } step={ 4 } noLook={ noLook } skipped={ skipped } ready="ready" right={ toHome }>
            <div className="wprm-home-done">
                <div className="wprm-home-done-main">
                    <div className="wprm-home-eyebrow wprm-home-eyebrow-good">{ __wprm( 'Done' ) }</div>
                    <h1>{ heading }</h1>
                    <p className="wprm-home-lead">{ text }</p>
                    <div className="wprm-home-done-actions">
                        {
                            post
                            ?
                            <>
                                <a className="button button-primary button-hero" href={ post.editUrl }>{ __wprm( 'Open the post' ) }</a>
                                <a className="button button-hero" href={ post.viewUrl } target="_blank" rel="noopener noreferrer">{ __wprm( 'View it as a reader' ) }</a>
                            </>
                            :
                            <button type="button" className="button button-primary button-hero" onClick={ onHome }>{ __wprm( 'Go to Home' ) }</button>
                        }
                    </div>
                    <NextTime editor={ home.editor } />
                    <EmailCourse home={ home } />
                    { post && <p><button type="button" className="button-link" onClick={ onHome }>{ __wprm( 'Go to Home' ) }</button></p> }
                </div>
                { 'other' !== done.recipe.type && <Google done={ done } home={ home } onEdit={ onEdit } /> }
            </div>
        </Screen>
    );
};
export default Done;
