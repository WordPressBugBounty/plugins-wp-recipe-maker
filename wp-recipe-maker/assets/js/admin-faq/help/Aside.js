import React, { useState } from 'react';

import { __wprm } from 'Shared/Translations';
import DripForm from '../Faq/DripForm';
import { help, openSupport, setSupportDetails, supportEmail } from './shared';

/**
 * Email course, contact options and learning resources on Help.
 *
 * Site details (versions, theme, plugins) are offered only to people who may manage options. The
 * tick is the page's one choice (App holds it): every button that opens the form uses it, and
 * what goes along is listed under it.
 *
 * @param {Object}   props
 * @param {Function} props.go         Go to a view of this page ('#/whats-new').
 * @param {Object}   props.details    The site details (App holds them, Check again updates
 *                                    them), or null.
 * @param {boolean}  props.include    Whether the site details go along.
 * @param {Function} props.setInclude Change that.
 * @return {JSX.Element}
 */
const Aside = ( { go, details, include, setInclude } ) => {
    const data = help();
    const [ noForm, setNoForm ] = useState( false );

    const write = () => {
        if ( ! openSupport( details, include ) ) {
            setNoForm( true );
        }
    };

    const resources = [
        { icon: 'book-alt', label: __wprm( 'Documentation' ), href: 'https://help.bootstrapped.ventures/wp-recipe-maker/' },
        { icon: 'video-alt3', label: __wprm( 'Video tutorials' ), href: 'https://bootstrapped.ventures/wp-recipe-maker/videos/' },
        data.can.authorsGuide && { icon: 'edit', label: __wprm( 'Guide for the authors on this site' ), href: data.urls.authorsGuide, internal: true },
        data.full && data.can.home && { icon: 'screenoptions', label: __wprm( 'What WP Recipe Maker can do' ), href: `${ data.urls.home }#/features`, internal: true },
        data.full && { icon: 'welcome-view-site', label: __wprm( 'Demo site with every feature' ), href: 'https://demo.wprecipemaker.com/all-features/' },
        data.full && { icon: 'megaphone', label: __wprm( 'What\'s new' ), href: '#/whats-new', internal: true, onClick: ( event ) => go( event, '#/whats-new' ) },
        data.full && { icon: 'groups', label: __wprm( 'WP Recipe Maker Facebook Group' ), href: 'https://www.facebook.com/groups/1741126932849712/' },
    ].filter( Boolean );

    return (
        <div className="wprm-help-aside">
            { data.full && (
                <section className="wprm-help-talk wprm-help-card-pad" aria-labelledby="wprm-help-talk">
                    <h2 id="wprm-help-talk">{ __wprm( 'Talk to a person' ) }</h2>
                    <p>{ __wprm( 'We reply within 24 hours, often sooner.' ) }</p>
                    {
                        details
                        &&
                        <label className="wprm-help-check-line">
                            <input type="checkbox" checked={ include } onChange={ ( event ) => {
                                setInclude( event.target.checked );
                                if ( ! event.target.checked ) setSupportDetails( null );
                            } } />
                            { __wprm( 'Include my site details (versions, theme, active plugins)' ) }
                        </label>
                    }
                    <div className="wprm-help-actions">
                        <button type="button" className="button" onClick={ write }>{ __wprm( 'Write to support' ) }</button>
                        <span>
                            { __wprm( 'or' ) } <a href={ supportEmail( include ? details : null ) } title="support@bootstrapped.ventures">{ __wprm( 'email us' ) }</a>
                        </span>
                    </div>
                    { noForm && <p role="status">{ __wprm( 'The form could not be loaded here. Email us at' ) } support@bootstrapped.ventures.</p> }
                    <p className="wprm-help-muted">{ __wprm( 'Share a post link and steps to reproduce the issue.' ) }</p>
                    {
                        details && include
                        &&
                        <details className="wprm-help-details">
                            <summary>{ __wprm( 'What is sent along' ) }</summary>
                            <dl>
                                { Object.keys( details ).map( ( key ) => (
                                    <React.Fragment key={ key }>
                                        <dt>{ key }</dt>
                                        <dd>{ details[ key ] }</dd>
                                    </React.Fragment>
                                ) ) }
                            </dl>
                        </details>
                    }
                </section>
            ) }
            { data.full && <DripForm /> }
            <section className="wprm-help-card-pad" aria-labelledby="wprm-help-learn">
                <h2 id="wprm-help-learn">{ __wprm( 'Guides and resources' ) }</h2>
                <ul className="wprm-help-learn">
                    { resources.map( ( item ) => (
                        <li key={ item.href }>
                            <a href={ item.href } onClick={ item.onClick } target={ item.internal ? undefined : '_blank' } rel={ item.internal ? undefined : 'noopener noreferrer' }>
                                <span className={ 'dashicons dashicons-' + item.icon } aria-hidden="true" />
                                <span className="wprm-help-resource-label">{ item.label }</span>
                                { ! item.internal && <>
                                    <span className="dashicons dashicons-external" aria-hidden="true" />
                                    <span className="screen-reader-text">{ __wprm( '(opens in a new tab)' ) }</span>
                                </> }
                            </a>
                        </li>
                    ) ) }
                </ul>
            </section>
        </div>
    );
};

export default Aside;
