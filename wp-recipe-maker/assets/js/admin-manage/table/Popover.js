import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { __wprm } from 'Shared/Translations';

import { keepFocusOnPress, useLayer } from '../../admin-modal/recipe/shell/layers';
import ManageIcon from './icons';

/**
 * A layer anchored to the control that opened it: menus, the "All tables" list, filter
 * editors, the save view form. Shares the recipe editor's layer rules (shell/layers.js):
 * one Escape closes the top-most layer and focus goes back to the opener.
 *
 * Positioned fixed and rendered at the end of the body, so the scrolling table never cuts it off.
 *
 * @param {Object}   props
 * @param {Object}   props.anchor       Ref to the element it opens from.
 * @param {Function} props.onClose      Called on Escape, a click outside or a choice.
 * @param {string}   props.align        'left' (default) or 'right': which edge lines up with the anchor.
 * @param {string}   props.role         'dialog' (default) or 'menu'.
 * @param {string}   props.label        Accessible name.
 * @param {string}   props.initialFocus Selector of the element to focus first.
 * @param {number}   props.width        Fixed width, in pixels.
 * @param {string}   props.focusKey     Changes when the content is swapped for other content, like
 *                                      a field list for a filter editor: focus moves into the new
 *                                      content when it was on something that is gone now.
 */
const Popover = ( props ) => {
    const ref = useRef( null );
    const [ position, setPosition ] = useState( null );
    const onCloseRef = useRef( props.onClose );
    onCloseRef.current = props.onClose;

    // Other floating parts of the page, like the Checks popover, close when this opens.
    useEffect( () => {
        document.dispatchEvent( new CustomEvent( 'wprm-manage-popover-open' ) );
    }, [] );

    useLayer( ref, {
        open: true,
        onDismiss: () => onCloseRef.current(),
        initialFocus: props.initialFocus || null,
        trapFocus: 'dialog' === ( props.role || 'dialog' ),
    } );

    useLayoutEffect( () => {
        const update = () => {
            if ( ! ref.current || ! props.anchor.current ) {
                return;
            }

            const rect = props.anchor.current.getBoundingClientRect();
            // Not over the admin menu on the left, also when it is folded.
            const menu = document.getElementById( 'adminmenuwrap' );
            const menuRect = menu && menu.offsetWidth ? menu.getBoundingClientRect() : null;
            const minLeft = menuRect && 0 < menuRect.right && menuRect.right < rect.left ? menuRect.right + 8 : 8;
            const viewportWidthForWidth = document.documentElement.clientWidth;
            const maxWidth = Math.max( 200, viewportWidthForWidth - minLeft - 8 );
            const width = Math.min( ref.current.offsetWidth, maxWidth );
            const height = ref.current.scrollHeight;
            const viewportWidth = document.documentElement.clientWidth;
            const viewportHeight = window.innerHeight;
            const below = viewportHeight - rect.bottom - 8;
            const above = rect.top - 8;
            const upwards = height > below && above > below;
            const maxHeight = Math.max( 120, upwards ? above : below );
            let left = 'right' === props.align ? rect.right - width : rect.left;
            left = Math.max( minLeft, Math.min( left, viewportWidth - width - 8 ) );
            const top = upwards ? Math.max( 8, rect.top - 4 - Math.min( height, maxHeight ) ) : rect.bottom + 4;

            const next = { top, left, maxHeight, maxWidth };
            setPosition( ( current ) => current && current.top === next.top && current.left === next.left && current.maxHeight === next.maxHeight && current.maxWidth === next.maxWidth ? current : next );
        };

        update();
        window.addEventListener( 'resize', update );
        window.addEventListener( 'scroll', update, true );

        // Content that grows, like a list that loads, moves it again.
        let observer = null;
        if ( 'undefined' !== typeof ResizeObserver && ref.current ) {
            observer = new ResizeObserver( update );
            observer.observe( ref.current );
        }

        return () => {
            window.removeEventListener( 'resize', update );
            window.removeEventListener( 'scroll', update, true );
            if ( observer ) {
                observer.disconnect();
            }
        };
    }, [] );

    // New content took the place of the element that had focus: go to its first field, or else
    // its first control, so the keyboard (and Escape) keeps working in this layer.
    const firstRender = useRef( true );
    useEffect( () => {
        if ( firstRender.current ) {
            firstRender.current = false;
            return;
        }
        const element = ref.current;
        if ( ! element || element.contains( document.activeElement ) ) {
            return;
        }
        const target = element.querySelector( 'input[type="text"]:not([disabled]), input[type="search"]:not([disabled]), input[type="number"]:not([disabled]), textarea:not([disabled])' )
            || element.querySelector( 'button:not([disabled]):not([tabindex="-1"]), input:not([disabled]), select:not([disabled]), [tabindex="0"]' );
        if ( target ) {
            target.focus();
        }
    }, [ props.focusKey ] );

    // A press outside, except on the opener (which toggles it itself), closes it.
    useEffect( () => {
        const onPointerDown = ( event ) => {
            if ( ! ref.current || ref.current.contains( event.target ) ) {
                return;
            }
            if ( props.anchor.current && props.anchor.current.contains( event.target ) ) {
                return;
            }
            // A layer opened from this one, like a dialog, is not outside.
            if ( event.target.closest && event.target.closest( '.wprm-manage-popover, .ReactModalPortal, .wprm-dialog' ) ) {
                return;
            }
            onCloseRef.current();
        };

        document.addEventListener( 'mousedown', onPointerDown );
        return () => document.removeEventListener( 'mousedown', onPointerDown );
    }, [] );

    const style = {
        position: 'fixed',
        ...( position ? position : { top: -9999, left: -9999 } ),
        ...( props.width ? { width: props.width } : {} ),
    };

    return createPortal(
        <div
            ref={ ref }
            className={ `wprm-manage wprm-manage-popover${ props.className ? ` ${ props.className }` : '' }` }
            role={ props.role || 'dialog' }
            aria-label={ props.label }
            style={ style }
            onMouseDown={ 'menu' === props.role ? keepFocusOnPress : undefined }
            onKeyDown={ props.onKeyDown }
        >
            { props.children }
        </div>,
        document.body
    );
};

export default Popover;

/**
 * A menu of actions in a popover, moved through with the arrow keys.
 *
 * Items: { id, label, icon, onSelect, disabled, danger, hint, checked } or
 * { id, heading } for a heading, or { id, separator: true }.
 */
export const Menu = ( { anchor, onClose, items, label, align, className, children } ) => {
    const ref = useRef( null );

    const getItems = () => ( ref.current ? Array.from( ref.current.closest( '.wprm-manage-popover' ).querySelectorAll( '[role^="menuitem"]:not([disabled])' ) ) : [] );

    const onKeyDown = ( event ) => {
        const entries = getItems();
        const index = entries.indexOf( document.activeElement );
        let next = null;

        if ( 'ArrowDown' === event.key ) {
            next = entries[ ( index + 1 ) % entries.length ];
        } else if ( 'ArrowUp' === event.key ) {
            next = entries[ ( index - 1 + entries.length ) % entries.length ];
        } else if ( 'Home' === event.key ) {
            next = entries[0];
        } else if ( 'End' === event.key ) {
            next = entries[ entries.length - 1 ];
        } else if ( 'Tab' === event.key && ! event.target.matches( 'input' ) ) {
            event.preventDefault();
            onClose();
            return;
        }

        if ( next ) {
            event.preventDefault();
            next.focus();
        }
    };

    return (
        <Popover anchor={ anchor } onClose={ onClose } role="menu" label={ label } align={ align } className={ `wprm-manage-menu${ className ? ` ${ className }` : '' }` } onKeyDown={ onKeyDown }>
            <div ref={ ref } className="wprm-manage-menu-items">
                { children }
                {
                    items.map( ( item, index ) => {
                        if ( item.separator ) {
                            return <hr key={ item.id || `separator-${ index }` } className="wprm-manage-menu-separator" />;
                        }
                        if ( item.heading ) {
                            return <div key={ item.id || `heading-${ index }` } className="wprm-manage-menu-heading" aria-hidden="true">{ item.heading }</div>;
                        }

                        return (
                            <button
                                key={ item.id }
                                type="button"
                                role={ undefined === item.checked ? 'menuitem' : 'menuitemradio' }
                                aria-checked={ undefined === item.checked ? undefined : !! item.checked }
                                className={ `wprm-manage-menu-item${ item.danger ? ' wprm-manage-menu-item-danger' : '' }${ item.checked || item.detail ? ' wprm-manage-menu-item-checked' : '' }` }
                                disabled={ !! item.disabled }
                                data-id={ item.id }
                                onClick={ () => {
                                    // Back on the opener first, so a dialog the action opens returns focus there.
                                    if ( anchor.current && false !== item.keepFocus ) {
                                        anchor.current.focus();
                                    }
                                    onClose();
                                    item.onSelect();
                                } }
                            >
                                { item.icon ? <ManageIcon type={ item.icon } /> : ( item.indent ? <span className="wprm-manage-icon-space" /> : null ) }
                                <span className="wprm-manage-menu-item-label">
                                    { item.label }
                                    { item.detail && <span className="wprm-manage-menu-item-detail"><span className="screen-reader-text">{ __wprm( 'Active filter' ) } </span>{ item.detail }</span> }
                                </span>
                                { item.hint ? <span className="wprm-manage-menu-item-hint">{ item.hint }</span> : null }
                                { item.checked || item.detail ? <ManageIcon type="check" className="wprm-manage-menu-item-check" /> : ( undefined !== item.checked ? <span className="wprm-manage-icon-space" /> : null ) }
                            </button>
                        );
                    } )
                }
            </div>
        </Popover>
    );
};
