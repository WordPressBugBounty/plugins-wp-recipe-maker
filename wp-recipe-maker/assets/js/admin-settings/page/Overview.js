import React, { useEffect, useRef, useState } from 'react';

import { __wprm } from 'Shared/Translations';
import Api from 'Shared/Api';

import { editionName } from '../model/chapters';
import { compareVersions, newSince, seenUpTo } from '../model/added';
import PageApi from './api';
import { usePage } from './context';
import { getNotices, PREFERENCES, SITE } from './data';
import { entrySummary, restorable } from './history';
import { formatTime } from './time';
import WorthALook from './WorthALook';

/**
 * Shortcuts in a blogger's words (section 3.3, "Common tasks"), in order of preference: the
 * Overview shows the first six this edition can do, so the last ones stand in for paid ones.
 *
 * @return {Array} [ { text, chapter, setting } ]
 */
const commonTasks = () => [
    { text: __wprm( 'What readers see when they print' ), chapter: 'print-version' },
    { text: __wprm( 'How readers rate a recipe' ), chapter: 'star-ratings' },
    { text: __wprm( 'Cups and grams side by side' ), chapter: 'unit-conversion' },
    { text: __wprm( 'The author shown on a recipe' ), chapter: 'recipe-editing', setting: 'recipe_author_display_default' },
    { text: __wprm( 'Jump to Recipe and Print buttons above the post' ), chapter: 'recipe-snippets' },
    { text: __wprm( 'What Google reads from a recipe' ), chapter: 'recipe-metadata' },
    { text: __wprm( 'The image people pin to Pinterest' ), chapter: 'social-sharing' },
    { text: __wprm( 'Recipe videos and a bigger view of images' ), chapter: 'media' },
];

/**
 * The common tasks this edition can do: in a chapter it has, and changing a setting it includes.
 *
 * @param {Object}   built    From buildChapters().
 * @param {Function} included id => whether the edition includes the setting.
 * @return {Array} At most six tasks.
 */
export const availableTasks = ( built, included ) => commonTasks()
    .filter( ( task ) => built.chapters[ task.chapter ] && built.chapters[ task.chapter ].available && ! built.upgrade.includes( built.chapters[ task.chapter ] ) )
    .filter( ( task ) => ! task.setting || included( task.setting ) )
    .slice( 0, 6 );

/**
 * Text of a notice without its markup.
 *
 * @param {string} html Notice text.
 * @return {string}
 */
const plainText = ( html ) => {
    const element = document.createElement( 'div' );
    // Paragraphs and line breaks become spaces, so sentences do not run together.
    element.innerHTML = String( html || '' ).replace( /<\/(p|div|li)>/gi, '$& ' ).replace( /<br\s*\/?>/gi, ' ' );
    return ( element.textContent || '' ).replace( /\s+/g, ' ' ).trim();
};

/**
 * The first sentence of a text, for the one line of a notice; the rest is behind "Details".
 *
 * @param {string} text Plain text.
 * @return {string}
 */
export const firstSentence = ( text ) => {
    const match = /^(.+?[.!?])(\s|$)/.exec( text );
    return match ? match[1] : text;
};

const safeActions = ( notice ) => ( Array.isArray( notice.actions ) ? notice.actions : [] )
    .filter( ( action ) => action && 'string' === typeof action.label && 'string' === typeof action.url && /^(https?:\/\/|\/(?!\/))/i.test( action.url ) );

/**
 * A plugin notice as one compact item (mockup nav-b): title, one sentence, its actions and
 * dismiss on the right, the whole text behind "Details".
 */
const NoticeItem = ( { notice, onDismiss } ) => {
    const [ details, setDetails ] = useState( false );
    const text = plainText( notice.text );
    const sentence = firstSentence( text );
    const more = sentence.length < text.length;
    const actions = safeActions( notice );
    const detailsId = `wprm-sp-notice-${ String( notice.id ).replace( /[^a-z0-9_-]/gi, '' ) }`;
    return (
        <li className="wprm-sp-attention">
            <span className="wprm-sp-dot wprm-sp-dot-notice" aria-hidden="true" />
            <div className="wprm-sp-grow">
                <div className="wprm-sp-attention-title">{ notice.title || sentence }</div>
                <div className="wprm-sp-attention-text">
                    { notice.title ? sentence : '' }
                    {
                        more
                        && <> <button type="button" className="button-link" aria-expanded={ details } aria-controls={ detailsId } onClick={ () => setDetails( ! details ) }>{ details ? __wprm( 'Hide details' ) : __wprm( 'Details' ) }</button></>
                    }
                </div>
                {
                    details
                    && <div className="wprm-sp-attention-details" id={ detailsId } dangerouslySetInnerHTML={ { __html: notice.text } } />
                }
            </div>
            <div className="wprm-sp-attention-actions">
                {
                    actions.map( ( action, index ) => (
                        <a key={ index } className={ 0 === index || action.primary ? 'button button-compact' : 'wprm-sp-attention-link' } href={ action.url }>{ action.label }</a>
                    ) )
                }
                {
                    notice.dismissable
                    && (
                        notice.dismiss_label
                        // A dismiss with its own words ("Keep the current look") is a choice, shown as one.
                        ? <button type="button" className="button-link" onClick={ onDismiss }>{ notice.dismiss_label }</button>
                        : <button type="button" className="wprm-sp-icon-button" onClick={ onDismiss } aria-label={ `${ __wprm( 'Dismiss' ) }: ${ notice.title || sentence }` }>
                            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m12 13.06 5.47 5.47 1.06-1.06L13.06 12l5.47-5.47-1.06-1.06L12 10.94 6.53 5.47 5.47 6.53 10.94 12l-5.47 5.47 1.06 1.06z" /></svg>
                        </button>
                    )
                }
            </div>
        </li>
    );
};

/**
 * One addition on the card: a link to its place.
 */
const AddedItem = ( { item } ) => (
    <li>
        <a href={ item.setting ? `#${ item.chapter }/${ item.setting }` : `#${ item.chapter }` } className="wprm-sp-task">
            <span className="wprm-sp-grow">{ item.name }</span>
            { item.required && <span className="wprm-sp-tag wprm-sp-tag-quiet">{ editionName( item.required ) }</span> }
            <span className="wprm-sp-muted">{ item.setting ? item.where : __wprm( 'New chapter' ) }</span>
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m10 6-1.4 1.4 4.6 4.6-4.6 4.6L10 18l6-6z" /></svg>
        </a>
    </li>
);

/**
 * The lists of one or more versions: one version as a plain list, several each under its number.
 *
 * @param {Object} props
 * @param {Array}  props.releases [ { version, items } ]
 */
const AddedLists = ( { releases } ) => (
    1 === releases.length
    ? <ul className="wprm-sp-list wprm-sp-tasks">{ releases[0].items.map( ( item ) => <AddedItem key={ item.key } item={ item } /> ) }</ul>
    : releases.map( ( release ) => (
        <div key={ release.version } className="wprm-sp-added-release">
            <h4 className="wprm-sp-added-version">{ release.version }</h4>
            <ul className="wprm-sp-list wprm-sp-tasks">{ release.items.map( ( item ) => <AddedItem key={ item.key } item={ item } /> ) }</ul>
        </div>
    ) )
);

/**
 * What the versions added to this page (model/added.js).
 *
 * While there is something this user has not marked as seen, the card is open on that: one
 * version as "New in 20.1.0", several under "New since your last visit". "Mark as seen" stores
 * the plugin's version for this user and folds the card to one line; it never takes the list
 * away, so a click by mistake loses nothing. Folded, "Show" opens everything the versions
 * added since this site has the plugin, newest first.
 *
 * @param {Object}   props
 * @param {Array}    props.unseen From newSince() with what the user has seen: may be empty.
 * @param {Array}    props.all    From newSince() with the site's first version: never empty.
 * @param {Function} props.onSeen Called with the stored version once the server has it.
 */
const AddedCard = ( { unseen, all, onSeen } ) => {
    const [ state, setState ] = useState( 'idle' );
    const [ open, setOpen ] = useState( false );
    const toggle = useRef( null );
    const markSeen = () => {
        // The plugin's version, or a newer one the card lists (only in a development build).
        const version = 0 < compareVersions( unseen[0].version, SITE.version ) ? unseen[0].version : SITE.version;
        setState( 'busy' );
        PageApi.preferences( { seen_version: version } ).then( ( result ) => {
            if ( result && result.preferences && result.preferences.seen_version ) {
                setState( 'idle' );
                setOpen( false );
                onSeen( result.preferences.seen_version );
                // The button that was used is gone; "Show" is where the list went.
                window.setTimeout( () => toggle.current && toggle.current.focus(), 0 );
            } else {
                setState( 'failed' );
            }
        } );
    };

    if ( unseen.length ) {
        return (
            <section className="wprm-sp-overview-block wprm-sp-added" aria-labelledby="wprm-sp-added-title">
                <h3 className="wprm-sp-overline" id="wprm-sp-added-title">{ 1 === unseen.length ? __wprm( 'New in %version%' ).replace( '%version%', unseen[0].version ) : __wprm( 'New since your last visit' ) }</h3>
                <div className="wprm-sp-card">
                    <AddedLists releases={ unseen } />
                    <p className="wprm-sp-card-footer">
                        <button type="button" className="button-link" onClick={ markSeen } disabled={ 'busy' === state }>{ __wprm( 'Mark as seen' ) }</button>
                        { 'failed' === state && <span className="wprm-sp-added-error" role="alert">{ __wprm( 'This could not be stored. Try again.' ) }</span> }
                    </p>
                </div>
            </section>
        );
    }

    const count = all.reduce( ( sum, release ) => sum + release.items.length, 0 );
    const one = 1 === all.length;
    return (
        <section className="wprm-sp-overview-block wprm-sp-added wprm-sp-added-seen" aria-labelledby="wprm-sp-added-title">
            <h3 className="wprm-sp-overline" id="wprm-sp-added-title">{ one ? __wprm( 'Added in %version%' ).replace( '%version%', all[0].version ) : __wprm( 'Added by version' ) }</h3>
            <div className="wprm-sp-card">
                <p className="wprm-sp-added-fold">
                    <span className="wprm-sp-grow">{ ( 1 === count ? __wprm( '1 addition to Settings' ) : __wprm( '%count% additions to Settings' ).replace( '%count%', count ) ) }</span>
                    <button type="button" className="button-link" ref={ toggle } aria-expanded={ open } aria-controls="wprm-sp-added-lists" onClick={ () => setOpen( ! open ) }>{ open ? __wprm( 'Hide' ) : __wprm( 'Show' ) }</button>
                </p>
                { open && <div id="wprm-sp-added-lists" className="wprm-sp-added-lists"><AddedLists releases={ all } /></div> }
            </div>
        </section>
    );
};

/**
 * The Overview (pick 1B): what needs attention, common tasks, what is new since this user's last
 * visit (model/added.js), and what was saved recently.
 */
const Overview = () => {
    const { built, navigate, settings, details, differCount, included, values } = usePage();
    const heading = useRef( null );
    const history = settings.state.history || [];
    // From the server, refreshed by every write (a save can fix one).
    const attention = settings.state.facts.attention || [];
    const [ dismissed, setDismissed ] = useState( [] );
    const notices = getNotices().filter( ( notice ) => ! notice.dismissed && ! dismissed.includes( notice.id ) );
    const dismiss = ( notice ) => {
        Api.general.dismissNotice( notice.id );
        notice.dismissed = true;
        setDismissed( [ ...dismissed, notice.id ] );
    };

    useEffect( () => {
        window.scrollTo( 0, 0 );
    }, [] );

    const tasks = availableTasks( built, included );
    const [ seen, setSeen ] = useState( () => seenUpTo( PREFERENCES, SITE ) );
    const [ seenAnnouncement, setSeenAnnouncement ] = useState( '' );
    const unseen = newSince( built, details, included, seen );
    // Everything added since this site has the plugin: all of it on a site that was updated.
    const added = newSince( built, details, included, seenUpTo( {}, SITE ) );
    const markedSeen = ( version ) => {
        // Kept for this visit too, so the card stays folded when the Overview is opened again.
        PREFERENCES.seen_version = version;
        setSeen( version );
        setSeenAnnouncement( __wprm( 'Marked as seen. The list is folded and stays here.' ) );
    };

    return (
        <article className="wprm-sp-overview" aria-labelledby="wprm-sp-overview-title">
            <h2 id="wprm-sp-overview-title" ref={ heading } tabIndex={ -1 }>{ __wprm( 'Overview' ) }</h2>
            <p className="screen-reader-text" aria-live="polite">{ seenAnnouncement }</p>
            {
                ( 0 < attention.length || 0 < notices.length )
                && <section className="wprm-sp-overview-block" aria-labelledby="wprm-sp-attention-title">
                    <h3 className="wprm-sp-overline" id="wprm-sp-attention-title">{ __wprm( 'Needs attention' ) }</h3>
                    <ul className="wprm-sp-card wprm-sp-attention-list">
                        {
                            attention.map( ( item ) => (
                                <li key={ item.id } className="wprm-sp-attention">
                                    <span className="wprm-sp-dot wprm-sp-dot-attention" aria-hidden="true" />
                                    <div className="wprm-sp-grow">
                                        <div className="wprm-sp-attention-title">{ item.title || item.text }</div>
                                        { item.title && <div className="wprm-sp-attention-text">{ item.text }</div> }
                                    </div>
                                    <div className="wprm-sp-attention-actions">
                                        {
                                            built.chapters[ item.chapter ]
                                            && <button type="button" className="button button-compact" onClick={ () => navigate( item.setting && built.settingIndex[ item.setting ] ? { view: 'chapter', chapter: item.chapter, setting: item.setting } : { view: 'chapter', chapter: item.chapter } ) } aria-label={ `${ __wprm( 'Fix' ) }: ${ item.title || item.text }` }>{ __wprm( 'Fix' ) }</button>
                                        }
                                    </div>
                                </li>
                            ) )
                        }
                        { notices.map( ( notice ) => <NoticeItem key={ notice.id } notice={ notice } onDismiss={ () => dismiss( notice ) } /> ) }
                    </ul>
                </section>
            }
            <WorthALook />
            <div className="wprm-sp-overview-columns">
                <div className="wprm-sp-overview-column">
                    <section className="wprm-sp-overview-block" aria-labelledby="wprm-sp-tasks-title">
                        <h3 className="wprm-sp-overline" id="wprm-sp-tasks-title">{ __wprm( 'Common tasks' ) }</h3>
                        <ul className="wprm-sp-card wprm-sp-list wprm-sp-tasks">
                            {
                                tasks.map( ( task ) => {
                                    const place = task.setting && built.settingIndex[ task.setting ];
                                    const chapter = built.chapters[ place ? place.chapter : task.chapter ];
                                    const hash = place ? `#${ place.chapter }/${ task.setting }` : `#${ task.chapter }`;
                                    return (
                                        <li key={ task.chapter }>
                                            <a href={ hash } className="wprm-sp-task">
                                                <span className="wprm-sp-grow">{ task.text }</span>
                                                <span className="wprm-sp-muted">{ chapter.name }</span>
                                                <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m10 6-1.4 1.4 4.6 4.6-4.6 4.6L10 18l6-6z" /></svg>
                                            </a>
                                        </li>
                                    );
                                } )
                            }
                        </ul>
                    </section>
                    { ( 0 < unseen.length || 0 < added.length ) && <AddedCard unseen={ unseen } all={ added.length ? added : unseen } onSeen={ markedSeen } /> }
                </div>
                <section className="wprm-sp-overview-block" aria-labelledby="wprm-sp-recent-title">
                    <h3 className="wprm-sp-overline" id="wprm-sp-recent-title">{ __wprm( 'Recently saved' ) }</h3>
                    <div className="wprm-sp-card">
                        { ! history.length && <p className="wprm-sp-card-empty">{ __wprm( 'Nothing saved yet. Saves made from now on show here.' ) }</p> }
                        <ul className="wprm-sp-list">
                            {
                                history.slice( 0, 3 ).map( ( entry ) => {
                                    const summary = entrySummary( entry, details );
                                    return (
                                        <li key={ entry.id } className="wprm-sp-list-item wprm-sp-recent">
                                            <div className="wprm-sp-grow">
                                                <div>
                                                    <strong>{ summary.name }</strong>
                                                    { undefined !== summary.from && <> { summary.from } → { summary.to }</> }
                                                    { summary.text && <> { summary.text }</> }
                                                </div>
                                                <div className="wprm-sp-muted">{ formatTime( entry.time ) }{ entry.user_name ? ` · ${ entry.user_name }` : '' }</div>
                                            </div>
                                            {
                                                0 < Object.keys( restorable( entry, values, included ) ).length
                                                && <button type="button" className="button-link" onClick={ () => settings.restore( entry, included ) } aria-label={ __wprm( 'Undo: %what%' ).replace( '%what%', summary.name ) }>{ __wprm( 'Undo' ) }</button>
                                            }
                                        </li>
                                    );
                                } )
                            }
                        </ul>
                        <p className="wprm-sp-card-footer">
                            { built.chapters[ 'settings-tools' ] && <a href="#settings-tools/history">{ __wprm( 'All history' ) }</a> }
                            { built.chapters[ 'settings-tools' ] && ' · ' }
                            <a href="#defaults">{ 1 === differCount ? __wprm( '1 setting differs from the defaults' ) : __wprm( '%count% settings differ from the defaults' ).replace( '%count%', differCount ) }</a>
                        </p>
                    </div>
                </section>
            </div>
        </article>
    );
};

export default Overview;
