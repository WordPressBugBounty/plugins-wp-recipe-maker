import React, { useEffect, useRef, useState } from 'react';
import he from 'he';

import '../../../../css/admin/modal/recipe/split-ingredient.scss';

import Api from 'Shared/Api';
import Helpers from 'Shared/Helpers';
import Icon from 'Shared/Icon';
import { formatText } from 'Shared/placeholders';
import { formatQuantity, parseQuantity } from 'Shared/quantities';
import Tooltip from 'Shared/Tooltip';
import { __wprm } from 'Shared/Translations';

import EditorDialog from '../shell/EditorDialog';
import {
    getIngredientUnitCacheKey,
    loadIngredientUnitConnector,
} from '../ingredient-unit';
import { getIngredientShare } from '../association-labels';
import { getRest, getSplitUsage, roundPercentage } from './parts';

const plain = ( text ) => he.decode( Helpers.stripAdjustableShortcodes( Helpers.stripHtml( `${ text || '' }` ) ) ).trim();

// "66.7%" for a part's share.
const formatShare = ( percentage ) => `${ formatQuantity( Math.round( percentage * 10 ) / 10, 1 ) }%`;

const hasConvertedAmount = ( ingredient ) => !! ( ingredient.converted && ingredient.converted[2] && ingredient.converted[2].amount );

/**
 * A share of the ingredient as it reads on the site: its amount, and the unit and name in
 * their form for that amount.
 *
 * @param {Object}  ingredient Ingredient row.
 * @param {number}  percentage Share of the ingredient.
 * @param {boolean} converted  Of the amount in the second unit system.
 * @return {Object} { amount, unit, name }, without markup; amount is '' when there is none.
 */
const getShare = ( ingredient, percentage, converted = false ) => {
    const { amount, unit, name } = getIngredientShare( ingredient, Math.max( 0, percentage ), converted );
    return { amount, unit: plain( unit ), name: plain( name ) };
};

/**
 * Split an ingredient into parts, so different steps can each use their share of it. A part
 * is typed as an amount; the last part is what the others leave. An ingredient without an
 * amount is split in percentages. Parts are stored as percentages either way.
 *
 * @param {Object}   props
 * @param {Object}   props.ingredient   Ingredient row.
 * @param {Array}    props.instructions The recipe's instruction rows, to say where a part is used.
 * @param {Function} props.onSave       Called with the parts, [ { id, percentage } ], or [] to
 *                                      make it one ingredient again.
 * @param {Function} props.onClose      Close the dialog.
 */
const SplitIngredient = ( props ) => {
    const { ingredient } = props;
    const existing = Array.isArray( ingredient.splits ) && 2 <= ingredient.splits.length ? ingredient.splits : [];
    const whole = parseQuantity( ingredient.amount || '' );
    const hasAmount = !! whole && ! isNaN( whole ) && 0 < whole;
    const hasConversion = hasConvertedAmount( ingredient );

    // A new split starts as two halves. The last part's percentage is whatever is left.
    const [ parts, setParts ] = useState( () => ( existing.length
        ? existing.map( ( split ) => ( { id: split.id, percentage: roundPercentage( parseFloat( split.percentage ) || 0 ) } ) )
        : [ { id: 1, percentage: 50 }, { id: 2, percentage: 50 } ]
    ) );
    // What is being typed in a part's field, until the field is left.
    const [ typing, setTyping ] = useState( {} );
    const [ focusId, setFocusId ] = useState( null );
    const [ , setUnitData ] = useState( 0 );
    const fields = useRef( {} );
    const addButton = useRef( null );

    // The singular and plural of the units, for "1 tablespoon" next to "2 tablespoons".
    useEffect( () => {
        const units = [ ...new Set( [ ingredient.unit, hasConversion ? ingredient.converted[2].unit : '' ].filter( Boolean ) ) ];
        let mounted = true;

        if ( ! Api || ! Api.modal || 'function' !== typeof Api.modal.getIngredientUnitConnector || ! units.length ) {
            return undefined;
        }

        window.wprm_admin_modal_ingredient_unit_connectors = window.wprm_admin_modal_ingredient_unit_connectors || {};

        Promise.all( units.map( ( unit ) => (
            window.wprm_admin_modal_ingredient_unit_connectors.hasOwnProperty( getIngredientUnitCacheKey( unit ) )
                ? Promise.resolve()
                : loadIngredientUnitConnector( unit, ( requestUnit ) => Api.modal.getIngredientUnitConnector( requestUnit ) ).catch( () => {} )
        ) ) ).then( () => {
            if ( mounted ) {
                setUnitData( ( version ) => version + 1 );
            }
        } );

        return () => {
            mounted = false;
        };
    }, [] );

    // A part that was just added starts selected, ready to be typed over.
    useEffect( () => {
        const field = null !== focusId ? fields.current[ focusId ] : null;

        if ( field ) {
            field.focus();
            field.select();
            setFocusId( null );
        }
    }, [ focusId ] );

    const rest = getRest( parts );
    const lastIndex = parts.length - 1;
    const getPercentage = ( index ) => ( index === lastIndex ? rest : parts[ index ].percentage );

    // What a field shows for a part: its amount, or its percentage when there is no amount.
    const getFieldValue = ( part ) => {
        if ( typing.hasOwnProperty( part.id ) ) {
            return typing[ part.id ];
        }
        if ( '' === part.percentage ) {
            return '';
        }
        return hasAmount ? getShare( ingredient, part.percentage ).amount : formatQuantity( part.percentage, 2 );
    };

    // "2", "1 1/2" or "½" is an amount of the ingredient; "25%" a share of it.
    const toPercentage = ( text ) => {
        const value = text.trim();
        const number = parseQuantity( value.replace( '%', '' ) );

        if ( '' === value || false === number || isNaN( number ) ) {
            return '';
        }

        return roundPercentage( hasAmount && ! value.includes( '%' ) ? ( number / whole ) * 100 : number );
    };

    const changePart = ( id, text ) => {
        setTyping( ( current ) => ( { ...current, [ id ]: text } ) );
        setParts( ( current ) => current.map( ( part ) => ( part.id === id ? { ...part, percentage: toPercentage( text ) } : part ) ) );
    };

    const stopTyping = ( id ) => setTyping( ( current ) => {
        const { [ id ]: left, ...others } = current;
        return others;
    } );

    // The last part becomes one to type in, with half of what it had; the new part is the rest.
    const addPart = () => {
        const last = parts[ lastIndex ];

        setParts( [
            ...parts.slice( 0, -1 ),
            { ...last, percentage: 0 < rest ? roundPercentage( rest / 2 ) : '' },
            { id: Math.max( ...parts.map( ( part ) => parseInt( part.id ) || 0 ) ) + 1, percentage: 0 },
        ] );
        setFocusId( last.id );
    };

    // What a removed part had goes to the last one. Its button goes with it, so focus moves on.
    const removePart = ( id ) => {
        if ( addButton.current ) {
            addButton.current.focus();
        }
        setParts( parts.filter( ( part ) => part.id !== id ) );
        stopTyping( id );
    };

    const typed = parts.slice( 0, -1 );
    const wholeText = hasAmount ? plain( [ ingredient.amount, ingredient.unit ].filter( Boolean ).join( ' ' ) ) : '100%';
    let problem = '';

    if ( typed.some( ( part ) => '' === part.percentage || 0 >= part.percentage ) ) {
        problem = hasAmount ? __wprm( 'Give every part an amount.' ) : __wprm( 'Give every part a percentage.' );
    } else if ( 0 >= rest ) {
        problem = formatText( __wprm( 'The parts before the last one have to add up to less than %amount%.' ), { amount: wholeText } );
    }

    const save = () => {
        if ( problem ) {
            return;
        }

        const splits = parts.map( ( part, index ) => ( { id: part.id, percentage: getPercentage( index ) } ) );

        // Saved without a change, the recipe stays as it is.
        if ( JSON.stringify( splits ) !== JSON.stringify( existing.map( ( split ) => ( { id: split.id, percentage: roundPercentage( parseFloat( split.percentage ) || 0 ) } ) ) ) ) {
            props.onSave( splits );
        }
        props.onClose();
    };

    const usage = getSplitUsage( ingredient, props.instructions );

    return (
        <EditorDialog
            id="split-ingredient"
            className="wprm-split-ingredient"
            title={ __wprm( 'Split Ingredient' ) }
            initialFocus=".wprm-split-ingredient-field"
            onClose={ props.onClose }
            onSubmit={ save }
            footer={ <>
                {
                    0 < existing.length
                    &&
                    <button
                        type="button"
                        className="button-link wprm-split-ingredient-undo"
                        onClick={ () => {
                            props.onSave( [] );
                            props.onClose();
                        } }
                    >{ __wprm( 'Remove split' ) }</button>
                }
                <span className="wprm-recipe-editor-dialog-grow"></span>
                <button type="button" className="button button-compact" onClick={ props.onClose }>{ __wprm( 'Cancel' ) }</button>
                <button type="submit" className="button button-primary button-compact" disabled={ !! problem }>
                    { existing.length ? __wprm( 'Update split' ) : __wprm( 'Split Ingredient' ) }
                </button>
            </> }
        >
            <p className="wprm-split-ingredient-whole">{ plain( Helpers.getIngredientString( ingredient, false ) ) }</p>
            <p className="wprm-split-ingredient-intro">{ __wprm( 'Divide it into parts to use in different steps.' ) }</p>
            <ul className="wprm-split-ingredient-parts">
                {
                    parts.map( ( part, index ) => {
                        const isRest = index === lastIndex;
                        const percentage = getPercentage( index );
                        const share = getShare( ingredient, percentage || 0 );
                        const converted = hasConversion ? getShare( ingredient, percentage || 0, true ) : null;
                        const steps = usage[ part.id ] || [];
                        const label = formatText( __wprm( 'Part %number%' ), { number: index + 1 } );
                        // After the amount, or the percentage: the unit and the name.
                        const after = [ share.unit, share.name ].filter( Boolean ).join( ' ' );

                        return (
                            <li key={ part.id } className={ `wprm-split-ingredient-part${ isRest ? ' wprm-split-ingredient-part-rest' : '' }` }>
                                {
                                    isRest
                                    ?
                                    <span className="wprm-split-ingredient-amount wprm-split-ingredient-amount-rest">
                                        { hasAmount ? share.amount : formatQuantity( Math.max( 0, percentage ), 2 ) }
                                    </span>
                                    :
                                    <input
                                        type="text"
                                        inputMode="decimal"
                                        autoComplete="off"
                                        className="wprm-split-ingredient-amount wprm-split-ingredient-field"
                                        ref={ ( node ) => {
                                            fields.current[ part.id ] = node;
                                        } }
                                        aria-label={ label }
                                        aria-invalid={ !! problem && ( 0 >= rest || '' === part.percentage || 0 >= part.percentage ) ? 'true' : undefined }
                                        aria-describedby={ problem ? 'wprm-split-ingredient-problem' : undefined }
                                        value={ getFieldValue( part ) }
                                        onChange={ ( e ) => changePart( part.id, e.target.value ) }
                                        onBlur={ () => stopTyping( part.id ) }
                                    />
                                }
                                <span className="wprm-split-ingredient-name">
                                    <span className="wprm-split-ingredient-name-text">{ hasAmount ? after : `% ${ after }`.trim() }</span>
                                    {
                                        ( isRest || 0 < steps.length )
                                        &&
                                        <span className="wprm-split-ingredient-note">
                                            { isRest && <span className="wprm-split-ingredient-note-rest">{ __wprm( 'What is left' ) }</span> }
                                            {
                                                1 === steps.length
                                                &&
                                                <span className="wprm-split-ingredient-note-step">{ formatText( __wprm( 'Used in “%step%”' ), { step: steps[0] } ) }</span>
                                            }
                                            {
                                                1 < steps.length
                                                &&
                                                <span className="wprm-split-ingredient-note-step">{ formatText( __wprm( 'Used in %count% steps' ), { count: steps.length } ) }</span>
                                            }
                                        </span>
                                    }
                                </span>
                                {
                                    converted && converted.amount
                                    &&
                                    <span className="wprm-split-ingredient-converted">{ [ converted.amount, converted.unit ].filter( Boolean ).join( ' ' ) }</span>
                                }
                                { hasAmount && <span className="wprm-split-ingredient-share">{ formatShare( Math.max( 0, percentage || 0 ) ) }</span> }
                                {
                                    // Two parts is the least there can be: "Remove split" makes it one ingredient again.
                                    2 < parts.length
                                    &&
                                    <Tooltip content={ __wprm( 'Remove part' ) }>
                                        <button
                                            type="button"
                                            className="wprm-split-ingredient-remove"
                                            aria-label={ formatText( __wprm( 'Remove part %number%' ), { number: index + 1 } ) }
                                            onClick={ () => removePart( part.id ) }
                                        >
                                            <Icon type="trash" />
                                        </button>
                                    </Tooltip>
                                }
                            </li>
                        );
                    } )
                }
            </ul>
            <button type="button" ref={ addButton } className="button-link wprm-split-ingredient-add" onClick={ addPart }><span aria-hidden="true">+ </span>{ __wprm( 'Add part' ) }</button>
            {
                problem
                &&
                <p id="wprm-split-ingredient-problem" className="wprm-split-ingredient-problem" role="alert">{ problem }</p>
            }
        </EditorDialog>
    );
};

export default SplitIngredient;
