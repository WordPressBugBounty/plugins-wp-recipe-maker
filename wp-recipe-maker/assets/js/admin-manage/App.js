import React, { useEffect } from 'react';
import { Route } from 'react-router-dom';

import Navigation from './Navigation';
import Notices from './Notices';
import DataTable from './DataTable';
import ShoppingGroups from './ShoppingGroups';
import RecipeChecks from './recipes/RecipeChecks';
import EmailContactsPage from './email-contacts/Page';
import ErrorBoundary from 'Shared/ErrorBoundary';
import { migrateLocalStorage } from './preferences';
import { getFixedFilters } from './table/fixedFilters';
import { getCameFrom } from './table/sessionState';
import { getInAppPath, navigate, setRouterHistory } from './table/navigate';
import { getTableName } from './tables';
import { __wprm } from 'Shared/Translations';

import '../../css/admin/manage/app.scss';
import defaultDatatables from './DataTableConfig';
const { hooks } = WPRecipeMakerAdmin['wp-recipe-maker/dist/shared'];

/**
 * The fixed filter of a link like #/rating/recipe_id=12, as [ key, value ].
 *
 * @param {string} param Second part of the path.
 * @return {Array|false} Filter.
 */
const parseFilter = ( param ) => {
    if ( ! param ) {
        return false;
    }
    const parts = param.split( '=' );
    return 2 === parts.length ? parts : false;
};

/**
 * The table a path opens: its key, also for older links that name a taxonomy without its
 * prefix (#/course). Unknown tables open Recipes.
 *
 * @param {Object} datatables Tables by key.
 * @param {string} param      First part of the path.
 * @return {string} Table key.
 */
const resolveType = ( datatables, param ) => {
    if ( param && Object.prototype.hasOwnProperty.call( datatables, param ) ) {
        return param;
    }
    if ( param && Object.prototype.hasOwnProperty.call( datatables, `tag_${ param }` ) ) {
        return `tag_${ param }`;
    }
    return 'recipe';
};

const typeOfPath = ( datatables, path ) => resolveType( datatables, `${ path || '' }`.replace( /^\/+/, '' ).split( '/' )[0] );

/**
 * The Manage page: navigation on top, then the open table.
 *
 * Links of every version keep working: #/ and #/<table>, #/<table>/<key>=<value> with a fixed
 * filter, and ?action=create or ?action=edit&recipe_id=… (handled by the table).
 */
const App = () => {
    const datatables = { ...hooks.applyFilters( 'datatables', defaultDatatables ) };
    datatables['recipe-checks'] = {
        group: 'recipes',
        label: { singular: __wprm( 'Recipe check' ), plural: __wprm( 'Recipe checks' ) },
        page: RecipeChecks,
    };
    if ( wprm_admin_manage.shopping_group_suggestions && wprm_admin.addons.elite ) {
        datatables['shopping-groups'] = {
            group: 'fields',
            label: { singular: __wprm( 'Shopping List Group' ), plural: __wprm( 'Shopping List Groups' ) },
            page: ShoppingGroups,
        };
    }
    if ( wprm_admin_manage.email_collection && wprm_admin_manage.email_collection.can_manage ) {
        // Administrator-only table with its own private data source; see email-contacts/Page.js (keep parent and title in sync).
        datatables['email-contacts'] = { parent: __wprm( 'Features' ), title: __wprm( 'Collected Emails' ), label: { singular: __wprm( 'Collected Email' ), plural: __wprm( 'Collected Emails' ) }, page: EmailContactsPage };
    }
    migrateLocalStorage( datatables );

    // Links of this page to another table or a fixed filter (like a recipe's ratings) go through
    // the router, so their entry in the history knows where it came from (table/navigate.js).
    useEffect( () => {
        const container = document.getElementById( 'wprm-admin-manage' );
        if ( ! container ) {
            return undefined;
        }
        const onClick = ( event ) => {
            const path = getInAppPath( event );
            if ( path ) {
                event.preventDefault();
                navigate( path );
            }
        };
        container.addEventListener( 'click', onClick );
        return () => container.removeEventListener( 'click', onClick );
    }, [] );

    return (
        <ErrorBoundary module="Manage">
            <Route path="/:type?/:filter?" render={ ( { match, history, location } ) => {
                setRouterHistory( history );
                const type = resolveType( datatables, match.params.type );

                const options = datatables[ type ];
                let filter = parseFilter( match.params.filter );
                // The link's filter as given, for the key: the same link mounts the table once.
                const linkFilter = filter;

                // Some links open a view with ordinary filters instead of a fixed filter, like the
                // older links to Amazon products of equipment (options.linkOpening).
                const opening = filter && options && ! options.page && 'function' === typeof options.linkOpening ? options.linkOpening( filter ) : null;
                if ( opening ) {
                    filter = false;
                }

                // A filter the table's route doesn't apply would show in a chip while every row
                // shows: open the table without it.
                const supported = getFixedFilters( options );
                if ( filter && ! options.page && true !== supported && ! ( Array.isArray( supported ) && supported.includes( filter[0] ) ) ) {
                    filter = false;
                    window.setTimeout( () => history.replace( 'recipe' === type ? '/' : `/${ type }` ), 0 );
                }
                const onRemoveFilter = () => history.push( 'recipe' === type ? '/' : `/${ type }` );
                // A new table, or another fixed filter, is mounted fresh (and finds back the
                // state it was left in this session, see table/sessionState.js).
                const key = `${ type }/${ linkFilter ? linkFilter.join( '=' ) : '' }`;

                // A link with a fixed filter followed from another table: offer to go back there.
                // Its entry in the history knows where it came from; that is the entry before it,
                // so "Back to …" goes back, and Back and Forward stay as they were.
                const path = location.pathname;
                const came = filter ? getCameFrom( path ) : null;
                const fromType = came ? typeOfPath( datatables, came.from ) : null;
                const backTo = came && fromType !== type ? {
                    label: 'recipe' === fromType ? __wprm( 'Recipes' ) : getTableName( fromType, datatables[ fromType ] ),
                    onBack: () => ( came.previous ? history.goBack() : navigate( came.from ) ),
                } : null;

                // A filter on a field the table has no column for, like the recipes of a unit: the
                // chip names the table of that field instead of its key.
                const filterTable = filter ? Object.values( datatables ).find( ( table ) => table && table.id === filter[0] && table.label ) : null;
                const filterLabel = filterTable ? filterTable.label.plural : null;

                return (
                    <>
                        <div id="wprm-admin-manage-header">
                            <Navigation datatables={ datatables } current={ type } />
                            <Notices />
                        </div>
                        <div id="wprm-admin-manage-content">
                            {
                                options && options.page
                                ?
                                React.createElement( options.page, { key, filter, onRemoveFilter, backTo } )
                                :
                                <DataTable
                                    key={ key }
                                    type={ type }
                                    filter={ filter }
                                    opening={ opening }
                                    onRemoveFilter={ onRemoveFilter }
                                    backTo={ backTo }
                                    filterLabel={ filterLabel }
                                    options={ options }
                                />
                            }
                        </div>
                    </>
                );
            } } />
        </ErrorBoundary>
    );
};

export default App;
