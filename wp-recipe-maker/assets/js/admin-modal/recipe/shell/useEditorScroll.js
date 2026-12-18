import { useCallback, useEffect, useRef, useState } from 'react';

import { getSectionElementId, resolveTarget } from '../registry/aliases';
import { hasOpenLayer } from './layers';

const prefersReducedMotion = () => window.matchMedia && window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches;

/**
 * Scroll-spy, target jumping, ResizeObserver target pinning, and field reveal for the
 * single-sheet recipe editor (docs/plans/archive/20.0.0-recipe-modal.md, sections 4 and 14).
 *
 * @param {Object}   options
 * @param {Object}   options.registryRef            Ref to the current recipe registry.
 * @param {boolean}  options.loadingRecipe          Whether the recipe is still loading.
 * @param {Object}   options.latches                Current session latches (re-runs pending target after reveal).
 * @param {Function} options.onLatchTarget          Latch section/field/tool for a target: ( section, resolvedTarget ).
 * @param {Function} options.onChangeView           Switch a section's view: ( sectionId, viewId ).
 * @param {Function} options.onStartFrom            Trigger a start-from flow (e.g. 'paste').
 * @param {Function} options.onLeaveUpgrades        Close the upgrade panel when jumping to a section.
 * @return {Object} { contentRef, activeSection, scrollToTarget, revealField }.
 */
const useEditorScroll = ( {
    registryRef,
    loadingRecipe,
    latches,
    onLatchTarget,
    onChangeView,
    onStartFrom,
    onLeaveUpgrades,
} ) => {
    const contentRef = useRef( null );
    const [ activeSection, setActiveSection ] = useState( 'general' );
    const pendingTarget = useRef( null );
    const stopPinning = useRef( null );
    // Sections are as tall as their content, so the last ones can't reach the top of the
    // editor. After a jump the rail keeps the section that was asked for, until the user
    // scrolls somewhere else.
    const jumpedTo = useRef( null );
    const [ targetTick, setTargetTick ] = useState( 0 );

    const callbacksRef = useRef( {
        onLatchTarget,
        onChangeView,
        onStartFrom,
        onLeaveUpgrades,
    } );
    callbacksRef.current = {
        onLatchTarget,
        onChangeView,
        onStartFrom,
        onLeaveUpgrades,
    };

    const scrollToTarget = useCallback( ( target, { focus = true, smooth = false, nearest = false } = {} ) => {
        const resolvedTarget = resolveTarget( target );

        if ( ! resolvedTarget ) {
            return;
        }

        if ( 'paste' === resolvedTarget.action ) {
            callbacksRef.current.onStartFrom( 'paste' );
            return;
        }

        const section = registryRef.current.sections.find( ( candidate ) => candidate.id === resolvedTarget.section );
        if ( ! section ) {
            return;
        }

        // Fix and links reveal what they point at (the data-wins rule).
        callbacksRef.current.onLatchTarget( section, resolvedTarget );

        // A target can name the view it is in, like the Conversion view of Ingredients.
        if ( resolvedTarget.view ) {
            callbacksRef.current.onChangeView( section.id, resolvedTarget.view );
        }

        pendingTarget.current = { ...resolvedTarget, focus, smooth, nearest };
        // Going somewhere in the editor leaves an open upgrade panel.
        callbacksRef.current.onLeaveUpgrades();
        setTargetTick( ( tick ) => tick + 1 );
    }, [ registryRef ] );

    const revealField = useCallback( ( fieldId ) => {
        const [ sectionId, field ] = fieldId.split( '.' );
        scrollToTarget( { section: sectionId, field }, { nearest: true } );
    }, [ scrollToTarget ] );

    useEffect( () => {
        if ( ! pendingTarget.current ) {
            return undefined;
        }

        const frame = window.requestAnimationFrame( () => {
            const target = pendingTarget.current;
            pendingTarget.current = null;

            const container = contentRef.current;
            const sectionElement = target ? document.getElementById( getSectionElementId( target.section ) ) : null;
            if ( ! container || ! sectionElement ) {
                return;
            }

            const fieldElement = target.field ? sectionElement.querySelector( `[data-wprm-target="${ target.section }.${ target.field }"]` ) : null;
            // A target with sectionTop shows its section from the top and only focuses the
            // field, like a new recipe's name with the ways to start above it.
            const element = fieldElement && ! target.sectionTop ? fieldElement : sectionElement;
            const offset = element === fieldElement ? 8 : 0;
            const topOf = () => element.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop - offset;

            if ( stopPinning.current ) {
                stopPinning.current();
            }

            // Smooth only for a click in the rail. Opening at a target or following a Fix
            // jumps and keeps the target in place while sections still change height (rich
            // text and Notes editors starting up), until the user scrolls, types or 1.5s pass.
            const smooth = target.smooth && ! prefersReducedMotion();
            if ( target.nearest ) {
                // A field revealed by its "+ Label" link appears where the link was, so it's
                // usually in view already. Scroll only as far as needed to bring it into view,
                // never moving its top out of view.
                const view = container.getBoundingClientRect();
                const rect = element.getBoundingClientRect();
                const above = rect.top - ( view.top + offset );
                const below = rect.bottom - ( view.bottom - 8 );
                const distance = 0 > above ? above : Math.min( Math.max( 0, below ), above );

                if ( distance ) {
                    container.scrollBy( { top: distance, behavior: prefersReducedMotion() ? 'auto' : 'smooth' } );
                }
            } else {
                container.scrollTo( { top: Math.max( 0, topOf() ), behavior: smooth ? 'smooth' : 'auto' } );
                jumpedTo.current = target.section;
                setActiveSection( target.section );
            }

            if ( ! target.nearest && ! smooth && 'undefined' !== typeof window.ResizeObserver ) {
                let pinnedTop = container.scrollTop;
                const pin = () => {
                    if ( element.isConnected ) {
                        container.scrollTop = Math.max( 0, topOf() );
                        pinnedTop = container.scrollTop;
                    }
                };
                const observer = new window.ResizeObserver( pin );
                Array.from( container.children ).forEach( ( child ) => observer.observe( child ) );

                // Any scroll that isn't the pinning's own, like finding text in the page or
                // focusing a field further down, ends it too.
                const onScroll = () => {
                    if ( 1 < Math.abs( container.scrollTop - pinnedTop ) ) {
                        stop();
                    }
                };

                const stop = () => {
                    observer.disconnect();
                    window.clearTimeout( timer );
                    [ 'wheel', 'touchstart', 'keydown', 'mousedown' ].forEach( ( type ) => container.removeEventListener( type, stop ) );
                    container.removeEventListener( 'scroll', onScroll );
                    stopPinning.current = null;
                };
                const timer = window.setTimeout( stop, 1500 );
                [ 'wheel', 'touchstart', 'keydown', 'mousedown' ].forEach( ( type ) => container.addEventListener( type, stop, { passive: true } ) );
                container.addEventListener( 'scroll', onScroll, { passive: true } );
                stopPinning.current = stop;
            }

            // A nested modal can open between the navigation request and this frame.
            // Keep the editor scrolled to its target without taking focus back.
            if ( target.focus && ! hasOpenLayer() && ! container.closest( '.wprm-admin-modal-overlay-dimmed' ) ) {
                const focusable = ( fieldElement || element ).querySelector( 'input:not([type="hidden"]), textarea, select, [contenteditable="true"], button' );
                if ( focusable ) {
                    focusable.focus( { preventScroll: true } );
                }
            }
        } );

        return () => window.cancelAnimationFrame( frame );
    }, [ targetTick, latches ] );

    // Stop keeping a target in place when the editor goes away.
    useEffect( () => () => {
        if ( stopPinning.current ) {
            stopPinning.current();
        }
    }, [] );

    // The rail follows the section at the top of the editor.
    useEffect( () => {
        const container = contentRef.current;
        if ( ! container ) {
            return undefined;
        }

        let frame = null;
        const release = () => {
            jumpedTo.current = null;
        };
        const onScroll = () => {
            if ( frame || jumpedTo.current ) {
                return;
            }
            frame = window.requestAnimationFrame( () => {
                frame = null;
                const containerTop = container.getBoundingClientRect().top;
                let current = null;

                container.querySelectorAll( '[data-section]' ).forEach( ( element ) => {
                    if ( element.getBoundingClientRect().top - containerTop <= 48 ) {
                        current = element.getAttribute( 'data-section' );
                    }
                } );

                if ( current ) {
                    setActiveSection( current );
                }
            } );
        };

        container.addEventListener( 'scroll', onScroll, { passive: true } );
        [ 'wheel', 'touchmove', 'keydown', 'mousedown' ].forEach( ( type ) => container.addEventListener( type, release, { passive: true } ) );
        return () => {
            container.removeEventListener( 'scroll', onScroll );
            [ 'wheel', 'touchmove', 'keydown', 'mousedown' ].forEach( ( type ) => container.removeEventListener( type, release ) );
            if ( frame ) {
                window.cancelAnimationFrame( frame );
            }
        };
    }, [ loadingRecipe ] );

    return {
        contentRef,
        activeSection,
        scrollToTarget,
        revealField,
    };
};

export default useEditorScroll;
