import React, { Component, Fragment } from 'react';

import '../../../css/admin/modal/add-recipe-to-post.scss';

import Api from 'Shared/Api';
import { formatText } from 'Shared/placeholders';
import RequestFailureInline from 'Shared/RequestFailureInline';
import { __wprm } from 'Shared/Translations';
import DialogContents from '../general/DialogContents';

import Picker from '../select/Picker';
import { postSource } from '../select/sources';

/**
 * Put a recipe in a post: a new draft post with the recipe, or at the end of a post that exists.
 * Opened from Manage and the dashboard after a new recipe was saved, and from Manage's SEO
 * column for a recipe that is in no post (`notInPost`).
 *
 * `WPRM_Modal.open( 'add-recipe-to-post', args )`:
 * - `recipeId`      The recipe.
 * - `recipeName`    Optional, for the text at the top.
 * - `notInPost`     The recipe is in no post yet: says why that matters.
 * - `closeCallback` Called after the window closed (App.js), also when it was left without a choice.
 *
 * Creating a post and editing it, or adding to a post, goes to that post's edit page. "Create and
 * stay here" creates the draft and closes the window.
 */
export default class AddRecipeToPost extends Component {
    static dialogFrame = true;

    constructor(props) {
        super(props);

        this.state = {
            // 'new' or 'existing'.
            where: 'new',
            post: null,
            // What runs: false, 'edit', 'stay' or 'add'.
            busy: false,
            // A failure: null when nothing failed, else { action, failure } (failure false without details).
            failed: null,
        };

        this.source = postSource();
        this.form = React.createRef();
        this.failure = React.createRef();

        this.submit = this.submit.bind(this);
        this.allowCloseModal = this.allowCloseModal.bind(this);
    }

    componentDidMount() {
        // react-modal focuses the window after it opened; the first choice takes it over.
        this.focusTimer = setTimeout( () => {
            const form = this.form.current;
            const first = form ? form.querySelector( 'input[type="radio"]:checked' ) : null;

            if ( first && ! form.contains( document.activeElement ) ) {
                first.focus();
            }
        }, 0 );
    }

    componentWillUnmount() {
        this.unmounted = true;
        clearTimeout( this.focusTimer );
    }

    /**
     * Called by App.js before the window closes: not while a post is created or changed.
     *
     * @return {boolean}
     */
    allowCloseModal() {
        return ! this.state.busy;
    }

    /**
     * Run one of the actions.
     *
     * @param {string} action 'edit' and 'stay' create a post, 'add' adds to the picked one.
     */
    run( action ) {
        const recipeId = this.props.args.recipeId;

        if ( this.state.busy || ! recipeId || ( 'add' === action && ! this.state.post ) ) {
            return;
        }

        let failure = false;
        const options = { onFailure: ( description ) => { failure = description; } };
        const request = 'add' === action
            ? Api.recipe.addRecipeToPost( recipeId, this.state.post.id, options )
            : Api.recipe.createPostForRecipe( recipeId, options );

        this.setState( { busy: action, failed: null }, () => {
            request.then( ( data ) => {
                if ( this.unmounted ) {
                    return;
                }

                if ( ! data || ! data.editLink ) {
                    this.setState( { busy: false, failed: { action, failure } }, () => this.focusFailure() );
                    return;
                }

                if ( 'stay' === action ) {
                    this.setState( { busy: false }, () => this.props.maybeCloseModal() );
                    return;
                }

                // Stays busy while the edit page loads.
                window.location.href = data.editLink;
            } );
        } );
    }

    /**
     * The title held the focus while the buttons couldn't be used: after a failure it goes to
     * the failure's first action (Try again, or Log in again), so the next key press can retry.
     */
    focusFailure() {
        const active = document.activeElement;
        const lost = ! active || active === document.body || 'H2' === active.tagName || 'dialog' === active.getAttribute( 'role' );
        const action = this.failure.current ? this.failure.current.querySelector( '.wprm-request-failure-status-actions a, .wprm-request-failure-status-actions button' ) : null;

        if ( lost && action ) {
            action.focus();
        }
    }

    submit( event ) {
        if ( event ) {
            event.preventDefault();
        }

        this.run( 'existing' === this.state.where ? 'add' : 'edit' );
    }

    renderIntro() {
        const { args } = this.props;

        if ( args.notInPost ) {
            return <p className="wprm-admin-modal-add-recipe-to-post-intro">{ __wprm( 'This recipe is not in a post yet, so search engines can\'t see its recipe details. Add it to a post to fix that.' ) }</p>;
        }

        return (
            <p className="wprm-admin-modal-add-recipe-to-post-intro">
                {
                    args.recipeName
                    ? formatText( __wprm( '“%name%” is saved. Visitors see it once it is in a post.' ), { name: args.recipeName } )
                    : __wprm( 'Your recipe is saved. Visitors see it once it is in a post.' )
                }
            </p>
        );
    }

    renderFailure() {
        const { failed } = this.state;

        if ( ! failed ) {
            return null;
        }

        const lead = 'add' === failed.action ? __wprm( 'Couldn\'t add the recipe: %reason%' ) : __wprm( 'Couldn\'t create the post: %reason%' );
        const fallback = 'add' === failed.action ? __wprm( 'Couldn\'t add the recipe.' ) : __wprm( 'Couldn\'t create the post.' );

        return (
            <span className="wprm-admin-modal-add-recipe-to-post-error" ref={ this.failure }>
                <RequestFailureInline as="span" failure={ failed.failure || null } lead={ lead } fallback={ fallback } onRetry={ () => this.run( failed.action ) } />
            </span>
        );
    }

    render() {
        const { where, post, busy } = this.state;
        const titleId = this.props.titleId || 'wprm-admin-modal-add-recipe-to-post-title';
        const idPrefix = titleId.replace( /-title$/, '' );
        const formId = `${ idPrefix }-form`;
        const choices = [
            { value: 'new', label: __wprm( 'A new post' ), hint: __wprm( 'A draft post with this recipe in it.' ) },
            { value: 'existing', label: __wprm( 'A post that already exists' ), hint: __wprm( 'The recipe is added at the end of that post.' ) },
        ];

        return (
            <DialogContents
                titleId={ titleId }
                title={ __wprm( 'Add the recipe to a post' ) }
                onClose={ () => this.props.maybeCloseModal() }
                busy={ !! busy }
                footer={
                    <Fragment>
                        { this.renderFailure() }
                        <button type="button" className="button button-compact" onClick={ () => this.props.maybeCloseModal() } disabled={ !! busy }>{ __wprm( 'Not now' ) }</button>
                        {
                            'new' === where
                            ?
                            <Fragment>
                                <button type="button" className="button button-compact" onClick={ () => this.run( 'stay' ) } disabled={ !! busy }>
                                    { 'stay' === busy ? __wprm( 'Creating…' ) : __wprm( 'Create and stay here' ) }
                                </button>
                                <button type="submit" form={ formId } className="button button-primary button-compact" disabled={ !! busy }>
                                    { 'edit' === busy ? __wprm( 'Creating…' ) : __wprm( 'Create and edit post' ) }
                                </button>
                            </Fragment>
                            :
                            <button type="submit" form={ formId } className="button button-primary button-compact" disabled={ !! busy || ! post }>
                                { 'add' === busy ? __wprm( 'Adding…' ) : __wprm( 'Add and edit post' ) }
                            </button>
                        }
                    </Fragment>
                }
            >
                <form
                    ref={ this.form }
                    id={ formId }
                    className="wprm-admin-modal-add-recipe-to-post-form"
                    onSubmit={ this.submit }
                    onKeyDown={ ( event ) => {
                        // Adding changes a post that exists, so only "Add and edit post" does it,
                        // never Enter in the choices (picking a post is Enter in the search field).
                        if ( 'Enter' === event.key && 'existing' === this.state.where && 'INPUT' === event.target.tagName ) {
                            event.preventDefault();
                        }
                    } }
                    // Nothing changes while the post is created or changed.
                    inert={ busy ? '' : undefined }
                >
                    { this.renderIntro() }
                    <fieldset className="wprm-admin-modal-add-recipe-to-post-choices">
                        <legend>{ __wprm( 'Where should it go?' ) }</legend>
                        {
                            choices.map( ( choice ) => (
                                <label
                                    key={ choice.value }
                                    className={ `wprm-admin-modal-add-recipe-to-post-choice${ where === choice.value ? ' wprm-admin-modal-add-recipe-to-post-choice-picked' : '' }` }
                                >
                                    <input
                                        type="radio"
                                        name={ `${ idPrefix }-where` }
                                        value={ choice.value }
                                        checked={ where === choice.value }
                                        onChange={ () => this.setState( { where: choice.value, failed: null } ) }
                                    />
                                    <span className="wprm-admin-modal-add-recipe-to-post-choice-text">
                                        <span className="wprm-admin-modal-add-recipe-to-post-choice-label">{ choice.label }</span>
                                        <span className="wprm-admin-modal-add-recipe-to-post-choice-hint">{ choice.hint }</span>
                                    </span>
                                    {
                                        // The check says it to the eye; the radio says it to a screen reader.
                                        where === choice.value
                                        &&
                                        <svg className="wprm-admin-modal-add-recipe-to-post-choice-check" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M4.5 10.5l3.5 3.5 7.5-8" /></svg>
                                    }
                                </label>
                            ) )
                        }
                    </fieldset>
                    {
                        'existing' === where
                        &&
                        <div className="wprm-admin-modal-add-recipe-to-post-picker">
                            <Picker
                                source={ this.source }
                                value={ post }
                                onChange={ ( picked ) => this.setState( { post: picked, failed: null } ) }
                                // Enter and a double click pick the post, like a click. Adding it is
                                // the separate "Add and edit post", as it changes that post.
                                enterConfirms
                                onConfirm={ ( picked ) => this.setState( { post: picked, failed: null } ) }
                                idPrefix={ `${ idPrefix }-picker` }
                                label={ __wprm( 'Find a post' ) }
                                placeholder={ __wprm( 'Search by title or ID' ) }
                            />
                        </div>
                    }
                </form>
            </DialogContents>
        );
    }
}
