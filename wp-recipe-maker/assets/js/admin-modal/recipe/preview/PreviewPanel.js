import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

import '../../../../css/admin/modal/recipe/preview.scss';
import { __wprm } from 'Shared/Translations';
import Api from 'Shared/Api';
import Tooltip from 'Shared/Tooltip';
import { getModalStorage } from '../../config/storage';
import { outgoingJSON } from '../editing/outgoing';
import { previewUrl, refreshDelay } from './refresh';
import { getFocusable, useLayer } from '../shell/layers';
import PanelCloseButton from '../shell/PanelCloseButton';

const MAX_AUTO_BYTES = 1024 * 1024;
const FRAME_TIMEOUT = 15000;
const CARD = '.wprm-recipe-container, .wprm-recipe';

// The nonce the REST API takes, which the preview page also accepts for a posted recipe.
const restNonce = () => ( 'object' === typeof window.wpApiSettings && window.wpApiSettings.nonce ) || wprm_admin.api_nonce;

// Line icons on a 16px grid, drawn in the text colour.
const icon = ( children ) => (
    <svg className="wprm-recipe-preview-icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false"
        fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">{ children }</svg>
);
const refreshIcon = icon( <><path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9" /><path d="M13.5 2v3h-3" /></> );
const newTabIcon = icon( <><path d="M9.5 2.5h4v4" /><path d="M13.5 2.5 7.5 8.5" /><path d="M12 9.5v3a1 1 0 0 1-1 1H3.5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3" /></> );
const widenIcon = icon( <><path d="M2.5 6V2.5H6" /><path d="M10 2.5h3.5V6" /><path d="M13.5 10v3.5H10" /><path d="M6 13.5H2.5V10" /></> );
const narrowIcon = icon( <><path d="M6 2.5V6H2.5" /><path d="M13.5 6H10V2.5" /><path d="M10 13.5V10h3.5" /><path d="M2.5 10H6v3.5" /></> );
const desktopIcon = icon( <><rect x="1.5" y="2.5" width="13" height="8.5" rx="1" /><path d="M5.5 13.5h5" /><path d="M8 11v2.5" /></> );
const phoneIcon = icon( <><rect x="4.5" y="1.5" width="7" height="13" rx="1.5" /><path d="M7.25 12.25h1.5" /></> );

/**
 * Only mounted while visible: serial refreshes, latest snapshot wins.
 *
 * Header: the title and whether the preview is catching up, then Refresh, Open in new tab
 * and, on wide screens, Full width, then Close. Under it what to show (card or page) and at
 * which width. A footer holds problems and the automatic refresh switch.
 *
 * A refresh loads into a hidden frame and is swapped in when it has loaded, at the place the
 * user was, so the preview never goes blank. The first refresh stores the recipe through the
 * REST API and loads the page; later ones post the recipe to that page, which stores and
 * renders it in one request. When posting fails, refreshes go back to the two steps.
 *
 * @param {Object}   props
 * @param {Object}   props.recipe       Recipe in the editor.
 * @param {boolean}  props.pendingEdits A field has text it hasn't passed on to the recipe yet.
 * @param {boolean}  props.overlay      Covers the editor (smaller screens and phones).
 * @param {boolean}  props.canWiden     Docked beside the editor, so it can cover it instead.
 * @param {Function} props.onClose      Close the preview.
 */
export default function PreviewPanel( props ) {
    const panel = useRef( null );
    const frames = [ useRef( null ), useRef( null ) ];
    const back = useRef( null );
    const latest = useRef( props );
    latest.current = props;
    const alive = useRef( true );
    const request = useRef( null );
    const flight = useRef( null );
    const pending = useRef( false );
    const timer = useRef( null );
    const frameTimer = useRef( null );
    const frameKeys = useRef( null );
    const renderTime = useRef( 0 );
    const baseUrl = useRef( null );
    const postFailed = useRef( false );
    const scroll = useRef( { card: { x: 0, y: 0 }, page: null } );
    const [ mode, setMode ] = useState( 'card' );
    const modeRef = useRef( mode );
    modeRef.current = mode;
    const [ device, setDevice ] = useState( 'desktop' );
    const [ automatic, setAutomatic ] = useState( true );
    const autoRef = useRef( automatic );
    autoRef.current = automatic;
    const [ large, setLarge ] = useState( false );
    const [ busy, setBusy ] = useState( false );
    const [ error, setError ] = useState( false );
    const [ fallback, setFallback ] = useState( false );
    const [ navigation, setNavigation ] = useState( null );
    // The frame on screen, and what it shows.
    const [ shown, setShownState ] = useState( null );
    const shownRef = useRef( null );
    const [ shownRecipe, setShownRecipe ] = useState( null );
    const [ shownMode, setShownMode ] = useState( null );
    const shownModeRef = useRef( null );
    const refreshRef = useRef( null );
    const swap = useRef( null );
    // Full width covers the editor's rail and fields, for a closer look at a wide card. It is
    // remembered, as someone who prefers it will want it every time.
    const [ wideChoice, setWideChoice ] = useState( () => true === getModalStorage().get( 'preview-wide', false ) );
    const wide = props.canWiden && wideChoice;
    const covering = props.overlay || wide;
    const toggleWide = () => {
        const next = ! wideChoice;
        setWideChoice( next );
        getModalStorage().set( 'preview-wide', next );
    };
    const frameName = `wprm-recipe-preview-${ props.session.id }`;

    useLayer( panel, { onDismiss: props.onClose, trapFocus: covering, blocksShortcuts: covering, initialFocus: '.wprm-recipe-preview-close' } );

    const setShown = ( slot ) => {
        shownRef.current = slot;
        setShownState( slot );
    };
    const shownFrame = () => ( null === shownRef.current ? null : frames[ shownRef.current ].current );
    const readScroll = ( frameEl ) => {
        try {
            const win = frameEl && frameEl.contentWindow;
            if ( win && frameEl.contentDocument && frameEl.contentDocument.querySelector( CARD ) ) {
                return { x: win.scrollX, y: win.scrollY };
            }
        } catch ( error ) { /* A blocked or cross-domain frame has no readable scroll position. */ }
        return null;
    };

    const schedule = ( wait ) => {
        clearTimeout( timer.current );
        timer.current = setTimeout( () => refreshRef.current(), wait );
    };

    const finish = ( generation, blocked = false ) => {
        const current = flight.current;
        if ( ! alive.current || ! current || current.generation !== generation ) { return; }
        clearTimeout( frameTimer.current );
        flight.current = null;
        setBusy( false );
        if ( blocked ) {
            pending.current = false;
            setFallback( true );
            setAutomatic( false );
            setNavigation( { url: current.url } );
            // The explicit link remains available when popup protection blocks this.
            window.open( current.url, '_blank', 'noopener' );
            return;
        }
        renderTime.current = performance.now() - current.started;
        // A refresh that loaded proves the site can show it here, after an earlier failure too.
        setFallback( false );
        setShownRecipe( current.snapshot );
        setShownMode( current.mode );
        shownModeRef.current = current.mode;
        setNavigation( { url: current.url } );
        const forced = 'manual' === pending.current;
        if ( pending.current && ( autoRef.current || forced ) ) {
            schedule( forced ? 0 : refreshDelay( renderTime.current ) );
        }
        pending.current = false;
    };

    // A refresh that didn't show the recipe. A posted one is tried again in two steps, as some
    // sites don't accept posts to their pages. When a preview is on screen already it stays,
    // with a message; only a first page that can't show here falls back to a new tab.
    const failed = ( current ) => {
        if ( ! alive.current || flight.current !== current ) { return; }
        clearTimeout( frameTimer.current );
        if ( 'post' === current.via ) {
            postFailed.current = true;
            flight.current = null;
            refreshRef.current();
            return;
        }
        if ( null !== shownRef.current && current.slot !== shownRef.current ) {
            flight.current = null;
            pending.current = false;
            frames[ current.slot ].current.src = 'about:blank';
            setBusy( false );
            setError( true );
            return;
        }
        finish( current.generation, true );
    };

    const load = ( current, json ) => {
        const frameEl = frames[ current.slot ].current;
        if ( null === shownRef.current ) {
            // Nothing to keep on screen yet: show the first page while it loads.
            current.firstVisible = true;
            setShown( current.slot );
        }
        frameTimer.current = setTimeout( () => failed( current ), FRAME_TIMEOUT );
        if ( 'post' === current.via ) {
            const form = document.createElement( 'form' );
            form.method = 'post';
            form.action = current.url;
            form.target = frameEl.name;
            form.style.display = 'none';
            [
                [ 'wprm_preview_recipe', json ],
                [ 'wprm_preview_nonce', restNonce() ],
                [ 'wprm_preview_session', latest.current.session.id ],
            ].forEach( ( [ name, value ] ) => {
                const input = document.createElement( 'input' );
                input.type = 'hidden';
                input.name = name;
                input.value = value;
                form.appendChild( input );
            } );
            panel.current.appendChild( form );
            form.submit();
            form.remove();
        } else {
            frameEl.src = current.url;
        }
    };

    refreshRef.current = async () => {
        if ( flight.current ) {
            if ( 'manual' !== pending.current ) { pending.current = true; }
            return;
        }
        clearTimeout( timer.current );
        setError( false );
        setBusy( true );
        const generation = ++latest.current.session.generation;
        const slot = null === shownRef.current ? 0 : 1 - shownRef.current;
        const current = { generation, slot, started: performance.now(), mode: modeRef.current, url: null, via: null, snapshot: null };
        flight.current = current;
        request.current = new AbortController();
        try {
            await latest.current.applyPendingEdits( { commitDrafts: false } );
            if ( ! alive.current ) { return; }
            current.snapshot = latest.current.recipe;
            const json = outgoingJSON( current.snapshot );
            const tooLarge = new TextEncoder().encode( json ).length > MAX_AUTO_BYTES;
            setLarge( tooLarge );
            if ( tooLarge ) { setAutomatic( false ); autoRef.current = false; }
            if ( baseUrl.current && ! postFailed.current ) {
                current.via = 'post';
                current.url = previewUrl( baseUrl.current, generation, current.mode );
                load( current, json );
                return;
            }
            const prepared = await Api.utilities.previewRecipe( json, {
                session: latest.current.session.id, generation, signal: request.current.signal, silent: true,
            } );
            if ( ! alive.current ) { return; }
            if ( ! prepared || 'string' !== typeof prepared ) { throw new Error( 'No preview URL' ); }
            const url = new URL( prepared, window.location.href );
            if ( ! [ 'http:', 'https:' ].includes( url.protocol ) ) { throw new Error( 'Invalid preview URL' ); }
            current.via = 'get';
            current.url = previewUrl( url.href, generation, current.mode );
            if ( url.origin !== window.location.origin ) {
                finish( generation, true );
                return;
            }
            baseUrl.current = url.href;
            setFallback( false );
            load( current );
        } catch ( error ) {
            if ( alive.current && flight.current === current ) {
                clearTimeout( frameTimer.current );
                flight.current = null;
                setBusy( false );
                setError( true );
            }
        }
    };

    // The first read is immediate. Closing cancels timers, requests and frame callbacks.
    useEffect( () => {
        refreshRef.current();
        return () => {
            alive.current = false;
            clearTimeout( timer.current );
            clearTimeout( frameTimer.current );
            if ( request.current ) { request.current.abort(); }
            if ( frameKeys.current ) { frameKeys.current(); }
        };
    }, [] );

    const firstChange = useRef( true );
    const previousMode = useRef( mode );
    useEffect( () => {
        if ( firstChange.current ) { firstChange.current = false; return undefined; }
        clearTimeout( timer.current );
        const modeChanged = previousMode.current !== mode;
        previousMode.current = mode;
        if ( modeChanged ) {
            // A mode switch is explicit even if automatic refresh is disabled.
            if ( flight.current ) { pending.current = 'manual'; }
            else { refreshRef.current(); }
        } else if ( automatic && ( props.recipe !== shownRecipe || mode !== shownMode || flight.current ) ) {
            schedule( refreshDelay( renderTime.current ) );
        }
        return () => clearTimeout( timer.current );
    }, [ props.recipe, mode, automatic ] );

    const listenForKeys = ( doc ) => {
        if ( frameKeys.current ) { frameKeys.current(); }
        const keydown = ( event ) => {
            if ( ( event.metaKey || event.ctrlKey ) && ! event.altKey && 's' === event.key.toLowerCase() ) {
                if ( latest.current.onEditorKeyDown ) { latest.current.onEditorKeyDown( event ); }
                event.preventDefault();
            }
            if ( 'Escape' === event.key ) {
                event.preventDefault();
                latest.current.onClose();
            }
        };
        doc.addEventListener( 'keydown', keydown );
        frameKeys.current = () => {
            try { doc.removeEventListener( 'keydown', keydown ); } catch ( error ) { /* Gone with its frame. */ }
        };
    };

    const onFrameLoad = ( slot ) => {
        const current = flight.current;
        if ( ! alive.current || ! current || current.slot !== slot || ! current.url ) { return; }
        const frameEl = frames[ slot ].current;
        try {
            const doc = frameEl.contentDocument;
            // A cleared frame, or the empty page a frame starts with.
            if ( doc && 'about:blank' === doc.location.href ) { return; }
            // A late page of an earlier refresh isn't this one.
            if ( doc && `${ current.generation }` !== new URL( doc.location.href ).searchParams.get( 'wprm-preview-generation' ) ) { return; }
            const card = doc && doc.querySelector( CARD );
            if ( ! card ) { failed( current ); return; }
            const win = frameEl.contentWindow;
            const previous = shownRef.current !== slot ? shownFrame() : null;
            const previousPosition = previous ? readScroll( previous ) : null;
            if ( previousPosition && shownModeRef.current ) {
                scroll.current[ shownModeRef.current ] = previousPosition;
            }
            const position = scroll.current[ current.mode ];
            // A first page shows while it loads: keep where the user scrolled it to.
            const scrolledAlready = current.firstVisible && ( 0 !== win.scrollX || 0 !== win.scrollY );
            if ( scrolledAlready ) { /* Keep it. */ }
            else if ( position ) { win.scrollTo( position.x, position.y ); }
            else { card.scrollIntoView(); }
            if ( previous ) {
                // Finished once the swap has rendered, when the new frame can take focus.
                swap.current = { previous, focus: document.activeElement === previous };
                setShown( slot );
            }
            listenForKeys( doc );
            finish( current.generation );
        } catch ( error ) { failed( current ); }
    };

    useLayoutEffect( () => {
        const done = swap.current;
        if ( ! done || null === shown ) { return; }
        swap.current = null;
        if ( done.focus ) { frames[ shown ].current.focus(); }
        // Nothing keeps running in the page that was replaced.
        done.previous.src = 'about:blank';
    }, [ shown ] );

    const focusLast = () => {
        try {
            const frameEl = shownFrame();
            const items = frameEl && frameEl.contentDocument ? getFocusable( frameEl.contentDocument.body ) : [];
            if ( items.length ) { items[ items.length - 1 ].focus(); return; }
        } catch ( error ) { /* The fallback's toolbar is still accessible. */ }
        const items = getFocusable( panel.current ).filter( ( el ) => ! el.hasAttribute( 'data-focus-guard' ) );
        if ( items.length ) { items[ items.length - 1 ].focus(); }
    };

    // Whether the preview shows the recipe as it is in the editor, from the first keystroke on.
    const outdated = !! props.pendingEdits || props.recipe !== shownRecipe || mode !== shownMode;
    const catchingUp = busy || ( automatic && outdated && ! error && ! fallback );
    let announcement = '';
    if ( catchingUp ) { announcement = __wprm( 'Updating preview…' ); }
    else if ( outdated && ! fallback && ! error && null !== shownRecipe ) { announcement = __wprm( 'The preview is out of date.' ); }
    else if ( ! error && ! fallback && null !== shownRecipe ) { announcement = __wprm( 'Preview updated.' ); }

    const className = [
        'wprm-recipe-preview',
        props.overlay ? 'wprm-recipe-preview-overlay' : '',
        wide ? 'wprm-recipe-preview-wide' : '',
    ].filter( Boolean ).join( ' ' );

    return <aside ref={ panel } className={ className }
        role={ covering ? 'dialog' : 'complementary' } aria-modal={ covering ? true : undefined } aria-labelledby="wprm-recipe-preview-title">
        { covering && <span className="screen-reader-text" tabIndex="0" data-focus-guard onFocus={ focusLast } /> }
        <div className="wprm-recipe-editor-side-header wprm-recipe-preview-header">
            <div className="wprm-recipe-preview-title">
                <h3 id="wprm-recipe-preview-title">{ __wprm( 'Preview' ) }</h3>
                {
                    catchingUp
                    ? <span className="wprm-recipe-preview-state">{ __wprm( 'Updating…' ) }</span>
                    : outdated && ! fallback && null !== shownRecipe
                    && <span className="wprm-recipe-preview-state wprm-recipe-preview-state-outdated">
                        { __wprm( 'Out of date' ) }
                        <button type="button" className="button-link" onClick={ () => refreshRef.current() }>{ __wprm( 'Update' ) }</button>
                    </span>
                }
            </div>
            <div className="wprm-recipe-preview-actions">
                { /* The span keeps the tooltip working while Refresh is disabled during a load. */ }
                <Tooltip content={ __wprm( 'Refresh' ) }>
                    <span className="wprm-recipe-editor-tooltip-target">
                        <button type="button" className="button wprm-recipe-preview-icon-button" disabled={ busy } onClick={ () => refreshRef.current() }
                            aria-label={ __wprm( 'Refresh' ) }>{ refreshIcon }</button>
                    </span>
                </Tooltip>
                {
                    navigation
                    &&
                    <Tooltip content={ __wprm( 'Open in new tab' ) }>
                        <a className="button wprm-recipe-preview-icon-button" href={ navigation.url } target="_blank" rel="noopener noreferrer"
                            aria-label={ __wprm( 'Open in new tab' ) }>{ newTabIcon }</a>
                    </Tooltip>
                }
                {
                    props.canWiden
                    &&
                    <Tooltip content={ __wprm( 'Full width' ) }>
                        <button type="button" className="button wprm-recipe-preview-icon-button" aria-pressed={ wide } onClick={ toggleWide }
                            aria-label={ __wprm( 'Full width' ) }>{ wide ? narrowIcon : widenIcon }</button>
                    </Tooltip>
                }
                <PanelCloseButton ref={ back } className="wprm-recipe-editor-side-close wprm-recipe-preview-close" onClick={ props.onClose } />
            </div>
        </div>
        <div className="wprm-recipe-preview-toolbar">
            <div className="wprm-recipe-editor-views" role="group" aria-label={ __wprm( 'Preview content' ) }>
                <button type="button" className={ `wprm-recipe-editor-view${ 'card' === mode ? ' wprm-recipe-editor-view-active' : '' }` } aria-pressed={ 'card' === mode } onClick={ () => setMode( 'card' ) }>{ __wprm( 'Card only' ) }</button>
                <button type="button" className={ `wprm-recipe-editor-view${ 'page' === mode ? ' wprm-recipe-editor-view-active' : '' }` } aria-pressed={ 'page' === mode } onClick={ () => setMode( 'page' ) }>{ __wprm( 'Page' ) }</button>
            </div>
            <div className="wprm-recipe-preview-devices" role="group" aria-label={ __wprm( 'Preview width' ) }>
                <Tooltip content={ __wprm( 'Desktop' ) }>
                    <button type="button" className="wprm-recipe-preview-device" aria-pressed={ 'desktop' === device } onClick={ () => setDevice( 'desktop' ) }
                        aria-label={ __wprm( 'Desktop' ) }>{ desktopIcon }</button>
                </Tooltip>
                <Tooltip content={ __wprm( 'Phone' ) }>
                    <button type="button" className="wprm-recipe-preview-device" aria-pressed={ 'phone' === device } onClick={ () => setDevice( 'phone' ) }
                        aria-label={ __wprm( 'Phone' ) }>{ phoneIcon }</button>
                </Tooltip>
            </div>
        </div>
        <div className={ `wprm-recipe-preview-frame-area wprm-recipe-preview-frame-${ device }` }>
            { catchingUp && <div className="wprm-recipe-preview-progress" aria-hidden="true" /> }
            { /* Kept while the new tab fallback shows, so a later refresh has frames to load into. */ }
            <div className={ `wprm-recipe-preview-frames${ fallback ? ' wprm-recipe-preview-frames-unused' : '' }` }>
                {
                    // The frame on screen and the one the next refresh loads into, hidden.
                    [ 0, 1 ].map( ( slot ) => (
                        <iframe
                            key={ slot }
                            ref={ frames[ slot ] }
                            name={ `${ frameName }-${ slot }` }
                            className={ slot === shown ? 'wprm-recipe-preview-frame-shown' : 'wprm-recipe-preview-frame-hidden' }
                            title={ slot === shown ? __wprm( 'Recipe preview' ) : undefined }
                            aria-hidden={ slot === shown ? undefined : true }
                            tabIndex={ slot === shown ? undefined : -1 }
                            onLoad={ () => onFrameLoad( slot ) }
                        />
                    ) )
                }
            </div>
        </div>
        <div className="wprm-recipe-preview-footer">
            <div className="wprm-recipe-preview-status" role="status">
                <span className="screen-reader-text">{ announcement }</span>
                { error && <span>{ __wprm( 'The preview could not be loaded. Use Refresh to try again.' ) }</span> }
                { fallback && <span>{ __wprm( 'This site cannot show the preview inside the editor. Open it in a new tab.' ) }</span> }
                { large && <span>{ __wprm( 'Automatic refresh is off for recipes larger than 1MB.' ) }</span> }
            </div>
            <label><input type="checkbox" checked={ automatic } disabled={ large || fallback } onChange={ ( e ) => setAutomatic( e.target.checked ) } /> { __wprm( 'Refresh automatically' ) }</label>
        </div>
        { covering && <span className="screen-reader-text" tabIndex="0" data-focus-guard onFocus={ () => back.current.focus() } /> }
    </aside>;
}
