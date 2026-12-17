import React from 'react';

import bulkEditCheckbox from '../general/bulkEditCheckbox';
import TextFilter from '../general/TextFilter';
import Api from 'Shared/Api';
import Icon from 'Shared/Icon';
import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';
import { confirmDelete, plainName } from '../dialogs';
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
                        type="eye"
                        title={ __wprm( 'View Revision' ) }
                        label={ actionLabel( __wprm( 'View Revision' ), [ row.original.post_title, row.original.post_date ].filter( Boolean ).join( ', ' ) ) }
                        onClick={() => {
                            WPRM_Modal.open( 'recipe', {
                                recipeId: row.original.post_parent,
                                revisionId: row.original.id,
                                saveCallback: () => recipes.refreshData(),
                            } );
                        }}
                    />             
                    <Icon
                        type="trash"
                        title={ __wprm( 'Delete Revision' ) }
                        label={ actionLabel( __wprm( 'Delete Revision' ), [ row.original.post_title, row.original.post_date ].filter( Boolean ).join( ', ' ) ) }
                        onClick={ async () => {
                            if ( await confirmDelete( { title: __wprm( 'Delete Revision' ), message: formatText( __wprm( 'Are you sure you want to delete this revision of “%name%”?' ), { name: plainName( row.original.post_title ) } ), note: __wprm( 'The recipe itself stays as it is.' ) } ) ) {
                                Api.recipe.deleteRevision(row.original.id).then(() => recipes.refreshData());
                            }
                        } }
                    />
                </div>
            ),
        },{
            Header: __wprm( 'Recipe ID' ),
            id: 'recipe_id',
            accessor: 'post_parent',
            width: 75,
            Filter: (props) => (<TextFilter {...props}/>),
        },{
            Header: __wprm( 'Revision ID' ),
            id: 'id',
            accessor: 'id',
            width: 75,
            Filter: (props) => (<TextFilter {...props}/>),
        },{
            Header: __wprm( 'Date' ),
            id: 'date',
            dateFormat: 'datetime',
            accessor: 'post_date',
            width: 150,
            Filter: (props) => (<TextFilter {...props}/>),
        },{
            Header: __wprm( 'Name' ),
            id: 'name',
            accessor: 'post_title',
            Filter: (props) => (<TextFilter {...props}/>),
        },{
            Header: __wprm( 'Recipe Data Size' ),
            id: 'recipe_data',
            accessor: 'recipe_data',
            // The size the cell shows, not a field of the recipe.
            exportValue: ( data ) => Math.max( JSON.stringify( data ).length - JSON.stringify( wprm_admin_modal.recipe ).length, 0 ),
            sortable: false,
            filterable: false,
            width: 150,
            Cell: row => {
                const emptyRecipeLength = JSON.stringify( wprm_admin_modal.recipe ).length;
                const revisionRecipeLength = JSON.stringify( row.value ).length;

                return (
                    <div>
                        { Math.max(revisionRecipeLength - emptyRecipeLength, 0 ).toLocaleString() }
                    </div>
                )
            },
        }]

        return columns;
    }
};