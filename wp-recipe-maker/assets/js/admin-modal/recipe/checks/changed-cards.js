import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';
import { formatQuantity, parseQuantity } from 'Shared/quantities';

import { changeRow, getConversionChanges, getProductChanges, withConversion, withProductAmount } from './changed-values';

const plain = ( html ) => `${ html || '' }`.replace( /<[^>]*>/g, '' ).replace( /&nbsp;/g, ' ' ).trim();
const join = ( ...parts ) => parts.map( plain ).filter( Boolean ).join( ' ' );
const immediate = ( key ) => ( { historyMode: 'immediate', historyBoundary: true, historyKey: key } );

// A converted amount in proportion, written like the conversion writes amounts.
const formatConverted = ( amount ) => {
    const settings = 'undefined' !== typeof window.wprmp_admin && window.wprmp_admin.settings ? window.wprmp_admin.settings : {};

    return formatQuantity( amount, undefined === settings.unit_conversion_round_to_decimals ? 2 : settings.unit_conversion_round_to_decimals, settings.unit_conversion_system_2_fractions || false );
};

/**
 * Cards for Checks about converted amounts and product amounts that may be out of date
 * (docs/plans/archive/20.0.0-recipe-modal.md, section 20, item 26): one per ingredient or equipment
 * row that changed since the value was set. The card can correct the value, work it out in
 * proportion when only the amount changed, or keep it as it is ("Mark as OK").
 *
 * @param {Object}   recipe  Recipe as it is in the editor.
 * @param {Object}   options
 * @param {boolean}  options.conversion        Whether the site has unit conversion.
 * @param {boolean}  options.ingredientProducts Whether ingredients can have products.
 * @param {boolean}  options.equipmentProducts Whether equipment can have products.
 * @param {Function} options.onRecipeChange    Changes the recipe.
 * @return {Array} Cards, see ChecksPanel.js.
 */
export const getChangedValueCards = ( recipe, { conversion, ingredientProducts, equipmentProducts, onRecipeChange } ) => {
    const cards = [];
    const changeIngredient = ( uid, change, key ) => onRecipeChange( ( current ) => ( { ingredients_flat: changeRow( current.ingredients_flat, uid, change ) } ), immediate( key ) );
    const changeEquipment = ( uid, change, key ) => onRecipeChange( ( current ) => ( { equipment: changeRow( current.equipment, uid, change ) } ), immediate( key ) );

    if ( conversion ) {
        getConversionChanges( recipe.ingredients_flat, { parseQuantity } ).forEach( ( change ) => {
            const id = `conversion_${ change.uid }`;
            const set = ( values ) => changeIngredient( change.uid, ( row ) => withConversion( row, values ), `checks:${ id }` );
            // Formatted amounts stay as they are; plain ones can be corrected in the card.
            const editable = ! change.missing && plain( change.converted.amount ) === change.converted.amount && plain( change.converted.unit ) === change.converted.unit;
            const proportional = null === change.proportional ? '' : formatConverted( change.proportional );

            cards.push( {
                id,
                group: 'changed',
                level: 'recommended',
                title: __wprm( 'Unit conversion' ),
                target: { section: 'ingredients', view: 'unit-conversion' },
                targetLabel: __wprm( 'Go to Conversion' ),
                changes: change.missing
                    ? [ { label: join( change.to.amount, change.to.unit, change.name ), text: __wprm( 'added after the amounts were converted' ) } ]
                    : [ { label: plain( change.name ), from: join( change.from.amount, change.from.unit ), to: join( change.to.amount, change.to.unit ) } ],
                value: change.missing ? null : {
                    label: __wprm( 'Converted amount' ),
                    text: editable ? '' : join( change.converted.amount, change.converted.unit ),
                    fields: editable ? [
                        { id: 'amount', label: __wprm( 'Converted amount' ), value: change.converted.amount, width: 56, onChange: ( amount ) => set( { amount } ) },
                        { id: 'unit', label: __wprm( 'Converted unit' ), value: change.converted.unit, width: 64, onChange: ( unit ) => set( { unit } ) },
                    ] : [],
                },
                actions: proportional ? [ {
                    id: 'recalculate',
                    label: formatText( __wprm( 'Recalculate: %amount%' ), { amount: join( proportional, change.converted.unit ) } ),
                    onSelect: () => set( { amount: proportional } ),
                } ] : [],
                onDismiss: () => set( {} ),
            } );
        } );
    }

    const keyLabels = { unit: __wprm( 'Unit' ), name: __wprm( 'Name' ), notes: __wprm( 'Notes' ) };
    const productCards = ( rows, kind, changeItem ) => getProductChanges( rows, kind ).forEach( ( change ) => {
        const id = `product_${ kind }_${ change.uid }`;
        const set = ( amount ) => changeItem( change.uid, ( row ) => withProductAmount( row, kind, amount ), `checks:${ id }` );

        cards.push( {
            id,
            group: 'changed',
            level: 'recommended',
            title: __wprm( 'Product amount' ),
            target: { section: 'ingredient' === kind ? 'ingredients' : 'equipment', view: 'products' },
            targetLabel: __wprm( 'Go to Products' ),
            // The amount is told by the row's name; another field by what it is.
            changes: change.changed.map( ( field ) => ( {
                label: 'amount' === field.key ? plain( change.name ) : keyLabels[ field.key ],
                from: plain( field.from ),
                to: plain( field.to ),
            } ) ),
            value: {
                label: plain( change.product.name ) || __wprm( 'Product amount' ),
                fields: [ { id: 'amount', label: __wprm( 'Product amount' ), value: change.amount, width: 56, onChange: ( amount ) => set( amount ) } ],
            },
            actions: null === change.proportional ? [] : [ {
                id: 'recalculate',
                label: formatText( __wprm( 'Recalculate: %amount%' ), { amount: change.proportional } ),
                onSelect: () => set( change.proportional ),
            } ],
            onDismiss: () => set( undefined ),
        } );
    } );

    if ( ingredientProducts ) {
        productCards( recipe.ingredients_flat, 'ingredient', changeIngredient );
    }
    if ( equipmentProducts ) {
        productCards( recipe.equipment, 'equipment', changeEquipment );
    }

    return cards;
};
