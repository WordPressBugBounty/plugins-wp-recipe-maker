import '../../css/public/dialog.scss';
import { __wprm } from '../shared/Translations';

/**
 * Visitor windows: a question, a message or a field, and a short notice that goes away by itself.
 *
 * Used instead of the browser's own confirm(), alert() and prompt() on the front end, by Free and
 * by the Premium bundles (through shared/VisitorDialog.js, which falls back to the browser's own
 * pop-up when an older Free has no window.WPRecipeMaker.dialog).
 *
 * The window is a <dialog> opened with showModal(): it sits above everything on the page (cook
 * mode and other popups too), keeps focus inside, closes on Escape and makes the page behind it
 * inert. A browser without showModal() gets its own pop-up instead.
 */
window.WPRecipeMaker = typeof window.WPRecipeMaker === 'undefined' ? {} : window.WPRecipeMaker;

const supported = () => 'function' === typeof window.HTMLDialogElement && 'function' === typeof document.createElement( 'dialog' ).showModal;

// The browser's own pop-up, with the same answers as the window.
const nativeDialog = ( type, options ) => {
	const text = [ options.title, options.message, options.label ].filter( Boolean ).join( '\n\n' );
	if ( 'confirm' === type ) return window.confirm( text );
	if ( 'prompt' === type ) return window.prompt( text, undefined === options.value ? '' : `${ options.value }` );
	window.alert( text );
	return undefined;
};

// Was the last thing the visitor did a key press? Then the window shows which button has the focus;
// after a click or tap it doesn't, until they use a key in it.
// The split bundle's stand-in tracked this until this file loaded.
let usedKeyboard = !! ( window.WPRecipeMaker.dialog && window.WPRecipeMaker.dialog.usedKeyboard );
document.addEventListener( 'keydown', () => { usedKeyboard = true; }, true );
document.addEventListener( 'pointerdown', () => { usedKeyboard = false; }, true );

let count = 0;
const make = ( tag, className, text ) => {
	const element = document.createElement( tag );
	if ( className ) element.className = className;
	if ( text ) element.textContent = text;
	return element;
};

// Shows one window and resolves with its answer once it is closed.
const show = ( type, options ) => new Promise( ( resolve ) => {
	const id = `wprm-visitor-dialog-${ ++count }`;
	const opener = options.trigger && options.trigger.focus ? options.trigger : document.activeElement;
	const cancelled = 'confirm' === type ? false : ( 'prompt' === type ? null : undefined );

	const dialog = make( 'dialog', 'wprm-visitor-dialog' );
	dialog.classList.toggle( 'wprm-visitor-dialog--pointer', ! usedKeyboard );
	dialog.setAttribute( 'aria-labelledby', `${ id }-title` );
	// Take the font of the recipe (or whatever opened it), like the email form does.
	const context = opener && opener.closest ? opener.closest( '.wprm-recipe' ) || opener : null;
	if ( context && context.nodeType === 1 ) {
		dialog.style.fontFamily = window.getComputedStyle( context ).fontFamily;
	}

	const form = make( 'form', 'wprm-visitor-dialog__box' );
	form.setAttribute( 'novalidate', '' );
	const title = make( 'h2', 'wprm-visitor-dialog__title', options.title || options.message || '' );
	title.id = `${ id }-title`;
	form.appendChild( title );

	if ( options.title && options.message ) {
		const message = make( 'p', 'wprm-visitor-dialog__message', options.message );
		message.id = `${ id }-message`;
		dialog.setAttribute( 'aria-describedby', message.id );
		form.appendChild( message );
	}

	let input = null;
	let error = null;
	if ( 'prompt' === type ) {
		const label = make( 'label', 'wprm-visitor-dialog__label', options.label || '' );
		label.setAttribute( 'for', `${ id }-input` );
		if ( ! options.label ) label.hidden = true;
		input = make( 'input', 'wprm-visitor-dialog__input' );
		input.id = `${ id }-input`;
		input.type = 'text';
		if ( options.inputMode ) input.setAttribute( 'inputmode', options.inputMode );
		if ( ! options.label ) input.setAttribute( 'aria-labelledby', title.id );
		input.value = undefined === options.value || null === options.value ? '' : `${ options.value }`;
		if ( options.placeholder ) input.placeholder = options.placeholder;
		input.setAttribute( 'autocomplete', 'off' );
		error = make( 'p', 'wprm-visitor-dialog__error' );
		error.id = `${ id }-error`;
		error.setAttribute( 'role', 'alert' );
		form.appendChild( label );
		form.appendChild( input );
		form.appendChild( error );
	}

	const actions = make( 'div', 'wprm-visitor-dialog__actions' );
	let cancel = null;
	if ( 'alert' !== type ) {
		cancel = make( 'button', 'wprm-visitor-dialog__button wprm-visitor-dialog__button-cancel', options.cancelLabel || __wprm( 'Cancel' ) );
		cancel.type = 'button';
		actions.appendChild( cancel );
	}
	const confirmLabel = options.confirmLabel || __wprm( 'OK' );
	const confirm = make( 'button', `wprm-visitor-dialog__button wprm-visitor-dialog__button-confirm${ options.destructive ? ' wprm-visitor-dialog__button-destructive' : '' }`, confirmLabel );
	confirm.type = 'submit';
	actions.appendChild( confirm );
	form.appendChild( actions );
	dialog.appendChild( form );

	let done = false;
	const finish = ( answer ) => {
		if ( done ) return;
		done = true;
		if ( dialog.open ) dialog.close();
		dialog.remove();
		if ( opener && opener.isConnected && opener.focus ) {
			try { opener.focus( { preventScroll: true } ); } catch ( e ) { opener.focus(); }
		}
		resolve( answer );
	};

	form.addEventListener( 'submit', ( event ) => {
		event.preventDefault();
		if ( 'prompt' !== type ) return finish( 'confirm' === type ? true : undefined );

		const message = 'function' === typeof options.validate ? options.validate( input.value ) : '';
		if ( message ) {
			error.textContent = message;
			input.setAttribute( 'aria-invalid', 'true' );
			input.setAttribute( 'aria-describedby', error.id );
			input.focus();
			input.select();
			return;
		}
		finish( input.value );
	} );
	if ( cancel ) cancel.addEventListener( 'click', () => finish( cancelled ) );
	if ( input ) {
		input.addEventListener( 'input', () => {
			if ( error.textContent ) {
				error.textContent = '';
				input.removeAttribute( 'aria-invalid' );
				input.removeAttribute( 'aria-describedby' );
			}
		} );
	}

	// Escape closes it as a cancel (for a message: as OK).
	dialog.addEventListener( 'cancel', ( event ) => {
		event.preventDefault();
		finish( cancelled );
	} );
	// A press that starts and ends outside the box (on the dimmed page) closes it as a cancel too.
	// Not in the first moments, so the second click of a double click that opened it doesn't close it.
	let downOutside = false;
	let openedAt = 0;
	dialog.addEventListener( 'mousedown', ( event ) => { downOutside = event.target === dialog && Date.now() - openedAt > 500; } );
	dialog.addEventListener( 'click', ( event ) => {
		if ( downOutside && event.target === dialog ) finish( cancelled );
		downOutside = false;
	} );
	// Keys typed in the window are not for the page behind it (cook mode arrows, other popups).
	dialog.addEventListener( 'keydown', ( event ) => {
		event.stopPropagation();
		dialog.classList.remove( 'wprm-visitor-dialog--pointer' );
		if ( 'Tab' === event.key ) {
			// Tab goes round the field and buttons and never leaves the window. Done by hand, because
			// Safari skips buttons on Tab by default and would let focus fall out of the window.
			const focusable = Array.from( form.querySelectorAll( 'input, button' ) );
			const index = focusable.indexOf( document.activeElement );
			const next = ( index + ( event.shiftKey ? -1 : 1 ) + focusable.length ) % focusable.length;
			event.preventDefault();
			focusable[ -1 === index ? 0 : next ].focus();
		}
	} );
	[ 'keyup', 'keypress' ].forEach( ( name ) => dialog.addEventListener( name, ( event ) => event.stopPropagation() ) );

	document.body.appendChild( dialog );
	try {
		dialog.showModal();
		openedAt = Date.now();
	} catch ( e ) {
		// Not allowed here (for example inside an element that is being removed): the browser's own pop-up.
		dialog.remove();
		done = true;
		resolve( nativeDialog( type, options ) );
		return;
	}

	if ( input ) {
		input.focus();
		input.select();
	} else if ( options.destructive && cancel ) {
		// Something gets lost: the safe answer has the focus.
		cancel.focus();
	} else {
		confirm.focus();
	}
} );

// One window at a time: a second request waits until the first one is answered.
let queue = Promise.resolve();
const request = ( type, options = {} ) => {
	if ( ! supported() ) {
		return Promise.resolve( nativeDialog( type, options ) );
	}
	const answer = queue.then( () => show( type, options ) );
	queue = answer.catch( () => {} );
	return answer;
};

/* ---- Notice ---- */

let notices = null;
let noticeTimer = null;

const hideNotice = () => {
	clearTimeout( noticeTimer );
	noticeTimer = null;
	if ( notices ) notices.replaceChildren();
};

// Keep the notice at the bottom of what the visitor sees. "position: fixed" follows the page's
// layout, which on a zoomed-in phone (or a page wider than the phone) can be far below the screen.
let following = false;
const placeNotices = () => {
	const view = window.visualViewport;
	if ( ! notices || ! view ) return;
	notices.style.left = `${ view.offsetLeft + view.width / 2 }px`;
	notices.style.top = `${ view.offsetTop + view.height - 16 }px`;
	notices.style.bottom = 'auto';
	notices.style.transform = 'translate(-50%, -100%)';
	notices.style.maxWidth = `${ Math.max( 120, view.width - 32 ) }px`;
};
const followVisibleArea = () => {
	placeNotices();
	if ( following || ! window.visualViewport ) return;
	following = true;
	window.visualViewport.addEventListener( 'resize', placeNotices );
	window.visualViewport.addEventListener( 'scroll', placeNotices );
};

/**
 * A short message at the bottom of the screen that goes away by itself, like "Something went wrong".
 *
 * Read out by screen readers. Focus stays where it is. A new notice replaces the one shown.
 *
 * @param {string} message  The text.
 * @param {Object} options  duration in ms (default 6000).
 */
const notice = ( message, options = {} ) => {
	// No text: take away the notice shown (an action that failed before worked now).
	if ( ! message ) {
		hideNotice();
		return;
	}
	if ( ! notices || ! notices.isConnected ) {
		notices = make( 'div', 'wprm-visitor-notices' );
		notices.setAttribute( 'role', 'alert' );
		document.body.appendChild( notices );
		followVisibleArea();
	}
	hideNotice();

	const box = make( 'div', 'wprm-visitor-notice' );
	box.appendChild( make( 'span', 'wprm-visitor-notice__text', message ) );
	const close = make( 'button', 'wprm-visitor-notice__close' );
	close.type = 'button';
	close.setAttribute( 'aria-label', __wprm( 'Close' ) );
	close.textContent = '×';
	close.addEventListener( 'click', hideNotice );
	box.appendChild( close );

	// Stays while the pointer or focus is on it, so there is time to read it.
	const duration = options.duration || 6000;
	const later = () => {
		clearTimeout( noticeTimer );
		noticeTimer = setTimeout( hideNotice, duration );
	};
	box.addEventListener( 'mouseenter', () => clearTimeout( noticeTimer ) );
	box.addEventListener( 'mouseleave', later );
	box.addEventListener( 'focusin', () => clearTimeout( noticeTimer ) );
	box.addEventListener( 'focusout', later );

	notices.appendChild( box );
	placeNotices();
	later();
};

window.WPRecipeMaker.dialog = {
	/**
	 * Ask a question. Resolves true when confirmed, false when cancelled.
	 *
	 * @param {Object}  options              The window.
	 * @param {string}  options.title        Short question, shown as the heading.
	 * @param {string}  options.message      Optional explanation below it.
	 * @param {string}  options.confirmLabel The action, like "Close cook mode".
	 * @param {string}  options.cancelLabel  Optional, defaults to Cancel.
	 * @param {boolean} options.destructive  Something gets lost: red action, focus on cancel.
	 * @param {Element} options.trigger      Optional, gets focus back (default: what had focus).
	 */
	confirm: ( options ) => request( 'confirm', options ),
	/**
	 * Tell something. Resolves once it is closed.
	 *
	 * @param {Object} options Like confirm, without cancelLabel and destructive.
	 */
	alert: ( options ) => request( 'alert', options ),
	/**
	 * Ask for a value. Resolves with the text, or null when cancelled.
	 *
	 * @param {Object}   options           Like confirm, plus:
	 * @param {string}   options.label     Field label.
	 * @param {string}   options.value     Starting value.
	 * @param {string}   options.inputMode Like decimal, for the phone keyboard.
	 * @param {Function} options.validate  Gets the text, returns an error message to keep the window open.
	 */
	prompt: ( options ) => request( 'prompt', options ),
	notice,
};
