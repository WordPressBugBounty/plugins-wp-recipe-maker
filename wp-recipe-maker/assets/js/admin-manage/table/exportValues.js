import he from 'he';

import { detailText } from '../general/DetailsList';
import { __wprm } from 'Shared/Translations';

/**
 * Export values a column can use (its `exportValue`, see table/columns.js), for a cell whose
 * stored value is an id, a code or an object while the cell shows something else. The rule
 * (review 8, finding 3): a CSV cell holds what the user reads in that cell, as plain text,
 * without status badges, action labels or icon text, the same for every scope. These take only
 * the row's data, so "This page", the selection and every row agree.
 */

const isEmptyId = ( value ) => ! value || '0' === `${ value }`;

/**
 * Text of HTML: tags dropped, entities decoded.
 *
 * @param {*} html HTML.
 * @return {string} Text.
 */
export const htmlToText = ( html ) => {
    if ( null === html || undefined === html || 'object' === typeof html ) {
        return '';
    }
    const source = `${ html }`;
    if ( -1 === source.indexOf( '<' ) ) {
        return he.decode( source ).replace( /\s+/g, ' ' ).trim();
    }
    // Read as a document that is never shown (nothing in it runs or loads), so a ">" inside an
    // attribute doesn't end up in the text (review 10). Blocks and line breaks become a space.
    const body = new DOMParser().parseFromString( source, 'text/html' ).body;
    body.querySelectorAll( 'br, p, div, li, h1, h2, h3, h4, h5, h6' ).forEach( ( element ) => {
        element.after( ' ' );
    } );
    body.querySelectorAll( 'script, style' ).forEach( ( element ) => element.remove() );
    return ( body.textContent || '' ).replace( /\s+/g, ' ' ).trim();
};

/**
 * "12 - Name" as the ID columns of Analytics, Changelog and Ratings show it: nothing without an
 * id, "n/a" for an id whose name is gone.
 *
 * @param {string} nameKey Field of the row with the name.
 * @return {Function} exportValue.
 */
export const idWithName = ( nameKey ) => ( value, row ) => {
    if ( isEmptyId( value ) ) {
        return '';
    }
    const name = row && row[ nameKey ] ? he.decode( `${ row[ nameKey ] }` ) : __wprm( 'n/a' );
    return `${ value } - ${ name }`;
};

/**
 * The fields of a details object (Analytics, Changelog) as the cell shows them: every field,
 * also an empty one, as "field: value", separated by semicolons.
 *
 * @param {*} value Details.
 * @return {string} Text.
 */
export const detailsToText = ( value ) => {
    if ( ! value || 'object' !== typeof value ) {
        return '';
    }
    return Object.keys( value ).map( ( field ) => `${ field }: ${ detailText( value[ field ] ) }`.trim() ).join( '; ' );
};

/**
 * The label of a stored code, as the cell shows it (a select, a type, a status).
 *
 * @param {Object} labels Label per code.
 * @return {Function} exportValue: the label, or the code itself when there is no label for it.
 */
export const labelOf = ( labels ) => ( value ) => {
    if ( null === value || undefined === value || '' === value ) {
        return '';
    }
    return Object.prototype.hasOwnProperty.call( labels, `${ value }` ) ? labels[ `${ value }` ] : `${ value }`;
};

/**
 * Nothing for an id of 0, as the cell shows it.
 *
 * @param {*} value Id.
 * @return {string} Id or nothing.
 */
export const idOrEmpty = ( value ) => ( isEmptyId( value ) ? '' : `${ value }` );
