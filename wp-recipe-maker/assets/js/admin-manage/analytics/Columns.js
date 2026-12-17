import React from 'react';
import he from 'he';

import TextFilter from '../general/TextFilter';
import DetailsList from '../general/DetailsList';
import bulkEditCheckbox from '../general/bulkEditCheckbox';
import Api from 'Shared/Api';
import Icon from 'Shared/Icon';
import { detailsToText, idWithName } from '../table/exportValues';
import { __wprm } from 'Shared/Translations';
import { confirmDelete } from '../dialogs';
import actionLabel from '../general/actionLabel';

export default {
    getColumns( datatable ) {
        let columns = [
            bulkEditCheckbox( datatable ),
            {
                Header: __wprm( 'Sort:' ),
                id: 'actions',
                headerClassName: 'wprm-admin-table-help-text',
                sortable: false,
                width: 40,
                Filter: () => (
                    <div>
                        { __wprm( 'Filter:' ) }
                    </div>
                ),
                Cell: row => (
                    <div className="wprm-admin-manage-actions">
                        <Icon
                            type="trash"
                            title={ __wprm( 'Delete Action' ) }
                            label={ actionLabel( __wprm( 'Delete Action' ), [ row.original.recipe, row.original.created_at ].filter( Boolean ).join( ', ' ) ) }
                            onClick={ async () => {
                                if ( await confirmDelete( { title: __wprm( 'Delete Action' ), message: __wprm( 'Are you sure you want to delete this action?' ) } ) ) {
                                    Api.analytics.delete(row.original.id).then(() => datatable.refreshData());
                                }
                            } }
                        />
                    </div>
                ),
            },{
                Header: __wprm( 'Date' ),
                id: 'created_at',
                dateFormat: 'datetime',
                accessor: 'created_at',
                width: 150,
                Filter: (props) => (<TextFilter {...props}/>),
            },{
                Header: __wprm( 'Action' ),
                id: 'type',
                accessor: 'type',
                width: 175,
                sortable: false,
                Filter: (props) => (<TextFilter {...props}/>),
                // Every share button and the Pin button together.
                filterChoices: [ { value: 'is:share', label: __wprm( 'is a share or a pin' ) } ],
            },{
                Header: __wprm( 'Action Details' ),
                id: 'meta',
                accessor: 'meta',
                exportValue: detailsToText,
                width: 200,
                sortable: false,
                filterable: false,
                Cell: row => <DetailsList value={ row.value } />,
            },{
                Header: __wprm( 'Recipe ID' ),
                id: 'recipe_id',
                // The server filters an ID on digits only.
                filterNumeric: true,
                accessor: 'recipe_id',
                exportValue: idWithName( 'recipe' ),
                width: 350,
                Filter: (props) => (<TextFilter {...props}/>),
                Cell: row => {
                    if ( ! row.value || '0' === row.value ) {
                        return (<div></div>);
                    }

                    const label = `${ row.value } - ${ row.original.recipe ? row.original.recipe : __wprm( 'n/a' ) }`;
                    return (
                        <div>
                            {
                                row.original.recipe
                                ?
                                <a
                                    href="#"
                                    onClick={(e) => {
                                        e.preventDefault();
                                        WPRM_Modal.open( 'recipe', {
                                            recipeId: row.value,
                                            saveCallback: () => datatable.refreshData(),
                                        } );
                                    }}
                                >{ label }</a>
                                :
                                label
                            }
                        </div>
                    )
                },
            },{
                Header: __wprm( 'Parent Post ID' ),
                id: 'post_id',
                // The server filters an ID on digits only.
                filterNumeric: true,
                accessor: 'post_id',
                exportValue: idWithName( 'post' ),
                width: 350,
                Filter: (props) => (<TextFilter {...props}/>),
                Cell: row => {
                    if ( ! row.value || '0' === row.value ) {
                        return (<div></div>);
                    }

                    const label = `${ row.value } - ${ row.original.post ? row.original.post : __wprm( 'n/a' ) }`;
                    return (
                        <div>
                            {
                                row.original.post_link
                                ?
                                <a href={ he.decode( row.original.post_link ) } target="_blank">{ label }</a>
                                :
                                label
                            }
                        </div>
                    )
                },
            },{
                Header: __wprm( 'User ID' ),
                id: 'user_id',
                // The server filters an ID on digits only.
                filterNumeric: true,
                accessor: 'user_id',
                exportValue: idWithName( 'user' ),
                width: 150,
                Filter: (props) => (<TextFilter {...props}/>),
                Cell: row => {
                    if ( ! row.value || '0' === row.value ) {
                        return (<div></div>);
                    }

                    const label = `${ row.value } - ${ row.original.user ? row.original.user : __wprm( 'n/a' ) }`;
                    return (
                        <div>
                            {
                                row.original.user_link
                                ?
                                <a href={ he.decode( row.original.user_link ) } target="_blank">{ label }</a>
                                :
                                label
                            }
                        </div>
                    )
                },
            },{
                Header: __wprm( 'Visitor UID' ),
                id: 'visitor_id',
                accessor: 'visitor_id',
                width: 175,
                Filter: (props) => (<TextFilter {...props}/>),
            },{
                Header: __wprm( 'Visitor Details' ),
                id: 'visitor',
                accessor: 'visitor',
                exportValue: detailsToText,
                width: 200,
                sortable: false,
                filterable: false,
                Cell: row => <DetailsList value={ row.value } />,
            },
        ];

        return columns;
    }
};