import React, { Fragment, useContext, useEffect, useId, useRef, useState } from 'react';

import { __wprm } from 'Shared/Translations';
import FieldLabelContext from '../../fields/FieldLabelContext';
import FieldText from '../../fields/FieldText';

/**
 * Whether the servings unit shows one field or its singular and plural, kept by the parent:
 * its "+ Singular form" link sits in the row of links under Servings (RecipeDetails), not
 * beside the unit.
 *
 * The two fields stay while focus is in them, so clearing the plural doesn't collapse them
 * while typing; leaving them with an empty plural goes back to one field, and so does undo.
 *
 * @param {Object}   recipe   Recipe: servings, servings_unit, servings_unit_plural.
 * @param {Function} onChange ( fields, historyKey, historyMode, historyBoundary ).
 * @return {Object} { group, forms, setFocused, toggle }: toggle is null, or the link's
 *                  { label, onClick } while there is a unit and only one field.
 */
export const useServingsUnitForms = ( recipe, onChange ) => {
    const group = useRef( null );
    const [ opened, setOpened ] = useState( false );
    const [ focused, setFocused ] = useState( false );
    const [ focusField, setFocusField ] = useState( null );

    const unit = recipe.servings_unit || '';
    const plural = recipe.servings_unit_plural || '';
    const forms = '' !== plural || ( opened && focused );

    // Shown because of a plural counts as opened, so clearing it while typing keeps both
    // fields. Closed for good once collapsed, so focusing the single field doesn't reopen it.
    useEffect( () => {
        if ( '' !== plural && ! opened ) {
            setOpened( true );
        } else if ( ! forms && opened ) {
            setOpened( false );
        }
    }, [ plural, forms, opened ] );

    useEffect( () => {
        if ( focusField && group.current ) {
            const input = group.current.querySelector( `input[name="${ focusField }"]` );
            if ( input ) {
                input.focus();
            }
            setFocusField( null );
        }
    }, [ focusField ] );

    // With 1 serving or less the unit typed so far is the singular, otherwise the plural.
    const servingsAmount = parseFloat( recipe.servings );
    const typedIsSingular = 0 < servingsAmount && servingsAmount <= 1;

    const showBothForms = () => {
        setOpened( true );
        setFocused( true );

        // With more than 1 serving the unit typed so far is the plural, so move it there.
        if ( typedIsSingular ) {
            setFocusField( 'servings-unit-plural' );
        } else {
            onChange( { servings_unit: '', servings_unit_plural: unit }, 'general:servings_unit_forms', 'immediate', true );
            setFocusField( 'servings-unit' );
        }
    };

    const toggle = '' !== unit && ! forms ? {
        label: typedIsSingular ? __wprm( 'Plural form' ) : __wprm( 'Singular form' ),
        onClick: showBothForms,
    } : null;

    return { group, forms, setFocused, toggle };
};

/**
 * The servings unit, with an optional plural: like ingredients, the singular up to 1
 * serving and the plural above 1. One field until the author asks for both, or the recipe
 * has a plural (useServingsUnitForms).
 *
 * @param {Object}   props
 * @param {Object}   props.recipe       Recipe: servings_unit, servings_unit_plural.
 * @param {boolean}  props.isHowto      Whether this is a how-to, which has a yield.
 * @param {Object}   props.unitForms    What useServingsUnitForms returned.
 * @param {Function} props.textHandlers ( key, historyKey ) => { onChange, onBlur }.
 */
const ServingsUnit = ( { recipe, isHowto, unitForms, textHandlers } ) => {
    const labelId = useContext( FieldLabelContext );
    const hintId = `wprm-recipe-details-servings-unit${ useId().replace( /:/g, '-' ) }`;
    const { group, forms, setFocused } = unitForms;

    const unit = recipe.servings_unit || '';
    const plural = recipe.servings_unit_plural || '';

    const form = ( name, hint, field ) => (
        <span className="wprm-admin-modal-field-servings-unit-form">
            { field }
            <span id={ `${ hintId }-${ name }` } className="wprm-admin-modal-field-servings-unit-form-label">{ hint }</span>
        </span>
    );

    return (
        <span
            ref={ group }
            className="wprm-recipe-details-servings-unit"
            onFocus={ () => setFocused( true ) }
            onBlur={ ( e ) => {
                if ( ! group.current || ! group.current.contains( e.relatedTarget ) ) {
                    setFocused( false );
                }
            } }
        >
            {
                forms
                ?
                <Fragment>
                    {
                        form( 'singular', __wprm( 'Singular (1 serving)' ), <FieldText
                            name="servings-unit"
                            aria-labelledby={ `${ labelId } ${ hintId }-singular` }
                            placeholder={ isHowto ? __wprm( 'candle' ) : __wprm( 'person' ) }
                            value={ unit }
                            { ...textHandlers( 'servings_unit', 'general:servings_unit' ) }
                        /> )
                    }
                    {
                        form( 'plural', __wprm( 'Plural (more than 1)' ), <FieldText
                            name="servings-unit-plural"
                            aria-labelledby={ `${ labelId } ${ hintId }-plural` }
                            placeholder={ isHowto ? __wprm( 'candles' ) : __wprm( 'people' ) }
                            value={ plural }
                            { ...textHandlers( 'servings_unit_plural', 'general:servings_unit_plural' ) }
                        /> )
                    }
                </Fragment>
                :
                <FieldText
                    name="servings-unit"
                    aria-label={ isHowto ? __wprm( 'Yield unit' ) : __wprm( 'Servings unit' ) }
                    placeholder={ isHowto ? __wprm( 'candles' ) : __wprm( 'people' ) }
                    value={ unit }
                    { ...textHandlers( 'servings_unit', 'general:servings_unit' ) }
                />
            }
        </span>
    );
};
export default ServingsUnit;
