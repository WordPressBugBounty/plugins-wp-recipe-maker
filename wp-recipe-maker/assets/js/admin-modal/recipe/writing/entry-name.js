/**
 * Where the name and the unit are in a line of quick entry, so the entry line can offer the
 * suggestions the separate fields have (docs/plans/archive/20.0.0-recipe-modal.md, section 10.1).
 *
 * These follow the parsers that turn the line into a row, WPRM_Recipe_Parser::parse_ingredient()
 * for ingredients and parseEquipment() for equipment, without their fallbacks: a line that has
 * no name yet has no suggestions either. They only decide what to look up; the row still gets
 * its fields from the parser. The one exception is a unit used from the suggestions that the
 * parser doesn't know: applyUsedUnit() gives the row that unit.
 */
import { getRangeKeywords } from 'Shared/quantities';
import { getFormsForAmount } from '../../fields/FieldRichText/Toolbar/suggestion-forms';
import { getEquipmentParseSettings } from '../editing/parse-equipment';
import { getGroupLineName } from './steps';

// Fraction characters an amount can have, as in WPRM_Recipe_Parser::$fraction_symbols_map.
const FRACTIONS = '\\u00BC-\\u00BE\\u2150-\\u215E';

const escapeRegex = ( text ) => `${ text }`.replace( /[.*+?^${}()|[\]\\/]/g, '\\$&' );

/**
 * The ingredient parsing settings of this site.
 *
 * @return {Object} { units, rangeKeyword, notesIdentifier }.
 */
export const getIngredientParseSettings = () => {
    const settings = 'undefined' !== typeof window && window.wprm_admin_modal && window.wprm_admin_modal.settings ? window.wprm_admin_modal.settings : {};

    return {
        units: Array.isArray( settings.import_units ) ? settings.import_units : [],
        rangeKeyword: 'string' === typeof settings.import_range_keyword ? settings.import_range_keyword : '',
        notesIdentifier: settings.import_notes_identifier,
    };
};

/**
 * Where notes start in what follows the amount and unit.
 *
 * @param {string} text            Text from the start of the name.
 * @param {string} notesIdentifier 'comma', 'parentheses', 'both' or anything else for none.
 * @return {number} Index of the comma or parenthesis, or the length of the text without notes.
 */
const getNotesStart = ( text, notesIdentifier ) => {
    const starts = [];

    if ( [ 'comma', 'both' ].includes( notesIdentifier ) && text.includes( ',' ) ) {
        starts.push( text.indexOf( ',' ) );
    }
    if ( [ 'parentheses', 'both' ].includes( notesIdentifier ) && /\(.*?\)/.test( text ) ) {
        starts.push( text.indexOf( '(' ) );
    }

    const start = starts.length ? Math.min( ...starts ) : text.length;

    // Nothing in front of it: the parsers keep that as the name.
    return '' === text.slice( 0, start ).trim() ? text.length : start;
};

/**
 * The name between a start and the notes, as a part of the line.
 *
 * @param {string} line            Line as typed.
 * @param {number} start           Where the amount and unit end.
 * @param {string} notesIdentifier Notes setting.
 * @return {Object|null} { start, end, name }: the name and where it is in the line, the
 *                       spaces after it included, or null without a name.
 */
const getSpan = ( line, start, notesIdentifier ) => {
    start += line.slice( start ).match( /^\s*/ )[0].length;

    const end = start + getNotesStart( line.slice( start ), notesIdentifier );
    const name = line.slice( start, end ).trim();

    return name ? { start, end, name } : null;
};

/**
 * A line as the ingredient parser reads it.
 *
 * @param {string} line Line as typed.
 * @return {string} The line with plain spaces and slashes. Same length as the line, so every
 *                  index is one of the line too.
 */
const normalizeLine = ( line ) => `${ line }`.replace( / /g, ' ' ).replace( /⁄/g, '/' );

/**
 * Where the amount a line starts with ends.
 *
 * @param {string} text     Normalized line.
 * @param {Object} settings Parse settings.
 * @return {number} Index after the amount and the spaces that follow it, 0 without an amount.
 */
const getAmountEnd = ( text, settings ) => {
    // As in parse_ingredient(), only take a separator between two numbers.
    const keywords = getRangeKeywords( { range_keyword: settings.rangeKeyword } )
        .map( keyword => escapeRegex( keyword ).replace( / /g, '\\s+' ) );
    const separator = `(?:\\s*[-–—]\\s*|\\s+(?:${ keywords.join( '|' ) })\\s+)`;
    const number = `(?:[.,]\\d|[\\d${ FRACTIONS }])(?:\\s*[\\d${ FRACTIONS }.,/])*`;
    const amount = text.match( new RegExp( `^\\s*${ number }(?:${ separator }${ number })?\\s*`, 'iu' ) );

    return amount ? amount[0].length : 0;
};

/**
 * Where the ingredient name is in a line like "2 cups flour, sifted".
 *
 * @param {string} line     Line as typed.
 * @param {Object} settings Parse settings, of this site by default.
 * @return {Object|null} { start, end, name, amount, unit }: the name, where it is, and the
 *                       amount and unit in front of it ('' without one). Null when the line
 *                       has no name yet (only an amount, or a unit still being typed) or
 *                       starts a group.
 */
export const getIngredientNameSpan = ( line, settings = getIngredientParseSettings() ) => {
    const text = normalizeLine( line );

    if ( false !== getGroupLineName( text.trim() ) ) {
        return null;
    }

    const amountEnd = getAmountEnd( text, settings );
    let start = amountEnd || text.match( /^\s*/ )[0].length;
    let unitText = '';

    // Longest first, as one that starts another would win otherwise ("cup" over "cups").
    const units = ( settings.units || [] ).map( ( unit ) => `${ unit }`.trim() ).filter( Boolean ).sort( ( a, b ) => b.length - a.length );

    if ( units.length ) {
        const pattern = units.map( ( unit ) => `${ escapeRegex( unit ) }\\.?` ).join( '|' );
        const unit = text.slice( start ).match( new RegExp( `^(?:${ pattern })\\s`, 'iu' ) );

        if ( unit ) {
            start += unit[0].length;
            unitText = unit[0].trim();
        } else if ( new RegExp( `^(?:${ pattern })$`, 'iu' ).test( text.slice( start ).trim() ) ) {
            // "2 cups": a unit, until something else follows.
            return null;
        }
    }

    const span = getSpan( text, start, settings.notesIdentifier );

    return span ? { ...span, amount: text.slice( 0, amountEnd ).trim(), unit: unitText } : null;
};

/**
 * Where the unit is, or would be, in an ingredient line: the word after the amount. While it
 * is typed it can still become the name ("2 cu" is cups, or cucumbers), so a line can have
 * both a unit and a name there.
 *
 * @param {string} line     Line as typed.
 * @param {Object} settings Parse settings, of this site by default.
 * @return {Object|null} { start, end, unit }, or null when the line has no amount, nothing
 *                       after it yet, something a unit can't be ("2 (14 oz) cans") or starts
 *                       a group.
 */
export const getIngredientUnitSpan = ( line, settings = getIngredientParseSettings() ) => {
    const text = normalizeLine( line );

    if ( false !== getGroupLineName( text.trim() ) ) {
        return null;
    }

    const start = getAmountEnd( text, settings );
    const word = start ? text.slice( start ).match( /^[^\s,()]+(?=\s|$)/u ) : null;

    return word ? { start, end: start + word[0].length, unit: word[0] } : null;
};

/**
 * The units to offer for what was typed after an amount: the ones that start with it and add
 * something to it, in the form the amount asks for when the unit has two. "1 tea" offers
 * "teaspoon" and "2 tea" offers "teaspoons", once each, and "2 leaf" offers "leaves".
 *
 * @param {Array}        units    Units the site uses, most used first: { name, name_singular,
 *                                name_plural } in plain text, as the lookup gives them.
 * @param {string}       typed    What was typed for the unit.
 * @param {number|false} quantity The amount in front of it, or false when it isn't a number or
 *                                a range.
 * @return {Array} The units to offer, their name being the form to use.
 */
export const getUnitsToOffer = ( units, typed, quantity = false ) => {
    const start = `${ typed }`.trim().toLowerCase();
    const startsWithTyped = ( text ) => `${ text }`.trim().toLowerCase().startsWith( start );

    if ( '' === start ) {
        return [];
    }

    // What was typed starts the unit, as it was found or in the form for the amount, and is
    // not that form already.
    return getFormsForAmount( units, quantity ).filter( ( unit ) => (
        ( startsWithTyped( unit.found ) || startsWithTyped( unit.name ) )
        && unit.name.toLowerCase() !== start
    ) );
};

/**
 * A line with its unit replaced, ready for the name to be typed.
 *
 * @param {string} line Line as typed.
 * @param {Object} span Where its unit is, from getIngredientUnitSpan().
 * @param {string} unit The new unit, in plain text.
 * @return {Object} { line, caret }: the new line, and where typing goes on: after the space
 *                  that follows the unit.
 */
export const replaceUnit = ( line, span, unit ) => {
    const before = `${ line.slice( 0, span.start ) }${ unit } `;

    return {
        line: `${ before }${ line.slice( span.end ).replace( /^\s+/, '' ) }`,
        caret: before.length,
    };
};

/**
 * What the parser made of a line, with the unit that was used from the suggestions. The
 * parser only knows the units of the import settings; a unit of the site that isn't one of
 * those is left at the start of the name.
 *
 * @param {Object} parsed { amount, unit, name, notes } in plain text, from the parser.
 * @param {string} unit   The unit used for the line, if any.
 * @return {Object} The same, with the unit taken out of the name when the parser left it there.
 */
export const applyUsedUnit = ( parsed, unit ) => {
    if ( ! unit || ! parsed || 'object' !== typeof parsed || parsed.unit || 'string' !== typeof parsed.name ) {
        return parsed;
    }

    const name = parsed.name.slice( unit.length );

    if ( parsed.name.slice( 0, unit.length ).toLowerCase() !== unit.toLowerCase() || ! /^\s+\S/.test( name ) ) {
        return parsed;
    }

    return { ...parsed, unit, name: name.trim() };
};

/**
 * Where the equipment name is in a line like "2 baking sheets, lined".
 *
 * @param {string} line     Line as typed.
 * @param {Object} settings Parse settings, of this site by default.
 * @return {Object|null} { start, end, name }, or null without a name.
 */
export const getEquipmentNameSpan = ( line, settings = getEquipmentParseSettings() ) => {
    const text = `${ line }`;
    const amount = text.match( /^\s*(?:\d+\/\d+|\d+\.?\d*)\s/ );

    return getSpan( text, amount ? amount[0].length : 0, settings.notesIdentifier );
};

/**
 * A line with its name replaced.
 *
 * @param {string} line Line as typed.
 * @param {Object} span Where its name is, from the functions above.
 * @param {string} name The new name, in plain text.
 * @return {Object} { line, caret }: the new line, and where typing goes on: at its end, or
 *                  right after the name when notes follow.
 */
export const replaceName = ( line, span, name ) => {
    const after = line.slice( span.end );
    // Spaces between the name and its notes stay, as in "flour (sifted)".
    const spaces = after ? line.slice( span.start, span.end ).match( /\s*$/ )[0] : '';
    const before = `${ line.slice( 0, span.start ) }${ name }`;

    return {
        line: `${ before }${ spaces }${ after }`,
        caret: before.length,
    };
};
