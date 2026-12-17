// Visitor windows for front-end code of Free and Premium. The windows themselves live in Free's
// public bundle (assets/js/public/dialog.js, window.WPRecipeMaker.dialog); this file only asks for
// them, so a Premium bundle doesn't carry them. Without them (an older Free, or a page without the
// public bundle) the browser's own pop-up answers the same way.

const host = ( method ) => {
	const dialog = window.WPRecipeMaker && window.WPRecipeMaker.dialog;
	return dialog && 'function' === typeof dialog[ method ] ? dialog : false;
};

const text = ( options ) => [ options.title, options.message, options.label ].filter( Boolean ).join( '\n\n' );

/**
 * Ask a question. Resolves true when confirmed, false when cancelled.
 * Options: title, message, confirmLabel, cancelLabel, destructive, trigger.
 */
export const visitorConfirm = ( options ) => {
	const dialog = host( 'confirm' );
	return dialog ? dialog.confirm( options ) : Promise.resolve( window.confirm( text( options ) ) );
};

/**
 * Ask for a value. Resolves with the text, or null when cancelled.
 * Options: like visitorConfirm, plus label, value, inputMode and validate (returns an error message).
 */
export const visitorPrompt = ( options ) => {
	const dialog = host( 'prompt' );
	if ( dialog ) {
		return dialog.prompt( options );
	}
	const value = window.prompt( text( options ), undefined === options.value ? '' : `${ options.value }` );
	// The browser's pop-up can't keep itself open: an invalid answer counts as cancelled.
	return Promise.resolve( null !== value && 'function' === typeof options.validate && options.validate( value ) ? null : value );
};

/**
 * A short message at the bottom of the screen that goes away by itself.
 * An empty message takes away the one shown (call it when a retry worked).
 */
export const visitorNotice = ( message, options = {} ) => {
	const dialog = host( 'notice' );
	if ( dialog ) {
		dialog.notice( message, options );
	} else if ( message ) {
		window.alert( message );
	}
};
