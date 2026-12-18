import React, { useLayoutEffect, useRef, useState } from 'react';

import '../../../css/admin/modal/recipe/rows.scss';

import { __wprm } from 'Shared/Translations';

import { focusTrigger, keepFocusOnPress, useLayer } from '../recipe/shell/layers';

/**
 * The "⋯" menu of an ingredient, equipment or instruction row (docs/plans/archive/20.0.0-recipe-modal.md,
 * section 14): every row can be moved, inserted around, converted and deleted without
 * dragging (WCAG 2.5.7), at every screen size.
 *
 * Also the "⋯" menus of the phone and compact bars, the tablet strip's upgrade chip and the
 * History list of the top bar.
 *
 * @param {Object} props
 * @param {string} props.label           Accessible name of the button, like "Ingredient actions".
 * @param {Node}   props.buttonContent   What the button shows; "⋯" by default.
 * @param {string} props.buttonLabel     Accessible name of the button when its content doesn't
 *                                       say enough, like "⌄" or "3 of 24".
 * @param {string} props.buttonClassName Class of the button.
 * @param {string} props.className       Extra class of the menu.
 * @param {boolean} props.disabled       Whether the button is disabled.
 * @param {Function} props.wrapButton    Gets the button and returns what to show in its place,
 *                                       like the button with a tooltip.
 * @param {string} props.initialFocus    Selector of the entry to focus when the menu opens,
 *                                       instead of the first.
 * @param {number} props.maxHeight       Most the menu is high, in pixels, before it scrolls.
 * @param {Array|Function} props.items Entries: { id, label, onSelect, disabled, keepFocus } or
 *                             { id, heading, items } for a labelled set, like the groups to
 *                             move to. keepFocus: false when the action moves focus itself.
 *                             `checked` makes an entry one of a set where one is current, and
 *                             `className` styles it. A function is called when the menu
 *                             opens, for entries that take work to list.
 */
const RowMenu = ( props ) => {
    const [ open, setOpen ] = useState( false );
    const [ position, setPosition ] = useState( null );
    const button = useRef( null );
    const menu = useRef( null );

    useLayer( menu, {
        open,
        onDismiss: () => setOpen( false ),
        initialFocus: props.initialFocus || null,
    } );

    // Fixed, so the scrolling editor and the row's overflow never cut it off.
    useLayoutEffect( () => {
        if ( ! open || ! button.current || ! menu.current ) {
            return;
        }

        const update = () => {
            const viewport = window.visualViewport;
            const visibleTop = ( viewport ? viewport.offsetTop : 0 ) + 4;
            const visibleBottom = ( viewport ? viewport.offsetTop + viewport.height : window.innerHeight ) - 4;
            const visibleLeft = ( viewport ? viewport.offsetLeft : 0 ) + 4;
            const maxWidth = Math.max( 0, ( viewport ? viewport.width : window.innerWidth ) - 8 );
            const rect = button.current.getBoundingClientRect();
            const below = Math.max( 0, visibleBottom - rect.bottom - 4 );
            const above = Math.max( 0, rect.top - 4 - visibleTop );
            const naturalHeight = Math.min( menu.current.scrollHeight + 2, props.maxHeight || Infinity );
            const upwards = naturalHeight > below && above > below;
            const maxHeight = Math.min( visibleBottom - visibleTop, upwards ? above : below, props.maxHeight || Infinity );
            const height = Math.min( naturalHeight, maxHeight );
            const top = Math.max( visibleTop, Math.min( upwards ? rect.top - height - 4 : rect.bottom + 4, visibleBottom - height ) );
            const left = Math.max( visibleLeft, Math.min( rect.right - menu.current.offsetWidth, visibleLeft + maxWidth - menu.current.offsetWidth ) );

            const next = { top, left, maxHeight, maxWidth };
            setPosition( ( current ) => current && Object.keys( next ).every( ( key ) => next[ key ] === current[ key ] ) ? current : next );
        };

        update();
        window.addEventListener( 'scroll', update, true );
        window.addEventListener( 'resize', update );
        const viewport = window.visualViewport;
        if ( viewport ) {
            viewport.addEventListener( 'resize', update );
            viewport.addEventListener( 'scroll', update );
        }

        return () => {
            window.removeEventListener( 'scroll', update, true );
            window.removeEventListener( 'resize', update );
            if ( viewport ) {
                viewport.removeEventListener( 'resize', update );
                viewport.removeEventListener( 'scroll', update );
            }
        };
    }, [ open ] );

    const getItems = () => ( menu.current ? Array.from( menu.current.querySelectorAll( '[role^="menuitem"]:not([disabled])' ) ) : [] );

    const choose = ( item ) => {
        setOpen( false );

        // Back on the button before the action runs, so a dialog it opens gives focus back there.
        if ( false !== item.keepFocus && button.current ) {
            button.current.focus();
        }
        item.onSelect();

        // Moving a row re-inserts it, which drops the focus; keep the keyboard on its menu button.
        if ( false !== item.keepFocus ) {
            window.requestAnimationFrame( () => {
                if ( button.current && button.current.isConnected && ( ! document.activeElement || document.body === document.activeElement ) ) {
                    button.current.focus();
                }
            } );
        }
    };

    // Transparent until placed, not hidden: the first entry takes focus when it opens.
    const menuStyle = position ? { position: 'fixed', ...position } : { position: 'fixed', opacity: 0 };

    const renderItem = ( item ) => (
        <button
            key={ item.id }
            type="button"
            role={ undefined === item.checked ? 'menuitem' : 'menuitemradio' }
            aria-checked={ undefined === item.checked ? undefined : !! item.checked }
            className={ `wprm-recipe-editor-row-menu-item${ item.className ? ` ${ item.className }` : '' }` }
            disabled={ !! item.disabled }
            onClick={ () => choose( item ) }
        >{ item.label }</button>
    );

    const menuButton = (
        <button
            ref={ button }
            type="button"
            className={ props.buttonClassName || 'wprm-recipe-editor-row-menu-button' }
            aria-label={ props.buttonLabel || ( props.buttonContent ? undefined : ( props.label || __wprm( 'Row actions' ) ) ) }
            aria-haspopup="menu"
            aria-expanded={ open }
            disabled={ !! props.disabled }
            onClick={ ( e ) => {
                focusTrigger( e );
                setPosition( null );
                setOpen( ! open );
            } }
        >{ props.buttonContent || '⋯' }</button>
    );
    const items = ! open ? [] : 'function' === typeof props.items ? props.items() : props.items;

    return (
        <span className="wprm-recipe-editor-row-menu">
            { props.wrapButton ? props.wrapButton( menuButton ) : menuButton }
            {
                open
                &&
                <div
                    ref={ menu }
                    role="menu"
                    aria-label={ props.label || __wprm( 'Row actions' ) }
                    className={ `wprm-recipe-editor-popover wprm-recipe-editor-row-menu-popover${ props.className ? ` ${ props.className }` : '' }` }
                    style={ menuStyle }
                    onFocusCapture={ ( e ) => e.target.scrollIntoView( { block: 'nearest' } ) }
                    onMouseDown={ keepFocusOnPress }
                    onBlur={ ( e ) => {
                        if ( ! e.currentTarget.contains( e.relatedTarget ) && e.relatedTarget !== button.current ) {
                            setOpen( false );
                        }
                    } }
                    onKeyDown={ ( e ) => {
                        const items = getItems();
                        const index = items.indexOf( document.activeElement );
                        let next = null;

                        if ( 'ArrowDown' === e.key ) {
                            next = items[ ( index + 1 ) % items.length ];
                        } else if ( 'ArrowUp' === e.key ) {
                            next = items[ ( index - 1 + items.length ) % items.length ];
                        } else if ( 'Home' === e.key ) {
                            next = items[0];
                        } else if ( 'End' === e.key ) {
                            next = items[ items.length - 1 ];
                        } else if ( 'Tab' === e.key ) {
                            setOpen( false );
                            return;
                        }

                        if ( next ) {
                            e.preventDefault();
                            next.focus();
                        }
                    } }
                >
                    {
                        items.map( ( item ) => (
                            item.items
                            ? (
                                0 < item.items.length
                                &&
                                <div key={ item.id } role="group" aria-label={ item.heading } className="wprm-recipe-editor-row-menu-group">
                                    <div className="wprm-recipe-editor-row-menu-heading" aria-hidden="true">{ item.heading }</div>
                                    { item.items.map( renderItem ) }
                                </div>
                            )
                            : renderItem( item )
                        ) )
                    }
                </div>
            }
        </span>
    );
};

export default RowMenu;
