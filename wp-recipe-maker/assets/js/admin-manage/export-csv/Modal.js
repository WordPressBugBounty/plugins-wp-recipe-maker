import React, { Component } from 'react';

import { __wprm } from 'Shared/Translations';
import DialogContents from '../../admin-modal/general/DialogContents';
import '../../../css/admin/modal/manage-export-csv.scss';

const normalizeCount = ( value ) => {
    const parsedValue = parseInt( value );

    if ( isNaN( parsedValue ) || parsedValue < 0 ) {
        return 0;
    }

    return parsedValue;
};

export default class Modal extends Component {
    // The recipe editor's dialog frame, like Bulk Edit (App.js).
    static dialogFrame = true;

    constructor(props) {
        super(props);

        // Which fields each column that writes several (args.details) puts in the file.
        const details = {};
        ( this.getDetails( props ) ).forEach( ( group ) => {
            details[ group.id ] = group.fields.filter( ( field ) => field.checked ).map( ( field ) => field.key );
        } );

        this.state = {
            scope: 'current_view',
            exporting: false,
            details,
        };

        this.handleExport = this.handleExport.bind(this);
    }

    getDetails( props = this.props ) {
        const details = props.args && Array.isArray( props.args.details ) ? props.args.details : [];
        return details.filter( ( group ) => group && group.id && Array.isArray( group.fields ) && group.fields.length );
    }

    toggleDetail( id, key, checked ) {
        const group = this.getDetails().find( ( entry ) => entry.id === id );
        const current = this.state.details[ id ] || [];
        // In the column's order.
        const keys = group.fields.map( ( field ) => field.key ).filter( ( entry ) => ( entry === key ? checked : current.includes( entry ) ) );
        this.setState( { details: { ...this.state.details, [ id ]: keys } } );
    }

    allowCloseModal() {
        return ! this.state.exporting;
    }

    async handleExport() {
        if ( this.state.exporting ) {
            return;
        }

        this.setState({
            exporting: true,
        });

        let success = true;

        try {
            if ( this.props.args && 'function' === typeof this.props.args.onConfirm ) {
                const result = await this.props.args.onConfirm( this.state.scope, this.state.details );
                success = false !== result;
            }
        } catch ( error ) {
            success = false;
            console.error( 'WPRM manage export modal failed', error );
        }

        this.setState({
            exporting: false,
        }, () => {
            if ( success ) {
                this.props.maybeCloseModal();
            }
        });
    }

    getOptions() {
        const args = this.props.args || {};
        const currentRows = normalizeCount( args.currentRows );
        const filteredRows = normalizeCount( args.filteredRows );
        const totalRows = normalizeCount( args.totalRows );
        const showFilteredOption = !! args.showFilteredOption;

        const options = [
            {
                value: 'current_view',
                // Not "view": a view is a saved set of filters on this page.
                label: `${ __wprm( 'This page' ) } (${ currentRows.toLocaleString() } ${ 1 === currentRows ? __wprm( 'row' ) : __wprm( 'rows' ) })`,
            },
        ];

        if ( showFilteredOption ) {
            options.push({
                value: 'all_filtered',
                label: `${ __wprm( 'All filtered rows' ) } (${ filteredRows.toLocaleString() } ${ 1 === filteredRows ? __wprm( 'row' ) : __wprm( 'rows' ) })`,
            });
        }

        options.push({
            value: 'all_rows',
            label: `${ __wprm( 'All rows' ) } (${ totalRows.toLocaleString() } ${ 1 === totalRows ? __wprm( 'row' ) : __wprm( 'rows' ) })`,
        });

        return options;
    }

    render() {
        const options = this.getOptions();
        const { exporting } = this.state;

        return (
            <DialogContents
                title={ __wprm( 'Export to CSV' ) }
                titleId={ this.props.titleId }
                onClose={ this.props.maybeCloseModal }
                busy={ exporting }
                footer={
                    <>
                        { exporting && <span className="wprm-admin-modal-export-csv-status" role="status">{ __wprm( 'Generating CSV...' ) }</span> }
                        <button type="button" className="button button-compact" disabled={ exporting } onClick={ this.props.maybeCloseModal }>{ __wprm( 'Cancel' ) }</button>
                        <button type="button" className="button button-primary button-compact" disabled={ exporting } onClick={ this.handleExport }>{ __wprm( 'Export to CSV' ) }</button>
                    </>
                }
            >
                <div className="wprm-admin-modal-export-csv">
                    <fieldset disabled={ exporting }>
                        <legend className="wprm-admin-modal-export-csv-label">{ __wprm( 'Choose what you want to export:' ) }</legend>
                        {
                            options.map( ( option ) => (
                                <label className="wprm-admin-modal-export-csv-choice" key={ option.value }>
                                    <input
                                        type="radio"
                                        name="wprm-export-csv-scope"
                                        value={ option.value }
                                        checked={ this.state.scope === option.value }
                                        onChange={ () => this.setState( { scope: option.value } ) }
                                    />
                                    <span>{ option.label }</span>
                                </label>
                            ) )
                        }
                    </fieldset>
                    {
                        this.getDetails().map( ( group ) => (
                            <fieldset disabled={ exporting } key={ group.id } className="wprm-admin-modal-export-csv-details">
                                <legend className="wprm-admin-modal-export-csv-label">{ `${ group.label }: ${ __wprm( 'columns in the file' ) }` }</legend>
                                {
                                    group.fields.map( ( field ) => (
                                        <label className="wprm-admin-modal-export-csv-choice" key={ field.key }>
                                            <input
                                                type="checkbox"
                                                checked={ ( this.state.details[ group.id ] || [] ).includes( field.key ) }
                                                onChange={ ( event ) => this.toggleDetail( group.id, field.key, event.target.checked ) }
                                            />
                                            <span>{ field.header }</span>
                                        </label>
                                    ) )
                                }
                            </fieldset>
                        ) )
                    }
                    <p className="wprm-admin-modal-export-csv-description">{ __wprm( 'This particular CSV export is only for record keeping or analysing your data in a different tool. The information cannot be imported back into WP Recipe Maker afterwards.' ) }</p>
                    { this.props.args && this.props.args.note && <p className="wprm-admin-modal-export-csv-description">{ this.props.args.note }</p> }
                </div>
            </DialogContents>
        );
    }
}
