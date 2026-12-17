import React, { useEffect, useRef, useState } from 'react';

import { __wprm } from 'Shared/Translations';

/**
 * A page of the site in a browser drawing: a real page in a frame, shrunk to fit. Used for the
 * example on Home's start (c1c), the draft in the look step (c3b) and the example (c6a).
 *
 * The frame is drawn at `width` (a desktop or phone width) and scaled down to the space there is.
 *
 * Keyboard: the page in the frame (its menu, links, comment form) is left out of the Tab order, so
 * Tab goes from the controls before the frame to the controls after it. "Go into the preview" (shown
 * when it gets focus) lets the person in; Escape brings them back to that button. When the page
 * cannot be reached from here (another origin), the frame is made inert until they go in.
 *
 * @param {Object}   props
 * @param {string}   props.src      Address of the page; the page can also be the target of a form (name).
 * @param {string}   props.name     Name of the frame, for a form that posts into it.
 * @param {string}   props.address  Address shown in the drawn address bar.
 * @param {string}   props.title    Title of the frame, for screen readers.
 * @param {number}   props.width    Width the page is drawn at.
 * @param {number}   props.height   Height of the visible part, in page pixels (before scaling).
 * @param {boolean}  props.loading  Show the page as loading.
 * @param {Function} props.onLoad   Called with the frame element after each load.
 * @return {JSX.Element}
 */
const FOCUSABLE = 'a[href], area[href], button, input, select, textarea, iframe, summary, [tabindex], [contenteditable=""], [contenteditable="true"]';

/**
 * Take a page's own controls out of the Tab order, or put them back.
 *
 * @param {Document} doc     The page in the frame.
 * @param {boolean}  enabled Whether Tab reaches them.
 */
const setPageTabbing = ( doc, enabled ) => {
    doc.querySelectorAll( FOCUSABLE ).forEach( ( element ) => {
        if ( enabled ) {
            if ( element.hasAttribute( 'data-wprm-tabindex' ) ) {
                const before = element.getAttribute( 'data-wprm-tabindex' );
                if ( '' === before ) {
                    element.removeAttribute( 'tabindex' );
                } else {
                    element.setAttribute( 'tabindex', before );
                }
                element.removeAttribute( 'data-wprm-tabindex' );
            }
        } else if ( ! element.hasAttribute( 'data-wprm-tabindex' ) ) {
            element.setAttribute( 'data-wprm-tabindex', element.getAttribute( 'tabindex' ) || '' );
            element.setAttribute( 'tabindex', '-1' );
        }
    } );
};

const SiteFrame = ( { src, name, address, title, width = 1100, height = 900, loading = false, onLoad } ) => {
    const box = useRef( null );
    const frame = useRef( null );
    const enter = useRef( null );
    const [ available, setAvailable ] = useState( 0 );
    const [ loaded, setLoaded ] = useState( false );
    const [ inside, setInside ] = useState( false );
    const [ reachable, setReachable ] = useState( true );
    const insideRef = useRef( false );
    insideRef.current = inside;

    // The page of the frame, when it can be reached from here.
    const pageOf = () => {
        try {
            return frame.current && frame.current.contentDocument ? frame.current.contentDocument : null;
        } catch ( e ) {
            return null;
        }
    };

    const leave = () => {
        const doc = pageOf();
        if ( doc ) {
            setPageTabbing( doc, false );
        }
        setInside( false );
        if ( enter.current ) {
            enter.current.focus();
        }
    };

    // Escape in the page leads back out: once per page, also when the page loaded before this
    // component could hear it (a cached preview), so goIn() makes sure of it too.
    const watchEscape = ( doc ) => {
        if ( doc.wprmEscapeWatched ) {
            return;
        }
        doc.wprmEscapeWatched = true;
        doc.addEventListener( 'keydown', ( event ) => {
            if ( 'Escape' === event.key && insideRef.current ) {
                event.preventDefault();
                leave();
            }
        } );
    };

    // Set up the page after each load: out of the Tab order, Escape leads back out.
    const preparePage = () => {
        const doc = pageOf();
        setReachable( !! doc );
        if ( ! doc ) {
            return;
        }
        setPageTabbing( doc, insideRef.current );
        watchEscape( doc );
    };

    const goIn = () => {
        const doc = pageOf();
        setInside( true );
        insideRef.current = true;
        if ( doc ) {
            watchEscape( doc );
            setPageTabbing( doc, true );
            const target = doc.querySelector( FOCUSABLE );
            if ( target ) {
                target.focus();
                return;
            }
        }
        if ( frame.current ) {
            frame.current.focus();
        }
    };

    useEffect( () => {
        const element = box.current;
        if ( ! element ) {
            return undefined;
        }
        const measure = () => setAvailable( element.clientWidth );
        measure();
        if ( 'undefined' === typeof ResizeObserver ) {
            window.addEventListener( 'resize', measure );
            return () => window.removeEventListener( 'resize', measure );
        }
        const observer = new ResizeObserver( measure );
        observer.observe( element );
        return () => observer.disconnect();
    }, [] );

    const scale = available ? Math.min( 1, available / width ) : 0;

    return (
        <div
            className="wprm-home-site-frame"
            onKeyDown={ ( event ) => {
                // Escape on the frame element itself, as some browsers send it here.
                if ( 'Escape' === event.key && insideRef.current ) {
                    event.preventDefault();
                    leave();
                }
            } }
        >
            <div className="wprm-home-site-frame-bar">
                <span aria-hidden="true" /><span aria-hidden="true" /><span aria-hidden="true" />
                <div className="wprm-home-site-frame-address" aria-hidden="true">{ address }</div>
                <button
                    ref={ enter }
                    type="button"
                    className="wprm-home-site-frame-enter"
                    onClick={ goIn }
                >{ __wprm( 'Go into the preview' ) }</button>
                {
                    inside
                    &&
                    <span className="wprm-home-site-frame-inside" role="status">
                        { __wprm( 'In the preview. Press Escape to go back.' ) }
                        { ' ' }
                        <button type="button" className="button-link" onClick={ leave }>{ __wprm( 'Back' ) }</button>
                    </span>
                }
            </div>
            <div
                ref={ box }
                className={ `wprm-home-site-frame-view${ loading || ! loaded ? ' wprm-home-site-frame-loading' : '' }` }
                style={ { height: scale ? Math.round( height * scale ) : height } }
            >
                {
                    0 < scale
                    &&
                    <iframe
                        ref={ frame }
                        name={ name }
                        src={ src }
                        title={ title || __wprm( 'Preview' ) }
                        tabIndex={ inside ? 0 : -1 }
                        inert={ ! reachable && ! inside ? '' : undefined }
                        onLoad={ () => {
                            setLoaded( true );
                            preparePage();
                            if ( onLoad ) {
                                onLoad( frame.current );
                            }
                        } }
                        style={ {
                            width,
                            height: Math.ceil( height ),
                            transform: `scale(${ scale })`,
                        } }
                    />
                }
            </div>
        </div>
    );
};
export default SiteFrame;
