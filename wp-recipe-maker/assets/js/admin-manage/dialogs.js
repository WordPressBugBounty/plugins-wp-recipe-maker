import he from 'he';

import { alertDialog, confirmDialog } from '../admin-modal/general/Dialog';
import Api from 'Shared/Api';
import { describeRequestFailure } from 'Shared/RequestFailure';
import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';
import { linkProblem, linkProblemMessage, siteLinkProtocols } from 'Shared/links.cjs';
import { findTermRow } from './merge/terms';

/**
 * The questions the Manage page asks, in the plugin's own windows instead of the browser's
 * prompt(), confirm() and alert(): a value to type opens the form window (admin-modal/
 * input-fields), which waits for the site and shows a failed save itself; a yes or no and a
 * message use the small dialogs (admin-modal/general/Dialog.js). Premium's tables use these
 * too, through the `Manage` alias.
 */

/**
 * A name as it is stored, which can hold HTML entities, as text.
 *
 * @param {string} name
 * @return {string}
 */
export const plainName = ( name ) => he.decode( `${ undefined === name || null === name ? '' : name }` );

/**
 * Ask for one value and save it.
 *
 * @param {Object}   options
 * @param {string}   options.title       The window's title, like "Rename Ingredient".
 * @param {string}   options.label       The field's label.
 * @param {string}   options.value       What the field starts with.
 * @param {string}   options.type        'text' (default) or 'textarea'.
 * @param {string}   options.description Optional text above the field.
 * @param {string}   options.warning     Optional note about what saving affects.
 * @param {string}   options.placeholder Optional placeholder.
 * @param {Function} options.notice      Optional ( value ) => string, shown under the field
 *                                       while typing, like a link that looks wrong.
 * @param {boolean}  options.required    The value can't be empty.
 * @param {string}   options.submitLabel The button's text, "Save" by default.
 * @param {Function} options.save        ( value, requestOptions ) => the request. Pass
 *                                       requestOptions on to it, so a failure shows in the
 *                                       window; onFailure( failure, { field: 0 } ) marks the
 *                                       field. Anything falsy as its answer is a failed save.
 * @param {Function} options.onSaved     Optional, called with the answer after a save.
 */
export const askText = ( { title, label, value = '', type = 'text', description = '', warning = '', placeholder = '', notice = null, required = false, submitLabel = '', save, onSaved = null } ) => {
    const field = {
        label,
        type,
        value: undefined === value || null === value ? '' : `${ value }`,
        required,
    };
    if ( placeholder ) {
        field.placeholder = placeholder;
    }
    if ( 'function' === typeof notice ) {
        field.notice = ( fields ) => notice( `${ fields[0].value }` );
    }

    WPRM_Modal.open( 'input-fields', {
        header: title,
        description,
        warning,
        submitLabel,
        fields: [ field ],
        // The window waits for the site and shows a failure itself.
        insertCallback: ( args, { onFailure } = {} ) => {
            return Promise.resolve( save( `${ args.fields[0].value }`.trim(), { onFailure } ) ).then( ( answer ) => {
                if ( ! answer ) {
                    return false;
                }
                if ( 'function' === typeof onSaved ) {
                    onSaved( answer );
                }
                return true;
            } );
        },
    } );
};

/**
 * Ask before deleting something.
 *
 * @param {Object}  options
 * @param {string}  options.title   What is deleted as the action reads, like "Delete Ingredient".
 * @param {string}  options.name    Its name, when it has one.
 * @param {string}  options.message The whole question, when "Are you sure you want to delete
 *                                  “name”?" does not fit.
 * @param {string}  options.note    Optional sentence after the question, like what else goes.
 * @param {string}  options.confirmLabel The button's text, "Delete" by default.
 * @return {Promise<boolean>} Whether to go on.
 */
export const confirmDelete = ( { title = '', name = '', message = '', note = '', confirmLabel = '' } ) => {
    // Something without a name, like an untitled recipe in the trash, is "this".
    const shownName = plainName( name ).trim();
    const question = message || ( shownName ? formatText( __wprm( 'Are you sure you want to delete “%name%”?' ), { name: shownName } ) : __wprm( 'Are you sure you want to delete this?' ) );

    return confirmDialog( {
        title: title || __wprm( 'Delete' ),
        message: note ? `${ question } ${ note }` : question,
        confirmLabel: confirmLabel || __wprm( 'Delete' ),
        destructive: true,
    } );
};

/**
 * How many recipes use a term, as a sentence for the delete question. Empty when none do.
 *
 * @param {Object} term A row of a term table.
 * @return {string}
 */
export const termUseNote = ( term ) => {
    const count = parseInt( undefined !== term.total_count ? term.total_count : term.count ) || 0;

    if ( 0 >= count ) {
        return '';
    }
    return 1 === count ? __wprm( '1 recipe uses it.' ) : formatText( __wprm( '%count% recipes use it.' ), { count } );
};

/**
 * Ask a yes or no question.
 *
 * @param {Object} options { title, message, confirmLabel, destructive }.
 * @return {Promise<boolean>}
 */
export const ask = ( options ) => confirmDialog( options );

/**
 * Say something that needs no answer.
 *
 * @param {string} message
 * @param {string} title Optional.
 * @return {Promise}
 */
export const tell = ( message, title = '' ) => alertDialog( title ? { title, message } : { message } );

/**
 * The line under a link field while typing, when the link doesn't look like one: the same rule
 * as the roundup window (shared/links.cjs), but only a warning here, as the link is saved as
 * typed. Nothing for an empty field.
 *
 * @param {string} value
 * @return {string}
 */
export const linkNotice = ( value ) => {
    if ( '' === `${ value }`.trim() ) {
        return '';
    }
    return linkProblemMessage( linkProblem( `${ value }`, siteLinkProtocols() ), __wprm );
};

/**
 * Merge terms into one of them (merge/Modal.js): the window lists them, with the choice of
 * the one that stays and a search to add more.
 *
 * @param {Object}   options
 * @param {string}   options.type    The taxonomy without its prefix, like 'ingredient'.
 * @param {Array}    options.terms   The rows to start with.
 * @param {number}   options.keepId  Optional: the term to keep from the start. The one with
 *                                   the most recipes otherwise.
 * @param {string}   options.title   The window's title.
 * @param {Object}   options.label   The table's { singular, plural }.
 * @param {Function} options.refresh Called after a merge, and after one that failed, which
 *                                   can have moved some of the recipes.
 */
export const mergeTerms = ( { type, terms, keepId = null, title, label, refresh } ) => {
    WPRM_Modal.open( 'manage-merge-term', { type, terms, keepId, title, label, onMerged: refresh, onFailed: refresh } );
};

/**
 * Request options that say a name is taken in words of our own. WordPress says "A term with
 * the name provided already exists with this parent."
 *
 * @param {Object} requestOptions The window's options, with its onFailure.
 * @param {string} name           The name that was sent.
 * @return {Object} Request options.
 */
export const nameTaken = ( requestOptions, name ) => ( {
    ...requestOptions,
    // A taken name marks the name field (the window's first) as the one to change.
    onFailure: ( failure ) => 'term_exists' === failure.code
        ? requestOptions.onFailure( { ...failure, serverMessage: formatText( __wprm( '“%name%” already exists.' ), { name } ) }, { field: 0 } )
        : requestOptions.onFailure( failure ),
} );

/**
 * "Create …" of a term table: ask for the name and add the term. A name that exists already
 * is said in the window, which stays open for another name.
 *
 * @param {Object}   options
 * @param {string}   options.type      The taxonomy without its prefix, like 'ingredient'.
 * @param {Object}   options.datatable The table, for its label and to load the new row.
 * @param {Function} options.onCreated Optional, called with the new term.
 */
export const createTerm = ( { type, datatable, onCreated = null } ) => {
    askText( {
        // As on the button that opens it.
        title: `${ __wprm( 'Create' ) } ${ datatable.props.options.label.singular.toLowerCase() }`,
        label: __wprm( 'Name' ),
        required: true,
        submitLabel: __wprm( 'Create' ),
        save: ( name, requestOptions ) => Api.manage.createTerm( type, name, nameTaken( requestOptions, name ) ),
        onSaved: ( term ) => {
            if ( 'function' === typeof onCreated ) {
                onCreated( term );
            }
            datatable.refreshData();
        },
    } );
};

/**
 * "Rename …" of a term table. WordPress lets two terms share a name, but a recipe only ever
 * finds one of them, so a name another term has is not saved: the window says so, and a table
 * that can merge offers to merge the two instead.
 *
 * @param {Object} options
 * @param {Object} options.datatable The table.
 * @param {Object} options.term      The row.
 * @param {string} options.warning   Optional note about what renaming affects.
 */
export const renameTerm = ( { datatable, term, warning = '' } ) => {
    const options = datatable.props.options;

    askText( {
        title: `${ __wprm( 'Rename' ) } ${ options.label.singular }`,
        label: __wprm( 'Name' ),
        value: plainName( term.name ),
        warning,
        required: true,
        save: async ( name, requestOptions ) => {
            // No answer is no reason to refuse the name.
            const taken = await Api.manage.nameTaken( options.id, name, term.term_id );

            if ( ! taken || ! taken.term_id ) {
                return Api.manage.renameTerm( options.id, term.term_id, name, requestOptions );
            }

            const existing = plainName( taken.name );
            const merge = options.mergeTerms && await ask( {
                title: formatText( __wprm( '“%name%” already exists' ), { name: existing } ),
                message: formatText( __wprm( 'Two with the same name can’t be told apart, and a recipe only finds one of them. Merge “%old%” with “%name%” instead?' ), { old: plainName( term.name ), name: existing } ),
                confirmLabel: `${ __wprm( 'Merge' ) }…`,
            } );

            if ( merge ) {
                return { merge: taken };
            }

            // Back in the window, which says why nothing was saved: the same failure a new
            // term with a name that exists gets from the site, in our words.
            const message = formatText( __wprm( '“%name%” already exists.' ), { name: existing } );
            requestOptions.onFailure( describeRequestFailure( {
                transport: 'rest',
                kind: 'http',
                method: 'POST',
                endpoint: 'manage/taxonomy/name-taken',
                code: 'term_exists',
                serverMessage: message,
                bodyText: JSON.stringify( { code: 'term_exists', message } ),
            } ), { field: 0 } );
            return false;
        },
        onSaved: ( answer ) => {
            if ( ! answer || ! answer.merge ) {
                datatable.refreshData();
                return;
            }

            // The other term as the table has it, with its recipes. Once this window has closed.
            findTermRow( options.id, answer.merge.term_id ).then( ( row ) => mergeTermsOf( {
                datatable,
                terms: [ term, row || answer.merge ],
                // The name that was asked for is the one that stays.
                keepId: answer.merge.term_id,
            } ) );
        },
    } );
};

/**
 * "Merge …" of a term table: a row's action with that row, or the ticked rows.
 *
 * @param {Object} options
 * @param {Object} options.datatable The table.
 * @param {Array}  options.terms     The rows to start with.
 * @param {number} options.keepId    Optional: the term to keep from the start.
 */
export const mergeTermsOf = ( { datatable, terms, keepId = null } ) => {
    const options = datatable.props.options;

    mergeTerms( {
        type: options.id,
        terms,
        keepId,
        title: `${ __wprm( 'Merge' ) } ${ options.label.plural }`,
        label: options.label,
        refresh: () => datatable.refreshData(),
    } );
};

/**
 * "Merge …" of one row.
 *
 * @param {Object} options
 * @param {Object} options.datatable The table.
 * @param {Object} options.term      The row.
 */
export const mergeTermOf = ( { datatable, term } ) => mergeTermsOf( { datatable, terms: [ term ] } );

/**
 * "Delete …" of a term table: ask, saying how many recipes use the term, and delete.
 *
 * @param {Object} options
 * @param {Object} options.datatable The table.
 * @param {Object} options.term      The row.
 */
export const deleteTerm = async ( { datatable, term } ) => {
    const options = datatable.props.options;
    const confirmed = await confirmDelete( {
        title: `${ __wprm( 'Delete' ) } ${ options.label.singular }`,
        name: term.name,
        note: termUseNote( term ),
    } );

    if ( confirmed ) {
        Api.manage.deleteTerm( options.id, term.term_id ).then( () => datatable.refreshData() );
    }
};
