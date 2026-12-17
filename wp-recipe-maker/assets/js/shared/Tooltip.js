import React from 'react';

import Tippy from '@tippyjs/react';
import 'tippy.js/dist/tippy.css';

/**
 * Escape hides a visible tooltip and stops there, so it doesn't also close the modal or
 * panel the tooltip is in. While visible, the tooltip is the top layer: it listens on the
 * document before anything else, because a tooltip opened by hovering has focus elsewhere.
 */
export const hideOnEscape = {
    name: 'hideOnEscape',
    defaultValue: true,
    fn( instance ) {
        const getDocument = () => instance.reference.ownerDocument || document;
        const onKeyDown = ( event ) => {
            if ( 'Escape' === event.key && instance.state.isVisible ) {
                // 'pass' hides the tooltip and lets Escape go on to what the tooltip is in: a
                // popover or menu that closes on Escape itself (the Manage page).
                if ( 'pass' !== instance.props.hideOnEscape ) {
                    event.preventDefault();
                    event.stopPropagation();
                }
                instance.hide();
            }
        };
        const stopListening = () => getDocument().removeEventListener( 'keydown', onKeyDown, true );

        return {
            onShow() {
                getDocument().addEventListener( 'keydown', onKeyDown, true );
            },
            onHide: stopListening,
            onDestroy: stopListening,
        };
    },
};

/**
 * Popper options of the plugin's tooltips: above everything, kept inside the window.
 *
 * @param {number|string} zIndex Layer of the tooltip.
 * @return {Object} Popper options.
 */
const popperOptionsAt = ( zIndex ) => ( {
    modifiers: [
        {
            name: 'addZIndex',
            enabled: true,
            phase: 'write',
            fn: ({ state }) => {
                state.styles.popper.zIndex = `${ zIndex }`;
            },
        },
        {
            name: 'preventOverflow',
            options: {
                boundary: 'window',
            },
        },
    ],
} );

export const tooltipPopperOptions = popperOptionsAt( 100004 );

const OurTooltip = (props) => {
    // Without a text there is no tooltip. A tooltip that is only switched off (with `disabled`,
    // or `keepMounted` for a text that comes and goes) keeps Tippy mounted, so its element
    // isn't made again (and doesn't lose focus) each time.
    const disabled = !! props.disabled || ! props.content;
    if ( ! props.content && ! props.keepMounted && ! props.hasOwnProperty( 'disabled' ) ) {
        return props.children;
    }

    const style = props.hasOwnProperty( 'style' ) ? props.style : {};

    let child = props.children;

    // Determine whether the child can safely receive a ref from Tippy.
    const isDomElement = React.isValidElement( child ) && 'string' === typeof child.type;
    const isClassComponent = React.isValidElement( child ) && child.type && child.type.prototype && child.type.prototype.isReactComponent;
    const isForwardRef = React.isValidElement( child ) && child.type && child.type.$$typeof && 'Symbol(react.forward_ref)' === child.type.$$typeof.toString();
    const needsWrapper = ! isDomElement && ! isClassComponent && ! isForwardRef;

    if ( needsWrapper ) {
        // Ensure Tippy always receives a DOM node so refs work (e.g. when wrapping Icon components).
        child = <span style={ style }>{ child }</span>;
    } else if ( React.isValidElement( child ) && React.Children.count( props.children ) === 1 ) {
        child = React.cloneElement( child, {
            style: { ...child.props.style, ...style }
        } );
    } else {
        child = <span style={ style }>{ child }</span>;
    }

    const placement = props.hasOwnProperty( 'placement' ) ? props.placement : 'top';

    // Shown and hidden by the caller (for example on hover of a small mark and on keyboard
    // focus of the link around it). The caller then also hides it on Escape.
    const controlled = props.hasOwnProperty( 'visible' ) ? { visible: !! props.visible } : {};

    return (
        <Tippy
            content={
                <div
                    dangerouslySetInnerHTML={ { __html: props.content || '' } }
                />
            }
            allowHTML={ true }
            disabled={ disabled }
            placement={ placement }
            plugins={ props.hasOwnProperty( 'visible' ) ? [] : [ hideOnEscape ] }
            { ...controlled }
            { ...( props.passEscape && ! props.hasOwnProperty( 'visible' ) ? { hideOnEscape: 'pass' } : {} ) }
            { ...( props.trigger && ! props.hasOwnProperty( 'visible' ) ? { trigger: props.trigger } : {} ) }
            popperOptions={ props.zIndex ? popperOptionsAt( props.zIndex ) : tooltipPopperOptions }
        >
            { child }
        </Tippy>
    );
}
export default OurTooltip;
