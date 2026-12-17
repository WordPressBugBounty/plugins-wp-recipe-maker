/**
 * Keep the draft on the server in step with the editor: autosave shortly after each change,
 * conflicts (another window or person), failures with retries, the leave guard and presence.
 */
import { useEffect, useRef, useState } from 'react';

import Api from '../api';
import { contentFrom, contentPayload, signature, unsaved } from './editor';

const SAVE_DELAY = 800;
const RETRY_DELAYS = [ 4000, 15000, 30000, 60000 ];
const PRESENCE_INTERVAL = 30000;

/**
 * A session id for this page, so the server can tell this window from others.
 *
 * @return {string} Id.
 */
export function newSession() {
	if ( window.crypto && window.crypto.randomUUID ) {
		return window.crypto.randomUUID();
	}
	return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace( /[xy]/g, ( c ) => {
		const r = Math.floor( Math.random() * 16 );
		return ( 'x' === c ? r : ( ( r % 4 ) + 8 ) ).toString( 16 );
	} );
}

/**
 * The hook.
 *
 * @param {object} state Editor state.
 * @param {Function} dispatch Reducer dispatch.
 * @param {string} session Session id.
 * @return {object} { saveNow, retry, others: people with the template open elsewhere }.
 */
export default function useDraftSync( state, dispatch, session ) {
	const latest = useRef( state );
	latest.current = state;
	const timer = useRef( null );
	const inFlight = useRef( false );
	const attempts = useRef( 0 );
	// How the last request ended ('ok' or 'failed'), known before React renders the new state.
	const outcome = useRef( null );
	// What the last successful save sent, until the editor's state has caught up with it: a check
	// in between must not send the same revision again (that would be a conflict with itself).
	const justSaved = useRef( null );
	const needsSave = ( now ) => unsaved( now ) && signature( now.history.present ) !== justSaved.current;
	// The last request ended without an answer from WordPress (a network failure, a lost reply):
	// the server may or may not have what was sent. Until a request gets an answer, what the editor
	// believes is saved cannot be trusted, so a save is still due when the content is back at it
	// (the change was undone).
	const uncertain = useRef( false );
	const mustSave = ( now ) => needsSave( now ) || uncertain.current;
	const [ others, setOthers ] = useState( [] );
	// A save that waits or runs for a while: the top bar then offers "Download your work" too.
	const [ slow, setSlow ] = useState( false );

	const content = state.history.present;
	const currentSignature = signature( content );
	const blocked = 'conflict' === state.save.status;

	const save = () => {
		clearTimeout( timer.current );
		const now = latest.current;
		if ( inFlight.current || 'conflict' === now.save.status || ! mustSave( now ) ) {
			return;
		}
		if ( null !== justSaved.current ) {
			// The editor's state has not caught up with the last save yet (its draft revision is
			// old): save once it has.
			timer.current = setTimeout( save, 50 );
			return;
		}
		inFlight.current = true;
		const sent = signature( now.history.present );
		const body = {
			content: contentPayload( now.history.present ),
			session,
			generation: now.draft ? now.draft.generation : '',
			revision: now.draft ? now.draft.revision : 0,
		};
		if ( ! now.draft ) {
			body.base = {
				localTemplateId: now.template.localTemplateId,
				revision: now.template.revision,
				fingerprint: now.template.fingerprint,
			};
		}
		dispatch( { type: 'saving' } );
		Api.saveDraft( now.slug, body ).then( ( result ) => {
			inFlight.current = false;
			outcome.current = result.ok ? 'ok' : 'failed';
			const unanswered = uncertain.current;
			uncertain.current = false;
			if ( result.ok ) {
				justSaved.current = sent;
				attempts.current = 0;
				dispatch( { type: 'saved', draft: result.data, signature: sent } );
				return;
			}
			if ( 'wprm_template_draft_conflict' === result.code && unanswered && result.data.draft && result.data.draft.session === session ) {
				// The draft the server has is this window's own: a save whose answer never arrived.
				// Take it as what is saved; when the editor has something else by now (more changes,
				// or the change undone), that is saved on top of it next.
				attempts.current = 0;
				outcome.current = 'ok';
				dispatch( { type: 'saved', draft: result.data.draft, signature: signature( contentFrom( result.data.draft, now.shortcodes ) ) } );
				return;
			}
			if ( 'wprm_template_draft_conflict' === result.code ) {
				dispatch( { type: 'conflict', conflict: { kind: result.data.draft ? 'changed' : 'gone', theirs: result.data.draft || null } } );
				return;
			}
			if ( 'wprm_template_stale' === result.code ) {
				dispatch( { type: 'conflict', conflict: { kind: 'stale', template: result.data.template || null } } );
				return;
			}
			if ( 'wprm_template_missing' === result.code ) {
				dispatch( { type: 'conflict', conflict: { kind: 'missing' } } );
				return;
			}
			// WordPress refusing the request (a 4xx answer) wrote nothing: what is saved is still known.
			uncertain.current = ! ( result.status >= 400 && result.status < 500 );
			dispatch( { type: 'saveFailed', failure: result.failure || null } );
			const delay = RETRY_DELAYS[ Math.min( attempts.current, RETRY_DELAYS.length - 1 ) ];
			attempts.current++;
			clearTimeout( timer.current );
			timer.current = setTimeout( save, delay );
		} );
	};

	// Autosave after each change.
	useEffect( () => {
		if ( blocked ) {
			return undefined;
		}
		if ( currentSignature === state.saved ) {
			// Back at what the server has (the waiting change was undone before it was sent, or
			// WordPress refused it): stop waiting for a save. Not after a request without an answer:
			// then a save is still due.
			if ( ! inFlight.current && ! uncertain.current ) {
				clearTimeout( timer.current );
				dispatch( { type: 'saveSettled' } );
			}
			return undefined;
		}
		if ( 'failed' !== state.save.status ) {
			dispatch( { type: 'saveQueued' } );
		}
		if ( inFlight.current ) {
			return undefined;
		}
		clearTimeout( timer.current );
		timer.current = setTimeout( save, 'failed' === state.save.status ? RETRY_DELAYS[ 0 ] : SAVE_DELAY );
		return undefined;
	}, [ currentSignature, state.saved, blocked ] );

	useEffect( () => () => clearTimeout( timer.current ), [] );
	// The state has the answer of the last save (its draft revision): the next save can go. The
	// draft is in the list because a save after a request without an answer can send what was
	// already saved, and then only the draft changes.
	useEffect( () => {
		justSaved.current = null;
	}, [ state.saved, state.draft ] );

	// Slow: something has been waiting to be saved for more than a few seconds.
	const pending = currentSignature !== state.saved || 'saving' === state.save.status || 'queued' === state.save.status;
	useEffect( () => {
		if ( ! pending ) {
			setSlow( false );
			return undefined;
		}
		const wait = setTimeout( () => setSlow( true ), 3000 );
		return () => clearTimeout( wait );
	}, [ pending ] );

	// Leave guard: while a change is queued, saving, failed or in conflict.
	useEffect( () => {
		const guard = ( event ) => {
			const now = latest.current;
			if ( unsaved( now ) || [ 'queued', 'saving', 'failed', 'conflict' ].includes( now.save.status ) ) {
				event.preventDefault();
				event.returnValue = '';
				return '';
			}
			return undefined;
		};
		window.addEventListener( 'beforeunload', guard );
		return () => window.removeEventListener( 'beforeunload', guard );
	}, [] );

	// Presence: who else has this template open.
	useEffect( () => {
		let stopped = false;
		const beat = () => Api.presence( state.slug, session ).then( ( result ) => {
			if ( ! stopped && result.ok && result.data && Array.isArray( result.data.others ) ) {
				setOthers( result.data.others.filter( ( other ) => other.session !== session ) );
			}
		} );
		beat();
		const interval = setInterval( beat, PRESENCE_INTERVAL );
		const leave = () => Api.presence( state.slug, session, true );
		window.addEventListener( 'pagehide', leave );
		return () => {
			stopped = true;
			clearInterval( interval );
			window.removeEventListener( 'pagehide', leave );
			leave();
		};
	}, [ state.slug ] );

	return {
		saveNow: save,
		retry: () => {
			attempts.current = 0;
			save();
		},
		others,
		slow,
		/**
		 * Wait until everything is on the server (before a review, a real-post check or leaving the
		 * editor). A save that failed before is tried once more right away.
		 *
		 * @return {Promise<boolean>} Whether everything is saved. False while a conflict waits for a
		 *                            choice or when saving failed again.
		 */
		flush: () => new Promise( ( resolve ) => {
			let waited = 0;
			let tried = false;
			const check = () => {
				const now = latest.current;
				if ( 'conflict' === now.save.status ) {
					resolve( false );
					return;
				}
				if ( ! inFlight.current && tried && 'failed' === outcome.current ) {
					resolve( false );
					return;
				}
				if ( ! mustSave( now ) && ! inFlight.current && ( 'failed' !== now.save.status || 'ok' === outcome.current ) ) {
					resolve( true );
					return;
				}
				if ( ! inFlight.current && mustSave( now ) && null === justSaved.current ) {
					// Save now instead of waiting for the next retry.
					attempts.current = 0;
					outcome.current = null;
					tried = true;
					save();
				}
				waited += 100;
				if ( waited > 30000 ) {
					resolve( false );
					return;
				}
				setTimeout( check, 100 );
			};
			check();
		} ),
	};
}
