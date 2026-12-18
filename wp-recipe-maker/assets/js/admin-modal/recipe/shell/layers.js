import { useEffect, useRef } from 'react';

/**
 * Layers inside the recipe modal: menus, popovers and overlay panels
 * (docs/plans/archive/20.0.0-recipe-modal-phase-1.md, section 3.8).
 *
 * One Esc dismisses exactly one layer, the innermost first. A layer handles Escape on its
 * own element and stops it there, so outer layers and the modal itself (react-modal closes
 * on Escape) never see it. Overlay panels also keep Tab inside themselves and give focus
 * back to the control that opened them.
 */

// Open layers that keep the editor's own shortcuts, like ⌘S, from running (plan 3.8).
// Premium bundles its own copy of this file (the `Modal/` alias), so the count lives on the
// document, under a key every copy shares, instead of in this module.
const BLOCKING_LAYERS = Symbol.for( 'wprm.modal.blockingLayers' );
const getBlockingLayers = () => document[ BLOCKING_LAYERS ] || 0;
const changeBlockingLayers = ( change ) => {
    document[ BLOCKING_LAYERS ] = Math.max( 0, getBlockingLayers() + change );
};

/**
 * Whether a menu, popover or overlay panel is open, in Free or in Premium.
 *
 * @return {boolean}
 */
export const hasOpenLayer = () => 0 < getBlockingLayers();

const FOCUSABLE = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[contenteditable="true"]',
    '[tabindex]:not([tabindex="-1"])',
].join( ',' );

/**
 * Focusable elements inside a container, in tab order.
 *
 * @param {HTMLElement} container Container.
 * @return {Array} Elements.
 */
export const getFocusable = ( container ) => Array.from( container.querySelectorAll( FOCUSABLE ) )
    .filter( ( element ) => ! element.closest( '[inert]' ) && ( element.offsetWidth || element.offsetHeight || element.getClientRects().length ) );

/**
 * For a menu's `onMouseDown`: a press inside the menu keeps focus where it is. Safari
 * doesn't focus a clicked button, so the press would move focus out of the menu, which
 * closes it before the click lands. Text fields still take focus.
 *
 * @param {Event} event Mousedown event.
 */
export const keepFocusOnPress = ( event ) => {
    if ( ! event.target.closest( 'input:not([type="checkbox"]):not([type="radio"]), textarea, select, [contenteditable="true"]' ) ) {
        event.preventDefault();
    }
};

/**
 * For the `onClick` of a button that opens a menu or panel: focus the button, as Safari
 * doesn't on a click, so the layer gives focus back to it when it closes.
 *
 * @param {Event} event Click event.
 */
export const focusTrigger = ( event ) => {
    if ( event && event.currentTarget && 'function' === typeof event.currentTarget.focus ) {
        event.currentTarget.focus();
    }
};

/** Layers such as the slash menu keep focus in their editor instead of moving it. */
export const useShortcutLayer = ( open, blocksShortcuts = true ) => {
    useEffect( () => {
        if ( ! open || ! blocksShortcuts ) { return undefined; }
        changeBlockingLayers( 1 );
        return () => { changeBlockingLayers( -1 ); };
    }, [ open, blocksShortcuts ] );
};

/**
 * Make an element a dismissible layer.
 *
 * @param {Object}   ref                    Ref to the layer's element.
 * @param {Object}   options
 * @param {boolean}  options.open           Whether the layer is open.
 * @param {Function} options.onDismiss      Called on Escape.
 * @param {boolean}  options.trapFocus      Keep Tab inside the layer (overlay panels).
 * @param {boolean}  options.autoFocus      Move focus into the layer when it opens.
 * @param {string}   options.initialFocus   Selector of the element to focus first.
 * @param {boolean}  options.restoreFocus   Give focus back to the opener when it closes.
 * @param {boolean}  options.blocksShortcuts The editor's shortcuts wait while it's open; not
 *                                          for panels docked beside the editor.
 */
export const useLayer = ( ref, {
    open = true,
    onDismiss,
    trapFocus = false,
    autoFocus = true,
    initialFocus = null,
    restoreFocus = true,
    blocksShortcuts = true,
} = {} ) => {
    const onDismissRef = useRef( onDismiss );
    onDismissRef.current = onDismiss;
    // Read when Tab is pressed: a docked panel can start or stop covering the editor while open.
    const trapFocusRef = useRef( trapFocus );
    trapFocusRef.current = trapFocus;

    useShortcutLayer( open, blocksShortcuts );

    useEffect( () => {
        const element = ref.current;

        if ( ! open || ! element ) {
            return undefined;
        }

        const opener = element.ownerDocument.activeElement;

        if ( autoFocus && ! element.contains( opener ) ) {
            const first = ( initialFocus && element.querySelector( initialFocus ) ) || getFocusable( element )[ 0 ] || element;
            first.focus();
        }

        const onKeyDown = ( event ) => {
            if ( 'Escape' === event.key ) {
                // Never let an outer layer or the modal handle the same Escape.
                event.preventDefault();
                event.stopPropagation();

                if ( onDismissRef.current ) {
                    onDismissRef.current();
                }
                return;
            }

            if ( trapFocusRef.current && 'Tab' === event.key ) {
                const focusable = getFocusable( element );

                if ( ! focusable.length ) {
                    event.preventDefault();
                    return;
                }

                const first = focusable[ 0 ];
                const last = focusable[ focusable.length - 1 ];
                const active = element.ownerDocument.activeElement;

                if ( event.shiftKey && ( active === first || ! element.contains( active ) ) ) {
                    event.preventDefault();
                    last.focus();
                } else if ( ! event.shiftKey && active === last ) {
                    event.preventDefault();
                    first.focus();
                }
            }
        };

        element.addEventListener( 'keydown', onKeyDown );

        return () => {
            element.removeEventListener( 'keydown', onKeyDown );

            // Only take focus back when it was inside the layer or got lost with it.
            const active = element.ownerDocument.activeElement;
            const focusWasInside = ! active || active === element.ownerDocument.body || element.contains( active );

            if ( restoreFocus && focusWasInside && opener && opener.isConnected && 'function' === typeof opener.focus ) {
                opener.focus();
            }
        };
    }, [ open ] );
};
