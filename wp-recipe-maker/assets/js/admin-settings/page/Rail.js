import React, { useEffect, useRef, useState } from 'react';

import Tooltip from 'Shared/Tooltip';
import { __wprm } from 'Shared/Translations';

import { editionName } from '../model/chapters';
import Api from './api';
import { usePage } from './context';
import { EDITION, PREFERENCES } from './data';
import Dot, { dotText } from './Dot';

// Whether "With an upgrade" is folded is stored per user (user meta), so it follows them.
const readFolded = () => !! PREFERENCES.upgrade_folded;

const focusables = ( element ) => Array.from( element.querySelectorAll( 'a[href], button:not([disabled]), select, input, [tabindex="0"]' ) )
    .filter( ( item ) => ! item.closest( '[hidden]' ) && null !== item.offsetParent );

const focusToggle = () => {
    const toggle = document.querySelector( '.wprm-sp-rail-toggle' );
    if ( toggle ) {
        toggle.focus();
    }
};

/**
 * Whether an element has keyboard focus (not focus from a click).
 *
 * @param {Element} element Element.
 * @return {boolean}
 */
const keyboardFocus = ( element ) => {
    try {
        return element.matches( ':focus-visible' );
    } catch ( e ) {
        return true;
    }
};

/**
 * The marker of a chapter in the rail, in one column: its state dot, or the number of unsaved
 * changes in its place (the state is then in the tooltip and the screen reader text). The
 * meaning shows in a tooltip on hover of the marker and on keyboard focus of the rail item.
 *
 * @param {Object}  props
 * @param {string}  props.state   on, off, attention or false.
 * @param {number}  props.count   Unsaved changes in the chapter.
 * @param {boolean} props.focused The rail item has keyboard focus.
 */
const RailMarker = ( { state, count, focused } ) => {
    const [ hover, setHover ] = useState( false );
    // Escape hides the tooltip while the pointer is still on the marker.
    useEffect( () => {
        if ( ! hover ) {
            return undefined;
        }
        const onKeyDown = ( event ) => {
            if ( 'Escape' === event.key ) {
                setHover( false );
            }
        };
        document.addEventListener( 'keydown', onKeyDown );
        return () => document.removeEventListener( 'keydown', onKeyDown );
    }, [ hover ] );
    if ( ! state && ! count ) {
        return null;
    }
    const dot = dotText( state );
    const countText = 1 === count ? __wprm( '1 unsaved change' ) : __wprm( '%count% unsaved changes' ).replace( '%count%', count );
    const hint = count ? [ countText, dot.saved ].filter( Boolean ).join( ' · ' ) : dot.hint;
    return (
        <Tooltip content={ hint } visible={ hover || focused } placement="right">
            <span className="wprm-sp-rail-marker" onMouseEnter={ () => setHover( true ) } onMouseLeave={ () => setHover( false ) }>
                {
                    count
                        ? <span className="wprm-sp-rail-edited">
                            <span aria-hidden="true">{ count }</span>
                            <span className="screen-reader-text">{ countText }{ dot.label ? `, ${ dot.label }` : '' }</span>
                        </span>
                        : <Dot state={ state } />
                }
            </span>
        </Tooltip>
    );
};

/**
 * One chapter in the rail: its name and its marker (or the edition tag in "With an upgrade").
 */
const RailLink = ( { chapter, current, count, state, extra, onClick } ) => {
    const [ focused, setFocused ] = useState( false );
    return (
        <li>
            <a
                href={ `#${ chapter.slug }` }
                className="wprm-sp-rail-link"
                aria-current={ current ? 'page' : undefined }
                onClick={ onClick }
                onFocus={ ( event ) => setFocused( keyboardFocus( event.currentTarget ) ) }
                onBlur={ () => setFocused( false ) }
                onKeyDown={ ( event ) => {
                    if ( 'Escape' === event.key ) {
                        setFocused( false );
                    }
                } }
            >
                <span className="wprm-sp-rail-name">{ chapter.name }</span>
                { extra || <RailMarker state={ state } count={ count } focused={ focused } /> }
            </a>
        </li>
    );
};

/**
 * The rail: Overview, every chapter under its heading, Add-ons and "With an upgrade", which
 * folds away (sections 3.1 and 3.6, picks 2B and 4C). It scrolls by itself.
 */
const Rail = ( { open = false, onClose } ) => {
    const { built, route, chapterState, edits, query, settings } = usePage();
    const licenseAttention = 'free' !== EDITION && 'valid' !== settings.state.facts.license.status && built.chapters[ 'license-key' ];
    // Unsaved changes per chapter, for the amber count next to its name.
    const editCounts = {};
    Object.keys( edits ).forEach( ( id ) => {
        const slug = built.settingIndex[ id ] ? built.settingIndex[ id ].chapter : false;
        if ( slug ) {
            editCounts[ slug ] = ( editCounts[ slug ] || 0 ) + 1;
        }
    } );
    const [ folded, setFolded ] = useState( readFolded );
    const [ foldNotStored, setFoldNotStored ] = useState( false );
    // The fold preference is written once per settled choice: rapid clicks become one write, a
    // choice made during a write follows it, and a write that fails puts the fold back.
    const fold = useRef( { desired: readFolded(), stored: readFolded(), writing: false, timer: null } );
    const rail = useRef( null );
    const current = 'chapter' === route.view && ! query.trim() ? route.chapter : false;

    // A fade at the bottom while more chapters are below the fold (macOS hides scroll bars).
    const [ more, setMore ] = useState( false );
    useEffect( () => {
        const element = rail.current;
        if ( ! element ) {
            return undefined;
        }
        const check = () => setMore( element.scrollTop + element.clientHeight < element.scrollHeight - 4 );
        check();
        element.addEventListener( 'scroll', check, { passive: true } );
        window.addEventListener( 'resize', check );
        return () => {
            element.removeEventListener( 'scroll', check );
            window.removeEventListener( 'resize', check );
        };
    }, [ folded ] );

    // Keep the current chapter in view in the rail.
    useEffect( () => {
        const link = rail.current && rail.current.querySelector( '[aria-current="page"]' );
        if ( link && link.scrollIntoView ) {
            const box = rail.current.getBoundingClientRect();
            const item = link.getBoundingClientRect();
            if ( item.top < box.top || item.bottom > box.bottom ) {
                link.scrollIntoView( { block: 'nearest' } );
            }
        }
    }, [ current ] );

    // On a phone the rail opens over the page: focus goes in and stays in (Tab wraps), Escape or
    // Close closes it and focus goes back to the button that opened it.
    useEffect( () => {
        if ( ! open ) {
            return undefined;
        }
        const target = rail.current && ( rail.current.querySelector( '[aria-current="page"]' ) || rail.current.querySelector( 'a, button' ) );
        if ( target ) {
            target.focus();
        }
        const onKeyDown = ( event ) => {
            if ( 'Escape' === event.key ) {
                event.preventDefault();
                onClose();
                focusToggle();
                return;
            }
            if ( 'Tab' === event.key && rail.current ) {
                const items = focusables( rail.current );
                if ( ! items.length ) {
                    return;
                }
                const first = items[0];
                const last = items[ items.length - 1 ];
                const inside = rail.current.contains( document.activeElement );
                if ( event.shiftKey && ( document.activeElement === first || ! inside ) ) {
                    event.preventDefault();
                    last.focus();
                } else if ( ! event.shiftKey && ( document.activeElement === last || ! inside ) ) {
                    event.preventDefault();
                    first.focus();
                }
            }
        };
        document.addEventListener( 'keydown', onKeyDown );
        return () => document.removeEventListener( 'keydown', onKeyDown );
    }, [ open ] );

    const closeToButton = () => {
        onClose();
        focusToggle();
    };

    const storeFold = () => {
        const current = fold.current;
        current.timer = null;
        if ( current.writing || current.desired === current.stored ) {
            return;
        }
        current.writing = true;
        Api.preferences( { upgrade_folded: current.desired } ).then( ( result ) => {
            current.writing = false;
            if ( result && result.preferences ) {
                current.stored = !! result.preferences.upgrade_folded;
                PREFERENCES.upgrade_folded = current.stored;
                // A newer choice made while this one was on its way.
                storeFold();
                return;
            }
            // Not stored: show what is stored, and say so quietly.
            current.desired = current.stored;
            setFolded( current.stored );
            setFoldNotStored( true );
        } );
    };

    useEffect( () => () => window.clearTimeout( fold.current.timer ), [] );

    const toggleFold = () => {
        const next = ! folded;
        setFolded( next );
        setFoldNotStored( false );
        fold.current.desired = next;
        window.clearTimeout( fold.current.timer );
        fold.current.timer = window.setTimeout( storeFold, 400 );
    };

    const link = ( chapter, extra = null ) => (
        <RailLink
            key={ chapter.slug }
            chapter={ chapter }
            current={ current === chapter.slug }
            count={ editCounts[ chapter.slug ] || 0 }
            state={ extra ? false : chapterState( chapter ) }
            extra={ extra }
            onClick={ onClose }
        />
    );

    return (
        <nav className={ `wprm-sp-rail${ more ? ' has-more' : '' }` } id="wprm-sp-rail" ref={ rail } aria-label={ __wprm( 'Settings chapters' ) }>
            <div className="wprm-sp-rail-phone-head">
                <span>{ __wprm( 'All settings' ) }</span>
                <button type="button" className="wprm-sp-icon-button" aria-label={ __wprm( 'Close' ) } onClick={ closeToButton }>
                    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m12 13.06 5.47 5.47 1.06-1.06L13.06 12l5.47-5.47-1.06-1.06L12 10.94 6.53 5.47 5.47 6.53 10.94 12l-5.47 5.47 1.06 1.06z" /></svg>
                </button>
            </div>
            <ul className="wprm-sp-rail-list">
                <li>
                    <a href="#overview" className="wprm-sp-rail-link wprm-sp-rail-overview" aria-current={ 'overview' === route.view && ! query.trim() ? 'page' : undefined } onClick={ onClose }>
                        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="2" d="M4 11 12 4l8 7v9h-5v-6H9v6H4z" /></svg>
                        { __wprm( 'Overview' ) }
                    </a>
                </li>
                {/* What the top bar no longer has room for on a small screen. */}
                <li className="wprm-sp-rail-small-only">
                    <a href="#defaults" className="wprm-sp-rail-link" aria-current={ 'defaults' === route.view && ! query.trim() ? 'page' : undefined } onClick={ onClose }>
                        <span className="wprm-sp-rail-name">{ __wprm( 'Different from defaults' ) }</span>
                    </a>
                </li>
                {
                    licenseAttention
                    && <li className="wprm-sp-rail-phone-only">
                        <a href="#license-key" className="wprm-sp-rail-link" onClick={ onClose }>
                            <span className="wprm-sp-rail-name">{ __wprm( 'License not active' ) } · { editionName( EDITION ) }</span>
                            <span className="wprm-sp-dot wprm-sp-dot-attention" aria-hidden="true" />
                        </a>
                    </li>
                }
            </ul>
            {
                built.headings.map( ( heading ) => (
                    <div className="wprm-sp-rail-group" key={ heading.id }>
                        <h2 className="wprm-sp-rail-heading" id={ `wprm-sp-rail-${ heading.id }` }>{ heading.name }</h2>
                        <ul className="wprm-sp-rail-list" aria-labelledby={ `wprm-sp-rail-${ heading.id }` }>
                            { heading.chapters.map( ( chapter ) => link( chapter ) ) }
                        </ul>
                    </div>
                ) )
            }
            {
                0 < built.addOns.length
                && <div className="wprm-sp-rail-group">
                    <h2 className="wprm-sp-rail-heading" id="wprm-sp-rail-addons">{ __wprm( 'Add-ons' ) }</h2>
                    <ul className="wprm-sp-rail-list" aria-labelledby="wprm-sp-rail-addons">
                        { built.addOns.map( ( chapter ) => link( chapter ) ) }
                    </ul>
                </div>
            }
            {
                0 < built.upgrade.length
                && <div className="wprm-sp-rail-group wprm-sp-rail-upgrade">
                    <h2 className="wprm-sp-rail-heading">
                        <button type="button" className="wprm-sp-rail-fold" aria-expanded={ ! folded } aria-controls="wprm-sp-rail-upgrade-list" onClick={ toggleFold }>
                            <span>{ __wprm( 'With an upgrade' ) }</span>
                            <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true" className="wprm-sp-rail-fold-icon"><path fill="currentColor" d="m7 9 5 5 5-5z" /></svg>
                        </button>
                    </h2>
                    { foldNotStored && <p className="wprm-sp-rail-note" role="status">{ __wprm( 'This choice could not be remembered, so it is back as it was.' ) }</p> }
                    <ul className="wprm-sp-rail-list" id="wprm-sp-rail-upgrade-list" hidden={ folded }>
                        { built.upgrade.map( ( chapter ) => link( chapter, <span className="wprm-sp-tag wprm-sp-tag-quiet">{ editionName( chapter.required ) }</span> ) ) }
                    </ul>
                </div>
            }
        </nav>
    );
};

export default Rail;
