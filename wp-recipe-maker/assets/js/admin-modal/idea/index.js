import React, { Component, Fragment } from 'react';

import '../../../css/admin/modal/idea.scss';

import Api from 'Shared/Api';
import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';
import { ideaStatusOptions, ideaTypeOptions } from 'Shared/Ideas';

import DialogContents from '../general/DialogContents';
import { confirmDialog } from '../general/Dialog';
import { FormFailure, focusFirstField, focusAfterFailure } from '../general/DialogForm';
import FieldLabelContext from '../fields/FieldLabelContext';
import SelectMenuContext, { fixedDialogSelectMenu } from '../fields/SelectMenuContext';
import FieldDropdown from '../fields/FieldDropdown';
import FieldRichText from '../fields/FieldRichText';
import FieldNotes from '../fields/FieldNotes';
import { FieldToolbarContext } from '../general/Toolbar';
import { createEditSession, EditSessionContext } from '../recipe/editing/flush';
import { SlashCommandsContext } from '../recipe/writing/SlashContext';
import { getBuiltInCommands } from '../recipe/registry/commands';

const copy = ( value ) => JSON.parse( JSON.stringify( value ) );

// The "/" commands an idea's Notes offer: lists, an image and an HTML block. That is also how the image picker
// is reached by keyboard. Not what belongs to a recipe, like tips, timers or ingredients.
const IDEA_NOTES_COMMANDS = [ 'bulleted-list', 'numbered-list', 'notes-image', 'notes-html' ];

/**
 * The "/" menu of the Idea window's Notes (fields/FieldRichText/useSlashMenu.js), as the
 * recipe editor's shell provides it for its fields.
 */
const ideaNotesSlashCommands = {
    getRunContext: () => ( {} ),
    getCommands: ( context ) => getBuiltInCommands()
        .filter( ( command ) => IDEA_NOTES_COMMANDS.includes( command.id ) && 'notes' === context.field )
        .filter( ( command ) => ! command.when || command.when( context ) )
        .map( ( command ) => ( { ...command, state: 'on', toolLabel: '' } ) ),
    turnOnTool: () => {},
};

/**
 * The fields of an idea that the window edits, to tell whether something changed: the rest, like
 * its dates, comes and goes with the answers of the site.
 *
 * @param {Object} idea The idea.
 * @return {string}
 */
const editedFields = ( idea ) => JSON.stringify( [ idea.name || '', idea.type || '', idea.status || '', idea.summary || '', idea.notes || '' ] );

/**
 * When the AI assistant suggested an idea, as a date for this user's language.
 *
 * @param {string} gmt 'Y-m-d H:i:s' in GMT, as the site stores it.
 * @return {string}
 */
const suggestedOn = ( gmt ) => {
    const date = gmt ? new Date( `${ gmt.replace( ' ', 'T' ) }Z` ) : null;

    if ( ! date || isNaN( date.getTime() ) ) {
        return '';
    }

    try {
        return date.toLocaleDateString( undefined, { year: 'numeric', month: 'long', day: 'numeric' } );
    } catch ( e ) {
        return date.toLocaleDateString();
    }
};

/**
 * A recipe idea (Manage > Recipes > Ideas), in the recipe editor's dialog frame: one typed in,
 * or suggested by the AI assistant. The name is what it needs; the rest can come later.
 *
 * args:
 * - idea          The idea to edit, as the Manage page lists it. Without it, a new one.
 * - saveCallback( idea ) Called after every save, with the idea as the site saved it: after
 *                 Save (the window stays open) and before Save and close closes it.
 */
export default class Idea extends Component {
    static dialogFrame = { size: 'wide' };

    constructor(props) {
        super(props);

        const editing = props.args.hasOwnProperty( 'idea' ) && !! props.args.idea;
        const idea = copy( editing ? props.args.idea : wprm_admin_modal.idea );

        this.state = {
            editing,
            idea,
            original: editedFields( idea ),
            // The name in the title: the idea's as it was opened or last saved.
            savedName: editing && idea.name ? `${ idea.name }`.trim() : '',
            // Saved in this window and kept open (Save): the main button closes once nothing changed.
            savedHere: false,
            // Said in the footer for a moment after Save.
            justSaved: false,
            // false or 'stay' / 'close': which button is saving.
            saving: false,
            // null: nothing failed. false: failed without details. Otherwise the failure.
            failure: null,
            // { message, field } for what has to be changed before saving.
            invalid: null,
            // Summary or Notes has an edit it hasn't passed on yet (see flushEdits()).
            pendingEdits: false,
            // Notes shown as HTML ("Edit as HTML" under the toolbar's "⋯") instead of in the editor.
            notesHtml: false,
        };

        this.notesSource = React.createRef();

        // Summary and Notes publish their text 500 ms after the last key or on blur: until then
        // the edit is only in the field. The fields register it here, so the window counts it as a
        // change and can publish it before saving or closing (recipe/editing/flush.js).
        this.pendingEdits = false;
        this.editSession = createEditSession( {
            onPendingChange: ( pending ) => {
                this.pendingEdits = pending;
                if ( ! this.unmounted ) {
                    this.setState( { pendingEdits: pending } );
                }
            },
        } );

        this.saved = false;
        this.form = React.createRef();
        this.saveButton = React.createRef();
        this.closeButton = React.createRef();

        this.submit = this.submit.bind( this );
        this.allowCloseModal = this.allowCloseModal.bind( this );
    }

    componentDidMount() {
        this.focusTimer = focusFirstField( () => this.form.current, 'input[data-field="name"]' );
    }

    componentWillUnmount() {
        this.unmounted = true;
        clearTimeout( this.focusTimer );
        clearTimeout( this.savedTimer );
    }

    change( fields ) {
        this.setState( ( state ) => ( {
            idea: { ...state.idea, ...fields },
            failure: null,
            justSaved: false,
            invalid: state.invalid && Object.keys( fields ).includes( state.invalid.field ) ? null : state.invalid,
        } ) );
    }

    /**
     * Show Notes as HTML, or back in the editor. A block source still open with changes goes
     * in first, so the HTML shows it.
     *
     * @param {boolean} html
     */
    showNotesHtml( html ) {
        this.flushEdits( () => this.setState( { notesHtml: html }, () => {
            const source = this.notesSource.current;
            if ( html && source ) {
                source.focus();
            }
        } ) );
    }

    changesMade() {
        return editedFields( this.state.idea ) !== this.state.original;
    }

    /**
     * Whether Summary or Notes holds an edit it hasn't passed on yet, or text that is still
     * being composed (IME). Read from the session right away, not from state.
     *
     * @return {boolean}
     */
    hasPendingEdits() {
        return this.pendingEdits || this.editSession.isComposing();
    }

    /**
     * Pass the fields' pending edits on to the idea, then call back once the idea has them.
     *
     * Always after a state update, also when nothing is registered as pending: a field can
     * have published just before without its update being applied yet.
     *
     * @param {Function} callback
     */
    flushEdits( callback ) {
        // Saving and closing are where a Notes block source still open with changes goes in.
        this.editSession.flush( { commitDrafts: true } );
        // The fields' onChange queued their updates; this callback runs after them.
        this.setState( {}, callback );
    }

    /**
     * Whether leaving the page would lose something, for App.js's question before leaving.
     * Counts an edit still waiting in Summary's or Notes' debounce: the page goes before it
     * would be passed on.
     *
     * @return {boolean}
     */
    hasUnsavedChanges() {
        return ! this.saved && ( !! this.state.saving || this.changesMade() || this.hasPendingEdits() );
    }

    /**
     * Called by App.js before the window closes: never while saving, and only after asking when
     * changes would be lost.
     *
     * @return {boolean|Promise<boolean>}
     */
    allowCloseModal() {
        if ( this.state.saving ) {
            return false;
        }

        if ( this.saved ) {
            return true;
        }

        // An edit typed just before closing can still be in Summary or Notes: pass it on
        // first, so it counts (and an edit typed back to what was saved doesn't).
        return new Promise( ( resolve ) => this.flushEdits( () => {
            if ( this.saved || ( ! this.changesMade() && ! this.editSession.isComposing() ) ) {
                resolve( true );
                return;
            }

            resolve( confirmDialog( { message: __wprm( 'Are you sure you want to close without saving changes?' ) } ) );
        } ) );
    }

    /**
     * The form's submit (Enter, Save and close): save, then close.
     *
     * @param {Event} event
     */
    submit( event ) {
        if ( event ) {
            event.preventDefault();
        }

        this.flushEdits( () => {
            // Nothing left to save after a Save: the main button is Close then.
            if ( ! this.state.saving && ! this.changesMade() && this.state.savedHere ) {
                this.props.maybeCloseModal();
                return;
            }

            this.save( true, true );
        } );
    }

    /**
     * Save the idea.
     *
     * @param {boolean} close   Close the window after saving (Save and close), or stay (Save).
     * @param {boolean} flushed The fields' pending edits were passed on already.
     */
    save( close, flushed = false ) {
        // What is saved includes an edit still pending in Summary or Notes.
        if ( ! flushed ) {
            this.flushEdits( () => this.save( close, true ) );
            return;
        }

        if ( this.state.saving || ! this.changesMade() ) {
            return;
        }

        if ( ! this.state.idea.name || ! this.state.idea.name.trim() ) {
            const invalid = { message: __wprm( 'Give the idea a name first.' ), field: 'name' };
            this.setState( { invalid, failure: null, justSaved: false }, () => focusAfterFailure( { container: this.form.current, field: 'name' } ) );
            return;
        }

        const idea = { ...this.state.idea, name: this.state.idea.name.trim() };
        let failure = false;

        this.focusBeforeSave = document.activeElement;
        this.lastSave = close;
        this.setState( { saving: close ? 'close' : 'stay', failure: null, invalid: null, justSaved: false } );

        Api.idea.save( idea, { onFailure: ( description ) => { failure = description; } } ).then( ( data ) => {
            if ( this.unmounted ) {
                return;
            }

            if ( ! data || ! data.idea ) {
                this.setState( { saving: false, failure: failure || false }, () => focusAfterFailure( { container: this.form.current, before: this.focusBeforeSave, fallback: close ? this.closeButton.current : this.saveButton.current } ) );
                return;
            }

            const saved = copy( data.idea );

            if ( 'function' === typeof this.props.args.saveCallback ) {
                this.props.args.saveCallback( copy( saved ) );
            }

            if ( close ) {
                this.saved = true;
                this.setState( { saving: false }, () => this.props.maybeCloseModal() );
                return;
            }

            // Stay open: what the site saved is the new starting point, with its id, so the next
            // save updates this idea instead of making another one. (The form can't change while saving.)
            this.setState( ( state ) => ( {
                idea: saved,
                original: editedFields( saved ),
                editing: true,
                savedName: saved.name ? `${ saved.name }`.trim() : state.savedName,
                savedHere: true,
                justSaved: true,
                saving: false,
            } ), () => {
                // Save is off now that nothing changed: on to the main button, which closes.
                if ( this.closeButton.current && ( ! document.activeElement || document.activeElement === document.body || document.activeElement.disabled || 'H2' === document.activeElement.tagName || 'dialog' === document.activeElement.getAttribute( 'role' ) ) ) {
                    this.closeButton.current.focus();
                }
                clearTimeout( this.savedTimer );
                this.savedTimer = setTimeout( () => {
                    if ( ! this.unmounted ) {
                        this.setState( { justSaved: false } );
                    }
                }, 4000 );
            } );
        } );
    }

    render() {
        const { idea, editing, saving, failure, invalid, savedName, savedHere, justSaved, notesHtml } = this.state;
        const id = this.props.titleId || 'wprm-admin-modal-idea';
        const title = editing ? ( savedName ? formatText( __wprm( 'Edit “%name%”' ), { name: savedName } ) : __wprm( 'Edit idea' ) ) : __wprm( 'New idea' );
        // An edit still pending in Summary or Notes counts, so Save is on while typing.
        const changed = this.changesMade() || this.state.pendingEdits;
        // After a Save with nothing new to save, the main button closes the window.
        const closeOnly = savedHere && ! changed && ! saving;

        // Where an idea from the AI assistant came from.
        let aiNote = '';
        if ( 'ai' === idea.source ) {
            const date = suggestedOn( idea.ai_generated_at );
            aiNote = date ? formatText( __wprm( 'Suggested by the AI assistant on %date%.' ), { date } ) : __wprm( 'Suggested by the AI assistant.' );
            if ( idea.ai_prompt_summary ) {
                aiNote = `${ aiNote } ${ formatText( __wprm( 'You asked for: %request%' ), { request: idea.ai_prompt_summary } ) }`;
            }
        }

        return (
            <DialogContents
                titleId={ this.props.titleId }
                title={ title }
                onClose={ this.props.maybeCloseModal }
                busy={ !! saving }
                footer={
                    <Fragment>
                        <FormFailure invalid={ invalid } failure={ failure } onRetry={ () => this.save( this.lastSave ) } />
                        { justSaved && ! invalid && null === failure && <span className="wprm-dialog-form-status" role="status">{ __wprm( 'Saved.' ) }</span> }
                        {
                            ! closeOnly
                            &&
                            <button type="button" className="button" onClick={ this.props.maybeCloseModal } disabled={ !! saving }>
                                { __wprm( 'Cancel' ) }
                            </button>
                        }
                        <button
                            ref={ this.saveButton }
                            type="button"
                            className="button"
                            onClick={ () => this.save( false ) }
                            disabled={ ! changed || !! saving }
                        >
                            { 'stay' === saving ? __wprm( 'Saving…' ) : __wprm( 'Save' ) }
                        </button>
                        <button
                            ref={ this.closeButton }
                            type="submit"
                            form={ `${ id }-form` }
                            className="button button-primary"
                            disabled={ closeOnly ? false : ( ! changed || !! saving ) }
                        >
                            { 'close' === saving ? __wprm( 'Saving…' ) : ( closeOnly ? __wprm( 'Close' ) : __wprm( 'Save and close' ) ) }
                        </button>
                    </Fragment>
                }
            >
                <EditSessionContext.Provider value={ this.editSession }>
                    <SelectMenuContext.Provider value={ fixedDialogSelectMenu }>
                        { /* Summary's and Notes' text toolbars show at the field, in their compact form. */ }
                        <FieldToolbarContext.Provider value={ true }>
                            <form
                                ref={ this.form }
                                id={ `${ id }-form` }
                                className="wprm-dialog-form wprm-admin-modal-idea-form"
                                onSubmit={ this.submit }
                                noValidate
                                // Nothing changes while the idea is being saved.
                                inert={ saving ? '' : undefined }
                            >
                                { aiNote && <p className="wprm-dialog-form-note">{ aiNote }</p> }
                                <div className="wprm-dialog-form-fields wprm-admin-modal-idea-fields">
                                    <div className="wprm-dialog-form-field wprm-dialog-form-field-wide wprm-admin-modal-idea-name">
                                        <label className="wprm-dialog-form-label" htmlFor={ `${ id }-name` }>{ __wprm( 'Name' ) }</label>
                                        <input
                                            id={ `${ id }-name` }
                                            data-field="name"
                                            type="text"
                                            placeholder={ __wprm( 'Like “Lemon ricotta pancakes”' ) }
                                            aria-invalid={ invalid && 'name' === invalid.field ? true : undefined }
                                            value={ idea.name || '' }
                                            onChange={ ( event ) => this.change( { name: event.target.value } ) }
                                        />
                                    </div>
                                    {
                                        [
                                            { field: 'type', label: __wprm( 'Type' ), options: ideaTypeOptions },
                                            { field: 'status', label: __wprm( 'Status' ), options: ideaStatusOptions },
                                        ].map( ( { field, label, options } ) => (
                                            <div className={ `wprm-dialog-form-field wprm-admin-modal-idea-${ field }` } key={ field }>
                                                <div className="wprm-dialog-form-label" id={ `${ id }-${ field }-label` }>{ label }</div>
                                                <FieldDropdown
                                                    options={ options }
                                                    value={ idea[ field ] }
                                                    custom={ { 'aria-labelledby': `${ id }-${ field }-label`, inputId: `${ id }-${ field }` } }
                                                    onChange={ ( value ) => this.change( { [ field ]: value } ) }
                                                />
                                            </div>
                                        ) )
                                    }
                                    <div className="wprm-dialog-form-field wprm-dialog-form-field-wide wprm-admin-modal-idea-summary">
                                        <div className="wprm-dialog-form-label" id={ `${ id }-summary-label` }>{ __wprm( 'Summary' ) }</div>
                                        <FieldLabelContext.Provider value={ `${ id }-summary-label` }>
                                            <FieldRichText
                                                placeholder={ __wprm( 'What the recipe is about, in a sentence or two.' ) }
                                                value={ idea.summary || '' }
                                                onChange={ ( summary ) => this.change( { summary } ) }
                                            />
                                        </FieldLabelContext.Provider>
                                    </div>
                                    <div className="wprm-dialog-form-field wprm-dialog-form-field-wide wprm-admin-modal-idea-notes">
                                        <div className="wprm-admin-modal-idea-notes-label">
                                            <label className="wprm-dialog-form-label" id={ `${ id }-notes-label` } htmlFor={ notesHtml ? `${ id }-notes-source` : undefined }>{ __wprm( 'Notes' ) }</label>
                                            {
                                                // The way back takes the place of the toolbar, at the end of the label line.
                                                notesHtml
                                                &&
                                                <button type="button" className="button-link" onClick={ () => this.showNotesHtml( false ) }>{ __wprm( 'Back to the editor' ) }</button>
                                            }
                                        </div>
                                        {
                                            notesHtml
                                            ?
                                            <textarea
                                                ref={ this.notesSource }
                                                id={ `${ id }-notes-source` }
                                                className="wprm-admin-modal-field-notes-source"
                                                aria-describedby={ `${ id }-notes-hint` }
                                                spellCheck={ false }
                                                rows={ Math.min( 24, Math.max( 8, `${ idea.notes || '' }`.split( '\n' ).length + 2 ) ) }
                                                value={ idea.notes || '' }
                                                onChange={ ( event ) => this.change( { notes: event.target.value } ) }
                                            />
                                            :
                                            /* The recipe editor's Notes editor, without tips; images are under the toolbar's "⋯" and "/", the HTML last under "⋯". Notes it doesn't change stay as they are. */
                                            <SlashCommandsContext.Provider value={ ideaNotesSlashCommands }>
                                                <FieldNotes
                                                    aria-labelledby={ `${ id }-notes-label` }
                                                    aria-describedby={ `${ id }-notes-hint` }
                                                    value={ idea.notes || '' }
                                                    onChange={ ( notes ) => this.change( { notes } ) }
                                                    onBlur={ ( notes ) => this.change( { notes } ) }
                                                    onEditHtml={ () => this.showNotesHtml( true ) }
                                                />
                                            </SlashCommandsContext.Provider>
                                        }
                                        <p className="wprm-dialog-form-hint" id={ `${ id }-notes-hint` }>{ __wprm( 'Jot down ingredients to try, links, or next steps.' ) }{ ! notesHtml && <Fragment> { __wprm( 'Type / to add a list, an image or HTML.' ) }</Fragment> }</p>
                                    </div>
                                </div>
                            </form>
                        </FieldToolbarContext.Provider>
                    </SelectMenuContext.Provider>
                </EditSessionContext.Provider>
            </DialogContents>
        );
    }
}
