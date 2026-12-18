import React, { Component, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { __wprm } from 'Shared/Translations';
import ManageIcon from './icons';
import { Menu } from './Popover';
import { describeFilter, getSortLabels, renderCell, sortsBy } from './columns';

const CHECK_WIDTH = 44;
const ADD_WIDTH = 48;
// The narrowest a column the user didn't size gets when the window is too narrow for the
// table: a share of its own width, at least this, and the name column at least NAME_MIN (or
// the table's own nameMin: Recipes keeps 280, its name sits next to a thumbnail, a status badge
// and the row's "⋯").
const SHRINK_MIN = 90;
const SHRINK_SHARE = 0.65;
const NAME_MIN = 200;
// What the first column keeps for its text next to the row's actions, however narrow it is made.
const PRIMARY_TEXT_MIN = 72;

/**
 * How wide the text of an element is laid out, in px: also when the element itself is wider
 * (it fills its cell) or cuts the text off.
 *
 * @param {Element} element Element.
 * @return {number} Width, 0 without text.
 */
const textWidth = ( element ) => {
    const walker = document.createTreeWalker( element, NodeFilter.SHOW_TEXT );
    const range = document.createRange();
    let left = Infinity;
    let right = -Infinity;

    while ( walker.nextNode() ) {
        if ( walker.currentNode.nodeValue.trim() ) {
            range.selectNodeContents( walker.currentNode );
            const rect = range.getBoundingClientRect();
            if ( rect.width ) {
                left = Math.min( left, rect.left );
                right = Math.max( right, rect.right );
            }
        }
    }

    return right > left ? Math.ceil( right - left ) : 0;
};
// The width of the filter mark in a header: the icon (16px) and its gap (4px).
const FILTER_MARK = 20;
export const MIN_WIDTH = 60;
export const MAX_WIDTH = 1200;

const clamp = ( width ) => Math.max( MIN_WIDTH, Math.min( MAX_WIDTH, Math.round( width ) ) );

/**
 * A cell whose content couldn't be shown (a table's own cell renderer threw): a quiet note in
 * that cell, the rest of the table stays (review 7, finding 6). Tried again when the row changes.
 */
class CellBoundary extends Component {
    constructor( props ) {
        super( props );
        this.state = { failed: false, row: props.row };
    }

    static getDerivedStateFromError() {
        return { failed: true };
    }

    static getDerivedStateFromProps( props, state ) {
        return props.row !== state.row ? { failed: false, row: props.row } : null;
    }

    componentDidCatch( error ) {
        if ( window.console && window.console.error ) {
            window.console.error( 'WPRM Manage: a cell could not be shown.', error );
        }
    }

    render() {
        if ( this.state.failed ) {
            return <span className="wprm-manage-cell-error">{ __wprm( 'Could not show this' ) }</span>;
        }
        return this.props.children;
    }
}

// Calls a table's cell renderer while rendering itself, so what it throws stays in the cell's
// boundary (calling it in the Grid's own render would take the whole table down).
const CellContent = ( { render } ) => {
    const content = render();
    return undefined === content ? null : content;
};

/**
 * A checkbox that can show "some are ticked".
 */
const Checkbox = ( { checked, indeterminate, onChange, label, disabled } ) => (
    <input
        type="checkbox"
        className="wprm-manage-checkbox"
        checked={ !! checked }
        disabled={ disabled }
        aria-label={ label }
        ref={ ( input ) => {
            if ( input ) {
                input.indeterminate = !! indeterminate;
            }
        } }
        onChange={ onChange }
    />
);

const hasActiveFilter = ( column, grid ) => !! grid.filterValueFor( column.id )
    || ( column.headerFilters || [] ).some( ( option ) => !! grid.filterValueFor( option.id ) );

/**
 * The menu of a column header (mockups 3 and rowB): sort, filter, move, fit and hide.
 */
const HeaderMenu = ( { anchor, column, grid, onClose } ) => {
    const { onSort, onOpenFilter, onQuickFilter, onMove, onHide, onFit, isPrimary, canMoveLeft, canMoveRight } = grid;
    const filter = column.filterDef;
    const quickOptions = filter && 'options' === filter.type && filter.options.length <= 8 ? filter.options : null;
    const headerFilters = column.headerFilters || [];
    const [ optionCounts, setOptionCounts ] = useState( {} );
    const items = [];

    // Each group's counts include the other filters that are active.
    useEffect( () => {
        if ( ! grid.countOptions ) {
            return;
        }
        const groups = headerFilters.filter( ( option ) => option.options );
        if ( quickOptions ) {
            groups.push( { id: column.id, options: quickOptions } );
        }
        groups.forEach( ( { id, options } ) => {
            grid.countOptions( id, [ 'all', ...options.map( ( option ) => option.value ) ] ).then( ( result ) => {
                if ( result ) {
                    setOptionCounts( ( counts ) => ( { ...counts, [ id ]: result } ) );
                }
            } );
        } );
    }, [] );

    const addChoices = ( id, heading, allLabel, options ) => {
        const value = grid.filterValueFor( id );
        const counts = optionCounts[ id ] || {};
        const prefix = id === column.id ? 'filter' : `filter-${ id }`;
        items.push( { id: `heading-${ id }`, heading } );
        [ { value: 'all', label: allLabel }, ...options ].forEach( ( option ) => {
            const all = 'all' === option.value;
            items.push( {
                id: `${ prefix }-${ option.value }`,
                icon: 'filter',
                label: option.label,
                checked: all ? ! value : value === option.value,
                hint: undefined !== counts[ option.value ] ? `${ counts[ option.value ] }` : undefined,
                onSelect: () => onQuickFilter( id, all ? false : option.value ),
            } );
        } );
    };
    const addFilterEditor = ( field, label, id ) => {
        const value = grid.filterValueFor( field.id );
        items.push( {
            id,
            icon: 'filter',
            label,
            detail: value ? describeFilter( field, value, { termName: grid.termNameFor( field ) } ) : undefined,
            keepFocus: false,
            onSelect: () => onOpenFilter( field.id, anchor ),
        } );
    };

    if ( column.sortable ) {
        // In the words of what the column holds ("Newest first", "Highest rated first"), or the
        // column's own, like Checks: [ ascending, descending ].
        // The current sort carries a check mark (menuitemradio, aria-checked).
        const current = grid.sort && grid.sort[0] && sortsBy( column, grid.sort[0].id ) ? grid.sort[0] : null;
        items.push( { id: 'sort-heading', heading: __wprm( 'Sort' ) } );
        if ( Array.isArray( column.sortOptions ) && column.sortOptions.length ) {
            // A column that sorts in more than one way: each way in both directions, under its name.
            column.sortOptions.forEach( ( option ) => {
                const labels = getSortLabels( { sortKind: option.kind || 'text' } );
                const chosen = !! current && ( current.id === option.id || ( Array.isArray( option.also ) && option.also.includes( current.id ) ) );
                items.push(
                    { id: `sort-${ option.id }-asc`, icon: 'arrowUp', label: `${ option.label }: ${ labels[0] }`, checked: chosen && ! current.desc, onSelect: () => onSort( option.id, false ) },
                    { id: `sort-${ option.id }-desc`, icon: 'arrowDown', label: `${ option.label }: ${ labels[1] }`, checked: chosen && !! current.desc, onSelect: () => onSort( option.id, true ) },
                );
            } );
        } else {
            const sortLabels = getSortLabels( column );
            items.push(
                { id: 'sort-asc', icon: 'arrowUp', label: sortLabels[0], checked: !! current && ! current.desc, onSelect: () => onSort( column.id, false ) },
                { id: 'sort-desc', icon: 'arrowDown', label: sortLabels[1], checked: !! current && !! current.desc, onSelect: () => onSort( column.id, true ) },
            );
        }
    }

    if ( filter ) {
        if ( items.length ) {
            items.push( { id: 'sep-filter', separator: true } );
        }

        // A short list of choices is right in the menu; anything else opens its filter.
        if ( quickOptions ) {
            addChoices( column.id, headerFilters.length ? column.label : __wprm( 'Filter' ), column.headerFilterAllLabel || __wprm( 'All' ), quickOptions );
        } else {
            addFilterEditor( column, `${ __wprm( 'Filter on' ) } ${ column.label.toLowerCase() }...`, 'filter' );
        }
    }

    // Most related filters open an editor. A related filter with options can show its
    // choices directly, with its own heading, selection, and reset.
    if ( headerFilters.length ) {
        if ( headerFilters.some( ( option ) => ! option.options ) ) {
            if ( items.length ) {
                items.push( { id: 'sep-related-filters', separator: true } );
            }
            items.push( { id: 'related-heading', heading: filter ? __wprm( 'Other filters' ) : __wprm( 'Filter' ) } );
        }
        headerFilters.forEach( ( option ) => {
            if ( option.options ) {
                if ( items.length ) {
                    items.push( { id: `sep-${ option.id }`, separator: true } );
                }
                addChoices( option.id, option.label, option.allLabel || __wprm( 'All' ), option.options );
                return;
            }
            addFilterEditor( option.field, `${ option.label }...`, `filter-by-${ option.id }` );
        } );
    }

    items.push( { id: 'sep-move', separator: true } );
    if ( ! isPrimary( column.id ) ) {
        items.push(
            { id: 'move-left', icon: 'chevronLeft', label: __wprm( 'Move left' ), disabled: ! canMoveLeft( column.id ), onSelect: () => onMove( column.id, -1 ) },
            { id: 'move-right', icon: 'chevronRight', label: __wprm( 'Move right' ), disabled: ! canMoveRight( column.id ), onSelect: () => onMove( column.id, 1 ) },
        );
    }
    items.push( { id: 'fit', icon: 'columns', label: __wprm( 'Fit to content' ), onSelect: () => onFit( column.id ) } );
    if ( ! isPrimary( column.id ) && false !== column.hideable ) {
        items.push( { id: 'hide', icon: 'hide', label: __wprm( 'Hide this column' ), onSelect: () => onHide( column.id ) } );
    }

    return <Menu anchor={ anchor } onClose={ onClose } items={ items } label={ `${ column.label } ${ __wprm( 'column' ) }` } className="wprm-manage-header-menu" />;
};

/**
 * A column header: its menu button, sort arrow and the edge to resize it with.
 */
const HeaderCell = ( { column, width, minWidth, grid, sticky, left } ) => {
    // The narrowest this column goes: the first one keeps room for the row's actions.
    const clampWidth = ( value ) => clamp( Math.max( value, minWidth || 0 ) );
    const button = useRef( null );
    const [ open, setOpen ] = useState( false );
    const sort = grid.sort && grid.sort[0] && sortsBy( column, grid.sort[0].id ) ? grid.sort[0] : null;
    const filtered = hasActiveFilter( column, grid );
    // Which of its ways a column that sorts in more than one is sorted by, said on its header.
    const sortOption = sort && Array.isArray( column.sortOptions ) ? column.sortOptions.find( ( option ) => option.id === sort.id || ( Array.isArray( option.also ) && option.also.includes( sort.id ) ) ) : null;

    const startResize = ( event ) => {
        event.preventDefault();
        event.stopPropagation();
        const startX = event.clientX;
        const startWidth = width;
        const handle = event.currentTarget;
        handle.setPointerCapture && handle.setPointerCapture( event.pointerId );
        document.body.classList.add( 'wprm-manage-resizing' );

        const move = ( moveEvent ) => grid.onResize( column.id, clampWidth( startWidth + moveEvent.clientX - startX ), false );
        const up = ( upEvent ) => {
            document.body.classList.remove( 'wprm-manage-resizing' );
            handle.removeEventListener( 'pointermove', move );
            handle.removeEventListener( 'pointerup', up );
            handle.removeEventListener( 'pointercancel', up );
            grid.onResize( column.id, clampWidth( startWidth + upEvent.clientX - startX ), true );
        };

        handle.addEventListener( 'pointermove', move );
        handle.addEventListener( 'pointerup', up );
        handle.addEventListener( 'pointercancel', up );
    };

    return (
        <th
            scope="col"
            className={ `wprm-manage-th${ sticky ? ' wprm-manage-sticky' : '' }${ sort ? ' wprm-manage-th-sorted' : '' }${ open ? ' wprm-manage-th-open' : '' }${ filtered ? ' wprm-manage-th-filtered' : '' }` }
            style={ sticky ? { left } : undefined }
            aria-sort={ sort ? ( sort.desc ? 'descending' : 'ascending' ) : undefined }
            data-col={ column.id }
        >
            <button
                ref={ button }
                type="button"
                className="wprm-manage-th-button"
                aria-haspopup="menu"
                aria-expanded={ open }
                title={ sortOption ? `${ __wprm( 'Sorted by' ) } ${ sortOption.label }` : undefined }
                onClick={ () => setOpen( ! open ) }
            >
                <span className="wprm-manage-th-label">{ column.label }</span>
                { sortOption && <span className="screen-reader-text">{ `, ${ __wprm( 'sorted by' ) } ${ sortOption.label }` }</span> }
                { sort && <ManageIcon type={ sort.desc ? 'arrowDown' : 'arrowUp' } className="wprm-manage-th-sort" /> }
                { filtered && <ManageIcon type="filter" className="wprm-manage-th-filter" /> }
                <ManageIcon type="chevronDown" className="wprm-manage-th-chevron" />
            </button>
            <div
                className="wprm-manage-resize"
                role="separator"
                aria-orientation="vertical"
                aria-label={ `${ __wprm( 'Resize' ) } ${ column.label }` }
                aria-valuenow={ width }
                aria-valuemin={ Math.max( MIN_WIDTH, minWidth || 0 ) }
                aria-valuemax={ MAX_WIDTH }
                tabIndex={ 0 }
                title={ __wprm( 'Drag to resize, double click to fit the content' ) }
                onPointerDown={ startResize }
                onDoubleClick={ () => grid.onFit( column.id ) }
                onKeyDown={ ( event ) => {
                    const step = event.shiftKey ? 50 : 10;
                    if ( 'ArrowLeft' === event.key ) {
                        event.preventDefault();
                        grid.onResize( column.id, clampWidth( width - step ), true );
                    } else if ( 'ArrowRight' === event.key ) {
                        event.preventDefault();
                        grid.onResize( column.id, clampWidth( width + step ), true );
                    } else if ( 'Enter' === event.key ) {
                        event.preventDefault();
                        grid.onFit( column.id );
                    }
                } }
            />
            { open && <HeaderMenu anchor={ button } column={ column } grid={ grid } onClose={ () => setOpen( false ) } /> }
        </th>
    );
};

/**
 * The table of the Manage shell: checkboxes, a first column that stays in place when the
 * table scrolls sideways, resizable columns with a menu each, and "+" to add a column
 * (docs/plans/archive/20.0.0-manage-page.md, decisions 4 and 5).
 *
 * Columns never grow past their own width to use spare room: the room after the last column
 * stays empty (the row lines and the "+" run on into it). When the window is narrower than the
 * columns need, the columns the user didn't size shrink toward a minimum, so a default layout
 * avoids a sideways scroll where it reasonably can, and they get their own width back when there
 * is room. A width the user set is never changed here.
 *
 * @param {Object} props
 * @param {Array}    props.columns   Shown columns, in order, the first one fixed. Their `width`
 *                                   is the default width.
 * @param {Object}   props.widths    Widths the user set, per column id.
 * @param {number}   props.nameMin   Narrowest the first column gets when columns shrink to fit
 *                                   (default NAME_MIN); with less room the table scrolls.
 * @param {number}   props.shrinkShare Share of their own width the other columns keep at least
 *                                   when they shrink to fit (default SHRINK_SHARE).
 * @param {Array}    props.rows      Rows of this page.
 * @param {Function} props.rowKey    Row => key for selection.
 * @param {Object}   props.grid      Callbacks and state, see DataTable.
 * @param {boolean}  props.stale     The rows answer an earlier search, filter, sort or page than
 *                                   the one asked for now: they are shown greyed out and nothing
 *                                   in them can be used until the new rows are there.
 */
const Grid = ( props ) => {
    const { columns, widths, rows, grid, selection, renderPrimary, renderAddColumn, scrollRef, loading, noDataText } = props;
    // The "+" at the end of the header, only while there is a column left to add.
    const showAdd = false !== props.showAdd;
    const stale = !! props.stale && 0 < rows.length;
    const bodyRef = useRef( null );

    // Nothing inside rows that are being replaced can be clicked, focused or typed in: not the
    // checkboxes, the row menu, the name or a control of a table's own cells.
    useEffect( () => {
        if ( bodyRef.current ) {
            bodyRef.current.inert = stale;
            bodyRef.current.toggleAttribute( 'inert', stale );
        }
    }, [ stale ] );

    // What each header needs to show its label whole, with room for the sort arrow, the
    // filter mark and the menu chevron: measured, so it holds for every label and language.
    const headRef = useRef( null );
    const [ headerNeeds, setHeaderNeeds ] = useState( {} );
    const columnKey = columns.map( ( column ) => `${ column.id }:${ column.label }` ).join( '|' );
    // The filter mark shows only while a column filters, and then needs its room too (review 8,
    // finding 5).
    const filteredKey = columns.filter( ( column ) => grid && grid.filterValueFor && hasActiveFilter( column, grid ) ).map( ( column ) => column.id ).join( '|' );
    useLayoutEffect( () => {
        if ( ! headRef.current ) {
            return;
        }
        const needs = {};
        headRef.current.querySelectorAll( 'th[data-col] .wprm-manage-th-label' ).forEach( ( label ) => {
            const id = label.closest( 'th' ).getAttribute( 'data-col' );
            // 24 padding, the menu chevron and, for a column that sorts, the sort arrow (16px
            // with a 4px gap each), and the filter mark while the column filters.
            const column = columns.find( ( entry ) => entry.id === id );
            const filtered = !! ( grid && grid.filterValueFor && hasActiveFilter( column, grid ) );
            needs[ id ] = Math.ceil( label.scrollWidth ) + 24 + ( column && column.sortable ? 2 : 1 ) * 20 + ( filtered ? FILTER_MARK : 0 ) + 2;
        } );
        setHeaderNeeds( ( current ) => ( JSON.stringify( current ) === JSON.stringify( needs ) ? current : needs ) );
    }, [ columnKey, filteredKey ] );

    // The first column holds the row's actions next to its content. What it needs at least, so
    // the actions never sit on top of that content, measured on this page's rows: a date stays
    // whole on one line (Analytics, Changelog), anything else keeps PRIMARY_TEXT_MIN of its text
    // next to its thumbnail and status. This also holds for a width the user set, by dragging or stored in
    // a view: the column stops there.
    const [ primaryNeed, setPrimaryNeed ] = useState( 0 );
    useLayoutEffect( () => {
        let need = 0;
        if ( bodyRef.current && columns[0] ) {
            const isDate = !! columns[0].dateFormat;
            bodyRef.current.querySelectorAll( 'td.wprm-manage-td-primary' ).forEach( ( td ) => {
                const content = td.querySelector( '.wprm-manage-primary-content' );
                const actions = td.querySelector( '.wprm-manage-row-buttons, .wprm-manage-row-actions, .wprm-manage-row-menu' );
                if ( content ) {
                    // What doesn't shrink next to the text: a thumbnail (10px gap) and a status (6px).
                    const thumb = content.querySelector( '.wprm-manage-recipe-thumb' );
                    const badge = content.querySelector( '.wprm-manage-badge' );
                    const fixed = ( thumb ? Math.ceil( thumb.getBoundingClientRect().width ) + 10 : 0 ) + ( badge ? Math.ceil( badge.getBoundingClientRect().width ) + 6 : 0 );
                    // The mark of a new row sits before the content, with the cell's 8px gap.
                    const mark = td.querySelector( '.wprm-manage-new' );
                    // A date in full: its text, as the content itself is as wide as the cell lets it be.
                    const text = ( isDate ? ( textWidth( content ) || PRIMARY_TEXT_MIN ) : PRIMARY_TEXT_MIN + fixed ) + ( mark ? Math.ceil( mark.getBoundingClientRect().width ) + 8 : 0 );
                    // 24 padding, and the actions with their 8px gap.
                    need = Math.max( need, text + 24 + ( actions ? Math.ceil( actions.getBoundingClientRect().width ) + 8 : 0 ) );
                }
            } );
        }
        setPrimaryNeed( ( current ) => ( current === need ? current : need ) );
    }, [ rows, columnKey ] );

    const isSized = ( column ) => undefined !== widths[ column.id ] && null !== widths[ column.id ];
    // A column's own width: the one the user set, or its default, at least what its header
    // needs and its declared minimum. The first column is never narrower than its actions need.
    const firstNeed = ( column ) => ( columns[0] === column ? primaryNeed : 0 );
    const widthOf = ( column ) => ( isSized( column ) ? Math.max( widths[ column.id ], firstNeed( column ) ) : Math.max( column.width, headerNeeds[ column.id ] || 0, column.minWidth || 0, firstNeed( column ) ) );
    const showCheckboxes = !! selection;
    const addWidth = showAdd ? ADD_WIDTH : 0;
    const fixedWidth = ( showCheckboxes ? CHECK_WIDTH : 0 ) + addWidth;
    const [ visibleWidth, setVisibleWidth ] = useState( 0 );
    useEffect( () => {
        const element = scrollRef && scrollRef.current;
        if ( ! element ) {
            return undefined;
        }
        const update = () => setVisibleWidth( element.clientWidth );
        update();
        if ( 'undefined' === typeof ResizeObserver ) {
            window.addEventListener( 'resize', update );
            return () => window.removeEventListener( 'resize', update );
        }
        const observer = new ResizeObserver( update );
        observer.observe( element );
        return () => observer.disconnect();
    }, [] );
    // Too little room: the columns the user didn't size give up width, in proportion to what
    // they can give, down to their minimum (never below what their header label, a control or
    // a date needs). Only when that removes the sideways scroll completely: when the table has
    // to scroll anyway, every column keeps its own width (review 7, finding 5).
    // The name column can go down to NAME_MIN (or the table's nameMin), the others to a share of
    // their own width.
    const nameMin = props.nameMin || NAME_MIN;
    const shrinkShare = props.shrinkShare || SHRINK_SHARE;
    const minOf = ( column, index ) => Math.min( widthOf( column ), Math.max( 0 === index ? nameMin : Math.max( SHRINK_MIN, Math.round( widthOf( column ) * shrinkShare ) ), column.minWidth || 0, headerNeeds[ column.id ] || 0, firstNeed( column ) ) );
    const ownTotal = fixedWidth + columns.reduce( ( sum, column ) => sum + widthOf( column ), 0 );
    const shrinks = {};
    const deficit = visibleWidth ? Math.ceil( ownTotal - visibleWidth ) : 0;
    if ( 0 < deficit ) {
        const room = columns.map( ( column, index ) => ( isSized( column ) ? 0 : Math.max( 0, widthOf( column ) - minOf( column, index ) ) ) );
        const roomTotal = room.reduce( ( sum, value ) => sum + value, 0 );
        if ( roomTotal >= deficit ) {
            const take = deficit;
            let taken = 0;
            room.forEach( ( value, index ) => {
                if ( ! value ) {
                    return;
                }
                const share = Math.min( value, Math.ceil( take * value / roomTotal ) );
                const part = Math.min( share, take - taken );
                shrinks[ index ] = part;
                taken += part;
            } );
        }
    }
    const shownWidth = ( column, index ) => widthOf( column ) - ( shrinks[ index ] || 0 );
    const totalWidth = fixedWidth + columns.reduce( ( sum, column, index ) => sum + shownWidth( column, index ), 0 );

    // The first column stays in place while the rest scrolls, unless the table is so narrow it
    // would take more than half of it: then the columns behind it, and the "+", can't be reached.
    const pinnedWidth = ( showCheckboxes ? CHECK_WIDTH : 0 ) + ( columns[0] ? shownWidth( columns[0], 0 ) : 0 );
    const pin = ! visibleWidth || pinnedWidth * 2 <= visibleWidth;

    const pageKeys = rows.filter( ( row ) => ! selection || ! selection.canSelect || selection.canSelect( row ) ).map( props.rowKey );
    const tickedOnPage = pageKeys.filter( ( key ) => selection && selection.isSelected( key ) ).length;

    // Shift+click ticks, or unticks, every row from the one ticked last up to this one, like a
    // file list does. The row ticked last is remembered by its key: after another page or
    // search it is no longer among the rows, and the click is a plain one.
    const lastTicked = useRef( null );
    const cleared = selection ? selection.cleared : 0;
    useEffect( () => {
        // "Clear", another search or other filters: the next Shift+click starts a range of its own.
        lastTicked.current = null;
    }, [ cleared ] );
    const onRowCheckbox = ( event, key ) => {
        const from = pageKeys.findIndex( ( entry ) => `${ entry }` === `${ lastTicked.current }` );
        const to = pageKeys.findIndex( ( entry ) => `${ entry }` === `${ key }` );
        const shift = !! ( event && event.nativeEvent && event.nativeEvent.shiftKey );
        lastTicked.current = key;
        if ( shift && selection.setRange && -1 !== from && -1 !== to && from !== to ) {
            selection.setRange( pageKeys.slice( Math.min( from, to ), Math.max( from, to ) + 1 ), ! selection.isSelected( key ) );
            return;
        }
        selection.toggle( key );
    };

    return (
        <div className={ `wprm-manage-table-scroll${ stale ? ' wprm-manage-table-stale' : '' }` } ref={ scrollRef } aria-busy={ loading || stale }>
            {
                stale
                &&
                <div className="wprm-manage-stale-notice" role="status">
                    <span>
                        <span className="wprm-manage-stale-spinner" aria-hidden="true" />
                        { props.staleText || ( loading ? __wprm( 'Loading...' ) : __wprm( 'Searching...' ) ) }
                    </span>
                </div>
            }
            {/*
                The table is as wide as the card, but its columns keep their own width: the last
                column (the "+", without a width of its own) takes the room that is left, so the
                row lines run the full width and nothing stretches.
            */}
            <table
                className="wprm-manage-table"
                style={ { width: '100%', minWidth: totalWidth } }
                aria-rowcount={ props.totalRows }
                data-columns-width={ totalWidth - addWidth }
            >
                <colgroup>
                    { showCheckboxes && <col style={ { width: CHECK_WIDTH } } /> }
                    { columns.map( ( column, index ) => <col key={ column.id } style={ { width: shownWidth( column, index ) } } /> ) }
                    <col />
                </colgroup>
                <thead ref={ headRef }>
                    <tr>
                        {
                            showCheckboxes
                            &&
                            <th className={ `wprm-manage-th wprm-manage-th-check${ pin ? ' wprm-manage-sticky' : '' }` } style={ pin ? { left: 0 } : undefined } scope="col">
                                <Checkbox
                                    checked={ 0 < pageKeys.length && tickedOnPage === pageKeys.length }
                                    indeterminate={ 0 < tickedOnPage && tickedOnPage < pageKeys.length }
                                    disabled={ ! pageKeys.length || stale }
                                    label={ __wprm( 'Select all rows on this page' ) }
                                    onChange={ () => selection.togglePage( pageKeys ) }
                                />
                            </th>
                        }
                        {
                            columns.map( ( column, index ) => (
                                <HeaderCell
                                    key={ column.id }
                                    column={ column }
                                    width={ shownWidth( column, index ) }
                                    minWidth={ firstNeed( column ) }
                                    grid={ grid }
                                    sticky={ 0 === index && pin }
                                    left={ showCheckboxes ? CHECK_WIDTH : 0 }
                                />
                            ) )
                        }
                        <th className="wprm-manage-th wprm-manage-th-add" scope="col">
                            { showAdd ? renderAddColumn() : null }
                        </th>
                    </tr>
                </thead>
                <tbody ref={ bodyRef }>
                    {
                        rows.map( ( row, rowIndex ) => {
                            const key = props.rowKey( row );
                            const selected = selection && selection.isSelected( key );

                            return (
                                <tr key={ `${ key }-${ rowIndex }` } className={ [ selected ? 'wprm-manage-row-selected' : '', props.peekKey && `${ key }` === props.peekKey ? 'wprm-manage-row-peek' : '' ].filter( ( name ) => name ).join( ' ' ) || undefined } data-row={ rowIndex }>
                                    {
                                        showCheckboxes
                                        &&
                                        <td className={ `wprm-manage-td-check${ pin ? ' wprm-manage-sticky' : '' }` } style={ pin ? { left: 0 } : undefined }>
                                            <div className="wprm-manage-row-check">
                                                <Checkbox
                                                    checked={ selected }
                                                    disabled={ stale || ( !! selection.canSelect && ! selection.canSelect( row ) ) }
                                                    label={ `${ __wprm( 'Select' ) } ${ props.rowLabel( row ) }` }
                                                    onChange={ ( event ) => onRowCheckbox( event, key ) }
                                                />
                                            </div>
                                        </td>
                                    }
                                    {
                                        columns.map( ( column, index ) => (
                                            <td
                                                key={ column.id }
                                                data-col={ column.id }
                                                className={ `wprm-manage-td${ 0 === index ? ` wprm-manage-td-primary${ pin ? ' wprm-manage-sticky' : '' }` : '' }${ column.className ? ` ${ column.className }` : '' }` }
                                                style={ 0 === index && pin ? { left: showCheckboxes ? CHECK_WIDTH : 0 } : undefined }
                                            >
                                                {
                                                    0 === index
                                                    ? <CellBoundary row={ row }><CellContent render={ () => renderPrimary( row, rowIndex, column ) } /></CellBoundary>
                                                    : (
                                                        <div className="wprm-manage-cell">
                                                            {
                                                                ! props.cellReady || props.cellReady( column )
                                                                ? <CellBoundary row={ row }><CellContent render={ () => renderCell( row, rowIndex, column ) } /></CellBoundary>
                                                                : null
                                                            }
                                                        </div>
                                                    )
                                                }
                                            </td>
                                        ) )
                                    }
                                    <td className="wprm-manage-td-add" />
                                </tr>
                            );
                        } )
                    }
                    {
                        ! loading && 0 === rows.length
                        &&
                        <tr className="wprm-manage-row-empty">
                            <td colSpan={ columns.length + ( showCheckboxes ? 2 : 1 ) }>
                                {/* In the part of the table that shows, not in the middle of its scrolled width. */}
                                <div className="wprm-manage-empty" style={ visibleWidth ? { width: visibleWidth } : undefined }>{ noDataText }</div>
                            </td>
                        </tr>
                    }
                </tbody>
            </table>
            { loading && <div className="wprm-manage-loading" role={ stale ? undefined : 'status' }><span>{ __wprm( 'Loading...' ) }</span></div> }
        </div>
    );
};

export default Grid;

/**
 * Width that fits the widest cell of a column on this page, and its header.
 *
 * @param {HTMLElement} container The scroll container of the table.
 * @param {string}      id        Column id.
 * @return {number} Width in pixels.
 */
export const measureFit = ( container, id ) => {
    if ( ! container ) {
        return 150;
    }

    container.classList.add( 'wprm-manage-measuring' );
    let width = 0;

    const header = container.querySelector( `th[data-col="${ id }"] .wprm-manage-th-button` );
    if ( header ) {
        width = header.scrollWidth + 24;
    }

    container.querySelectorAll( `td[data-col="${ id }"] > .wprm-manage-cell, td[data-col="${ id }"] > .wprm-manage-primary` ).forEach( ( cell ) => {
        width = Math.max( width, cell.scrollWidth + 26 );
    } );

    container.classList.remove( 'wprm-manage-measuring' );
    return clamp( Math.min( width, 640 ) );
};
