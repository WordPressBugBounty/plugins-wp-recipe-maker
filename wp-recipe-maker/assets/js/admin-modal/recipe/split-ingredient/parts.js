import he from 'he';

import Helpers from 'Shared/Helpers';

import InlineIngredientsHelper from '../edit/RecipeInstructions/InlineIngredientsHelper';
import { getSplit } from '../inline-ingredient-options';

/**
 * The parts of a split ingredient (recipe/split-ingredient): each part is a percentage of the
 * ingredient's amount, and steps point to a part as "uid:splitId".
 */

// Enough decimals for 1/3 of an amount to come out as 1/3 again.
export const roundPercentage = ( value ) => Math.round( value * 1e6 ) / 1e6;

/**
 * What is left for the last part: every part before it is typed in, the last one gets the rest.
 *
 * @param {Array} parts Parts: [ { id, percentage } ], percentage as a number or ''.
 * @return {number} Percentage, zero or less when the other parts take everything.
 */
export const getRest = ( parts ) => roundPercentage( 100 - parts.slice( 0, -1 ).reduce( ( sum, part ) => sum + ( parseFloat( part.percentage ) || 0 ), 0 ) );

// What a step says, without markup: an inline ingredient is its text.
const getStepText = ( text ) => he.decode( Helpers.stripHtml(
    String( text || '' ).replace( /\[wprm-ingredient\s[^\]]*?text="([^"]*)"[^\]]*\]/g, '$1' )
).replace( /\[[^\]]*\]/g, '' ) ).replace( /\s+/g, ' ' ).trim();

/**
 * The steps that use each part, as one of the step's ingredients or in its text.
 *
 * @param {Object} ingredient   Ingredient row.
 * @param {Array}  instructions The recipe's instruction rows.
 * @return {Object} By split id: the text of every step that uses that part.
 */
export const getSplitUsage = ( ingredient, instructions ) => {
    const prefix = `${ ingredient.uid }:`;
    const usage = {};

    ( instructions || [] ).forEach( ( row ) => {
        if ( ! row || 'instruction' !== row.type ) {
            return;
        }

        const keys = [
            ...( Array.isArray( row.ingredients ) ? row.ingredients : [] ),
            ...( 'string' === typeof row.text ? InlineIngredientsHelper.findAll( row.text ).map( ( found ) => found.uid ) : [] ),
        ].map( String ).filter( ( key ) => key.startsWith( prefix ) );

        [ ...new Set( keys ) ].forEach( ( key ) => {
            const id = key.slice( prefix.length );
            usage[ id ] = [ ...( usage[ id ] || [] ), getStepText( row.text ) ];
        } );
    } );

    return usage;
};

// The text an inline ingredient has in a step now.
const getInlineText = ( found ) => {
    const match = 'html' === found.type
        ? />(.*?)<\/wprm-ingredient>$/.exec( found.full )
        : /\stext="([^"]*)"/.exec( found.full );

    return match ? match[1] : '';
};

/**
 * Bring the steps in line with an ingredient's parts: a part in a step's text reads as the
 * part is now, and a part that is gone leaves the step's ingredients and is marked as removed
 * in its text, like a deleted ingredient.
 *
 * @param {Object} ingredient   Ingredient row, with its parts as they are now.
 * @param {Array}  instructions The recipe's instruction rows.
 * @return {Array} The rows, changed ones copied; the same array when nothing changed.
 */
export const syncSplitsInSteps = ( ingredient, instructions ) => {
    const prefix = `${ ingredient.uid }:`;
    const texts = {};

    ( Array.isArray( ingredient.splits ) && 2 <= ingredient.splits.length ? ingredient.splits : [] ).forEach( ( split ) => {
        if ( undefined !== split.percentage && null !== split.percentage ) {
            texts[ `${ prefix }${ split.id }` ] = getSplit( ingredient, split ).text;
        }
    } );

    let changed = false;

    const rows = ( instructions || [] ).map( ( row ) => {
        let updated = row;

        if ( row && Array.isArray( row.ingredients ) ) {
            const kept = row.ingredients.filter( ( key ) => ! String( key ).startsWith( prefix ) || texts.hasOwnProperty( String( key ) ) );

            if ( kept.length !== row.ingredients.length ) {
                updated = { ...updated, ingredients: kept };
            }
        }

        if ( row && 'instruction' === row.type && 'string' === typeof row.text ) {
            let text = row.text;

            InlineIngredientsHelper.findAll( row.text ).forEach( ( found ) => {
                const key = String( found.uid );

                if ( ! key.startsWith( prefix ) ) {
                    return;
                }

                const exists = texts.hasOwnProperty( key );
                const current = getInlineText( found );
                const removed = / removed="1"/.test( found.full );

                // Nothing to do: the part reads as it should, or is marked as removed already.
                if ( exists ? ( ! removed && he.decode( current ) === texts[ key ] ) : removed ) {
                    return;
                }

                // A part that is gone keeps the text it had.
                const isHtml = 'html' === found.type;
                const atts = {
                    uid: key,
                    text: exists ? ( isHtml ? he.escape( texts[ key ] ) : texts[ key ] ) : current,
                    removed: ! exists,
                };

                text = text.replace( found.full, isHtml ? InlineIngredientsHelper.getHtmlFor( atts ) : InlineIngredientsHelper.getShortcodeFor( atts ) );
            } );

            if ( text !== row.text ) {
                updated = { ...updated, text, externalUpdate: Date.now() };
            }
        }

        if ( updated !== row ) {
            changed = true;
        }

        return updated;
    } );

    return changed ? rows : instructions;
};
