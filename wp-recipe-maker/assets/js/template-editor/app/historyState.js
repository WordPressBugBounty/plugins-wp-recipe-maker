/**
 * What the app keeps in each browser history entry (history.state.wprmTe):
 * - pos: the entry's position in the app's history (0 for the first one in this tab);
 * - trail: the screens this one was opened from, the last one on top, as { route, pos };
 * - screen: choices of the screen that are not in its address (a filter, a search), so they are
 *   still there when the browser or the app's Back returns to the entry, or after a reload.
 */
import { useCallback, useRef, useState } from 'react';

const KEY = 'wprmTe';

// After a reload, WordPress's canonical address script has replaced the entry's state with null
// before the app starts: put back what the page kept just before (WPRM_Template_Editor::
// keep_history_state). Once, when the app loads.
if ( null === window.history.state && window.wprmTemplateEditorHistoryState && 'object' === typeof window.wprmTemplateEditorHistoryState ) {
	window.history.replaceState( window.wprmTemplateEditorHistoryState, '', window.location.href );
}
delete window.wprmTemplateEditorHistoryState;

/**
 * A screen is a route name (and the template, in the editor): choices made on a screen (a
 * place, a filter, a selected template) change the address, not the screen.
 *
 * @param {object} a Route.
 * @param {object} b Route.
 * @return {boolean} Same screen.
 */
export function sameScreen( a, b ) {
	return a.name === b.name && ( 'editor' !== a.name || ( a.slug || null ) === ( b.slug || null ) );
}

/**
 * The app's part of the current history entry.
 *
 * @return {object|null} { pos, trail, screen } or null when the entry has none.
 */
export function readEntry() {
	const state = window.history.state;
	const entry = state && 'object' === typeof state ? state[ KEY ] : null;
	if ( ! entry || 'number' !== typeof entry.pos || ! Array.isArray( entry.trail ) ) {
		return null;
	}
	return { pos: entry.pos, trail: entry.trail, screen: entry.screen && 'object' === typeof entry.screen ? entry.screen : {} };
}

/**
 * The current entry's screen choices.
 *
 * @return {object} Choices.
 */
export function readScreen() {
	const entry = readEntry();
	return entry ? entry.screen : {};
}

/**
 * Write the app's part of an entry: replace the current one or push a new one.
 *
 * @param {object} entry { pos, trail, screen }.
 * @param {string} how 'replace' or 'push'.
 * @param {string} hash Address hash.
 */
export function writeEntry( entry, how, hash ) {
	const state = window.history.state && 'object' === typeof window.history.state ? window.history.state : {};
	const value = { ...state, [ KEY ]: { pos: entry.pos, trail: entry.trail, screen: entry.screen || {} } };
	if ( 'push' === how ) {
		window.history.pushState( value, '', hash );
	} else {
		window.history.replaceState( value, '', hash );
	}
}

/**
 * A choice of a screen kept in its history entry: back to the entry, the choice is back too.
 *
 * @param {string} key Name of the choice.
 * @param {*} initial Value when the entry has none.
 * @return {Array} [ value, set( value ) ].
 */
export function useScreenState( key, initial ) {
	const [ value, setValue ] = useState( () => {
		const screen = readScreen();
		return Object.prototype.hasOwnProperty.call( screen, key ) ? screen[ key ] : initial;
	} );
	const latest = useRef( value );
	latest.current = value;
	const set = useCallback( ( next ) => {
		const resolved = 'function' === typeof next ? next( latest.current ) : next;
		latest.current = resolved;
		const entry = readEntry();
		if ( entry ) {
			writeEntry( { ...entry, screen: { ...entry.screen, [ key ]: resolved } }, 'replace', window.location.hash );
		}
		setValue( resolved );
	}, [ key ] );
	return [ value, set ];
}
