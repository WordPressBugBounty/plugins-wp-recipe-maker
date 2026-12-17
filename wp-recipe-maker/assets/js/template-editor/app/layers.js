/**
 * Where the Template Editor's windows live, and what is kept out of reach behind the full-screen
 * editor.
 *
 * Dialogs go in their own element at the end of the page, outside the editor's root: react-modal
 * hides the root from screen readers while a dialog is open, so a dialog inside it would be hidden
 * too. While the full-screen editor is open, the WordPress admin around it is made inert: it
 * cannot be reached with Tab or by screen readers, as it cannot be seen.
 */
import { useEffect } from 'react';

const HOST_ID = 'wprm-te-dialogs';

/**
 * The element dialogs are rendered in, made on first use.
 *
 * @return {HTMLElement} Host.
 */
export function dialogHost() {
	let host = document.getElementById( HOST_ID );
	if ( ! host ) {
		host = document.createElement( 'div' );
		host.id = HOST_ID;
		host.className = 'wprm-te-app wprm-te-dialog-host';
		document.body.appendChild( host );
	}
	return host;
}

/**
 * The editor's root, hidden from screen readers while a dialog is open.
 *
 * @return {HTMLElement} Root.
 */
export function appRoot() {
	return document.querySelector( '.wprm-te-root' ) || document.getElementById( 'wprm-template' ) || document.body;
}

/**
 * Everything on the page beside the path from the body to the editor's root, except the dialog
 * host and windows WordPress opens itself (the media library).
 *
 * @return {Array} Elements.
 */
export function aroundEditor() {
	const around = [];
	let node = appRoot();
	while ( node && node.parentElement && node !== document.body ) {
		Array.from( node.parentElement.children ).forEach( ( sibling ) => {
			if ( sibling === node || 'SCRIPT' === sibling.tagName || 'STYLE' === sibling.tagName || 'LINK' === sibling.tagName ) {
				return;
			}
			if ( sibling.id === HOST_ID || sibling.querySelector( '.media-modal' ) || sibling.classList.contains( 'media-modal' ) || sibling.classList.contains( 'ReactModalPortal' ) ) {
				return;
			}
			around.push( sibling );
		} );
		node = node.parentElement;
	}
	return around;
}

/**
 * While active, the WordPress admin around the editor is inert.
 *
 * @param {boolean} active Whether the full-screen editor is open.
 */
export function useAdminInert( active ) {
	useEffect( () => {
		if ( ! active ) {
			return undefined;
		}
		const made = aroundEditor().filter( ( element ) => ! element.inert );
		made.forEach( ( element ) => {
			element.inert = true;
		} );
		return () => made.forEach( ( element ) => {
			element.inert = false;
		} );
	}, [ active ] );
}
