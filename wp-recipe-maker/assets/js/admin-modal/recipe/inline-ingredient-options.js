import he from 'he';

import Helpers from 'Shared/Helpers';

import InlineIngredientsHelper from './edit/RecipeInstructions/InlineIngredientsHelper';
import { getIngredientShare } from './association-labels';

const clean = ( text ) => he.decode( Helpers.stripAdjustableShortcodes( Helpers.stripHtml( `${ text || '' }` ) ) ).trim();

/**
 * One part of a split ingredient, which is a share of the ingredient's amount as a percentage.
 *
 * @param {Object} ingredient Ingredient row.
 * @param {Object} split      { id, percentage }.
 * @return {Object} { name, amount, text }: `text` is what a step shows for the part.
 */
export const getSplit = ( ingredient, split ) => {
    const percentage = parseFloat( split.percentage ) || 0;
    const { amount, unit, name } = getIngredientShare( ingredient, percentage );

    if ( ! amount ) {
        return {
            name: clean( name ),
            amount: `${ percentage }%`,
            text: clean( [ `${ percentage }%`, name ].filter( Boolean ).join( ' ' ) ),
        };
    }

    const amountUnit = [ amount, unit ].filter( Boolean ).join( ' ' );

    return {
        name: clean( name ),
        amount: clean( amountUnit ),
        text: clean( Helpers.joinAmountUnitAndName( amountUnit, name, Helpers.getIngredientConnectorData( ingredient ) ) ),
    };
};

/**
 * What a step can add as an inline ingredient (docs/plans/archive/20.0.0-recipe-modal.md, section
 * 20, item 23): every named ingredient, followed by its splits.
 *
 * @param {Object} recipe Recipe as edited.
 * @return {Array} { uid, name, amount, text, split, used }: `text` is what the step shows,
 *                 `uid` is "uid:splitId" for a split, `used` whether a step already has it.
 */
export const getInlineIngredientOptions = ( recipe ) => {
    const rows = recipe && recipe.ingredients_flat ? recipe.ingredients_flat : [];
    const used = new Set();

    ( recipe && recipe.instructions_flat ? recipe.instructions_flat : [] ).forEach( ( row ) => {
        if ( row && 'string' === typeof row.text ) {
            InlineIngredientsHelper.findAll( row.text ).forEach( ( found ) => used.add( `${ found.uid }` ) );
        }
    } );

    const options = [];

    rows.filter( ( row ) => 'ingredient' === row.type && row.name ).forEach( ( ingredient ) => {
        const text = clean( Helpers.getIngredientString( ingredient, false ) );
        const name = clean( ingredient.name );

        if ( ! text || ! name ) {
            return;
        }

        options.push( {
            uid: ingredient.uid,
            name,
            amount: clean( [ ingredient.amount, ingredient.unit ].filter( Boolean ).join( ' ' ) ),
            text,
            split: false,
            used: used.has( `${ ingredient.uid }` ),
        } );

        if ( Array.isArray( ingredient.splits ) && 2 <= ingredient.splits.length ) {
            ingredient.splits.forEach( ( split ) => {
                if ( undefined === split.percentage || null === split.percentage ) {
                    return;
                }

                const uid = `${ ingredient.uid }:${ split.id }`;
                options.push( { uid, ...getSplit( ingredient, split ), split: true, used: used.has( uid ) } );
            } );
        }
    } );

    return options;
};
