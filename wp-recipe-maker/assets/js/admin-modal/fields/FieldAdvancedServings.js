import React, { Fragment, useContext, useEffect, useId, useRef } from 'react';

import { __wprm } from 'Shared/Translations';
import { UPGRADE_URL } from '../recipe/registry/upgrades';

import FieldDropdown from './FieldDropdown';
import FieldLabelContext from './FieldLabelContext';
import FieldText from './FieldText';

/**
 * Advanced servings: scale the recipe by baking pan size, shown once added ("+ Baking pan"
 * under Servings, RecipeDetails, which also gives the label and help). The pan on one line:
 * shape, the sizes with their names under them like the servings unit forms, then the unit
 * for all of them, and a "Remove baking pan" link under it.
 *
 * @param {Object}   props
 * @param {Function} props.onRemove         Turn the pan off; its values are kept.
 * @param {Object}   props.servings         Pan: shape, unit, diameter, width, length, height.
 * @param {Function} props.onChangeServings ( servings, changeOptions ).
 * @param {boolean}  props.mentionUpgrade   Whether to say that Premium is needed, on Free.
 * @param {Object}   props.focusOnChange    Ref set to 'open' when the pan was just added: its
 *                                          first size gets focus.
 */
const FieldAdvancedServings = (props) => {
    const labelId = useContext( FieldLabelContext );
    const sizeLabelId = `wprm-admin-modal-field-advanced-servings${ useId().replace( /:/g, '-' ) }`;
    const pan = useRef( null );
    const localFocus = useRef( null );
    const focusOnChange = props.focusOnChange || localFocus;

    // Whether a size was typed in since it got focus: leaving it untouched changes nothing.
    const edited = useRef( false );

    const servings = {
        shape: 'round',
        unit: 'inch',
        diameter: 0,
        width: 0,
        length: 0,
        height: 0,
        ...props.servings,
    }

    useEffect( () => {
        if ( 'open' !== focusOnChange.current ) {
            return;
        }
        focusOnChange.current = null;

        const element = pan.current && pan.current.querySelector( 'input[type="number"]' );
        if ( element ) {
            element.focus();
        }
    }, [] );

    const changeImmediate = ( fields ) => {
        props.onChangeServings( {
            ...servings,
            ...fields,
        }, {
            historyMode: 'immediate',
            historyBoundary: true,
        } );
    };

    // Debounced while typing, closed as one undo step when leaving the field. Its name
    // shows under it, like Singular and Plural under the servings unit, and names it.
    const numberField = ( key, label ) => (
        <span className="wprm-admin-modal-field-advanced-servings-size">
            <FieldText
                placeholder={ 'height' === key ? '' : ( 'length' === key ? '13' : '9' ) }
                type="number"
                min="0"
                step="any"
                aria-labelledby={ `${ sizeLabelId }-${ key }` }
                value={ 0 != servings[ key ] ? servings[ key ] : '' }
                onChange={ (value) => {
                    edited.current = true;
                    props.onChangeServings( {
                        ...servings,
                        [ key ]: value,
                    } );
                }}
                onBlur={ (value) => {
                    if ( ! edited.current ) {
                        return;
                    }
                    edited.current = false;
                    props.onChangeServings( {
                        ...servings,
                        [ key ]: value,
                    }, {
                        historyBoundary: true,
                    } );
                }}
            />
            <span id={ `${ sizeLabelId }-${ key }` } className="wprm-admin-modal-field-advanced-servings-size-label">{ label }</span>
        </span>
    );

    // Free: Premium shows the pan to visitors. Here when a recipe has a pan already, after
    // a downgrade for example.
    let freeNote = null;
    if ( ! wprm_admin.addons.premium ) {
        const kept = __wprm( 'Your saved dimensions are kept here, but won’t show on the site.' );
        if ( false !== props.mentionUpgrade ) {
            const [ before, after = '' ] = __wprm( 'Scaling by baking pan size needs %premium%.' ).split( '%premium%' );
            freeNote = <Fragment>{ before }<a href={ UPGRADE_URL } target="_blank" rel="noopener noreferrer">WP Recipe Maker Premium</a>{ after } { kept }</Fragment>;
        } else {
            // Switched off in Editor preferences: only what happens to the values.
            freeNote = __wprm( 'Your saved dimensions are kept here, but pan scaling isn’t active on this site.' );
        }
    }

    return (
        <div className="wprm-admin-modal-field-advanced-servings">
            <div
                className="wprm-admin-modal-field-advanced-servings-pan"
                ref={ pan }
                role="group"
                aria-labelledby={ labelId || undefined }
            >
                <FieldDropdown
                    options={ [{ value: 'round', label: __wprm( 'Round' ) }, { value: 'rectangle', label: __wprm( 'Rectangle' ) } ] }
                    value={ servings.shape }
                    onChange={ (shape) => changeImmediate( { shape } ) }
                    width={ 140 }
                    custom={ { 'aria-label': __wprm( 'Shape' ) } }
                />
                {
                    'round' === servings.shape
                    ?
                    numberField( 'diameter', __wprm( 'Diameter' ) )
                    :
                    <span className="wprm-admin-modal-field-advanced-servings-sizes">
                        { numberField( 'width', __wprm( 'Width' ) ) }
                        <span className="wprm-admin-modal-field-advanced-servings-times" aria-hidden="true">&times;</span>
                        { numberField( 'length', __wprm( 'Length' ) ) }
                    </span>
                }
                { numberField( 'height', __wprm( 'Height' ) ) }
                <FieldDropdown
                    options={ [{ value: 'inch', label: __wprm( 'inch' ) }, { value: 'cm', label: __wprm( 'cm' ) } ] }
                    value={ servings.unit }
                    onChange={ (unit) => changeImmediate( { unit } ) }
                    width={ 95 }
                    custom={ { 'aria-label': __wprm( 'Unit' ) } }
                />
            </div>
            { /* Under the line, like "Remove Video" under the video. Turns it off and keeps the values. */ }
            <button
                type="button"
                className="button-link wprm-admin-modal-field-advanced-servings-remove"
                onClick={ props.onRemove }
            >{ __wprm( 'Remove baking pan' ) }</button>
            {
                freeNote
                &&
                <p className="wprm-admin-modal-field-advanced-servings-premium" role="note">{ freeNote }</p>
            }
        </div>
    );
}
export default FieldAdvancedServings;
