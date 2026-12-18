import React, { useContext, useEffect, useId, useRef, useState } from 'react';

import { __wprm } from 'Shared/Translations';

import FieldLabelContext from './FieldLabelContext';
import { EditSessionContext } from '../recipe/editing/flush';
import { formatTime, parseTime } from '../recipe/editing/time-text';

/**
 * The unit names a time is shown with.
 *
 * @return {Object} { day, days, hr, min }.
 */
export const getTimeLabels = () => ( {
    day: __wprm( 'day' ),
    days: __wprm( 'days' ),
    hr: __wprm( 'hr' ),
    min: __wprm( 'min' ),
} );

// Translated unit names are read too, next to the English ones.
export const getTimeWords = () => {
    const lower = ( ...texts ) => texts.map( ( text ) => `${ text }`.toLowerCase() );

    return {
        d: lower( __wprm( 'day' ), __wprm( 'days' ) ),
        h: lower( __wprm( 'hr' ), __wprm( 'hours' ) ),
        m: lower( __wprm( 'min' ), __wprm( 'minutes' ) ),
    };
};

/**
 * One time as free text (docs/plans/archive/20.0.0-recipe-modal.md, section 20, item 20). Anything
 * that reads as a time is accepted ("90", "1h30", "1:30", "2 days"); the reading shows under
 * the field while typing. Leaving the field or Enter saves it, as minutes, and the field then
 * shows the time the way the recipe card will. Text that isn't a time stays in the field with
 * a message and doesn't change the saved time.
 *
 * Typing 0 shows "0" on the card and an empty field hides the time: the `zero` flag follows
 * what is typed.
 *
 * @param {Object}   props
 * @param {Object}   props.value       { time: minutes, zero: whether 0 is shown }.
 * @param {Function} props.onChange    Called with ( { time, zero } ) when a time is saved.
 * @param {string}   props.placeholder Shown while empty.
 * @param {boolean}  props.auto        Marks the shown time as added up, not typed.
 */
const FieldTime = ( props ) => {
    const labelId = useContext( FieldLabelContext );
    const editSession = useContext( EditSessionContext );
    const hintId = `wprm-admin-modal-field-time-hint${ useId().replace( /:/g, '-' ) }`;

    const useDays = !! wprm_admin.settings.recipe_times_use_days;
    const format = ( minutes ) => formatTime( minutes, getTimeLabels(), useDays );
    const read = ( value ) => parseTime( value, getTimeWords() );

    const time = Math.max( 0, parseInt( props.value.time ) || 0 );
    const shown = 0 < time || props.value.zero ? format( time ) : '';

    // What is being typed, or text that wasn't a time; null while the field shows the saved time.
    const [ text, setText ] = useState( null );
    const [ invalid, setInvalid ] = useState( false );

    // Saves what was typed. Returns false when it isn't a time.
    const save = ( value ) => {
        if ( '' === value.trim() ) {
            if ( 0 !== time || props.value.zero ) {
                props.onChange( { time: 0, zero: false } );
            }
            return true;
        }

        const minutes = read( value );
        if ( null === minutes ) {
            return false;
        }

        if ( minutes !== time || ( 0 === minutes && ! props.value.zero ) ) {
            props.onChange( { time: minutes, zero: 0 === minutes } );
        }
        return true;
    };

    // Typed text counts as an unpublished edit, so saving the recipe saves the time first.
    const pending = useRef( null );
    const latest = useRef( null );
    latest.current = { text, save };
    const setPending = ( isPending ) => {
        if ( isPending && ! pending.current && editSession ) {
            pending.current = editSession.register( () => {
                pending.current = null;
                if ( null !== latest.current.text && latest.current.save( latest.current.text ) ) {
                    setText( null );
                }
            } );
        } else if ( ! isPending && pending.current ) {
            pending.current();
            pending.current = null;
        }
    };
    useEffect( () => () => setPending( false ), [] );

    const finish = ( value ) => {
        const saved = save( value );

        setPending( false );
        setInvalid( ! saved );
        if ( saved ) {
            setText( null );
        }
    };

    const reading = null !== text && '' !== text.trim() ? read( text ) : null;
    let hint = '';
    if ( invalid ) {
        hint = __wprm( 'Not a time. Try 1h 30 or 90.' );
    } else if ( null !== reading && format( reading ) !== text.trim() ) {
        hint = `= ${ format( reading ) }`;
    }

    return (
        <div className={ `wprm-admin-modal-field-time${ invalid ? ' wprm-admin-modal-field-time-invalid' : '' }${ props.auto && null === text && '' !== shown ? ' wprm-admin-modal-field-time-added-up' : '' }` }>
            <span className="wprm-admin-modal-field-time-input">
                <input
                    type="text"
                    autoComplete="off"
                    aria-labelledby={ labelId || undefined }
                    aria-describedby={ hint ? hintId : undefined }
                    aria-invalid={ invalid || undefined }
                    placeholder={ props.placeholder }
                    value={ null !== text ? text : shown }
                    onFocus={ ( e ) => {
                        // Ready to type over.
                        e.target.select();
                    } }
                    onChange={ ( e ) => {
                        setText( e.target.value );
                        setInvalid( false );
                        setPending( true );
                    } }
                    onBlur={ ( e ) => {
                        if ( null !== text ) {
                            finish( e.target.value );
                        }
                    } }
                    onKeyDown={ ( e ) => {
                        if ( 'Enter' === e.key && null !== text ) {
                            e.preventDefault();
                            finish( e.target.value );
                        }
                    } }
                />
                {
                    props.auto && null === text && '' !== shown
                    &&
                    <span className="wprm-admin-modal-field-time-auto">{ __wprm( 'auto' ) }</span>
                }
            </span>
            {
                hint
                &&
                <span id={ hintId } className="wprm-admin-modal-field-time-hint" role={ invalid ? 'alert' : undefined }>{ hint }</span>
            }
        </div>
    );
};
export default FieldTime;
