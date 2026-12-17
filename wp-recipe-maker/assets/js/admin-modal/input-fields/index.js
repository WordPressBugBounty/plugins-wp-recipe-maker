import React, { Component, Fragment } from 'react';

import '../../../css/admin/modal/input-fields.scss';

import { __wprm } from 'Shared/Translations';
import DialogContents from '../general/DialogContents';
import { confirmDialog } from '../general/Dialog';
import { FormField, FormFailure, FormWarning, focusFirstField, focusAfterFailure } from '../general/DialogForm';

import FieldLabelContext from '../fields/FieldLabelContext';
import SelectMenuContext, { fixedDialogSelectMenu } from '../fields/SelectMenuContext';
import FieldText from '../fields/FieldText';
import FieldTextarea from '../fields/FieldTextarea';
import FieldAsyncCreatableSingle from '../fields/FieldAsyncCreatableSingle';
import FieldCheckbox from '../fields/FieldCheckbox';
import FieldDropdown from '../fields/FieldDropdown';

const fieldComponents = {
    text: FieldText,
    textarea: FieldTextarea,
    'async-creatable-single': FieldAsyncCreatableSingle,
    checkbox: FieldCheckbox,
    dropdown: FieldDropdown,
};

const fieldType = ( field ) => field.type && fieldComponents.hasOwnProperty( field.type ) ? field.type : 'text';

/**
 * A small form in the recipe editor's dialog frame, for one or a few values: the connector of an
 * ingredient unit, an ingredient's converted names, and several fields on the Manage page. Drawn
 * with the shared form parts (general/DialogForm.js, dialog-form.scss), as the other windows.
 *
 * args:
 * - header        The window's title.
 * - description   Optional text above the fields.
 * - warning       Optional note about what saving affects, like every recipe using a unit.
 * - fields        [ { label, type: 'text'|'textarea'|'dropdown'|'checkbox'|'async-creatable-single',
 *                     value, notice: string|( fields, index ) => string, placeholder,
 *                     required: true to keep Save off while the field is empty, ... } ]
 * - preview       Optional ( fields ) => string, or an array of lines for several, shown under the
 *                 fields as the result. A line is a string, or { text, muted: true } for a note.
 * - submitLabel   Optional text of the button, "Save" by default.
 * - insertCallback( { fields }, { onFailure } ) Called with the values on Save. It may return a
 *                 Promise: the window shows "Saving…" until it settles, closes when it resolves to
 *                 anything but false, and stays open with the failure otherwise. Pass onFailure
 *                 to the request (ApiWrapper's option) to have the failure shown with its details;
 *                 onFailure( failure, { field: index } ) also marks that field as the one to
 *                 change, like a name that is taken.
 *                 A callback that returns nothing closes the window right away, as before.
 */
export default class InputFields extends Component {
    static dialogFrame = true;

    constructor(props) {
        super(props);

        // Copies, so typing never changes the caller's field objects.
        const fields = ( props.args.fields || [] ).map( ( field ) => ( { ...field } ) );

        this.state = {
            fields,
            saving: false,
            // null: nothing failed. false: failed without details. Otherwise the failure.
            failure: null,
            // The index of the field the failure is about, or null.
            invalidField: null,
        };

        this.originalValues = this.comparableValues( fields );
        this.saved = false;
        this.saveButton = React.createRef();
        this.form = React.createRef();

        this.submit = this.submit.bind(this);
        this.allowCloseModal = this.allowCloseModal.bind(this);
    }

    componentDidMount() {
        // The first text field takes the focus, so typing can start right away.
        this.focusTimer = focusFirstField( () => this.form.current, 'input[type="text"], textarea' );
    }

    componentWillUnmount() {
        this.unmounted = true;
        clearTimeout( this.focusTimer );
    }

    /**
     * The values to compare for changes: spaces around a text are no change.
     *
     * @param {Array} fields
     * @return {string}
     */
    comparableValues( fields ) {
        return JSON.stringify( fields.map( ( field ) => 'string' === typeof field.value ? field.value.trim() : field.value ) );
    }

    changesMade() {
        return this.comparableValues( this.state.fields ) !== this.originalValues;
    }

    /**
     * Whether every field marked `required` holds something, like the name of a new term.
     *
     * @return {boolean}
     */
    requiredFilled() {
        const { canSubmit } = this.props.args;

        return this.state.fields.every( ( field ) => ! field.required || ( 'string' === typeof field.value ? '' !== field.value.trim() : !! field.value ) )
            && ( 'function' !== typeof canSubmit || !! canSubmit( this.state.fields ) );
    }

    /**
     * Whether leaving the page would lose something, for App.js's question before leaving.
     *
     * @return {boolean}
     */
    hasUnsavedChanges() {
        return ! this.saved && ( this.state.saving || this.changesMade() );
    }

    /**
     * Called by App.js before the window closes: never while saving, and only after asking when
     * typed values would be lost.
     *
     * @return {boolean|Promise<boolean>}
     */
    allowCloseModal() {
        if ( this.state.saving ) {
            return false;
        }

        if ( this.saved || ! this.changesMade() ) {
            return true;
        }

        return confirmDialog( { message: __wprm( 'Are you sure you want to close without saving changes?' ) } );
    }

    submit( event ) {
        if ( event ) {
            event.preventDefault();
        }

        if ( this.state.saving || ! this.changesMade() || ! this.requiredFilled() ) {
            return;
        }

        const callback = this.props.args.insertCallback;
        let failure = null;
        let invalidField = null;
        const onFailure = ( description, { field = null } = {} ) => {
            failure = description;
            invalidField = Number.isInteger( field ) ? field : null;
        };
        let result;

        try {
            result = 'function' === typeof callback ? callback( { fields: this.state.fields }, { onFailure } ) : true;
        } catch ( error ) {
            result = false;
        }

        if ( ! result || 'function' !== typeof result.then ) {
            if ( false === result ) {
                this.setState( { failure: failure || false, invalidField } );
                return;
            }

            this.close();
            return;
        }

        this.focusBeforeSave = document.activeElement;
        this.setState( { saving: true, failure: null, invalidField: null } );
        result.then( ( done ) => done, () => false ).then( ( done ) => {
            if ( this.unmounted ) {
                return;
            }

            if ( false === done ) {
                this.setState( { saving: false, failure: failure || false, invalidField }, () => this.restoreFocus() );
                return;
            }

            this.setState( { saving: false }, () => this.close() );
        } );
    }

    /**
     * After a failed save: to the field to change, or back to where the user was.
     */
    restoreFocus() {
        const before = this.focusBeforeSave;
        this.focusBeforeSave = null;

        focusAfterFailure( {
            container: this.form.current,
            field: null === this.state.invalidField ? '' : `${ this.state.invalidField }`,
            before,
            fallback: this.saveButton.current,
        } );
    }

    close() {
        this.saved = true;
        this.props.maybeCloseModal();
    }

    renderField( field, index ) {
        const type = fieldType( field );
        const FieldComponent = fieldComponents[ type ];
        const base = this.props.titleId || 'wprm-admin-modal-input-fields';
        const id = `${ base }-field-${ index }`;
        const labelId = `${ base }-label-${ index }`;
        const hasLabel = !! field.label;
        // A text field has an id for its label; the others are named by the label's id.
        const textual = 'text' === type || 'textarea' === type;
        const invalid = index === this.state.invalidField;

        // The window's own options stay out of the field's props.
        const { label, notice, required, ...fieldProps } = field;
        const fieldNotice = notice ? ( 'function' === typeof notice ? notice( this.state.fields, index ) : notice ) : '';

        const input = ( describedBy ) => (
            <FieldComponent
                { ...fieldProps }
                id={ textual ? id : undefined }
                data-field={ `${ index }` }
                aria-required={ required ? true : undefined }
                aria-describedby={ describedBy }
                aria-invalid={ invalid ? true : undefined }
                custom={ 'dropdown' === type && hasLabel ? { ...( fieldProps.custom || {} ), 'aria-labelledby': labelId } : fieldProps.custom }
                value={ field.value }
                onChange={ ( value ) => {
                    const fields = this.state.fields.map( ( current, i ) => i === index ? { ...current, value } : current );
                    this.setState( { fields, failure: null, invalidField: null } );
                }}
            />
        );

        if ( 'checkbox' === type ) {
            return (
                <div className="wprm-dialog-form-field wprm-dialog-form-field-checkbox" key={ index }>
                    <label className="wprm-dialog-form-check">
                        { input() }
                        { hasLabel && <span>{ label }</span> }
                    </label>
                    { fieldNotice && <p className="wprm-dialog-form-hint">{ fieldNotice }</p> }
                </div>
            );
        }

        return (
            <FormField
                key={ index }
                id={ id }
                labelId={ textual ? undefined : labelId }
                label={ label }
                hint={ fieldNotice }
                name={ type }
            >
                {
                    ( describedBy ) => (
                        <FieldLabelContext.Provider value={ hasLabel && ! textual ? labelId : null }>
                            { input( textual ? describedBy : undefined ) }
                        </FieldLabelContext.Provider>
                    )
                }
            </FormField>
        );
    }

    render() {
        const { args } = this.props;
        const formId = `${ this.props.titleId || 'wprm-admin-modal-input-fields' }-form`;
        let preview = 'function' === typeof args.preview ? args.preview( this.state.fields ) : '';
        if ( Array.isArray( preview ) ) {
            preview = preview.filter( Boolean );
        }
        const changesMade = this.changesMade();
        const { saving, failure } = this.state;

        return (
            <DialogContents
                titleId={ this.props.titleId }
                title={ args.header }
                onClose={ this.props.maybeCloseModal }
                busy={ saving }
                footer={
                    <Fragment>
                        <FormFailure invalid={ null } failure={ failure } onRetry={ () => this.submit() } />
                        <button
                            type="button"
                            className="button"
                            onClick={ this.props.maybeCloseModal }
                            disabled={ saving }
                        >
                            { __wprm( 'Cancel' ) }
                        </button>
                        <button
                            ref={ this.saveButton }
                            type="submit"
                            form={ formId }
                            className="button button-primary"
                            disabled={ ! changesMade || ! this.requiredFilled() || saving }
                        >
                            { saving ? __wprm( 'Saving…' ) : ( args.submitLabel || __wprm( 'Save' ) ) }
                        </button>
                    </Fragment>
                }
            >
                <SelectMenuContext.Provider value={ fixedDialogSelectMenu }>
                    <form
                        ref={ this.form }
                        id={ formId }
                        className="wprm-dialog-form"
                        onSubmit={ this.submit }
                        // Nothing changes while the values are being saved.
                        inert={ saving ? '' : undefined }
                    >
                        { args.description && <p className="wprm-dialog-form-intro">{ args.description }</p> }
                        { args.warning && <FormWarning>{ args.warning }</FormWarning> }
                        { this.state.fields.map( ( field, index ) => this.renderField( field, index ) ) }
                        {
                            preview && 0 < preview.length
                            &&
                            <div className="wprm-admin-modal-input-fields-preview">
                                <span className="wprm-admin-modal-input-fields-preview-label">{ __wprm( 'Preview' ) }</span>
                                <span className="wprm-admin-modal-input-fields-preview-text" aria-live="polite">
                                    {
                                        Array.isArray( preview )
                                        ? preview.map( ( line, index ) => (
                                            <span
                                                className={ `wprm-admin-modal-input-fields-preview-line${ line && line.muted ? ' wprm-admin-modal-input-fields-preview-note' : '' }` }
                                                key={ index }
                                            >
                                                { line && 'object' === typeof line ? line.text : line }
                                            </span>
                                        ) )
                                        : preview
                                    }
                                </span>
                            </div>
                        }
                    </form>
                </SelectMenuContext.Provider>
            </DialogContents>
        );
    }
}
