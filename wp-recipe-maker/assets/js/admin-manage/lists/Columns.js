import React, { Fragment } from 'react';
 
import TextFilter from '../general/TextFilter';
import Api from 'Shared/Api';
import Icon from 'Shared/Icon';
import { __wprm } from 'Shared/Translations';
import { confirmDelete } from '../dialogs';
import { idOrEmpty } from '../table/exportValues';
import { getItemsExportFields, getItemsSortOptions, getItemsText, getMissingItemsFilter, getParentExportFields, getParentHeaderFilters, getParentName, getParentSortOptions } from '../table/combinedColumns';
import ParentPostCell from '../table/ParentPostCell';
import actionLabel from '../general/actionLabel';
import CopyToClipboardIcon from 'Shared/CopyToClipboardIcon';

import '../../../css/admin/manage/recipes.scss';

export default {
    getColumns( datatable ) {
        const missingItemsFilter = getMissingItemsFilter();
        let columns = [
            {
                Header: __wprm( 'Sort:' ),
                id: 'actions',
                headerClassName: 'wprm-admin-table-help-text',
                sortable: false,
                width: wprm_admin.addons.premium ? 100 : 70,
                Filter: () => (
                    <div>
                        { __wprm( 'Filter:' ) }
                    </div>
                ),
                Cell: row => (
                    <div className="wprm-admin-manage-actions">
                        <Icon
                            type="pencil"
                            title={ __wprm( 'Edit List' ) }
                            label={ actionLabel( __wprm( 'Edit List' ), row.original.name ) }
                            onClick={() => {
                                WPRM_Modal.open( 'list', {
                                    list: row.original,
                                    saveCallback: () => datatable.refreshData(),
                                } );
                            }}
                        />
                        {
                            true === wprm_admin.addons.premium
                            &&
                            <Icon
                                type="duplicate"
                                title={ __wprm( 'Clone List' ) }
                                label={ actionLabel( __wprm( 'Clone List' ), row.original.name ) }
                                onClick={() => {
                                    WPRM_Modal.open( 'list', {
                                        listId: row.original.id,
                                        cloneList: true,
                                        saveCallback: () => datatable.refreshData(),
                                    }, true );
                                }}
                            />
                        }
                        <Icon
                            type="trash"
                            title={ __wprm( 'Delete List' ) }
                            label={ actionLabel( __wprm( 'Delete List' ), row.original.name ) }
                            onClick={ async () => {
                                if ( await confirmDelete( { title: __wprm( 'Delete List' ), name: row.original.name, message: row.original.name ? '' : __wprm( 'Are you sure you want to delete this list?' ) } ) ) {
                                    Api.list.delete(row.original.id).then(() => datatable.refreshData());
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
                Header: __wprm( 'Shortcode' ),
                id: 'shortcode',
                accessor: 'id',
                exportValue: ( id ) => `[wprm-list id="${ id }"]`,
                sortable: false,
                filterable: false,
                width: 200,
                Cell: row => {
                    const shortcode = `[wprm-list id="${ row.value }"]`;

                    return (
                        <div className="wprm-admin-manage-shortcode-container">
                            <CopyToClipboardIcon
                                text={shortcode}
                                type="text"
                            />
                        </div>
                    )
                },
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
            },{
                Header: __wprm( 'Note' ),
                id: 'note',
                accessor: 'note',
                width: 300,
                sortable: false,
                Filter: (props) => (<TextFilter {...props}/>),
            },{
                Header: __wprm( '# Items' ),
                label: __wprm( 'Items' ),
                id: 'nbr_items',
                accessor: 'nbr_items',
                // The total with the internal and external items (the # Internal and # External
                // columns, which a stored layout shows here), sorted and exported in each of
                // those ways.
                fields: [ 'nbr_items', 'nbr_items_internal', 'nbr_items_external', 'missing_items' ],
                exportFields: getItemsExportFields(),
                sortOptions: getItemsSortOptions(),
                // Lists with an item whose recipe or post is gone, in the header's menu.
                headerFilters: [ missingItemsFilter ],
                width: 150,
                filterable: false,
                // "6 items" with "5 internal · 1 external" under it; just "No items" for none.
                // "2 missing" next to the total when items point at a recipe or post that was
                // deleted or is in the trash.
                Cell: row => {
                    const { total, parts, missing, sentence } = getItemsText( row.original );
                    return (
                        <span className={ `wprm-manage-list-items${ missing ? ' wprm-manage-list-items-has-missing' : '' }` } title={ sentence }>
                            <span className="wprm-manage-list-items-line" aria-hidden="true">
                                <span className="wprm-manage-list-items-total">{ total }</span>
                                { missing && <span className="wprm-manage-list-items-missing">{ missing }</span> }
                            </span>
                            { parts && <span className="wprm-manage-list-items-parts wprm-manage-muted" aria-hidden="true">{ parts }</span> }
                            <span className="screen-reader-text">{ sentence }</span>
                        </span>
                    );
                },
            },{
                // Only a filter: lists with an item whose recipe or post was deleted or is in the
                // trash (WPRM_List_Missing_Items). Offered in "+ Filter" and the Items column's
                // header, never a column of its own.
                Header: missingItemsFilter.label,
                id: missingItemsFilter.id,
                accessor: 'missing_items',
                pickable: false,
                sortable: false,
                filter: { type: 'options', options: missingItemsFilter.options },
                chipWords: { yes: __wprm( 'deleted or in the trash' ) },
                exportValue: ( value ) => `${ value || 0 }`,
                width: 120,
            },{
                Header: __wprm( '# Internal' ),
                id: 'nbr_items_internal',
                // Shows in the Items column now; kept for what was stored with it.
                pickable: false,
                accessor: 'nbr_items_internal',
                width: 75,
                filterable: false
            },{
                Header: __wprm( '# External' ),
                id: 'nbr_items_external',
                pickable: false,
                accessor: 'nbr_items_external',
                width: 75,
                filterable: false
            },{
                Header: __wprm( 'Metadata Name' ),
                id: 'metadata_name',
                accessor: 'metadata_name',
                width: 300,
                Filter: (props) => (<TextFilter {...props}/>),
            },{
                Header: __wprm( 'Metadata Description' ),
                id: 'metadata_description',
                accessor: 'metadata_description',
                width: 300,
                Filter: (props) => (<TextFilter {...props}/>),
            },{
                Header: __wprm( 'Parent ID' ),
                id: 'parent_post_id',
                // Shows in the Parent Post column now; kept for what was stored with it, and its
                // filter is still offered.
                pickable: false,
                accessor: 'parent_post_id',
                exportValue: idOrEmpty,
                width: 65,
                Filter: (props) => (<TextFilter {...props}/>),
                Cell: row => {
                    if ( ! row.value ) {
                        return (<div></div>);
                    } else {
                        return (
                            <div>{ row.value }</div>
                        )
                    }
                },
            },{
                Header: __wprm( 'Parent Name' ),
                label: __wprm( 'Parent Post' ),
                id: 'parent_post',
                accessor: 'parent_post',
                // With the post's ID (the Parent ID column, which a stored layout shows here),
                // sorted by it as that column was. The file keeps the names it had.
                fields: [ 'parent_post', 'parent_post_id', 'parent_post_url', 'parent_post_edit_url', 'parent_post_hidden' ],
                exportFields: getParentExportFields( { nameHeader: __wprm( 'Parent Name' ) } ),
                sortOptions: getParentSortOptions(),
                headerFilterAllLabel: __wprm( 'With or without a parent post' ),
                headerFilters: getParentHeaderFilters(),
                width: 300,
                Filter: ({ filter, onChange }) => (
                    <select
                        onChange={event => onChange(event.target.value)}
                        style={{ width: '100%', fontSize: '1em' }}
                        value={filter ? filter.value : 'all'}
                    >
                        <option value="all">{ __wprm( 'Show All' ) }</option>
                        <option value="yes">{ __wprm( 'Has Parent Post' ) }</option>
                        <option value="no">{ __wprm( 'Does not have Parent Post' ) }</option>
                    </select>
                ),
                Cell: row => <ParentPostCell row={ row.original } statuses={ wprm_admin_manage.post_statuses || {} } />,
            },{
                Header: __wprm( 'Parent Post Name' ),
                id: 'parent_post_name',
                // Only a filter: part of the parent post's name, offered in the Parent Post
                // column's header and "+ Filter". Never a column of its own.
                pickable: false,
                accessor: 'parent_post',
                sortable: false,
                filter: { type: 'text' },
                exportValue: ( value, row ) => getParentName( row ),
                width: 200,
                Cell: row => getParentName( row.original ),
            }
        ];

        return columns;
    }
};
