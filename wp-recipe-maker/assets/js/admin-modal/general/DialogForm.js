import React from 'react';

import { __wprm } from 'Shared/Translations';
import Icon from 'Shared/Icon';
import RequestFailureInline from 'Shared/RequestFailureInline';

/**
 * Small parts for a form in the dialog frame (App.js `dialogFrame`, general/DialogContents.js),
 * shared by the Manage windows (custom taxonomy, idea, custom field, Amazon product) and the
 * input-fields window.
 * Their look is in css/admin/modal/general/dialog-form.scss, loaded with the modal's App.js.
 */

/**
 * A labelled field: label above, the control, then a hint below that the control is described by.
 *
 * @param {Object}   props
 * @param {string}   props.id       The control's id, for the label to point at.
 * @param {string}   props.label    The label.
 * @param {string}   props.labelId  Optional: the label's own id instead, for a control that is
 *                                  named with aria-labelledby, like a dropdown without an id.
 * @param {*}        props.hint     Optional hint under the control.
 * @param {boolean}  props.hintIsError The hint says what is wrong, like a key that is taken.
 * @param {boolean}  props.wide     Take the full row in a two-column grid.
 * @param {string}   props.name     Optional modifier for the field's class.
 * @param {Function} props.children ( describedBy ) => the control.
 */
export const FormField = ( { id, label, labelId, hint, hintIsError, wide, name, children } ) => {
    const hintId = hint ? `${ id || labelId }-hint` : undefined;

    return (
        <div className={ `wprm-dialog-form-field${ name ? ` wprm-dialog-form-field-${ name }` : '' }${ wide ? ' wprm-dialog-form-field-wide' : '' }` }>
            {
                label
                && (
                    labelId
                    ? <div className="wprm-dialog-form-label" id={ labelId }>{ label }</div>
                    : <label className="wprm-dialog-form-label" htmlFor={ id }>{ label }</label>
                )
            }
            { children( hintId ) }
            { hint && <p className={ `wprm-dialog-form-hint${ hintIsError ? ' wprm-dialog-form-hint-error' : '' }` } id={ hintId }>{ hint }</p> }
        </div>
    );
};

/**
 * What saving affects, like every recipe that uses a unit: a quiet yellow note with an icon,
 * above the fields.
 *
 * @param {Object} props
 * @param {*}      props.children The note.
 */
export const FormWarning = ( { children } ) => (
    <p className="wprm-dialog-form-warning">
        <Icon type="warning" color="#996800" />
        <span>{ children }</span>
    </p>
);

/**
 * What stops a save, at the start of the footer: a field to change first (invalid), or a request
 * that failed, with its reason and Try again when it is known.
 *
 * @param {Object}      props
 * @param {Object|null} props.invalid { message, field } or null.
 * @param {*}           props.failure null: nothing failed. false: failed without details. Otherwise the failure.
 * @param {Function}    props.onRetry Try again.
 * @param {string}      props.lead    Text before the reason, with %reason%.
 * @param {string}      props.fallback Text without a reason.
 */
export const FormFailure = ( { invalid, failure, onRetry, lead, fallback } ) => {
    if ( ! invalid && null === failure ) {
        return null;
    }

    return (
        <span className="wprm-dialog-form-error">
            {
                invalid
                ? <strong role="alert">{ invalid.message }</strong>
                : (
                    failure
                    ? <RequestFailureInline as="span" failure={ failure } lead={ lead || __wprm( 'Couldn\'t save: %reason%' ) } onRetry={ onRetry } />
                    : <strong role="alert">{ fallback || __wprm( 'Couldn\'t save.' ) }</strong>
                )
            }
        </span>
    );
};

/**
 * Focus the first field of a window once it opened: react-modal focuses the window itself after
 * its content is drawn, so this runs a moment later. Returns the timer, to clear on unmount.
 *
 * @param {Function} getContainer Returns the form or body element.
 * @param {string}   selector     The fields to pick the first of.
 * @return {number}
 */
export const focusFirstField = ( getContainer, selector = 'input[type="text"], input[type="search"], textarea' ) => setTimeout( () => {
    const container = getContainer();
    const first = container ? container.querySelector( selector ) : null;

    if ( first && ! container.contains( document.activeElement ) ) {
        first.focus();
        if ( 'function' === typeof first.select && 'text' === first.type ) {
            first.select();
        }
    }
}, 0 );

/**
 * After a save that didn't go through: to the field to change, or back to where the user was
 * instead of the title the dialog focused while the form could not be used.
 *
 * @param {Object}  options
 * @param {Element} options.container The form.
 * @param {string}  options.field     data-field of the field with the problem, or nothing.
 * @param {Element} options.before    What had focus when saving started.
 * @param {Element} options.fallback  The Save button.
 */
export const focusAfterFailure = ( { container, field, before, fallback } ) => {
    const input = field && container ? container.querySelector( `[data-field="${ field }"]` ) : null;
    if ( input ) {
        input.focus();
        return;
    }

    const active = document.activeElement;
    // Where focus goes while the form can't be used: the page, the title or the dialog itself.
    const lost = ! active || active === document.body || 'H2' === active.tagName || 'dialog' === active.getAttribute( 'role' );

    if ( ! lost ) {
        return;
    }

    // A Try again button is replaced during the request: Save is the same action.
    const next = before && before.isConnected && ! before.disabled ? before : fallback;

    if ( next && ! next.disabled ) {
        next.focus();
    }
};

/**
 * A key as the site stores it (sanitize_key()): lowercase letters, numbers and underscores,
 * accents dropped and spaces as underscores.
 *
 * @param {string}  text      What was typed.
 * @param {boolean} keepDash  Keep dashes, as a URL slug may have them.
 * @return {string}
 */
export const toKey = ( text, keepDash = false ) => {
    let key = `${ text }`.toLowerCase();

    // Accents and other marks off their letters: "crème" is "creme".
    if ( 'function' === typeof key.normalize ) {
        key = key.normalize( 'NFD' ).replace( /[\u0300-\u036f]/g, '' );
    }

    return key
        .replace( keepDash ? /[^a-z0-9\s_-]/g : /[^a-z0-9\s_]/g, keepDash ? '' : ( char ) => ( '-' === char ? '_' : '' ) )
        .replace( /\s+/g, keepDash ? '-' : '_' )
        .replace( keepDash ? /-+/g : /_+/g, keepDash ? '-' : '_' );
};

/**
 * A key typed in itself, for a taxonomy: as toKey(), but a hyphen stays a hyphen, as the site's
 * sanitize_key() keeps it (older keys like "review-archive" have them). Spaces still become
 * underscores.
 *
 * @param {string} text What was typed.
 * @return {string}
 */
export const toKeyWithHyphens = ( text ) => {
    let key = `${ text }`.toLowerCase();

    if ( 'function' === typeof key.normalize ) {
        key = key.normalize( 'NFD' ).replace( /[\u0300-\u036f]/g, '' );
    }

    return key
        .replace( /[^a-z0-9\s_-]/g, '' )
        .replace( /\s+/g, '_' )
        .replace( /_+/g, '_' );
};

/**
 * A key made from a name while typing: the same, without a separator at its start or end.
 *
 * @param {string}  name     The name.
 * @param {boolean} keepDash As for toKey().
 * @return {string}
 */
export const keyFromName = ( name, keepDash = false ) => toKey( name.trim(), keepDash ).replace( keepDash ? /^-+|-+$/g : /^_+|_+$/g, '' );
