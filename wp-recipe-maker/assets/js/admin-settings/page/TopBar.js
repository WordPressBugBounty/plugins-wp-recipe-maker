import React, { useEffect, useRef } from 'react';

import { __wprm } from 'Shared/Translations';

import { editionName } from '../model/chapters';
import { usePage } from './context';
import { EDITION } from './data';
import { shownSearch } from './search-shown';
import { firstResultTarget } from './SearchResults';

/**
 * The top bar: title, "Find a setting" (focused with /), "Different from defaults" and the
 * license state (section 3.1).
 */
const TopBar = ( { onToggleRail, railOpen } ) => {
    const { query, setQuery, index, navigate, built, route, settings, values } = usePage();
    const input = useRef( null );

    // "/" focuses search from anywhere that is not a field.
    useEffect( () => {
        const onKeyDown = ( event ) => {
            if ( '/' !== event.key || event.metaKey || event.ctrlKey || event.altKey ) {
                return;
            }
            const target = event.target;
            if ( target && ( target.isContentEditable || [ 'INPUT', 'TEXTAREA', 'SELECT' ].includes( target.tagName ) ) ) {
                return;
            }
            if ( document.querySelector( '.wprm-sp-dialog-overlay' ) ) {
                return;
            }
            event.preventDefault();
            input.current.focus();
            input.current.select();
        };
        document.addEventListener( 'keydown', onKeyDown );
        return () => document.removeEventListener( 'keydown', onKeyDown );
    }, [] );

    // Counts what the results show (search-shown.js), not every match.
    const count = query.trim() ? shownSearch( index, query, built, values ).count : 0;

    let license = null;
    if ( 'free' === EDITION ) {
        license = <span className="wprm-sp-license">{ __wprm( 'Free' ) }</span>;
    } else {
        const ok = 'valid' === settings.state.facts.license.status;
        license = (
            <a className="wprm-sp-license" href="#license-key" onClick={ ( e ) => {
                if ( built.chapters[ 'license-key' ] ) {
                    e.preventDefault();
                    navigate( { view: 'chapter', chapter: 'license-key' } );
                }
            } }>
                <span className={ `wprm-sp-dot wprm-sp-dot-${ ok ? 'on' : 'attention' }` } aria-hidden="true" />
                { ok ? __wprm( 'License' ) : __wprm( 'License not active' ) } · { editionName( EDITION ) }
            </a>
        );
    }

    return (
        <header className="wprm-sp-top">
            <button type="button" className="wprm-sp-rail-toggle button button-compact" aria-expanded={ railOpen } aria-controls="wprm-sp-rail" onClick={ onToggleRail }>
                <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 6h16v2H4zm0 5h16v2H4zm0 5h16v2H4z" /></svg>
                { __wprm( 'All settings' ) }
            </button>
            <h1 className="wprm-sp-title">{ __wprm( 'Settings' ) }</h1>
            <div className="wprm-sp-search" role="search">
                <svg className="wprm-sp-search-icon" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M10 3a7 7 0 0 1 5.6 11.2l5.1 5.1-1.4 1.4-5.1-5.1A7 7 0 1 1 10 3zm0 2a5 5 0 1 0 0 10 5 5 0 0 0 0-10z" /></svg>
                <label htmlFor="wprm-sp-search-input" className="screen-reader-text">{ __wprm( 'Find a setting' ) }</label>
                <input
                    ref={ input }
                    id="wprm-sp-search-input"
                    type="search"
                    autoComplete="off"
                    placeholder={ __wprm( 'Find a setting' ) }
                    value={ query }
                    aria-describedby="wprm-sp-search-count"
                    onChange={ ( e ) => setQuery( e.target.value ) }
                    onKeyDown={ ( e ) => {
                        if ( 'Escape' === e.key && query ) {
                            e.preventDefault();
                            setQuery( '' );
                        } else if ( 'ArrowDown' === e.key || ( ( 'Enter' === e.key || ( 'Tab' === e.key && ! e.shiftKey ) ) && query.trim() ) ) {
                            // Tab too: the results come before the rail while searching.
                            // Into the results: the first result shown (firstResultTarget()).
                            const first = firstResultTarget( document.querySelector( '.wprm-sp-results' ) );
                            if ( first ) {
                                e.preventDefault();
                                first.focus();
                            }
                        }
                    } }
                />
                {
                    query
                    ? <button type="button" className="wprm-sp-search-clear" aria-label={ __wprm( 'Clear search' ) } onClick={ () => {
                        setQuery( '' );
                        input.current.focus();
                    } }>×</button>
                    : <kbd aria-hidden="true">/</kbd>
                }
            </div>
            <div className="wprm-sp-top-end">
                <span id="wprm-sp-search-count" className="wprm-sp-search-count" aria-live="polite">
                    { query.trim() ? ( 1 === count ? __wprm( '1 result' ) : __wprm( '%count% results' ).replace( '%count%', count ) ) : '' }
                </span>
                {
                    ! query.trim() && 'defaults' !== route.view
                    && <a href="#defaults" className="wprm-sp-defaults-link">{ __wprm( 'Different from defaults' ) }</a>
                }
                {
                    ! query.trim() && 'defaults' === route.view
                    && <span className="wprm-sp-chip wprm-sp-chip-blue wprm-sp-defaults-chip">
                        { __wprm( 'Different from defaults' ) }
                        <button type="button" className="wprm-sp-chip-remove" aria-label={ __wprm( 'Close Different from defaults' ) } onClick={ () => navigate( { view: 'overview' } ) }>×</button>
                    </span>
                }
                <span className="wprm-sp-top-sep" aria-hidden="true">·</span>
                { license }
            </div>
        </header>
    );
};

export default TopBar;
