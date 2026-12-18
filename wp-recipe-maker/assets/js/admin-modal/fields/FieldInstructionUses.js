import React, { useMemo } from 'react';
import he from 'he';

import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';
import Tooltip from 'Shared/Tooltip';

import FieldInstructionUsesPicker from './FieldInstructionUsesPicker';
import FieldRichText from './FieldRichText';
import { getSuggestedIngredients } from '../recipe/editing/step-suggestions';
import { getInlineIngredientOptions } from '../recipe/inline-ingredient-options';

const plainText = ( value ) => he.decode( String( value || '' ).replace( /<[^>]*>/g, '' ) ).trim();

/**
 * What the picker of a step offers to add, like the "@" list: every named ingredient by name
 * with its amount, followed by its splits, and a check mark for what another step has. A split
 * and its whole ingredient are marked apart, like "Not in a step yet" lists them: a step with
 * the whole ingredient doesn't use up its splits.
 *
 * @param {Array} allIngredients  The recipe's named ingredient rows.
 * @param {Array} usedIngredients What all steps have, as strings, once per step.
 * @param {Array} inStep          What this step has.
 * @return {Array} Entries for the picker.
 */
const getIngredientItems = ( allIngredients, usedIngredients, inStep ) => {
    const has = new Set( inStep.map( String ) );
    const elsewhere = ( key ) => usedIngredients.filter( ( used ) => String( used ) === key ).length > ( has.has( key ) ? 1 : 0 );

    return getInlineIngredientOptions( { ingredients_flat: allIngredients } )
        .filter( ( option ) => ! has.has( String( option.uid ) ) )
        .map( ( option ) => {
            const key = String( option.uid );
            return {
                id: `ingredient-${ key }`,
                value: option.uid,
                label: option.name,
                note: option.amount,
                keywords: [ option.text ],
                indent: option.split,
                done: elsewhere( key ) ? __wprm( 'Already in a step' ) : '',
            };
        } );
};

/**
 * The recipe's equipment for the picker of a step, without what the step has. Equal names get
 * their position, like their chips.
 *
 * @param {Array} allEquipment The recipe's named equipment rows.
 * @param {Array} inStep       What this step has.
 * @return {Array} Entries for the picker.
 */
const getEquipmentItems = ( allEquipment, inStep ) => {
    const has = new Set( inStep.map( Number ) );
    const names = allEquipment.map( ( item ) => plainText( item.name ) );

    return allEquipment
        .map( ( item, index ) => ( {
            id: `equipment-${ item.uid }`,
            value: item.uid,
            label: names[ index ] + ( names.indexOf( names[ index ] ) !== names.lastIndexOf( names[ index ] ) ? ` (${ index + 1 })` : '' ),
            note: plainText( item.amount ),
            keywords: [ [ plainText( item.amount ), names[ index ] ].filter( Boolean ).join( ' ' ) ],
        } ) )
        .filter( ( item ) => ! has.has( Number( item.value ) ) );
};

/**
 * What a step uses, on a line under its text (docs/plans/archive/20.0.0-recipe-modal.md, section 20,
 * item 23): its name for Google, and the ingredients and equipment associated with it. They
 * are light chips, so a recipe with hundreds of steps stays fast; the picker, the list "@"
 * opens with a field to filter it, is only there while "+ Ingredient" or "+ Equipment" next
 * to the step's photo tile is in use (FieldInstruction.js). A step without any of these has
 * no line at all.
 *
 * @param {Object}   props                  The step's props, with:
 * @param {boolean}  props.showIngredients  Whether steps show their ingredients.
 * @param {boolean}  props.showEquipment    Whether steps show their equipment.
 * @param {boolean}  props.showName         Whether the step's name field shows.
 * @param {Object}   props.ingredientLabels Labels by ingredient uid or "uid:splitId".
 * @param {Object}   props.equipmentLabels  Labels by equipment uid.
 * @param {Array}    props.suggestFrom      The recipe's named ingredients as { uid, name }, when
 *                                          ingredients the text mentions are suggested (item 33):
 *                                          only once the recipe links an ingredient to a step.
 * @param {string}   props.suggestKey       Changes when `suggestFrom` does.
 * @param {?string}  props.picking          The open picker: 'ingredients', 'equipment' or null.
 * @param {Function} props.onClosePicker    Close it, with true to give focus back to its button.
 */
const FieldInstructionUses = ( props ) => {
    const picking = props.picking;
    const closePicker = props.onClosePicker;

    const ingredients = Array.isArray( props.ingredients ) ? props.ingredients : [];
    const equipment = Array.isArray( props.equipment ) ? props.equipment : [];

    // Mentioned in the text and not linked yet: one press links it.
    const suggested = useMemo(
        () => props.suggestFrom && props.showIngredients ? getSuggestedIngredients( props.text, ingredients, props.suggestFrom ) : [],
        [ props.text, ingredients.join( ',' ), props.suggestKey, props.showIngredients ]
    );

    const ingredientLabels = props.ingredientLabels || {};
    const equipmentLabels = props.equipmentLabels || {};
    const suggestions = suggested.filter( ( uid ) => ingredientLabels.hasOwnProperty( uid ) );
    const hasIngredients = props.showIngredients && ( ingredients.some( ( value ) => ingredientLabels.hasOwnProperty( value ) ) || suggestions.length || 'ingredients' === picking );
    const hasEquipment = props.showEquipment && ( equipment.some( ( value ) => equipmentLabels.hasOwnProperty( Number( value ) ) ) || 'equipment' === picking );

    if ( ! props.showName && ! hasIngredients && ! hasEquipment ) {
        return null;
    }

    const chips = ( values, labels, onChange ) => values
        .filter( ( value ) => labels.hasOwnProperty( value ) )
        .map( ( value ) => (
            <span key={ value } className="wprm-admin-modal-field-instruction-uses-chip">
                { labels[ value ] }
                <button
                    type="button"
                    aria-label={ formatText( __wprm( 'Remove %item%' ), { item: labels[ value ] } ) }
                    onClick={ () => onChange( values.filter( ( other ) => other !== value ) ) }
                >×</button>
            </span>
        ) );

    return (
        <div className="wprm-admin-modal-field-instruction-uses">
            {
                props.showName
                &&
                <div className="wprm-admin-modal-field-instruction-uses-name">
                    <FieldRichText
                        singleLine
                        className="wprm-admin-modal-field-instruction-name"
                        aria-label={ __wprm( 'Step name' ) }
                        toolbar={ 'none' }
                        value={ props.hasOwnProperty( 'name' ) ? props.name : '' }
                        placeholder={ __wprm( 'Step name, for Google' ) }
                        onChange={ ( value, changeOptions = {} ) => props.onChangeName( value, changeOptions ) }
                    />
                </div>
            }
            {
                hasIngredients
                &&
                <span className="wprm-admin-modal-field-instruction-uses-group" role="group" aria-label={ __wprm( 'Ingredients in this step' ) }>
                    { chips( ingredients, ingredientLabels, props.onChangeIngredients ) }
                    {
                        suggestions.map( ( uid ) => (
                            <Tooltip key={ `suggested-${ uid }` } content={ __wprm( 'Mentioned in this step' ) }>
                                <button
                                    type="button"
                                    className="wprm-admin-modal-field-instruction-uses-suggestion"
                                    aria-label={ formatText( __wprm( 'Add %item% to this step' ), { item: props.ingredientLabels[ uid ] } ) }
                                    onClick={ () => props.onChangeIngredients( [ ...ingredients, uid ] ) }
                                >+ { props.ingredientLabels[ uid ] }</button>
                            </Tooltip>
                        ) )
                    }
                    {
                        'ingredients' === picking
                        &&
                        <FieldInstructionUsesPicker
                            label={ __wprm( 'Add an ingredient to this step' ) }
                            placeholder={ __wprm( 'Ingredient' ) }
                            title={ __wprm( 'Ingredients' ) }
                            empty={ __wprm( 'No ingredients yet. Add them under Ingredients to use them in a step.' ) }
                            items={ getIngredientItems( props.allIngredients || [], props.usedIngredients || [], ingredients ) }
                            onChoose={ ( value ) => props.onChangeIngredients( [ ...ingredients, value ] ) }
                            onClose={ closePicker }
                        />
                    }
                </span>
            }
            {
                hasEquipment
                &&
                <span className="wprm-admin-modal-field-instruction-uses-group wprm-admin-modal-field-instruction-uses-group-equipment" role="group" aria-label={ __wprm( 'Equipment in this step' ) }>
                    { chips( equipment.map( Number ), equipmentLabels, props.onChangeEquipment ) }
                    {
                        'equipment' === picking
                        &&
                        <FieldInstructionUsesPicker
                            label={ __wprm( 'Add equipment to this step' ) }
                            placeholder={ __wprm( 'Equipment' ) }
                            title={ __wprm( 'Equipment' ) }
                            empty={ __wprm( 'Add equipment to this recipe first.' ) }
                            items={ getEquipmentItems( props.allEquipment || [], equipment ) }
                            onChoose={ ( value ) => props.onChangeEquipment( [ ...equipment, value ] ) }
                            onClose={ closePicker }
                        />
                    }
                </span>
            }
        </div>
    );
};
export default FieldInstructionUses;
