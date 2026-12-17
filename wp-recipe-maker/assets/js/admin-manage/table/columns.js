import React from 'react';

import { __wprm } from 'Shared/Translations';
import TextFilter from '../general/TextFilter';

/**
 * The column model of the Manage shell.
 *
 * Tables still describe their columns in the format they always had (react-table v6 style:
 * Header, id, accessor, Cell, Filter, sortable, filterable, width, groupHeader). This file
 * reads that format and adds what the new shell needs, so ~9,000 lines of column
 * definitions keep working. A column can also say these things itself:
 *
 * - group:       group in the Columns panel and the "+ Filter" list (groupHeader also works).
 * - label:       plain text name, when Header is not text.
 * - filter:      false, or { type, options, ... } (see getFilter below).
 * - exportValue: ( value, row, column ) => text for the CSV export (table/exportValues.js has
 *                common ones): what the cell shows, as plain text.
 * - exportHeader: the column's name in the CSV export, when it adds a unit ("Prep Time (minutes)").
 * - exportFields: [ { key, header, value: ( value, row, column ) => text, default, column } ] for a
 *                column that writes several columns in the CSV export, like a product's name,
 *                ASIN and availability. The export window lets the user choose which; `default`
 *                false for one that is only written when chosen, `column` for the id of another
 *                column that writes the same, which leaves the field out while that one shows.
 * - pickable:    false for a column kept for what users stored with it (their columns, views):
 *                only offered in the Columns panel while it shows.
 * - addFilter:   false for a column whose filter is only offered while it shows or filters.
 * - sortOptions: [ { id, label, kind, also } ] to sort the column in more than one way, each its
 *                own sort the route takes ("Product name", "Availability"); `also` lists other
 *                sort ids that count as that choice.
 * - fixed:       true for the column that stays first (the name).
 * - hideable:    false for a column that can't be hidden.
 * - dateFormat:  'date' or 'datetime' for a column that holds a stored date ("2026-12-03 19:43:47"):
 *                shown like the Recipes table shows dates, the full timestamp in the title, on
 *                one line, in a column no narrower than a date needs.
 * - minWidth:    the narrowest the column may get when the table is narrow, for a control
 *                (stars, a select) that has to stay whole. The header's label is never cut either.
 * - chipWords:   { value: words } for the chip of an options filter ("is missing").
 * - filterEmpty: true for a text column that can also be filtered on being empty.
 * - sortKind:    'text', 'number', 'date', 'time' or 'rating', for the words of the sort menu.
 */

// Columns that are part of the shell now, not columns: the checkboxes and the old action icons.
export const UTILITY_COLUMNS = [ 'bulk_edit', 'actions' ];

const normalizeText = ( value ) => {
    if ( null === value || 'undefined' === typeof value ) {
        return '';
    }
    return `${ value }`.replace( /\s+/g, ' ' ).trim();
};

/**
 * Plain text of a header or option label, which can be a string, a number, an array or JSX.
 *
 * @param {*} node What to get the text of.
 * @return {string} Text.
 */
export const getText = ( node ) => {
    if ( 'string' === typeof node || 'number' === typeof node ) {
        return normalizeText( node );
    }
    if ( Array.isArray( node ) ) {
        return normalizeText( node.map( getText ).filter( ( item ) => item ).join( ' ' ) );
    }
    if ( React.isValidElement( node ) ) {
        return getText( node.props.children );
    }
    return '';
};

const flattenChildren = ( children ) => {
    const result = [];
    React.Children.forEach( children, ( child ) => {
        if ( ! React.isValidElement( child ) ) {
            return;
        }
        if ( 'optgroup' === child.type || React.Fragment === child.type ) {
            result.push( ...flattenChildren( child.props.children ) );
        } else {
            result.push( child );
        }
    } );
    return result;
};

const isClassComponent = ( component ) => !! ( component && component.prototype && component.prototype.isReactComponent );

/**
 * What kind of filter a column has, read from its old Filter component when the column
 * doesn't say so itself.
 *
 * Types:
 * - text:    contains this text. { type: 'text' }. With `empty` (a column's filterEmpty) also
 *            "is empty", sent as "is:empty". With `choices` (a column's filterChoices,
 *            [ { value, label } ]) also those, sent as their value: "is a share or a pin".
 * - options: one of a fixed list. { type: 'options', options: [ { value, label } ] }
 *            The "all" option of the old select means "no filter" and is left out.
 * - terms:   terms of a taxonomy, with is / is not / is empty. { type: 'terms', taxonomy }
 * - time:    minutes, with at most / at least / between / is empty. { type: 'time' }
 * - number:  like time, without the unit. { type: 'number', unit }
 * - date:    a period ("period:last_30_days") or a range of days ("range:2026-09-01..2026-11-30").
 *            { type: 'date' }. What a column with dateFormat gets in place of its text filter.
 * - checks:  what a recipe is missing. { type: 'checks', options }
 * - custom:  the old Filter component as is, in the filter popover. { type: 'custom', Component }
 *
 * @param {Object} column Column definition.
 * @return {Object|false} Filter description.
 */
const isTextFilter = ( type ) => !! type && ( TextFilter === type || true === type.isTextFilter );

export const getFilter = ( column ) => {
    if ( Object.prototype.hasOwnProperty.call( column, 'filter' ) ) {
        return column.filter ? column.filter : false;
    }

    if ( false === column.filterable || ! column.Filter || UTILITY_COLUMNS.includes( column.id ) ) {
        return false;
    }

    if ( isTextFilter( column.Filter ) ) {
        return column.dateFormat ? { type: 'date' } : { type: 'text', empty: !! column.filterEmpty, choices: column.filterChoices || [] };
    }

    if ( isClassComponent( column.Filter ) ) {
        return { type: 'custom', Component: column.Filter };
    }

    let element = null;
    try {
        element = column.Filter( { filter: undefined, onChange: () => {}, column } );
    } catch ( error ) {
        return { type: 'custom', Component: column.Filter };
    }

    if ( ! element ) {
        // Some columns return nothing when they can't be filtered, like calculated nutrients.
        return false;
    }

    if ( isTextFilter( element.type ) ) {
        // A stored date filters on a period or a range of days (WPRM_Manage_Date_Filter).
        return column.dateFormat ? { type: 'date' } : { type: 'text', empty: !! column.filterEmpty, choices: column.filterChoices || [] };
    }

    if ( 'select' === element.type ) {
        const options = flattenChildren( element.props.children )
            .filter( ( option ) => 'option' === option.type )
            .map( ( option ) => ( {
                value: `${ option.props.value }`,
                label: getText( option.props.children ),
            } ) )
            .filter( ( option ) => 'all' !== option.value );

        return { type: 'options', options };
    }

    return { type: 'custom', Component: column.Filter };
};

/**
 * Whether a filter value asks for rows that have nothing in the column, like "is empty" on a
 * number, "none" on terms or "Is missing" on an image. A text that is searched for is never
 * that, also not the word "empty".
 */
export const asksForEmpty = ( column, value ) => {
    const filter = column ? getFilter( column ) : false;
    const text = `${ value }`;

    switch ( filter ? filter.type : '' ) {
        case 'text':
            return !! filter.empty && 'is:empty' === text;
        case 'number':
        case 'time':
            return 'empty' === text;
        case 'terms':
            return 'none' === text;
        case 'options':
            return [ 'no', 'none', 'empty' ].includes( text );
        default:
            return false;
    }
};

/**
 * A stored date ("2026-12-03 19:43:47", in the site's time) as the Manage page shows dates:
 * "Dec 3, 2026", with the time when asked for.
 *
 * @param {string}  value    Stored date.
 * @param {boolean} withTime Whether to add the time.
 * @return {string|null} Date text, null when the value isn't a date.
 */
export const formatStoredDate = ( value, withTime = false ) => {
    const match = value ? `${ value }`.match( /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/ ) : null;
    if ( ! match || '0000' === match[1] ) {
        return null;
    }
    const date = new Date( Number( match[1] ), Number( match[2] ) - 1, Number( match[3] ), Number( match[4] || 0 ), Number( match[5] || 0 ) );
    const text = date.toLocaleDateString( undefined, { year: 'numeric', month: 'short', day: 'numeric' } );
    if ( withTime && undefined !== match[4] ) {
        return `${ text }, ${ date.toLocaleTimeString( undefined, { hour: 'numeric', minute: '2-digit' } ) }`;
    }
    return text;
};

const DateCell = ( { value, withTime } ) => {
    const text = formatStoredDate( value, withTime );
    if ( ! text ) {
        return value || null;
    }
    return <span className="wprm-manage-date" title={ `${ value }` }>{ text }</span>;
};

/**
 * Whether a column is the one sorted by a sort id: its own, or one of its sortOptions.
 *
 * @param {Object} column Column.
 * @param {string} id     Sort id.
 * @return {boolean}
 */
export const sortsBy = ( column, id ) => {
    if ( ! column || ! id ) {
        return false;
    }
    if ( column.id === id ) {
        return true;
    }
    return Array.isArray( column.sortOptions ) && column.sortOptions.some( ( option ) => option.id === id || ( Array.isArray( option.also ) && option.also.includes( id ) ) );
};

/**
 * Words for the two ways a column sorts, after what it holds: [ ascending, descending ].
 *
 * @param {Object} column Column.
 * @return {Array} Two labels.
 */
export const getSortLabels = ( column ) => {
    if ( column.sortLabels ) {
        return column.sortLabels;
    }
    let kind = column.sortKind;
    if ( ! kind ) {
        const type = column.filterDef ? column.filterDef.type : '';
        if ( column.dateFormat || 'date' === column.id ) {
            kind = 'date';
        } else if ( 'time' === type ) {
            kind = 'time';
        } else if ( 'number' === type || 'id' === column.id || column.sortNumeric ) {
            kind = 'number';
        } else {
            kind = 'text';
        }
    }
    switch ( kind ) {
        case 'date':
            return [ __wprm( 'Oldest first' ), __wprm( 'Newest first' ) ];
        case 'time':
            return [ __wprm( 'Shortest first' ), __wprm( 'Longest first' ) ];
        case 'rating':
            return [ __wprm( 'Lowest rated first' ), __wprm( 'Highest rated first' ) ];
        case 'number':
            return [ __wprm( 'Low to high' ), __wprm( 'High to low' ) ];
        default:
            return [ __wprm( 'A to Z' ), __wprm( 'Z to A' ) ];
    }
};

/**
 * A column of a table, ready for the shell.
 *
 * @param {Object} column       Column definition.
 * @param {string} defaultGroup Group when the column names none.
 * @return {Object} Column.
 */
export const normalizeColumn = ( column, defaultGroup ) => {
    const label = column.label || getText( column.Header ) || normalizeText( column.id );
    const dates = column.dateFormat && ! column.Cell ? { Cell: ( info ) => <DateCell value={ info.value } withTime={ 'datetime' === column.dateFormat } /> } : {};

    return {
        ...column,
        ...dates,
        label,
        group: column.group || column.groupHeader || defaultGroup,
        // A date never wraps, and keeps room for itself (review 7, finding 5).
        ...( column.dateFormat ? {
            minWidth: Math.max( column.minWidth || 0, 'datetime' === column.dateFormat ? 190 : 120 ),
            className: `${ column.className ? `${ column.className } ` : '' }wprm-manage-td-date`,
        } : {} ),
        // Widths were set for the old table, which had no menu button or sort arrow in the
        // header: keep room for the label.
        width: Math.max( column.width || 150, Math.min( 260, Math.round( label.length * 7.5 ) + 76 ) ),
        sortable: false !== column.sortable,
        filterDef: getFilter( column ),
    };
};

const getPath = ( row, path ) => {
    if ( ! row ) {
        return undefined;
    }
    if ( Object.prototype.hasOwnProperty.call( row, path ) ) {
        return row[ path ];
    }
    return path.split( '.' ).reduce( ( value, key ) => ( value && 'object' === typeof value ? value[ key ] : undefined ), row );
};

/**
 * The value of a cell, as react-table v6 gave it to Cell as `row.value`.
 *
 * @param {Object} row    Row data.
 * @param {Object} column Column.
 * @return {*} Value.
 */
export const getValue = ( row, column ) => {
    if ( 'function' === typeof column.accessor ) {
        try {
            return column.accessor( row );
        } catch ( error ) {
            return undefined;
        }
    }
    if ( 'string' === typeof column.accessor ) {
        return getPath( row, column.accessor );
    }
    return row ? row[ column.id ] : undefined;
};

/**
 * Render a cell the way react-table v6 did: Cell is called with the row info.
 *
 * @param {Object} row    Row data.
 * @param {number} index  Row index on this page.
 * @param {Object} column Column.
 * @return {*} What to show.
 */
export const renderCell = ( row, index, column ) => {
    const value = getValue( row, column );
    const info = {
        original: row,
        row,
        value,
        index,
        viewIndex: index,
        column,
    };

    if ( column.Cell ) {
        if ( isClassComponent( column.Cell ) ) {
            const CellComponent = column.Cell;
            return <CellComponent { ...info } />;
        }
        return column.Cell( info );
    }

    if ( null === value || 'undefined' === typeof value || 'object' === typeof value ) {
        return null;
    }
    return `${ value }`;
};

/**
 * The periods a date filter offers, with the words for its chip ("Date in the last 30 days").
 * The server works out the days of each (WPRM_Manage_Date_Filter::bounds()).
 */
export const getDatePeriods = () => [
    { value: 'today', label: __wprm( 'Today' ), words: __wprm( 'today' ) },
    { value: 'last_7_days', label: __wprm( 'Last 7 days' ), words: __wprm( 'in the last 7 days' ) },
    { value: 'last_30_days', label: __wprm( 'Last 30 days' ), words: __wprm( 'in the last 30 days' ) },
    { value: 'this_month', label: __wprm( 'This month' ), words: __wprm( 'this month' ) },
    { value: 'last_month', label: __wprm( 'Last month' ), words: __wprm( 'last month' ) },
    { value: 'this_year', label: __wprm( 'This year' ), words: __wprm( 'this year' ) },
    { value: 'last_year', label: __wprm( 'Last year' ), words: __wprm( 'last year' ) },
];

/**
 * What the value of a date filter holds.
 *
 * @param {*} value Filter value.
 * @return {Object} { period } for a period, { period: 'range', from, to } for a range of days
 *                  (either can be ''), { period: 'text', text } for text typed in the filter
 *                  of before 20.0.0, and { period: '' } for no value.
 */
export const parseDateFilter = ( value ) => {
    const text = `${ value || '' }`.trim();
    if ( ! text ) {
        return { period: '', from: '', to: '' };
    }
    let match = text.match( /^period:([a-z0-9_]+)$/ );
    if ( match && getDatePeriods().some( ( period ) => period.value === match[1] ) ) {
        return { period: match[1], from: '', to: '' };
    }
    match = text.match( /^range:(\d{4}-\d{2}-\d{2})?\.\.(\d{4}-\d{2}-\d{2})?$/ );
    if ( match ) {
        return { period: 'range', from: match[1] || '', to: match[2] || '' };
    }
    return { period: 'text', text, from: '', to: '' };
};

// "Sep 1, 2026" for 2026-09-01; without the year when asked, for the start of a range in one year.
const formatDay = ( day, withYear = true ) => {
    const match = `${ day }`.match( /^(\d{4})-(\d{2})-(\d{2})$/ );
    if ( ! match ) {
        return `${ day }`;
    }
    const date = new Date( Number( match[1] ), Number( match[2] ) - 1, Number( match[3] ) );
    return date.toLocaleDateString( undefined, { ...( withYear ? { year: 'numeric' } : {} ), month: 'short', day: 'numeric' } );
};

/**
 * Words for a filter's value in its chip, like "is Dinner or Soup" or "at most 30 min".
 *
 * @param {Object} column Column with filterDef.
 * @param {*}      value  Filter value as the server takes it.
 * @param {Object} extra  { termName } to name terms that were loaded later.
 * @return {string} Words.
 */
export const describeFilter = ( column, value, extra = {} ) => {
    const filter = column ? column.filterDef : false;
    const text = `${ Array.isArray( value ) ? value.join( ', ' ) : value }`;

    if ( ! filter ) {
        return text;
    }

    switch ( filter.type ) {
        case 'options': {
            // A column can word its chip itself, like "Image is missing".
            if ( column.chipWords && column.chipWords[ text ] ) {
                return column.chipWords[ text ];
            }
            const option = ( filter.options || [] ).find( ( entry ) => entry.value === text );
            return option ? option.label : text;
        }
        case 'checks': {
            if ( 0 === text.indexOf( 'missing:' ) ) {
                const ids = text.substring( 8 ).split( ',' );
                const labels = ids.map( ( id ) => {
                    const option = ( filter.options || [] ).find( ( entry ) => entry.value === id );
                    return option ? option.label : id;
                } );
                return `${ __wprm( 'missing' ) } ${ labels.join( ` ${ __wprm( 'or' ) } ` ) }`;
            }
            const legacy = ( filter.legacy || [] ).find( ( entry ) => entry.value === text );
            return legacy ? legacy.label : text;
        }
        case 'terms': {
            if ( 'none' === text ) {
                return __wprm( 'is empty' );
            }
            if ( 'any' === text ) {
                return __wprm( 'is not empty' );
            }
            const match = text.match( /^(in|not):(.+)$/ );
            const ids = match ? match[2].split( ',' ) : [ text ];
            const names = ids.map( ( id ) => ( extra.termName ? extra.termName( id ) : null ) || `#${ id }` );
            return `${ match && 'not' === match[1] ? __wprm( 'is not' ) : __wprm( 'is' ) } ${ names.join( ` ${ __wprm( 'or' ) } ` ) }`;
        }
        case 'time':
        case 'number': {
            const unit = 'time' === filter.type ? ` ${ __wprm( 'min' ) }` : ( filter.unit ? ` ${ filter.unit }` : '' );
            if ( 'empty' === text ) {
                return __wprm( 'is empty' );
            }
            let match = text.match( /^(<=?)\s*(.+)$/ );
            if ( match ) {
                return `${ '<' === match[1] ? __wprm( 'less than' ) : __wprm( 'at most' ) } ${ match[2] }${ unit }`;
            }
            match = text.match( /^(>=?)\s*(.+)$/ );
            if ( match ) {
                return `${ '>' === match[1] ? __wprm( 'more than' ) : __wprm( 'at least' ) } ${ match[2] }${ unit }`;
            }
            match = text.match( /^([\d.]+)\s*-\s*([\d.]+)$/ );
            if ( match ) {
                return `${ __wprm( 'between' ) } ${ match[1] } ${ __wprm( 'and' ) } ${ match[2] }${ unit }`;
            }
            return `${ __wprm( 'is' ) } ${ text }${ /^\d+$/.test( text ) ? unit : '' }`;
        }
        case 'date': {
            const parsed = parseDateFilter( text );
            if ( 'range' === parsed.period ) {
                if ( parsed.from && parsed.to ) {
                    return parsed.from === parsed.to ? formatDay( parsed.from ) : `${ formatDay( parsed.from, parsed.from.substring( 0, 4 ) !== parsed.to.substring( 0, 4 ) ) } – ${ formatDay( parsed.to ) }`;
                }
                return parsed.from ? `${ __wprm( 'from' ) } ${ formatDay( parsed.from ) }` : `${ __wprm( 'until' ) } ${ formatDay( parsed.to ) }`;
            }
            const period = getDatePeriods().find( ( entry ) => entry.value === parsed.period );
            return period ? period.words : `${ __wprm( 'contains' ) } “${ text }”`;
        }
        case 'text':
            const choice = ( filter.choices || [] ).find( ( entry ) => entry.value === text );
            if ( choice ) {
                return choice.label;
            }
            if ( filter.empty && 'is:empty' === text ) {
                return __wprm( 'is empty' );
            }
            return `${ __wprm( 'contains' ) } “${ text }”`;
        case 'exact':
            return `${ __wprm( 'is' ) } ${ text }`;
        default:
            return text;
    }
};

/**
 * Whether a filter value filters anything. The old filters used "all" and "" for "no filter".
 *
 * @param {*} value Filter value.
 * @return {boolean} Whether it filters.
 */
export const isMeaningfulFilterValue = ( value ) => {
    if ( null === value || 'undefined' === typeof value ) {
        return false;
    }
    if ( 'string' === typeof value ) {
        const normalized = value.trim().toLowerCase();
        return '' !== normalized && 'all' !== normalized;
    }
    if ( Array.isArray( value ) ) {
        return 0 < value.length;
    }
    return true;
};
