import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { __wprm } from 'Shared/Translations';

import { editionName } from '../model/chapters';
import { chapterLayout, hintCount, sectionVisible } from '../model/dependencies';
import { usePage } from './context';
import { ADDONS, EDITION, URLS } from './data';
import Section, { RunSummary, sectionDrawn } from './Section';
import { HintsContext, hintText } from './Hints';
import { rowDomId } from './Row';
import SettingsTools from './SettingsTools';
import Integrations from './Integrations';
import ProofButton from './ProofButton';
import LinkedText from './LinkedText';

// Chapters with this many named sections get "On this page".
const ON_THIS_PAGE_FROM = 3;

// Distance kept between the top of the window and a revealed element (admin bar and top bar).
const REVEAL_OFFSET = 140;

/**
 * Scroll to an element and give it focus without a second scroll. Controls above it can still
 * grow after the first paint (rich text editors, code editors), so for a moment the position is
 * corrected again, unless the visitor scrolls themselves.
 *
 * @param {Element} element Element.
 * @param {Object}  options { smooth }: animate, for a reveal on a page that is already shown.
 */
export const reveal = ( element, options = {} ) => {
    if ( ! element ) {
        return;
    }
    const reduced = window.matchMedia && window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches;
    const targetTop = () => Math.max( 0, element.getBoundingClientRect().top + window.scrollY - REVEAL_OFFSET );
    let wanted = targetTop();
    window.scrollTo( { top: wanted, behavior: options.smooth && ! reduced ? 'smooth' : 'auto' } );
    element.focus( { preventScroll: true } );

    if ( options.smooth ) {
        return;
    }
    [ 150, 400, 900 ].forEach( ( delay ) => window.setTimeout( () => {
        // Stop correcting once the visitor scrolled away from where this put them.
        if ( ! element.isConnected || 2 < Math.abs( window.scrollY - Math.min( wanted, document.documentElement.scrollHeight - window.innerHeight ) ) ) {
            return;
        }
        const next = targetTop();
        if ( 2 < Math.abs( next - wanted ) ) {
            wanted = next;
            window.scrollTo( { top: wanted, behavior: 'auto' } );
        }
    }, delay ) );
};

/**
 * Which section is in view: the last one whose top passed the line under the top bar.
 *
 * @param {Array} ids Section ids, in order.
 * @return {string} Id of the section in view.
 */
const useSectionInView = ( ids ) => {
    const [ current, setCurrent ] = useState( ids[0] || '' );
    const key = ids.join( '|' );
    useEffect( () => {
        if ( ! ids.length ) {
            return undefined;
        }
        let frame = 0;
        const update = () => {
            frame = 0;
            let found = ids[0];
            ids.forEach( ( id ) => {
                const element = document.getElementById( `wprm-sp-section-${ id }` );
                if ( element && element.getBoundingClientRect().top <= REVEAL_OFFSET + 24 ) {
                    found = id;
                }
            } );
            // At the very end of the page the last section counts, even when it is short.
            if ( window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2 ) {
                found = ids[ ids.length - 1 ];
            }
            setCurrent( found );
        };
        const onScroll = () => {
            if ( ! frame ) {
                frame = window.requestAnimationFrame( update );
            }
        };
        update();
        window.addEventListener( 'scroll', onScroll, { passive: true } );
        window.addEventListener( 'resize', onScroll );
        return () => {
            window.removeEventListener( 'scroll', onScroll );
            window.removeEventListener( 'resize', onScroll );
            if ( frame ) {
                window.cancelAnimationFrame( frame );
            }
        };
    }, [ key ] );
    return current;
};

/**
 * "On this page" (mockup size-b): beside the chapter on a wide screen, following the scroll and
 * marking the section in view; a select that stays at the top on smaller screens and phones.
 */
const OnThisPage = ( { chapter, named, count } ) => {
    const current = useSectionInView( named.map( ( section ) => section.id ) );
    const go = ( id ) => {
        window.location.hash = `#${ chapter.slug }/${ id }`;
    };
    return (
        <nav className="wprm-sp-on-this-page" aria-label={ __wprm( 'On this page' ) }>
            <div className="wprm-sp-toc">
                <div className="wprm-sp-toc-title" aria-hidden="true">{ __wprm( 'On this page' ) }</div>
                <ul>
                    {
                        named.map( ( section ) => (
                            <li key={ section.id } className={ current === section.id ? 'is-current' : undefined }>
                                <a href={ `#${ chapter.slug }/${ section.id }` } aria-current={ current === section.id ? 'location' : undefined }>{ section.name }</a>
                            </li>
                        ) )
                    }
                </ul>
                <p className="wprm-sp-toc-count">{ 1 === count ? __wprm( '1 setting' ) : __wprm( '%count% settings' ).replace( '%count%', count ) }</p>
            </div>
            <label className="wprm-sp-jump">
                <span className="wprm-sp-jump-label">{ __wprm( 'On this page' ) }</span>
                <select value={ current } onChange={ ( e ) => go( e.target.value ) }>
                    { named.map( ( section ) => <option key={ section.id } value={ section.id }>{ section.name }</option> ) }
                </select>
            </label>
        </nav>
    );
};

/**
 * Which waiting blocks are open. They start closed; a link to a setting inside one opens it, also
 * a group hidden under its switch; "Hide them" hides it again, also with that link still in the
 * address, until the next link there.
 *
 * @param {Object} route Current route ({ at } changes with every link followed).
 * @return {Object} { isOpen( key, containsTarget ), set( keys, open ) }
 */
const useFolds = ( route ) => {
    const [ opened, setOpened ] = useState( {} );
    const isOpen = useCallback( ( key, containsTarget ) => {
        const choice = opened[ key ];
        if ( choice && ( ! containsTarget || choice.at === route.at ) ) {
            return choice.open;
        }
        return containsTarget;
    }, [ opened, route.at ] );
    const set = useCallback( ( keys, open ) => {
        setOpened( ( current ) => {
            const next = { ...current };
            keys.forEach( ( key ) => {
                next[ key ] = { open, at: route.at };
            } );
            return next;
        } );
    }, [ route.at ] );
    return useMemo( () => ( { isOpen, set } ), [ isOpen, set ] );
};

/**
 * Settings that appear or hide when a switch above them changes (option A): focus stays where it
 * was, and a polite live region says it once. Rows are keyed by setting, so the switch normally
 * keeps focus by itself; if a change of layout still drops it, it goes back to the same control.
 *
 * @param {Object} chapter Built chapter.
 * @param {Object} hints   From chapterLayout().hints.
 * @param {Object}   details     Settings by id.
 * @param {Function} isOpenBlock Whether a hidden block (by id) is drawn open already.
 * @return {Object} { announcement, onFocus }
 */
const useHintChanges = ( chapter, hints, details, isOpenBlock = () => false ) => {
    const [ announcement, setAnnouncement ] = useState( { text: '', at: 0 } );
    const previous = useRef( { chapter: '', hints: {} } );
    const lastFocused = useRef( '' );
    const now = {};
    // Without the settings a link already opened in place: those do not appear on a flip.
    Object.keys( hints ).forEach( ( id ) => hints[ id ].forEach( ( hint ) => {
        const counted = hintCount( hint, isOpenBlock );
        if ( counted ) {
            now[ `${ id }|${ hint.key }` ] = { id, hint, counted };
        }
    } ) );
    const signature = Object.keys( now ).map( ( key ) => `${ key }:${ now[ key ].counted.count }` ).sort().join( ',' );

    useLayoutEffect( () => {
        const before = previous.current;
        previous.current = { chapter: chapter.slug, hints: now };
        if ( before.chapter !== chapter.slug ) {
            return;
        }
        // Back to the control that had focus, if the change of layout took it away.
        const active = document.activeElement;
        if ( ( ! active || active === document.body ) && lastFocused.current ) {
            const element = document.getElementById( lastFocused.current );
            if ( element ) {
                element.focus( { preventScroll: true } );
            }
        }
        // Said for the switch that was just changed here, the one with focus.
        const changedHere = ( id ) => {
            const row = document.getElementById( rowDomId( id ) );
            return !! row && row.contains( document.activeElement );
        };
        const shown = Object.keys( before.hints ).filter( ( key ) => ! now[ key ] && changedHere( before.hints[ key ].id ) );
        const hidden = Object.keys( now ).filter( ( key ) => ! before.hints[ key ] && changedHere( now[ key ].id ) );
        if ( ! shown.length && ! hidden.length ) {
            return;
        }
        const texts = [];
        shown.forEach( ( key ) => {
            const count = before.hints[ key ].counted.count;
            texts.push( 1 === count ? __wprm( '1 more setting is shown.' ) : __wprm( '%count% more settings are shown.' ).replace( '%count%', count ) );
        } );
        hidden.forEach( ( key ) => {
            const { id, hint, counted } = now[ key ];
            texts.push( hintText( { ...hint, ...counted }, details[ id ] ) );
        } );
        setAnnouncement( ( current ) => ( { text: texts.join( ' ' ), at: current.at + 1 } ) );
    }, [ signature, chapter.slug ] );

    const onFocus = ( e ) => {
        if ( e.target && e.target.id ) {
            lastFocused.current = e.target.id;
        }
    };
    return { announcement, onFocus };
};

/**
 * One chapter (section 3.2): breadcrumb, name, one sentence, Documentation, "On this page" for
 * long chapters, its sections. No tabs.
 *
 * @param {Object} props
 * @param {Object} props.chapter Built chapter.
 */
const Chapter = ( { chapter } ) => {
    const { route, values, built, details, takeSearchReturn } = usePage();
    const heading = useRef( null );
    const folds = useFolds( route );
    const shown = useRef( false );

    // A link to a setting or section scrolls there; otherwise the chapter's name gets focus.
    useEffect( () => {
        // Back from a search: where the chapter was.
        const returnTo = shown.current ? false : takeSearchReturn( route );
        if ( false !== returnTo ) {
            window.scrollTo( 0, returnTo );
            shown.current = true;
            return;
        }
        let element = null;
        if ( route.setting ) {
            element = document.getElementById( rowDomId( route.setting ) );
        } else if ( route.section ) {
            element = document.getElementById( `wprm-sp-section-${ route.section }` );
        }
        if ( element ) {
            // Animated when the chapter was already on screen; straight there when it just opened.
            reveal( element, { smooth: shown.current } );
        } else {
            window.scrollTo( 0, 0 );
            if ( heading.current ) {
                heading.current.focus( { preventScroll: true } );
            }
        }
        shown.current = true;
    }, [ route.chapter, route.setting, route.section, route.at ] );

    const headingName = chapter.heading;
    const sections = chapter.sections.filter( ( section ) => sectionVisible( section, values ) );
    // One intro: the description of an unnamed first section (a shortcode hint) joins the chapter's.
    const lead = sections.length && ! sections[0].name && sections[0].description ? sections[0] : null;
    const upgrade = ! chapter.available;
    const layout = chapterLayout( sections, values, ADDONS, built.gates, { target: route.setting } );
    // A block is open when its fold says so; a link to a setting in it opens it, and so does a
    // link to its section (an old group link, "Open chapter" from search).
    const linkedSection = route.section && ! route.setting ? layout.items.find( ( { section } ) => section.id === route.section ) : null;
    const linkedBlocks = new Set( linkedSection ? [ `run:${ route.section }` ].concat( linkedSection.blocks.map( ( block ) => block.id ) ) : [] );
    const isOpen = ( block ) => folds.isOpen( block.id, linkedBlocks.has( block.id ) || block.rows.some( ( { row } ) => row.id === route.setting ) );
    const drawn = layout.items.filter( ( { section, blocks } ) => sectionDrawn( section, blocks, isOpen ) );
    // "On this page" lists only what is drawn.
    const named = drawn.map( ( { section } ) => section ).filter( ( section ) => section.name );
    // The settings on the page: rows, and the ones behind a "View N settings" line; not the ones
    // that only appear after a switch is flipped.
    const settingTotal = drawn.reduce( ( sum, { blocks } ) => sum + blocks
        .filter( ( block ) => 'hidden' !== block.type || isOpen( block ) )
        .reduce( ( count, block ) => count + block.rows.filter( ( { row } ) => 'setting' === row.kind ).length, 0 ), 0 );
    const withToc = ON_THIS_PAGE_FROM <= named.length;

    // The hints under switches, without the groups a link opened in place.
    const openHidden = new Set( layout.items.flatMap( ( { blocks } ) => blocks.filter( ( block ) => 'hidden' === block.type && isOpen( block ) ).map( ( block ) => block.id ) ) );
    const hints = {};
    Object.keys( layout.hints ).forEach( ( id ) => {
        const list = layout.hints[ id ].map( ( hint ) => {
            const counted = hintCount( hint, ( blockId ) => openHidden.has( blockId ) );
            return counted ? { key: hint.key, dependency: hint.dependency, ...counted } : null;
        } ).filter( Boolean );
        if ( list.length ) {
            hints[ id ] = list;
        }
    } );
    const { announcement, onFocus } = useHintChanges( chapter, layout.hints, details, ( blockId ) => openHidden.has( blockId ) );

    return (
        <article className={ `wprm-sp-chapter wprm-sp-chapter-${ chapter.slug }${ upgrade ? ' is-upgrade' : '' }${ withToc ? ' has-toc' : '' }` } aria-labelledby="wprm-sp-chapter-title" onFocus={ onFocus }>
            <nav className="wprm-sp-breadcrumb" aria-label={ __wprm( 'Breadcrumb' ) }>
                <a href="#overview">{ __wprm( 'Settings' ) }</a>
                <span aria-hidden="true"> › </span>
                <span>{ upgrade ? __wprm( 'With an upgrade' ) : headingName }</span>
            </nav>
            <div className="wprm-sp-chapter-head">
                <h2 id="wprm-sp-chapter-title" ref={ heading } tabIndex={ -1 }>{ chapter.name }</h2>
                {
                    chapter.documentation
                    && <a className="wprm-sp-doc-link" href={ chapter.documentation } target="_blank" rel="noopener noreferrer">{ __wprm( 'Documentation' ) }</a>
                }
            </div>
            {
                ( chapter.description || lead )
                && <p className="wprm-sp-chapter-description">
                    <LinkedText text={ [ chapter.description, lead ? lead.description : '' ].filter( Boolean ).join( ' ' ) } section={ lead } />
                    {
                        lead && lead.documentation
                        && <> <a href={ lead.documentation } target="_blank" rel="noopener noreferrer">{ __wprm( 'Learn more' ) }</a></>
                    }
                </p>
            }
            {
                upgrade
                && <div className="wprm-sp-upgrade-note">
                    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M17 10V8A5 5 0 0 0 7 8v2H5v11h14V10zm-8-2a3 3 0 0 1 6 0v2H9z" /></svg>
                    <p>
                        {
                            'free' === EDITION
                            ? __wprm( 'Part of %edition%. You see what it can do; the settings work once it is active.' ).replace( '%edition%', editionName( chapter.required ) )
                            : __wprm( 'Part of %edition%, a higher edition than yours. You see what it can do; the settings work once it is active.' ).replace( '%edition%', editionName( chapter.required ) )
                        }
                    </p>
                    { URLS.editions && <a href={ URLS.editions } target="_blank" rel="noopener noreferrer">{ __wprm( 'Compare editions' ) }</a> }
                </div>
            }
            { withToc && <OnThisPage chapter={ chapter } named={ named } count={ settingTotal } /> }
            { 'print-version' === chapter.slug && chapter.available && <ProofButton /> }
            { 'settings-tools' === chapter.slug && <SettingsTools /> }
            { 'integrations' === chapter.slug && <Integrations /> }
            <HintsContext.Provider value={ hints }>
                {
                    layout.items.map( ( { section, blocks, run } ) => {
                        const runKeys = run ? run.sections.map( ( runSection ) => `run:${ runSection.id }` ) : [];
                        const runOpen = run && run.sections.every( ( runSection ) => folds.isOpen( `run:${ runSection.id }`, runSection.rows.some( ( row ) => row.id === route.setting ) ) );
                        return (
                            <React.Fragment key={ section.id }>
                                { run && 0 === run.index && <RunSummary run={ run } open={ runOpen } onToggle={ () => folds.set( runKeys, ! runOpen ) } /> }
                                <Section section={ section } chapter={ chapter } blocks={ blocks } run={ run } folds={ folds } isOpen={ isOpen } introShown={ section === lead } />
                            </React.Fragment>
                        );
                    } )
                }
            </HintsContext.Provider>
            <p className="screen-reader-text" aria-live="polite">{ announcement.text && <span key={ announcement.at }>{ announcement.text }</span> }</p>
            {
                ! sections.length && 'settings-tools' !== chapter.slug
                && <p className="wprm-sp-muted">{ __wprm( 'Nothing to set here with the current template mode.' ) }</p>
            }
        </article>
    );
};

export default Chapter;
