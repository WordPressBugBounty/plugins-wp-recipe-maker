import React from 'react';
import he from 'he';

import bulkEditCheckbox from '../general/bulkEditCheckbox';
import TextFilter from '../general/TextFilter';
import Api from 'Shared/Api';
import Icon from 'Shared/Icon';
import { __wprm } from 'Shared/Translations';
import { confirmDelete } from '../dialogs';
import actionLabel from '../general/actionLabel';
import { getIdeaLabel, ideaSourceOptions, ideaStatusFilterOptions, ideaStatusOptions, ideaTypeOptions } from 'Shared/Ideas';

const renderSelectFilter = ( options, value, onChange, showAllLabel = __wprm( 'All' ) ) => (
    <select
        onChange={ ( event ) => onChange( event.target.value ) }
        style={ { width: '100%', fontSize: '1em' } }
        value={ value }
    >
        <option value="all">{ showAllLabel }</option>
        {
            options.map( ( option ) => (
                <option value={ option.value } key={ option.value }>{ option.label }</option>
            ) )
        }
    </select>
);

export default {
    getColumns( datatable ) {
        return [
            bulkEditCheckbox( datatable ),
            {
                Header: __wprm( 'Sort:' ),
                id: 'actions',
                headerClassName: 'wprm-admin-table-help-text',
                sortable: false,
                width: 70,
                Filter: () => (
                    <div>
                        { __wprm( 'Filter:' ) }
                    </div>
                ),
                Cell: row => (
                    <div className="wprm-admin-manage-actions">
                        <Icon
                            type="pencil"
                            title={ __wprm( 'Edit Idea' ) }
                            label={ actionLabel( __wprm( 'Edit Idea' ), row.original.name ) }
                            onClick={ () => {
                                WPRM_Modal.open( 'idea', {
                                    idea: row.original,
                                    saveCallback: () => datatable.refreshData(),
                                } );
                            } }
                        />
                        <Icon
                            type="trash"
                            title={ __wprm( 'Delete Idea' ) }
                            label={ actionLabel( __wprm( 'Delete Idea' ), row.original.name ) }
                            onClick={ async () => {
                                if ( await confirmDelete( { title: __wprm( 'Delete Idea' ), name: row.original.name } ) ) {
                                    Api.idea.delete( row.original.id, true ).then( () => datatable.refreshData() );
                                }
                            } }
                        />
                    </div>
                ),
            },
            {
                Header: __wprm( 'ID' ),
                id: 'id',
                accessor: 'id',
                width: 65,
                Filter: ( props ) => <TextFilter { ...props } />,
            },
            {
                Header: __wprm( 'Name' ),
                id: 'name',
                accessor: 'name',
                Filter: ( props ) => <TextFilter { ...props } />,
                Cell: row => {
                    // The same look as the name on every other table.
                    const name = row.value ? he.decode( row.value ) : '';
                    return (
                        <button
                            type="button"
                            className="wprm-manage-primary-open"
                            title={ name }
                            onClick={ () => {
                                WPRM_Modal.open( 'idea', {
                                    idea: row.original,
                                    saveCallback: () => datatable.refreshData(),
                                } );
                            } }
                        >{ name }</button>
                    );
                },
            },
            {
                Header: __wprm( 'Summary' ),
                id: 'summary',
                accessor: 'summary',
                width: 350,
                sortable: false,
                Filter: ( props ) => <TextFilter { ...props } />,
                Cell: row => {
                    if ( ! row.value ) {
                        return <div></div>;
                    }

                    return <div className="wprm-admin-manage-rich-text" dangerouslySetInnerHTML={ { __html: row.value } } />;
                },
            },
            {
                Header: __wprm( 'Notes' ),
                id: 'notes',
                accessor: 'notes',
                width: 500,
                sortable: false,
                Filter: ( props ) => <TextFilter { ...props } />,
                Cell: row => {
                    if ( ! row.value ) {
                        return <div></div>;
                    }

                    return <div className="wprm-admin-manage-rich-text" dangerouslySetInnerHTML={ { __html: row.value } } />;
                },
            },
            {
                Header: __wprm( 'Status' ),
                id: 'status',
                accessor: 'status',
                exportValue: ( status ) => getIdeaLabel( 'status', status ),
                width: 150,
                // The status select stays readable when the table is narrow.
                minWidth: 140,
                Filter: ( { filter, onChange } ) => renderSelectFilter( ideaStatusFilterOptions.filter( ( option ) => 'all' !== option.value ), filter ? filter.value : 'all', onChange, __wprm( 'All' ) ),
                Cell: row => (
                    <select
                        className="wprm-admin-manage-inline-select"
                        value={ row.value }
                        onChange={ ( event ) => {
                            Api.idea.updateStatus( row.original.id, event.target.value ).then( () => datatable.refreshData() );
                        } }
                    >
                        {
                            ideaStatusOptions.map( ( option ) => (
                                <option value={ option.value } key={ option.value }>{ option.label }</option>
                            ) )
                        }
                    </select>
                ),
            },
            {
                Header: __wprm( 'Type' ),
                id: 'type',
                accessor: 'type',
                exportValue: ( type ) => getIdeaLabel( 'type', type ),
                width: 140,
                Filter: ( { filter, onChange } ) => renderSelectFilter( ideaTypeOptions, filter ? filter.value : 'all', onChange ),
                Cell: row => getIdeaLabel( 'type', row.value ),
            },
            {
                Header: __wprm( 'Source' ),
                id: 'source',
                accessor: 'source',
                exportValue: ( source ) => getIdeaLabel( 'source', source ),
                width: 180,
                Filter: ( { filter, onChange } ) => renderSelectFilter( ideaSourceOptions, filter ? filter.value : 'all', onChange ),
                Cell: row => getIdeaLabel( 'source', row.value ),
            },
            {
                Header: __wprm( 'Created' ),
                id: 'date',
                dateFormat: 'date',
                accessor: 'date',
                width: 150,
                Filter: ( props ) => <TextFilter { ...props } />,
            },
            {
                Header: __wprm( 'Last Updated' ),
                id: 'last_updated',
                dateFormat: 'date',
                accessor: 'last_updated',
                width: 150,
                Filter: ( props ) => <TextFilter { ...props } />,
            },
        ];
    },
};
