import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { __wprm } from 'Shared/Translations';
import { keepFocusOnPress, useLayer } from 'Modal/recipe/shell/layers';

// The one menu that is open on the page: opening another closes it.
let closeOpenMenu = null;

/**
 * A "⋯" menu: a button and a list of actions, reachable with the keyboard (arrows, Home, End,
 * Escape), with focus back on the button when it closes. It closes on a click or tap anywhere
 * outside it, on Escape, when focus leaves it, when the page scrolls under it (it is fixed in
 * place), and when another menu opens. Opened with the keyboard, focus goes to the first action;
 * opened with the mouse, nothing is picked out yet and focus stays on the button (arrow keys
 * still go into the list).
 *
 * @param {Object} props
 * @param {string} props.label Accessible name of the button.
 * @param {Array}  props.items [ { id, label, onSelect, disabled, note } ]: note is a line of text, not an action.
 */
const Menu = ( { label = __wprm( 'Actions' ), items } ) => {
    const [ open, setOpen ] = useState( false );
    const [ byKeyboard, setByKeyboard ] = useState( false );
    const [ position, setPosition ] = useState( null );
    const button = useRef( null );
    const menu = useRef( null );

    useLayer( menu, { open, onDismiss: () => setOpen( false ), autoFocus: byKeyboard, blocksShortcuts: false } );

    // useLayer only handles Escape inside the menu; everything else that closes it is here.
    useEffect( () => {
        if ( ! open ) {
            return undefined;
        }
        const close = () => setOpen( false );
        if ( closeOpenMenu ) {
            closeOpenMenu();
        }
        closeOpenMenu = close;
        const inside = ( target ) => ( menu.current && menu.current.contains( target ) ) || ( button.current && button.current.contains( target ) );
        const onPointerDown = ( e ) => {
            if ( ! inside( e.target ) ) {
                close();
            }
        };
        const onScroll = ( e ) => {
            if ( ! menu.current || ! menu.current.contains( e.target ) ) {
                close();
            }
        };
        document.addEventListener( 'pointerdown', onPointerDown, true );
        window.addEventListener( 'scroll', onScroll, true );
        window.addEventListener( 'resize', close );
        return () => {
            document.removeEventListener( 'pointerdown', onPointerDown, true );
            window.removeEventListener( 'scroll', onScroll, true );
            window.removeEventListener( 'resize', close );
            if ( closeOpenMenu === close ) {
                closeOpenMenu = null;
            }
        };
    }, [ open ] );

    useLayoutEffect( () => {
        if ( ! open || ! button.current || ! menu.current ) {
            return;
        }
        const rect = button.current.getBoundingClientRect();
        const height = menu.current.offsetHeight;
        const width = menu.current.offsetWidth;
        const below = window.innerHeight - rect.bottom;
        const top = below < height + 8 && rect.top > height + 8 ? rect.top - height - 4 : rect.bottom + 4;
        const left = Math.max( 4, Math.min( rect.right - width, window.innerWidth - width - 4 ) );
        setPosition( { top, left } );
    }, [ open ] );

    const actions = () => ( menu.current ? Array.from( menu.current.querySelectorAll( '[role="menuitem"]:not([disabled])' ) ) : [] );

    const onKeyDown = ( e ) => {
        const list = actions();
        const index = list.indexOf( document.activeElement );
        let next = null;
        if ( 'ArrowDown' === e.key ) {
            next = list[ ( index + 1 ) % list.length ];
        } else if ( 'ArrowUp' === e.key ) {
            next = list[ ( index - 1 + list.length ) % list.length ];
        } else if ( 'Home' === e.key ) {
            next = list[ 0 ];
        } else if ( 'End' === e.key ) {
            next = list[ list.length - 1 ];
        } else if ( 'Tab' === e.key ) {
            setOpen( false );
            return;
        }
        if ( next ) {
            e.preventDefault();
            next.focus();
        }
    };

    return (
        // eslint-disable-next-line jsx-a11y/no-static-element-interactions
        <span
            className="wprm-sp-menu"
            onBlur={ ( e ) => {
                // Focus moved to something outside (Tab, a click on another control). A click on
                // nothing focusable has no related target: the pointerdown above handles that.
                if ( open && e.relatedTarget && ! e.currentTarget.contains( e.relatedTarget ) ) {
                    setOpen( false );
                }
            } }
            onKeyDown={ ( e ) => {
                // Keys with focus still on the button (the menu handles its own).
                if ( e.target !== button.current ) {
                    return;
                }
                const arrow = 'ArrowDown' === e.key || 'ArrowUp' === e.key;
                if ( ! open && arrow ) {
                    e.preventDefault();
                    setPosition( null );
                    setByKeyboard( true );
                    setOpen( true );
                } else if ( open && arrow ) {
                    const list = actions();
                    const next = 'ArrowDown' === e.key ? list[ 0 ] : list[ list.length - 1 ];
                    if ( next ) {
                        e.preventDefault();
                        next.focus();
                    }
                } else if ( open && 'Escape' === e.key ) {
                    e.preventDefault();
                    e.stopPropagation();
                    setOpen( false );
                } else if ( open && 'Tab' === e.key ) {
                    setOpen( false );
                }
            } }
        >
            <button
                ref={ button }
                type="button"
                className="wprm-sp-icon-button wprm-sp-menu-button"
                aria-label={ label }
                aria-haspopup="menu"
                aria-expanded={ open }
                onClick={ ( e ) => {
                    // Safari does not focus a clicked button; focus goes back here on close.
                    e.currentTarget.focus();
                    setPosition( null );
                    // A click from Enter or Space has no click count; a mouse or touch click has.
                    setByKeyboard( 0 === e.detail );
                    setOpen( ! open );
                } }
            >
                <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="12" r="1.8" fill="currentColor" /><circle cx="12" cy="12" r="1.8" fill="currentColor" /><circle cx="18" cy="12" r="1.8" fill="currentColor" /></svg>
            </button>
            {
                open
                && <div
                    ref={ menu }
                    className="wprm-sp-menu-popover"
                    role="menu"
                    aria-label={ label }
                    style={ position ? { position: 'fixed', ...position } : { position: 'fixed', opacity: 0 } }
                    onKeyDown={ onKeyDown }
                    onMouseDown={ keepFocusOnPress }
                >
                    {
                        items.map( ( item ) => (
                            item.note
                            ? <div key={ item.id } className="wprm-sp-menu-note" role="presentation">{ item.note }</div>
                            : <button
                                key={ item.id }
                                type="button"
                                role="menuitem"
                                className="wprm-sp-menu-item"
                                disabled={ !! item.disabled }
                                onClick={ () => {
                                    setOpen( false );
                                    button.current.focus();
                                    item.onSelect();
                                } }
                            >{ item.label }</button>
                        ) )
                    }
                </div>
            }
        </span>
    );
};

export default Menu;
