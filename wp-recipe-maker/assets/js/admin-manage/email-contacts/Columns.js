import React from 'react';

import TextFilter from '../general/TextFilter';
import Icon from 'Shared/Icon';
import Tooltip from 'Shared/Tooltip';
import { __wprm } from 'Shared/Translations';

export const formatDate = ( value ) => value ? new Date( value ).toLocaleString() : '—';
export const stateLabel = ( state ) => ( { eligible: __wprm( 'Signup requested' ), expired: __wprm( 'Expired' ), suppressed: __wprm( 'Excluded' ) }[ state ] || state );
export const contactStateLabel = ( row ) => 'suppressed' === row.state && row.past_retention ? __wprm( 'Excluded — past retention' ) : stateLabel( row.state );

// A function replacement, so a "$" in an address is not read as a replacement pattern.
const detailsLabel = ( email ) => __wprm( 'View details for %email%' ).replace( '%email%', () => email );

// Only pass on values the server accepts, so typing never produces a failing request.
const DigitsFilter = ( { filter, onChange, label } ) => (
    <input
        className="wprm-admin-manage-text-filter"
        type="text"
        inputMode="numeric"
        aria-label={ label }
        defaultValue={ filter ? filter.value : '' }
        onChange={ ( event ) => {
            const value = event.target.value.trim();
            if ( '' === value || /^[1-9][0-9]{0,18}$/.test( value ) ) {
                onChange( value );
            }
        } }
    />
);

const sourceCell = ( source, fallback ) => {
    if ( ! source || ! source.id ) {
        return <span>—</span>;
    }

    const title = source.title || `#${ source.id }`;
    const link = source.edit_url || source.url;

    return (
        <span className="wprm-email-source">
            { link && source.exists ? <a href={ link } target="_blank" rel="noopener noreferrer">{ title }</a> : title }
            { ! source.exists && <span className="wprm-email-source-missing"> ({ fallback })</span> }
        </span>
    );
};

export default {
    getColumns( datatable, handlers ) {
        return [
            {
                Header: __wprm( 'Select' ),
                id: 'bulk_edit',
                className: 'wprm-admin-table-checkbox-container',
                headerClassName: 'wprm-admin-table-checkbox-container',
                sortable: false,
                width: 30,
                Filter: () => (
                    <input
                        type="checkbox"
                        aria-label={ __wprm( 'Select all records on this page' ) }
                        checked={ 1 === datatable.state.selectedAllRows }
                        ref={ ( input ) => { if ( input ) { input.indeterminate = 2 === datatable.state.selectedAllRows; } } }
                        onChange={ () => datatable.toggleSelectAll() }
                    />
                ),
                Cell: ( row ) => (
                    <input
                        type="checkbox"
                        aria-label={ `${ __wprm( 'Select' ) } ${ row.original.email }` }
                        checked={ true === datatable.state.selectedRows[ row.original.id ] }
                        onChange={ () => datatable.toggleSelectRow( row.original.id ) }
                    />
                ),
            },{
                Header: '',
                id: 'actions',
                headerClassName: 'wprm-admin-table-actions',
                width: 40,
                sortable: false,
                filterable: false,
                Cell: ( row ) => (
                    // A real button: reachable from the keyboard (also when the Email address column is
                    // hidden) and the place focus returns to when the details close.
                    <div className="wprm-admin-manage-actions">
                        <Tooltip content={ __wprm( 'View details' ) }>
                            <button
                                type="button"
                                className="button-link wprm-email-details"
                                aria-label={ detailsLabel( row.original.email ) }
                                onClick={ () => handlers.current.openDetail( row.original.id ) }
                            ><Icon type="eye"/></button>
                        </Tooltip>
                    </div>
                ),
            },{
                Header: __wprm( 'Email address' ),
                id: 'email',
                accessor: 'email',
                minWidth: 220,
                Filter: ( props ) => ( <TextFilter { ...props }/> ),
                // The address opens the same details as the eye icon, also from the keyboard.
                Cell: ( row ) => (
                    <button
                        type="button"
                        className="button-link wprm-email-address"
                        aria-label={ detailsLabel( row.value ) }
                        onClick={ () => handlers.current.openDetail( row.original.id ) }
                    >{ row.value }</button>
                ),
            },{
                Header: __wprm( 'Status' ),
                id: 'state',
                accessor: 'state',
                width: 190,
                Filter: ( { filter, onChange } ) => (
                    <select
                        aria-label={ __wprm( 'Filter by status' ) }
                        onChange={ ( event ) => onChange( event.target.value ) }
                        style={ { width: '100%', fontSize: '1em' } }
                        value={ filter ? filter.value : 'all' }
                    >
                        <option value="all">{ __wprm( 'All records' ) }</option>
                        <option value="eligible">{ __wprm( 'Eligible for export' ) }</option>
                        <option value="suppressed">{ __wprm( 'Excluded' ) }</option>
                        <option value="expired">{ __wprm( 'Expired' ) }</option>
                    </select>
                ),
                Cell: ( row ) => contactStateLabel( row.original ),
            },{
                Header: __wprm( 'Address verification' ),
                id: 'verification',
                accessor: 'verification',
                width: 150,
                sortable: false,
                filterable: false,
                Cell: () => __wprm( 'Not verified' ),
            },{
                Header: __wprm( 'First collected' ),
                id: 'created_at',
                accessor: 'created_at',
                width: 180,
                Filter: ( { filter, onChange } ) => (
                    <input
                        type="month"
                        className="wprm-admin-manage-text-filter"
                        aria-label={ __wprm( 'Filter by month collected' ) }
                        value={ filter ? filter.value : '' }
                        onChange={ ( event ) => {
                            const value = event.target.value;
                            if ( '' === value || /^\d{4}-\d{2}$/.test( value ) ) {
                                onChange( value );
                            }
                        } }
                    />
                ),
                Cell: ( row ) => formatDate( row.value ),
            },{
                Header: __wprm( 'Latest request' ),
                id: 'last_requested_at',
                accessor: 'last_requested_at',
                width: 180,
                filterable: false,
                Cell: ( row ) => formatDate( row.value ),
            },{
                Header: __wprm( 'Requests' ),
                id: 'request_count',
                accessor: 'request_count',
                width: 90,
                filterable: false,
            },{
                Header: __wprm( 'Expires' ),
                id: 'expires_at',
                accessor: 'expires_at',
                width: 180,
                sortable: false,
                filterable: false,
                Cell: ( row ) => row.value ? formatDate( row.value ) : ( 'suppressed' === row.original.state ? __wprm( 'Kept until deleted' ) : '—' ),
            },{
                Header: __wprm( 'Recipe' ),
                id: 'recipe_id',
                accessor: ( row ) => row.source ? row.source.recipe : null,
                minWidth: 180,
                sortable: false,
                Filter: ( props ) => ( <DigitsFilter { ...props } label={ __wprm( 'Filter by recipe ID' ) }/> ),
                Cell: ( row ) => sourceCell( row.value, __wprm( 'deleted' ) ),
                exportValue: ( value ) => value ? value.title : '',
            },{
                Header: __wprm( 'Page' ),
                id: 'post_id',
                accessor: ( row ) => row.source ? row.source.post : null,
                minWidth: 180,
                sortable: false,
                Filter: ( props ) => ( <DigitsFilter { ...props } label={ __wprm( 'Filter by page ID' ) }/> ),
                Cell: ( row ) => sourceCell( row.value, __wprm( 'deleted' ) ),
                exportValue: ( value ) => value ? value.title : '',
            },
        ];
    },
};
