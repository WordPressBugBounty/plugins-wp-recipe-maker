import React, { Component, useEffect, useRef, useState } from 'react';
import he from 'he';
import { getFixedFilters } from './table/fixedFilters';
import { activeCheck } from './recipes/archiveChecks';
import { DEFAULT_PINS, countsItsRows, getNewRowText, setTableCount, tracksNewRows } from './tables';

import '../../css/admin/manage/shell.scss';

import { __wprm } from 'Shared/Translations';
import Api from 'Shared/Api';
import ApiWrapper from 'Shared/ApiWrapper';
import ErrorBoundary from 'Shared/ErrorBoundary';
import { downloadToCsv } from 'Shared/CSV';

import FirstRecipeEmptyState from './recipes/FirstRecipeEmptyState';
import { getQueueChecks, getQueueStart, openRecipeQueue } from '../admin-modal/recipe/queue/open';
import { alertDialog, confirmDialog } from '../admin-modal/general/Dialog';

import Grid, { measureFit } from './table/Grid';
import IconStyle from './table/IconStyle';
import ColumnsPanel from './table/ColumnsPanel';
import Views, { SaveViewButton } from './table/Views';
import ManageIcon from './table/icons';
import SearchInput from './table/SearchInput';
import Tip from './table/Tip';
import { Menu } from './table/Popover';
import { AddFilter, FilterChip, getTermName } from './table/Filters';
import { AddColumn, Pagination, PAGE_SIZES, SelectionBar, TrashedBar } from './table/Parts';
import { UTILITY_COLUMNS, asksForEmpty, getText, isMeaningfulFilterValue, normalizeColumn, renderCell } from './table/columns';
import { getExportGroupChoice, getExportGroups, getExportParts } from './table/export';
import * as preferences from './preferences';
import { mergeTermsOf } from './dialogs';
import { getPlace, getTableState, setTableState } from './table/sessionState';
import { foldIds, foldWidths, getFolds, unfoldIds, withHeaderFilters } from './table/foldColumns';

/**
 * One shell for every table of the Manage page (docs/plans/archive/20.0.0-manage-page.md).
 *
 * A table is described by its options in DataTableConfig.js (or added through the
 * `datatables` filter). What the shell reads, besides what it always did (id, route, label,
 * bulkEdit, createButton, urlAction, selectedColumns, defaultSort, columns.getColumns):
 *
 * - primaryColumn:  id of the column that stays first; 'name' when there is one.
 * - defaultColumns: shown columns, in order, before a user changes them.
 * - defaultHidden:  columns left out of those, for a table that shows all its columns
 *                   (selectedColumns: false) but one or two, like the ID of a term.
 * - views:          views that come with the table, [ { id, name, filters, search, sort } ],
 *                   or false for none.
 * - search:         'server' when the route takes `search`, { filter: id } to search through a
 *                   text filter, or false. A text filter on `name` is used when not set.
 * - searchPlaceholder, oftenFiltered, oftenAdded: texts and short lists for the toolbar.
 * - rowActions:     ( row, datatable ) => [ { id, label, icon, onSelect, danger, disabled } ]
 *                   for the "⋯" menu of a row; read from the old `actions` column otherwise.
 * - openRow:        ( row, datatable ) => void, what clicking the name does.
 * - renderPrimary:  ( row, datatable, cell ) => what the first column shows.
 * - peek:           component of a read-only panel about one row ("Quick look"), opened with
 *                   the eye button of a row: ( { row, position, total, canPrevious, canNext,
 *                   busy, onPrevious, onNext, onClose, datatable } ).
 * - countSets:      true when the route can count filter sets (count_sets), for counts next
 *                   to views and filter choices.
 * - getMatchingIds: ( datatable ) => Promise of every id that matches, for "select all".
 * - mergeTerms:     true for a table of terms that can be merged: "Merge..." for ticked rows.
 * - fixedFilters:   keys of a link's fixed filter (#/table/key=value) the route applies, or
 *                   true for any. A link with another key opens the table without it (App.js).
 * - maxSelection:   most rows the table's actions take at once: "Select all that match" isn't
 *                   offered when more match.
 * - shareViews:     false for a table not everyone with Manage access can open: its views
 *                   can't be saved for the other users (the server only gives a table's views
 *                   to who can open it, WPRM_Api_Manage_Preferences::can_open_table()).
 * - linkOpening:    ( [ key, value ] ) => { view, filters, columns? } or null: a link with that fixed filter
 *                   opens this view with these filters instead, as ordinary filters (App.js).
 * - foldColumns:    { into, ids }, or a list of them: stored columns that show as the one `into`
 *                   column, while the table has it (table/foldColumns.js). The stored layout, and
 *                   with it the CSV export, keeps them as they are.
 * - Kept from before for tables that bring their own page: rowKey, stringIds, fetchData,
 *   csvExport, headerLinks, headerButtons, totalsExtra, noDataText, bulkEdit.open.
 * - viewCounts:     ( views, datatable ) => counts per view id, for a table that knows them
 *                   without asking the route (Collected Emails).
 *
 * Methods other code calls: refreshData(), getSelectedRows(), getSelectionIds() (the ticked
 * rows or every row "Select all that match" got), getMeaningfulFilters(), clearSelection(),
 * and setState( { selectedRows: {}, selectedAllRows: 0 } ).
 */

const exportPageSize = 500;
// The export window's choice of fields for a column that writes several (exportFields), per
// table, while the page is open: { table: { columnId: [ keys ] } }.
const exportDetailsByTable = {};
const MAX_MATCHING = 20000;
let urlActionDone = false;

const equal = ( a, b ) => JSON.stringify( a ) === JSON.stringify( b );

const stripTags = ( value ) => `${ value || '' }`.replace( /<[^>]*>/g, '' ).trim();

// The value of a link's fixed filter as it is meant: the address may hold it encoded.
const decodeFixedValue = ( value ) => {
    try {
        return decodeURIComponent( `${ value }` );
    } catch ( error ) {
        return `${ value }`;
    }
};

/**
 * Whether something rendered holds a link, button or field of its own: then it can't go inside
 * the button that opens the row. Components that aren't plain elements count as interactive.
 */
const hasInteractive = ( node ) => {
    if ( Array.isArray( node ) ) {
        return node.some( hasInteractive );
    }
    if ( ! React.isValidElement( node ) ) {
        return false;
    }
    if ( 'string' !== typeof node.type && React.Fragment !== node.type ) {
        return true;
    }
    if ( [ 'a', 'button', 'input', 'select', 'textarea' ].includes( node.type ) || node.props.onClick ) {
        return true;
    }
    return hasInteractive( node.props.children );
};

// Every icon an old `actions` cell uses, as the icon of its menu item or button.
const legacyIcons = {
    pencil: 'edit',
    edit: 'edit',
    print: 'print',
    duplicate: 'duplicate',
    trash: 'trash',
    delete: 'trash',
    eye: 'eye',
    merge: 'merge',
    restore: 'restore',
    reload: 'reload',
    checkmark: 'check',
    'checkbox-alternate': 'post',
    lock: 'lock',
};

/**
 * Turn the icons of an old `actions` cell into menu items: every element with an onClick and
 * a title is an action, an icon without one (like a lock) is shown as unavailable.
 */
const getLegacyActions = ( element ) => {
    const items = [];
    const walk = ( node ) => {
        if ( Array.isArray( node ) ) {
            node.forEach( walk );
            return;
        }
        if ( ! React.isValidElement( node ) ) {
            return;
        }
        const { props } = node;
        const label = props.title || props[ 'aria-label' ];
        if ( label && ( props.onClick || 'lock' === props.type ) ) {
            items.push( {
                id: `legacy-${ items.length }`,
                label: getText( label ) || `${ label }`,
                // The accessible name with the row's object ("Delete Rating: Pancakes, Ann"), when the icon has one.
                name: props.label && props.title ? `${ props.label }` : '',
                icon: legacyIcons[ props.type ] || null,
                type: props.type,
                indent: ! legacyIcons[ props.type ],
                danger: 'trash' === props.type || 'delete' === props.type,
                disabled: ! props.onClick,
                onSelect: props.onClick ? () => props.onClick() : () => {},
            } );
            return;
        }
        walk( props.children );
    };
    walk( element );
    return items;
};

// The view that shows everything: always there, never filtered (also on the server).
const ALL_VIEW = 'all';

// A row with at most this many actions shows them as icon buttons instead of the "⋯" menu.
const INLINE_ACTIONS = 3;

/**
 * The actions of a row, without separators and headings, the destructive ones last.
 *
 * @param {Array} items Menu items.
 * @return {Array} Actions.
 */
const getActionList = ( items ) => {
    const actions = ( items || [] ).filter( ( item ) => item && ! item.separator && ! item.heading );
    return [ ...actions.filter( ( item ) => ! item.danger ), ...actions.filter( ( item ) => item.danger ) ];
};

/**
 * A few actions of a row, as icon buttons with a tooltip and an accessible name (in the
 * place of the "⋯" menu, docs/plans/archive/20.0.0-manage-page.md, feedback round).
 */
const RowActions = ( { actions, rowLabel, disabled } ) => (
    <span className="wprm-manage-row-actions" role="group" aria-label={ `${ __wprm( 'Actions for' ) } ${ rowLabel }` }>
        {
            actions.map( ( action ) => (
                <Tip key={ action.id } text={ action.label } wrap={ !! action.disabled }>
                    <button
                        type="button"
                        className={ `wprm-manage-icon-button wprm-manage-row-action${ action.danger ? ' wprm-manage-row-action-danger' : '' }` }
                        aria-label={ action.name || ( rowLabel ? `${ action.label }: ${ rowLabel }` : action.label ) }
                        data-id={ action.id }
                        disabled={ disabled || !! action.disabled }
                        onClick={ () => action.onSelect() }
                    >
                        <ManageIcon type={ action.icon || 'more' } />
                    </button>
                </Tip>
            ) )
        }
    </span>
);

/**
 * The "⋯" menu of a row (docs/plans/archive/20.0.0-manage-page.md, decision 4).
 */
const RowMenu = ( { label, getItems, disabled } ) => {
    const button = useRef( null );
    const [ open, setOpen ] = useState( false );

    // The row is being replaced by the rows of a new search or page: close its menu.
    useEffect( () => {
        if ( disabled ) {
            setOpen( false );
        }
    }, [ disabled ] );

    return (
        <span className="wprm-manage-row-menu">
            <button ref={ button } type="button" className="wprm-manage-icon-button" aria-label={ label } aria-haspopup="menu" aria-expanded={ open } disabled={ disabled } onClick={ () => setOpen( ! open ) }>
                <ManageIcon type="more" />
            </button>
            { open && ! disabled && <Menu anchor={ button } onClose={ () => setOpen( false ) } align="right" label={ label } items={ getItems() } /> }
        </span>
    );
};

/**
 * The toolbar's "+ Filter" button and its popover.
 */
const FilterButton = ( props ) => {
    const button = useRef( null );
    const [ open, setOpen ] = useState( false );

    // A column's header menu can open the filter of that column here.
    props.registerOpener( ( id ) => {
        props.setPreselect( id );
        setOpen( true );
    } );

    return (
        <>
            <button ref={ button } type="button" className={ `wprm-manage-button${ open ? ' wprm-manage-button-open' : '' }` } aria-haspopup="dialog" aria-expanded={ open } onClick={ () => { props.setPreselect( null ); setOpen( ! open ); } }>
                <ManageIcon type="plus" />
                { __wprm( 'Filter' ) }
            </button>
            <AddFilter { ...props } buttonRef={ button } open={ open } setOpen={ setOpen } />
        </>
    );
};

export default class DataTable extends Component {
    constructor( props ) {
        super( props );

        this.scrollRef = React.createRef();
        this.rootRef = React.createRef();
        this.searchTimer = null;
        this.checksTimer = null;
        // Every load gets a number; only the answer to the latest one is shown.
        this.latestRequest = 0;
        // Changes with every change of the selection, so a slow "select all" can tell it's outdated.
        this.selectionVersion = 0;
        this.selectedData = {};

        this.refreshData = this.refreshData.bind( this );
        this.fetchData = this.fetchData.bind( this );
        this.updateHeight = this.updateHeight.bind( this );
        this.openExportModal = this.openExportModal.bind( this );
        this.exportToCsv = this.exportToCsv.bind( this );

        this.state = this.getInitialState();
    }

    /**
     * Columns, layout, views and the first view, from the table options and this user's preferences.
     */
    getInitialState() {
        const options = this.props.options;
        const pageSize = preferences.getPageSize() || 25;

        if ( ! this.requirementMet() ) {
            return { columns: [], layout: { columns: [], widths: {} }, views: [], activeView: null, filters: [], search: '', sort: [], page: 0, pageSize, data: [], loading: false };
        }

        const definitions = options.columns && options.columns.getColumns ? options.columns.getColumns( this ) : [];
        this.legacyActionsColumn = definitions.find( ( column ) => 'actions' === column.id ) || null;

        const defaultGroup = options.label ? options.label.singular : __wprm( 'General' );
        const columns = definitions
            .filter( ( column ) => column && column.id && ! UTILITY_COLUMNS.includes( column.id ) )
            .map( ( column ) => normalizeColumn( column, defaultGroup ) );

        // The column that names a row stays first: the one the table says, or a name-like one.
        const namedId = [ options.primaryColumn, 'name', 'label', 'title', 'term', 'display_name' ]
            .find( ( id ) => id && columns.find( ( column ) => column.id === id ) );
        this.primaryId = namedId || ( columns[0] ? columns[0].id : null );
        this.primaryIsName = !! namedId;

        // A column's default width: the table's choice for its typical content, or the width of
        // the column definition. The first column holds the name and the row actions.
        const defaultWidths = options.defaultWidths || {};
        columns.forEach( ( column ) => {
            if ( defaultWidths[ column.id ] ) {
                column.width = defaultWidths[ column.id ];
            } else if ( column.id === this.primaryId ) {
                column.width = Math.max( column.width, 240 );
            }
        } );

        const views = this.getViews( columns );
        const first = this.getOpeningView( views );
        const layout = ( first && first.layout ) || preferences.getLayout( this.props.type ) || this.getDefaultLayout( columns );

        // The columns as the open view showed them when it was opened: a view without columns of
        // its own counts as changed, and can be saved as a new view, once they differ from this.
        this.baseLayout = this.cleanLayout( layout, columns );

        let opening = {
            layout: this.baseLayout,
            activeView: first ? first.id : null,
            filters: first ? [ ...( first.filters || [] ) ] : [],
            search: first ? first.search || '' : '',
            sort: first && first.sort && first.sort.length ? first.sort : this.getDefaultSort(),
            page: 0,
        };

        // A link that opens a view with filters of its own (options.linkOpening), like the one in
        // Amazon's notification emails: those filters show and can be changed, whatever the
        // table was left with.
        const linked = this.getLinkOpening( views, columns );
        // Where the user left this table in this browser session (feedback round, item 7).
        const left = linked ? null : this.getLeftState( views, columns );
        this.openedByLink = !! linked;
        if ( linked ) {
            if ( linked.view !== first ) {
                this.baseLayout = this.cleanLayout( ( linked.view && linked.view.layout ) || preferences.getLayout( this.props.type ) || this.getDefaultLayout( columns ), columns );
            }
            opening = {
                ...opening,
                layout: linked.columns ? this.cleanLayout( { columns: linked.columns }, columns ) : this.baseLayout,
                activeView: linked.view ? linked.view.id : null,
                filters: linked.filters,
                search: '',
                sort: linked.view && linked.view.sort && linked.view.sort.length ? linked.view.sort : this.getDefaultSort(),
            };
        } else if ( left ) {
            const view = views.find( ( entry ) => entry.id === left.activeView ) || null;
            if ( view !== first ) {
                this.baseLayout = this.cleanLayout( ( view && view.layout ) || preferences.getLayout( this.props.type ) || this.getDefaultLayout( columns ), columns );
            }
            opening = { ...opening, ...left, layout: left.layout ? this.cleanLayout( left.layout, columns ) : this.baseLayout };
        }

        return {
            columns,
            ...opening,
            views,
            searchInput: opening.search,
            pageSize: PAGE_SIZES.includes( pageSize ) ? pageSize : 25,
            data: [],
            pages: 0,
            countFiltered: false,
            countTotal: false,
            fixedFilterTerm: '',
            // What the marked rows are new since ('visit', 'update' or 'start'), on a table that
            // says which rows came in since this user last opened it.
            newSince: 'visit',
            loading: true,
            loadError: false,
            // What the shown rows answer (getRowsKey()): until a load for the current search,
            // filters, sort and page is back, they can't be used (isStale()).
            shownKey: null,
            // Matching rows this user may change, when some can only be viewed (recipes).
            editableCount: null,
            approximate: false,
            // The search only looked at the newest parent posts with a matching title.
            parentSearchLimited: false,
            checksPending: 0,
            checksFailed: 0,
            checksFailedNames: [],
            checksStalled: false,
            selectedRows: {},
            selectedAllRows: 0,
            // "Select all that match": the ids the server gave, the set every action uses.
            allMatching: false,
            matchingIds: null,
            matchingSkipped: 0,
            matchingLimited: false,
            selectingAll: false,
            panelOpen: false,
            exporting: false,
            queueLoading: false,
            viewCounts: {},
            preselectFilter: null,
            busyMessage: '',
            // Rows just moved to the trash, [ { id, name } ]: the table offers "Undo" for them.
            trashed: [],
            restoring: false,
        };
    }

    componentDidMount() {
        if ( ! this.requirementMet() ) {
            return;
        }

        this.fetchData();
        this.fetchViewCounts();
        // Opened by a link with filters of its own: that is where the table was left now.
        if ( this.openedByLink ) {
            this.rememberState();
        }
        this.unsubscribe = preferences.subscribe( () => this.onPreferencesChange() );
        window.addEventListener( 'resize', this.updateHeight );
        this.updateHeight();
        // Notices above the table (and a dismissed one) change where the table starts.
        const header = document.getElementById( 'wprm-admin-manage-header' );
        if ( header && 'undefined' !== typeof ResizeObserver ) {
            this.headerObserver = new ResizeObserver( () => this.updateHeight() );
            this.headerObserver.observe( header );
        }

        // ?action=create opens the create button, other actions go to the table, like opening a recipe.
        const urlParams = new URLSearchParams( window.location.search );
        const action = urlParams.get( 'action' );

        if ( action && ! urlActionDone ) {
            urlActionDone = true;
            if ( 'create' === action && this.props.options.createButton ) {
                setTimeout( () => this.props.options.createButton( this ) );
            } else if ( 'create' !== action && this.props.options.urlAction ) {
                const actionParams = new URLSearchParams( urlParams );
                setTimeout( () => {
                    if ( ! this.unmounted ) { this.props.options.urlAction( this, actionParams ); }
                } );
            }
        }

        if ( window.history.replaceState && ( urlParams.has( 'action' ) || urlParams.has( 'recipe_id' ) || urlParams.has( 'group' ) ) ) {
            urlParams.delete( 'action' );
            urlParams.delete( 'recipe_id' );
            if ( 'new_from_revision' === action ) { urlParams.delete( 'revision_id' ); }
            urlParams.delete( 'group' );
            const searchString = urlParams.toString().length > 0 ? '?' + urlParams.toString() : '';
            window.history.replaceState( window.history.state, '', window.location.pathname + searchString + window.location.hash );
        }
    }

    componentDidUpdate( prevProps, prevState ) {
        if ( prevState.filters !== this.state.filters || prevState.loading !== this.state.loading || prevState.panelOpen !== this.state.panelOpen || prevState.selectedAllRows !== this.state.selectedAllRows ) {
            this.updateHeight();
        }
        if ( [ 'activeView', 'filters', 'search', 'sort', 'page', 'layout' ].some( ( key ) => prevState[ key ] !== this.state[ key ] ) ) {
            this.rememberState();
        }
        // Quick look: other rows arrived. After a step past the page, its first or last row is
        // the one to show; a row that is no longer listed closes the panel.
        if ( this.state.peekKey && prevState.data !== this.state.data ) {
            const rows = this.state.data;
            if ( this.state.peekPending ) {
                const row = 'first' === this.state.peekPending ? rows[0] : rows[ rows.length - 1 ];
                this.setState( { peekKey: row ? `${ this.getRowKey( row ) }` : null, peekPending: null } );
            } else if ( 0 > this.getPeekIndex() ) {
                this.setState( { peekKey: null } );
            }
        }
        // The row in the panel stays in view in the table.
        if ( this.state.peekKey && prevState.peekKey !== this.state.peekKey && this.rootRef.current ) {
            const row = this.rootRef.current.querySelector( 'tr.wprm-manage-row-peek' );
            if ( row && row.scrollIntoView ) {
                row.scrollIntoView( { block: 'nearest' } );
            }
        }
    }

    /*
     * Where the user left the table (docs/plans/archive/20.0.0-manage-page.md, feedback round).
     */

    /**
     * The view a table opens with: its first view. Opened by a link with a fixed filter, the
     * first view that has no filters or search of its own ("All recipes", also when it was
     * renamed or its sort or columns changed), so the link's filter is the only one. When the
     * user removed every such view, none: only the link's filter, the default sort and the
     * user's columns.
     */
    getOpeningView( views ) {
        const filter = this.props.filter;
        if ( Array.isArray( filter ) && 2 === filter.length ) {
            return views.find( ( view ) => ! ( view.filters || [] ).length && ! view.search ) || null;
        }
        return views[0] || null;
    }

    /**
     * The view and filters a link opens (props.opening, from options.linkOpening), checked
     * against what exists now: its view, or the first view without filters when the user
     * removed it, and only the filters on columns the table has.
     *
     * @return {Object|null} { view, filters, columns? }
     */
    getLinkOpening( views, columns ) {
        const opening = this.props.opening;
        if ( ! opening || 'object' !== typeof opening ) {
            return null;
        }
        const known = columns.map( ( column ) => column.id );
        const filters = ( Array.isArray( opening.filters ) ? opening.filters : [] ).filter( ( filter ) => filter && known.includes( filter.id ) );
        if ( ! filters.length ) {
            return null;
        }
        const view = views.find( ( entry ) => entry.id === opening.view ) || views.find( ( entry ) => ! ( entry.filters || [] ).length && ! entry.search ) || null;
        return { view, filters, columns: opening.columns };
    }

    /**
     * What this table remembers of the last time it was open in this browser session, checked
     * against what exists now (a view that is gone opens the first one instead).
     */
    getLeftState( views, columns ) {
        const state = getTableState( getPlace( this.props.type, this.props.filter ) );
        if ( ! state ) {
            return null;
        }
        const known = columns.map( ( column ) => column.id );
        const left = {};
        if ( null === state.activeView || views.some( ( view ) => view.id === state.activeView ) ) {
            left.activeView = state.activeView;
        } else {
            return null;
        }
        left.filters = Array.isArray( state.filters ) ? state.filters.filter( ( filter ) => filter && known.includes( filter.id ) ) : [];
        left.search = 'string' === typeof state.search ? state.search : '';
        // One value for the column the search box searches (see setFilter()).
        const searched = this.getSearchFilterId( columns );
        if ( left.search && searched ) {
            left.filters = left.filters.filter( ( filter ) => filter.id !== searched );
        }
        left.sort = Array.isArray( state.sort ) && state.sort.length && state.sort[0] && known.includes( state.sort[0].id ) ? state.sort : this.getDefaultSort();
        left.page = 0 <= parseInt( state.page ) ? parseInt( state.page ) : 0;
        if ( state.layout && Array.isArray( state.layout.columns ) ) {
            left.layout = state.layout;
        }
        return left;
    }

    rememberState( changes = {} ) {
        if ( ! this.requirementMet() ) {
            return;
        }
        const { activeView, filters, search, sort, page, layout } = { ...this.state, ...changes };
        setTableState( getPlace( this.props.type, this.props.filter ), { activeView, filters, search, sort, page, layout } );
    }

    componentWillUnmount() {
        this.unmounted = true;
        if ( this.urlActionController ) { this.urlActionController.abort(); }
        // Text typed in the search just before leaving the table, within the wait before it
        // searches, is remembered as the search (review 7).
        if ( this.searchTimer && this.state.searchInput.trim() !== this.state.search ) {
            // As when the wait had ended: the search takes the place of a filter on its column.
            const search = this.state.searchInput.trim();
            const searched = this.getSearchFilterId();
            this.rememberState( { search, page: 0, ...( search && searched ? { filters: this.state.filters.filter( ( filter ) => filter.id !== searched ) } : {} ) } );
        }
        window.removeEventListener( 'resize', this.updateHeight );
        if ( this.headerObserver ) {
            this.headerObserver.disconnect();
        }
        window.clearTimeout( this.searchTimer );
        window.clearTimeout( this.checksTimer );
        if ( this.unsubscribe ) {
            this.unsubscribe();
        }
    }

    /**
     * The table fills the window down to its bottom, so its header row can stay in view.
     */
    updateHeight() {
        const container = this.scrollRef.current;
        if ( ! container ) {
            return;
        }
        const top = container.getBoundingClientRect().top + window.scrollY;
        const bottom = 44 + 22;
        container.style.height = `${ Math.max( 320, window.innerHeight - top - bottom ) }px`;
    }

    requirementMet() {
        const required = this.props.options.required;
        return ! required || !! ( wprm_admin.addons && true === wprm_admin.addons[ required ] );
    }

    getDefaultSort() {
        if ( this.props.options.defaultSort ) {
            return this.props.options.defaultSort;
        }
        return [ { id: 'rating' === this.props.type ? 'date' : 'id', desc: true } ];
    }

    getRowKeyName() {
        if ( this.props.options.rowKey ) {
            return this.props.options.rowKey;
        }
        return 'taxonomy' === this.props.options.route ? 'term_id' : 'id';
    }

    /**
     * What identifies a row for the selection: the table's rowKey, or the first of the usual
     * id fields a row has. A row without one can't be selected.
     */
    getRowKey( row ) {
        if ( ! row ) {
            return undefined;
        }
        const keys = [ this.getRowKeyName(), 'id', 'ID', 'term_id', 'key' ];
        const key = keys.find( ( name ) => undefined !== row[ name ] && null !== row[ name ] && '' !== row[ name ] );
        return key ? row[ key ] : undefined;
    }

    getRowLabel( row ) {
        const name = row.name || row.title || row.post_title || row.display_name || ( row.data && row.data.display_name );
        return name ? he.decode( stripTags( name ) ) : `#${ this.getRowKey( row ) }`;
    }

    /**
     * Whether a row can be ticked: it has a key, and isn't a recipe this user can't edit.
     */
    canSelectRow( row ) {
        return undefined !== this.getRowKey( row ) && false !== row.editable;
    }

    /*
     * Layout.
     */

    getDefaultLayout( columns = this.state.columns ) {
        const options = this.props.options;
        let ids = options.defaultColumns || options.selectedColumns;
        if ( ! Array.isArray( ids ) ) {
            ids = columns.map( ( column ) => column.id );
        }
        // Columns a table has but doesn't show until the user adds them, like the ID of a term.
        const hidden = Array.isArray( options.defaultHidden ) ? options.defaultHidden : [];
        return { columns: ids.filter( ( id ) => ! UTILITY_COLUMNS.includes( id ) && ! hidden.includes( id ) ), widths: {} };
    }

    /**
     * Known columns only, each once, the first column first. The widths are the ones the user
     * set (by dragging, the keyboard or "Fit to content"): a column without one has its default
     * width, and only those can shrink when the window is narrow (review 6, finding 6).
     */
    cleanLayout( layout, columns = this.state.columns ) {
        const known = columns.map( ( column ) => column.id );
        let ids = ( layout && Array.isArray( layout.columns ) ? layout.columns : [] ).filter( ( id, index, list ) => known.includes( id ) && list.indexOf( id ) === index );

        if ( ! ids.length ) {
            ids = this.getDefaultLayout( columns ).columns.filter( ( id ) => known.includes( id ) );
        }
        if ( this.primaryId ) {
            ids = [ this.primaryId, ...ids.filter( ( id ) => id !== this.primaryId ) ];
        }

        const stored = layout && layout.widths && 'object' === typeof layout.widths && ! Array.isArray( layout.widths ) ? layout.widths : {};
        const widths = {};
        Object.keys( stored ).forEach( ( id ) => {
            if ( known.includes( id ) && 0 < parseInt( stored[ id ] ) ) {
                widths[ id ] = parseInt( stored[ id ] );
            }
        } );
        return { columns: ids, widths };
    }

    activeViewHasLayout() {
        const view = this.state.views.find( ( entry ) => entry.id === this.state.activeView );
        // Columns tailored to an outstanding check belong to the new view.
        // Adjusting them should leave the blogger's everyday Recipes layout alone.
        return !! ( view && view.layout ) || ( 'recipe' === this.props.type && !! activeCheck( this.state.filters ) );
    }

    /**
     * Change the shown columns or widths. Saved for this user, unless the open view has its own
     * columns: then it is a change to that view, to save with "Save view".
     */
    setLayout( layout, save = true ) {
        const clean = this.cleanLayout( layout );
        const fieldsBefore = this.getRequestFields();
        this.setState( { layout: clean }, () => {
            // A column that was added can need a field the rows were loaded without.
            const fields = this.getRequestFields();
            if ( fieldsBefore && ( ! fields || fields.some( ( field ) => ! fieldsBefore.includes( field ) ) ) ) {
                this.fetchData();
            }
        } );
        if ( save && ! this.activeViewHasLayout() ) {
            preferences.setLayout( this.props.type, clean );
        }
    }

    /**
     * A width the user sets: the first column keeps room for its row actions and a few letters
     * of the name, so the name can't disappear behind them.
     */
    clampColumnWidth( id, width ) {
        if ( id !== this.primaryId || ! this.scrollRef.current ) {
            return width;
        }
        const actions = this.scrollRef.current.querySelector( 'td.wprm-manage-td-primary .wprm-manage-row-buttons, td.wprm-manage-td-primary .wprm-manage-row-actions, td.wprm-manage-td-primary .wprm-manage-row-menu' );
        const min = 24 + 80 + ( actions ? actions.offsetWidth + 8 : 0 );
        return Math.max( width, min );
    }

    /**
     * The columns folded into one as the table shows them (options.foldColumns: one fold or a
     * list of them), each while the table has the column they show as.
     *
     * @return {Array} [ { into, ids } ]
     */
    getFold() {
        const known = this.state.columns.map( ( column ) => column.id );
        return getFolds( this.props.options.foldColumns ).filter( ( fold ) => known.includes( fold.into ) );
    }

    /**
     * The ids of the columns the table shows: the stored ones, folded (getFold()).
     *
     * @return {Array}
     */
    getDisplayIds() {
        const folds = this.getFold();
        return folds.length ? foldIds( this.state.layout.columns, folds ) : this.state.layout.columns;
    }

    /**
     * The widths of the columns the table shows: the stored ones, and for a combined column
     * without a width of its own shown for older columns, the first of their widths in the
     * stored order (foldWidths()). Nothing is written: resizing the column stores its own.
     *
     * @return {Object} { id: width }
     */
    getDisplayWidths() {
        const folds = this.getFold();
        return folds.length ? foldWidths( this.state.layout.widths, this.state.layout.columns, folds ) : this.state.layout.widths;
    }

    /**
     * Show these columns (ids as the table shows them), stored with the folded ones unfolded.
     *
     * @param {Array} ids Shown ids.
     */
    setDisplayColumns( ids ) {
        const folds = this.getFold();
        this.setLayout( { ...this.state.layout, columns: folds.length ? unfoldIds( ids, this.state.layout.columns, folds ) : ids } );
    }

    /**
     * The columns for these ids: by default the ones the table shows. The CSV export asks for
     * the stored ones (this.state.layout.columns), so its file stays what it was.
     *
     * @param {Array} ids Column ids.
     * @return {Array} Columns.
     */
    getShownColumns( ids = this.getDisplayIds() ) {
        const byId = {};
        this.state.columns.forEach( ( column ) => { byId[ column.id ] = column; } );
        return ids.map( ( id ) => byId[ id ] ).filter( ( column ) => column );
    }

    moveColumn( id, direction ) {
        const ids = [ ...this.getDisplayIds() ];
        const from = ids.indexOf( id );
        const to = from + direction;
        if ( from < 1 || to < 1 || to >= ids.length ) {
            return;
        }
        ids.splice( from, 1 );
        ids.splice( to, 0, id );
        this.setDisplayColumns( ids );
    }

    /*
     * Views.
     */

    getViews( columns = this.state.columns ) {
        const options = this.props.options;
        if ( false === options.views ) {
            return [];
        }

        const filterable = columns.filter( ( column ) => column.filterDef ).length;
        if ( ! Array.isArray( options.views ) && filterable < 2 ) {
            return [];
        }

        // The views that come with the plugin behave like the user's own (feedback round, item 3):
        // a changed one is stored as a view of the user with the same id and takes its place, a
        // removed one is in the user's hidden views.
        const ownViews = preferences.getUserViews( this.props.type );
        const hidden = preferences.getHiddenViews( this.props.type );
        // A view that filters on a field this site doesn't have, like the link of an ingredient
        // without Premium, isn't offered: it would show every row.
        const known = columns.map( ( column ) => column.id );
        const shipped = this.getShippedViews().filter( ( view ) => ( view.filters || [] ).every( ( filter ) => known.includes( filter.id ) ) );
        const shippedIds = shipped.map( ( view ) => view.id );
        // An override whose view no longer comes with the plugin stays as the user's own view.
        // The view that shows everything is always there and stays unfiltered, whatever is
        // stored for it: its name, columns and sorting can be changed.
        const builtIn = shipped
            .filter( ( view ) => view.showsAll || ! hidden.includes( view.id ) )
            .map( ( view ) => {
                const changed = ownViews.find( ( entry ) => entry.id === view.id );
                if ( ! changed ) {
                    return view;
                }
                const read = { ...view, ...this.readView( changed, columns ), stored: changed, builtIn: true, changed: true };
                return view.showsAll ? { ...read, filters: [], search: '', showsAll: true } : read;
            } );
        const own = ownViews.filter( ( view ) => ! shippedIds.includes( view.id ) ).map( ( view ) => ( { ...this.readView( view, columns ), stored: view, own: true } ) );
        const shared = preferences.getSharedViews( this.props.type ).map( ( view ) => ( { ...this.readView( view, columns ), stored: view, shared: true } ) );

        return [ ...builtIn, ...own, ...shared ];
    }

    /**
     * A saved view as the table can use it now (review 7, finding 4): filters, a sort and
     * columns on fields the table doesn't have (any more, or without an add-on) are left out.
     * What is stored stays as it is until the view is saved again.
     */
    readView( view, columns = this.state.columns ) {
        const known = columns.map( ( column ) => column.id );
        const result = {
            ...view,
            filters: ( Array.isArray( view.filters ) ? view.filters : [] ).filter( ( filter ) => filter && known.includes( filter.id ) ),
            sort: ( Array.isArray( view.sort ) ? view.sort : [] ).filter( ( sort ) => sort && known.includes( sort.id ) ),
        };
        if ( view.layout ) {
            const widths = view.layout.widths && 'object' === typeof view.layout.widths && ! Array.isArray( view.layout.widths ) ? view.layout.widths : {};
            result.layout = {
                columns: ( Array.isArray( view.layout.columns ) ? view.layout.columns : [] ).filter( ( id ) => known.includes( id ) ),
                widths: Object.keys( widths ).reduce( ( kept, id ) => ( known.includes( id ) ? { ...kept, [ id ]: widths[ id ] } : kept ), {} ),
            };
        }
        return result;
    }

    /**
     * The views that come with the plugin, as shipped.
     */
    getShippedViews() {
        const options = this.props.options;
        const plural = options.label ? options.label.plural.toLowerCase() : '';
        return ( Array.isArray( options.views ) ? options.views : [ { id: ALL_VIEW, name: options.allViewName || `${ __wprm( 'All' ) } ${ plural }` } ] )
            .map( ( view ) => ( { filters: [], search: '', sort: [], ...view, builtIn: true } ) )
            // The view that shows everything ("All recipes") never holds a filter or a search.
            .map( ( view ) => ( ALL_VIEW === view.id ? { ...view, filters: [], search: '', showsAll: true } : view ) );
    }

    /**
     * Whether this user changed or removed a view that comes with the plugin: then "Restore the
     * default views" is offered.
     */
    hasChangedBuiltIns() {
        const shippedIds = this.getShippedViews().map( ( view ) => view.id );
        return 0 < preferences.getHiddenViews( this.props.type ).filter( ( id ) => shippedIds.includes( id ) ).length
            || preferences.getUserViews( this.props.type ).some( ( view ) => shippedIds.includes( view.id ) );
    }

    getActiveView() {
        return this.state.views.find( ( view ) => view.id === this.state.activeView ) || null;
    }

    /**
     * Whether the row of views shows: for a table with views of its own, or once the user saved
     * one. Other tables only get "Save view" next to the filters after a change.
     */
    showViewsRow() {
        // A first view that is still being stored doesn't bring the row yet: the form it was
        // named in sits next to the count, and has to stay there when the view isn't stored.
        return Array.isArray( this.props.options.views ) || this.state.views.some( ( view ) => ! view.builtIn && view.id !== this.state.pendingView );
    }

    isModified() {
        const view = this.getActiveView();
        if ( ! view ) {
            return false;
        }
        const sort = view.sort && view.sort.length ? view.sort : this.getDefaultSort();
        if ( ! equal( this.state.filters, view.filters || [] ) || this.state.search !== ( view.search || '' ) || ! equal( this.state.sort, sort ) ) {
            return true;
        }
        return ! equal( view.layout ? this.cleanLayout( view.layout ) : this.baseLayout, this.state.layout );
    }

    selectView( id ) {
        const view = this.state.views.find( ( entry ) => entry.id === id );
        if ( ! view ) {
            return;
        }
        const layout = view.layout || preferences.getLayout( this.props.type ) || this.getDefaultLayout();
        window.clearTimeout( this.searchTimer );
        this.baseLayout = this.cleanLayout( layout );
        this.setState( {
            activeView: id,
            filters: [ ...( view.filters || [] ) ],
            search: view.search || '',
            searchInput: view.search || '',
            sort: view.sort && view.sort.length ? view.sort : this.getDefaultSort(),
            layout: this.baseLayout,
            page: 0,
        }, () => {
            this.clearSelection();
            this.fetchData();
        } );
    }

    /**
     * Save the table as it is now as a view. Resolves to whether it was stored: when it wasn't,
     * the form stays open with what was filled in, so it can be tried again.
     */
    saveView( { mode, name, shared } ) {
        const current = this.getActiveView();
        const base = {
            filters: this.state.filters,
            search: this.state.search,
            sort: this.state.sort,
            layout: this.state.layout,
        };
        const table = this.props.type;

        let request;
        let id;
        if ( 'update' === mode && current ) {
            // A view that comes with the plugin is updated for this user only. The view shows
            // as updated right away, so "Save view" and its form stay until the answer is in:
            // when it failed, the form says so (review 7, finding 2).
            id = current.id;
            const view = { ...base, id, name: current.name, ...( current.showsAll ? { filters: [], search: '' } : {} ) };
            this.setState( { savingView: id } );
            request = current.shared ? preferences.saveSharedView( table, view ) : preferences.saveUserView( table, view );
        } else {
            id = `v${ Date.now().toString( 36 ) }`;
            const view = { ...base, id, name };
            this.setState( { pendingView: id } );
            // A new view of a table that doesn't share its views is always this user's own.
            const share = shared && false !== this.props.options.shareViews;
            request = share ? preferences.saveSharedView( table, view ) : preferences.saveUserView( table, view );
        }

        return request.then( ( saved ) => {
            if ( saved ) {
                this.setState( { views: this.getViews(), activeView: id, pendingView: null, savingView: null }, () => this.fetchViewCounts() );
            } else {
                this.setState( { views: this.getViews(), pendingView: null, savingView: null } );
            }
            return saved;
        } );
    }

    renameView( view, name ) {
        const table = this.props.type;
        // Only the name changes: the view as it is stored, also a filter or column it names that
        // the table doesn't have now (finding 4 of review 7), or the view as shipped.
        const stored = view.stored || view;
        const changed = { id: view.id, name, filters: view.showsAll ? [] : stored.filters || [], search: view.showsAll ? '' : stored.search || '', sort: stored.sort || [], ...( stored.layout ? { layout: stored.layout } : {} ) };
        const request = view.shared ? preferences.saveSharedView( table, changed ) : preferences.saveUserView( table, changed );
        this.setState( { views: this.getViews() } );
        return request.then( ( saved ) => {
            this.setState( { views: this.getViews() } );
            if ( ! saved ) {
                alertDialog( { message: __wprm( 'This view could not be renamed. Please try again.' ) } );
            }
            return saved;
        } );
    }

    /**
     * The views changed outside this table's own actions: the answer of the server, with what
     * another tab changed (review 8, finding 1). When the open view is gone, the first view that
     * is left opens; with none left the table keeps its query and offers to restore the views.
     */
    onPreferencesChange() {
        const views = this.getViews( this.state.columns );
        const active = this.state.activeView;
        const gone = null !== active && ! views.some( ( view ) => view.id === active );
        this.setState( { views }, () => {
            // This table's own removal opens the next view itself, once the answer is in.
            if ( gone && ! this.changingViews && views[0] ) {
                this.selectView( views[0].id );
            } else if ( gone && ! this.changingViews ) {
                this.setState( { activeView: null } );
            }
        } );
    }

    deleteView( view ) {
        const table = this.props.type;
        // The last view of a table stays. The server checks it too, against what is stored now
        // (another tab may have removed the others), and says why it refused.
        if ( this.state.views.length <= 1 || view.showsAll ) {
            return Promise.resolve( false );
        }
        const shipped = this.getShippedViews().map( ( entry ) => entry.id );
        let reason = false;
        const onError = ( message ) => {
            reason = message;
        };
        let request;
        this.changingViews = ( this.changingViews || 0 ) + 1;
        if ( view.builtIn ) {
            request = preferences.hideBuiltInView( table, view.id, shipped, onError );
        } else {
            request = view.shared ? preferences.deleteSharedView( table, view.id ) : preferences.deleteUserView( table, view.id, shipped, onError );
        }
        return request.then( ( deleted ) => {
            this.changingViews -= 1;
            const views = this.getViews();
            if ( ! deleted ) {
                this.setState( { views }, () => {
                    // The server's copy may lack the open view too (another tab removed it).
                    if ( null !== this.state.activeView && ! views.some( ( entry ) => entry.id === this.state.activeView ) && views[0] ) {
                        this.selectView( views[0].id );
                    }
                } );
                alertDialog( { message: reason || __wprm( 'This view could not be removed. Please try again.' ) } );
                return false;
            }
            this.setState( { views }, () => views[0] && this.selectView( views[0].id ) );
            return true;
        } );
    }

    /**
     * Bring back the views that come with the plugin as shipped, after asking. The user's own
     * views stay. The table opens the first view afterwards when the open one changed.
     */
    async restoreDefaultViews() {
        const confirmed = await confirmDialog( {
            title: __wprm( 'Restore the default views' ),
            message: __wprm( 'The views that come with the plugin will be back as they were, also the ones you removed or changed. Your own views stay.' ),
            confirmLabel: __wprm( 'Restore the default views' ),
        } );
        if ( ! confirmed ) {
            return false;
        }
        const active = this.state.activeView;
        const wasEmpty = 0 === this.state.views.length;
        const ids = this.getShippedViews().map( ( view ) => view.id );
        const restored = await preferences.restoreBuiltInViews( this.props.type, ids );
        const views = this.getViews();
        if ( ! restored ) {
            this.setState( { views } );
            alertDialog( { message: __wprm( 'The default views could not be restored. Please try again.' ) } );
            return false;
        }
        this.setState( { views }, () => {
            // The open view is one that comes with the plugin: open it again as shipped.
            if ( ids.includes( active ) ) {
                this.selectView( active );
            } else if ( wasEmpty && ! this.props.filter && views[0] ) {
                // There was no view to open: open the first one now.
                this.selectView( views[0].id );
            }
            this.fetchViewCounts();
        } );
        return true;
    }

    /*
     * Filters and search.
     */

    getSearchMode( columns = this.state.columns ) {
        const options = this.props.options;
        if ( undefined !== options.search ) {
            return options.search;
        }
        const name = columns.find( ( column ) => 'name' === column.id );
        if ( name && name.filterDef && 'text' === name.filterDef.type ) {
            return { filter: 'name' };
        }
        return false;
    }

    /**
     * The column the search box searches through a filter, or false when the route takes the
     * search itself (or the table has no search).
     */
    getSearchFilterId( columns = this.state.columns ) {
        const mode = this.getSearchMode( columns );
        return mode && mode.filter ? mode.filter : false;
    }

    getMeaningfulFilters( filters = this.state.filters ) {
        return ( filters || [] ).filter( ( filter ) => filter && isMeaningfulFilterValue( filter.value ) );
    }

    /**
     * The filters as the route takes them, with the search added where the route needs it as a filter.
     */
    getRequestFiltered( filters = this.state.filters, search = this.state.search ) {
        const filtered = this.getMeaningfulFilters( filters );
        const mode = this.getSearchMode();
        if ( search && mode && mode.filter && ! filtered.some( ( filter ) => filter.id === mode.filter ) ) {
            filtered.push( { id: mode.filter, value: search } );
        }
        return filtered;
    }

    getRequestArgs( overrides = {} ) {
        const options = this.props.options;
        const filters = undefined !== overrides.filters ? overrides.filters : this.state.filters;
        const search = undefined !== overrides.search ? overrides.search : this.state.search;
        const args = {
            route: options.route,
            type: options.id,
            format: 'recipe' === options.id ? 'table' : 'full',
            pageSize: this.state.pageSize,
            page: this.state.page,
            sorted: this.state.sort && this.state.sort.length ? this.state.sort : this.getDefaultSort(),
            filtered: this.getRequestFiltered( filters, search ),
            filter: this.props.filter,
        };
        if ( 'server' === this.getSearchMode() && search ) {
            args.search = search;
        }
        const fields = 'table' === args.format ? this.getRequestFields() : null;
        if ( fields ) {
            args.fields = fields;
        }
        return { ...args, ...overrides.args };
    }

    /**
     * The fields of a row the shown columns use, so the route can leave out large ones no
     * column shows (WPRM_Recipe::get_data_manage_table()). A column says so with `fields`,
     * or through a text accessor. Null, for every field, when a column doesn't say.
     *
     * @return {Array|null} Top-level keys.
     */
    getRequestFields() {
        const fields = [];
        // The columns shown and the ones stored (folded ones too, for the CSV export).
        const ids = [ ...this.getDisplayIds(), ...this.state.layout.columns ].filter( ( id, index, list ) => list.indexOf( id ) === index );
        for ( const column of this.getShownColumns( ids ) ) {
            if ( Array.isArray( column.fields ) ) {
                fields.push( ...column.fields );
            } else if ( 'string' === typeof column.accessor ) {
                fields.push( column.accessor.split( '.' )[0] );
            } else {
                return null;
            }
        }
        return fields.filter( ( field, index ) => fields.indexOf( field ) === index );
    }

    /**
     * Whether the rows hold what a column shows. Not yet right after the column was added,
     * until the rows are loaded again with its fields.
     */
    isCellReady( column ) {
        if ( ! this.loadedFields ) {
            return true;
        }
        let needs = [];
        if ( Array.isArray( column.fields ) ) {
            needs = column.fields;
        } else if ( 'string' === typeof column.accessor ) {
            needs = [ column.accessor.split( '.' )[0] ];
        } else {
            return false;
        }
        return needs.every( ( field ) => this.loadedFields.includes( field ) );
    }

    /**
     * What decides which rows match: filters, search, the link's filter and the order. A slow
     * request started for other values than these is outdated.
     */
    getQueryKey() {
        const args = this.getRequestArgs();
        return JSON.stringify( [ args.filtered, args.filter, args.search || '', args.sorted ] );
    }

    /**
     * What a load of rows asks for: the query and the page, without the fields of the columns
     * (a column added later loads the same rows again with more fields).
     */
    getRowsKey( args = this.getRequestArgs() ) {
        return JSON.stringify( { ...args, fields: null, retry_checks: null } );
    }

    /**
     * Whether the rows shown answer something else than what the table asks for now: a search
     * being typed, or a search, filter, view, sort or page whose rows are still loading. Then
     * the rows can't be ticked, opened or acted on (findings 1 of review 2).
     */
    isStale() {
        return this.isTypingSearch() || this.state.shownKey !== this.getRowsKey();
    }

    /**
     * Whether the search box holds something else than the search the table uses.
     */
    isTypingSearch() {
        return !! this.getSearchMode() && ( this.state.searchInput || '' ).trim() !== ( this.state.search || '' );
    }

    /**
     * What decides which recipes are in the set, not in which order or on which page: the view,
     * filters, search and the link's filter.
     */
    getSetKey() {
        const args = this.getRequestArgs();
        return JSON.stringify( [ this.state.activeView, args.filtered, args.filter, args.search || '' ] );
    }

    /**
     * Remember which result set a request is about (the selection and the set of matching
     * recipes), for isCurrentResultSet() when its answer comes back.
     */
    getResultSetToken() {
        return `${ this.selectionVersion }|${ this.getSetKey() }`;
    }

    /**
     * Whether an answer about "the rows that match" (select all, the queue, an export of the
     * selection or of the filtered rows) is still about the same set: the selection, view,
     * filters and search are the same as when it was asked, and no other search is being typed.
     * Another page or order is the same set. Otherwise it is dropped, and the caller says so
     * (findings 4 of review 3, 3 and 4 of review 4).
     */
    isCurrentResultSet( token ) {
        return ! this.unmounted && ! this.isTypingSearch() && token === this.getResultSetToken();
    }

    /**
     * Whether the table filters or sorts on the stored checks.
     */
    usesChecks( filters = this.state.filters, sort = this.state.sort ) {
        const filter = this.props.filter;
        return this.getMeaningfulFilters( filters ).some( ( entry ) => 'seo' === entry.id )
            || !! ( sort && sort[0] && 'seo' === sort[0].id )
            || !! ( Array.isArray( filter ) && 'seo' === filter[0] );
    }

    /**
     * Why actions on everything that matches have to wait, or '' when they don't: while checks
     * are still being made, the recipes that match can still change.
     */
    getResultHold() {
        if ( this.usesChecks() && 0 < this.state.checksPending ) {
            return __wprm( 'Selecting all, exporting and editing one by one wait until every recipe is checked.' );
        }
        return '';
    }

    setFilter( id, value ) {
        const filters = this.state.filters.filter( ( filter ) => filter.id !== id );
        if ( false !== value && isMeaningfulFilterValue( value ) ) {
            const index = this.state.filters.findIndex( ( filter ) => filter.id === id );
            const entry = { id, value };
            if ( -1 === index ) {
                filters.push( entry );
            } else {
                filters.splice( index, 0, entry );
            }

            // The search box searches this column: the filter takes its place, as a route
            // takes one text for it.
            if ( id === this.getSearchFilterId() && ( this.state.search || this.state.searchInput ) ) {
                window.clearTimeout( this.searchTimer );
                this.searchTimer = null;
                this.update( { filters, search: '', searchInput: '' } );
                return;
            }
        }
        this.update( { filters } );
    }

    clearFilters() {
        window.clearTimeout( this.searchTimer );
        this.update( { filters: [], search: '', searchInput: '' } );
    }

    onSearchInput( value ) {
        this.setState( { searchInput: value } );
        window.clearTimeout( this.searchTimer );
        this.searchTimer = window.setTimeout( () => {
            this.searchTimer = null;
            // A search takes the place of a filter on the column it searches (see setFilter()).
            const searched = this.getSearchFilterId();
            const replaces = value.trim() && searched && this.state.filters.some( ( filter ) => filter.id === searched );
            this.update( { search: value.trim(), ...( replaces ? { filters: this.state.filters.filter( ( filter ) => filter.id !== searched ) } : {} ) } );
        }, 350 );
    }

    /**
     * Change what the table shows: back to the first page, without the selection, then load.
     */
    update( changes, keepPage = false ) {
        this.setState( { ...changes, ...( keepPage ? {} : { page: 0 } ) }, () => {
            if ( ! keepPage ) {
                this.clearSelection();
            }
            this.fetchData();
        } );
    }

    /*
     * Counts.
     */

    canCount() {
        return !! this.props.options.countSets;
    }

    /**
     * Count a few sets of filters at once. A count that depends on checks still being made is
     * given as text with "…" (and "~" for one the server could only estimate).
     */
    /**
     * What the first load of this visit said was seen before, for a table that marks its new
     * rows (fetchData()). Every other request of the visit sends it along, so "new" means the
     * same rows in the list, the counts, an export and "select all that match".
     */
    getSeenArgs() {
        return tracksNewRows( this.props.type ) && this.seenRequest ? this.seenRequest : Promise.resolve( {} );
    }

    async countSets( sets, extra = {} ) {
        const options = this.props.options;
        const seen = await this.getSeenArgs();
        // When the rows use the checks, their requests make them and follow the run
        // (onChecksState()); counts only say how far the checks are. Otherwise a count that
        // uses them makes them.
        const rowsMakeChecks = this.usesChecks();
        // `type` says which table of a route with several is meant, like the taxonomy of a term table.
        const request = { type: options.id, count_sets: sets, ...( rowsMakeChecks ? { report_checks: true } : {} ), ...seen, ...extra };
        return ApiWrapper.call( `${ wprm_admin.endpoints.manage }/${ options.route }`, 'POST', request, { silent: true } )
            .then( ( response ) => {
                if ( ! response || ! Array.isArray( response.counts ) ) {
                    return null;
                }
                const pending = parseInt( response.checks_pending ) || 0;
                const setUsesChecks = ( set ) => ( set.filtered || [] ).some( ( entry ) => entry && 'seo' === entry.id ) || ( Array.isArray( set.filter ) && 'seo' === set.filter[0] );
                if ( ! rowsMakeChecks && sets.some( setUsesChecks ) && ! this.unmounted ) {
                    this.onChecksState( response );
                }
                return response.counts.map( ( count, index ) => {
                    const partial = 0 < pending && setUsesChecks( sets[ index ] || {} );
                    const approximate = Array.isArray( response.approximate ) && response.approximate[ index ];
                    if ( partial || approximate ) {
                        return `${ approximate ? '~' : '' }${ Number( count ).toLocaleString() }${ partial ? '…' : '' }`;
                    }
                    return count;
                } );
            } );
    }

    /**
     * What each value of one filter would leave, with the other filters as they are.
     */
    countFilterValues( id, values ) {
        const others = this.state.filters.filter( ( filter ) => filter.id !== id );
        const sets = values.map( ( value ) => {
            const args = this.getRequestArgs( { filters: [ ...others, { id, value } ] } );
            return { filtered: args.filtered, filter: args.filter, search: args.search || '' };
        } );
        const setKey = this.getSetKey();
        return this.countSets( sets ).then( ( counts ) => {
            // Counts for other filters or another search than the table has now.
            if ( ! counts || this.unmounted || this.isTypingSearch() || setKey !== this.getSetKey() ) {
                return null;
            }
            const result = {};
            values.forEach( ( value, index ) => { result[ value ] = counts[ index ]; } );
            return result;
        } );
    }

    fetchViewCounts( extra = {} ) {
        if ( ! this.canCount() || ! this.state.views.length ) {
            return;
        }
        const countRequest = ( this.latestCountRequest || 0 ) + 1;
        this.latestCountRequest = countRequest;
        const views = this.state.views;
        const sets = views.map( ( view ) => {
            const args = this.getRequestArgs( { filters: view.filters || [], search: view.search || '' } );
            return { filtered: args.filtered, filter: args.filter, search: args.search || '' };
        } );
        this.countSets( sets, extra ).then( ( counts ) => {
            if ( counts && ! this.unmounted && countRequest === this.latestCountRequest ) {
                const viewCounts = {};
                views.forEach( ( view, index ) => { viewCounts[ view.id ] = counts[ index ]; } );
                this.setState( { viewCounts } );
            }
        } );
    }

    /*
     * Data.
     */

    refreshData() {
        this.fetchData();
        this.fetchViewCounts();
    }

    fetchData( extra = {} ) {
        if ( ! this.requirementMet() ) {
            return;
        }

        const requestId = ++this.latestRequest;
        const args = { ...this.getRequestArgs(), ...extra };
        const queryKey = this.getRowsKey( args );
        // Rows of this same request before, to see which selected ones are gone after a change.
        const previousKeys = queryKey === this.lastQueryKey ? this.state.data.map( ( row ) => this.getRowKey( row ) ) : null;
        this.lastQueryKey = queryKey;

        // The checks timer is left running: a run of checks goes on whatever the user does
        // meanwhile (page, sort, view). The answer that follows the run sets it again.
        this.setState( { loading: true } );

        // A table can bring its own data source, for example to keep private data out of shared request logs.
        const getData = this.props.options.fetchData ? this.props.options.fetchData : ( request ) => Api.manage.getData( request );

        const failed = () => {
            // The rows shown are no longer what the table asks for: take them away, with the
            // selection, and offer to try again.
            this.selectedData = {};
            this.selectionVersion += 1;
            this.setState( { data: [], pages: 0, countFiltered: false, editableCount: null, loading: false, loadError: true, shownKey: queryKey, selectedRows: {}, selectedAllRows: 0, allMatching: false, matchingIds: null, matchingSkipped: 0 } );
        };

        // A table that says what is new since this user last opened it (Ratings, Collected
        // Emails), opened as a whole: its first load marks everything as seen and gets back what
        // was seen before. Later loads of this visit (a page, a sort) wait for that and send it
        // along, so the same rows keep their mark until the table is left.
        const fixed = Array.isArray( this.props.filter ) && 2 === this.props.filter.length;
        let load;
        if ( ! tracksNewRows( this.props.type ) || fixed ) {
            load = Promise.resolve( getData( args ) );
        } else if ( ! this.seenRequest ) {
            load = Promise.resolve( getData( { ...args, mark_seen: 1 } ) );
            const seenRequest = load.then( ( data ) => ( data && undefined !== data.new_after ? { new_after: data.new_after, new_since: data.new_since } : false ), () => false ).then( ( seen ) => {
                // Not marked, like after a failed load: the next load asks again.
                if ( ! seen && this.seenRequest === seenRequest ) {
                    this.seenRequest = null;
                }
                return seen || {};
            } );
            this.seenRequest = seenRequest;
        } else {
            load = this.seenRequest.then( ( seen ) => getData( { ...args, ...seen } ) );
        }

        load.then( ( data ) => {
            // A later load replaced this one, or the table was closed.
            if ( this.unmounted || requestId !== this.latestRequest ) {
                return;
            }
            // What the rows hold, so a column added meanwhile waits for its own load.
            this.loadedFields = args.fields || null;

            if ( ! data ) {
                failed();
                return;
            }

            const rows = Array.isArray( data.rows ) ? data.rows : [];
            const pages = parseInt( data.pages ) || 0;

            // The counts in the navigation as they are now: this table's own rows (Trash,
            // Recipe Submissions), and what its route says about other tables (the recipes
            // route gives the trash, which a deleted recipe just went to).
            if ( countsItsRows( this.props.type ) && undefined !== data.total ) {
                setTableCount( this.props.type, data.total );
            }
            if ( data.nav_counts && 'object' === typeof data.nav_counts ) {
                Object.keys( data.nav_counts ).forEach( ( key ) => setTableCount( key, data.nav_counts[ key ], data.nav_since ? data.nav_since[ key ] : undefined ) );
            }
            // This table was opened: what was new in it is seen, its count is gone.
            if ( undefined !== data.new_after ) {
                setTableCount( this.props.type, 0, 'visit' );
            }

            // Past the last page, like after deleting the last rows of it: go to the last one.
            if ( 0 === rows.length && this.state.page > 0 && this.state.page >= pages ) {
                this.setState( { page: Math.max( 0, pages - 1 ) }, () => this.fetchData() );
                return;
            }

            // Quick look stepped past the page: the first or last of the new rows is the one to
            // show, set with the rows so the panel stays (and keeps the focus).
            let peek = {};
            if ( this.state.peekKey && this.state.peekPending ) {
                const peekRow = 'first' === this.state.peekPending ? rows[0] : rows[ rows.length - 1 ];
                peek = { peekKey: peekRow ? `${ this.getRowKey( peekRow ) }` : null, peekPending: null };
            }

            this.setState( {
                ...peek,
                data: rows,
                pages,
                countFiltered: data.filtered,
                countTotal: data.total,
                editableCount: undefined !== data.editable ? parseInt( data.editable ) : null,
                approximate: !! data.approximate,
                // 'matches' (200 readable posts) or 'scan' (2,000 posts looked at), false when complete.
                parentSearchLimited: 'scan' === data.parent_search_limited || 'matches' === data.parent_search_limited ? data.parent_search_limited : false,
                // Name of the term a link's fixed filter is on, for its chip.
                fixedFilterTerm: 'string' === typeof data.fixed_filter_term ? data.fixed_filter_term : '',
                newSince: data.new_since || this.state.newSince,
                loading: false,
                loadError: false,
                shownKey: queryKey,
            }, () => {
                this.pruneSelection( previousKeys, rows, parseInt( data.filtered ) );
                if ( this.usesChecks() ) {
                    this.onChecksState( data );
                } else if ( ! this.state.views.some( ( view ) => this.usesChecks( view.filters || [], view.sort || [] ) ) ) {
                    // Neither the rows nor a view count use the checks (anymore).
                    window.clearTimeout( this.checksTimer );
                    this.setState( { checksPending: 0, checksFailed: 0, checksFailedNames: [], checksStalled: false } );
                }
            } );
        }, () => {
            if ( ! this.unmounted && requestId === this.latestRequest ) {
                failed();
            }
        } );
    }

    /**
     * After the same rows were loaded again, like after a delete: rows that were selected on this
     * page and are no longer there aren't selected anymore. Nothing that matches, nothing selected.
     */
    pruneSelection( previousKeys, rows, filtered ) {
        if ( 0 === filtered ) {
            if ( 0 < this.getSelectionCount() ) {
                this.clearSelection();
            }
            return;
        }
        if ( ! previousKeys || this.state.allMatching ) {
            return;
        }
        const now = rows.map( ( row ) => `${ this.getRowKey( row ) }` );
        const gone = previousKeys.map( ( key ) => `${ key }` ).filter( ( key ) => ! now.includes( key ) && this.state.selectedRows[ key ] );
        if ( gone.length ) {
            const selectedRows = { ...this.state.selectedRows };
            gone.forEach( ( key ) => {
                delete selectedRows[ key ];
                delete this.selectedData[ key ];
            } );
            this.setSelection( selectedRows, false );
        }
    }

    /**
     * Recipes whose checks were never made are checked a few at a time while the table, or a
     * count of a view, uses them (WPRM_Api_Manage_Recipes::refresh_outdated_checks()): load
     * again until none are pending. When three loads in a row get no further (another request
     * was making checks, or it took too long), the run has stalled: the page says so and offers
     * to go on. Recipes that could not be checked are not pending: the page names them.
     *
     * @param {Object} data A rows or counts answer with checks_pending, checks_failed,
     *                      checks_failed_names and checks_busy.
     */
    onChecksState( data ) {
        const pending = parseInt( data.checks_pending ) || 0;
        const failed = parseInt( data.checks_failed ) || 0;
        window.clearTimeout( this.checksTimer );

        const progressed = undefined === this.lastChecksPending || pending < this.lastChecksPending;
        // Counts that only reported how far the checks were are loaded again once they're done.
        const finished = 0 === pending && ( 0 < ( this.lastChecksPending || 0 ) || this.countsAfterChecks );
        this.countsAfterChecks = false;
        this.lastChecksPending = pending;
        this.checksStalls = 0 === pending || progressed ? 0 : ( this.checksStalls || 0 ) + 1;
        const stalled = 0 < pending && 3 <= this.checksStalls;

        this.setState( {
            checksPending: pending,
            checksFailed: failed,
            checksFailedNames: Array.isArray( data.checks_failed_names ) ? data.checks_failed_names : [],
            checksStalled: stalled,
        } );

        if ( 0 < pending && ! stalled ) {
            this.checksTimer = window.setTimeout( () => this.refreshData(), data.checks_busy ? 1000 : 200 );
        } else if ( finished && this.usesChecks() ) {
            this.fetchViewCounts();
        }
    }

    /**
     * Go on with a run of checks that stalled.
     */
    resumeChecks() {
        this.checksStalls = 0;
        this.lastChecksPending = undefined;
        this.setState( { checksStalled: false } );
        this.refreshData();
    }

    /**
     * Try again to check the recipes that could not be checked.
     */
    retryFailedChecks() {
        this.checksStalls = 0;
        this.lastChecksPending = undefined;
        this.setState( { checksFailed: 0, checksFailedNames: [] } );
        // The request that makes the checks is the one that tries again.
        if ( this.usesChecks() ) {
            this.countsAfterChecks = true;
            this.fetchData( { retry_checks: true } );
        } else {
            this.fetchViewCounts( { retry_checks: true } );
        }
    }

    /*
     * Selection.
     */

    clearSelection() {
        this.selectedData = {};
        this.selectionVersion += 1;
        this.selectionCleared = ( this.selectionCleared || 0 ) + 1;
        this.matchingSet = null;
        this.setState( { selectedRows: {}, selectedAllRows: 0, allMatching: false, matchingIds: null, matchingSkipped: 0, selectingAll: false } );
    }

    isSelected( key ) {
        if ( this.state.allMatching ) {
            return !! this.matchingSet && this.matchingSet.has( `${ key }` );
        }
        return true === this.state.selectedRows[ key ];
    }

    toggleSelectRow( key ) {
        if ( this.isStale() ) {
            return;
        }
        let selectedRows = { ...this.state.selectedRows };

        if ( this.state.allMatching ) {
            // From "all that match" back to the rows on this page, without this one.
            selectedRows = {};
            this.state.data.filter( ( row ) => this.canSelectRow( row ) ).forEach( ( row ) => {
                const rowKey = this.getRowKey( row );
                selectedRows[ rowKey ] = rowKey !== key;
                this.selectedData[ rowKey ] = row;
            } );
        } else {
            selectedRows[ key ] = ! selectedRows[ key ];
            const row = this.state.data.find( ( entry ) => this.getRowKey( entry ) === key );
            if ( row ) {
                this.selectedData[ key ] = row;
            }
        }

        this.setSelection( selectedRows, false );
    }

    /**
     * Tick or untick a run of rows of this page at once (Shift+click on a checkbox).
     *
     * @param {Array}   keys Row keys.
     * @param {boolean} on   Whether they end up ticked.
     */
    setRowsSelected( keys, on ) {
        if ( this.isStale() ) {
            return;
        }
        let selectedRows = { ...this.state.selectedRows };
        const rows = this.state.data.filter( ( row ) => this.canSelectRow( row ) );

        if ( this.state.allMatching ) {
            // From "all that match" back to the rows on this page.
            selectedRows = {};
            rows.forEach( ( row ) => {
                selectedRows[ this.getRowKey( row ) ] = true;
            } );
        }
        const wanted = keys.map( ( key ) => `${ key }` );
        rows.forEach( ( row ) => {
            const key = this.getRowKey( row );
            if ( wanted.includes( `${ key }` ) ) {
                selectedRows[ key ] = !! on;
            }
            if ( selectedRows[ key ] ) {
                this.selectedData[ key ] = row;
            }
        } );
        this.setSelection( selectedRows, false );
    }

    togglePage( keys ) {
        if ( this.isStale() ) {
            return;
        }
        const allTicked = keys.every( ( key ) => this.isSelected( key ) );
        const selectedRows = this.state.allMatching ? {} : { ...this.state.selectedRows };
        keys.forEach( ( key ) => {
            selectedRows[ key ] = ! allTicked;
            const row = this.state.data.find( ( entry ) => this.getRowKey( entry ) === key );
            if ( row ) {
                this.selectedData[ key ] = row;
            }
        } );
        this.setSelection( selectedRows, false );
    }

    // Kept for columns written for the old table.
    toggleSelectAll() {
        this.togglePage( this.state.data.filter( ( row ) => this.canSelectRow( row ) ).map( ( row ) => this.getRowKey( row ) ) );
    }

    setSelection( selectedRows, allMatching ) {
        const count = Object.values( selectedRows ).filter( ( value ) => value ).length;
        const onPage = this.state.data.filter( ( row ) => selectedRows[ this.getRowKey( row ) ] ).length;
        this.selectionVersion += 1;
        if ( ! allMatching ) {
            this.matchingSet = null;
        }
        this.setState( {
            selectedRows,
            allMatching,
            ...( allMatching ? {} : { matchingIds: null, matchingSkipped: 0 } ),
            selectedAllRows: 0 === count ? 0 : ( onPage === this.state.data.length ? 1 : 2 ),
        } );
    }

    /**
     * "Select all that match": ask the server which rows those are, and select exactly those.
     * For recipes that is what this user may change; recipes they can only view are left out
     * and the bar says how many. Bulk edit, Edit one by one and the CSV of the selection all
     * use this same set. An answer that comes back after the selection or the query changed
     * is for something else, and is dropped.
     */
    async selectAllMatching() {
        if ( this.state.selectingAll || this.isStale() || this.getResultHold() ) {
            return;
        }
        const token = this.getResultSetToken();
        this.setState( { selectingAll: true } );

        let result;
        try {
            result = await this.getMatchingIds();
        } catch ( error ) {
            if ( ! this.unmounted ) {
                this.setState( { selectingAll: false } );
                await alertDialog( { message: __wprm( 'The list could not be loaded. Please try again.' ) } );
            }
            return;
        }

        if ( this.unmounted ) {
            return;
        }
        if ( ! this.isCurrentResultSet( token ) ) {
            // The answer is for an earlier selection or set: keep what the user has now, and say so.
            this.setState( { selectingAll: false } );
            await alertDialog( { message: __wprm( 'The table changed while the list was loading, so nothing was selected. Please try again.' ) } );
            return;
        }

        const ids = result.ids;
        this.matchingSet = new Set( ids.map( ( id ) => `${ id }` ) );
        this.selectionVersion += 1;
        this.setState( {
            allMatching: true,
            matchingIds: ids,
            matchingSkipped: result.skipped,
            matchingLimited: !! result.limited,
            selectingAll: false,
            selectedAllRows: 0 === ids.length ? 0 : 2,
        } );
    }

    getSelectedRows() {
        const keys = Object.keys( this.state.selectedRows ).filter( ( key ) => this.state.selectedRows[ key ] );
        // Numeric IDs for regular tables; tables with opaque string IDs keep them as they are.
        return this.props.options.stringIds ? keys : keys.map( ( key ) => parseInt( key ) );
    }

    getSelectionCount() {
        return this.state.allMatching ? ( this.state.matchingIds || [] ).length : this.getSelectedRows().length;
    }

    /**
     * How many matching rows "select all that match" would select: the ones this user may
     * change. Rows of tables without that difference can all be selected.
     */
    getSelectableCount() {
        const filtered = parseInt( this.state.countFiltered ) || 0;
        return null !== this.state.editableCount && undefined !== this.state.editableCount ? Math.min( filtered, parseInt( this.state.editableCount ) || 0 ) : filtered;
    }

    /**
     * Every id that matches the filters and can be selected, from the server.
     *
     * @return {Promise<Object>} { ids, skipped }: skipped is how many more match that this
     *                           user can only view.
     */
    async getMatchingIds() {
        const options = this.props.options;

        if ( options.getMatchingIds ) {
            const ids = await options.getMatchingIds( this );
            return { ids: Array.isArray( ids ) ? ids : [], skipped: 0 };
        }

        const args = this.getRequestArgs();

        if ( 'recipe' === options.route ) {
            const result = await Api.manage.getRecipeIds( { sorted: args.sorted, filtered: args.filtered, filter: args.filter, search: args.search || '' } );
            if ( ! result || ! Array.isArray( result.ids ) ) {
                throw new Error( 'Matching recipes could not be loaded.' );
            }
            if ( result.capped ) {
                await this.alertCapped();
            }
            // Past the recipes the server could check one by one the selection stops; the bar says so.
            return { ids: result.ids, skipped: parseInt( result.skipped ) || 0, limited: !! result.limited };
        }

        // Any other route: page through it, only keeping the keys of rows that can be selected.
        const ids = [];
        let skipped = 0;
        let page = 0;
        let pages = 1;
        const seen = await this.getSeenArgs();
        while ( page < pages && ids.length < MAX_MATCHING ) {
            const request = { ...args, ...seen, page, pageSize: exportPageSize };
            const response = options.fetchData ? await options.fetchData( request ) : await ApiWrapper.call( `${ wprm_admin.endpoints.manage }/${ options.route }`, 'POST', request );
            if ( ! response ) {
                throw new Error( 'Matching rows could not be loaded.' );
            }
            ( response.rows || [] ).forEach( ( row ) => {
                if ( this.canSelectRow( row ) ) {
                    ids.push( this.getRowKey( row ) );
                } else {
                    skipped += 1;
                }
            } );
            pages = parseInt( response.pages ) || 0;
            page += 1;
        }
        if ( page < pages ) {
            await this.alertCapped();
        }
        const keys = ids.slice( 0, MAX_MATCHING );
        return { ids: options.stringIds ? keys : keys.map( ( id ) => parseInt( id ) ).filter( ( id ) => id ), skipped };
    }

    /**
     * Say that "select all that match" goes no further than the first MAX_MATCHING rows.
     */
    alertCapped() {
        return alertDialog( { message: __wprm( 'More than 20,000 rows match. Only the first 20,000, in the current order, will be used.' ) } );
    }

    /**
     * The ids of the selection: the ticked rows, or the set "select all that match" got.
     * Null while the rows are being replaced: a selection is only used on rows that answer
     * what the table shows.
     */
    getSelectionIds() {
        if ( this.isStale() ) {
            return null;
        }
        if ( this.state.allMatching ) {
            return this.state.matchingIds ? [ ...this.state.matchingIds ] : null;
        }
        return this.getSelectedRows();
    }

    async openBulkEdit() {
        const options = this.props.options;
        const ids = this.getSelectionIds();
        if ( ! ids || ! ids.length ) {
            return;
        }
        const count = ids.length;
        const title = `${ __wprm( 'Bulk Edit' ) } ${ count.toLocaleString() } ${ 1 === count ? options.label.singular : options.label.plural }`;

        if ( options.bulkEdit.open ) {
            options.bulkEdit.open( ids, title );
            return;
        }

        WPRM_Modal.open( 'bulk-edit', {
            title,
            route: options.bulkEdit.route,
            type: options.bulkEdit.type,
            ids,
            saveCallback: () => this.refreshData(),
        } );
    }

    /*
     * Moved to the trash, with a way back.
     */

    /**
     * A row was moved to the trash: say so above the pages, with "Undo". Rows trashed one after
     * the other add up, and "Undo" brings all of them back.
     *
     * @param {Object} row { id, name }.
     */
    noteTrashed( row ) {
        if ( this.unmounted || ! row || ! row.id ) {
            return;
        }
        const before = this.state.trashed || [];
        this.setState( { trashed: [ ...before.filter( ( entry ) => entry.id !== row.id ), { id: row.id, name: row.name || `#${ row.id }` } ] } );
    }

    /**
     * Bring back what was just moved to the trash, through the Trash table's own restore: each
     * recipe gets the status it had.
     */
    async undoTrashed() {
        const trashed = this.state.trashed || [];
        if ( ! trashed.length || this.state.restoring ) {
            return;
        }
        this.setState( { restoring: true } );
        const restored = await Api.manage.bulkEdit( 'trash', 'trash', trashed.map( ( entry ) => entry.id ), { type: 'restore', options: false } );
        if ( this.unmounted ) {
            return;
        }
        // Not restored (the request failed, and said so): "Undo" stays to try again.
        const left = restored ? ( this.state.trashed || [] ).filter( ( entry ) => ! trashed.includes( entry ) ) : this.state.trashed;
        this.setState( { restoring: false, trashed: left } );
        if ( restored ) {
            this.focusAfterTrashedBar();
            this.refreshData();
        }
    }

    /**
     * The bar of trashed rows went away with the button that had the focus: the focus goes to
     * the search box of the table, or to the table itself.
     */
    focusAfterTrashedBar() {
        window.requestAnimationFrame( () => {
            const root = this.rootRef.current;
            if ( this.unmounted || ! root || ( document.activeElement && document.body !== document.activeElement && document.contains( document.activeElement ) ) ) {
                return;
            }
            const target = root.querySelector( '.wprm-manage-toolbar input[type="search"], .wprm-manage-toolbar input[type="text"], .wprm-manage-toolbar button:not([disabled])' );
            if ( target ) {
                target.focus();
            }
        } );
    }

    /**
     * Edit recipes one by one: the selection, or everything that matches.
     */
    async startRecipeQueue( selected = false ) {
        if ( this.state.queueLoading || this.isStale() || ( ! selected && this.getResultHold() ) ) {
            return;
        }
        this.setState( { queueLoading: true } );
        try {
            let ids;
            const filtered = this.getMeaningfulFilters();
            const filter = this.props.filter;
            const token = this.getResultSetToken();

            if ( selected ) {
                // The selection: the ticked recipes, or the set "select all" got, in the table's
                // order and only the ones that can still be edited.
                const args = this.getRequestArgs();
                const selection = this.getSelectionIds();
                if ( ! selection ) {
                    return;
                }
                const result = await Api.manage.getRecipeIds( { sorted: args.sorted, filtered: [], filter: false, ids: selection } );
                if ( ! result || ! result.ids ) {
                    throw new Error( 'Queue unavailable' );
                }
                ids = result.ids;
            } else {
                const result = await this.getMatchingIds();
                ids = result.ids;
                if ( ! this.isCurrentResultSet( token ) ) {
                    await this.queueDropped();
                    return;
                }
                const notes = [];
                if ( 0 < result.skipped && ids.length ) {
                    notes.push( `${ result.skipped.toLocaleString() } ${ 1 === result.skipped ? __wprm( 'recipe that matches is one you can only view, so it was left out.' ) : __wprm( 'recipes that match are ones you can only view, so they were left out.' ) }` );
                }
                if ( result.limited && ids.length ) {
                    // The same limit as "select all" (finding 9 of review 4).
                    notes.push( __wprm( 'More match, but the list stops here: only this many could be checked one by one. Narrow the filters to edit the rest.' ) );
                }
                if ( notes.length ) {
                    await alertDialog( { message: notes.join( ' ' ) } );
                }
            }

            // The selection, filters or search changed while the list loaded (or a search is
            // being typed): it's for something else now.
            if ( ! this.isCurrentResultSet( token ) ) {
                await this.queueDropped();
                return;
            }

            if ( ! ids.length ) {
                await alertDialog( { message: __wprm( 'There are no editable recipes in this list.' ) } );
                return;
            }

            const label = filtered.map( ( entry ) => {
                const column = this.state.columns.find( ( item ) => item.id === entry.id );
                return column ? column.label : entry.id;
            } );
            if ( this.state.search ) {
                label.unshift( `“${ this.state.search }”` );
            }
            if ( filter ) {
                label.push( `${ filter[0] }: ${ filter[1] }` );
            }
            if ( selected ) {
                label.unshift( __wprm( 'Selected recipes' ) );
            }

            // A link's fixed filter (#/recipe/seo=missing:calories) counts like one set here. The
            // link may hold its value encoded ("missing%3Acalories").
            // `empty` says a filter asks for recipes with nothing in the field: such a field goes first.
            const queueFilters = ( filter ? [ ...filtered, { id: filter[0], value: decodeFixedValue( filter[1] ) } ] : filtered )
                .map( ( entry ) => ( { ...entry, empty: asksForEmpty( this.state.columns.find( ( column ) => column.id === entry.id ), entry.value ) } ) );

            const check = activeCheck( queueFilters );
            const opened = await openRecipeQueue( {
                ids,
                label: label.join( ' · ' ) || __wprm( 'All recipes' ),
                showChecks: !! check || queueFilters.some( entry => 'seo' === entry.id ),
                // Filtered on missing checks: each recipe opens at the first of those it is missing.
                checks: getQueueChecks( queueFilters ),
                // Filtered on a field, like "Calories is empty": each recipe opens at that field.
                start: check && check[2] ? { section: check[2], field: check[3] } : getQueueStart( queueFilters ),
                editorArgs: { saveCallback: () => this.refreshData(), closeCallback: () => this.refreshData() },
                // Checked again right before the editor opens, after the first recipe loaded.
                isCurrent: () => this.isCurrentResultSet( token ),
            } );
            if ( null === opened ) {
                await this.queueDropped();
            } else if ( ! opened ) {
                await alertDialog( { message: __wprm( 'These recipes were deleted or are no longer editable. Refresh the table to choose another list.' ) } );
                this.refreshData();
            }
        } catch ( error ) {
            if ( ! this.unmounted ) {
                await alertDialog( { message: __wprm( 'The list could not be loaded. Please try again.' ) } );
            }
        } finally {
            if ( ! this.unmounted ) {
                this.setState( { queueLoading: false } );
            }
        }
    }

    /**
     * Tell the user the queue wasn't opened because the table changed while it loaded.
     */
    async queueDropped() {
        if ( ! this.unmounted ) {
            await alertDialog( { message: __wprm( 'The table changed while the list was loading, so the editor was not opened. Please try again.' ) } );
        }
    }

    /*
     * Export.
     */

    getExportFileName( scope ) {
        const date = new Date().toISOString().slice( 0, 10 );
        return `wprm-manage-${ this.props.options.id }-${ scope }-${ date }`;
    }

    async fetchRowsForExport( overrides ) {
        const options = this.props.options;
        const rows = [];
        let page = 0;
        let pages = 1;
        // The table as it was when the export started, also when it changes meanwhile.
        const base = { ...this.getRequestArgs( overrides ), ...( await this.getSeenArgs() ) };

        while ( page < pages ) {
            const request = { ...base, page, pageSize: exportPageSize };
            const response = options.fetchData ? await options.fetchData( request ) : await ApiWrapper.call( `${ wprm_admin.endpoints.manage }/${ options.route }`, 'POST', request );

            if ( ! response ) {
                // The wrapper already reported the failure. Stop, instead of exporting part of the table.
                const failed = new Error( 'Export rows could not be loaded.' );
                failed.requestFailed = true;
                throw failed;
            }

            rows.push( ...( Array.isArray( response.rows ) ? response.rows : [] ) );
            pages = parseInt( response.pages ) || 0;
            page += 1;
        }

        return rows;
    }

    /**
     * Export the shown columns as CSV.
     *
     * @param {string} scope current_view, all_filtered, all_rows or selected.
     */
    /**
     * What the export window offers to choose for the shown columns that write several fields:
     * every field of each combined column the table shows, also one shown for the older
     * columns it took in, checked as the stored columns write them or as chosen before for
     * this same set of stored columns (getExportGroups()).
     *
     * @return {Array} [ { id, label, fields: [ { key, header, checked } ] } ]
     */
    getExportDetailChoices() {
        const details = exportDetailsByTable[ this.props.type ] || {};
        return getExportGroups( this.getShownColumns( this.state.layout.columns ), this.getFold(), this.state.columns ).map( ( group ) => {
            const { keys } = getExportGroupChoice( group, details );
            return {
                id: group.id,
                label: group.column.label,
                fields: group.fields.map( ( field ) => ( { key: field.key, header: field.header, checked: keys.includes( field.key ) } ) ),
            };
        } ).filter( ( group ) => 1 < group.fields.length );
    }

    async exportToCsv( scope = 'current_view' ) {
        if ( this.state.exporting || this.isStale() || ( 'selected' !== scope && 'current_view' !== scope && this.getResultHold() ) ) {
            return false;
        }
        // The stored columns, not folded (foldColumns): a layout stored with several columns
        // writes the file it always wrote.
        const columns = this.getShownColumns( this.state.layout.columns );
        const token = this.getResultSetToken();
        this.setState( { exporting: true } );

        let success = false;
        try {
            // Every scope writes the same values for the same column: the row's data, never the
            // text a cell shows (a status badge, an action's label, an icon), so "This page",
            // the selection and every row agree (review 7).
            let rows = [];
            let scopeKey = 'current';

            if ( 'all_filtered' === scope ) {
                // Every row that matches and this user may see, also the ones they can only view.
                rows = await this.fetchRowsForExport( {} );
                scopeKey = 'filtered';
            } else if ( 'all_rows' === scope ) {
                rows = await this.fetchRowsForExport( { filters: [], search: '', args: { filter: false, search: '' } } );
                scopeKey = 'all';
            } else if ( 'selected' === scope && this.state.allMatching ) {
                // The same set as bulk edit and Edit one by one: what "select all" got.
                const ids = this.state.matchingIds || [];
                if ( 'recipe' === this.props.options.route ) {
                    rows = ids.length ? await this.fetchRowsForExport( { filters: [], search: '', args: { filter: false, search: '', ids } } ) : [];
                } else {
                    const selected = new Set( ids.map( ( id ) => `${ id }` ) );
                    rows = ( await this.fetchRowsForExport( {} ) ).filter( ( row ) => selected.has( `${ this.getRowKey( row ) }` ) );
                }
                scopeKey = 'selected';
            } else if ( 'selected' === scope ) {
                const keys = Object.keys( this.state.selectedRows ).filter( ( key ) => this.state.selectedRows[ key ] );
                if ( 'recipe' === this.props.options.route && this.getRequestFields() ) {
                    // Rows of other pages were loaded with the fields of the columns shown then:
                    // load the selected recipes again, with what the columns show now.
                    rows = await this.fetchRowsForExport( { filters: [], search: '', args: { filter: false, search: '', ids: keys.map( ( key ) => parseInt( key ) ) } } );
                } else {
                    rows = keys.map( ( key ) => this.selectedData[ key ] ).filter( ( row ) => row );
                }
                scopeKey = 'selected';
            } else {
                rows = this.state.data;
            }

            // An export of the filtered rows or of the selection is about what the table shows:
            // when that changed while the rows loaded, it would hold something else.
            if ( ( 'all_filtered' === scope || 'selected' === scope ) && ! this.isCurrentResultSet( token ) ) {
                if ( ! this.unmounted ) {
                    alertDialog( { message: __wprm( 'The table changed while the export was loading, so nothing was exported. Please export again.' ) } );
                }
                return false;
            }

            // A column can name its unit in the file (exportHeader), like "Prep Time (minutes)",
            // or write several columns (exportFields), like a product's name, ASIN and availability.
            // The export window chooses which of those fields (getExportDetailChoices()).
            const parts = getExportParts( columns, exportDetailsByTable[ this.props.type ] || {}, this.getFold(), this.state.columns );
            const headers = parts.map( ( part ) => part.header );
            const csvRows = rows.map( ( row ) => parts.map( ( part ) => part.value( row ) ) );

            downloadToCsv( this.getExportFileName( scopeKey ), headers, csvRows );
            success = true;
        } catch ( error ) {
            console.error( 'WPRM manage CSV export failed', error );
            if ( ! error || ! error.requestFailed ) {
                alertDialog( { message: __wprm( 'Could not export this table. Please try again.' ) } );
            }
        } finally {
            if ( ! this.unmounted ) {
                this.setState( { exporting: false } );
            }
        }
        return success;
    }

    hasActiveFilters() {
        return 0 < this.getMeaningfulFilters().length || !! this.state.search || ( Array.isArray( this.props.filter ) && 2 === this.props.filter.length );
    }

    /**
     * What "Clear" takes away, in words: the search, the filters or both.
     */
    getClearLabel() {
        const filters = 0 < this.getMeaningfulFilters().length;
        if ( this.state.search && filters ) {
            return __wprm( 'Clear search and filters' );
        }
        return this.state.search ? __wprm( 'Clear search' ) : __wprm( 'Clear filters' );
    }

    /**
     * What the table says when nothing matches: after a search, filters, or both.
     */
    renderNothingMatches() {
        const options = this.props.options;
        const isRecipeTable = 'recipe' === options.id;
        const filters = 0 < this.getMeaningfulFilters().length || ( Array.isArray( this.props.filter ) && 2 === this.props.filter.length );
        const search = !! this.state.search;
        let text;
        if ( search && filters ) {
            text = isRecipeTable ? __wprm( 'No recipes match your search and filters.' ) : __wprm( 'Nothing matches your search and filters.' );
        } else if ( search ) {
            text = isRecipeTable ? __wprm( 'No recipes match your search.' ) : __wprm( 'Nothing matches your search.' );
        } else {
            text = isRecipeTable ? __wprm( 'No recipes match your filters.' ) : __wprm( 'Nothing matches these filters.' );
        }
        const canClear = search || 0 < this.getMeaningfulFilters().length;

        return (
            <span>
                { text }
                {
                    canClear
                    &&
                    <>
                        { ' ' }
                        <button type="button" className="button-link" onClick={ () => this.clearFilters() }>{ this.getClearLabel() }</button>
                    </>
                }
            </span>
        );
    }

    /**
     * What "Export CSV" does, for its tooltip. On Recipes it also points to the recipe export of
     * Bulk edit, which is the one to move recipes to another site.
     */
    getExportTitle() {
        const text = __wprm( 'Download this table as a CSV file: the rows and columns shown here.' );
        return 'recipe' === this.props.options.id ? `${ text } ${ this.getRecipeExportNote() }` : text;
    }

    getRecipeExportNote() {
        return __wprm( 'To move recipes to another site, use Bulk edit and choose Export.' );
    }

    openExportModal() {
        const currentRows = this.state.data.length;
        const filteredRows = false !== this.state.countFiltered ? parseInt( this.state.countFiltered ) : currentRows;
        const totalRows = false !== this.state.countTotal ? parseInt( this.state.countTotal ) : filteredRows;

        if ( 'undefined' === typeof WPRM_Modal || ! WPRM_Modal || ! WPRM_Modal.open ) {
            this.exportToCsv( 'current_view' );
            return;
        }

        WPRM_Modal.open( 'manage-export-csv', {
            currentRows,
            filteredRows,
            totalRows,
            showFilteredOption: this.hasActiveFilters() && filteredRows !== totalRows,
            note: 'recipe' === this.props.options.id ? this.getRecipeExportNote() : '',
            // Which fields a column that writes several (like Amazon Product) puts in the file.
            details: this.getExportDetailChoices(),
            onConfirm: ( scope, details ) => {
                if ( details && 'object' === typeof details ) {
                    exportDetailsByTable[ this.props.type ] = { ...( exportDetailsByTable[ this.props.type ] || {} ), ...details };
                }
                return this.exportToCsv( scope );
            },
        } );
    }

    /*
     * Rendering.
     */

    getRowActions( row ) {
        const options = this.props.options;
        if ( options.rowActions ) {
            return options.rowActions( row, this ) || [];
        }
        if ( this.legacyActionsColumn && this.legacyActionsColumn.Cell ) {
            const index = this.state.data.indexOf( row );
            return getLegacyActions( renderCell( row, index, this.legacyActionsColumn ) );
        }
        return [];
    }

    /*
     * Quick look (options.peek).
     */

    isPeeked( row ) {
        return null !== this.state.peekKey && undefined !== this.state.peekKey && `${ this.getRowKey( row ) }` === this.state.peekKey;
    }

    getPeekIndex() {
        return this.state.peekKey ? this.state.data.findIndex( ( row ) => this.isPeeked( row ) ) : -1;
    }

    /**
     * Close the panel. The focus goes back to the button of its row.
     */
    closePeek() {
        const index = this.getPeekIndex();
        this.setState( { peekKey: null, peekPending: null }, () => {
            const root = this.rootRef.current;
            const link = this.peekViaLink && root ? root.querySelector( '.wprm-manage-peek-link' ) : null;
            const button = link || ( root && 0 <= index ? root.querySelector( `tr[data-row="${ index }"] .wprm-manage-peek-button` ) : null );
            if ( button ) {
                button.focus();
            }
        } );
    }

    /**
     * "Open quick look" above the table: the panel on the first row of the page, or closed again.
     */
    togglePeekFromLink() {
        if ( this.state.peekKey ) {
            this.closePeek();
            return;
        }
        const first = this.state.data[0];
        if ( first ) {
            this.peekViaLink = true;
            this.setState( { peekKey: `${ this.getRowKey( first ) }`, peekPending: null, panelOpen: false } );
        }
    }

    /**
     * The row before (-1) or after (1) the one in the panel; past the rows of this page, the
     * last or first row of the page before or after it.
     */
    stepPeek( direction ) {
        const index = this.getPeekIndex();
        if ( 0 > index || this.isStale() ) {
            return;
        }
        const next = this.state.data[ index + direction ];
        if ( next ) {
            this.setState( { peekKey: `${ this.getRowKey( next ) }` } );
            return;
        }
        const page = this.state.page + direction;
        if ( 0 <= page && page < this.state.pages ) {
            this.setState( { page, peekPending: 0 < direction ? 'first' : 'last' }, () => this.fetchData() );
        }
    }

    renderPeek() {
        const Peek = this.props.options.peek;
        const index = Peek ? this.getPeekIndex() : -1;
        if ( 0 > index ) {
            return null;
        }
        const total = parseInt( this.state.countFiltered ) || 0;
        // On the way to another page the panel still shows the row of the page it came from.
        const pending = this.state.peekPending;
        const page = pending ? this.state.page + ( 'first' === pending ? -1 : 1 ) : this.state.page;
        return (
            <ErrorBoundary module="Manage quick look">
                <Peek
                    row={ this.state.data[ index ] }
                    position={ page * this.state.pageSize + index + 1 }
                    total={ total }
                    canPrevious={ 0 < index || 0 < this.state.page }
                    canNext={ index < this.state.data.length - 1 || this.state.page < this.state.pages - 1 }
                    busy={ this.isStale() }
                    onPrevious={ () => this.stepPeek( -1 ) }
                    onNext={ () => this.stepPeek( 1 ) }
                    onClose={ () => this.closePeek() }
                    datatable={ this }
                />
            </ErrorBoundary>
        );
    }

    renderPrimary( row, index, column ) {
        const options = this.props.options;
        const hasMenu = !! ( options.rowActions || this.legacyActionsColumn );
        let content;

        if ( options.renderPrimary ) {
            content = options.renderPrimary( row, this, () => renderCell( row, index, column ) );
        } else if ( options.openRow ) {
            content = (
                <button type="button" className="wprm-manage-primary-open" onClick={ () => options.openRow( row, this ) }>
                    { this.getRowLabel( row ) }
                </button>
            );
        } else {
            content = renderCell( row, index, column );

            // The name opens the row like the old pencil (or eye, to view) did.
            const open = this.primaryIsName && this.legacyActionsColumn ? this.getRowActions( row ).find( ( action ) => ! action.disabled && [ 'pencil', 'edit', 'eye' ].includes( action.type ) ) : null;
            if ( open && ! hasInteractive( content ) && null !== content && '' !== content ) {
                content = (
                    <Tip text={ open.label }>
                        <button type="button" className="wprm-manage-primary-open" onClick={ () => open.onSelect() }>
                            { content }
                        </button>
                    </Tip>
                );
            }
        }

        // At most three actions show as buttons; more go in the "⋯" menu. Counted per row:
        // rows can have fewer actions than others (permissions, state).
        let actions = null;
        if ( hasMenu ) {
            const list = getActionList( this.getRowActions( row ) );
            if ( list.length && list.length <= INLINE_ACTIONS ) {
                actions = <RowActions actions={ list } rowLabel={ this.getRowLabel( row ) } disabled={ this.isStale() } />;
            } else if ( list.length ) {
                actions = (
                    <RowMenu
                        label={ `${ __wprm( 'Actions for' ) } ${ this.getRowLabel( row ) }` }
                        getItems={ () => this.getRowActions( row ) }
                        disabled={ this.isStale() }
                    />
                );
            }
        }

        // "Quick look": the row as a read-only panel next to the table (options.peek).
        if ( options.peek ) {
            const peeked = this.isPeeked( row );
            actions = (
                <span className="wprm-manage-row-buttons">
                    <Tip text={ __wprm( 'Quick look' ) }>
                        <button
                            type="button"
                            className={ `wprm-manage-icon-button wprm-manage-peek-button${ peeked ? ' wprm-manage-peek-button-on' : '' }` }
                            aria-label={ `${ __wprm( 'Quick look at' ) } ${ this.getRowLabel( row ) }` }
                            aria-pressed={ peeked }
                            disabled={ this.isStale() }
                            onClick={ () => {
                                if ( peeked ) {
                                    this.closePeek();
                                } else {
                                    this.peekViaLink = false;
                                    this.setState( { peekKey: `${ this.getRowKey( row ) }`, peekPending: null, panelOpen: false } );
                                }
                            } }
                        >
                            <ManageIcon type="eye" />
                        </button>
                    </Tip>
                    { actions }
                </span>
            );
        }

        return (
            <div className="wprm-manage-primary">
                {
                    // Came in since this user last opened the table.
                    row && true === row.is_new
                    &&
                    <Tip text={ getNewRowText( this.state.newSince ) }>
                        <span className="wprm-manage-new"><span className="screen-reader-text">{ __wprm( 'New' ) }</span></span>
                    </Tip>
                }
                <div className="wprm-manage-primary-content">{ content }</div>
                { actions }
            </div>
        );
    }

    /**
     * Where the checks of the recipes stand, when the table or one of its views uses them:
     * still being made (and what waits for that), stalled, or some that could not be made.
     *
     * @param {string} hold Why actions on everything that matches wait, or ''.
     */
    renderChecksState( hold ) {
        const { checksPending, checksFailed, checksFailedNames, checksStalled } = this.state;
        const parts = [];

        if ( 0 < checksPending ) {
            const recipes = 1 === checksPending ? __wprm( 'recipe' ) : __wprm( 'recipes' );
            parts.push(
                <span key="pending" className="wprm-manage-muted wprm-manage-checks-state" role="status">
                    {
                        checksStalled
                        ? `${ __wprm( 'Checking stopped with' ) } ${ checksPending.toLocaleString() } ${ recipes } ${ __wprm( 'to go, so these counts may be incomplete.' ) }`
                        : `${ __wprm( 'Checking' ) } ${ checksPending.toLocaleString() } ${ recipes }...`
                    }
                    { hold && ! checksStalled ? ` ${ hold }` : '' }
                    { checksStalled && <> { ' ' }<button type="button" className="button-link" onClick={ () => this.resumeChecks() }>{ __wprm( 'Go on checking' ) }</button></> }
                </span>
            );
        }

        if ( 0 < checksFailed ) {
            const names = checksFailedNames.slice( 0, 3 ).join( ', ' );
            const more = checksFailed - Math.min( 3, checksFailedNames.length );
            parts.push(
                <span key="failed" className="wprm-manage-checks-failed" role="alert">
                    {
                        // Says exactly what the queries do: only a filter on a Checks result or a
                        // missing check leaves them out (finding 6 of review 4).
                        `${ checksFailed.toLocaleString() } ${ 1 === checksFailed ? __wprm( 'recipe could not be checked' ) : __wprm( 'recipes could not be checked' ) }${ names ? `: ${ names }${ 0 < more ? ` ${ __wprm( 'and' ) } ${ more.toLocaleString() } ${ __wprm( 'more' ) }` : '' }` : '' }. ${ 1 === checksFailed ? __wprm( 'It is left out of lists and counts that filter on a Checks result or missing check, and still shows in the others.' ) : __wprm( 'They are left out of lists and counts that filter on a Checks result or missing check, and still show in the others.' ) } ${ __wprm( 'Opening and saving a recipe checks it again.' ) }`
                    }
                    { ' ' }
                    <button type="button" className="button-link" onClick={ () => this.retryFailedChecks() }>{ __wprm( 'Try again' ) }</button>
                </span>
            );
        }

        return parts.length ? parts : null;
    }

    renderFixedFilter() {
        const filter = this.props.filter;
        if ( ! Array.isArray( filter ) || 2 !== filter.length ) {
            return null;
        }
        let column = this.state.columns.find( ( entry ) => entry.id === filter[0] || entry.id === `tag_${ filter[0] }` );
        const value = decodeURIComponent( filter[1] );

        // Routes that list their fixed keys match them exactly, like the recipe of a rating.
        if ( Array.isArray( getFixedFilters( this.props.options ) ) ) {
            column = { ...( column || { label: filter[0] } ), filterDef: { type: 'exact' } };
        }
        let termName = column && column.filterDef && 'terms' === column.filterDef.type ? ( id ) => getTermName( column.filterDef.taxonomy, id ) : null;

        // A link to the recipes of one term, like an ingredient's total: the route matches that
        // term exactly and names it, so the chip says "is butter" instead of the term's ID.
        const fixedTerm = this.state.fixedFilterTerm;
        if ( fixedTerm ) {
            const known = termName;
            column = { ...( column || { label: this.props.filterLabel || filter[0] } ), filterDef: { type: 'terms' } };
            termName = ( id ) => ( known ? known( id ) : null ) || fixedTerm;
        }

        const backTo = this.props.backTo;

        return (
            <React.Fragment key="fixed">
                {
                    // Came here through a link on another table: the way back to it, as it was
                    // left, at the very start of the line.
                    backTo
                    &&
                    <button type="button" className="button-link wprm-manage-back" onClick={ backTo.onBack }>
                        <ManageIcon type="chevronLeft" />
                        { `${ __wprm( 'Back to' ) } ${ backTo.label }` }
                    </button>
                }
                <FilterChip
                    column={ column || { label: filter[0] } }
                    value={ value }
                    fixed
                    termName={ termName }
                    onRemove={ () => this.props.onRemoveFilter() }
                />
            </React.Fragment>
        );
    }

    render() {
        const options = this.props.options;

        if ( ! options ) {
            return null;
        }

        if ( ! this.requirementMet() ) {
            const bundle = options.required[0].toUpperCase() + options.required.substring( 1 );
            return (
                <div className="wprm-manage wprm-manage-requirement">
                    <p>{ `${ options.label ? options.label.plural : '' }: ${ __wprm( 'This feature is only available in' ) } WP Recipe Maker ${ bundle } Bundle.` }</p>
                    <a href={ wprm_admin_manage.paid_info_url || 'https://bootstrapped.ventures/wp-recipe-maker/get-the-plugin/' } target="_blank" rel="noopener noreferrer">{ __wprm( 'What these do' ) }</a>
                </div>
            );
        }

        const { data, loading, exporting, filters, columns, layout } = this.state;
        const shownColumns = this.getShownColumns();
        const labels = options.label || { singular: __wprm( 'Row' ), plural: __wprm( 'Rows' ) };
        const isRecipeTable = 'recipe' === options.id;
        const total = parseInt( this.state.countTotal ) || 0;
        const filteredCount = parseInt( this.state.countFiltered ) || 0;
        const isFirstRecipe = isRecipeTable && ! loading && false !== this.state.countTotal && 0 === total;
        // What was just moved to the trash, with the way back.
        const trashedBar = 0 < ( this.state.trashed || [] ).length
            ? (
                <TrashedBar
                    rows={ this.state.trashed }
                    busy={ !! this.state.restoring }
                    onUndo={ () => this.undoTrashed() }
                    onDismiss={ () => this.setState( { trashed: [] }, () => this.focusAfterTrashedBar() ) }
                />
            )
            : null;
        const searchMode = this.getSearchMode();
        const filtering = this.hasActiveFilters();
        const selectedCount = this.getSelectionCount();
        const stale = this.isStale();
        const hold = this.getResultHold();
        const selectable = this.getSelectableCount();
        const showSelection = !! options.bulkEdit || isRecipeTable || false !== options.csvExport;
        const hasFilters = columns.some( ( column ) => column.filterDef );
        const modified = this.isModified();
        const showViews = 0 < this.state.views.length && this.showViewsRow();
        // A table that has no view left to show (removed in two tabs, a shared view deleted
        // after the default one was removed, or stored data) offers the default ones back where
        // the tabs would be. That includes a table whose only default view is the generated
        // "All ..." (review 8, finding 1; review 9, finding 1). Since the view that shows everything
        // always stays, this is only reached by a table whose views have none with that id.
        const showRestoreViews = ! showViews && false !== options.views && 0 === this.state.views.length && this.hasChangedBuiltIns();
        const typing = this.isTypingSearch();
        // The Columns button always shows (to reorder, resize and see what there is); the "+" at
        // the end of the header only while there is a column left to add.
        // A column kept for what was stored with it (pickable: false) is only offered while it
        // shows, and its filter (addFilter: false) only while it filters or shows.
        // The ids shown can fold several stored columns into one (foldColumns): the Columns panel,
        // "+" and the header's menu work on what shows.
        const displayIds = this.getDisplayIds();
        const pickableColumns = columns.filter( ( column ) => false !== column.pickable || displayIds.includes( column.id ) );
        const filterColumns = columns.filter( ( column ) => false !== column.addFilter || displayIds.includes( column.id ) || layout.columns.includes( column.id ) || filters.some( ( filter ) => filter && filter.id === column.id ) );
        const hiddenColumns = pickableColumns.filter( ( column ) => ! displayIds.includes( column.id ) ).length;
        const showColumnsButton = 1 < pickableColumns.length && false !== options.columnsButton;
        // "Export CSV" downloads the table as shown; it is not the recipe export of Bulk edit.
        const exportTitle = this.getExportTitle();
        const countLabels = options.countLabel || labels;
        const termNameFor = ( column ) => ( column && column.filterDef && 'terms' === column.filterDef.type ? ( id ) => getTermName( column.filterDef.taxonomy, id ) : null );
        const counts = this.canCount() ? ( id, values ) => this.countFilterValues( id, values ) : null;
        const groupsOrder = options.groupsOrder || null;

        const selectionActions = [];
        // Nothing acts on rows that are being replaced, or on a selection still being made.
        const selectionBusy = stale || this.state.selectingAll || !! this.state.busyMessage;
        // Rows ticked by hand on more than one page can add up to more than the table's actions
        // take at once: the bar then says the limit (Sol review 2).
        const overSelectLimit = 0 < ( options.maxSelection || 0 ) && selectedCount > options.maxSelection;
        if ( options.bulkEdit ) {
            selectionActions.push( { id: 'bulk', label: `${ __wprm( 'Bulk edit' ) }...`, primary: true, disabled: selectionBusy || overSelectLimit, onClick: () => this.openBulkEdit() } );
        }
        if ( options.mergeTerms ) {
            // The window needs the rows themselves, which only the page that shows has.
            const ids = ( this.getSelectionIds() || [] ).map( ( id ) => `${ id }` );
            const terms = this.state.data.filter( ( row ) => ids.includes( `${ this.getRowKey( row ) }` ) );
            const onPage = 0 < terms.length && terms.length === ids.length;

            selectionActions.push( {
                id: 'merge',
                label: `${ __wprm( 'Merge' ) }...`,
                title: onPage ? '' : __wprm( 'Tick the rows to merge on this page. More can be added in the window.' ),
                disabled: selectionBusy || ! onPage,
                onClick: () => mergeTermsOf( { datatable: this, terms } ),
            } );
        }
        if ( isRecipeTable ) {
            selectionActions.push( { id: 'queue', label: __wprm( 'Edit one by one' ), disabled: selectionBusy || this.state.queueLoading, onClick: () => this.startRecipeQueue( true ) } );
        }
        if ( false !== options.csvExport ) {
            selectionActions.push( { id: 'export', icon: 'download', label: __wprm( 'Export CSV' ), title: exportTitle, disabled: selectionBusy || exporting || overSelectLimit, onClick: () => this.exportToCsv( 'selected' ) } );
        }

        // Some routes (revisions) send no total: then only the matching count is shown. A count
        // past the recipes checked one by one is an estimate (VERIFY_LIMIT on the server), one
        // that depends on checks still being made can still change.
        const about = this.state.approximate ? `${ __wprm( 'About' ) } ` : '';
        const partial = this.usesChecks() && 0 < this.state.checksPending ? '…' : '';
        // While a search is typed the count line and the table say the same.
        const staleText = typing ? __wprm( 'Searching...' ) : __wprm( 'Loading...' );
        const countText = stale
            ? staleText
            : filtering && total
            ? `${ about }${ filteredCount.toLocaleString() }${ partial } ${ __wprm( 'of' ) } ${ total.toLocaleString() } ${ ( 1 === total ? countLabels.singular : countLabels.plural ).toLowerCase() }`
            : `${ about }${ filteredCount.toLocaleString() }${ partial } ${ ( 1 === filteredCount ? countLabels.singular : countLabels.plural ).toLowerCase() }`;

        return (
            <div ref={ this.rootRef } className={ `wprm-manage wprm-manage-page${ this.state.panelOpen ? ' wprm-manage-page-panel' : '' }` } data-table={ this.props.type }>
                <div className="wprm-manage-main">
                    {
                        showViews
                        &&
                        <Views
                            recipeChecks={ isRecipeTable && ! ( preferences.getPins() || DEFAULT_PINS ).includes( 'recipe-checks' ) }
                            suggestedName={ isRecipeTable && activeCheck( this.state.filters )?.[0] }
                            views={ this.state.views }
                            active={ this.state.activeView }
                            modified={ modified }
                            narrowed={ 0 < this.getMeaningfulFilters().length || !! this.state.search || this.isTypingSearch() }
                            saving={ !! this.state.savingView }
                            counts={ options.viewCounts ? { ...this.state.viewCounts, ...options.viewCounts( this.state.views, this ) } : this.state.viewCounts }
                            onSelect={ ( id ) => this.selectView( id ) }
                            onSave={ ( data ) => this.saveView( data ) }
                            onRename={ ( view, name ) => this.renameView( view, name ) }
                            onDelete={ ( view ) => this.deleteView( view ) }
                            canRestore={ this.hasChangedBuiltIns() }
                            onRestore={ () => this.restoreDefaultViews() }
                            canShare={ false !== options.shareViews }
                        />
                    }
                    {
                        showRestoreViews
                        &&
                        <div className="wprm-manage-views wprm-manage-views-empty">
                            <span className="wprm-manage-views-empty-text">{ __wprm( 'All views of this table were removed.' ) }</span>
                            <button type="button" className="button button-compact" onClick={ () => this.restoreDefaultViews() }>
                                { __wprm( 'Restore the default views' ) }
                            </button>
                        </div>
                    }
                    <div className="wprm-manage-toolbar">
                        {
                            searchMode
                            &&
                            <SearchInput
                                className="wprm-manage-toolbar-search"
                                value={ this.state.searchInput }
                                placeholder={ options.searchPlaceholder || `${ __wprm( 'Search' ) } ${ labels.plural.toLowerCase() }...` }
                                aria-label={ options.searchPlaceholder || `${ __wprm( 'Search' ) } ${ labels.plural.toLowerCase() }` }
                                onChange={ ( event ) => this.onSearchInput( event.target.value ) }
                            />
                        }
                        {
                            hasFilters
                            &&
                            <FilterButton
                                columns={ filterColumns }
                                oftenFiltered={ options.oftenFiltered }
                                activeIds={ filters.map( ( filter ) => filter.id ) }
                                valueFor={ ( id ) => {
                                    const found = this.getMeaningfulFilters().find( ( filter ) => filter.id === id );
                                    return found ? found.value : false;
                                } }
                                labels={ labels }
                                counts={ counts }
                                groupsOrder={ groupsOrder }
                                preselect={ this.state.preselectFilter }
                                setPreselect={ ( id ) => this.setState( { preselectFilter: id } ) }
                                registerOpener={ ( opener ) => { this.openFilterFor = opener; } }
                                onApply={ ( id, value ) => this.setFilter( id, value ) }
                            />
                        }
                        { options.headerLinks ? <div className="wprm-manage-toolbar-links">{ options.headerLinks( this ) }</div> : null }
                        <span className="wprm-manage-grow" />
                        {
                            showColumnsButton
                            &&
                            <button
                                type="button"
                                className={ `wprm-manage-button${ this.state.panelOpen ? ' wprm-manage-button-open' : '' }` }
                                aria-expanded={ this.state.panelOpen }
                                onClick={ () => this.setState( { panelOpen: ! this.state.panelOpen, peekKey: null, peekPending: null } ) }
                            >
                                <ManageIcon type="columns" />
                                { __wprm( 'Columns' ) }
                                <span className="wprm-manage-button-count">{ displayIds.length }</span>
                            </button>
                        }
                        {
                            false !== options.csvExport
                            &&
                            <Tip text={ hold || exportTitle } placement="bottom" wrap>
                                <button type="button" className="wprm-manage-button wprm-manage-export-button" onClick={ this.openExportModal } disabled={ loading || stale || exporting || 0 === shownColumns.length || !! hold }>
                                    <ManageIcon type="download" />
                                    { __wprm( 'Export CSV' ) }
                                </button>
                            </Tip>
                        }
                        { options.headerButtons ? options.headerButtons( this ) : null }
                        {
                            options.createButton
                            &&
                            <button type="button" className="wprm-manage-button wprm-manage-button-primary" onClick={ () => options.createButton( this ) }>
                                { `${ __wprm( 'Create' ) } ${ labels.singular.toLowerCase() }` }
                            </button>
                        }
                    </div>
                    {
                        searchMode && ! stale && this.state.search && this.state.parentSearchLimited
                        &&
                        <p className="wprm-manage-search-note wprm-manage-muted" role="status">
                            {
                                'scan' === this.state.parentSearchLimited
                                ? __wprm( 'Only the 2,000 newest posts that match were searched. Search for the recipe name for the rest.' )
                                : __wprm( 'Showing recipes from the 200 newest posts that match. Search for the recipe name for the rest.' )
                            }
                        </p>
                    }
                    <div className="wprm-manage-chipline">
                        { this.renderFixedFilter() }
                        {
                            this.getMeaningfulFilters().map( ( filter ) => {
                                const column = columns.find( ( entry ) => entry.id === filter.id );
                                return (
                                    <FilterChip
                                        key={ filter.id }
                                        column={ column || { label: filter.id } }
                                        value={ filter.value }
                                        labels={ labels }
                                        counts={ counts }
                                        termName={ termNameFor( column ) }
                                        onRemove={ () => this.setFilter( filter.id, false ) }
                                        onApply={ ( value ) => this.setFilter( filter.id, value ) }
                                    />
                                );
                            } )
                        }
                        <span className="wprm-manage-countline" aria-live="polite">
                            { false !== this.state.countFiltered && countText }
                            { options.totalsExtra ? <span className="wprm-manage-totals-extra">{ options.totalsExtra( this ) }</span> : null }
                        </span>
                        {
                            isRecipeTable && 0 < filteredCount
                            &&
                            <Tip text={ hold } wrap>
                                <button type="button" className="button-link" disabled={ this.state.queueLoading || stale || !! hold } onClick={ () => this.startRecipeQueue( false ) }>
                                    { __wprm( 'Edit these one by one' ) }
                                </button>
                            </Tip>
                        }
                        {
                            // The quick look is also on every row, but only shows there on hover.
                            options.peek && 0 < data.length
                            &&
                            <button type="button" className="button-link wprm-manage-peek-link" aria-expanded={ !! this.state.peekKey } disabled={ stale && ! this.state.peekKey } onClick={ () => this.togglePeekFromLink() }>
                                { this.state.peekKey ? __wprm( 'Close quick look' ) : __wprm( 'Open quick look' ) }
                            </button>
                        }
                        {
                            ( 0 < this.getMeaningfulFilters().length || this.state.search )
                            &&
                            <button type="button" className="button-link" onClick={ () => this.clearFilters() }>{ this.getClearLabel() }</button>
                        }
                        {
                            // Without a row of views, "Save view" shows here once something changed.
                            ! showViews && ( modified || this.state.savingView ) && 0 < this.state.views.length
                            &&
                            <SaveViewButton view={ this.getActiveView() } canUpdate={ false } canShare={ false !== options.shareViews } onSave={ ( data ) => this.saveView( data ) } />
                        }
                        { this.state.busyMessage && <span className="wprm-manage-muted" role="status">{ this.state.busyMessage }</span> }
                        { this.state.retryUrlAction &&
                            <button type="button" className="button-link" onClick={ () => options.urlAction( this, this.state.retryUrlAction ) }>
                                { __wprm( 'Open as new recipe' ) }
                            </button>
                        }
                        { this.renderChecksState( hold ) }
                    </div>
                    {
                        isFirstRecipe
                        ?
                        <>
                            { /* The last recipe went to the trash: the way back stays. */ }
                            { trashedBar && <div className="wprm-manage-card wprm-manage-card-trashed">{ trashedBar }</div> }
                            <FirstRecipeEmptyState onCreate={ () => options.createButton( this ) } />
                        </>
                        :
                        <div className="wprm-manage-card">
                            <IconStyle>
                            <ErrorBoundary module="Datatable">
                                <Grid
                                    scrollRef={ this.scrollRef }
                                    nameMin={ options.nameMinWidth }
                                    shrinkShare={ options.shrinkShare }
                                    columns={ withHeaderFilters( shownColumns, filterColumns, this.getFold() ) }
                                    widths={ this.getDisplayWidths() }
                                    rows={ data }
                                    loading={ loading }
                                    stale={ stale }
                                    staleText={ staleText }
                                    showAdd={ 0 < hiddenColumns }
                                    totalRows={ filteredCount }
                                    rowKey={ ( row ) => this.getRowKey( row ) }
                                    peekKey={ this.state.peekKey || null }
                                    cellReady={ ( column ) => this.isCellReady( column ) }
                                    rowLabel={ ( row ) => this.getRowLabel( row ) }
                                    noDataText={
                                        this.state.loadError
                                        ? (
                                            <span className="wprm-manage-load-error" role="alert">
                                                { __wprm( 'These could not be loaded.' ) }{ ' ' }
                                                <button type="button" className="button-link" onClick={ () => this.fetchData() }>{ __wprm( 'Try again' ) }</button>
                                            </span>
                                        )
                                        : filtering
                                        ? this.renderNothingMatches()
                                        : ( options.noDataText || __wprm( 'No rows found' ) )
                                    }
                                    selection={ showSelection ? {
                                        isSelected: ( key ) => this.isSelected( key ),
                                        canSelect: ( row ) => this.canSelectRow( row ),
                                        toggle: ( key ) => this.toggleSelectRow( key ),
                                        setRange: ( keys, on ) => this.setRowsSelected( keys, on ),
                                        // Counts up when the selection is cleared: a range then starts anew.
                                        cleared: this.selectionCleared || 0,
                                        togglePage: ( keys ) => this.togglePage( keys ),
                                    } : null }
                                    renderPrimary={ ( row, index, column ) => this.renderPrimary( row, index, column ) }
                                    renderAddColumn={ () => (
                                        <AddColumn
                                            columns={ pickableColumns }
                                            shown={ displayIds }
                                            often={ options.oftenAdded }
                                            onAdd={ ( id ) => this.setDisplayColumns( [ ...displayIds, id ] ) }
                                            onOpenPanel={ () => this.setState( { panelOpen: true, peekKey: null, peekPending: null } ) }
                                        />
                                    ) }
                                    grid={ {
                                        sort: this.state.sort,
                                        onSort: ( id, desc ) => this.setState( { sort: [ { id, desc } ], page: 0 }, () => this.fetchData() ),
                                        filterValueFor: ( id ) => {
                                            const found = this.getMeaningfulFilters().find( ( filter ) => filter.id === id );
                                            return found ? found.value : false;
                                        },
                                        countOptions: counts,
                                        termNameFor,
                                        onQuickFilter: ( id, value ) => this.setFilter( id, value ),
                                        onOpenFilter: ( id ) => {
                                            if ( this.openFilterFor ) {
                                                this.openFilterFor( id );
                                            }
                                        },
                                        onMove: ( id, direction ) => this.moveColumn( id, direction ),
                                        onHide: ( id ) => this.setDisplayColumns( displayIds.filter( ( entry ) => entry !== id ) ),
                                        onResize: ( id, width, save ) => this.setLayout( { ...this.state.layout, widths: { ...this.state.layout.widths, [ id ]: this.clampColumnWidth( id, width ) } }, save ),
                                        onFit: ( id ) => this.setLayout( { ...this.state.layout, widths: { ...this.state.layout.widths, [ id ]: this.clampColumnWidth( id, measureFit( this.scrollRef.current, id ) ) } } ),
                                        isPrimary: ( id ) => id === this.primaryId,
                                        canMoveLeft: ( id ) => 1 < displayIds.indexOf( id ),
                                        canMoveRight: ( id ) => displayIds.indexOf( id ) < displayIds.length - 1,
                                    } }
                                />
                            </ErrorBoundary>
                            </IconStyle>
                            {
                                // What was just moved to the trash, with the way back.
                                trashedBar
                            }
                            {
                                // The selection bar comes above the pages, so rows can be ticked on
                                // more than one page.
                                showSelection && 0 < selectedCount
                                &&
                                <SelectionBar
                                    count={ selectedCount }
                                    allMatching={ this.state.allMatching }
                                    selectable={ selectable }
                                    viewOnly={ this.state.allMatching ? this.state.matchingSkipped : Math.max( 0, filteredCount - selectable ) }
                                    limited={ this.state.allMatching && this.state.matchingLimited }
                                    selecting={ this.state.selectingAll }
                                    hold={ stale ? __wprm( 'Loading...' ) : hold }
                                    labels={ labels }
                                    selectLimit={ options.maxSelection || 0 }
                                    onSelectAll={ () => this.selectAllMatching() }
                                    onClear={ () => this.clearSelection() }
                                    actions={ selectionActions }
                                />
                            }
                            {
                                <Pagination
                                    page={ this.state.page }
                                    pages={ this.state.pages }
                                    pageSize={ this.state.pageSize }
                                    total={ filteredCount }
                                    onPage={ ( page ) => this.setState( { page }, () => this.fetchData() ) }
                                    onPageSize={ ( pageSize ) => {
                                        preferences.setPageSize( pageSize );
                                        // The same rows in pages of another size: the ticked rows stay.
                                        this.setState( { pageSize, page: 0 }, () => this.fetchData() );
                                    } }
                                />
                            }
                        </div>
                    }
                </div>
                { this.renderPeek() }
                {
                    this.state.panelOpen
                    &&
                    <ColumnsPanel
                        columns={ pickableColumns }
                        shown={ displayIds }
                        groupsOrder={ groupsOrder }
                        onChange={ ( ids ) => this.setDisplayColumns( ids ) }
                        onReset={ () => {
                            if ( ! this.activeViewHasLayout() ) {
                                preferences.resetLayout( this.props.type );
                            }
                            this.setLayout( this.getDefaultLayout(), false );
                        } }
                        onClose={ () => this.setState( { panelOpen: false } ) }
                    />
                }
            </div>
        );
    }
}
