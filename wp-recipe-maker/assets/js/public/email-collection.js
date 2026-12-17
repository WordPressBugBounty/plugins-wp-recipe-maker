import { createEmailForm } from '../shared/email-form';
import { emailPlaces } from '../shared/email-collection-places';
import { __wprm } from '../shared/Translations';

window.WPRecipeMaker = window.WPRecipeMaker || {};
let active = null;
let completedThisPage = false;

// The nonce only for signed-in readers. A visitor's nonce in a cached page goes stale,
// and WordPress refuses a request with a stale nonce that it accepts without one.
const headers = () => ( {
    'Content-Type': 'application/json',
    ...( 0 < parseInt( wprm_public.user ) && wprm_public.api_nonce ? { 'X-WP-Nonce': wprm_public.api_nonce } : {} ),
} );
const newSubmission = () => {
    const bytes = new Uint8Array( 16 );
    window.crypto.getRandomValues( bytes );
    return Array.from( bytes, value => value.toString( 16 ).padStart( 2, '0' ) ).join( '' );
};
// Reserve the tab the action opens while the reader's click still allows it.
const reserveWindow = state => {
    const newTab = 'boolean' === typeof state.options.newTab ? state.options.newTab : !! wprm_public.settings.print_new_tab;
    const opened = newTab ? window.open( '', '_blank' ) : null;
    if ( opened ) {
        opened.document.title = state.place.preparing();
        opened.document.body.textContent = state.place.preparing();
    }
    return { window: opened };
};
// The form issued with the page, with the look every place shares.
const pageForm = ( config, placement ) => ( { ...config.places[ placement ], appearance: config.appearance } );

function cleanup( state, closeWindow = true ) {
    if ( active === state ) active = null;
    state.controller.abort();
    clearTimeout( state.timer );
    if ( closeWindow && state.handoff && state.handoff.window && ! state.handoff.window.closed ) state.handoff.window.close();
    if ( state.dialog ) state.dialog.remove();
    ( state.inert || [] ).forEach( ( [ node, previous ] ) => { node.inert = previous; } );
    if ( state.trigger ) {
        state.trigger.removeAttribute( 'aria-busy' );
        if ( state.trigger.isConnected ) state.trigger.focus();
    }
}

// The dialog both kinds of places use: focus moves in, Escape and the close control close it,
// Tab stays inside, and cleanup() gives focus back to the button that opened it.
function ensureDialog( state ) {
    if ( ! state.dialog ) {
        state.dialog = document.createElement( 'dialog' );
        state.dialog.className = 'wprm-email-dialog';
        state.dialog.setAttribute( 'role', 'dialog' );
        state.dialog.setAttribute( 'aria-modal', 'true' );
        const context = state.trigger ? state.trigger.closest( '.wprm-recipe' ) || state.trigger : document.body;
        state.dialog.style.fontFamily = window.getComputedStyle( context ).fontFamily;
        state.dialog.addEventListener( 'cancel', event => { event.preventDefault(); cleanup( state ); } );
        state.dialog.addEventListener( 'keydown', event => {
            if ( 'Escape' === event.key ) { event.preventDefault(); cleanup( state ); }
            if ( 'Tab' === event.key ) {
                const focusable = Array.from( state.dialog.querySelectorAll( 'button:not(:disabled), input:not(:disabled):not([tabindex="-1"]), a[href]' ) );
                const first = focusable[0], last = focusable[focusable.length - 1];
                if ( event.shiftKey && document.activeElement === first ) { event.preventDefault(); last.focus(); }
                else if ( ! event.shiftKey && document.activeElement === last ) { event.preventDefault(); first.focus(); }
            }
        } );
        document.body.appendChild( state.dialog );
    }
}

// Show the dialog with a rendered form, labelled by its heading.
function presentDialog( state, ui, label ) {
    state.dialog.replaceChildren( ui.root );
    if ( ui.heading.textContent.trim() ) {
        state.dialog.setAttribute( 'aria-labelledby', ui.heading.id );
        state.dialog.removeAttribute( 'aria-label' );
    } else {
        state.dialog.removeAttribute( 'aria-labelledby' );
        state.dialog.setAttribute( 'aria-label', label );
    }
    state.dialog.setAttribute( 'aria-describedby', ui.description.id );
}

function openDialog( state ) {
    if ( ! state.dialog.open ) {
        if ( state.dialog.showModal ) state.dialog.showModal();
        else {
            state.dialog.setAttribute( 'open', '' );
            state.dialog.classList.add( 'wprm-email-fallback' );
            state.inert = Array.from( document.body.children ).filter( node => node !== state.dialog ).map( node => [ node, node.inert ] );
            state.inert.forEach( ( [ node ] ) => { node.inert = true; } );
        }
    }
}

function showForm( state, model, message = '', previousEmail = '' ) {
    state.model = model;
    ensureDialog( state );
    const finish = handoff => {
        if ( active !== state ) return;
        completedThisPage = true;
        cleanup( state, false );
        state.resume( handoff );
    };
    const ui = createEmailForm( model, {
        onClose: () => cleanup( state ),
        onSkip: () => finish( state.handoff || reserveWindow( state ) ),
        onSubmit: async fields => {
            if ( state.saving ) return;
            state.saving = true;
            // A retry of the same submitted address uses the same id. Editing it
            // represents a fresh request, including after a rejected revision.
            if ( fields.email !== state.submittedEmail || ! state.submissionId ) {
                state.submissionId = newSubmission();
                state.submittedEmail = fields.email;
            }
            state.handoff = reserveWindow( state );
            ui.setBusy( true );
            ui.setMessage( '' );
            state.controller = new AbortController();
            state.timer = setTimeout( () => state.controller.abort(), 12000 );
            try {
                // The place the form was shown in; a place without a recipe sends none.
                const body = { ...fields, revision: state.model.revision, placement: state.placement, post_id: state.postId, submission_id: state.submissionId };
                if ( state.place.recipe ) body.recipe_id = state.recipeId;
                const response = await fetch( state.config.endpoints.signup, {
                    method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: headers(), signal: state.controller.signal,
                    body: JSON.stringify( body ),
                } );
                const result = await response.json();
                if ( active !== state ) return;
                if ( response.ok && 'received' === result.status ) return finish( state.handoff );
                if ( state.handoff.window && ! state.handoff.window.closed ) state.handoff.window.close();
                state.handoff = null;
                if ( 409 === response.status && result.data && result.data.form ) {
                    state.submissionId = null;
                    if ( result.data.form.locale !== state.model.locale || result.data.form.placement !== state.placement ) {
                        ui.setMessage( state.place.messages().reload );
                    } else {
                        showForm( state, result.data.form, __wprm( 'The signup details have changed. Please review them and submit again if you agree.' ), fields.email );
                    }
                } else if ( 403 === response.status || 503 === response.status ) {
                    // Not available here, or temporarily (503: the server cannot enforce
                    // its signup limit). Retrying will not help; the action still does.
                    ui.setMessage( state.place.messages().unavailable );
                } else {
                    ui.setMessage( result.message || state.place.messages().failed, 400 === response.status );
                }
            } catch ( error ) {
                if ( active !== state ) return;
                if ( state.handoff && state.handoff.window && ! state.handoff.window.closed ) state.handoff.window.close();
                state.handoff = null;
                ui.setMessage( state.place.messages().unconfirmed );
            } finally {
                clearTimeout( state.timer );
                state.saving = false;
                ui.setBusy( false );
            }
        },
    } );
    presentDialog( state, ui, __wprm( 'Newsletter signup' ) );
    ui.email.value = previousEmail;
    if ( message ) ui.setMessage( message );
    openDialog( state );
    ui.email.focus();
}

/**
 * "Email me this recipe": the reader enters an address and gets the recipe by email.
 *
 * Nothing continues afterwards and there is no skip button: sending, sent (the
 * confirmation and a close button), failed (the reader can try again), changed
 * wording (409, like a signup) and refused or limited (one calm message).
 * The newsletter checkbox is never ticked in advance.
 *
 * @param {Object} state   trigger, recipeId, postId, place, placement, config.
 * @param {Object} model   Form of the place (page data or a 409 replacement).
 * @param {string} message Optional message to show.
 * @param {string} previousEmail Address to keep after a 409.
 */
function showRequestForm( state, model, message = '', previousEmail = '' ) {
    state.model = model;
    ensureDialog( state );
    const ui = createEmailForm( model, {
        onClose: () => cleanup( state ),
        onSubmit: async fields => {
            if ( state.saving ) return;
            state.saving = true;
            const messages = state.place.messages();
            if ( fields.email !== state.submittedEmail || ! state.submissionId ) {
                state.submissionId = newSubmission();
                state.submittedEmail = fields.email;
            }
            ui.setBusy( true );
            ui.setMessage( '' );
            state.controller = new AbortController();
            state.timer = setTimeout( () => state.controller.abort(), 15000 );
            let sent = false;
            try {
                const body = { email: fields.email, website: fields.website, subscribe: !! fields.subscribe, revision: state.model.revision, recipe_id: state.recipeId, post_id: state.postId, submission_id: state.submissionId };
                const response = await fetch( state.config.endpoints.email_recipe, {
                    method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: headers(), signal: state.controller.signal,
                    body: JSON.stringify( body ),
                } );
                const result = await response.json().catch( () => ( {} ) );
                if ( active !== state ) return;
                if ( response.ok && 'sent' === result.status ) {
                    sent = true;
                    ui.showDone( state.model.copy.confirmation );
                } else if ( 409 === response.status && result.data && result.data.form ) {
                    state.submissionId = null;
                    if ( result.data.form.locale !== state.model.locale || result.data.form.placement !== state.placement ) {
                        ui.setMessage( messages.reload );
                    } else {
                        state.saving = false;
                        showRequestForm( state, { ...result.data.form, appearance: state.config.appearance }, __wprm( 'The signup details have changed. Please review them and submit again if you agree.' ), fields.email );
                        return;
                    }
                } else if ( [ 403, 429, 503 ].includes( response.status ) ) {
                    // Not available here, limited, or temporarily: one calm message.
                    ui.setMessage( messages.unavailable );
                } else if ( 400 === response.status && 'wprm_email_collection_invalid_email' === result.code ) {
                    ui.setMessage( result.message || messages.failed, true );
                } else {
                    ui.setMessage( messages.failed );
                }
            } catch ( error ) {
                if ( active !== state ) return;
                ui.setMessage( messages.unconfirmed );
            } finally {
                clearTimeout( state.timer );
                state.saving = false;
                if ( ! sent && active === state ) ui.setBusy( false );
            }
        },
    } );
    presentDialog( state, ui, __wprm( 'Email me this recipe' ) );
    ui.email.value = previousEmail;
    if ( message ) ui.setMessage( message );
    openDialog( state );
    ui.email.focus();
}

/**
 * Open the "Email me this recipe" form for a recipe, see email-collection-loader.js.
 *
 * @param {Element} trigger  The button that was clicked; it gets focus back on close.
 * @param {number}  recipeId Recipe to send.
 */
const emailRecipe = ( trigger, recipeId ) => {
    const config = wprm_public.email_collection;
    const placement = 'email_recipe';
    const place = emailPlaces[ placement ];
    recipeId = parseInt( recipeId ) || 0;
    if ( ! config || ! config.enabled || ! config.places || ! config.places.hasOwnProperty( placement ) || 'request' !== config.places[ placement ].kind || ! recipeId ) return false;
    if ( ! window.fetch || ! window.AbortController || ! window.crypto || ! window.crypto.getRandomValues ) return false;
    // One dialog at a time.
    if ( active ) {
        if ( active.dialog ) active.dialog.focus();
        return false;
    }
    const state = {
        trigger: trigger && trigger.setAttribute ? trigger : null, name: null, placement, place, options: {}, recipeId,
        postId: parseInt( wprm_public.post_id ) || 0, config, controller: new AbortController(),
    };
    active = state;
    showRequestForm( state, pageForm( config, placement ) );
    return true;
};

/**
 * Ask for a newsletter signup before an action, see email-collection-loader.js.
 *
 * @param {string}   placement Place ID offered by the server on this page.
 * @param {Object}   options   trigger (clicked element), recipeId, printUrl, newTab, action (name).
 * @param {Function} resume    Continues the action, called once.
 */
const ask = ( placement, options, resume ) => {
    const config = wprm_public.email_collection;
    const place = emailPlaces.hasOwnProperty( placement ) ? emailPlaces[ placement ] : null;
    options = options || {};
    // A place the reader starts (like "Email me this recipe") never asks before an action.
    if ( ! place || 'gate' !== place.kind || ! config || ! config.enabled || ! config.places || ! config.places.hasOwnProperty( placement ) || 'function' !== typeof resume ) return false;
    // One answer per page view, whatever the place: skipped or signed up, nothing asks again.
    if ( completedThisPage || ! window.fetch || ! window.AbortController || ! window.crypto || ! window.crypto.getRandomValues ) return false;
    const trigger = options.trigger && options.trigger.setAttribute ? options.trigger : null;
    const recipeId = place.recipe ? parseInt( options.recipeId ) || 0 : 0;
    // Callers without the clicked element at hand name the action, see email-collection-loader.js.
    const name = 'string' === typeof options.action ? options.action : null;
    if ( active ) {
        // The same action again (a repeated click) stays with its prompt. Any other action
        // clicked while the prompt is still loading goes ahead at once, without a prompt.
        if ( active.placement === placement && active.recipeId === recipeId && ( null === active.name && null === name ? active.trigger === trigger : active.name === name ) ) {
            if ( active.dialog ) active.dialog.focus();
            return true;
        }
        return false;
    }
    if ( place.recipe && ! recipeId ) return false;
    let postId = parseInt( wprm_public.post_id ) || 0;
    // Only preserve a link's originating post if this is the print
    // destination the existing print resolver itself would accept.
    if ( 'print' === place.trigger && options.printUrl && trigger ) {
        try {
            const url = new URL( options.printUrl, document.baseURI );
            const identifier = trigger.dataset.printIdentifier || recipeId;
            const expected = WPRecipeMaker.print.getUrl( trigger.dataset.template ? `${identifier}/${trigger.dataset.template}` : identifier );
            if ( WPRecipeMaker.print.isPrintUrl( url.href, expected ) && url.searchParams.has( 'wprm_public_post' ) ) postId = parseInt( url.searchParams.get( 'wprm_public_post' ) ) || postId;
        } catch ( error ) { /* Use the current post's context. */ }
    }
    const state = { trigger, name, placement, place, options, recipeId, postId, resume, config, controller: new AbortController() };
    try {
        const endpoint = new URL( config.endpoints.form, document.baseURI );
        endpoint.searchParams.set( 'placement', placement );
        if ( place.recipe ) endpoint.searchParams.set( 'recipe_id', recipeId );
        endpoint.searchParams.set( 'post_id', postId );
        active = state;
        if ( trigger ) trigger.setAttribute( 'aria-busy', 'true' );
        state.timer = setTimeout( () => state.controller.abort(), 5000 );
        fetch( endpoint.href, { credentials: 'same-origin', cache: 'no-store', headers: headers(), signal: state.controller.signal } )
            .then( response => { if ( ! response.ok ) throw new Error( 'Unavailable' ); return response.json(); } )
            .then( result => {
                if ( active !== state ) return;
                clearTimeout( state.timer );
                if ( trigger ) trigger.removeAttribute( 'aria-busy' );
                // Keep the wording issued in the page's language. REST may run
                // in the site's default language on multilingual sites. The
                // signup endpoint validates this exact revision (or sends 409).
                if ( result.enabled && result.eligible && result.form ) showForm( state, pageForm( config, placement ) );
                else { cleanup( state ); resume( { tryNewTab: true } ); }
            } ).catch( () => {
                if ( active !== state ) return;
                cleanup( state );
                // Honor the action's target where popups are allowed, with a
                // same-tab fallback if the browser blocks the delayed popup.
                resume( { tryNewTab: true } );
            } );
    } catch ( error ) {
        cleanup( state );
        // Returning false lets either the loader or the caller continue.
        return false;
    }
    return true;
};

window.WPRecipeMaker.emailCollection = {
    ask,
    emailRecipe,
    // Print buttons in the free plugin (assets/js/public/print.js).
    maybePrompt: ( trigger, recipeId, printUrl, resume ) => ask( 'before_print', { trigger, recipeId, printUrl }, resume ),
};
