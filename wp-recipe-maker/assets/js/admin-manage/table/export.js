import { __wprm } from 'Shared/Translations';
import { getValue } from './columns';
import { getFolds } from './foldColumns';

/**
 * CSV export of a Manage table: the shown columns, as text, from the rows' data (a column can
 * word its value with exportValue). Every scope writes the same value for the same column.
 */

const normalizeExportText = ( value ) => {
    if ( null === value || 'undefined' === typeof value ) {
        return '';
    }
    return `${ value }`.replace( /\s+/g, ' ' ).trim();
};

const stripHtml = ( value ) => `${ value }`.replace( /<[^>]*>/g, ' ' );

const getNestedColumnValue = ( column, accessorValue ) => {
    if ( ! column || ! column.id ) {
        return false;
    }
    let key = false;
    if ( 'nutrition' === column.accessor && 0 === column.id.indexOf( 'nutrition_' ) ) {
        key = column.id.slice( 10 );
    } else if ( 'custom_fields' === column.accessor && 0 === column.id.indexOf( 'custom_field_' ) ) {
        key = column.id.slice( 13 );
    }
    if ( false === key ) {
        return false;
    }
    // A recipe without any of these arrives with an empty list (PHP's empty array) instead of
    // an object: that is "no value", not something to write next to a unit.
    if ( ! accessorValue || 'object' !== typeof accessorValue || Array.isArray( accessorValue ) ) {
        return '';
    }
    return Object.prototype.hasOwnProperty.call( accessorValue, key ) ? accessorValue[ key ] : '';
};

const getRawColumnValue = ( row, column ) => {
    const value = getValue( row, column );
    if ( 'string' === typeof column.accessor ) {
        const nested = getNestedColumnValue( column, value );
        if ( false !== nested ) {
            return nested;
        }
    }
    return undefined === value ? '' : value;
};

const isRatingsObject = ( value ) => !! value && 'object' === typeof value && ! Array.isArray( value )
    && ( Object.prototype.hasOwnProperty.call( value, 'average' ) || Object.prototype.hasOwnProperty.call( value, 'comment_ratings' ) || Object.prototype.hasOwnProperty.call( value, 'user_ratings' ) );

const getRatingsCount = ( value ) => {
    if ( ! isRatingsObject( value ) ) {
        return '';
    }
    const comment = value.comment_ratings && 'object' === typeof value.comment_ratings ? parseInt( value.comment_ratings.count ) || 0 : 0;
    const user = value.user_ratings && 'object' === typeof value.user_ratings ? parseInt( value.user_ratings.count ) || 0 : 0;
    return comment + user;
};

const getRatingsSummary = ( value ) => ( isRatingsObject( value ) && value.average && '0' !== `${ value.average }` ? normalizeExportText( value.average ) : '' );

export const getFormattedExportValue = ( value ) => {
    if ( null === value || 'undefined' === typeof value ) {
        return '';
    }
    if ( 'boolean' === typeof value ) {
        return value ? __wprm( 'Yes' ) : __wprm( 'No' );
    }
    if ( Array.isArray( value ) ) {
        return normalizeExportText( value.map( getFormattedExportValue ).filter( ( item ) => '' !== item ).join( ', ' ) );
    }
    if ( 'object' === typeof value ) {
        for ( const key of [ 'post_title', 'title', 'name', 'label' ] ) {
            if ( Object.prototype.hasOwnProperty.call( value, key ) ) {
                return getFormattedExportValue( value[ key ] );
            }
        }
        if ( Object.prototype.hasOwnProperty.call( value, 'value' ) && ( 'string' === typeof value.value || 'number' === typeof value.value ) ) {
            return getFormattedExportValue( value.value );
        }
        if ( isRatingsObject( value ) ) {
            return getRatingsSummary( value );
        }
        if ( Object.prototype.hasOwnProperty.call( value, 'type' ) ) {
            if ( 'string' === typeof value.message ) {
                return normalizeExportText( `${ value.type }: ${ stripHtml( value.message ) }` );
            }
            return getFormattedExportValue( value.type );
        }
        if ( 'string' === typeof value.message ) {
            return normalizeExportText( stripHtml( value.message ) );
        }
        if ( Object.prototype.hasOwnProperty.call( value, 'url' ) ) {
            return getFormattedExportValue( value.url );
        }
        // Never dump whole objects, like a WP_Post, into the file.
        return '';
    }
    return normalizeExportText( value );
};

/**
 * Text of one cell for the export.
 *
 * @param {Object} row    Row data.
 * @param {Object} column Column.
 * @return {string} Text.
 */
export const getExportCellValue = ( row, column ) => {
    const raw = getRawColumnValue( row, column );

    if ( 'function' === typeof column.exportValue ) {
        try {
            return getFormattedExportValue( column.exportValue( raw, row, column ) );
        } catch ( error ) {
            return '';
        }
    }
    if ( 'rating_count' === column.id ) {
        const total = getRatingsCount( raw );
        return total ? `${ total }` : '';
    }
    if ( 'rating' === column.id && isRatingsObject( raw ) ) {
        return getRatingsSummary( raw );
    }
    return getFormattedExportValue( raw );
};

const hasExportFields = ( column ) => !! column && Array.isArray( column.exportFields ) && !! column.exportFields.length;

/**
 * The columns of the CSV export that the table shows as one column with several fields
 * (exportFields): a combined column (foldColumns, table/foldColumns.js) shown for its own stored
 * id and/or the older columns it took in, or any other stored column with exportFields.
 *
 * Each group has an id that says which of its columns the layout stores, in their stored order
 * ("total_count|count"): the export window's choices are kept per id, so a choice made for one
 * layout never leaves fields out of another one.
 *
 * Without a choice (or with one that is the same as `stored`) the file is the one the stored
 * columns always wrote: each at its own place, under its own header (getExportParts()).
 *
 * @param {Array}        columns    Columns the layout stores, in their order (not folded).
 * @param {Object|Array} folds      The table's folds: { into, ids }, or a list of them.
 * @param {Array}        allColumns Every column of the table, to find a combined column that isn't stored.
 * @return {Array} [ { id, column, ids, members, intoStored, position, fields, stored: [ keys ] } ]
 */
export const getExportGroups = ( columns, folds = [], allColumns = [] ) => {
    const storedIds = columns.map( ( column ) => column.id );
    const find = ( id ) => columns.find( ( column ) => column.id === id ) || ( allColumns || [] ).find( ( column ) => column && column.id === id );
    const groups = [];
    const add = ( column, foldIdList ) => {
        if ( ! hasExportFields( column ) || groups.some( ( group ) => group.column.id === column.id ) ) {
            return;
        }
        const fieldColumns = column.exportFields.map( ( field ) => field.column ).filter( ( id ) => id );
        const members = storedIds.filter( ( id ) => id !== column.id && ( foldIdList.includes( id ) || fieldColumns.includes( id ) ) );
        const intoStored = storedIds.includes( column.id );
        if ( ! intoStored && ! members.length ) {
            return;
        }
        const ids = storedIds.filter( ( id ) => id === column.id || members.includes( id ) );
        groups.push( {
            id: [ column.id, ...ids ].join( '|' ),
            column,
            ids,
            members,
            intoStored,
            position: storedIds.indexOf( ids[0] ),
            fields: column.exportFields,
            // What the stored columns write: the older columns' own fields, and the column's
            // default ones when it is stored itself.
            stored: column.exportFields.filter( ( field ) => ( field.column && members.includes( field.column ) ) || ( intoStored && false !== field.default ) ).map( ( field ) => field.key ),
        } );
    };
    getFolds( folds ).forEach( ( fold ) => {
        const into = find( fold.into );
        if ( into ) {
            add( into, fold.ids );
        }
    } );
    columns.forEach( ( column ) => add( column, [] ) );
    return groups.sort( ( a, b ) => a.position - b.position );
};

const sameKeys = ( a, b ) => a.length === b.length && a.every( ( key ) => b.includes( key ) );

/**
 * The fields a group writes for the export window's choices: { keys, chosen } with chosen
 * false when nothing was chosen for it, or what was chosen is what its stored columns write.
 *
 * @param {Object} group   Group of getExportGroups().
 * @param {Object} details Choices of the export window: { groupId: [ keys ] }.
 * @return {Object} { keys, chosen }
 */
export const getExportGroupChoice = ( group, details = {} ) => {
    const picked = details && Array.isArray( details[ group.id ] ) ? group.fields.map( ( field ) => field.key ).filter( ( key ) => details[ group.id ].includes( key ) ) : null;
    if ( ! picked || sameKeys( picked, group.stored ) ) {
        return { keys: group.stored, chosen: false };
    }
    return { keys: picked, chosen: true };
};

/**
 * The columns of the CSV file for these columns, in their order: { header, value( row ) }. A
 * column can name its unit in the file (exportHeader), like "Prep Time (minutes)", or write
 * several columns (exportFields), like a product's name, ASIN and availability.
 *
 * Without choices in the export window this is the file the stored columns always wrote: each
 * at its own place, under its own header and with its own values, a column with exportFields
 * writing its default fields but the ones an older column stored with it writes. A group
 * (getExportGroups()) with fields chosen writes those, each once and in the column's order of
 * fields, at the place of its first stored column; a field an older stored column writes keeps
 * that column's header and values.
 *
 * @param {Array}        columns    Columns the file writes (the stored ones, not folded).
 * @param {Object}       details    Choices of the export window: { groupId: [ keys ] }.
 * @param {Object|Array} folds      The table's folds.
 * @param {Array}        allColumns Every column of the table.
 * @return {Array} [ { header, value } ]
 */
export const getExportParts = ( columns, details = {}, folds = [], allColumns = [] ) => {
    const parts = [];
    const storedIds = columns.map( ( column ) => column.id );
    const plainPart = ( column ) => ( { header: column.exportHeader || column.label, value: ( row ) => getExportCellValue( row, column ) } );
    const fieldPart = ( column, field ) => ( { header: field.header, value: ( row ) => getExportCellValue( row, { ...column, exportValue: field.value } ) } );
    const chosenGroups = getExportGroups( columns, folds, allColumns ).map( ( group ) => ( { ...group, choice: getExportGroupChoice( group, details ) } ) ).filter( ( group ) => group.choice.chosen );

    columns.forEach( ( column, index ) => {
        chosenGroups.filter( ( group ) => group.position === index ).forEach( ( group ) => {
            group.fields.filter( ( field ) => group.choice.keys.includes( field.key ) ).forEach( ( field ) => {
                const older = field.column && group.members.includes( field.column ) ? columns.find( ( entry ) => entry.id === field.column ) : null;
                parts.push( older ? plainPart( older ) : fieldPart( group.column, field ) );
            } );
        } );
        const group = chosenGroups.find( ( entry ) => entry.ids.includes( column.id ) );
        if ( group ) {
            // Written with its group, unless no field of the group stands for it.
            if ( column.id !== group.column.id && ! group.fields.some( ( field ) => field.column === column.id ) ) {
                parts.push( plainPart( column ) );
            }
            return;
        }
        if ( hasExportFields( column ) ) {
            column.exportFields.filter( ( field ) => false !== field.default && ! ( field.column && storedIds.includes( field.column ) ) ).forEach( ( field ) => parts.push( fieldPart( column, field ) ) );
        } else {
            parts.push( plainPart( column ) );
        }
    } );
    return parts;
};
