import React, { Fragment, useLayoutEffect } from 'react';
import { components, createFilter } from 'react-select';

import '../../../../css/admin/settings/kitchen-designs.scss';

/**
 * Closing row of the recipe template dropdowns, pointing to more designs in WPRM Kitchen.
 *
 * The row is a synthetic last option of the react-select, so it can be reached with the arrow keys and opened with
 * Enter like any other option. Choosing it opens Kitchen and never changes the setting's value.
 *
 * The menu list draws it under its scrolling part, so it stays in place while the options scroll. A sticky row inside
 * the scrolling part would cover the options react-select scrolls to the bottom edge during keyboard navigation.
 *
 * Being outside the list has two consequences that are handled here: react-select closes the menu on a touch that ends
 * outside its list, and the row comes on top of the height it allows the list.
 */
const KITCHEN_VALUE = '__wprm_kitchen_designs';

// Only the dropdowns that ask for it: the default recipe templates, where someone chooses what their recipes look like.
const wantsKitchenDesigns = ( setting ) => !! setting.kitchen_designs;

/**
 * Get the closing Kitchen option for a template dropdown, or false when it should not show.
 *
 * @param {object} setting Setting the dropdown is for.
 * @return {object|false} Option to add at the end of the dropdown.
 */
export const getKitchenDesignsOption = ( setting ) => {
    const kitchen = window.wprm_admin_settings_kitchen || {};

    if ( ! kitchen.url || ! wantsKitchenDesigns( setting ) ) {
        return false;
    }

    // Same destinations as the Template Editor: the discover view for a connected site, our own Kitchen page otherwise.
    const external = !! kitchen.connected;

    return {
        value: KITCHEN_VALUE,
        // Read out by screen readers when the row gets focus.
        label: 'More designs in WPRM Kitchen, free and premium (opens in a new tab)',
        kitchen: {
            url: external ? `${ kitchen.url }/app/templates?view=discover` : kitchen.page_url,
            external,
        },
    };
};

export const isKitchenDesignsOption = ( option ) => !! ( option && option.kitchen && KITCHEN_VALUE === option.value );

/**
 * Open the Kitchen destination of the option.
 *
 * Always in a new tab: the settings page would lose its unsaved changes when leaving it.
 *
 * @param {object} option Kitchen option.
 */
export const openKitchenDesigns = ( option ) => {
    const opened = window.open( option.kitchen.url, '_blank' );

    if ( opened ) {
        opened.opener = null;
    }
};

// Keep the row while typing to filter, as a way out when the site does not have the design someone looks for.
const defaultFilter = createFilter();
export const filterWithKitchenDesigns = ( option, input ) => isKitchenDesignsOption( option.data ) || defaultFilter( option, input );

export const KitchenDesignsOption = ( props ) => {
    const isKitchen = isKitchenDesignsOption( props.data );
    const { innerProps, isFocused } = props;
    const onFocusChange = props.selectProps ? props.selectProps.onKitchenDesignsFocus : false;

    // Tell the dropdown while the row is the focused option: Tab then moves on instead of opening Kitchen.
    // A layout effect, so the dropdown knows before the next key press can arrive.
    useLayoutEffect( () => {
        if ( ! isKitchen || 'function' !== typeof onFocusChange ) {
            return undefined;
        }

        onFocusChange( isFocused );
        return () => onFocusChange( false );
    }, [ isKitchen, isFocused, onFocusChange ] );

    if ( ! isKitchen ) {
        return <components.Option { ...props } />;
    }

    // No innerRef: react-select would scroll the list to "reveal" a row that is always visible below it.
    return (
        <div
            { ...innerProps }
            className={ `wprm-setting-kitchen-designs${ isFocused ? ' wprm-setting-kitchen-designs-focused' : '' }` }
            data-kitchen-designs="true"
            onTouchEnd={ ( event ) => {
                // Keep the tap from react-select's document listener: it would close the menu as a tap outside the
                // list, before the click that opens Kitchen arrives.
                event.stopPropagation();
            } }
        >
            <span className="wprm-setting-kitchen-designs-name">More designs in WPRM Kitchen{ props.data.kitchen.external ? ' ↗' : '' }</span>
            <span className="wprm-setting-kitchen-designs-note">Free and premium</span>
        </div>
    );
};

/**
 * The open menu as a column of list and row, no taller than any other dropdown: the list takes the height the row
 * leaves, however tall the row gets when its text wraps.
 */
export const kitchenDesignsStyles = {
    menu: ( base, state ) => ( { ...base, display: 'flex', flexDirection: 'column', maxHeight: state.maxMenuHeight } ),
    menuList: ( base ) => ( { ...base, flex: '1 1 auto', minHeight: 0 } ),
};

export const KitchenDesignsMenuList = ( props ) => {
    const children = React.Children.toArray( props.children );
    const last = children[ children.length - 1 ];

    if ( ! last || ! last.props || ! isKitchenDesignsOption( last.props.data ) ) {
        return <components.MenuList { ...props } />;
    }

    const templates = children.slice( 0, -1 );

    // The list stays the first element: react-select takes it as the element that scrolls.
    return (
        <Fragment>
            <components.MenuList { ...props }>
                {
                    templates.length
                    ?
                    templates
                    :
                    <components.NoOptionsMessage { ...props } innerProps={ {} }>No templates found</components.NoOptionsMessage>
                }
            </components.MenuList>
            { last }
        </Fragment>
    );
};
