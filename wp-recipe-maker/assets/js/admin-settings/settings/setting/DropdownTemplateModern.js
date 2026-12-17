import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import Select from 'react-select';

import { getKitchenDesignsOption, isKitchenDesignsOption, openKitchenDesigns, filterWithKitchenDesigns, kitchenDesignsStyles, KitchenDesignsOption, KitchenDesignsMenuList } from './KitchenDesignsOption';

const kitchenComponents = { Option: KitchenDesignsOption, MenuList: KitchenDesignsMenuList };


/**
 * Options of a template dropdown: all of them, and grouped the way the dropdown lists them.
 *
 * @param {object} setting Setting the dropdown is for.
 * @return {object} All options, the grouped options and whether they end with the Kitchen row.
 */
const getTemplateOptions = (setting) => {
    const templates = wprm_admin.recipe_templates.modern;
    let allSettings = [];
    let templateGroups = {
        'recipe': [],
        'snippet': [],
        'roundup': [],
        'favorites': [],
    };

    // Put templates in correct categories.
    Object.entries(templates).forEach(([slug, template]) => {    
        if ( ! template.premium || wprm_admin.addons.premium ) {
            const templateOption = {
                value: slug,
                label: template.name,
            }

            if ( 'snippet' === template.type ) {
                templateGroups.snippet.push(templateOption);
            } else if ( 'roundup' === template.type ) {
                templateGroups.roundup.push(templateOption);
            } else if ( 'favorites' === template.type ) {
                templateGroups.favorites.push(templateOption);
            } else {
                templateGroups.recipe.push(templateOption);
            }

            allSettings.push(templateOption);
        }
    });

    // Groups to use in dropdown.
    let dropdownGroups = {
        general: false,
        recipe: {
            label: 'Full Recipe Templates',
            options: templateGroups.recipe,
        },
        snippet: {
            label: 'Snippet Templates',
            options: templateGroups.snippet,
        },
        roundup: {
            label: 'Roundup Templates',
            options: templateGroups.roundup,
        },
        favorites: {
            label: 'Favorites Templates',
            options: templateGroups.favorites,
        },
    };

    // Optional General Options.
    if ( setting.hasOwnProperty( 'options' ) ) {
        let generalOptions = [];

        for (let option in setting.options) {
            let generalOption = {
                value: option,
                label: setting.options[option],
            };

            generalOptions.push(generalOption);
            allSettings.push(generalOption);
        }

        dropdownGroups.general = {
            label: 'General',
            options: generalOptions,
        };
    }

    // Put in groups for dropdown.
    let selectOptions = [];
    const priority = setting.hasOwnProperty( 'priority' ) && setting.priority && dropdownGroups.hasOwnProperty( setting.priority )? setting.priority : false;

    // First put priority templates.
    if ( priority ) {
        selectOptions.push( dropdownGroups[priority] );
    }

    // Then the rest of the templates.]
    Object.entries(dropdownGroups).forEach(([key, group]) => {    
        if ( key !== priority && group !== false ) {
            selectOptions.push( group );
        }
    });

    // Closing row with more designs in WPRM Kitchen, for the dropdowns that ask for it.
    const kitchenOption = getKitchenDesignsOption( setting );

    if ( kitchenOption ) {
        selectOptions.push( kitchenOption );
    }

    return { allSettings, selectOptions, hasKitchenOption: !! kitchenOption };
}

const SettingDropdownTemplateModern = (props) => {
    // Whether the closing Kitchen row is the focused option.
    const [ kitchenFocused, setKitchenFocused ] = useState( false );

    // Built once per setting: react-select goes back to its first option whenever it gets new option or value objects.
    const { allSettings, selectOptions, hasKitchenOption } = useMemo( () => getTemplateOptions( props.setting ), [ props.setting ] );
    const value = useMemo( () => allSettings.filter( ( option ) => option.value === props.value ), [ allSettings, props.value ] );

    // react-select words its instructions for screen readers while it moves to an option, before it knows whether that
    // is the Kitchen row: say again what Tab does. Reaches into react-select 3, and is skipped when that changes.
    const selectRef = useRef( null );

    useLayoutEffect( () => {
        const select = selectRef.current ? selectRef.current.select : null;

        if ( hasKitchenOption && select && select.props && select.props.menuIsOpen && 'function' === typeof select.announceAriaLiveContext ) {
            select.announceAriaLiveContext( { event: 'menu', context: { tabSelectsValue: ! kitchenFocused } } );
        }
    }, [ hasKitchenOption, kitchenFocused ] );

    let kitchenProps = {};

    if ( hasKitchenOption ) {
        kitchenProps = {
            components: kitchenComponents,
            styles: kitchenDesignsStyles,
            filterOption: filterWithKitchenDesigns,
            onKitchenDesignsFocus: setKitchenFocused,
            // Tab chooses the focused template, as in every dropdown, but only moves on from the Kitchen row.
            tabSelectsValue: ! kitchenFocused,
        };
    }

    return (
        <Select
            ref={selectRef}
            className="wprm-setting-input"
            classNamePrefix="wprm-sp-rs"
            value={value}
            onChange={(option) => {
                if ( isKitchenDesignsOption( option ) ) {
                    // Opens Kitchen without changing the setting.
                    openKitchenDesigns( option );
                } else {
                    props.onValueChange(option.value);
                }
            }}
            options={selectOptions}
            clearable={false}
            { ...kitchenProps }
        />
    );
}

SettingDropdownTemplateModern.propTypes = {
    setting: PropTypes.object.isRequired,
    value: PropTypes.any.isRequired,
    onValueChange: PropTypes.func.isRequired,
}

export default SettingDropdownTemplateModern;
