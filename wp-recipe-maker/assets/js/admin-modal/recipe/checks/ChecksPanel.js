import React, { useEffect, useRef, useState } from 'react';

import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';

import '../../../../css/admin/modal/recipe/site-checks.scss';

import { useLayer } from '../shell/layers';
import PanelCloseButton from '../shell/PanelCloseButton';
import SearchPreview from './SearchPreview';
import { canFixTarget } from './settings-targets';

/**
 * What a card says about its state, for screen readers: a live region that is there, empty, before its
 * first text, so each new state is announced once (a region added with its text often isn't).
 */
const CardAnnouncement = ( { text } ) => {
    const [ shown, setShown ] = useState( '' );

    useEffect( () => {
        const timer = window.setTimeout( () => setShown( text || '' ), 50 );
        return () => window.clearTimeout( timer );
    }, [ text ] );

    return <span className="screen-reader-text wprm-recipe-checks-card-announcement" role="status" aria-live="polite">{ shown }</span>;
};

/**
 * A value of the card's numbers: a dash for none, with a name for screen readers.
 *
 * @param {Object} props
 * @param {string} props.value Value, '' for none.
 * @param {string} props.unit  Unit.
 */
const NumberValue = ( { value, unit } ) => (
    '' === value
        ? <><span aria-hidden="true">–</span><span className="screen-reader-text">{ __wprm( 'empty' ) }</span>{ unit && ` ${ unit }` }</>
        : <>{ [ value, unit ].filter( Boolean ).join( ' ' ) }</>
);

/**
 * A small value in a card that can be corrected there. What's typed goes to the recipe on
 * Enter or when leaving the field.
 */
const CardField = ( { field } ) => {
    const [ text, setText ] = useState( `${ field.value }` );

    // Follow the recipe, like after the card's own fix.
    useEffect( () => setText( `${ field.value }` ), [ field.value ] );

    const commit = () => {
        if ( text !== `${ field.value }` ) {
            field.onChange( text );
        }
    };

    return (
        <input
            type="text"
            className="wprm-recipe-checks-card-field"
            aria-label={ field.label }
            style={ field.width ? { width: field.width } : undefined }
            value={ text }
            onChange={ ( e ) => setText( e.target.value ) }
            onBlur={ commit }
            onKeyDown={ ( e ) => {
                if ( 'Enter' === e.key ) {
                    e.preventDefault();
                    commit();
                }
            } }
        />
    );
};

/**
 * Checks (docs/plans/archive/20.0.0-recipe-modal.md, section 9.2 and section 20, item 26): one
 * place for everything that needs a look. A review the user opens, not a scoreboard.
 *
 * First what changed since a value was set, one card each: what changed, the value that may
 * be out of date, the fix, "Mark as OK" and where it is. Then what the site expects on every
 * recipe, from "What to check". Then what Google's recipe results need, with its reason,
 * unless the site switched Google off. Then the optional improvements, quieter but in view,
 * because a folded line was easy to miss. Only what needs a published recipe is folded away.
 * Under the list, always in view, administrators get "Choose what to check".
 *
 * A card is an issue with group 'changed':
 * { id, group: 'changed', title, target, targetLabel,
 *   changes: [ { label, from, to } or { label, text } ],
 *   value: { label, text, fields: [ { id, label, value, width, onChange } ] },
 *   progress: { text }, attention: { text }, announce,
 *   numbers: { label, items: [ { id, from, to, unit, name } ], notes: [ { id, tag, text } ] },
 *   actions: [ { id, label, onSelect, kind: 'button' | 'link', disabled } ], onDismiss, dismissDisabled }
 * progress is work under way ("working"), attention why there is no fix yet, and numbers old and
 * new values that each are a field of their own. announce is what a screen reader is told when the
 * card's state changes.
 *
 * @param {Object}   props
 * @param {Object}   props.recipe     Recipe as it is in the editor.
 * @param {Array}    props.issues     Merged issues, cards included.
 * @param {Array}    props.notChecked Checks that need a saved or published recipe.
 * @param {boolean}  props.checked    Whether the server check has run.
 * @param {string}   props.notice     Why the panel opened by itself, when it did.
 * @param {string}   props.siteName   Site name, for the search result preview.
 * @param {string}   props.liveUrl    URL of the published recipe, for the testing tools.
 * @param {boolean}  props.overlay    Whether the panel covers the editor (narrower screens).
 * @param {Object}   props.siteChecks { google, items, canChoose }: whether Google is checked, the
 *                                    site checks of this recipe (site-checks.js) and whether
 *                                    this user may choose what to check.
 * @param {Function} props.onFix      Go to an issue's target.
 * @param {Function} props.onSetAside Set a site check aside for this recipe, or bring it back.
 * @param {Function} props.onChooseChecks Open "What to check".
 * @param {Function} props.onClose    Close the panel.
 */
const ChecksPanel = ( props ) => {
    const panel = useRef( null );
    const [ showMore, setShowMore ] = useState( false );

    useLayer( panel, {
        onDismiss: props.onClose,
        trapFocus: props.overlay,
        blocksShortcuts: !! props.overlay,
        initialFocus: '.wprm-recipe-editor-side-close',
    } );

    const cards = props.issues.filter( ( issue ) => 'changed' === issue.group );
    const others = props.issues.filter( ( issue ) => 'changed' !== issue.group );
    const information = others
        .filter( ( issue ) => 'improvements' !== issue.group && 'optional' !== issue.level )
        .sort( ( a, b ) => ( 'required' === a.level ? 0 : 1 ) - ( 'required' === b.level ? 0 : 1 ) );
    const improvements = others.filter( ( issue ) => 'improvements' === issue.group || 'optional' === issue.level );
    const notSet = __wprm( 'not set' );
    const siteChecks = props.siteChecks || { google: true, items: [], canChoose: false };
    const google = false !== siteChecks.google;
    const siteItems = siteChecks.items || [];
    const missing = siteItems.filter( ( item ) => ! item.filled && ! item.setAside );
    const asideItems = siteItems.filter( ( item ) => item.setAside );
    const filledCount = siteItems.filter( ( item ) => item.filled && ! item.setAside ).length;

    const issueItem = ( issue ) => (
        <li key={ issue.id } className={ `wprm-recipe-checks-issue wprm-recipe-checks-issue-${ issue.level }` }>
            <span className="wprm-recipe-checks-issue-message">
                { 'required' === issue.level && <strong>{ __wprm( 'Required' ) }: </strong> }
                { issue.message }
            </span>
            {
                // A fix in the settings only for who can open them.
                issue.target && canFixTarget( issue.target )
                &&
                <button type="button" className="button button-small" onClick={ () => props.onFix( issue.target ) }>{ __wprm( 'Fix' ) }</button>
            }
        </li>
    );

    const card = ( issue ) => (
        <li key={ issue.id } className="wprm-recipe-checks-card" data-check={ issue.id }>
            <div className="wprm-recipe-checks-card-header">
                <strong>{ issue.title || issue.message }</strong>
                {
                    issue.target && canFixTarget( issue.target )
                    &&
                    <button type="button" className="button-link" onClick={ () => props.onFix( issue.target ) }>{ issue.targetLabel || __wprm( 'Go to' ) }</button>
                }
            </div>
            {
                Array.isArray( issue.changes ) && 0 < issue.changes.length
                &&
                <ul className="wprm-recipe-checks-card-changes">
                    {
                        issue.changes.map( ( change, index ) => (
                            <li key={ index }>
                                { change.label && `${ change.label }: ` }
                                {
                                    undefined !== change.from
                                    ? <span><del>{ change.from || notSet }</del> → <strong>{ change.to || notSet }</strong></span>
                                    : change.text
                                }
                            </li>
                        ) )
                    }
                </ul>
            }
            {
                issue.value
                &&
                <div className="wprm-recipe-checks-card-value">
                    <span className="wprm-recipe-checks-card-value-text">
                        { issue.value.label && <span className="wprm-recipe-checks-card-value-label">{ issue.value.label }</span> }
                        { issue.value.text && <span>{ issue.value.text }</span> }
                    </span>
                    { ( issue.value.fields || [] ).map( ( field ) => <CardField key={ field.id } field={ field } /> ) }
                </div>
            }
            {
                issue.progress
                &&
                <div className="wprm-recipe-checks-card-value wprm-recipe-checks-card-progress">
                    <span className="wprm-recipe-checks-spinner" aria-hidden="true" />
                    <span>{ issue.progress.text }</span>
                </div>
            }
            {
                issue.numbers
                &&
                <div className="wprm-recipe-checks-card-value wprm-recipe-checks-card-numbers">
                    <span className="wprm-recipe-checks-card-value-label">{ issue.numbers.label }</span>
                    <ul>
                        {
                            issue.numbers.items.map( ( item ) => {
                                const same = item.from === item.to || ( '' !== item.from && '' !== item.to && Number( item.from ) === Number( item.to ) );
                                return (
                                    <li key={ item.id } data-nutrient={ item.id }>
                                        {
                                            ! same
                                            &&
                                            <>
                                                <span className="screen-reader-text">{ __wprm( 'Before:' ) } </span>
                                                <del><NumberValue value={ item.from } unit="" /></del>
                                                <span className="screen-reader-text">, { __wprm( 'now:' ) }</span>
                                                { ' ' }
                                            </>
                                        }
                                        <strong><NumberValue value={ item.to } unit={ item.unit } /></strong>
                                        { item.name && ` ${ item.name }` }
                                    </li>
                                );
                            } )
                        }
                    </ul>
                    {
                        ( issue.numbers.notes || [] ).map( ( note ) => (
                            <p key={ note.id } className="wprm-recipe-checks-card-note" data-nutrient={ note.id }>
                                { note.tag && <><span className="wprm-recipe-checks-card-tag">{ note.tag }</span>{ ' ' }</> }
                                <span>{ note.text }</span>
                            </p>
                        ) )
                    }
                </div>
            }
            {
                issue.attention
                &&
                <div className="wprm-recipe-checks-card-value wprm-recipe-checks-card-attention">
                    <span className="wprm-recipe-checks-dot" aria-hidden="true" />
                    <span>{ issue.attention.text }</span>
                </div>
            }
            { undefined !== issue.announce && <CardAnnouncement text={ issue.announce } /> }
            <div className="wprm-recipe-checks-card-actions">
                {
                    ( issue.actions || [] ).map( ( action ) => (
                        <button
                            key={ action.id }
                            type="button"
                            className={ 'link' === action.kind ? 'button-link' : 'button button-small' }
                            disabled={ !! action.disabled }
                            onClick={ action.onSelect }
                        >{ action.label }</button>
                    ) )
                }
                {
                    issue.onDismiss
                    &&
                    <button type="button" className="button-link" disabled={ !! issue.dismissDisabled } onClick={ issue.onDismiss }>{ __wprm( 'Mark as OK' ) }</button>
                }
            </div>
        </li>
    );

    // A field the site expects, with the section it is in. Set aside, it stays listed, muted,
    // with Undo, and no longer counts.
    const siteItem = ( item ) => (
        <li key={ item.id } className={ `wprm-recipe-checks-issue wprm-recipe-checks-site${ item.setAside ? ' wprm-recipe-checks-site-aside' : '' }` } data-check={ item.id }>
            <span className="wprm-recipe-checks-issue-message">
                { item.label }
                <small>
                    { item.setAside ? __wprm( 'Not for this recipe' ) : item.sectionLabel }
                    { ' · ' }
                    <button type="button" className="button-link" onClick={ () => props.onSetAside( item.id, ! item.setAside ) }>
                        { item.setAside ? __wprm( 'Undo' ) : __wprm( 'Not for this recipe' ) }
                    </button>
                </small>
            </span>
            {
                ! item.setAside && item.target && canFixTarget( item.target )
                &&
                <button type="button" className="button button-small" onClick={ () => props.onFix( item.target ) }>{ __wprm( 'Fix' ) }</button>
            }
        </li>
    );

    // Everything filled in is one quiet line, not a row of ticks.
    const allFilled = 0 < filledCount && ! missing.length
        ? <p className="wprm-recipe-checks-all-filled">
            <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3.5 8.4l3 3 6-6.6" /></svg>
            { 1 === filledCount ? __wprm( 'It is filled in.' ) : formatText( __wprm( 'All %count% are filled in.' ), { count: filledCount } ) }
        </p>
        : null;

    // "3 checks after publishing".
    const later = google && 0 < props.notChecked.length
        ? ( 1 === props.notChecked.length ? __wprm( '1 check after publishing' ) : formatText( __wprm( '%count% checks after publishing' ), { count: props.notChecked.length } ) )
        : '';

    const tools = google && props.liveUrl
        ? <p className="wprm-recipe-checks-tools">
            <a href={ `https://search.google.com/test/rich-results?url=${ encodeURIComponent( props.liveUrl ) }` } target="_blank" rel="noopener noreferrer">{ __wprm( 'Rich Results Test' ) }</a>
            { ' · ' }
            <a href={ `https://validator.schema.org/#url=${ encodeURIComponent( props.liveUrl ) }` } target="_blank" rel="noopener noreferrer">{ __wprm( 'Schema.org Validator' ) }</a>
        </p>
        : null;

    return (
        <aside
            ref={ panel }
            className={ `wprm-recipe-editor-side${ props.overlay ? ' wprm-recipe-editor-side-overlay' : '' }` }
            aria-labelledby="wprm-recipe-checks-title"
            role={ props.overlay ? 'dialog' : 'complementary' }
        >
            <div className="wprm-recipe-editor-side-header">
                <h3 id="wprm-recipe-checks-title">{ __wprm( 'Checks' ) }</h3>
                <PanelCloseButton className="wprm-recipe-editor-side-close" onClick={ props.onClose } />
            </div>
            <div className="wprm-recipe-editor-side-content">
                { props.notice && <p className="wprm-recipe-checks-notice" role="status">{ props.notice }</p> }

                {
                    0 < cards.length
                    &&
                    <section className="wprm-recipe-checks-group wprm-recipe-checks-group-changed">
                        <h4>{ __wprm( 'Changed since it was set' ) } <span className="wprm-recipe-checks-count">{ cards.length }</span></h4>
                        <ul>{ cards.map( card ) }</ul>
                    </section>
                }

                {
                    0 < siteItems.length
                    &&
                    <section className="wprm-recipe-checks-group wprm-recipe-checks-group-site">
                        <h4>{ __wprm( 'Expected on this site' ) } { 0 < missing.length && <span className="wprm-recipe-checks-count">{ missing.length }</span> }</h4>
                        { allFilled }
                        { 0 < missing.length + asideItems.length && <ul>{ [ ...missing, ...asideItems ].map( siteItem ) }</ul> }
                    </section>
                }

                {
                    google
                    ?
                    <section className="wprm-recipe-checks-group wprm-recipe-checks-group-information">
                        <h4>{ __wprm( 'Google recipe results' ) } { 0 < information.length && <span className="wprm-recipe-checks-count">{ information.length }</span> }</h4>
                        <SearchPreview recipe={ props.recipe } siteName={ props.siteName } onFix={ props.onFix } />
                        {
                            information.length
                            ? <ul>{ information.map( issueItem ) }</ul>
                            : <p className="wprm-recipe-checks-empty">{ props.checked ? __wprm( 'Nothing to fix here.' ) : __wprm( 'Checking…' ) }</p>
                        }
                    </section>
                    :
                    // Without Google, only what add-ons check is left here.
                    0 < information.length
                    &&
                    <section className="wprm-recipe-checks-group wprm-recipe-checks-group-information">
                        <h4>{ __wprm( 'Other checks' ) } <span className="wprm-recipe-checks-count">{ information.length }</span></h4>
                        <ul>{ information.map( issueItem ) }</ul>
                    </section>
                }

                {
                    0 < improvements.length
                    &&
                    <section className="wprm-recipe-checks-group wprm-recipe-checks-group-improvements">
                        <h4>{ __wprm( 'Optional improvements' ) } <span className="wprm-recipe-checks-count">{ improvements.length }</span></h4>
                        <ul>{ improvements.map( issueItem ) }</ul>
                    </section>
                }

                {
                    later
                    &&
                    <p className="wprm-recipe-checks-more">
                        <span>{ later }</span>
                        <button type="button" className="button-link" aria-expanded={ showMore } onClick={ () => setShowMore( ! showMore ) }>{ showMore ? __wprm( 'Hide' ) : __wprm( 'Show' ) }</button>
                    </p>
                }

                {
                    showMore && 0 < props.notChecked.length
                    &&
                    <section className="wprm-recipe-checks-group wprm-recipe-checks-group-later">
                        <h4>{ __wprm( 'Check after publishing' ) }</h4>
                        <ul>
                            {
                                props.notChecked.map( ( check ) => (
                                    <li key={ check.id } className="wprm-recipe-checks-issue">
                                        <span className="wprm-recipe-checks-issue-message">{ check.message } <em>({ __wprm( 'not checked yet' ) })</em></span>
                                    </li>
                                ) )
                            }
                        </ul>
                    </section>
                }

                { tools }

                <p className="wprm-recipe-checks-footer">{ google ? __wprm( 'You can save at any time. Search appearance is not guaranteed.' ) : __wprm( 'You can save at any time.' ) }</p>
            </div>
            {
                // Always in view under the list, like the preview's "Refresh automatically".
                siteChecks.canChoose
                &&
                <div className="wprm-recipe-checks-choose">
                    <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2.5 4.5h6M11.5 4.5h2M2.5 11.5h2M7.5 11.5h6" /><circle cx="10" cy="4.5" r="1.5" /><circle cx="6" cy="11.5" r="1.5" /></svg>
                    <button type="button" className="button-link" onClick={ props.onChooseChecks }>{ __wprm( 'Choose what to check' ) }</button>
                    <em>{ __wprm( 'for this site' ) }</em>
                </div>
            }
        </aside>
    );
};
export default ChecksPanel;
