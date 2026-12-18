import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';
import Tooltip from 'Shared/Tooltip';

/**
 * The "/" menu at the cursor (docs/plans/archive/20.0.0-recipe-modal.md, section 10.4). Focus stays
 * in the editor, which points at the active entry with aria-activedescendant; the mouse
 * chooses without taking focus.
 *
 * @param {Object}   props
 * @param {string}   props.id            Listbox id.
 * @param {string}   props.title         Name of the second list, like "Special character".
 * @param {string}   props.trigger       What opened it: "/" or "@".
 * @param {Array}    props.keys          Key hints under the list, as [ key, what it does ]
 *                                       pairs; the "@" list has its own.
 * @param {string}   props.empty         What to say when the list has no entries at all.
 * @param {Array}    props.items         Entries: { id, label, note, indent, done, state, toolLabel }.
 * @param {number}   props.active        Index of the active entry.
 * @param {Function} props.getAnchorRect Screen rectangle of the "/".
 * @param {Function} props.onChoose      Choose an entry.
 */
const SlashMenu = ( props ) => {
    const menu = useRef( null );
    const [ position, setPosition ] = useState( null );

    // The list a first "@" opens says what its keys do.
    const keys = props.keys || ( '@' === props.trigger ? [
        [ '↑↓', __wprm( 'choose' ) ],
        [ 'Enter', __wprm( 'add' ) ],
        [ 'Esc', __wprm( 'keep the @' ) ],
    ] : null );

    // Below the "/", or above it when there's no room.
    const place = useRef( null );
    place.current = () => {
        const rect = props.getAnchorRect();
        const height = menu.current ? menu.current.offsetHeight : 0;

        if ( ! rect ) {
            return false;
        }

        // On phones the keyboard covers the bottom of the layout viewport: use what's visible.
        const visibleBottom = window.visualViewport ? window.visualViewport.offsetTop + window.visualViewport.height : window.innerHeight;
        const below = rect.bottom + 4;
        const top = below + height > visibleBottom && rect.top - height - 4 > 0 ? rect.top - height - 4 : below;
        const left = Math.max( 4, Math.min( rect.left, window.innerWidth - ( menu.current ? menu.current.offsetWidth : 0 ) - 4 ) );

        setPosition( ( current ) => current && current.top === top && current.left === left ? current : { top, left } );
        return true;
    };

    // Again when the list changes size, not after every render: placing the menu renders it,
    // and measurements that move with it (its width, a scroll to its active entry) would
    // otherwise place it again and again. The "/" can't always be measured yet when the menu
    // opens: then it tries again for a few frames.
    useLayoutEffect( () => {
        let frame = null;
        let tries = 0;
        const attempt = () => {
            if ( ! place.current() && 10 > ++tries ) {
                frame = window.requestAnimationFrame( attempt );
            }
        };
        attempt();

        return () => window.cancelAnimationFrame( frame );
    }, [ props.items.length, props.title, props.loading, props.loadError ] );

    // And while the editor scrolls or changes size. A docked panel or an asynchronously
    // sized section can move the anchor without scrolling or resizing the window.
    useEffect( () => {
        const update = () => place.current();
        const element = menu.current;
        const content = element && element.closest( '.wprm-recipe-editor-content' );
        const observer = 'undefined' !== typeof window.ResizeObserver ? new window.ResizeObserver( update ) : null;
        if ( observer && element ) {
            const observed = new Set( [ element, element.parentElement, content, ...( content ? content.children : [] ) ] );
            observed.forEach( ( target ) => { if ( target ) { observer.observe( target ); } } );
        }

        window.addEventListener( 'scroll', update, true );
        window.addEventListener( 'resize', update );
        if ( window.visualViewport ) {
            window.visualViewport.addEventListener( 'resize', update );
        }

        return () => {
            if ( observer ) { observer.disconnect(); }
            window.removeEventListener( 'scroll', update, true );
            window.removeEventListener( 'resize', update );
            if ( window.visualViewport ) {
                window.visualViewport.removeEventListener( 'resize', update );
            }
        };
    }, [] );

    // Keep the active entry in view, by scrolling the menu only: scrollIntoView() would also
    // scroll the editor behind it, for one while the menu isn't placed yet.
    useEffect( () => {
        const list = menu.current;
        const active = list ? list.querySelector( '[aria-selected="true"]' ) : null;
        if ( ! active ) {
            return;
        }

        const listRect = list.getBoundingClientRect();
        const activeRect = active.getBoundingClientRect();
        if ( activeRect.top < listRect.top + list.clientTop ) {
            list.scrollTop -= listRect.top + list.clientTop - activeRect.top;
        } else if ( activeRect.bottom > listRect.top + list.clientTop + list.clientHeight ) {
            list.scrollTop += activeRect.bottom - ( listRect.top + list.clientTop + list.clientHeight );
        }
    }, [ props.active, props.items.length ] );

    return (
        <div
            ref={ menu }
            className="wprm-recipe-editor-slash-menu"
            style={ position ? { top: position.top, left: position.left } : { visibility: 'hidden' } }
        >
            { props.title && <div className="wprm-recipe-editor-slash-menu-title">{ props.title }</div> }
            <ul id={ props.id } role="listbox" aria-label={ props.title || __wprm( 'Insert' ) }>
                {
                    props.items.map( ( item, index ) => (
                        <li
                            key={ item.id }
                            id={ `${ props.id }-${ index }` }
                            role="option"
                            aria-selected={ index === props.active }
                            className={ `wprm-recipe-editor-slash-menu-item${ index === props.active ? ' wprm-recipe-editor-slash-menu-item-active' : '' }${ item.indent ? ' wprm-recipe-editor-slash-menu-item-indent' : '' }` }
                            onMouseDown={ ( e ) => {
                                // Keep focus and the selection in the editor.
                                e.preventDefault();
                                props.onChoose( item );
                            } }
                        >
                            <span className="wprm-recipe-editor-slash-menu-label">{ item.label }</span>
                            {
                                'turns-on' === item.state && item.toolLabel
                                ? <span className="wprm-recipe-editor-slash-menu-note">{ formatText( __wprm( 'turns on %tool%' ), { tool: item.toolLabel } ) }</span>
                                : item.note && <span className="wprm-recipe-editor-slash-menu-note">{ item.note }</span>
                            }
                            { item.done && <Tooltip content={ item.done }><span className="wprm-recipe-editor-slash-menu-done" role="img" aria-label={ item.done }>✓</span></Tooltip> }
                            { item.children && <span className="wprm-recipe-editor-slash-menu-more" aria-hidden="true">›</span> }
                        </li>
                    ) )
                }
            </ul>
            {
                // What the keys do.
                keys && 0 < props.items.length
                && <div className="wprm-recipe-editor-slash-menu-keys" aria-hidden="true">
                    { keys.map( ( [ key, does ] ) => <React.Fragment key={ key }><kbd>{ key }</kbd>{ does }</React.Fragment> ) }
                </div>
            }
            { ! props.items.length && <div className="wprm-recipe-editor-slash-menu-empty" role="status">{ props.loading ? __wprm( 'Loading…' ) : props.loadError ? __wprm( 'Could not load this list. Close it and try again.' ) : props.empty || __wprm( 'No matches' ) }</div> }
        </div>
    );
};

export default SlashMenu;
