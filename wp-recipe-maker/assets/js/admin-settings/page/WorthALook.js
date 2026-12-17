import React, { useEffect, useRef, useState } from 'react';

import { __wprm } from 'Shared/Translations';

import { actionTarget, afterAnswer, cardLines, withPending, WORTH_A_LOOK_LIMIT } from '../model/worth-a-look';
import Api from './api';
import { usePage } from './context';
import IconAction from './IconAction';

/**
 * The one action of a check: a link out of the page, or a jump to its setting on this page.
 */
const CheckAction = ( { check } ) => {
    const { built, navigate } = usePage();
    const action = check.action;
    if ( ! action || 'string' !== typeof action.label ) {
        return null;
    }
    if ( 'string' === typeof action.url && /^(https?:\/\/|\/(?!\/))/i.test( action.url ) ) {
        return <a className="button button-compact" href={ action.url }>{ action.label }</a>;
    }
    const target = actionTarget( action, built );
    return target
        ? <button type="button" className="button button-compact" onClick={ () => navigate( target ) }>{ action.label }</button>
        : null;
};

/**
 * "Worth a look" (Overview): settings on this site that contradict each other, as neutral facts
 * with one action each. Quieter than "Needs attention": no warning colour, at most five lines,
 * and every line can be dismissed for the site. Not drawn when nothing shows and nothing is hidden.
 */
const WorthALook = () => {
    const { settings } = usePage();
    // Hide and show clicks not answered yet, id => dismissed; shown on top of what the server said.
    const [ pending, setPending ] = useState( {} );
    const checks = withPending( settings.state.facts.checks || { items: [], dismissed: [] }, pending );
    const { lines, hidden } = cardLines( checks );
    const [ all, setAll ] = useState( false );
    const [ revealed, setRevealed ] = useState( false );
    const [ failed, setFailed ] = useState( false );
    // After a line goes or comes back, focus moves to what stays: the footer, else the heading.
    const [ moveFocus, setMoveFocus ] = useState( false );
    // After "and N more", focus moves to the first line it showed.
    const [ focusMore, setFocusMore ] = useState( false );
    const heading = useRef( null );
    const toggle = useRef( null );
    const firstMore = useRef( null );
    // One request at a time: later clicks wait here, the one on its way first.
    const queue = useRef( [] );
    const pendingRef = useRef( {} );

    useEffect( () => {
        if ( ! moveFocus ) {
            return;
        }
        setMoveFocus( false );
        const target = toggle.current || heading.current;
        if ( target ) {
            target.focus();
        }
    }, [ moveFocus ] );

    useEffect( () => {
        if ( ! focusMore ) {
            return;
        }
        setFocusMore( false );
        if ( firstMore.current ) {
            firstMore.current.focus();
        }
    }, [ focusMore ] );

    if ( ! lines.length && ! hidden.length ) {
        return null;
    }

    const updatePending = ( next ) => {
        pendingRef.current = next;
        setPending( next );
    };

    // Send the first click of the queue; its answer sends the next one.
    const sendNext = () => {
        const click = queue.current[ 0 ];
        if ( ! click ) {
            return;
        }
        Api.checksDismissed( click.id, click.dismissed, { onFailure: () => {} } ).then( ( result ) => {
            if ( result && result.checks ) {
                settings.setFacts( { checks: result.checks } );
            } else {
                // Not stored: this click is undone on the card (unless a newer one for it waits).
                setFailed( true );
            }
            const next = afterAnswer( queue.current, pendingRef.current );
            queue.current = next.queue;
            updatePending( next.pending );
            sendNext();
        } );
    };

    const setDismissed = ( check, dismissed ) => {
        setFailed( false );
        updatePending( { ...pendingRef.current, [ check.id ]: dismissed } );
        setMoveFocus( true );
        queue.current = [ ...queue.current, { id: check.id, dismissed } ];
        if ( 1 === queue.current.length ) {
            sendNext();
        }
    };

    const showMore = () => {
        setAll( true );
        setFocusMore( true );
    };

    const shown = all ? lines : lines.slice( 0, WORTH_A_LOOK_LIMIT );
    const more = lines.length - shown.length;

    return (
        <section className="wprm-sp-overview-block wprm-sp-worth" aria-labelledby="wprm-sp-worth-title">
            <h3 className="wprm-sp-overline" id="wprm-sp-worth-title" ref={ heading } tabIndex={ -1 }>{ __wprm( 'Worth a look' ) }</h3>
            <div className="wprm-sp-card">
                {
                    0 < shown.length
                    && <ul className="wprm-sp-worth-list">
                        {
                            shown.map( ( check, index ) => (
                                <li
                                    key={ check.id }
                                    className="wprm-sp-worth-line"
                                    ref={ WORTH_A_LOOK_LIMIT === index ? firstMore : undefined }
                                    tabIndex={ WORTH_A_LOOK_LIMIT === index ? -1 : undefined }
                                >
                                    <div className="wprm-sp-grow">{ check.text }</div>
                                    <div className="wprm-sp-worth-actions">
                                        <CheckAction check={ check } />
                                        <IconAction
                                            icon="hide"
                                            hint={ __wprm( 'Don\'t show this again' ) }
                                            label={ __wprm( 'Don\'t show this again: %check%' ).replace( '%check%', check.text ) }
                                            onClick={ () => setDismissed( check, true ) }
                                        />
                                    </div>
                                </li>
                            ) )
                        }
                    </ul>
                }
                {
                    revealed && 0 < hidden.length
                    && <ul className="wprm-sp-worth-list wprm-sp-worth-hidden" aria-label={ __wprm( 'Hidden' ) }>
                        {
                            hidden.map( ( check ) => (
                                <li key={ check.id } className="wprm-sp-worth-line">
                                    <div className="wprm-sp-grow">{ check.text }</div>
                                    <div className="wprm-sp-worth-actions">
                                        <CheckAction check={ check } />
                                        <IconAction
                                            icon="show"
                                            hint={ __wprm( 'Show this again' ) }
                                            label={ __wprm( 'Show this again: %check%' ).replace( '%check%', check.text ) }
                                            onClick={ () => setDismissed( check, false ) }
                                        />
                                    </div>
                                </li>
                            ) )
                        }
                    </ul>
                }
                { failed && <p className="wprm-sp-worth-failed" role="alert">{ __wprm( 'This could not be saved. Try again.' ) }</p> }
                {
                    ( 0 < more || 0 < hidden.length )
                    && <p className="wprm-sp-card-footer">
                        {
                            0 < more
                            && <button type="button" className="button-link" onClick={ showMore }>{ 1 === more ? __wprm( 'and 1 more' ) : __wprm( 'and %count% more' ).replace( '%count%', more ) }</button>
                        }
                        { 0 < more && 0 < hidden.length && ' · ' }
                        {
                            0 < hidden.length
                            && <>
                                { __wprm( '%count% hidden' ).replace( '%count%', hidden.length ) }
                                { ' · ' }
                                <button type="button" className="button-link" ref={ toggle } aria-expanded={ revealed } onClick={ () => setRevealed( ! revealed ) }>{ revealed ? __wprm( 'Hide' ) : __wprm( 'Show' ) }</button>
                            </>
                        }
                    </p>
                }
            </div>
        </section>
    );
};

export default WorthALook;
