import React, { createContext, Fragment, useContext, useId } from 'react';

import { __wprm } from 'Shared/Translations';

/**
 * Bulk Edit's step (bulk-edit/index.js): in 'choose' an action is picked (`picked`) and
 * opened with Next or Enter (`open`); 'options' shows only the chosen action's options, so
 * the choices are not drawn. Without it, as in Collected Emails, `value` is the choice.
 */
export const BulkEditStep = createContext( null );

// Actions that remove things come last, apart from the others.
const isDanger = ( option ) => 'delete' === option.value || 0 === `${ option.value }`.indexOf( 'delete-' );

// "Label (what it does not do)" is shown as the label with a quiet hint under it.
export const splitHint = ( label ) => {
    const match = `${ label }`.match( /^(.+?)\s+\(([^()]+)\)$/ );
    return match ? { label: match[1], hint: match[2] } : { label, hint: '' };
};

/**
 * The label and the quiet line under it: the option's own `hint`, or the part of an older
 * label in brackets.
 *
 * @param {Object} option { label, hint }.
 * @return {Object} { label, hint }.
 */
export const getLabelAndHint = ( option ) => option.hint ? { label: option.label, hint: option.hint } : splitHint( option.label );

/**
 * The actions of a Bulk Edit, in groups when they have a `group`.
 *
 * @param {Object}   props
 * @param {Array}    props.options  { value, label, hint, default, required, group, warning }.
 * @param {string}   props.value    The chosen action.
 * @param {Function} props.onSelect Called with the option.
 * @param {boolean}  props.disabled Nothing can be chosen.
 */
export default function ActionChoices( { options, value, onSelect, disabled } ) {
    const step = useContext( BulkEditStep );
    const name = useId();

    if ( step && 'options' === step.step ) {
        return null;
    }

    // In Bulk Edit the list is only the names; what an action does is shown in its step.
    const showHints = ! step;
    const current = step ? step.picked : value;
    const main = options.filter( ( option ) => ! isDanger( option ) );
    const danger = options.filter( isDanger );

    // Groups in the order of their first action.
    const groups = [];
    main.forEach( ( option ) => {
        const id = option.group || '';
        let group = groups.find( ( candidate ) => candidate.id === id );
        if ( ! group ) {
            group = { id, options: [] };
            groups.push( group );
        }
        group.options.push( option );
    } );
    if ( danger.length ) {
        groups.push( { id: '', danger: true, options: danger } );
    }

    const renderOption = ( option, isDangerous ) => {
        const { label, hint } = getLabelAndHint( option );
        const className = `wprm-admin-modal-bulk-edit-action${ isDangerous ? ' wprm-admin-modal-bulk-edit-action-danger' : '' }`;

        return (
            <label className={ className } key={ option.value }>
                <input
                    type="radio"
                    name={ name }
                    value={ option.value }
                    data-action={ option.value }
                    checked={ current === option.value }
                    onChange={ () => onSelect( option ) }
                    // Enter opens the picked action, like Next.
                    onKeyDown={ ( event ) => {
                        if ( 'Enter' === event.key && step && step.open ) {
                            event.preventDefault();
                            step.open( option );
                        }
                    } }
                />
                <span className="wprm-admin-modal-bulk-edit-action-text">
                    <span className="wprm-admin-modal-bulk-edit-action-label">{ label }</span>
                    { hint && showHints && <span className="wprm-admin-modal-bulk-edit-action-hint">{ hint }</span> }
                </span>
            </label>
        );
    };

    return (
        <fieldset className="wprm-admin-modal-bulk-edit-choices" disabled={ disabled }>
            <legend>{ __wprm( 'Select an action to perform:' ) }</legend>
            {
                groups.map( ( group, index ) => {
                    const headingId = group.id ? `${ name }-group-${ index }` : undefined;

                    return (
                        <Fragment key={ `${ group.id }-${ index }` }>
                            { group.id && <div className="wprm-admin-modal-bulk-edit-group" id={ headingId }>{ group.id }</div> }
                            <div
                                role="group"
                                className={ `wprm-admin-modal-bulk-edit-actions${ group.danger ? ' wprm-admin-modal-bulk-edit-actions-danger' : '' }` }
                                aria-labelledby={ headingId }
                            >
                                { group.options.map( ( option ) => renderOption( option, group.danger ) ) }
                            </div>
                        </Fragment>
                    );
                } )
            }
        </fieldset>
    );
}
