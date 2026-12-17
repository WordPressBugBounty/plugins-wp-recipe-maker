import './public-path';
import { __wprm } from '../shared/Translations';

window.WPRecipeMaker = window.WPRecipeMaker || {};
// The action whose prompt is loading, if any.
let pending = null;

// Only places the server offers on this page ask; anything else goes ahead at once.
const offered = ( placement, kind = 'gate' ) => {
    const config = wprm_public.email_collection;
    return !! ( config && config.enabled && config.places && 'string' === typeof placement && config.places.hasOwnProperty( placement ) && ( config.places[ placement ].kind || 'gate' ) === kind );
};
// Keep the form renderer and its CSS out of pages that never use collection.
const loadFeature = () => import( /* webpackChunkName: "public-feature-email-collection" */ './email-collection' );
// Collections and PDF buttons may not hand over the clicked element.
const triggerFor = options => ( options && options.trigger && options.trigger.setAttribute ? options.trigger : null );
// An action: its place, recipe and clicked element. A repeated click of the same button is the same action.
// A caller that cannot hand over the clicked element names the action instead (options.action).
const actionOf = ( placement, options ) => ( { placement, recipeId: parseInt( options && options.recipeId ) || 0, trigger: triggerFor( options ), name: options && 'string' === typeof options.action ? options.action : null } );
const sameAction = ( a, b ) => a.placement === b.placement && a.recipeId === b.recipeId && ( null === a.name && null === b.name ? a.trigger === b.trigger : a.name === b.name );

/**
 * Ask for a newsletter signup before an action, if this place asks on this page.
 *
 * Returns false when the caller should go ahead right away. Returns true when
 * the prompt takes over: resume( handoff ) is then called exactly once when the
 * action may continue, also after any failure or timeout. handoff is undefined,
 * { window } (a tab reserved during the reader's click) or { tryNewTab: true }.
 * While a prompt is loading or open, the same action again returns true and is
 * continued by its first call; another action returns false and goes ahead.
 *
 * @param {string}   placement Place ID, like before_print or before_pdf_download.
 * @param {Object}   options   trigger (clicked element), recipeId, printUrl, newTab, action (name, see actionOf).
 * @param {Function} resume    Continues the action.
 */
const ask = ( placement, options, resume ) => {
    // A place the reader starts (like "Email me this recipe") never asks before an action.
    if ( ! offered( placement ) || 'function' !== typeof resume ) return false;
    const action = actionOf( placement, options );
    // While a prompt loads, the same action again keeps waiting for it (its first click
    // continues it); any other action goes ahead at once, without a prompt of its own.
    if ( pending ) return sameAction( pending, action );
    pending = action;
    const trigger = action.trigger;
    if ( trigger ) trigger.setAttribute( 'aria-busy', 'true' );
    let settled = false;
    const finish = loaded => {
        if ( settled ) return;
        settled = true;
        clearTimeout( timer );
        pending = null;
        if ( trigger ) trigger.removeAttribute( 'aria-busy' );
        let prompted = false;
        try {
            const feature = WPRecipeMaker.emailCollection;
            prompted = loaded && feature.ask !== ask && feature.ask( placement, options, resume );
        }
        catch ( error ) { /* A failed feature must not stop the action. */ }
        if ( ! prompted ) resume( { tryNewTab: true } );
    };
    const timer = setTimeout( () => finish( false ), 5000 );
    loadFeature().then( () => finish( true ), () => finish( false ) );
    return true;
};

// "Email me this recipe": the button only loads the form when clicked.
let emailLoading = false;
// Said next to the button when the form cannot be loaded; gone at the next click.
const emailNotice = ( trigger, text ) => {
    const next = trigger.nextElementSibling;
    if ( next && next.classList.contains( 'wprm-recipe-email-me-notice' ) ) next.remove();
    if ( ! text ) return;
    const notice = document.createElement( 'span' );
    notice.className = 'wprm-recipe-email-me-notice';
    notice.setAttribute( 'role', 'alert' );
    notice.textContent = text;
    trigger.insertAdjacentElement( 'afterend', notice );
};
const emailRecipe = ( trigger, recipeId ) => {
    if ( ! offered( 'email_recipe', 'request' ) || emailLoading || pending ) return false;
    emailLoading = true;
    trigger.setAttribute( 'aria-busy', 'true' );
    const done = () => { emailLoading = false; trigger.removeAttribute( 'aria-busy' ); };
    loadFeature().then( () => {
        done();
        const feature = WPRecipeMaker.emailCollection;
        if ( feature.emailRecipe !== emailRecipe ) feature.emailRecipe( trigger, recipeId );
    }, () => {
        done();
        emailNotice( trigger, __wprm( 'This recipe cannot be emailed right now. Please try again later.' ) );
    } );
    return true;
};
document.addEventListener( 'click', event => {
    const trigger = event.target && event.target.closest ? event.target.closest( '.wprm-recipe-email-me' ) : null;
    if ( trigger ) {
        event.preventDefault();
        // Also once the form is loaded (through another button): what was said about an earlier try no longer holds.
        emailNotice( trigger, '' );
        WPRecipeMaker.emailCollection.emailRecipe( trigger, parseInt( trigger.dataset.recipeId ) || 0 );
    }
} );

window.WPRecipeMaker.emailCollection = {
    ask,
    emailRecipe,
    // Print buttons in the free plugin (assets/js/public/print.js).
    maybePrompt: ( trigger, recipeId, printUrl, resume ) => ask( 'before_print', { trigger, recipeId, printUrl }, resume ),
};
