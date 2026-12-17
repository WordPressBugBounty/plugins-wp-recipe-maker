import he from 'he';

import Helpers from 'Shared/Helpers';
import { parseQuantity, formatQuantity, formatQuantityRange, getFormQuantity, getQuantityRange } from 'Shared/quantities';

import { getIngredientNameForAmount, getIngredientUnitForAmount } from './ingredient-unit';

const plainText = ( value ) => he.decode( String( value || '' ).replace( /<[^>]*>/g, '' ) );

// Keep the split dialog and the inline and associated ingredient labels in sync.
// Format each endpoint independently, then choose forms from the displayed high end.
export const getIngredientShare = ( ingredient, percentage, converted = false ) => {
    const values = converted ? ingredient.converted[2] : ingredient;
    const amounts = getQuantityRange( values.amount ) || [ parseQuantity( values.amount || '0' ) ];
    const settings = 'undefined' !== typeof wprm_admin && wprm_admin.settings ? wprm_admin.settings : {};
    const premium = 'undefined' !== typeof wprmp_admin && wprmp_admin.settings ? wprmp_admin.settings : {};
    const fractions = converted && premium.hasOwnProperty( 'unit_conversion_system_2_fractions' )
        ? premium.unit_conversion_system_2_fractions
        : settings.fractions_enabled || false;
    const decimals = settings.adjustable_servings_round_to_decimals ?? 2;
    const share = amounts.map( value => ( value * percentage ) / 100 );
    let amount = '';
    if ( share[0] > 0 ) {
        amount = share.length === 2
            ? formatQuantityRange( share[0], share[1], decimals, fractions ).join( '–' )
            : formatQuantity( share[0], decimals, fractions );
    }
    const quantity = getFormQuantity( amount );

    return {
        amount,
        unit: getIngredientUnitForAmount( ingredient, quantity, converted ? 2 : false ),
        name: getIngredientNameForAmount( ingredient, quantity ),
    };
};

const getSplitLabel = ( ingredient, split ) => {
    const percentage = parseFloat( split.percentage ) || 0;
    const { amount, unit, name } = getIngredientShare( ingredient, percentage );

    return he.decode( amount
        ? Helpers.joinAmountUnitAndName( [ amount, unit ].filter( Boolean ).join( ' ' ), name, Helpers.getIngredientConnectorData( ingredient ) )
        : `${ percentage }% ${ name }`.trim() );
};

/**
 * What a step's associated ingredients are called: the ingredient as its row reads, and for a
 * part of a split ingredient that part. Keys are what steps store: the ingredient's uid, or
 * "uid:splitId".
 *
 * @param {Array} ingredients The recipe's named ingredient rows.
 * @return {Object} Labels by key.
 */
export const getIngredientLabels = ( ingredients ) => {
    const labels = {};

    ( ingredients || [] ).forEach( ( ingredient ) => {
        const text = Helpers.getIngredientString( ingredient );
        if ( ! text ) {
            return;
        }

        labels[ ingredient.uid ] = he.decode( text );
        ( Array.isArray( ingredient.splits ) && 2 <= ingredient.splits.length ? ingredient.splits : [] ).forEach( ( split ) => {
            if ( undefined !== split.percentage && null !== split.percentage ) {
                labels[ `${ ingredient.uid }:${ split.id }` ] = getSplitLabel( ingredient, split );
            }
        } );
    } );

    return labels;
};

/**
 * What a step's associated equipment is called, by equipment uid. Equal names get their
 * position, like in the picker.
 *
 * @param {Array} equipment The recipe's named equipment rows.
 * @return {Object} Labels by uid.
 */
export const getEquipmentLabels = ( equipment ) => {
    const texts = ( equipment || [] ).map( ( item ) => [ plainText( item.amount ), plainText( item.name ) ].filter( Boolean ).join( ' ' ) );
    const labels = {};

    ( equipment || [] ).forEach( ( item, index ) => {
        labels[ item.uid ] = texts[ index ] + ( texts.indexOf( texts[ index ] ) !== texts.lastIndexOf( texts[ index ] ) ? ` (${ index + 1 })` : '' );
    } );

    return labels;
};
