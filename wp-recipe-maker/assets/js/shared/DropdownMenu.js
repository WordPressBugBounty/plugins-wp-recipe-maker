import React from 'react';

import Tippy from '@tippyjs/react';
import 'tippy.js/dist/tippy.css';

/**
 * Escape closes an open menu, also from one of its items, and puts focus back on the button
 * that opened it when focus was in the menu.
 */
const closeOnEscape = {
    name: 'closeOnEscape',
    defaultValue: true,
    fn( instance ) {
        const getDocument = () => instance.reference.ownerDocument || document;
        const onKeyDown = ( event ) => {
            if ( 'Escape' !== event.key || ! instance.state.isVisible ) {
                return;
            }
            event.preventDefault();
            event.stopPropagation();
            const focusInMenu = instance.popper.contains( getDocument().activeElement );
            instance.hide();
            if ( focusInMenu ) {
                const trigger = instance.reference.matches( 'button, a, [tabindex]' ) ? instance.reference : instance.reference.querySelector( 'button, a, [tabindex]' );
                if ( trigger ) {
                    trigger.focus();
                }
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

const DropdownMenu = (props) => {
    const { children, items, placement = 'top', onItemClick } = props;

    if (!items || !items.length) {
        return children;
    }

    let child = children;

    // Determine whether the child can safely receive a ref from Tippy.
    const isDomElement = React.isValidElement(child) && 'string' === typeof child.type;
    const isClassComponent = React.isValidElement(child) && child.type && child.type.prototype && child.type.prototype.isReactComponent;
    const isForwardRef = React.isValidElement(child) && child.type && child.type.$$typeof && 'Symbol(react.forward_ref)' === child.type.$$typeof.toString();
    const needsWrapper = !isDomElement && !isClassComponent && !isForwardRef;

    if (needsWrapper) {
        child = <span style={{ display: 'inline-block' }}>{child}</span>;
    }

    const handleItemClick = (item, e) => {
        e.stopPropagation();
        if (item.onClick) {
            item.onClick(e);
        }
        if (onItemClick) {
            onItemClick(item, e);
        }
    };

    const menuContent = (
        <div className="wprm-dropdown-menu">
            {items.map((item, index) => {
                if (item.divider) {
                    return <div key={index} className="wprm-dropdown-menu-divider" />;
                }

                const isDisabled = item.disabled || false;
                const className = `wprm-dropdown-menu-item${isDisabled ? ' wprm-dropdown-menu-item-disabled' : ''}`;

                return (
                    <button
                        type="button"
                        key={index}
                        className={className}
                        aria-disabled={isDisabled ? true : undefined}
                        onClick={isDisabled ? undefined : (e) => handleItemClick(item, e)}
                    >
                        {item.icon && (
                            <span className="wprm-dropdown-menu-item-icon" aria-hidden="true">
                                {item.icon}
                            </span>
                        )}
                        <span className="wprm-dropdown-menu-item-label">{item.label}</span>
                    </button>
                );
            })}
        </div>
    );

    return (
        <Tippy
            content={menuContent}
            interactive={true}
            trigger="click"
            // A list of buttons the trigger shows and hides (Tippy sets its aria-expanded), not a tooltip.
            role=""
            plugins={ [ closeOnEscape ] }
            placement={placement}
            popperOptions={{
                modifiers: [
                    {
                        name: 'addZIndex',
                        enabled: true,
                        phase: 'write',
                        fn: ({ state }) => {
                            state.styles.popper.zIndex = '100004';
                        },
                    },
                    {
                        name: 'preventOverflow',
                        options: {
                            boundary: 'window',
                        },
                    },
                ],
            }}
            theme="wprm"
            arrow={true}
            hideOnClick={true}
        >
            {child}
        </Tippy>
    );
};

export default DropdownMenu;
