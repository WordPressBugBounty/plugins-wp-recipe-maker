/**
 * Starting points under a chapter's main switch (model/starting-points.js): a choice fills in
 * several settings as unsaved changes, exactly as if the admin had changed each row; the save
 * bar, Review, Discard and each row's Undo work as for any change. Nothing is saved.
 */
import React, { useEffect, useRef, useState } from 'react';

import { __wprm } from 'Shared/Translations';

import { matchingChoice, offeredChoices, pickChanges, pickInPlace, pointsAt, startingPoints, startsOpen, undoPick } from '../model/starting-points';
import { sameValue } from '../model/values';
import { usePage } from './context';
import PageApi from './api';
import { DEFAULTS } from './data';
import { addRowAfter, addRowBefore } from './extras';

// For this visit, by chapter: the last pick that changed something (its line and Undo), the
// choice a click found already in place, and whether the box was opened or used, so it stays
// open when the admin comes back to the chapter.
const visit = { picks: {}, matched: {}, open: {} };

/**
 * The line after a pick.
 *
 * @param {Object} choice The picked choice.
 * @param {number} count  Settings it changed.
 * @return {string}
 */
const pickedText = ( choice, count ) => {
    if ( ! count ) {
        return __wprm( 'Your settings already match %choice%.' ).replace( '%choice%', choice.name );
    }
    return ( 1 === count
        ? __wprm( '%choice% changed 1 setting on this page. Nothing is saved yet.' )
        : __wprm( '%choice% changed %count% settings on this page. Nothing is saved yet.' ).replace( '%count%', count )
    ).replace( '%choice%', choice.name );
};

// What the starting points must not change on this site, by chapter slug
// (WPRM_Settings_Page::get_starting_point_locks()): asked once per visit, and only when a box
// could show, because the answer costs a search through the recipes.
let locksRequest = null;

const StartingPoints = ( { row, state } ) => {
    const { built, values, saved, edits, discards, settings, setDialog, included } = usePage();
    const found = pointsAt( row.id, startingPoints() );
    const slug = found ? found.slug : '';
    const point = found ? found.point : null;
    const chapter = found ? built.chapters[ slug ] : null;
    // Not for a chapter of a higher edition, a locked row, or a switch the box needs that is off.
    const possible = !! chapter && chapter.available && ! built.upgrade.includes( chapter ) && 'paid' !== state.state && ( ! point.needs || !! values[ point.needs ] )
        && point.choices.every( ( choice ) => Object.keys( choice.values ).every( ( id ) => included( id ) ) );
    // Only some starting points have something the site must be asked about first.
    const asks = possible && !! point.asks;
    const [ open, setOpen ] = useState( () => !! visit.open[ slug ] );
    const [ pick, setPick ] = useState( () => visit.picks[ slug ] || null );
    const [ matched, setMatched ] = useState( () => visit.matched[ slug ] || '' );
    const [ announcement, setAnnouncement ] = useState( { text: '', at: 0 } );
    // null until the site has answered; without an answer there is no box.
    const [ locks, setLocks ] = useState( null );
    const box = useRef( null );

    useEffect( () => {
        if ( ! asks ) {
            return undefined;
        }
        let gone = false;
        if ( ! locksRequest ) {
            locksRequest = PageApi.startingPointLocks().then( ( result ) => {
                if ( ! result || ! result.locks ) {
                    // Asked again on the next visit to a box.
                    locksRequest = null;
                    return null;
                }
                return result.locks;
            } );
        }
        locksRequest.then( ( result ) => {
            if ( ! gone ) {
                setLocks( result );
            }
        } );
        return () => {
            gone = true;
        };
    }, [ asks ] );

    if ( ! possible || ( asks && ! locks ) ) {
        return null;
    }
    // A choice that would change something this site must keep is not offered.
    const choices = offeredChoices( point, saved, asks && Array.isArray( locks[ slug ] ) ? locks[ slug ] : [] );
    if ( ! choices.length ) {
        return null;
    }

    const announce = ( text ) => setAnnouncement( { text, at: Date.now() } );
    const remember = ( next, match = '' ) => {
        visit.picks[ slug ] = next;
        visit.matched[ slug ] = match;
        visit.open[ slug ] = true;
        setPick( next );
        setMatched( match );
        setOpen( true );
    };

    const shown = open || startsOpen( point, saved, DEFAULTS );
    const titleId = `wprm-sp-start-${ slug }-title`;

    if ( ! shown ) {
        return (
            <div className="wprm-sp-start wprm-sp-start-folded" ref={ box }>
                <span className="wprm-sp-start-title" id={ titleId }>{ point.title }</span>
                <button
                    type="button"
                    className="button-link"
                    aria-describedby={ titleId }
                    onClick={ () => {
                        visit.open[ slug ] = true;
                        setOpen( true );
                        // The button goes; the first choice takes the focus.
                        window.setTimeout( () => {
                            const first = box.current && box.current.querySelector( '.wprm-sp-start-choice' );
                            if ( first ) {
                                first.focus();
                            }
                        }, 0 );
                    } }
                >{ __wprm( 'Show starting points' ) }</button>
            </div>
        );
    }

    const current = matchingChoice( point, values );
    const choose = ( choice ) => {
        const next = pickChanges( choice, values, saved );
        const count = Object.keys( next.changes ).length;
        if ( count ) {
            settings.edit( next.changes );
            remember( { ...next, discards } );
        } else {
            // Nothing changed: an earlier pick keeps its line and its Undo.
            remember( pick, choice.key );
        }
        announce( pickedText( choice, count ) );
    };
    const undo = () => {
        const changes = undoPick( pick, values );
        if ( Object.keys( changes ).length ) {
            settings.edit( changes );
        }
        remember( null );
        announce( __wprm( 'The settings are back to what they were before.' ) );
    };

    // The line after a pick stays while Undo can put something back: until a save or a Discard,
    // or until every row it changed was changed again by hand. A pick that put rows back on their
    // saved values left no unsaved change, and can still be undone.
    // A Discard ends the pick for the visit, whatever the rows hold afterwards: from then on a
    // row has its own Undo.
    const live = pick && pick.discards === discards ? pick : null;
    const inPlace = pickInPlace( live, values, saved );
    const picked = inPlace.length ? point.choices.find( ( choice ) => choice.key === pick.key ) : null;
    const pending = inPlace.filter( ( id ) => Object.prototype.hasOwnProperty.call( edits, id ) && sameValue( edits[ id ], pick.changes[ id ] ) );
    // "Your settings already match…": only while they still do.
    const matching = ! picked && matched && matched === current ? point.choices.find( ( choice ) => choice.key === matched ) : null;

    return (
        <section className="wprm-sp-start" aria-labelledby={ titleId } ref={ box }>
            <h4 className="wprm-sp-start-title" id={ titleId }>{ point.title }</h4>
            <p className="wprm-sp-start-description">{ point.description }</p>
            <div className="wprm-sp-start-choices" role="group" aria-labelledby={ titleId }>
                {
                    choices.map( ( choice ) => (
                        <button
                            key={ choice.key }
                            type="button"
                            className={ `wprm-sp-start-choice${ current === choice.key ? ' is-current' : '' }` }
                            aria-pressed={ current === choice.key }
                            onClick={ () => choose( choice ) }
                        >
                            <span className="wprm-sp-start-choice-name">{ choice.name }</span>
                            <span className="wprm-sp-start-choice-detail">
                                {
                                    // Each part between the dots stays on one line.
                                    String( choice.detail ).split( ' · ' ).map( ( part, index, parts ) => (
                                        <React.Fragment key={ index }><span className="wprm-sp-start-choice-part">{ index < parts.length - 1 ? `${ part } ·` : part }</span>{ ' ' }</React.Fragment>
                                    ) )
                                }
                            </span>
                        </button>
                    ) )
                }
            </div>
            {
                picked
                && <p className="wprm-sp-start-picked">
                    <span className="wprm-sp-grow">{ pickedText( picked, inPlace.length ) }</span>
                    <button type="button" className="button-link" onClick={ undo } aria-label={ __wprm( 'Undo %choice%' ).replace( '%choice%', picked.name ) }>{ __wprm( 'Undo' ) }</button>
                    {
                        0 < pending.length
                        && <button type="button" className="button-link" onClick={ () => setDialog( { type: 'review' } ) }>{ 1 === pending.length ? __wprm( 'Review the change' ) : __wprm( 'Review the %count% changes' ).replace( '%count%', pending.length ) }</button>
                    }
                </p>
            }
            { matching && <p className="wprm-sp-start-picked"><span className="wprm-sp-grow">{ pickedText( matching, 0 ) }</span></p> }
            <p className="screen-reader-text" aria-live="polite">{ announcement.text && <span key={ announcement.at }>{ announcement.text }</span> }</p>
        </section>
    );
};

Object.values( startingPoints() ).forEach( ( point ) => ( point.before ? addRowBefore( point.before, StartingPoints ) : addRowAfter( point.after, StartingPoints ) ) );

export default StartingPoints;
