import React, { Fragment } from 'react';
import { NavLink } from 'react-router-dom';
import he from 'he';
 
import Media from 'Modal/general/Media';
import TextFilter from '../general/TextFilter';
import bulkEditCheckbox from '../general/bulkEditCheckbox';
import Api from 'Shared/Api';
import Icon from 'Shared/Icon';
import Tooltip from 'Shared/Tooltip';
import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';
import { askText, deleteTerm, nameTaken, plainName, renameTerm } from '../dialogs';
import actionLabel from '../general/actionLabel';

import '../../../css/admin/manage/taxonomies.scss';

export default {
    getColumns( datatable ) {
        let columns = [
            bulkEditCheckbox( datatable, 'term_id' ),
            {
                Header: __wprm( 'Sort:' ),
                id: 'actions',
                headerClassName: 'wprm-admin-table-help-text',
                sortable: false,
                width: 105,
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
                                    warning: __wprm( 'This will update the term anywhere you are using it. Take note that terms are case insensitive (t and T will be seen as the same term and both get replaced).' ),
                                } ) }
                            />
                            <Icon
                                type="duplicate"
                                title={ `${ __wprm( 'Clone' ) } ${ datatable.props.options.label.singular }` }
                                label={ actionLabel( `${ __wprm( 'Clone' ) } ${ datatable.props.options.label.singular }`, row.original.name ) }
                                onClick={ () => askText( {
                                    title: `${ __wprm( 'Clone' ) } ${ datatable.props.options.label.singular }`,
                                    description: formatText( __wprm( 'Makes a new term with the tooltip of “%name%”. Give it a different name.' ), { name: plainName( row.original.name ) } ),
                                    label: __wprm( 'Name of the new glossary term:' ).replace( /:$/, '' ),
                                    value: plainName( row.original.name ),
                                    required: true,
                                    submitLabel: __wprm( 'Clone' ),
                                    save: ( name, requestOptions ) => Api.manage.cloneTerm( 'glossary_term', row.original.term_id, name, nameTaken( requestOptions, name ) ),
                                    onSaved: () => datatable.refreshData(),
                                } ) }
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
                Header: __wprm( 'Term' ),
                id: 'name',
                accessor: 'name',
                Filter: (props) => (<TextFilter {...props}/>),
                Cell: row => row.value ? he.decode(row.value) : null,
            },{
                Header: __wprm( 'Tooltip' ),
                id: 'tooltip',
                accessor: 'tooltip',
                width: 500,
                Filter: (props) => (<TextFilter {...props}/>),
                Cell: row => {
                    return (
                        <div className="wprm-manage-glossary-tooltip-container">
                            <Icon
                                type="pencil"
                                title={ __wprm( 'Change Tooltip' ) }
                                label={ actionLabel( __wprm( 'Change Tooltip' ), row.original.name ) }
                                onClick={ () => askText( {
                                    title: __wprm( 'Change Tooltip' ),
                                    description: formatText( __wprm( 'What shows when a visitor points at “%name%” in a recipe.' ), { name: plainName( row.original.name ) } ),
                                    label: __wprm( 'Tooltip' ),
                                    type: 'textarea',
                                    value: row.value,
                                    save: ( tooltip, requestOptions ) => Api.manage.changeTermDescription( datatable.props.options.id, row.original.term_id, tooltip, requestOptions ),
                                    onSaved: () => datatable.refreshData(),
                                } ) }
                            />
                            {
                                row.value
                                ?
                                <span dangerouslySetInnerHTML={ { __html: row.value } } />
                                :
                                null
                            }
                        </div>
                    )
                },
            }
        ];

        return columns;
    }
};