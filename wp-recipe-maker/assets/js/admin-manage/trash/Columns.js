import React from 'react';

import bulkEditCheckbox from '../general/bulkEditCheckbox';
import TextFilter from '../general/TextFilter';
import Api from 'Shared/Api';
import Icon from 'Shared/Icon';
import { __wprm } from 'Shared/Translations';
import { confirmDelete } from '../dialogs';
import actionLabel from '../general/actionLabel';

export default {
    getColumns( recipes ) {
        let columns = [
            bulkEditCheckbox( recipes ),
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
                        type="restore"
                        title={ __wprm( 'Restore Recipe' ) }
                        label={ actionLabel( __wprm( 'Restore Recipe' ), row.original.name ) }
                        onClick={() => {
                            Api.manage.bulkEdit( 'trash', 'trash', [ row.original.id ], { type: 'restore', options: false } ).then(() => recipes.refreshData());
                        }}
                    />
                    <Icon
                        type="trash"
                        title={ __wprm( 'Permanently Delete' ) }
                        label={ actionLabel( __wprm( 'Permanently Delete' ), row.original.name ) }
                        onClick={ async () => {
                            if ( await confirmDelete( { title: __wprm( 'Permanently Delete' ), name: row.original.name, note: __wprm( 'This can’t be undone.' ), confirmLabel: __wprm( 'Delete permanently' ) } ) ) {
                                // Through the Trash route, which only deletes what is still in the trash.
                                Api.manage.bulkEdit( 'trash', 'trash', [ row.original.id ], { type: 'delete', options: false } ).then(() => recipes.refreshData());
                            }
                        } }
                    />
                </div>
            ),
        },{
            Header: __wprm( 'ID' ),
            id: 'id',
            accessor: 'id',
            width: 65,
            Filter: (props) => (<TextFilter {...props}/>),
        },{
            Header: __wprm( 'Date' ),
            id: 'date',
            dateFormat: 'date',
            accessor: 'date',
            width: 150,
            Filter: (props) => (<TextFilter {...props}/>),
        },{
            Header: __wprm( 'Name' ),
            id: 'name',
            accessor: 'name',
            width: 300,
            Filter: (props) => (<TextFilter {...props}/>),
        }]

        return columns;
    }
};
