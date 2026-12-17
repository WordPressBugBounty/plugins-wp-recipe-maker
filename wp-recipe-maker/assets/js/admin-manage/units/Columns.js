import React, { Fragment } from 'react';
import he from 'he';
 
import Media from 'Modal/general/Media';
import TextFilter from '../general/TextFilter';
import bulkEditCheckbox from '../general/bulkEditCheckbox';
import Api from 'Shared/Api';
import Helpers from 'Shared/Helpers';
import Icon from 'Shared/Icon';
import Tooltip from 'Shared/Tooltip';
import { __wprm } from 'Shared/Translations';
import { deleteTerm, mergeTermOf, renameTerm } from '../dialogs';
import actionLabel from '../general/actionLabel';

import '../../../css/admin/manage/taxonomies.scss';

export default {
    getColumns( datatable ) {
        const connectorSpacingOptions = [
            { value: 'space-both', label: __wprm( 'Space before and after' ) },
            { value: 'space-before', label: __wprm( 'Space before only' ) },
            { value: 'space-after', label: __wprm( 'Space after only' ) },
            { value: 'no-space', label: __wprm( 'No spaces' ) },
        ];
        const connectorScopeWarning = __wprm( 'This connector is saved for the ingredient unit. Setting or changing it will affect all recipes using this unit.' );
        const connectorSpacingLabel = ( value ) => {
            const option = connectorSpacingOptions.find( ( option ) => option.value === value );
            return option ? option.label : connectorSpacingOptions[0].label;
        };
        const getConnectorElisionNotice = ( connector = '' ) => {
            const normalized = he.decode( `${ connector }`.replace( /<[^>]*>/g, '' ) ).trim().toLowerCase();
            const settings = Helpers.getConnectorElisionSettings();
            const connectors = settings.connectors && 'object' === typeof settings.connectors ? settings.connectors : {};

            if ( ! normalized || ! Object.keys( connectors ).length ) {
                return '';
            }

            if ( connectors[ normalized ] ) {
                return `${ __wprm( 'WPRM can automatically show' ) } "${ connectors[ normalized ] }" ${ __wprm( 'before matching ingredient names. Keep the base connector here so other ingredients can still show' ) } "${ normalized }".`;
            }

            const baseConnector = Object.keys( connectors ).find( ( base ) => {
                return String( connectors[ base ] ).toLowerCase() === normalized;
            });

            if ( baseConnector ) {
                return `${ __wprm( 'Use' ) } "${ baseConnector }" ${ __wprm( 'as the connector. WPRM will automatically show' ) } "${ connectors[ baseConnector ] }" ${ __wprm( 'before matching ingredient names where appropriate.' ) }`;
            }

            return '';
        };
        const openConnectorModal = ( row ) => {
            WPRM_Modal.open( 'input-fields', {
                header: __wprm( 'Change Connector' ),
                warning: connectorScopeWarning,
                fields: [
                    {
                        label: __wprm( 'Connector' ),
                        value: row.original.connector || '',
                        notice: ( fields ) => getConnectorElisionNotice( fields[0].value ),
                    },
                    {
                        label: __wprm( 'Connector Spacing' ),
                        type: 'dropdown',
                        options: connectorSpacingOptions,
                        value: row.original.connector_spacing || 'space-both',
                    },
                    {
                        label: __wprm( 'Pluralize ingredient after connector' ),
                        type: 'checkbox',
                        value: !! row.original.connector_pluralizes_ingredient,
                    },
                ],
                // The window waits for the site and shows a failure itself (admin-modal/input-fields).
                insertCallback: ( args, { onFailure } = {} ) => {
                    return Api.manage.updateTaxonomyMeta(datatable.props.options.id, row.original.term_id, {
                        connector: args.fields[0].value ? args.fields[0].value.trim() : '',
                        connector_spacing: args.fields[1].value || 'space-both',
                        connector_pluralizes_ingredient: !! args.fields[2].value,
                    }, { onFailure }).then( ( saved ) => {
                        if ( saved ) {
                            datatable.refreshData();
                        }
                        return !! saved;
                    } );
                },
            } );
        };
        let columns = [
            bulkEditCheckbox( datatable, 'term_id' ),
            {
                Header: __wprm( 'Sort:' ),
                id: 'actions',
                headerClassName: 'wprm-admin-table-help-text',
                sortable: false,
                width: 100,
                Filter: () => (
                    <div>
                        { __wprm( 'Filter:' ) }
                    </div>
                ),
                Cell: row => (
                    <div className="wprm-admin-manage-actions">
                        <Fragment>
                            <Icon
                                type="pencil"
                                title={ `${ __wprm( 'Rename' ) } ${ datatable.props.options.label.singular }` }
                                label={ actionLabel( `${ __wprm( 'Rename' ) } ${ datatable.props.options.label.singular }`, row.original.name ) }
                                onClick={ () => renameTerm( {
                                    datatable,
                                    term: row.original,
                                    warning: __wprm( 'This will update the unit for all recipes using it. Take note that terms are case insensitive (t and T will be seen as the same unit and both get replaced).' ),
                                } ) }
                            />
                            <Icon
                                type="merge"
                                title={ `${ __wprm( 'Merge' ) } ${ datatable.props.options.label.singular }` }
                                label={ actionLabel( `${ __wprm( 'Merge' ) } ${ datatable.props.options.label.singular }`, row.original.name ) }
                                onClick={ () => mergeTermOf( { datatable, term: row.original } ) }
                            />
                            <Icon
                                type="trash"
                                title={ `${ __wprm( 'Delete' ) } ${ datatable.props.options.label.singular }` }
                                label={ actionLabel( `${ __wprm( 'Delete' ) } ${ datatable.props.options.label.singular }`, row.original.name ) }
                                onClick={ () => deleteTerm( { datatable, term: row.original } ) }
                            />
                        </Fragment>
                    </div>
                ),
            },{
                Header: __wprm( 'ID' ),
                id: 'id',
                accessor: 'term_id',
                width: 65,
                Filter: (props) => (<TextFilter {...props}/>),
            },{
                Header: __wprm( 'Unit' ),
                id: 'name',
                accessor: 'name',
                Filter: (props) => (<TextFilter {...props}/>),
                Cell: row => row.value ? he.decode(row.value) : null,
            },{
                Header: __wprm( 'Plural' ),
                id: 'plural',
                accessor: 'plural',
                width: 200,
                filterEmpty: true,
                Filter: (props) => (<TextFilter {...props}/>),
                Cell: row => {
                    return (
                        <div className="wprm-manage-ingredient-units-group-container">
                            <Icon
                                type="pencil"
                                title={ __wprm( 'Change Plural' ) }
                                label={ actionLabel( __wprm( 'Change Plural' ), row.original.name ) }
                                onClick={() => {
                                    WPRM_Modal.open( 'manage-plural', {
                                        type: datatable.props.options.id,
                                        term: row.original,
                                        closeCallback: () => datatable.refreshData(),
                                    } );
                                }}
                            />
                            {
                                row.value
                                ?
                                <span>{ row.value }</span>
                                :
                                null
                            }
                        </div>
                    )
                },
            },{
                Header: __wprm( 'Connector' ),
                id: 'connector',
                accessor: 'connector',
                // The route can't sort or filter on this (stored per term as meta without a query for it).
                sortable: false,
                filterable: false,
                width: 240,
                Filter: (props) => (<TextFilter {...props}/>),
                Cell: row => {
                    const connector = row.original.connector || '';
                    const values = connector ? [
                        connector,
                        connectorSpacingLabel( row.original.connector_spacing || 'space-both' ),
                    ] : [];

                    if ( connector && row.original.connector_pluralizes_ingredient ) {
                        values.push( __wprm( 'pluralizes ingredient' ) );
                    }

                    return (
                        <div className="wprm-manage-ingredient-units-group-container">
                            <Icon
                                type="pencil"
                                title={ __wprm( 'Change Connector' ) }
                                label={ actionLabel( __wprm( 'Change Connector' ), row.original.name ) }
                                onClick={() => {
                                    openConnectorModal( row );
                                }}
                            />
                            {
                                values.length
                                ?
                                <span>{ values.join( ' / ' ) }</span>
                                :
                                null
                            }
                        </div>
                    )
                },
            },{
                Header: __wprm( 'Recipes' ),
                id: 'count',
                accessor: 'count',
                // Whether a recipe uses the unit, whatever the recipe's status (not the trash).
                filter: {
                    type: 'options',
                    options: [
                        { value: 'unused', label: __wprm( 'Not used by a recipe' ) },
                        { value: 'used', label: __wprm( 'Used by a recipe' ) },
                    ],
                },
                chipLabel: __wprm( 'Used by' ),
                chipWords: { unused: __wprm( 'no recipe' ), used: __wprm( 'one or more recipes' ) },
                width: 65,
                Cell: row => {
                    return (
                        <a href={ `#/recipe/${ datatable.props.options.id }=${ row.original.term_id }` }>{ row.value }</a>
                    )
                }
            }
        ];

        return columns;
    }
};
