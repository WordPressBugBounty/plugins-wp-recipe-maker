import React, { Component, Fragment } from 'react';
import he from 'he';

import Api from 'Shared/Api';
import { __wprm } from 'Shared/Translations';
import RequestFailureInline from 'Shared/RequestFailureInline';
import Loader from 'Shared/Loader';
import DialogContents from '../../admin-modal/general/DialogContents';
import { confirmDialog } from '../../admin-modal/general/Dialog';
import { FormFailure } from '../../admin-modal/general/DialogForm';
import '../../../css/admin/modal/manage-plural.scss';

import {
    countRecipes,
    emptyPreview,
    formatText,
    getBatchFailure,
    getBatches,
    getRetryChanges,
    mergePreviewPage,
    mergeResults,
    paginate,
    summarizeResults,
} from './state';

const getSkippedReasons = () => ({
    unclear_amount: __wprm( 'Unclear amount, like a text, empty or ambiguous amount' ),
    custom_text: __wprm( 'Custom text, like an abbreviation or extra words' ),
    changed_since_preview: __wprm( 'Changed since checking' ),
    moved: __wprm( 'Ingredient moved or removed since checking' ),
    already_updated: __wprm( 'Already updated' ),
});

const getStatusLabels = () => ({
    locked: __wprm( 'Being saved somewhere else' ),
    failed: __wprm( 'Could not be saved' ),
    not_found: __wprm( 'Recipe not found' ),
    not_allowed: __wprm( 'Not allowed to edit this recipe' ),
    not_processed: __wprm( 'Not processed' ),
});

// Steps that are waiting for the server and can't be closed halfway.
/**
 * The amount a converted entry has in its own unit system, like "2 tbsp", or ''. Its label is the
 * main ingredient's ("30 ml oil"), so two converted lines of one recipe would look the same without it.
 *
 * @param {Object} entry A change or skipped entry from the preview.
 * @return {string}
 */
const convertedAmount = ( entry ) => {
    if ( 'converted' !== entry.location ) {
        return '';
    }

    return [ entry.amount, entry.current ].filter( ( part ) => part && `${ part }`.trim() ).map( ( part ) => `${ part }`.trim() ).join( ' ' );
};

/**
 * An entry as text, for a control's name: the ingredient, with the converted amount.
 *
 * @param {Object} entry A change or skipped entry from the preview.
 * @return {string}
 */
const entryName = ( entry ) => {
    if ( 'converted' !== entry.location ) {
        return entry.label;
    }

    return `${ entry.label } (${ convertedText( entry ) })`;
};

/**
 * What says an entry is a converted amount: "converted: 2 tbsp".
 *
 * @param {Object} entry A converted change or skipped entry.
 * @return {string}
 */
const convertedText = ( entry ) => {
    const converted = convertedAmount( entry );
    // translators: %amount%: the amount in the recipe's other unit system, like "2 tbsp".
    return converted ? formatText( __wprm( 'converted: %amount%' ), { amount: converted } ) : __wprm( 'converted amount' );
};

/**
 * An entry in the Ingredient column: the ingredient and, for a converted one, its own amount.
 *
 * @param {Object} entry A change or skipped entry from the preview.
 * @return {Object}
 */
const renderEntry = ( entry ) => {
    if ( 'converted' !== entry.location ) {
        return entry.label;
    }

    return (
        <Fragment>
            { entry.label }
            <span className="wprm-admin-modal-plural-muted"> ({ convertedText( entry ) })</span>
        </Fragment>
    );
};

const BUSY_STEPS = [ 'saving', 'scanning', 'applying' ];

/**
 * The plural of an ingredient or unit (Manage > Recipe Fields > Ingredients and Ingredient Units),
 * in the recipe editor's dialog frame, registered as `manage-plural` by admin-manage.js. After
 * saving it, the recipes that use the term can be checked for the wrong form, like "3 egg", and
 * updated after looking at the suggested changes. Nothing changes in a recipe without that.
 *
 * args:
 * - type          'ingredient' or 'ingredient_unit'.
 * - term          The term as the Manage page lists it: { term_id, name, plural }.
 * - closeCallback Called by App.js when the window closed, to refresh the table.
 */
export default class Modal extends Component {
    static dialogFrame = true;

    constructor(props) {
        super(props);

        const term = props.args && props.args.term ? props.args.term : {};
        const originalPlural = term.plural ? he.decode( term.plural ) : '';

        this.state = {
            step: 'edit',
            plural: originalPlural,
            originalPlural,
            pluralSaved: false,
            preview: emptyPreview(),
            selected: {},
            changesPage: 0,
            skippedPage: 0,
            results: [],
            applyTotal: 0,
            applyDone: 0,
            stopRequested: false,
            error: '',
            message: '',
            // A failed save of the plural, in the footer: null for none, false without details.
            saveFailure: null,
        };

        this.input = React.createRef();
        this.primaryButton = React.createRef();
        // Whether the last save was to check the recipes after it, for Try again.
        this.checkAfterSave = true;

        this.allowCloseModal = this.allowCloseModal.bind(this);
        this.save = this.save.bind(this);
        this.scan = this.scan.bind(this);
        this.apply = this.apply.bind(this);
        this.stop = this.stop.bind(this);
    }

    componentDidMount() {
        // react-modal focuses the window after it opened; the field takes it over.
        this.focusTimer = setTimeout( () => {
            if ( this.input.current && document.activeElement !== this.input.current ) {
                this.input.current.focus();
                this.input.current.select();
            }
        }, 0 );
    }

    componentDidUpdate( prevProps, prevState ) {
        // While busy the heading holds focus. Once the result shows, the main button takes it,
        // so Enter or Space moves on and a keyboard user doesn't have to tab through the table.
        if ( BUSY_STEPS.includes( prevState.step ) && ! BUSY_STEPS.includes( this.state.step ) && 'edit' !== this.state.step ) {
            const active = document.activeElement;
            if ( this.primaryButton.current && ( ! active || active === document.body || 'H2' === active.tagName ) ) {
                this.primaryButton.current.focus();
            }
        }
    }

    componentWillUnmount() {
        this.unmounted = true;
        clearTimeout( this.focusTimer );
    }

    pluralChanged() {
        return this.state.plural.trim() !== this.state.originalPlural.trim();
    }

    /**
     * Whether leaving the page would lose something, for App.js's question before leaving:
     * a typed plural that isn't saved, or recipes being checked or updated.
     *
     * @return {boolean}
     */
    hasUnsavedChanges() {
        return BUSY_STEPS.includes( this.state.step ) || ( 'edit' === this.state.step && this.pluralChanged() );
    }

    /**
     * Called by App.js before the window closes: not halfway a save, check or update, and only
     * after asking when a typed plural would be lost.
     *
     * @return {boolean|Promise<boolean>}
     */
    allowCloseModal() {
        if ( BUSY_STEPS.includes( this.state.step ) ) {
            return false;
        }

        if ( 'edit' === this.state.step && this.pluralChanged() ) {
            return confirmDialog( { message: __wprm( 'Are you sure you want to close without saving changes?' ) } );
        }

        return true;
    }

    getType() {
        return this.props.args && 'ingredient_unit' === this.props.args.type ? 'ingredient_unit' : 'ingredient';
    }

    getTerm() {
        return this.props.args && this.props.args.term ? this.props.args.term : {};
    }

    setStep( step, extra = {}, callback = undefined ) {
        if ( ! this.unmounted ) {
            this.setState( { step, ...extra }, callback );
        }
    }

    // Leave the busy step first, so closing is allowed.
    close() {
        this.setState( { step: 'closing' }, () => this.props.maybeCloseModal() );
    }

    stop() {
        this.setState( {
            stopRequested: true,
            message: __wprm( 'Stopping after the current step…' ),
        } );
    }

    async save( checkRecipes ) {
        if ( BUSY_STEPS.includes( this.state.step ) ) {
            return;
        }

        const plural = this.state.plural.trim();
        const changed = plural !== this.state.originalPlural.trim();
        this.checkAfterSave = checkRecipes;

        if ( changed ) {
            this.setStep( 'saving', { message: __wprm( 'Saving the plural…' ), error: '', saveFailure: null } );

            // A failed request is shown at the start of the footer, with Try again and Details.
            let failure = false;
            const saved = await Api.manage.updateTaxonomyMeta( this.getType(), this.getTerm().term_id, { plural }, { onFailure: ( description ) => { failure = description; } } );
            if ( this.unmounted ) {
                return;
            }
            if ( ! saved ) {
                this.setStep( 'edit', { message: '', saveFailure: failure || false }, () => {
                    if ( this.input.current && ( document.activeElement === document.body || 'H2' === document.activeElement.tagName ) ) {
                        this.input.current.focus();
                    }
                } );
                return;
            }

            this.setState( { pluralSaved: true } );
        }

        // Clearing a plural never changes recipes.
        if ( ! checkRecipes || ! plural ) {
            this.close();
            return;
        }

        // Stopped while saving. The plural is saved, so there's nothing else to do.
        if ( this.state.stopRequested ) {
            this.close();
            return;
        }

        await this.scan( true );
    }

    async scan( continueStop = false ) {
        let preview = emptyPreview();
        let after = 0;

        this.setStep( 'scanning', {
            preview,
            selected: {},
            changesPage: 0,
            skippedPage: 0,
            results: [],
            stopRequested: continueStop && this.state.stopRequested,
            error: '',
            message: __wprm( 'Checking recipes…' ),
        } );

        while ( null !== after ) {
            let failure = false;
            const page = await Api.manage.previewPluralUpdate( this.getType(), this.getTerm().term_id, this.state.originalPlural.trim(), after, { onFailure: ( description ) => { failure = description; } } );

            if ( this.unmounted ) {
                return;
            }

            if ( ! page ) {
                this.setStep( 'error', { message: '', error: <RequestFailureInline as="span" failure={ failure } lead={ __wprm( 'Couldn\'t check the recipes: %reason%' ) } fallback={ __wprm( 'Couldn\'t check the recipes. Try again.' ) } /> } );
                return;
            }

            preview = mergePreviewPage( preview, page );
            after = null === page.next_after || undefined === page.next_after ? null : page.next_after;
            this.setState( { preview } );

            if ( this.state.stopRequested ) {
                // The plural is saved, only the recipe check was stopped.
                this.close();
                return;
            }
        }

        const selected = {};
        preview.changes.forEach( ( change ) => {
            selected[ change.key ] = true;
        } );

        this.setStep( 'preview', {
            selected,
            message: preview.changes.length ? __wprm( 'Review the suggested changes below.' ) : __wprm( 'No recipes need updating.' ),
        } );
    }

    async apply( changes ) {
        const batches = getBatches( changes );
        const recipeTotal = countRecipes( changes );
        let results = this.state.results;
        let done = 0;

        this.setStep( 'applying', {
            applyTotal: recipeTotal,
            applyDone: 0,
            stopRequested: false,
            error: '',
            message: __wprm( 'Updating recipes…' ),
        } );

        for ( let i = 0; i < batches.length; i++ ) {
            const batch = batches[ i ];

            if ( this.state.stopRequested ) {
                // Everything that's left can be tried again from the result screen.
                const remaining = batches.slice( i ).reduce( ( all, rest ) => all.concat( rest ), [] );
                results = mergeResults( results, getBatchFailure( remaining, 'not_processed' ) );
                break;
            }

            const response = await Api.manage.applyPluralUpdate( this.getType(), this.getTerm().term_id, this.state.preview.plural, this.state.originalPlural.trim(), batch );

            if ( this.unmounted ) {
                return;
            }

            if ( response && 'wprm_plural_changed' === response.suppressedErrorCode ) {
                this.setStep( 'error', {
                    results,
                    message: '',
                    error: __wprm( 'The plural was changed since these suggestions were made. Check the recipes again.' ),
                } );
                return;
            }

            results = mergeResults( results, response && Array.isArray( response.results ) ? response.results : getBatchFailure( batch ) );
            done += countRecipes( batch );
            this.setState( { results, applyDone: done } );
        }

        this.setStep( 'done', { results, message: __wprm( 'Finished updating recipes.' ) } );
    }

    getSelectedChanges() {
        return this.state.preview.changes.filter( ( change ) => this.state.selected[ change.key ] );
    }

    setAllSelected( value ) {
        const selected = {};
        this.state.preview.changes.forEach( ( change ) => {
            selected[ change.key ] = value;
        } );
        this.setState( { selected } );
    }

    renderProgress( done, total, label ) {
        const percentage = total ? Math.round( done / total * 100 ) : 0;

        return (
            <div className="wprm-admin-modal-plural-progress">
                <div
                    className="wprm-progress-container"
                    role="progressbar"
                    aria-label={ label }
                    aria-valuemin={ 0 }
                    aria-valuemax={ total }
                    aria-valuenow={ done }
                >
                    <div className={ `wprm-progress-fill${ total && done >= total ? ' wprm-progress-complete' : '' }` } style={ { width: `${ percentage }%` } }></div>
                    <div className="wprm-progress-percentage">{ formatText( __wprm( '%done% of %total% recipes' ), { done, total } ) }</div>
                </div>
            </div>
        );
    }

    renderPager( pagination, onChange ) {
        if ( pagination.pages <= 1 ) {
            return null;
        }

        return (
            <div className="wprm-admin-modal-plural-pager">
                <button
                    type="button"
                    className="button button-compact"
                    disabled={ 0 === pagination.page }
                    onClick={ () => onChange( pagination.page - 1 ) }
                >{ __wprm( 'Previous' ) }</button>
                <span>{ formatText( __wprm( 'Page %page% of %pages%' ), { page: pagination.page + 1, pages: pagination.pages } ) }</span>
                <button
                    type="button"
                    className="button button-compact"
                    disabled={ pagination.page >= pagination.pages - 1 }
                    onClick={ () => onChange( pagination.page + 1 ) }
                >{ __wprm( 'Next' ) }</button>
            </div>
        );
    }

    renderEdit() {
        const term = this.getTerm();
        const name = term.name ? he.decode( term.name ) : '';
        const plural = this.state.plural.trim();
        const id = `${ this.props.titleId || 'wprm-admin-modal-plural' }`;

        return (
            <form
                id={ `${ id }-form` }
                className="wprm-admin-modal-plural-edit"
                onSubmit={ ( e ) => {
                    e.preventDefault();
                    if ( this.pluralChanged() || plural ) {
                        this.save( true );
                    }
                }}
                // Nothing changes while the plural is being saved.
                inert={ 'edit' !== this.state.step ? '' : undefined }
            >
                <div className="wprm-admin-modal-plural-fields">
                    <div className="wprm-admin-modal-plural-field">
                        <span className="wprm-admin-modal-plural-label" id={ `${ id }-singular-label` }>{ __wprm( 'Singular' ) }</span>
                        { /* Read right after its label, "Singular", which comes first. */ }
                        <span className="wprm-admin-modal-plural-singular">{ name }</span>
                    </div>
                    <div className="wprm-admin-modal-plural-field">
                        <label className="wprm-admin-modal-plural-label" htmlFor={ `${ id }-input` }>{ __wprm( 'Plural' ) }</label>
                        <input
                            id={ `${ id }-input` }
                            ref={ this.input }
                            type="text"
                            value={ this.state.plural }
                            placeholder={ 'ingredient_unit' === this.getType() ? __wprm( 'Like “cups”' ) : __wprm( 'Like “eggs”' ) }
                            aria-describedby={ `${ id }-hint` }
                            onChange={ ( e ) => this.setState( { plural: e.target.value, saveFailure: null } ) }
                        />
                    </div>
                </div>
                <p className="wprm-admin-modal-plural-example" aria-live="polite">
                    <span className="wprm-admin-modal-plural-example-label">{ __wprm( 'Preview' ) }</span>
                    <span>{ `1 ${ name }` }</span>
                    <span>{ `2 ${ plural || name }` }</span>
                </p>
                <p className="wprm-admin-modal-plural-description" id={ `${ id }-hint` }>
                    {
                        plural
                        ? __wprm( 'Used for amounts above 1. After saving, you can check which recipes still use the wrong form and pick the ones to update. Recipes never change without that.' )
                        : __wprm( 'Used for amounts above 1. Empty: the singular is used for every amount.' )
                    }
                </p>
            </form>
        );
    }

    renderPreview() {
        const { preview } = this.state;
        const reasons = getSkippedReasons();
        const changes = paginate( preview.changes, this.state.changesPage );
        const listedSkipped = preview.skipped;
        const skipped = paginate( listedSkipped, this.state.skippedPage );
        const selectedCount = this.getSelectedChanges().length;

        return (
            <div className="wprm-admin-modal-plural-preview">
                <ul className="wprm-admin-modal-plural-summary">
                    <li>{ formatText( __wprm( 'Recipes checked: %count%' ), { count: preview.scannedRecipes } ) }</li>
                    <li>{
                        1 === countRecipes( preview.changes )
                        ? formatText( __wprm( 'Suggested changes: %changes% in 1 recipe' ), { changes: preview.changes.length } )
                        : formatText( __wprm( 'Suggested changes: %changes% in %recipes% recipes' ), { changes: preview.changes.length, recipes: countRecipes( preview.changes ) } )
                    }</li>
                    <li>{ formatText( __wprm( 'Already correct: %count%' ), { count: preview.counts.already_correct } ) }</li>
                    {
                        0 < preview.counts.unclear_amount
                        &&
                        <li>{ formatText( __wprm( 'Skipped because of an unclear amount: %count%' ), { count: preview.counts.unclear_amount } ) }</li>
                    }
                    {
                        0 < preview.counts.custom_text
                        &&
                        <li>{ formatText( __wprm( 'Left alone because of custom text: %count%' ), { count: preview.counts.custom_text } ) }</li>
                    }
                    {
                        0 < preview.counts.has_unit
                        &&
                        <li>{ formatText( __wprm( 'Left alone because the ingredient has a unit: %count%' ), { count: preview.counts.has_unit } ) }</li>
                    }
                </ul>
                {
                    0 === preview.changes.length
                    ?
                    <p className="wprm-admin-modal-plural-empty">{ __wprm( 'No recipes need updating.' ) }</p>
                    :
                    <Fragment>
                        <div className="wprm-admin-modal-plural-selection">
                            <span>{ formatText( __wprm( 'Selected: %selected% of %total%' ), { selected: selectedCount, total: preview.changes.length } ) }</span>
                            <button type="button" className="button button-compact" onClick={ () => this.setAllSelected( true ) }>{ __wprm( 'Select all' ) }</button>
                            <button type="button" className="button button-compact" onClick={ () => this.setAllSelected( false ) }>{ __wprm( 'Select none' ) }</button>
                        </div>
                        <table className="wprm-admin-modal-plural-table widefat striped">
                            <caption className="screen-reader-text">{ __wprm( 'Suggested changes' ) }</caption>
                            <thead>
                                <tr>
                                    <th scope="col" className="wprm-admin-modal-plural-check"><span className="screen-reader-text">{ __wprm( 'Update' ) }</span></th>
                                    <th scope="col">{ __wprm( 'Recipe' ) }</th>
                                    <th scope="col">{ __wprm( 'Ingredient' ) }</th>
                                    <th scope="col">{ __wprm( 'Change' ) }</th>
                                </tr>
                            </thead>
                            <tbody>
                                {
                                    changes.rows.map( ( change ) => {
                                        const id = `wprm-admin-modal-plural-change-${ change.key.replace( /[^a-z0-9]/gi, '-' ) }`;
                                        const recipe = change.recipe_name || formatText( __wprm( 'Recipe %id%' ), { id: change.recipe_id } );

                                        return (
                                            <tr key={ change.key }>
                                                <td className="wprm-admin-modal-plural-check">
                                                    <input
                                                        type="checkbox"
                                                        id={ id }
                                                        // Two lines of one recipe can look alike: the amount and ingredient tell them apart.
                                                        aria-label={ formatText( __wprm( 'Update %ingredient% in %recipe%' ), { ingredient: entryName( change ), recipe } ) }
                                                        checked={ !! this.state.selected[ change.key ] }
                                                        onChange={ ( e ) => this.setState( { selected: { ...this.state.selected, [ change.key ]: e.target.checked } } ) }
                                                    />
                                                </td>
                                                <td><label htmlFor={ id }>{ recipe }</label> <span className="wprm-admin-modal-plural-muted">#{ change.recipe_id }</span></td>
                                                <td>{ renderEntry( change ) }</td>
                                                <td>
                                                    <span className="wprm-admin-modal-plural-current">{ change.current }</span>
                                                    <span aria-hidden="true"> → </span>
                                                    <span className="screen-reader-text"> { __wprm( 'becomes' ) } </span>
                                                    <strong>{ change.suggested }</strong>
                                                </td>
                                            </tr>
                                        );
                                    } )
                                }
                            </tbody>
                        </table>
                        { this.renderPager( changes, ( changesPage ) => this.setState( { changesPage } ) ) }
                    </Fragment>
                }
                {
                    0 < listedSkipped.length
                    &&
                    <details className="wprm-admin-modal-plural-skipped">
                        <summary>{ formatText( __wprm( 'Show skipped entries (%count%)' ), { count: listedSkipped.length } ) }</summary>
                        <p>{ __wprm( 'These entries are linked to this term but were not changed. Edit them in the recipe if needed.' ) }</p>
                        <table className="wprm-admin-modal-plural-table widefat striped">
                            <caption className="screen-reader-text">{ __wprm( 'Skipped entries' ) }</caption>
                            <thead>
                                <tr>
                                    <th scope="col">{ __wprm( 'Recipe' ) }</th>
                                    <th scope="col">{ __wprm( 'Ingredient' ) }</th>
                                    <th scope="col">{ __wprm( 'Reason' ) }</th>
                                </tr>
                            </thead>
                            <tbody>
                                {
                                    skipped.rows.map( ( entry ) => (
                                        <tr key={ entry.key }>
                                            <td>{ entry.recipe_name || formatText( __wprm( 'Recipe %id%' ), { id: entry.recipe_id } ) } <span className="wprm-admin-modal-plural-muted">#{ entry.recipe_id }</span></td>
                                            <td>{ renderEntry( entry ) }</td>
                                            <td>{ reasons[ entry.reason ] || entry.reason }</td>
                                        </tr>
                                    ) )
                                }
                            </tbody>
                        </table>
                        { this.renderPager( skipped, ( skippedPage ) => this.setState( { skippedPage } ) ) }
                    </details>
                }
            </div>
        );
    }

    renderDone() {
        const summary = summarizeResults( this.state.results );
        const reasons = getSkippedReasons();
        const statusLabels = getStatusLabels();
        const names = {};
        this.state.preview.changes.forEach( ( change ) => {
            names[ change.recipe_id ] = change.recipe_name;
        } );
        const problems = this.state.results.filter( ( result ) => 'updated' !== result.status && 'skipped' !== result.status );

        return (
            <div className="wprm-admin-modal-plural-done">
                <ul className="wprm-admin-modal-plural-summary">
                    <li>{ formatText( __wprm( 'Recipes updated: %count%' ), { count: summary.updatedRecipes } ) }</li>
                    <li>{ formatText( __wprm( 'Changes applied: %count%' ), { count: summary.updatedChanges } ) }</li>
                    {
                        Object.keys( summary.skippedReasons ).map( ( reason ) => (
                            <li key={ reason }>{ reasons[ reason ] || reason }: { summary.skippedReasons[ reason ] }</li>
                        ) )
                    }
                </ul>
                {
                    0 < problems.length
                    &&
                    <Fragment>
                        <p>{ __wprm( 'These recipes were not updated:' ) }</p>
                        <ul className="wprm-admin-modal-plural-problems">
                            {
                                problems.map( ( result ) => (
                                    <li key={ result.recipe_id }>
                                        { names[ result.recipe_id ] || formatText( __wprm( 'Recipe %id%' ), { id: result.recipe_id } ) } <span className="wprm-admin-modal-plural-muted">#{ result.recipe_id }</span>: { statusLabels[ result.status ] || result.status }
                                    </li>
                                ) )
                            }
                        </ul>
                    </Fragment>
                }
            </div>
        );
    }

    renderContent() {
        const { step, preview } = this.state;

        switch ( step ) {
            case 'edit':
            case 'saving':
                return this.renderEdit();
            case 'scanning':
                return preview.totalRecipes
                    ? this.renderProgress( Math.min( preview.scannedRecipes, preview.totalRecipes ), preview.totalRecipes, __wprm( 'Checking recipes' ) )
                    : <div className="wprm-admin-modal-plural-loading"><Loader /></div>;
            case 'preview':
                return this.renderPreview();
            case 'applying':
                return this.renderProgress( this.state.applyDone, this.state.applyTotal, __wprm( 'Updating recipes' ) );
            case 'done':
                return this.renderDone();
            default:
                return null;
        }
    }

    renderButtons() {
        const { step } = this.state;
        const plural = this.state.plural.trim();
        const changed = this.pluralChanged();
        const id = `${ this.props.titleId || 'wprm-admin-modal-plural' }`;

        switch ( step ) {
            case 'edit':
                return (
                    <Fragment>
                        <FormFailure
                            invalid={ null }
                            failure={ this.state.saveFailure }
                            lead={ __wprm( 'Couldn\'t save the plural: %reason%' ) }
                            fallback={ __wprm( 'Couldn\'t save the plural.' ) }
                            onRetry={ () => this.save( this.checkAfterSave ) }
                        />
                        <button
                            type="button"
                            className="button"
                            onClick={ this.props.maybeCloseModal }
                        >{ __wprm( 'Cancel' ) }</button>
                        {
                            // Clearing the plural only saves: it never changes recipes.
                            changed && plural
                            &&
                            <button
                                type="button"
                                className="button"
                                onClick={ () => this.save( false ) }
                            >{ __wprm( 'Save only' ) }</button>
                        }
                        <button
                            ref={ this.primaryButton }
                            type="submit"
                            form={ `${ id }-form` }
                            className="button button-primary"
                            disabled={ ! changed && ! plural }
                        >{ changed ? ( plural ? __wprm( 'Save and check recipes' ) : __wprm( 'Save' ) ) : __wprm( 'Check recipes' ) }</button>
                    </Fragment>
                );
            case 'saving':
            case 'scanning':
            case 'applying':
                return (
                    <Fragment>
                        <span className="wprm-admin-modal-plural-footer-status">
                            {
                                this.state.stopRequested
                                ? __wprm( 'Stopping after the current step…' )
                                : ( 'saving' === step ? __wprm( 'Saving the plural…' ) : ( 'scanning' === step ? __wprm( 'Checking recipes…' ) : __wprm( 'Updating recipes…' ) ) )
                            }
                        </span>
                        <button
                            type="button"
                            className="button"
                            disabled={ this.state.stopRequested }
                            onClick={ this.stop }
                        >{ __wprm( 'Stop' ) }</button>
                    </Fragment>
                );
            case 'preview': {
                const selected = this.getSelectedChanges();

                if ( ! this.state.preview.changes.length ) {
                    return (
                        <button
                            ref={ this.primaryButton }
                            type="button"
                            className="button button-primary"
                            onClick={ this.props.maybeCloseModal }
                        >{ __wprm( 'Close' ) }</button>
                    );
                }

                return (
                    <Fragment>
                        <button
                            type="button"
                            className="button"
                            onClick={ this.props.maybeCloseModal }
                        >{ __wprm( 'Don\'t update' ) }</button>
                        <button
                            ref={ this.primaryButton }
                            type="button"
                            className="button button-primary"
                            disabled={ ! selected.length }
                            onClick={ () => this.apply( selected ) }
                        >{ 1 === countRecipes( selected ) ? __wprm( 'Update 1 recipe' ) : formatText( __wprm( 'Update %count% recipes' ), { count: countRecipes( selected ) } ) }</button>
                    </Fragment>
                );
            }
            case 'done': {
                const retry = getRetryChanges( this.getSelectedChanges(), this.state.results );

                return (
                    <Fragment>
                        {
                            0 < retry.length
                            &&
                            <button
                                type="button"
                                className="button"
                                onClick={ () => this.apply( retry ) }
                            >{ 1 === countRecipes( retry ) ? __wprm( 'Try 1 recipe again' ) : formatText( __wprm( 'Try %count% recipes again' ), { count: countRecipes( retry ) } ) }</button>
                        }
                        <button
                            ref={ this.primaryButton }
                            type="button"
                            className="button button-primary"
                            onClick={ this.props.maybeCloseModal }
                        >{ __wprm( 'Close' ) }</button>
                    </Fragment>
                );
            }
            case 'error':
                return (
                    <Fragment>
                        <button
                            type="button"
                            className="button"
                            onClick={ this.props.maybeCloseModal }
                        >{ __wprm( 'Close' ) }</button>
                        <button
                            ref={ this.primaryButton }
                            type="button"
                            className="button button-primary"
                            onClick={ () => this.scan() }
                        >{ __wprm( 'Check recipes again' ) }</button>
                    </Fragment>
                );
            default:
                return null;
        }
    }

    render() {
        const term = this.getTerm();
        const name = term.name ? he.decode( term.name ) : '';
        const { step } = this.state;

        return (
            <DialogContents
                titleId={ this.props.titleId }
                title={ formatText( __wprm( 'Plural of “%name%”' ), { name } ) }
                onClose={ this.props.maybeCloseModal }
                busy={ BUSY_STEPS.includes( step ) }
                footer={ this.renderButtons() }
            >
                <div className={ `wprm-admin-modal-plural-container wprm-admin-modal-plural-step-${ step }` }>
                    {
                        this.state.pluralSaved && 'edit' !== step && 'saving' !== step
                        &&
                        <p className="wprm-admin-modal-plural-saved">
                            {
                                this.state.plural.trim()
                                ? formatText( __wprm( 'Plural saved as “%plural%”.' ), { plural: this.state.plural.trim() } )
                                : __wprm( 'Plural removed.' )
                            }
                        </p>
                    }
                    {
                        this.state.error
                        &&
                        <div className="wprm-admin-modal-plural-error" role="alert">{ this.state.error }</div>
                    }
                    { this.renderContent() }
                    <div className="screen-reader-text" aria-live="polite">{ this.state.message }</div>
                </div>
            </DialogContents>
        );
    }
}
