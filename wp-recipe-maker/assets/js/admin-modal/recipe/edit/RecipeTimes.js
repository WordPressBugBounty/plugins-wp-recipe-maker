import React, { useEffect, useId, useRef } from 'react';

import '../../../../css/admin/modal/recipe/fields/times.scss';

import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';
import FieldContainer from '../../fields/FieldContainer';
import FieldLabelContext from '../../fields/FieldLabelContext';
import FieldText from '../../fields/FieldText';
import FieldTime, { getTimeLabels } from '../../fields/FieldTime';
import { formatTime, getCustomTimes, getTimesSum, isEmptyCustomTime, nextCustomTimeUid, withFollowingTotal } from '../editing/time-text';

const EMPTY_CUSTOM_TIME = { label: '', time: 0, zero: false };

/**
 * Times: prep, cook, the custom times and the total in one row, one free-text field per time
 * (docs/plans/archive/20.0.0-recipe-modal.md, section 4.1 and section 20, items 20 and 21). The
 * `times` group id of the modal before 20.0.0 is this section's id again.
 *
 * A recipe can have several custom times, each with a label typed over where it stands. The
 * Custom time field shows one empty custom time when it's switched on and the recipe has none,
 * as before there could be more; once there is one, "+ Custom Time" adds another. Leaving that
 * empty one untouched changes nothing. Each custom time has an id in the editor (time-text.js),
 * so its fields keep what was typed in them when a custom time before them is removed.
 *
 * The total adds up by itself: while it equals the sum of the other times it follows them.
 * A total that was typed differs from the sum and is never changed, and an emptied total
 * stays empty; "Use sum" hands it back. No stored field says which of the two it is, so a
 * recipe saved with its own total, or without one, keeps it.
 *
 * @param {Object}   props
 * @param {Object}   props.recipe         Recipe.
 * @param {Object}   props.fields         Optional fields as resolved: { id: { visible, available } }.
 * @param {boolean}  props.autoTotal      Whether the total adds up by itself.
 * @param {Function} props.onRevealField  Show a When used field: ( id ).
 * @param {Function} props.onRecipeChange Change the recipe: ( fields, history options ).
 */
const RecipeTimes = ( props ) => {
    const { recipe } = props;
    const customNameId = `wprm-recipe-times-custom${ useId().replace( /:/g, '-' ) }`;
    const autoTotal = false !== props.autoTotal;
    const containerRef = useRef( null );
    const focusCustomTime = useRef( null );
    const placeholderUid = useRef( null );

    const onChange = ( fields, historyKey, historyMode = 'immediate', historyBoundary = true ) => {
        props.onRecipeChange( fields, { historyMode, historyBoundary, historyKey } );
    };

    const field = ( id ) => props.fields && props.fields[ id ] ? props.fields[ id ] : { visible: false, available: false };
    const custom = field( 'times.custom_time' );

    const isHowto = 'howto' === recipe.type;
    const sum = getTimesSum( recipe );
    const total = Math.max( 0, parseInt( recipe.total_time ) || 0 );
    const useDays = !! wprm_admin.settings.recipe_times_use_days;

    const customTimes = getCustomTimes( recipe );

    // A switched on Custom time field without custom times shows an empty one to type in. It gets
    // a new id each time it's shown, so it never takes over the fields of a removed custom time,
    // and keeps it when typing in it makes it a real one.
    if ( customTimes.length ) {
        placeholderUid.current = null;
    } else if ( null === placeholderUid.current ) {
        placeholderUid.current = nextCustomTimeUid();
    }
    const shownCustomTimes = custom.visible && ! customTimes.length ? [ { ...EMPTY_CUSTOM_TIME, uid: placeholderUid.current } ] : customTimes;

    // A custom time just added gets the cursor in its label.
    useEffect( () => {
        if ( null !== focusCustomTime.current && containerRef.current ) {
            const input = containerRef.current.querySelectorAll( '.wprm-admin-modal-field-container-custom-time input[name="custom-time-label"]' )[ focusCustomTime.current ];
            focusCustomTime.current = null;

            if ( input ) {
                input.focus();
            }
        }
    } );

    // A time is saved when its field is left, as one undo step. The total follows when it adds up.
    const timeHandlers = ( id ) => ( {
        value: { time: recipe[ `${ id }_time` ], zero: recipe[ `${ id }_time_zero` ] },
        onChange: ( { time, zero } ) => onChange( withFollowingTotal( recipe, { [ `${ id }_time` ]: time, [ `${ id }_time_zero` ]: zero }, autoTotal ), `times:${ id }_time` ),
    } );

    // Change the list of custom times. The shown empty custom time becomes a real one once it's changed.
    const changeCustomTimes = ( change, historyKey, historyMode, historyBoundary ) => {
        const list = change( shownCustomTimes.map( ( customTime ) => ( { ...customTime } ) ) );

        // Leaving the shown empty custom time as it was is no change.
        if ( ! customTimes.length && list.every( isEmptyCustomTime ) ) {
            return;
        }

        onChange( withFollowingTotal( recipe, { custom_times: list }, autoTotal ), historyKey, historyMode, historyBoundary );
    };

    const changeCustomTime = ( index, fields, historyKey, historyMode, historyBoundary ) => changeCustomTimes(
        ( list ) => list.map( ( customTime, i ) => i === index ? { ...customTime, ...fields } : customTime ),
        historyKey,
        historyMode,
        historyBoundary
    );

    const addCustomTime = () => {
        focusCustomTime.current = shownCustomTimes.length;
        changeCustomTimes( ( list ) => [ ...list, { ...EMPTY_CUSTOM_TIME, uid: nextCustomTimeUid() } ], 'times:custom_times:add' );
    };

    const removeCustomTime = ( index ) => {
        // The cursor stays in the Times row, on the custom time that takes its place.
        focusCustomTime.current = Math.max( 0, Math.min( index, shownCustomTimes.length - 2 ) );
        changeCustomTimes( ( list ) => list.filter( ( customTime, i ) => i !== index ), 'times:custom_times:remove' );
    };

    // A custom time's field is named by its label, or "Custom Time" without one.
    const customName = ( customTime ) => String( customTime.label || '' ).replace( /<[^>]*>/g, '' ).trim() || __wprm( 'Custom Time' );

    return (
        <div className={ `wprm-recipe-times${ custom.visible && 1 < shownCustomTimes.length ? ' wprm-recipe-times-wrap' : '' }` } ref={ containerRef }>
            <FieldContainer id="prep-time" label={ __wprm( 'Prep Time' ) } target="times.prep_time">
                <FieldTime id="prep" placeholder={ `15 ${ __wprm( 'min' ) }` } { ...timeHandlers( 'prep' ) } />
            </FieldContainer>
            <FieldContainer id="cook-time" label={ isHowto ? __wprm( 'Active Time' ) : __wprm( 'Cook Time' ) } target="times.cook_time">
                <FieldTime id="cook" placeholder={ `30 ${ __wprm( 'min' ) }` } { ...timeHandlers( 'cook' ) } />
            </FieldContainer>
            {
                custom.visible
                &&
                shownCustomTimes.map( ( customTime, index ) => {
                    const nameId = `${ customNameId }-${ index }`;
                    const isShownEmpty = ! customTimes.length;

                    return (
                        <div
                            key={ customTime.uid || `index-${ index }` }
                            className={ `wprm-admin-modal-field-container wprm-admin-modal-field-container-custom-time${ 0 < index ? ' wprm-admin-modal-field-container-custom-time-more' : '' }` }
                            data-wprm-target={ 0 === index ? 'times.custom_time' : undefined }
                        >
                            <div className={ `wprm-admin-modal-field-label${ isShownEmpty ? '' : ' wprm-recipe-times-custom-removable' }` }>
                                <FieldText
                                    name="custom-time-label"
                                    aria-label={ __wprm( 'Custom Time Label' ) }
                                    placeholder={ __wprm( 'Custom Time' ) }
                                    value={ customTime.label }
                                    onChange={ ( label ) => changeCustomTime( index, { label }, `times:custom_time_label:${ customTime.uid }`, 'debounced', false ) }
                                    onBlur={ ( label ) => changeCustomTime( index, { label }, `times:custom_time_label:${ customTime.uid }`, 'debounced', true ) }
                                />
                                <svg
                                    className="wprm-recipe-times-custom-edit-icon"
                                    viewBox="0 0 16 16"
                                    width="12"
                                    height="12"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.5"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    aria-hidden="true"
                                    focusable="false"
                                >
                                    <path d="M11.2 2.4l2.4 2.4-7.8 7.8-3.2.8.8-3.2z" />
                                </svg>
                                {
                                    ! isShownEmpty
                                    &&
                                    <button
                                        type="button"
                                        className="wprm-recipe-times-custom-remove"
                                        aria-label={ formatText( __wprm( 'Remove %item%' ), { item: customName( customTime ) } ) }
                                        title={ formatText( __wprm( 'Remove %item%' ), { item: customName( customTime ) } ) }
                                        onClick={ () => removeCustomTime( index ) }
                                    >
                                        <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true" focusable="false">
                                            <path d="M4 4l8 8M12 4l-8 8" />
                                        </svg>
                                    </button>
                                }
                                <span id={ nameId } className="screen-reader-text">{ customName( customTime ) }</span>
                            </div>
                            <div className="wprm-admin-modal-field">
                                <FieldLabelContext.Provider value={ nameId }>
                                    <FieldTime
                                        id="custom"
                                        value={ { time: customTime.time, zero: customTime.zero } }
                                        onChange={ ( { time, zero } ) => changeCustomTime( index, { time, zero }, `times:custom_time:${ customTime.uid }` ) }
                                    />
                                </FieldLabelContext.Provider>
                            </div>
                        </div>
                    );
                } )
            }
            <span className="wprm-recipe-times-equals" aria-hidden="true">=</span>
            <FieldContainer id="total-time" label={ __wprm( 'Total Time' ) } target="times.total_time">
                <FieldTime
                    id="total"
                    placeholder={ autoTotal && 0 === sum ? __wprm( 'Adds up by itself' ) : '' }
                    auto={ autoTotal && total === sum }
                    value={ { time: recipe.total_time, zero: false } }
                    onChange={ ( { time } ) => onChange( { total_time: time }, 'times:total_time' ) }
                />
                {
                    total !== sum && 0 < sum
                    &&
                    <span className="wprm-recipe-times-sum">
                        { formatText( __wprm( 'Sum is %time%' ), { time: formatTime( sum, getTimeLabels(), useDays ) } ) }
                        <span aria-hidden="true"> · </span>
                        <button
                            type="button"
                            className="button-link"
                            onClick={ () => onChange( { total_time: sum }, 'times:use_sum' ) }
                        >{ __wprm( 'Use sum' ) }</button>
                    </span>
                }
            </FieldContainer>
            {
                custom.available && ! custom.visible
                &&
                <div className="wprm-recipe-details-optional">
                    <button
                        type="button"
                        className="button-link"
                        onClick={ () => props.onRevealField( 'times.custom_time' ) }
                    >+ { __wprm( 'Custom Time' ) }</button>
                </div>
            }
            {
                // Another custom time, once there is one.
                custom.visible && 0 < customTimes.length
                &&
                <div className="wprm-recipe-details-optional wprm-recipe-times-custom-add">
                    <button
                        type="button"
                        className="button-link"
                        onClick={ addCustomTime }
                    >+ { __wprm( 'Custom Time' ) }</button>
                </div>
            }
        </div>
    );
};
export default RecipeTimes;
