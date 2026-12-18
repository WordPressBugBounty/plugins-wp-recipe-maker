import { useCallback, useReducer, useRef } from 'react';

import { applyEdits, undoEdits, savePayload, afterSave, currentValues, missingFrom, saveOutcome } from '../model/changes';
import { resolveConflicts, conflictResolve, restoreEdits } from '../model/tools';
import { typedAfterEdit, baseAfterRemoval } from '../model/recovery';
import Api from './api';
import { restoreLabel } from './history';
import { ATTENTION, CHECKS, HIDDEN, INITIAL_HISTORY, INITIAL_SETTINGS, LICENSE, SERVICES } from './data';

/**
 * The settings on the page (docs/plans/archive/20.0.0-settings-page.md, sections 3.8 and 6.5):
 *
 * - saved:     what is stored, as the page last read it
 * - base:      per setting, the stored value an edit is based on (for conflict detection)
 * - edits:     unsaved changes, id => value; an edit back to the saved value is no edit
 * - submitted: the changes of the save on its way, so an edit made meanwhile is never lost
 *
 * Nothing saves by itself. A save sends only the edits with their base; the server applies them
 * under its settings lock and says per setting what it changed, what already had the value, what
 * it refused and skipped, and whether History recorded it. Only what it stored stops being an
 * unsaved change.
 *
 * Undo after a save and "Restore earlier values" in History are one action (restore): they put
 * the values from before a save back as unsaved changes, and nothing is written until Save.
 *
 * Every write (a save of the unsaved changes, an import) is one operation:
 * { route, body, source, fromEdits, expected }, with expected the values it asks for. An
 * operation without an answer within the time limit is checked: the page reads the saved
 * settings again (with its own limit) and says what is true: applied, not applied (Try again)
 * or not known (Check again). It never stays busy and never claims what it does not know.
 */
const initialState = {
    saved: { ...INITIAL_SETTINGS },
    base: { ...INITIAL_SETTINGS },
    edits: {},
    // How often the unsaved changes were discarded in this visit.
    discards: 0,
    // Where the unsaved changes came from, for History: page, reset or restore.
    origin: { source: 'page', label: '' },
    // Per setting: whether its unsaved change was typed on the page (not put there by a Restore
    // or Reset), for the copy that recovers unsaved changes. id => true.
    typed: {},
    saving: false,
    submitted: null,
    // A failed save of the unsaved changes: true or a failure description (the save bar shows it).
    failure: false,
    // Settings the last save did not write: id => reason.
    notSaved: {},
    // The operation that is not settled: { kind: checking | missing | unknown | failed | refused, op, missing, failure, refused }.
    operation: null,
    conflicts: null,
    // After a write: { entry, changed, unchanged, refused, skipped, history, source, checked, kept }.
    lastSave: null,
    // A direct write (import) waiting for conflict choices: the operation.
    pending: null,
    history: INITIAL_HISTORY,
    // Counts completed writes, so a list of History reloads after each one.
    historyVersion: 0,
    // What the server knows beyond the settings, refreshed by every write and re-read.
    facts: { attention: ATTENTION, services: SERVICES, license: LICENSE, checks: CHECKS },
};

const withoutIds = ( object, ids ) => {
    const next = { ...object };
    ids.forEach( ( id ) => delete next[ id ] );
    return next;
};

const factsOf = ( state, facts ) => ( facts && 'object' === typeof facts ? { ...state.facts, ...facts } : state.facts );

const reducer = ( state, action ) => {
    switch ( action.type ) {
        case 'edit': {
            const edits = applyEdits( state.saved, state.edits, action.changes, state.submitted || {} );
            const typed = typedAfterEdit( state.typed, action.changes, action.origin );
            return {
                ...state,
                edits,
                typed,
                // Recovered changes come with the saved value they were made against; a change
                // typed back to the saved value takes its recovered base with it.
                base: baseAfterRemoval( action.base ? { ...state.base, ...action.base } : state.base, state.saved, edits, Object.keys( action.changes ) ),
                notSaved: withoutIds( state.notSaved, Object.keys( action.changes ) ),
                origin: action.origin || ( Object.keys( state.edits ).length ? state.origin : { source: 'page', label: '' } ),
                failure: Object.keys( edits ).length ? state.failure : false,
            };
        }
        case 'undo': {
            const edits = undoEdits( state.edits, action.ids );
            return { ...state, edits, base: baseAfterRemoval( state.base, state.saved, edits, action.ids ), notSaved: withoutIds( state.notSaved, action.ids ), failure: Object.keys( edits ).length ? state.failure : false };
        }
        case 'discard':
            return {
                ...state,
                // Counted, so what remembers a state of the unsaved changes knows it is over.
                discards: ( state.discards || 0 ) + 1,
                edits: {},
                base: baseAfterRemoval( state.base, state.saved, {}, Object.keys( state.edits ) ),
                typed: {},
                notSaved: {},
                failure: false,
                operation: state.operation && ! state.operation.op.fromEdits ? state.operation : null,
                origin: { source: 'page', label: '' },
            };
        case 'saving':
            return {
                ...state,
                saving: true,
                submitted: action.op.fromEdits ? action.op.body.changes : {},
                failure: false,
                operation: null,
                lastSave: action.op.fromEdits ? state.lastSave : null,
            };
        case 'saved': {
            const { op, answer } = action;
            const outcome = saveOutcome( answer );
            const next = afterSave( state, answer.settings, { submitted: state.submitted || {}, written: answer.written || {}, hidden: HIDDEN } );
            const notSaved = {};
            outcome.refused.forEach( ( item ) => {
                if ( Object.prototype.hasOwnProperty.call( next.edits, item.id ) ) {
                    notSaved[ item.id ] = item.reason || 'not_written';
                }
            } );
            // A direct write with refused settings stays an open operation: its dialog or notice
            // says so and offers to try again. Refused unsaved changes stay unsaved, with a note.
            const operation = ! op.fromEdits && outcome.refused.length ? { kind: 'refused', op, refused: outcome.refused } : null;
            return {
                ...state,
                saved: next.saved,
                base: next.base,
                edits: next.edits,
                origin: Object.keys( next.edits ).length ? state.origin : { source: 'page', label: '' },
                saving: false,
                submitted: null,
                failure: false,
                notSaved,
                operation,
                conflicts: null,
                pending: null,
                // An all-refused write is an error (save bar, dialog or notice), not a confirmation.
                lastSave: outcome.allRefused ? null : { entry: answer.entry || false, ...outcome, source: op.source },
                history: answer.history || state.history,
                historyVersion: state.historyVersion + 1,
                facts: factsOf( state, answer.facts ),
            };
        }
        case 'checking':
            return { ...state, saving: true, operation: { kind: 'checking', op: action.op } };
        case 'checked': {
            // The saved settings, read again after a write without an answer: what equals them arrived.
            const { op, fresh } = action;
            const missing = missingFrom( op.expected, fresh.settings );
            const next = afterSave( state, fresh.settings, { submitted: {}, written: {}, hidden: HIDDEN } );
            const kept = op.fromEdits ? Object.keys( next.edits ).length : missing.length;
            const open = ! op.fromEdits && missing.length ? { kind: 'missing', op, missing } : null;
            return {
                ...state,
                saved: next.saved,
                base: next.base,
                edits: next.edits,
                saving: false,
                submitted: null,
                // A direct write that did not (fully) arrive: Try again. Unsaved changes that did
                // not arrive simply stay unsaved changes, with the save bar.
                operation: open,
                // An open operation says it itself (toast, dialog); no confirmation besides it.
                lastSave: open ? null : { entry: false, changed: [], unchanged: [], refused: [], skipped: [], history: 'none', source: op.source, checked: true, kept, total: Object.keys( op.expected ).length },
                history: fresh.history || state.history,
                historyVersion: state.historyVersion + 1,
                facts: factsOf( state, fresh.facts ),
            };
        }
        case 'unknown':
            // Not even the re-read answered: nothing is known, and nothing is claimed.
            return { ...state, saving: false, submitted: null, operation: { kind: 'unknown', op: action.op, failure: action.failure || false } };
        case 'failed':
            return action.op.fromEdits
                ? { ...state, saving: false, submitted: null, operation: null, failure: action.failure || true }
                : { ...state, saving: false, submitted: null, operation: { kind: 'failed', op: action.op, failure: action.failure || false } };
        case 'conflict':
            return { ...state, saving: false, submitted: null, operation: null, conflicts: action.conflicts, pending: action.op.fromEdits ? null : action.op };
        case 'resolved': {
            if ( state.pending ) {
                return { ...state, conflicts: null };
            }
            const next = resolveConflicts( state, state.conflicts || [], action.choices );
            return { ...state, saved: next.saved, base: next.base, edits: next.edits, conflicts: null };
        }
        case 'cancelConflicts':
            return { ...state, conflicts: null, pending: null };
        case 'dismissSave':
            return { ...state, lastSave: null };
        case 'dismissOperation':
            return { ...state, operation: null };
        case 'history':
            return { ...state, history: action.history };
        case 'facts':
            return { ...state, facts: factsOf( state, action.facts ) };
        default:
            return state;
    }
};

/**
 * The page's settings state and its actions.
 *
 * @return {Object}
 */
export default function useSettings() {
    const [ state, dispatch ] = useReducer( reducer, initialState );
    const stateRef = useRef( state );
    stateRef.current = state;
    const inFlight = useRef( false );

    // base (optional): id => the saved value these changes were made against (recovered changes).
    const edit = useCallback( ( changes, origin, base ) => dispatch( { type: 'edit', changes, origin, base } ), [] );
    const undo = useCallback( ( ids ) => dispatch( { type: 'undo', ids } ), [] );
    const discard = useCallback( () => dispatch( { type: 'discard' } ), [] );

    /**
     * After a write without an answer: read the saved settings again (with its own limit) and
     * settle the operation on what they hold.
     *
     * @param {Object} op Operation.
     * @return {Promise<boolean>} Whether everything it asked for is saved.
     */
    const check = useCallback( ( op ) => {
        let failure = false;
        dispatch( { type: 'checking', op } );
        return Api.settings( { onFailure: ( description ) => {
            failure = description;
        } } ).then( ( fresh ) => {
            inFlight.current = false;
            if ( fresh && fresh.settings ) {
                dispatch( { type: 'checked', op, fresh } );
                return 0 === missingFrom( op.expected, fresh.settings ).length;
            }
            dispatch( { type: 'unknown', op, failure } );
            return false;
        } );
    }, [] );

    /**
     * Send an operation and settle it.
     *
     * @param {Object} op { route: save, body, source, fromEdits, expected }.
     * @return {Promise<boolean|string>} Whether everything saved, or 'conflict'.
     */
    const send = useCallback( ( op ) => {
        if ( inFlight.current ) {
            return Promise.resolve( false );
        }
        inFlight.current = true;
        dispatch( { type: 'saving', op } );

        let failure = false;
        const onFailure = ( description ) => {
            failure = description;
        };
        return Api[ op.route ]( op.body, { onFailure } ).then( ( result ) => {
            if ( result && result.timedOut ) {
                // No answer: did it arrive? Read the saved settings again.
                return check( op );
            }
            inFlight.current = false;
            if ( result && result.conflicts ) {
                dispatch( { type: 'conflict', conflicts: result.conflicts, op } );
                // Truthy, so a dialog that saved closes and the conflict dialog takes over.
                return 'conflict';
            }
            if ( result && result.settings ) {
                dispatch( { type: 'saved', op, answer: result } );
                return ! ( result.refused || [] ).length;
            }
            dispatch( { type: 'failed', op, failure } );
            return false;
        } );
    }, [ check ] );

    /**
     * Save the unsaved changes, or, with options.changes, a set of changes right away (import).
     *
     * @param {Object} options { changes, base, resolve, source, label }.
     * @return {Promise<boolean|string>} Whether it saved, or 'conflict'.
     */
    const save = useCallback( ( options = {} ) => {
        const current = stateRef.current;
        const fromEdits = ! options.changes;
        const payload = fromEdits ? savePayload( current.saved, current.edits, current.base ) : { changes: options.changes, base: options.base || {} };

        if ( ! Object.keys( payload.changes ).length ) {
            return Promise.resolve( false );
        }

        const source = options.source || ( fromEdits ? current.origin.source : 'page' );
        const label = undefined !== options.label ? options.label : ( fromEdits ? current.origin.label : '' );
        return send( {
            route: 'save',
            body: { ...payload, resolve: options.resolve || {}, source, label },
            source,
            fromEdits,
            expected: payload.changes,
        } );
    }, [ send ] );

    /**
     * Put back the values from before a History entry as unsaved changes: Undo after a save, Undo
     * in "Recently saved" and "Restore earlier values" (or "Put back this one") in History. Keys,
     * values History did not keep, unclassified ids and settings this edition does not include
     * are left out. Saving them is recorded in History as restoring that save.
     *
     * @param {Object}   entry    History entry.
     * @param {Function} included id => whether the edition includes the setting.
     * @param {string}   onlyId   Only this setting.
     */
    const restore = useCallback( ( entry, included, onlyId = false ) => {
        const edits = restoreEdits( entry, onlyId, included );
        if ( Object.keys( edits ).length ) {
            dispatch( { type: 'edit', changes: edits, origin: { source: 'restore', label: restoreLabel( entry ) } } );
        }
    }, [] );

    /**
     * Send the open operation again (Try again after a failure, a refusal or a check that found
     * it missing). For the unsaved changes that is a save of what is unsaved now.
     *
     * @return {Promise<boolean|string>}
     */
    const retry = useCallback( () => {
        const operation = stateRef.current.operation;
        if ( ! operation || operation.op.fromEdits ) {
            return save();
        }
        return send( operation.op );
    }, [ save, send ] );

    /**
     * Read the saved settings again for an operation whose result is not known (Check again).
     *
     * @return {Promise<boolean>}
     */
    const checkAgain = useCallback( () => {
        const operation = stateRef.current.operation;
        if ( ! operation || inFlight.current ) {
            return Promise.resolve( false );
        }
        inFlight.current = true;
        return check( operation.op );
    }, [ check ] );

    const resolve = useCallback( ( choices ) => {
        const conflicts = stateRef.current.conflicts || [];
        const pending = stateRef.current.pending;
        dispatch( { type: 'resolved', choices } );
        const chosen = conflictResolve( conflicts, choices );
        if ( pending ) {
            const body = { ...pending.body, resolve: { ...( pending.body.resolve || {} ), ...chosen } };
            window.setTimeout( () => send( { ...pending, body } ), 0 );
            return;
        }
        // Save again right away with the choices; what is left to save goes with it.
        window.setTimeout( () => save( { resolve: chosen } ), 0 );
    }, [ save, send ] );

    const refreshHistory = useCallback( () => Api.history().then( ( result ) => {
        if ( result && Array.isArray( result.entries ) ) {
            dispatch( { type: 'history', history: result.entries.slice( 0, 5 ) } );
            return result.entries;
        }
        return false;
    } ), [] );

    return {
        state,
        values: currentValues( state.saved, state.edits ),
        edit,
        undo,
        discard,
        save,
        restore,
        retry,
        checkAgain,
        resolve,
        cancelConflicts: () => dispatch( { type: 'cancelConflicts' } ),
        dismissSave: () => dispatch( { type: 'dismissSave' } ),
        dismissOperation: () => dispatch( { type: 'dismissOperation' } ),
        refreshHistory,
        // Facts from a request of its own, like a dismissed "Worth a look" check.
        setFacts: ( facts ) => dispatch( { type: 'facts', facts } ),
    };
}
