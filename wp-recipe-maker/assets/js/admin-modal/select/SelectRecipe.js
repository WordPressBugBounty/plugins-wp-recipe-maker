import React, { Component } from 'react';
import AsyncSelect from 'react-select/async';

import { __wprm } from 'Shared/Translations';
import AjaxWrapper from 'Shared/AjaxWrapper';
import createDebouncedSearch from './createDebouncedSearch';

export default class SelectRecipe extends Component {
    constructor(props) {
        super(props);
        this.selectRef = React.createRef();
        this.search = createDebouncedSearch((input) => this.getOptions(input));
    }

    getOptions(input) {
		return AjaxWrapper.call('wprm_search_recipes', {
            search: input,
        }).then((data) => {
            // Return empty array if no data or error occurred.
            return data && data.recipes_with_id ? data.recipes_with_id : [];
        });
    }

    componentWillUnmount() {
        this.search.cancel();
    }

    focus() {
        if (this.selectRef.current) {
            this.selectRef.current.focus();
        }
    }

    render() {
        return (
            <AsyncSelect
                inputId={ this.props.inputId }
                classNamePrefix={ this.props.classNamePrefix }
                // Opt in for scrollable modal sidebars; existing consumers keep their defaults.
                menuPortalTarget={ this.props.menuPortalTarget }
                menuPosition={ this.props.menuPortalTarget ? 'fixed' : undefined }
                menuPlacement={ this.props.menuPortalTarget ? 'auto' : undefined }
                closeMenuOnScroll={ this.props.closeMenuOnScroll }
                styles={ this.props.menuPortalTarget ? { menuPortal: provided => ({ ...provided, zIndex: 100004 }) } : undefined }
                ref={this.selectRef}
                placeholder={ this.props.placeholder || __wprm( 'Select or start typing to search for a recipe' ) }
                value={this.props.value}
                onChange={this.props.onValueChange}
                getOptionValue={({id}) => id}
                getOptionLabel={({text}) => text}
                defaultOptions={this.props.options.concat(wprm_admin.latest_recipes)}
                loadOptions={this.search.loadOptions}
                noOptionsMessage={() => __wprm( 'No recipes found' ) }
                isClearable={ this.props.hasOwnProperty( 'isClearable' ) ? this.props.isClearable : false }
            />
        );
    }
}
