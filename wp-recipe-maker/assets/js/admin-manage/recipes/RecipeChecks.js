import React, { useEffect, useRef, useState } from 'react';
import he from 'he';

import ApiWrapper from 'Shared/ApiWrapper';
import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';
import { openRecipeQueue } from '../../admin-modal/recipe/queue/open';
import { fields } from './archiveChecks';
import '../../../css/admin/manage/recipe-checks.scss';

const priorities = [
    [ __wprm( 'Needs attention' ), [ 'broken', 'name', 'image', 'instructions' ] ],
    [ __wprm( 'Worth reviewing' ), [ 'ingredients', 'empty_step', 'multiple', 'duplicate', 'crops' ] ],
    [ __wprm( 'Optional improvements' ), [ 'servings', 'times', 'summary', 'image_size', 'howto_image', 'equipment', 'notes', 'cost', 'course', 'cuisine', 'keyword', 'calories' ] ],
];

const title = ( data, id ) => he.decode( data.titles[ id ] || __wprm( '(no name)' ) );
const reviewKey = ( data, issue, id ) => data.keys[ issue ] ? data.keys[ issue ][ id ] : issue + '-' + id;
const hidden = ( data, key ) => key && Object.prototype.hasOwnProperty.call( data.reminders, key );

const Group = ( { data, issue, ids, edit, busy, change, first, focus } ) => {
    const [ label, reason, section ] = fields[ issue ];
    const [ open, setOpen ] = useState( focus || ( first && 'broken' === issue ) );
    const [ limit, setLimit ] = useState( 10 );
    const count = ids.length;
    const batch = count > 5;
    return (
        <div className="wprm-checks-group">
            <div className="wprm-checks-line">
                <span className="wprm-checks-number">{ count.toLocaleString() }</span>
                <div className="wprm-checks-description">
                    <button type="button" className="button-link" aria-expanded={ open } onClick={ () => setOpen( ! open ) }>
                        { label } <span aria-hidden="true">{ open ? '▴' : '▾' }</span>
                    </button>
                    <p>{ reason }</p>
                </div>
                <div className="wprm-checks-actions">
                    { section
                        ? <button type="button" className={ 'button button-compact' + ( first ? ' button-primary' : '' ) } disabled={ busy } onClick={ () => edit( issue, ids.slice( 0, 5 ) ) }>
                            { batch ? __wprm( 'Edit next 5' ) : 1 === count ? __wprm( 'Edit recipe' ) : __wprm( 'Edit one by one' ) }
                        </button>
                        : <button type="button" className="button button-compact" aria-expanded={ open } onClick={ () => setOpen( ! open ) }>{ open ? __wprm( 'Close' ) : __wprm( 'Review' ) }</button> }
                    { 'broken' !== issue && <a href={ '#/recipe/recipe_check=' + issue }>
                        { __wprm( 'View in Recipes' ) }
                        { 'duplicate' === issue && ' (' + ids.reduce( ( total, id ) => total + data.duplicates[ id ].length, 0 ).toLocaleString() + ')' }
                        <span className="screen-reader-text"> { label }</span>
                    </a> }
                    <button type="button" className="button-link" disabled={ busy } title={ __wprm( 'Snooze for one week' ) } onClick={ () => change( 'later', issue ) }>{ __wprm( 'Later' ) }<span className="screen-reader-text"> { label }</span></button>
                </div>
            </div>
            { open && <div className="wprm-checks-list">
                { section && batch && count <= 20000 && <button type="button" className="button-link" disabled={ busy } onClick={ () => edit( issue, ids ) }>
                    { formatText( __wprm( 'Edit all %count% one by one' ), { count: count.toLocaleString() } ) }
                </button> }
                <ul>
                    { ids.slice( 0, limit ).map( ( id ) => 'broken' === issue ? (
                        <li key={ id }>
                            <a href={ data.broken[ id ].edit }>{ he.decode( data.broken[ id ].name || '#' + id ) }</a>
                            { ' · ' + data.broken[ id ].ids.map( recipe => '#' + recipe ).join( ', ' ) }
                        </li>
                    ) : (
                        <li key={ id }>
                            { 'duplicate' === issue
                                ? <a href={ '#/recipe/name=' + encodeURIComponent( data.titles[ id ] ) }>{ title( data, id ) } ({ data.duplicates[ id ].length })</a>
                                : <button className="button-link" disabled={ busy } type="button" onClick={ () => edit( issue, [ id ] ) }>{ title( data, id ) }</button> }
                            { 'multiple' === issue && <ul>
                                { data.links[ id ].map( ( post ) => {
                                    const text = he.decode( post.name || '#' + post.id );
                                    return <li key={ post.id }>{ post.edit ? <a href={ post.edit }>{ text }</a> : text }</li>;
                                } ) }
                            </ul> }
                            { section
                                ? <button className="button-link" disabled={ busy } type="button" onClick={ () => change( 'later', reviewKey( data, issue, id ) ) }>{ __wprm( 'Snooze for one week' ) }<span className="screen-reader-text"> { title( data, id ) }</span></button>
                                : <button className="button-link" disabled={ busy } type="button" onClick={ () => change( 'hide', reviewKey( data, issue, id ) ) }>{ __wprm( 'This is intentional' ) }</button> }
                        </li>
                    ) ) }
                </ul>
                { count > limit && <button type="button" className="button-link" onClick={ () => setLimit( limit + 20 ) }>{ __wprm( 'Show more' ) }</button> }
                <button type="button" className="button-link" disabled={ busy } onClick={ () => change( 'hide', issue ) }>{ __wprm( 'Hide this check for me' ) }</button>
            </div> }
        </div>
    );
};

// A Kitchen link carries a suggested order, never permission to edit. Only
// open field checks, and only the subset still in this user's current report.
const editSelection = value => {
    const match = /^([a-z_]+):([1-9]\d{0,15}(?:,[1-9]\d{0,15}){0,49})$/.exec( value );
    if ( ! match || ! Object.prototype.hasOwnProperty.call( fields, match[1] ) || ! fields[ match[1] ][2] ) {
        return null;
    }
    const ids = match[2].split( ',' ).map( Number );
    return ids.every( Number.isSafeInteger ) ? { issue: match[1], ids: [ ...new Set( ids ) ] } : null;
};

const RecipeChecks = ( { filter } ) => {
    const [ data, setData ] = useState( null );
    const [ busy, setBusy ] = useState( false );
    const [ error, setError ] = useState( '' );
    const [ notice, setNotice ] = useState( '' );
    const current = useRef( 0 );
    const timer = useRef();
    const mounted = useRef( false );
    const [ selection ] = useState( () => filter && 'edit' === filter[0] ? editSelection( filter[1] ) : null );
    const started = useRef( false );
    const focus = selection ? selection.issue : filter && 'show' === filter[0] ? filter[1] : '';
    const stalled = useRef( { scanned: -1, times: 0 } );
    const load = async ( action = 'report', reminder = null, step = 0 ) => {
        if ( ! mounted.current ) {
            return;
        }
        const token = ++current.current;
        window.clearTimeout( timer.current );
        setError( '' );
        const response = await ApiWrapper.call( wprm_admin.endpoints.manage + '/recipe-checks', 'POST', { action, reminder }, { silent: true } );
        if ( token !== current.current ) {
            return;
        }
        if ( ! response || ( ! response.groups && ( 'progress' !== action || ! response.running ) ) ) {
            setError( __wprm( 'Could not refresh recipe checks. Please try again.' ) );
            return;
        }
        setData( previous => ( { ...previous, ...response } ) );
        if ( response.running && response.canScan ) {
            const times = step && response.scanned === stalled.current.scanned ? stalled.current.times + 1 : 0;
            stalled.current = { scanned: response.scanned, times };
            if ( times >= 5 ) {
                setError( __wprm( 'The scan stopped making progress. Your existing results are still available.' ) );
                return response;
            }
            // A small progress response between updates of the list. Never require an open tab.
            timer.current = window.setTimeout( () => load( step % 5 === 4 ? 'report' : 'progress', null, step + 1 ), 900 );
        }
        return response;
    };
    useEffect( () => {
        mounted.current = true;
        load();
        return () => {
            mounted.current = false;
            current.current++;
            window.clearTimeout( timer.current );
        };
    }, [] );

    const change = async ( action, key ) => {
        setBusy( true );
        setNotice( '' );
        const result = await load( action, key );
        if ( result && 'later' === action ) {
            setNotice( __wprm( 'Snoozed for one week. You can bring it back under Hidden checks.' ) );
        } else if ( result && 'hide' === action ) {
            setNotice( __wprm( 'Hidden for you. You can undo this under Hidden checks.' ) );
        }
        setBusy( false );
    };

    const edit = async ( issue, ids ) => {
        setBusy( true );
        setNotice( '' );
        const [ label, , section, field ] = fields[ issue ];
        const saved = new Set();
        const onClose = async () => {
            const report = await load();
            if ( ! report || report.failed || ! section || ! saved.size ) {
                return;
            }
            // Only count saved recipes still in scope that passed this particular check.
            const remaining = new Set( report.groups[ issue ] || [] );
            const fixed = Array.from( saved ).filter( id => id in report.titles && ! remaining.has( id ) ).length;
            if ( fixed ) {
                setNotice( formatText( __wprm( '%check% · %fixed% fixed · %left% remaining' ), { check: label, fixed, left: remaining.size.toLocaleString() } ) );
            }
        };
        try {
            const opened = await openRecipeQueue( {
                ids, label, showChecks: true,
                start: section ? { section, field } : null,
                isCurrent: () => mounted.current,
                editorArgs: { closeCallback: onClose, saveCallback: recipe => saved.add( Number( recipe.id ) ) },
            } );
            if ( false === opened ) {
                setError( __wprm( 'These recipes are no longer available to edit.' ) );
            }
        } catch ( e ) {
            setError( __wprm( 'The list could not be loaded. Please try again.' ) );
        } finally {
            setBusy( false );
        }
    };

    useEffect( () => {
        if ( ! data || started.current || ! filter || 'edit' !== filter[0] ) {
            return;
        }
        started.current = true;
        if ( ! selection ) {
            setNotice( __wprm( 'This recipe selection link is invalid. Choose a check below.' ) );
            return;
        }
        const { issue, ids } = selection;
        const matches = new Set( data.groups[ issue ] || [] );
        const eligible = ids.filter( id => matches.has( id ) && ! hidden( data, reviewKey( data, issue, id ) ) );
        if ( hidden( data, issue ) || ! eligible.length ) {
            setNotice( __wprm( 'None of the selected recipes currently need this check in your list. They may have been fixed, hidden or become unavailable.' ) );
            return;
        }
        edit( issue, eligible );
    }, [ data ] );

    const restore = [];
    const sections = [];
    let first = true;
    if ( data ) {
        priorities.forEach( ( [ heading, checks ], index ) => {
            const groups = [];
            const ordered = checks.includes( focus ) ? [ focus, ...checks.filter( key => key !== focus ) ] : checks;
            ordered.forEach( issue => {
                const ids = ( data.groups[ issue ] || [] ).filter( id => {
                    const key = reviewKey( data, issue, id );
                    if ( hidden( data, key ) ) {
                        restore.push( [ key, fields[ issue ][0] + ' · ' + title( data, id ) ] );
                        return false;
                    }
                    return true;
                } );
                if ( hidden( data, issue ) ) {
                    restore.push( [ issue, fields[ issue ][0] ] );
                } else if ( ids.length ) {
                    groups.push( <Group key={ issue } { ...{ issue, ids, data, busy, change, edit, first } } focus={ focus === issue } /> );
                    first = false;
                }
            } );
            if ( groups.length ) {
                const content = <div className="wprm-checks-groups">{ groups }</div>;
                sections.push( 2 === index
                    ? <details key={ index } open={ checks.includes( focus ) }><summary>{ heading } ({ groups.length })</summary>{ content }</details>
                    : <section key={ index }><h2>{ heading }</h2>{ content }</section> );
            } else if ( ! index && ! data.running && data.total && ! data.failed && data.total === data.checked && ! restore.length ) {
                sections.push( <p className="wprm-checks-clear" key="clear">{ __wprm( 'No outstanding priority checks.' ) }</p> );
            }
        } );
    }
    return (
        <div className="wprm-manage wprm-archive-checks">
            <a href="#/recipe">← { __wprm( 'All recipes' ) }</a>
            <div className="wprm-checks-line">
                <h1>{ __wprm( 'Recipe checks' ) }</h1>
                { data && data.canScan && ! data.running && <button type="button" className="button button-compact" disabled={ busy } onClick={ () => change( 'restart' ) }>{ __wprm( 'Check again' ) }</button> }
            </div>
            { error && <p role="alert">{ error } <button type="button" className="button-link" onClick={ () => load() }>{ __wprm( 'Try again' ) }</button></p> }
            { ! data && ! error && <p role="status">{ __wprm( 'Checking recipes…' ) }</p> }
            { data && <>
                <p className="wprm-checks-status">
                    { formatText( __wprm( 'Results for %checked% of %total% published recipes' ), { checked: data.checked.toLocaleString(), total: data.total.toLocaleString() } ) }
                    { data.finished && ' · ' + formatText( __wprm( 'Last scan %date%' ), { date: data.finished } ) }
                </p>
                { data.running && ! error && <p className="wprm-checks-progress">{ formatText( __wprm( 'Checking the archive · %count% items scanned. You can leave this page.' ), { count: data.scanned.toLocaleString() } ) }</p> }
                { data.failed > 0 && <p role="alert">{ formatText( __wprm( 'Some items could not be checked (%count%). Run the checks again to retry.' ), { count: data.failed } ) }</p> }
                { notice && <p role="status" className="wprm-checks-progress">{ notice }</p> }
                { ! data.total && ! data.groups.broken.length && <p>{ __wprm( 'Once you publish a recipe, its checks will appear here.' ) }</p> }
                { sections }
                { !! data.total && ! sections.length && ! data.running && !! restore.length && <p>{ __wprm( 'The remaining checks are hidden for you.' ) }</p> }
                { !! restore.length && <details>
                    <summary>{ __wprm( 'Hidden checks' ) } ({ restore.length })</summary>
                    { restore.map( ( [ key, label ] ) => <div key={ key } className="wprm-checks-line">
                        <span>{ label } { data.reminders[ key ] > 0 && ' · ' + __wprm( 'Snoozed' ) }</span>
                        <button className="button-link" type="button" disabled={ busy } onClick={ () => change( 'restore', key ) }>{ __wprm( 'Restore' ) }</button>
                    </div> ) }
                </details> }
                <p className="wprm-checks-status">{ __wprm( 'Checks use saved WordPress content. Recipes update when saved, and the archive is checked weekly.' ) }</p>
            </> }
        </div>
    );
};

export default RecipeChecks;
