import React, { useState } from 'react';

import Api from 'Shared/Api';
import { __wprm } from 'Shared/Translations';

const fill = ( text, values ) => text.replace( /%([a-z]+)%/g, ( match, key ) => ( Object.prototype.hasOwnProperty.call( values, key ) ? values[ key ] : match ) );

/**
 * What a refused licence key means, in words: the licence server's status (EDD), or 'failed'
 * when there was no answer.
 *
 * @param {string} status
 * @return {string}
 */
const licenceProblem = ( status ) => {
    switch ( status ) {
        case 'failed':
            return __wprm( 'The licence server could not be reached, so the key was not checked. Try again in a moment.' );
        case 'invalid':
        case 'missing':
        case 'key_mismatch':
            return __wprm( 'This key was not found. Check it in your purchase email.' );
        case 'expired':
            return __wprm( 'This key has expired. Renew it in your account to get updates again.' );
        case 'disabled':
        case 'revoked':
            return __wprm( 'This key is turned off. Contact support to find out why.' );
        case 'no_activations_left':
            return __wprm( 'This key is active on as many sites as it allows. Remove a site in your account, or contact support.' );
        case 'item_name_mismatch':
        case 'invalid_item_id':
            return __wprm( 'This key is for another plan than the one installed here.' );
        default:
            return __wprm( 'The key was not activated. Try again, or enter it on the Settings page.' );
    }
};

/**
 * Another plugin's recipes were found (mockup s-arrivals, 1): see one of them in WP Recipe Maker
 * before deciding anything.
 *
 * @param {Object}   props
 * @param {Object}   props.arrival { uid, name, count }.
 * @param {Function} props.onDismiss Put the card away.
 * @param {string}   props.dismissLabel Text of the link that puts it away.
 * @return {JSX.Element}
 */
const ImportCard = ( { arrival, onDismiss, dismissLabel } ) => (
    <section className="wprm-home-card wprm-home-arrival" aria-labelledby="wprm-home-arrival-import">
        <h2 id="wprm-home-arrival-import">{ fill( 1 === arrival.count ? __wprm( 'You already have %count% recipe' ) : __wprm( 'You already have %count% recipes' ), { count: arrival.count } ) }</h2>
        <p>{ fill( __wprm( 'They were made with %plugin%. See one of them in WP Recipe Maker before you decide anything.' ), { plugin: arrival.name } ) }</p>
        <div className="wprm-home-arrival-actions">
            <a className="button button-primary" href={ `#/import/${ arrival.uid }` }>{ __wprm( 'Preview one of my recipes' ) }</a>
            <button type="button" className="button-link" onClick={ onDismiss }>{ dismissLabel }</button>
        </div>
    </section>
);

/**
 * A paid plan is installed and its licence is not active (mockup s-arrivals, 2): paste the key
 * here. Uses the licence route of the paid plugin (wp-recipe-maker/v1/license/update).
 *
 * @param {Object}   props
 * @param {Object}   props.arrival { productId, plan, settingsUrl }.
 * @param {Function} props.onDone    The licence is active: refresh Home.
 * @param {Function} props.onDismiss Put the card away.
 * @param {boolean}  props.quiet     On the start, where "Start" is the one filled button.
 * @return {JSX.Element}
 */
const LicenceCard = ( { arrival, onDone, onDismiss, quiet = false } ) => {
    const [ key, setKey ] = useState( '' );
    const [ busy, setBusy ] = useState( false );
    const [ result, setResult ] = useState( '' );

    const activate = ( event ) => {
        event.preventDefault();
        if ( ! key.trim() ) {
            return;
        }
        setBusy( true );
        setResult( '' );
        Api.onboarding.activateLicence( arrival.productId, key.trim() ).then( ( answer ) => {
            setBusy( false );
            if ( answer && 'valid' === answer.status ) {
                onDone();
            } else {
                setResult( answer ? `${ answer.status || 'unknown' }` : 'failed' );
            }
        } );
    };

    return (
        <section className="wprm-home-card wprm-home-arrival" aria-labelledby="wprm-home-arrival-licence">
            <div className="wprm-home-arrival-title">
                <h2 id="wprm-home-arrival-licence">{ fill( __wprm( 'Activate your %plan%' ), { plan: arrival.plan } ) }</h2>
                <button type="button" className="button-link" onClick={ onDismiss }>{ __wprm( 'Not now' ) }</button>
            </div>
            <p>{ fill( __wprm( 'Paste the licence key from your purchase email. An active licence brings you support and the updates of your %plan%: new features, fixes and security updates.' ), { plan: arrival.plan } ) }</p>
            { arrival.canActivate ? (
                <form className="wprm-home-arrival-licence" onSubmit={ activate }>
                    <label htmlFor="wprm-home-licence-key" className="screen-reader-text">{ __wprm( 'Licence key' ) }</label>
                    <input id="wprm-home-licence-key" type="text" value={ key } placeholder={ __wprm( 'Licence key' ) } autoComplete="off" onChange={ ( event ) => setKey( event.target.value ) } />
                    <button type="submit" className={ quiet ? 'button' : 'button button-primary' } disabled={ busy || ! key.trim() }>{ busy ? __wprm( 'Activating...' ) : __wprm( 'Activate' ) }</button>
                </form>
            ) : (
                <a className={ quiet ? 'button' : 'button button-primary' } href={ arrival.settingsUrl }>{ __wprm( 'Enter licence key in Settings' ) }</a>
            ) }
            {
                result
                &&
                <p className="wprm-home-error" role="alert">
                    { licenceProblem( result ) } <a href="https://help.bootstrapped.ventures/article/93-activating-your-license-key" target="_blank" rel="noopener noreferrer">{ __wprm( 'Need help activating?' ) }</a>
                </p>
            }
        </section>
    );
};

/**
 * A second author on a site that is already set up (mockup s-arrivals, 3).
 *
 * @param {Object}   props
 * @param {Object}   props.home      Home's data.
 * @param {Object}   props.arrival   { editor: { editor, builder } }.
 * @param {Function} props.onCreate  Create a recipe.
 * @param {Function} props.onDismiss Put the card away.
 * @return {JSX.Element}
 */
const AuthorCard = ( { home, arrival, onCreate, onDismiss } ) => {
    const editor = arrival.editor || {};
    const builder = editor.builder;
    let how = __wprm( 'In a post, add the WPRM Recipe block to write a recipe. It gets the site’s recipe template by itself.' );
    if ( 'classic' === editor.editor && ! builder ) {
        how = __wprm( 'In a post, click the WP Recipe Maker button in the toolbar to write a recipe. It gets the site’s recipe template by itself.' );
    } else if ( builder ) {
        how = __wprm( 'Write the recipe here, then add it to your post. It gets the site’s recipe template by itself.' );
    }
    const blockPost = ! builder && home.user.can.createPosts;

    return (
        <section className="wprm-home-card wprm-home-arrival" aria-labelledby="wprm-home-arrival-author">
            <div className="wprm-home-arrival-title">
                <h2 id="wprm-home-arrival-author">{ fill( __wprm( 'Recipes on %site%' ), { site: home.site.name || home.site.host } ) }</h2>
                <button type="button" className="button-link" onClick={ onDismiss }>{ __wprm( 'Got it' ) }</button>
            </div>
            <p>{ __wprm( 'The site is set up.' ) } { how }</p>
            <div className="wprm-home-arrival-actions">
                {
                    blockPost
                    ? <a className="button button-primary" href={ home.urls.newPost }>{ __wprm( 'Create a recipe post' ) }</a>
                    : <button type="button" className="button button-primary" onClick={ onCreate }>{ __wprm( 'Create recipe' ) }</button>
                }
                <a href={ home.urls.authorsGuide }>{ __wprm( 'Guide for authors on this site' ) }</a>
            </div>
        </section>
    );
};

/**
 * The cards for how this person arrives, at the top of Home (WPRM_Onboarding_Home::get_arrivals()).
 * On the start the import and licence cards show (the start itself is the welcome); the licence
 * card's button is not filled there, so "Start" stays the one filled button.
 *
 * @param {Object}   props
 * @param {Object}   props.home     Home's data.
 * @param {boolean}  props.onStart  Shown on the start.
 * @param {Function} props.onDismiss Called with the card's type.
 * @param {Function} props.onRefresh Refresh Home.
 * @param {Function} props.onCreate  Create a recipe.
 * @return {JSX.Element|null}
 */
const Arrivals = ( { home, onStart = false, onDismiss, onRefresh, onCreate } ) => {
    const arrivals = ( home.arrivals || [] ).filter( ( arrival ) => ! onStart || 'import' === arrival.type || 'licence' === arrival.type );
    if ( ! arrivals.length ) {
        return null;
    }
    return (
        <div className="wprm-home-arrivals">
            { arrivals.map( ( arrival ) => {
                if ( 'import' === arrival.type ) {
                    return <ImportCard key="import" arrival={ arrival } onDismiss={ () => onDismiss( 'import' ) } dismissLabel={ onStart ? __wprm( 'Start with a new recipe instead' ) : __wprm( 'Not now' ) } />;
                }
                if ( 'licence' === arrival.type ) {
                    return <LicenceCard key="licence" arrival={ arrival } quiet={ onStart } onDone={ onRefresh } onDismiss={ () => onDismiss( 'licence' ) } />;
                }
                if ( 'author' === arrival.type ) {
                    return <AuthorCard key="author" home={ home } arrival={ arrival } onCreate={ onCreate } onDismiss={ () => onDismiss( 'author' ) } />;
                }
                return null;
            } ) }
        </div>
    );
};

/**
 * What a release with new features brought (mockup m5, WPRM_Whats_New::home_strip()): the newest
 * one this person has not closed, on a site that had the plugin before it. Never redirects. A
 * major release has the splash instead.
 *
 * @param {Object}   props
 * @param {Object}   props.home    Home's data.
 * @param {Function} props.onClose Put it away.
 * @return {JSX.Element|null}
 */
export const WhatsNewStrip = ( { home, onClose } ) => {
    const strip = home.whatsNew;
    if ( ! strip ) {
        return null;
    }
    return (
        <section className="wprm-home-card wprm-home-whats-new" aria-labelledby="wprm-home-whats-new-title">
            <svg className="wprm-home-whats-new-icon" aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16"><path d="M8 1.5l1.4 3.6L13 6.5 9.4 7.9 8 11.5 6.6 7.9 3 6.5l3.6-1.4zM12.5 10.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z" fill="currentColor" /></svg>
            <div className="wprm-home-whats-new-body">
                <h2 id="wprm-home-whats-new-title">
                    <span className="wprm-home-whats-new-tag">{ __wprm( 'New in %version%' ).replace( '%version%', strip.version ) }</span>
                    { strip.title }
                </h2>
                { 0 < strip.lines.length && <p>{ strip.lines.join( ' · ' ) }</p> }
                <p className="wprm-home-whats-new-links">
                    {
                        strip.url
                        &&
                        <a href={ strip.url } target="_blank" rel="noopener noreferrer">
                            { __wprm( 'Read the post' ) }<span className="screen-reader-text"> { __wprm( '(opens in a new tab)' ) }</span>
                        </a>
                    }
                    <a href={ strip.allUrl }>{ __wprm( 'All changes' ) }</a>
                </p>
            </div>
            <button type="button" className="wprm-home-whats-new-close" aria-label={ __wprm( 'Close' ) } onClick={ onClose }>
                <svg viewBox="0 0 16 16" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true" focusable="false"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" /></svg>
            </button>
        </section>
    );
};

export default Arrivals;
