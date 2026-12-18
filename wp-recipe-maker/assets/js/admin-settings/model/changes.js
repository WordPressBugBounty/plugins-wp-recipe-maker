/**
 * Unsaved changes (docs/plans/archive/20.0.0-settings-page.md, section 3.8). The page keeps:
 *
 * - saved: the values as last loaded or saved,
 * - base:  per setting, the value the page last got from the server, to tell when someone else
 *          saved the same setting in the meantime (conflict),
 * - edits: only the settings changed on this page, id => new value.
 *
 * Changes stay across chapters, search and the "Different from defaults" view; nothing is saved
 * until the person saves.
 */
import changedSettings from '../general/changed-settings';
import { sameValue } from './values';

/**
 * The value shown for a setting.
 *
 * @param {Object} saved Saved values.
 * @param {Object} edits Unsaved changes.
 * @param {string} id    Setting id.
 * @return {*}
 */
export const valueOf = ( saved, edits, id ) => ( Object.prototype.hasOwnProperty.call( edits, id ) ? edits[ id ] : saved[ id ] );

/**
 * All values as shown.
 *
 * @param {Object} saved Saved values.
 * @param {Object} edits Unsaved changes.
 * @return {Object}
 */
export const currentValues = ( saved, edits ) => ( { ...saved, ...edits } );

/**
 * Change one or more settings. A change back to the saved value is no change, unless a save is
 * on its way with another value for that setting: then the change stays, so it is not lost when
 * the save's value becomes the saved one.
 *
 * @param {Object} saved     Saved values.
 * @param {Object} edits     Unsaved changes.
 * @param {Object} changes   id => value.
 * @param {Object} submitted id => value of the save in flight, if any.
 * @return {Object} New edits.
 */
export const applyEdits = ( saved, edits, changes, submitted = {} ) => {
    const next = { ...edits };
    Object.keys( changes ).forEach( ( id ) => {
        const inFlight = Object.prototype.hasOwnProperty.call( submitted, id ) && ! sameValue( submitted[ id ], changes[ id ] );
        if ( sameValue( saved[ id ], changes[ id ] ) && ! inFlight ) {
            delete next[ id ];
        } else {
            next[ id ] = changes[ id ];
        }
    } );
    return next;
};

/**
 * Undo the unsaved change of settings.
 *
 * @param {Object} edits Unsaved changes.
 * @param {Array}  ids   Setting ids.
 * @return {Object} New edits.
 */
export const undoEdits = ( edits, ids ) => {
    const next = { ...edits };
    ids.forEach( ( id ) => delete next[ id ] );
    return next;
};

/**
 * What a save sends: the changed settings and the values the page based them on.
 *
 * @param {Object} saved Saved values.
 * @param {Object} edits Unsaved changes.
 * @param {Object} base  Values as last received from the server.
 * @return {Object} { changes, base }
 */
export const savePayload = ( saved, edits, base ) => {
    const changes = changedSettings( saved, currentValues( saved, edits ) );
    const payloadBase = {};
    Object.keys( changes ).forEach( ( id ) => {
        payloadBase[ id ] = Object.prototype.hasOwnProperty.call( base, id ) ? base[ id ] : null;
    } );
    return { changes, base: payloadBase };
};

/**
 * After the server answered a save (or the page read the saved settings again): the server's
 * values become saved. An unsaved change is done when the server wrote it as it was submitted, or
 * when it equals the saved value now; every other change stays unsaved, also one made while the
 * save was on its way and one the server refused.
 *
 * @param {Object} state           { edits, base }.
 * @param {Object} settings        All settings as the server returned them.
 * @param {Object} options
 * @param {Object} options.submitted id => value sent.
 * @param {Object} options.written   id => value the server wrote (absent: nothing known).
 * @param {Array}  options.hidden    Ids kept out of the page.
 * @return {Object} { saved, base, edits }
 */
export const afterSave = ( state, settings, options = {} ) => {
    const submitted = options.submitted || {};
    const written = options.written || {};
    const saved = { ...settings };
    ( options.hidden || [] ).forEach( ( id ) => delete saved[ id ] );

    const edits = {};
    const base = { ...saved };
    Object.keys( state.edits || {} ).forEach( ( id ) => {
        const value = state.edits[ id ];
        const writtenAsSubmitted = Object.prototype.hasOwnProperty.call( written, id ) && Object.prototype.hasOwnProperty.call( submitted, id ) && sameValue( submitted[ id ], value );
        if ( writtenAsSubmitted || sameValue( saved[ id ], value ) ) {
            return;
        }
        edits[ id ] = value;
        // A change this save did not write keeps the value it was based on, for conflicts.
        if ( ! Object.prototype.hasOwnProperty.call( written, id ) && state.base && Object.prototype.hasOwnProperty.call( state.base, id ) ) {
            base[ id ] = state.base[ id ];
        }
    } );
    return { saved, base, edits };
};

/**
 * The chapters that hold unsaved changes, in rail order.
 *
 * @param {Object} edits        Unsaved changes.
 * @param {Object} settingIndex id => { chapter }.
 * @param {Array}  order        Chapter slugs in rail order.
 * @return {Array} Chapter slugs.
 */
export const chaptersWithEdits = ( edits, settingIndex, order = [] ) => {
    const slugs = new Set( Object.keys( edits ).map( ( id ) => ( settingIndex[ id ] ? settingIndex[ id ].chapter : 'other' ) ) );
    const ordered = order.filter( ( slug ) => slugs.has( slug ) );
    return [ ...ordered, ...[ ...slugs ].filter( ( slug ) => ! ordered.includes( slug ) ) ];
};

/**
 * The settings of an operation that are not in the saved settings: what did not arrive. Used
 * after a save or import got no answer and the page read the saved settings again.
 *
 * @param {Object} expected id => value the operation sent.
 * @param {Object} settings The saved settings, as read again.
 * @return {Array} Ids that do not have the value the operation sent.
 */
export const missingFrom = ( expected, settings ) => Object.keys( expected || {} ).filter( ( id ) => ! sameValue( ( settings || {} )[ id ], expected[ id ] ) );

/**
 * What a save or import answered, in the parts the page words separately
 * (docs/plans/archive/20.0.0-settings-page.md, section 3.8):
 *
 * - changed:   settings it changed
 * - unchanged: settings that already had the value
 * - refused:   settings the site did not store, with the reason
 * - skipped:   settings it left as they are (a higher edition, unknown, edited elsewhere)
 * - history:   recorded, failed (the change stands without a History entry) or none
 *
 * @param {Object} answer The server's answer: { written, unchanged, refused, skipped, entry, history_status }.
 * @return {Object} { changed, unchanged, refused, skipped, history, allRefused }
 */
export const saveOutcome = ( answer ) => {
    const written = Object.keys( ( answer && answer.written ) || {} );
    const unchanged = ( ( answer && answer.unchanged ) || [] ).filter( ( id ) => written.includes( id ) );
    const changed = written.filter( ( id ) => ! unchanged.includes( id ) );
    const refused = ( answer && answer.refused ) || [];
    const skipped = ( answer && answer.skipped ) || [];
    let history = answer && answer.history_status;
    if ( ! [ 'recorded', 'failed', 'none' ].includes( history ) ) {
        history = answer && answer.entry ? 'recorded' : ( changed.length ? 'failed' : 'none' );
    }
    return {
        changed,
        unchanged,
        refused,
        skipped,
        history,
        // Nothing stored, and something refused: an error, not "nothing changed".
        allRefused: 0 === written.length && 0 < refused.length,
    };
};
