import React, { useEffect, useRef } from 'react';

import { __wprm } from 'Shared/Translations';
import { help } from './shared';

/**
 * Help › What's new (mockup m6, WPRM_Whats_New::help_data()): every release with something to
 * tell, newest first, with its lines and blog post. The 20.0 entry opens the before and after
 * again ("See before and after", without marking anything) and, for people who may update
 * plugins, "Go back to version 10.9". The last row links to the full changelog.
 *
 * "Everything that changed in 20.0.0" below the 20.0 entry is the longer list written for the
 * onboarding (DRAFT for the owner, from the plans in docs/plans).
 *
 * @param {Object}   props
 * @param {Function} props.onBack Back to Help.
 * @return {JSX.Element}
 */
const External = () => (
    <>
        <span className="dashicons dashicons-external" aria-hidden="true"></span>
        <span className="screen-reader-text">{ __wprm( '(opens in a new tab)' ) }</span>
    </>
);

const WhatsNew = ( { onBack } ) => {
    const data = help();
    const whatsNew = data.whatsNew || { entries: [], earlier: {} };
    const heading = useRef( null );

    useEffect( () => {
        if ( heading.current ) {
            heading.current.focus();
        }
    }, [] );

    const sections = [
        {
            title: __wprm( 'Your recipes, settings and templates are as you left them' ),
            text: __wprm( 'Your recipe cards keep the templates and settings you chose. The pages you work in are new.' ),
        },
        {
            title: __wprm( 'A new recipe editor' ),
            items: [
                __wprm( 'It opens on the recipe’s name. Paste a recipe you already wrote and it is sorted into ingredients and steps, with a "Not sure" row for text it cannot place.' ),
                __wprm( 'Every section on one page, with a list on the side to jump between them. Empty sections stay small.' ),
                __wprm( 'Checks next to the recipe say what Google requires and recommends, without blocking the save.' ),
                __wprm( 'Categories are rows of terms to click. Type your own, rename one in place, fix its capitals.' ),
                __wprm( 'More than one extra time, like resting and chilling.' ),
                __wprm( 'Unsaved changes are kept on this device until you save.' ),
            ],
        },
        {
            title: __wprm( 'A new Template Editor' ),
            items: [
                __wprm( 'One Templates page with every template the site has, and which one is used where.' ),
                __wprm( 'Change colours, fonts and parts of the card without code; the preview shows a real post of yours.' ),
                __wprm( 'Changes are a draft until you publish them, and undo puts the previous version back.' ),
                __wprm( 'HTML and CSS can still be written by hand.' ),
            ],
        },
        {
            title: __wprm( 'Nutrition calculation in one window' ),
            text: __wprm( 'With the Pro Bundle: every ingredient’s match, weight and calories side by side with the label, kept with the recipe so it can be calculated again.' ),
        },
        {
            title: __wprm( 'Home and Help' ),
            items: [
                __wprm( 'Dashboard is now Home: your recipes with their post and Google status, what is worth doing next, and what the plugin can do.' ),
                __wprm( 'FAQ & Support is now Help: answers for the editor this site uses, a check of the site, and a way to write to us.' ),
                __wprm( 'Recipes from Tasty Recipes, Create or WP Delicious can be compared side by side before you convert them.' ),
            ],
        },
    ];

    return (
        <div className="wprm-help wprm-help-page wprm-help-whats-new">
            <div className="wprm-help-header">
                <div>
                    <button type="button" className="button-link" onClick={ onBack }>{ __wprm( 'Help' ) }</button>
                    <span aria-hidden="true"> / </span>
                </div>
                <h1 ref={ heading } tabIndex="-1">{ __wprm( 'What\'s new' ) }</h1>
            </div>
            <ol className="wprm-help-releases">
                { whatsNew.entries.map( ( entry ) => (
                    <li key={ entry.version } className={ `wprm-help-card wprm-help-card-pad wprm-help-release${ 'major' === entry.kind ? ' wprm-help-release-major' : '' }` }>
                        <div className="wprm-help-release-version">
                            { /* In full, as the Plugins page shows it: "20.0.0" for the entry "20.0". */ }
                            <h2>{ 3 > entry.version.split( '.' ).length ? `${ entry.version }.0` : entry.version }</h2>
                            <span className="wprm-help-muted">{ entry.date }</span>
                        </div>
                        <div className="wprm-help-release-main">
                            <h3>{ entry.title }</h3>
                            { 0 < entry.lines.length && <ul>{ entry.lines.map( ( line, index ) => <li key={ index }>{ line }</li> ) }</ul> }
                            {
                                0 < entry.pictures.length
                                &&
                                <div className="wprm-help-release-pictures">
                                    { entry.pictures.map( ( picture, index ) => <img key={ index } src={ picture.url } alt={ picture.alt } loading="lazy" width="120" height="75" /> ) }
                                </div>
                            }
                            {
                                '20.0' === entry.version
                                &&
                                <details className="wprm-help-release-details">
                                    <summary>{ __wprm( 'Everything that changed in 20.0.0' ) }</summary>
                                    { sections.map( ( section, index ) => (
                                        <section key={ index }>
                                            <h4>{ section.title }</h4>
                                            { section.text && <p>{ section.text }</p> }
                                            { section.items && <ul>{ section.items.map( ( item, itemIndex ) => <li key={ itemIndex }>{ item }</li> ) }</ul> }
                                        </section>
                                    ) ) }
                                </details>
                            }
                        </div>
                        <div className="wprm-help-release-actions">
                            { entry.beforeAfterUrl && <a className="button" href={ entry.beforeAfterUrl }>{ __wprm( 'See before and after' ) }</a> }
                            { entry.url && <a className="wprm-icon-link" href={ entry.url } target="_blank" rel="noopener noreferrer">{ __wprm( 'Read the post' ) }<External /></a> }
                            { /* Opened by the click handler in admin/whats-new.js, which is on every admin page. A second handler here opened the window twice. */ }
                            { entry.goBack && <a href={ whatsNew.goBackUrl } data-wprm-go-back="1">{ __wprm( 'Go back to version 10.9' ) }</a> }
                        </div>
                    </li>
                ) ) }
                <li className="wprm-help-card wprm-help-card-pad wprm-help-release">
                    <div className="wprm-help-release-version">
                        { whatsNew.earlier && whatsNew.earlier.version && <h2>{ whatsNew.earlier.version }</h2> }
                        { whatsNew.earlier && whatsNew.earlier.date && <span className="wprm-help-muted">{ whatsNew.earlier.date }</span> }
                    </div>
                    <div className="wprm-help-release-main">
                        <h3>{ __wprm( 'Earlier versions' ) }</h3>
                        <ul><li>{ __wprm( 'The full list of changes is on our site' ) }</li></ul>
                    </div>
                    <div className="wprm-help-release-actions">
                        <a className="wprm-icon-link" href={ whatsNew.changelogUrl } target="_blank" rel="noopener noreferrer">{ __wprm( 'Changelog' ) }<External /></a>
                    </div>
                </li>
            </ol>
        </div>
    );
};

export default WhatsNew;
