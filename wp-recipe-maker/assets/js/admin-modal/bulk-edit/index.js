import React, { Component } from 'react';

import '../../../css/admin/modal/bulk-edit.scss';

import Api from 'Shared/Api';
import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';
import Button from 'Shared/Button';

import DialogContents from '../general/DialogContents';
import SelectMenuContext, { fixedDialogSelectMenu } from '../fields/SelectMenuContext';
import { BulkEditStep, getLabelAndHint } from './ActionChoices';
import Loader from 'Shared/Loader';

import ExportDownload from './ExportDownload';
import ActionsAnalytics from './ActionsAnalytics';
import ActionsCollection from './ActionsCollection';
import ActionsEquipment from './ActionsEquipment';
import ActionsIdea from './ActionsIdea';
import { applyShoppingGroups } from './ShoppingGroups';
import ActionsIngredient from './ActionsIngredient';
import ActionsIngredientUnit from './ActionsIngredientUnit';
import ActionsRating from './ActionsRating';
import ActionsRecipe from './ActionsRecipe';
import ActionsRecipeSubmission from './ActionsRecipeSubmission';
import ActionsRevision from './ActionsRevision';
import ActionsTaxonomy from './ActionsTaxonomy';
import ActionsTrash from './ActionsTrash';

let actions = {
    'analytics': {
        label: __wprm( 'Actions' ),
        elem: ActionsAnalytics,
    },
    'rating': {
        label: __wprm( 'Ratings' ),
        elem: ActionsRating,
    },
    'recipe': {
        label: __wprm( 'Recipes' ),
        elem: ActionsRecipe,
    },
    'idea': {
        label: __wprm( 'Ideas' ),
        elem: ActionsIdea,
    },
    'revision': {
        label: __wprm( 'Revisions' ),
        elem: ActionsRevision,
    },
    'ingredient': {
        label: __wprm( 'Ingredients' ),
        elem: ActionsIngredient,
    },
    'ingredient_unit': {
        label: __wprm( 'Ingredient Units' ),
        elem: ActionsIngredientUnit,
    },
    'equipment': {
        label: __wprm( 'Equipment' ),
        elem: ActionsEquipment,
    },
    'trash': {
        label: __wprm( 'Recipes' ),
        elem: ActionsTrash,
    },
    'glossary_term': {
        label: __wprm( 'Glossary Terms' ),
        elem: ActionsTaxonomy,
    },
    'nutrition_ingredient': {
        label: __wprm( 'Custom Nutrition Ingredients' ),
        elem: ActionsTaxonomy,
    },
    'collection': {
        label: __wprm( 'Saved Collections' ),
        elem: ActionsCollection,
    },
    'recipe-submission': {
        label: __wprm( 'Recipe Submissions' ),
        elem: ActionsRecipeSubmission,
    },
};

Object.keys(wprm_admin_modal.categories).map((id) => {
    const taxonomy = wprm_admin_modal.categories[ id ];

    actions[ id ] = { 
        label: taxonomy.label,
        elem: ActionsTaxonomy,
    };
});

// Items per request for actions that change each one, and the actions that need them all at once.
const BULK_EDIT_BATCH = 200;
const BULK_EDIT_ONCE = [ 'export', 'print', 'ai-nutrition-review', 'ai-unit-conversion-review' ];

export default class BulkEdit extends Component {
    // The recipe editor's dialog frame, given by App.js at any level.
    static dialogFrame = true;

    constructor(props) {
        super(props);

        this.state = {
            route: props.args.hasOwnProperty( 'route' ) ? props.args.route : 'recipe', 
            type: props.args.hasOwnProperty( 'type' ) ? props.args.type : 'recipe', 
            ids: props.args.hasOwnProperty( 'ids' ) ? props.args.ids : [],
            action: false,
            // The action picked in the list, opened with Next, and picked again on the way back.
            picked: false,
            savingChanges: false,
            result: false,
            // An export answers with a file to download: { url, filename, type }.
            download: false,
            downloaded: false,
        };

        // Bind functions.
        this.onBulkEdit = this.onBulkEdit.bind(this);
        this.allowCloseModal = this.allowCloseModal.bind(this);
        this.openAction = this.openAction.bind(this);
        this.onDownload = this.onDownload.bind(this);
        this.resultContent = React.createRef();
        this.downloadButton = React.createRef();
        this.body = React.createRef();
    }

    componentDidUpdate( prevProps, prevState ) {
        if ( this.resultContent.current && prevState.result !== this.state.result ) {
            this.resultContent.current.focus();
        }

        // A download: focus is on its button, so Enter saves the file, and then on Done. Both
        // are described by the heading above them, which is read out with the button.
        if ( this.downloadButton.current && ( prevState.download !== this.state.download || prevState.downloaded !== this.state.downloaded ) ) {
            this.downloadButton.current.focus();
        }

        // Between the steps, focus goes to what the new step is about.
        const opened = this.state.action && this.state.action.type;
        const wasOpened = prevState.action && prevState.action.type;
        if ( opened !== wasOpened && this.body.current ) {
            const target = opened
                ? this.body.current.querySelector( '.wprm-admin-modal-bulk-edit-step-title' )
                : this.body.current.querySelector( `[data-action="${ this.state.picked ? this.state.picked.value : '' }"]` );

            if ( target ) {
                target.focus();
            }
        }
    }

    componentWillUnmount() {
        window.clearTimeout( this.downloadTimer );
    }

    /**
     * The download was started. The button that started it stays in place until the browser
     * has taken the click, then the window says where the file went.
     */
    onDownload() {
        window.clearTimeout( this.downloadTimer );
        this.downloadTimer = window.setTimeout( () => this.setState( { downloaded: true } ), 400 );
    }

    /**
     * Open an action: its options, if it has any, and the button that applies it.
     *
     * @param {Object} option { value, label, default, required }.
     */
    openAction( option ) {
        this.setState( {
            action: {
                type: option.value,
                ...getLabelAndHint( option ),
                // For an action without options: what it does, and the button with the count.
                describe: option.describe || '',
                button: option.button || false,
                // Removing asks for care, unless the action says what happens instead.
                warning: undefined === option.warning ? null : option.warning,
                options: option.default,
                ...( option.required ? { required: option.required } : {} ),
            },
            picked: option,
        } );
    }

    onBulkEdit() {
        if ( this.changesMade() && ! this.state.savingChanges ) {
            this.setState({
                savingChanges: true,
                progress: false,
            }, async () => {
                const data = await this.runBulkEdit();
                let result = false;
                if ( data && data.hasOwnProperty('result') )  {
                    result = data.result;
                }
                // A file to download takes the place of a result in words.
                const download = data && data.download && data.download.url ? data.download : false;

                // For add-ons that keep something of these on the page, like the nutrition check of the recipe editor.
                document.dispatchEvent( new CustomEvent( 'wprm:bulk-edited', { detail: { route: this.state.route, type: this.state.type } } ) );

                this.setState({
                    savingChanges: false,
                    progress: false,
                    result,
                    download,
                    downloaded: false,
                }, () => {
                    if ( 'function' === typeof this.props.args.saveCallback ) {
                        this.props.args.saveCallback();
                    }
                    if ( ! result && ! download ) {
                        this.props.maybeCloseModal();
                    }
                });
            });
        }
    }

    /**
     * Apply the action. Actions that change each item go in batches, so "select all that
     * match" on thousands of recipes doesn't make one request that runs out of time; actions
     * that make one thing of all of them (export, print, the AI reviews) get every id at once.
     *
     * @return {Promise<Object|false>} Answer of the last request, results in words joined.
     */
    async runBulkEdit() {
        const { route, type, ids, action } = this.state;

        if ( 'ingredient' === type && 'suggest-groups' === action.type ) {
            return applyShoppingGroups( action, progress => this.setState( { progress } ) );
        }

        if ( BULK_EDIT_ONCE.includes( action.type ) ) {
            return Api.manage.bulkEdit( route, type, ids, action );
        }

        const results = [];
        let last = false;
        for ( let start = 0; start < ids.length; start += BULK_EDIT_BATCH ) {
            const batch = ids.slice( start, start + BULK_EDIT_BATCH );
            if ( BULK_EDIT_BATCH < ids.length ) {
                this.setState( { progress: { done: start, total: ids.length } } );
            }
            const data = await Api.manage.bulkEdit( route, type, batch, action );
            if ( ! data ) {
                // No answer doesn't mean nothing happened: the request can have been done on the
                // server while its answer got lost. Say what's sure, and what isn't.
                results.push( this.describeFailedBatch( start, batch.length, ids.length ) );
                return { result: results.join( '<br/>' ) };
            }
            last = data;
            if ( data.result && ! results.includes( data.result ) ) {
                results.push( data.result );
            }
        }

        return results.length ? { ...last, result: results.join( '<br/>' ) } : last;
    }

    /**
     * Words for a batch without an answer.
     *
     * @param {number} done  How many were changed for sure, before this batch.
     * @param {number} size  How many were in this batch.
     * @param {number} total How many there were in all.
     * @return {string} Words.
     */
    describeFailedBatch( done, size, total ) {
        const parts = [];
        if ( done ) {
            parts.push( `${ __wprm( 'Done for the first' ) } ${ done.toLocaleString() } ${ __wprm( 'of' ) } ${ total.toLocaleString() }.` );
        }
        parts.push( `${ __wprm( 'No answer came back for the next' ) } ${ size.toLocaleString() }: ${ __wprm( 'they may or may not have been changed.' ) }` );
        const rest = total - done - size;
        if ( rest ) {
            parts.push( `${ __wprm( 'The other' ) } ${ rest.toLocaleString() } ${ __wprm( 'were not changed.' ) }` );
        }
        parts.push( __wprm( 'Check them before you try again, so nothing is done twice.' ) );
        return parts.join( ' ' );
    }

    allowCloseModal() {
        return ! this.state.savingChanges;
    }

    changesMade() {
        if ( ! this.state.action || ! this.state.action.type || this.state.action.editing ) {
            return false;
        } else {
            return Array.isArray( this.state.action.options ) && this.state.action.options.length === 0 ? false : true;
        }
    }

    render() {
        const action = actions.hasOwnProperty( this.state.type ) ? actions[ this.state.type ] : false;

        if ( ! action ) {
            return null;
        }

        const Actions = action.elem;
        const bulkEditLabel = this.props.args.title || `${ __wprm( 'Bulk Edit' ) } ${ this.state.ids.length } ${ action.label }`;

        const { result, download, downloaded, savingChanges } = this.state;
        // Step 1 lists the actions; step 2 is the chosen action.
        const opened = !! ( this.state.action && this.state.action.type );
        const danger = opened && false !== this.state.action.warning && ( 'delete' === this.state.action.type || 0 === `${ this.state.action.type }`.indexOf( 'delete-' ) );
        // The button says what it does, like "Print 25 recipes", or else the action's name.
        const count = opened && 'suggest-groups' === this.state.action.type ? this.state.action.options.length : this.state.ids.length;
        let actionLabel = opened ? this.state.action.label : bulkEditLabel;
        if ( opened && Array.isArray( this.state.action.button ) ) {
            actionLabel = formatText( 1 === count ? this.state.action.button[0] : this.state.action.button[1], { count } );
        }
        const downloadHeadingId = `${ this.props.titleId || 'wprm-admin-modal-bulk-edit' }-download`;
        let footer;
        if ( savingChanges ) {
            footer = this.state.progress
                ? <span className="wprm-admin-modal-bulk-edit-progress" role="status">{ `${ this.state.progress.done.toLocaleString() } ${ __wprm( 'of' ) } ${ this.state.progress.total.toLocaleString() } ${ __wprm( 'done' ) }` }<Loader /></span>
                : <Loader />;
        } else if ( download && ! downloaded ) {
            // A button that saves the file, where the button of every step before it was.
            footer = (
                <>
                    <button type="button" className="button button-compact" onClick={ this.props.maybeCloseModal }>{ __wprm( 'Close' ) }</button>
                    <a ref={ this.downloadButton } className="button button-primary button-compact wprm-admin-modal-bulk-edit-download-button" href={ download.url } download={ download.filename } aria-describedby={ downloadHeadingId } onClick={ this.onDownload }>
                        <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M8 2.5v8M4.75 7.5L8 10.75l3.25-3.25M3 13.5h10" /></svg>
                        { __wprm( 'Download file' ) }
                    </a>
                </>
            );
        } else if ( download ) {
            footer = <button ref={ this.downloadButton } type="button" className="button button-primary button-compact" aria-describedby={ downloadHeadingId } onClick={ this.props.maybeCloseModal }>{ __wprm( 'Done' ) }</button>;
        } else if ( false !== result ) {
            footer = <button type="button" className="button button-primary button-compact" onClick={ this.props.maybeCloseModal }>{ __wprm( 'Close' ) }</button>;
        } else if ( ! opened ) {
            // Pick an action, then open it.
            footer = <button type="button" className="button button-primary button-compact" disabled={ ! this.state.picked } onClick={ () => this.openAction( this.state.picked ) }>{ __wprm( 'Next' ) }</button>;
        } else if ( this.changesMade() && danger && ! this.state.action.required ) {
            footer = <button type="button" className="button button-compact button-primary wprm-admin-modal-bulk-edit-danger-button" onClick={ this.onBulkEdit }>{ actionLabel }</button>;
        } else if ( this.changesMade() ) {
            footer = <Button isPrimary required={ this.state.action.required } onClick={ this.onBulkEdit }>{ actionLabel }</Button>;
        } else {
            footer = <button type="button" className="button button-primary button-compact" disabled>{ actionLabel }</button>;
        }

        return (
            <DialogContents title={ bulkEditLabel } titleId={ this.props.titleId } onClose={ this.props.maybeCloseModal } busy={ savingChanges } footer={ footer }>
                { download ? (
                    <ExportDownload headingId={ downloadHeadingId } download={ download } downloaded={ downloaded } count={ count } />
                ) : false === result ? (
                    <div ref={ this.body } className="wprm-admin-modal-bulk-edit-step">
                        {
                            opened
                            &&
                            <div className="wprm-admin-modal-bulk-edit-step-header">
                                <button
                                    type="button"
                                    className="button-link wprm-admin-modal-bulk-edit-back"
                                    disabled={ savingChanges }
                                    onClick={ () => this.setState( { action: false } ) }
                                >
                                    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M10 3.5L5.5 8l4.5 4.5" /></svg>
                                    { __wprm( 'All actions' ) }
                                </button>
                                <h3 className="wprm-admin-modal-bulk-edit-step-title" tabIndex={ -1 }>{ this.state.action.label }</h3>
                                {
                                    ( this.state.action.describe || this.state.action.hint )
                                    &&
                                    <p className="wprm-admin-modal-bulk-edit-step-hint">{ this.state.action.describe || this.state.action.hint }</p>
                                }
                                {
                                    danger
                                    &&
                                    <p className="wprm-admin-modal-bulk-edit-warning">{ __wprm( 'This can’t be undone.' ) }</p>
                                }
                            </div>
                        }
                        <BulkEditStep.Provider value={ { step: opened ? 'options' : 'choose', picked: this.state.picked ? this.state.picked.value : false, open: this.openAction } }>
                            <fieldset className="wprm-admin-modal-bulk-edit-fields" disabled={ savingChanges }>
                                <SelectMenuContext.Provider value={ fixedDialogSelectMenu }>
                                    <Actions
                                        ids={ this.state.ids }
                                        action={ this.state.action }
                                        onSelectAction={ ( option ) => this.setState( { picked: option } ) }
                                        onActionChange={ ( action ) => this.setState( { action } ) }
                                    />
                                </SelectMenuContext.Provider>
                            </fieldset>
                        </BulkEditStep.Provider>
                    </div>
                ) : (
                    'suggest-groups' === this.state.action.type ? <div ref={ this.resultContent } tabIndex={ -1 }>{ result }</div> :
                    <div ref={ this.resultContent } tabIndex={ -1 } dangerouslySetInnerHTML={ { __html: result } } />
                ) }
            </DialogContents>
        );
    }
}
