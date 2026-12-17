// Ask the dialog host (admin-modal/general/Dialog.js) for a dialog. Kept apart from the host, without
// React or styles, so any Free or Premium bundle can ask without pulling the host in.
//
// DOM transport deliberately spans independently built Free and Premium bundles.
// The host owns the queue; callers need no React context or wp-admin globals.
export const dialogEventName = 'wprm:modal-dialog';

/**
 * The browser's own pop-up, for a page without the host (it isn't loaded on every screen).
 *
 * @param {string} type    confirm, alert or prompt.
 * @param {Object} options The dialog's options.
 * @return {boolean|string|null|undefined} What the dialog would have answered.
 */
const nativeDialog = ( type, options ) => {
    const text = [ options.title, options.message, options.label ].filter( Boolean ).join( '\n\n' );

    if ( 'confirm' === type ) {
        return window.confirm( text );
    }
    if ( 'prompt' === type ) {
        return window.prompt( text, options.value || '' );
    }
    window.alert( text );
    return undefined;
};

// A pre-20 modal host expects an immediate boolean. Returning a Promise there
// would always allow closing, even after the user chose to keep editing.
export const confirmLegacyClose = ( message ) => nativeDialog( 'confirm', { message } );

const requestDialog = ( type, options = {} ) => new Promise( ( resolve ) => {
    const detail = { type, options, resolve, received: false };
    document.dispatchEvent( new CustomEvent( dialogEventName, { detail } ) );

    // A mounted host marks the request as received while the event is dispatched.
    if ( ! detail.received ) {
        resolve( nativeDialog( type, options ) );
    }
} );

/**
 * Ask a question. Resolves true when confirmed, false when cancelled.
 *
 * @param {Object}  options              The dialog.
 * @param {string}  options.title        Short question, shown as the heading.
 * @param {string}  options.message      Optional explanation below it.
 * @param {string}  options.confirmLabel The action, like "Remove element".
 * @param {string}  options.cancelLabel  Optional, defaults to Cancel.
 * @param {boolean} options.destructive  Style the action as something that is lost.
 */
export const confirmDialog = ( options ) => requestDialog( 'confirm', options );

/**
 * Tell something. Resolves once it is closed.
 *
 * @param {Object} options Like confirmDialog, without cancelLabel.
 */
export const alertDialog = ( options ) => requestDialog( 'alert', options );

/**
 * Ask for a value. Resolves with the text, or null when cancelled.
 *
 * @param {Object} options Like confirmDialog, plus label, value and placeholder for the field.
 */
export const promptDialog = ( options ) => requestDialog( 'prompt', options );
