import React, { Component, Fragment } from 'react';

import '../../../css/admin/modal/go-back.scss';

import Api from 'Shared/Api';
import { __wprm } from 'Shared/Translations';
import DialogContents from '../general/DialogContents';

const fill = ( text, values ) => text.replace( /%([a-z]+)%/g, ( match, key ) => ( Object.prototype.hasOwnProperty.call( values, key ) ? values[ key ] : match ) );

// The same rules as WordPress' is_email(), which decides on the site whether the address is sent:
// the line under the field must not promise an address the site then drops.
const looksLikeEmail = ( value ) => {
    const email = value.trim();
    const at = email.indexOf( '@', 1 );
    if ( 6 > email.length || 100 < email.length || -1 === at || at !== email.lastIndexOf( '@' ) ) {
        return false;
    }
    const local = email.slice( 0, at );
    const labels = email.slice( at + 1 ).split( '.' );
    return /^[a-zA-Z0-9!#$%&'*+/=?^_`{|}~.-]+$/.test( local )
        && 2 <= labels.length
        && labels.every( ( label ) => /^[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?$/.test( label ) );
};

const Check = () => (
    <svg className="wprm-go-back-icon wprm-go-back-icon-check" aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16"><path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
const Warning = () => (
    <svg className="wprm-go-back-icon wprm-go-back-icon-warning" aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 20 20"><path d="M10 2.5 18 17H2z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /><path d="M10 8v4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /><circle cx="10" cy="14.5" r="1" fill="currentColor" /></svg>
);

/**
 * "Go back to version 10.9" (mockup m2, docs/plans/archive/20.0.0-rollout.md part 5). Asks the site what
 * going back would do (GET rollout/go-back) and only offers the button when it can be done. After
 * it is done the page goes to Manage, now on the old version.
 *
 * Args: none.
 */
export default class GoBack extends Component {
    static dialogFrame = true;

    constructor( props ) {
        super( props );

        this.state = {
            plan: null,
            loadFailed: false,
            showRecipes: false,
            reason: '',
            text: '',
            contact: false,
            email: '',
            busy: false,
            done: false,
            error: null,
        };

        this.close = this.close.bind( this );
        this.load = this.load.bind( this );
        this.goBack = this.goBack.bind( this );
    }

    componentDidMount() {
        this.load();
    }

    load() {
        this.setState( { plan: null, loadFailed: false, error: null } );
        Api.rollout.getGoBackPlan( { onFailure: () => this.setState( { loadFailed: true } ) } ).then( ( plan ) => {
            if ( plan ) {
                // The person's own address, ready for when they tick "You may contact me about this".
                // Only the first time: after "Try again" the field keeps what they left in it, also nothing.
                const firstPlan = ! this.emailFilled;
                this.emailFilled = true;
                this.setState( ( state ) => ( { plan, email: firstPlan ? ( plan.reason && plan.reason.email ) || '' : state.email } ) );
            } else {
                this.setState( { loadFailed: true } );
            }
        } );
    }

    // Leaving the page while plugins are being replaced would leave the person without an answer.
    hasUnsavedChanges() {
        return this.state.busy;
    }

    allowCloseModal() {
        return ! this.state.busy;
    }

    close() {
        if ( ! this.state.busy ) {
            this.props.maybeCloseModal();
        }
    }

    goBack() {
        const { reason, text, contact, email } = this.state;
        // An address is only sent with an answer, and only when the box is ticked.
        const withContact = !! ( contact && ( reason || text.trim() ) && looksLikeEmail( email ) );
        this.setState( { busy: true, error: null } );

        Api.rollout.goBack( { reason, text: text.trim(), contact: withContact, email: withContact ? email.trim() : '' }, {
            onFailure: () => this.setState( {
                busy: false,
                error: { message: __wprm( 'The site did not answer. Reload this page to see which version the plugins are on now.' ), actions: [] },
            } ),
        } ).then( ( result ) => {
            if ( ! result ) {
                return;
            }
            if ( result.done ) {
                // Let the modal's beforeunload check see that the installation has finished.
                this.setState( { busy: false, done: true }, () => {
                    window.location.href = result.redirect || this.state.plan.manageUrl;
                } );
                return;
            }
            this.setState( { busy: false, error: result.error || { message: __wprm( 'Going back did not work.' ), actions: [] } } );
        } );
    }

    renderSteps( plan ) {
        const target = plan.target;
        const both = 'back' === plan.paid;

        return (
            <ul className="wprm-go-back-list">
                <li>
                    <Check />
                    <span>
                        {
                            both
                            ? <Fragment><strong>WP Recipe Maker</strong> { __wprm( 'and' ) } <strong>WP Recipe Maker Premium</strong> { fill( __wprm( 'both go back to %version%.' ), { version: target } ) }</Fragment>
                            : <Fragment><strong>WP Recipe Maker</strong> { fill( __wprm( 'goes back to %version%.' ), { version: target } ) }</Fragment>
                        }
                    </span>
                </li>
                {
                    'stays' === plan.paid
                    &&
                    <li>
                        <Check />
                        <span><strong>WP Recipe Maker Premium</strong> { fill( __wprm( 'is already on %version% and stays there.' ), { version: plan.paidVersion } ) }</span>
                    </li>
                }
                <li>
                    <Check />
                    <span>{ both || 'stays' === plan.paid ? __wprm( 'Automatic updates for both are switched off, so they stay there.' ) : __wprm( 'Its automatic updates are switched off, so it stays there.' ) }</span>
                </li>
                <li>
                    <Check />
                    <span>{ fill( __wprm( 'Update to %version% again whenever it suits you, from the Plugins page.' ), { version: plan.current } ) }</span>
                </li>
            </ul>
        );
    }

    renderOnSite( plan ) {
        const { tips, templates, siteStyles, multipleTimes } = plan.onSite;

        if ( ! tips.count && ! templates.count && ! siteStyles && ! multipleTimes ) {
            return null;
        }

        return (
            <Fragment>
                <h3 className="wprm-go-back-heading">{ __wprm( 'On this site' ) }</h3>
                <ul className="wprm-go-back-list">
                    {
                        0 < tips.count
                        &&
                        <li>
                            <Warning />
                            <span>
                                <strong>{ 1 === tips.count ? __wprm( '1 recipe' ) : fill( __wprm( '%count% recipes' ), { count: tips.count } ) }</strong>
                                { ' ' }
                                { 1 === tips.count ? __wprm( 'uses tip labels or new tip styles. It loses those when saved in 10.9.' ) : __wprm( 'use tip labels or new tip styles. They lose those when saved in 10.9.' ) }
                                { ' ' }
                                <button
                                    type="button"
                                    className="button-link"
                                    aria-expanded={ this.state.showRecipes }
                                    aria-controls="wprm-go-back-recipes"
                                    onClick={ () => this.setState( { showRecipes: ! this.state.showRecipes } ) }
                                >{ this.state.showRecipes ? __wprm( 'Hide them' ) : __wprm( 'Show them' ) }</button>
                                {
                                    this.state.showRecipes
                                    &&
                                    <ul className="wprm-go-back-recipes" id="wprm-go-back-recipes">
                                        { tips.recipes.map( ( recipe ) => (
                                            <li key={ recipe.id }><a href={ recipe.url } target="_blank" rel="noopener noreferrer">{ recipe.name }</a></li>
                                        ) ) }
                                        {
                                            tips.count > tips.recipes.length
                                            &&
                                            <li>{ fill( __wprm( 'and %count% more' ), { count: tips.count - tips.recipes.length } ) }</li>
                                        }
                                    </ul>
                                }
                            </span>
                        </li>
                    }
                    {
                        0 < multipleTimes
                        &&
                        <li>
                            <Warning />
                            <span>
                                { 1 === multipleTimes ? __wprm( '1 recipe has more than one custom time.' ) : fill( __wprm( '%count% recipes have more than one custom time.' ), { count: multipleTimes } ) }
                                { ' ' }
                                { __wprm( 'Version 10.9 shows only the first custom time. The others stay saved and reappear when you update again.' ) }
                            </span>
                        </li>
                    }
                    {
                        0 < templates.count
                        &&
                        <li>
                            <Warning />
                            <span>
                                <strong>{ 1 === templates.count ? __wprm( '1 template' ) : fill( __wprm( '%count% templates' ), { count: templates.count } ) }</strong>
                                { ' ' }
                                { 1 === templates.count ? __wprm( 'was changed in the new Template Editor. Don\'t edit it in 10.9.' ) : __wprm( 'were changed in the new Template Editor. Don\'t edit them in 10.9.' ) }
                                <span className="wprm-go-back-muted"> ({ templates.names.join( ', ' ) })</span>
                            </span>
                        </li>
                    }
                    {
                        siteStyles
                        &&
                        <li>
                            <Warning />
                            <span>
                                <strong>{ __wprm( 'The fonts and colours set for the whole site' ) }</strong>
                                { ' ' }
                                { fill( __wprm( 'in the Template Editor aren\'t used by 10.9: visitors see each template\'s own fonts and colours again. They come back when you update to %version% again.' ), { version: plan.current } ) }
                            </span>
                        </li>
                    }
                </ul>
            </Fragment>
        );
    }

    renderReason( plan ) {
        if ( ! plan.reason || ! plan.reason.enabled ) {
            return null;
        }

        const { contact, email } = this.state;
        const hasAnswer = !! ( this.state.reason || this.state.text.trim() );

        return (
            <fieldset className="wprm-go-back-reason" disabled={ this.state.busy }>
                <legend className="wprm-go-back-heading">
                    { __wprm( 'What makes you go back?' ) } <span className="wprm-go-back-muted">{ __wprm( '(optional)' ) }</span>
                </legend>
                <div className="wprm-go-back-reasons">
                    { plan.reasons.map( ( reason ) => (
                        <label key={ reason.key }>
                            <input
                                type="radio"
                                name="wprm-go-back-reason"
                                value={ reason.key }
                                checked={ this.state.reason === reason.key }
                                onChange={ () => this.setState( { reason: reason.key } ) }
                            />
                            { reason.label }
                        </label>
                    ) ) }
                </div>
                <textarea
                    className="wprm-go-back-text"
                    rows="2"
                    maxLength="1000"
                    aria-label={ __wprm( 'Tell us more' ) }
                    placeholder={ __wprm( 'Tell us more…' ) }
                    value={ this.state.text }
                    onChange={ ( event ) => this.setState( { text: event.target.value } ) }
                />
                {
                    hasAnswer
                    &&
                    <div className="wprm-go-back-contact">
                        <label>
                            <input
                                type="checkbox"
                                checked={ contact }
                                onChange={ ( event ) => this.setState( { contact: event.target.checked } ) }
                            />
                            { __wprm( 'You may contact me about this' ) }
                        </label>
                        {
                            contact
                            &&
                            <input
                                type="email"
                                className="wprm-go-back-email"
                                aria-label={ __wprm( 'Your email address' ) }
                                aria-describedby={ ! looksLikeEmail( email ) ? 'wprm-go-back-email-note' : undefined }
                                placeholder={ __wprm( 'Your email address' ) }
                                maxLength="100"
                                autoComplete="email"
                                value={ email }
                                onChange={ ( event ) => this.setState( { email: event.target.value } ) }
                            />
                        }
                        {
                            contact && ! looksLikeEmail( email )
                            &&
                            <span className="wprm-go-back-muted" id="wprm-go-back-email-note" role="status">{ __wprm( 'This is not a full email address yet, so none is sent.' ) }</span>
                        }
                    </div>
                }
                <p className="wprm-go-back-muted">
                    { fill( __wprm( 'Only sent when you pick an answer or type something. It goes to %recipient%: your answer, the versions of WordPress, PHP and the plugins, and the site language.' ), { recipient: plan.reason.recipient } ) }
                    { ' ' }
                    { hasAnswer && contact && looksLikeEmail( email ) ? __wprm( 'Your email address is sent along. Your site address is not.' ) : __wprm( 'Your site address and email address are not sent.' ) }
                </p>
            </fieldset>
        );
    }

    renderActions( actions ) {
        if ( ! actions || ! actions.length ) {
            return null;
        }
        return (
            <p className="wprm-go-back-problem-actions">
                { actions.map( ( action, index ) => {
                    if ( action.retry ) {
                        return <button key={ index } type="button" className="button button-compact" onClick={ this.load }>{ action.label }</button>;
                    }
                    return (
                        <a
                            key={ index }
                            className="button button-compact"
                            href={ action.url }
                            target={ action.external ? '_blank' : undefined }
                            rel={ action.external ? 'noopener noreferrer' : undefined }
                        >{ action.label }</a>
                    );
                } ) }
            </p>
        );
    }

    renderBody() {
        const { plan, loadFailed, error } = this.state;

        if ( loadFailed ) {
            return (
                <div className="wprm-go-back-problem" role="alert">
                    <p>{ __wprm( 'What going back would do could not be checked.' ) }</p>
                    <p><button type="button" className="button button-compact" onClick={ this.load }>{ __wprm( 'Try again' ) }</button></p>
                </div>
            );
        }
        if ( ! plan ) {
            return <p className="wprm-go-back-muted" role="status">{ __wprm( 'Checking this site…' ) }</p>;
        }
        if ( plan.refusal ) {
            return (
                <div className="wprm-go-back-problem" role="alert">
                    <p>{ plan.refusal.message }</p>
                </div>
            );
        }

        return (
            <Fragment>
                <p>{ fill( __wprm( 'This puts version %version% back on this site. Your recipes stay as they are.' ), { version: plan.target } ) }</p>
                {
                    plan.problem
                    ? (
                        <div className="wprm-go-back-problem" role="alert">
                            <p>{ plan.problem.message }</p>
                            { this.renderActions( plan.problem.actions ) }
                        </div>
                    )
                    : this.renderSteps( plan )
                }
                { ! plan.problem && this.renderOnSite( plan ) }
                { ! plan.problem && this.renderReason( plan ) }
                {
                    error
                    &&
                    <div className="wprm-go-back-problem" role="alert">
                        <p>{ error.message }</p>
                        { this.renderActions( error.actions ) }
                    </div>
                }
            </Fragment>
        );
    }

    render() {
        const { plan, busy, done } = this.state;
        const canGo = plan && ! plan.refusal && ! plan.problem;

        return (
            <DialogContents
                titleId={ this.props.titleId }
                title={ fill( __wprm( 'Go back to version %version%' ), { version: plan ? plan.target.split( '.' ).slice( 0, 2 ).join( '.' ) : '10.9' } ) }
                onClose={ this.close }
                busy={ busy }
                footer={
                    <div className="wprm-go-back-footer">
                        {
                            canGo
                            &&
                            <button type="button" className="button button-primary" onClick={ this.goBack } disabled={ busy || done }>
                                { busy || done ? __wprm( 'Going back…' ) : fill( __wprm( 'Go back to %version%' ), { version: plan.target } ) }
                            </button>
                        }
                        <button type="button" className="button" onClick={ this.close } disabled={ busy }>{ plan && plan.current ? fill( __wprm( 'Stay on %version%' ), { version: plan.current } ) : __wprm( 'Stay on this version' ) }</button>
                        { canGo && <span className="wprm-go-back-muted wprm-go-back-time" role="status">{ busy ? __wprm( 'Don\'t close this page. This takes about a minute.' ) : __wprm( 'Takes about a minute' ) }</span> }
                    </div>
                }
            >
                <div className="wprm-go-back">
                    { this.renderBody() }
                </div>
            </DialogContents>
        );
    }
}
