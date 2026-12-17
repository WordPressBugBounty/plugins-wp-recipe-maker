import React, { useEffect, useRef, useState } from 'react';

import { __wprm } from 'Shared/Translations';
import SiteFrame from './SiteFrame';

const fill = ( text, values ) => text.replace( /%([a-z]+)%/g, ( match, key ) => ( values.hasOwnProperty( key ) ? values[ key ] : match ) );

/**
 * Home's start (mockup c1c): a person on a site without recipes who did not skip the introduction.
 * Three ways in, paste preselected, and the example drawn as a post in the site's theme.
 *
 * @param {Object}   props
 * @param {Object}   props.home    Home's data (WPRM_Onboarding_Home::get_data()).
 * @param {Function} props.onStart Called with 'paste', 'write' or 'example'.
 * @param {Function} props.onSkip  "Skip the introduction".
 * @param {Object}   props.top     What goes above the heading (the arrival card of another plugin's recipes).
 * @return {JSX.Element}
 */
const Start = ( { home, onStart, onSkip, top = null } ) => {
    // The import card's "Preview one of my recipes" is the one filled button while it is shown.
    const importShown = ( home.arrivals || [] ).some( ( arrival ) => 'import' === arrival.type );
    const [ choice, setChoice ] = useState( 'paste' );
    const heading = useRef( null );

    useEffect( () => {
        if ( heading.current ) {
            heading.current.focus();
        }
    }, [] );

    const choices = [
        {
            id: 'paste',
            icon: 'paste',
            title: __wprm( 'Paste a recipe you already wrote' ),
            description: __wprm( 'From a document, an email or an older post. We sort it into ingredients and steps.' ),
        },
        {
            id: 'write',
            icon: 'write',
            title: __wprm( 'Write a new recipe' ),
            description: __wprm( 'Start with an empty recipe and type it in.' ),
        },
        {
            id: 'example',
            icon: 'example',
            title: __wprm( 'Look around with an example first' ),
            description: __wprm( 'A finished pizza recipe to try things on. Nothing is added to your site.' ),
        },
    ];

    const siteName = home.site.name || home.site.host;

    return (
        <div className="wprm-home-start">
            <div className="wprm-home-start-main">
                { top }
                <div className="wprm-home-eyebrow">{ __wprm( 'Welcome to WP Recipe Maker' ) }</div>
                <h1 ref={ heading } tabIndex={ -1 }>{ fill( __wprm( 'Put your first recipe on %site%' ), { site: siteName } ) }</h1>
                <p className="wprm-home-lead">{ __wprm( 'About five minutes. You end with a real draft post, in the look of your own site.' ) }</p>
                <form
                    onSubmit={ ( event ) => {
                        event.preventDefault();
                        onStart( choice );
                    } }
                >
                    <fieldset className="wprm-home-choices">
                        <legend className="screen-reader-text">{ __wprm( 'How do you want to start?' ) }</legend>
                        {
                            choices.map( ( option ) => (
                                <label key={ option.id } className={ `wprm-home-choice${ choice === option.id ? ' wprm-home-choice-checked' : '' }` }>
                                    <span className={ `wprm-home-choice-icon wprm-home-choice-icon-${ option.icon }` } aria-hidden="true" />
                                    <span className="wprm-home-choice-text">
                                        <strong>{ option.title }</strong>
                                        <span>{ option.description }</span>
                                    </span>
                                    <input
                                        type="radio"
                                        name="wprm-home-start"
                                        value={ option.id }
                                        checked={ choice === option.id }
                                        onChange={ () => setChoice( option.id ) }
                                    />
                                </label>
                            ) )
                        }
                    </fieldset>
                    <div className="wprm-home-start-actions">
                        <button type="submit" className={ importShown ? 'button button-hero' : 'button button-primary button-hero' }>{ __wprm( 'Start' ) }</button>
                        <span>{ __wprm( 'Stop whenever you like. What you made is kept.' ) }</span>
                    </div>
                </form>
                <p className="wprm-home-start-skip">
                    { __wprm( 'Setting this site up for someone else, or used WP Recipe Maker before?' ) } <button type="button" className="button-link" onClick={ onSkip }>{ __wprm( 'Skip the introduction' ) }</button>
                </p>
            </div>
            <div className="wprm-home-start-side">
                <div className="wprm-home-eyebrow">{ __wprm( 'How a recipe will look on your site' ) }</div>
                <SiteFrame
                    src={ home.exampleUrl }
                    address={ `${ home.site.host }/the-pizza-we-make-on-fridays` }
                    title={ __wprm( 'Example recipe post on your site' ) }
                    width={ 1000 }
                    height={ 1000 }
                />
                <p className="wprm-home-muted">{ __wprm( 'Drawn with your theme\'s fonts and colours. You choose the template in a later step.' ) }</p>
            </div>
        </div>
    );
};
export default Start;
