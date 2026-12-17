import React from 'react';

import { __wprm } from 'Shared/Translations';
import actionLabel from './actionLabel';

// What a row is called, for the name of its checkbox: its name or title, else its ID.
const rowName = ( row, key ) => {
    const original = row.original || {};
    const name = original.name || original.title || original.recipe_name || original.post_title;
    return name ? name : `#${ original[ key ] }`;
};

const bulkEditCheckbox = ( datatable, key = 'id' ) => ({
    Header: __wprm( 'Bulk Edit' ),
    id: 'bulk_edit',
    className: 'wprm-admin-table-checkbox-container',
    headerClassName: 'wprm-admin-table-checkbox-container',
    sortable: false,
    width: 30,
    Filter: () => (
        <input
            type="checkbox"
            checked={ 1 === datatable.state.selectedAllRows }
            ref={ input => {
                if (input) {
                    input.indeterminate = datatable.state.selectedAllRows === 2;
                }
            }}
            aria-label={ __wprm( 'Select All' ) }
            onChange={ () => datatable.toggleSelectAll() }
        />
    ),
    Cell: (row) => (
        <input
            type="checkbox"
            checked={ true === datatable.state.selectedRows[row.original[ key ]] }
            aria-label={ actionLabel( __wprm( 'Select' ), rowName( row, key ) ) }
            onChange={ () => datatable.toggleSelectRow(row.original[ key ]) }
        />
    ),
});

export default bulkEditCheckbox;