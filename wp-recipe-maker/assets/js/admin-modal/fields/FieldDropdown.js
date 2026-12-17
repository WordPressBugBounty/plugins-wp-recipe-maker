import React, { Component } from 'react';
import Select from 'react-select';

import SelectMenuContext from './SelectMenuContext';

export default class FieldDropdown extends Component {
    static contextType = SelectMenuContext;

    shouldComponentUpdate(nextProps) {
        return JSON.stringify(this.props.options) !== JSON.stringify(nextProps.options) || this.props.value !== nextProps.value || this.props.isDisabled !== nextProps.isDisabled;
    }

    render() {
        let selectedOption = null;
        const menuPortalTarget = 'undefined' !== typeof document ? document.body : null;

        if ( this.props.options ) {
            const allOptions = this.props.options.reduce((acc, cur) => {
                if ( cur.hasOwnProperty('options') ) {
                    acc = acc.concat( cur.options );
                } else {
                    acc.push(cur);
                }
        
                return acc;
            }, []);

            // undefined lets react-select fall back to its last internal selection.
            selectedOption = allOptions.find((option) => option.value === this.props.value) || null;
        }

        const customProps = this.props.custom ? this.props.custom : {};

        return (
            <Select
                isDisabled={ this.props.isDisabled }
                options={this.props.options}
                value={selectedOption}
                placeholder={this.props.placeholder}
                menuPortalTarget={ menuPortalTarget }
                menuPosition="fixed"
                onMenuOpen={ () => { this.menuOpen = true; } }
                onMenuClose={ () => { this.menuOpen = false; } }
                onKeyDown={ ( event ) => {
                    // Let react-select close its portal without also dismissing the editor.
                    if ( this.menuOpen && 'Escape' === event.key ) {
                        event.stopPropagation();
                    }
                } }
                onChange={(option) => {
                    this.props.onChange(option.value);
                }}
                styles={{
                    control: (provided) => ({
                        ...provided,
                        backgroundColor: 'white',
                    }),
                    container: (provided) => ({
                        ...provided,
                        width: '100%',
                        maxWidth: this.props.width ? this.props.width : '100%',
                    }),
                    menuPortal: (provided) => ({
                        ...provided,
                        zIndex: 100004,
                    }),
                    menu: (provided) => ({
                        ...provided,
                        zIndex: 100004,
                    }),
                }}
                { ...customProps }
                { ...this.context }
            />
        );
    }
}
