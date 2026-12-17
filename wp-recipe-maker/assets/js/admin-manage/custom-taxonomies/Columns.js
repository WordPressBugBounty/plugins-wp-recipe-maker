import React from 'react';
import he from 'he';

import Api from 'Shared/Api';
import Icon from 'Shared/Icon';
import { __wprm } from 'Shared/Translations';
import { confirmDelete } from '../dialogs';
import actionLabel from '../general/actionLabel';

export default {
    getColumns( datatable ) {
        let columns = [{
            Header: '',
            id: 'actions',
            headerClassName: 'wprm-admin-table-help-text',
            sortable: false,
            filterable: false,
            width: 70,
            Cell: row => (
                <div className="wprm-admin-manage-actions">
                    <Icon
                        type="pencil"
                        title={ __wprm( 'Edit Taxonomy' ) }
                        label={ actionLabel( __wprm( 'Edit Taxonomy' ), row.original.name || `wprm_${ row.original.key }` ) }
                        onClick={() => {
                            WPRM_Modal.open( 'taxonomy', {
                                taxonomy: row.original,
                                saveCallback: () => datatable.refreshData(),
                            } );
                        }}
                    />
                    {
                        false === row.original.default
                        &&
                        <Icon
                            type="trash"
                            title={ __wprm( 'Delete Taxonomy' ) }
                            label={ actionLabel( __wprm( 'Delete Taxonomy' ), row.original.name || `wprm_${ row.original.key }` ) }
                            onClick={ async () => {
                                if ( await confirmDelete( { title: __wprm( 'Delete Taxonomy' ), name: `wprm_${ row.original.key }`, note: __wprm( 'Its terms are no longer shown with recipes.' ) } ) ) {
                                    Api.customTaxonomy.delete(row.original.key).then(() => datatable.refreshData());
                                }
                            } }
                        />
                    }
                </div>
            ),
        },{
            Header: __wprm( 'Key' ),
            id: 'key',
            accessor: 'key',
            exportValue: ( key ) => ( key ? `wprm_${ key }` : '' ),
            width: 200,
            className: 'wprm-manage-td-nowrap',
            sortable: false,
            filterable: false,
            Cell: row => (<div>wprm_{ row.value }</div>),
        },{
            Header: __wprm( 'Singular Name' ),
            id: 'singular_name',
            accessor: 'singular_name',
            sortable: false,
            filterable: false,
            Cell: row => row.value ? he.decode(row.value) : null,
        },{
            Header: __wprm( 'Plural Name' ),
            id: 'name',
            accessor: 'name',
            sortable: false,
            filterable: false,
            Cell: row => row.value ? he.decode(row.value) : null,
        },{
            Header: __wprm( 'Order' ),
            id: 'order',
            accessor: 'order',
            sortable: false,
            filterable: false,
            width: 80,
            Cell: (row) => {
                const order = row.value ? row.value : 0;

                return (
                    <span>{ order }</span>
                )
            },
        },{
            Header: __wprm( 'Archive' ),
            id: 'archive',
            accessor: 'archive',
            sortable: false,
            filterable: false,
            width: 70,
            Cell: row => (
                row.value
                ?
                __wprm( 'Yes' )
                :
                __wprm( 'No' )
            ),
        },{
            Header: __wprm( 'Slug' ),
            id: 'slug',
            accessor: 'slug',
            sortable: false,
            filterable: false,
            Cell: row => row.value ? he.decode(row.value) : null,
        }];

        return columns;
    }
};