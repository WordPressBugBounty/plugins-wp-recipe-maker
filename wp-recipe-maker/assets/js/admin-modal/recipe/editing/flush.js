import { createContext } from 'react';

/**
 * Edits that fields haven't published to the recipe yet.
 *
 * Rich text fields publish their value 500ms after the last keystroke, Notes when TinyMCE
 * reports a change. Anything that reads the recipe or removes fields (saving, closing,
 * switching views, backups, moving on in a queue) flushes the recipe's edit session first,
 * so text typed just before is never left behind. See `Recipe.applyPendingEdits()` and
 * `Recipe.getRecipeSnapshot()` for reading the recipe after a flush.
 *
 * A field that unmounts drops its pending edit instead: when its row was deleted, the edit
 * must not land in another row.
 *
 * Work that completes an edit later, like the parser filling in a row added by quick entry,
 * is tracked too: saving waits for it briefly, so the saved recipe has the parsed row.
 */

/**
 * Create the edit session of one opened recipe.
 *
 * @param {Object}   options
 * @param {Function} options.onPendingChange Called with true when a field starts having an
 *                                           unpublished edit and false when none has one, so
 *                                           Save can be offered while the first words are typed.
 * @param {Function} options.onDraftChange   Called when a draft's text changes, so backups
 *                                           can include it.
 * @return {Object} Session with register( flush ), registerCommit( commit ), flush(), the draft and side draft functions,
 *                  track( promise ) and settle().
 */
export const createEditSession = ( { onPendingChange = () => {}, onDraftChange = () => {} } = {} ) => {
    let pending = new Map();
    let commits = new Map();
    const drafts = new Map();
    const sideDrafts = new Map();
    const draftRestorers = new Map();
    const tracked = new Set();
    const compositions = new Set();
    let lastKey = 0;
    let flushing = false;
    let hadPending = false;

    const notify = () => {
        const hasPending = 0 < pending.size || 0 < commits.size || 0 < drafts.size;

        if ( hasPending !== hadPending ) {
            hadPending = hasPending;
            onPendingChange( hasPending );
        }
    };

    const setDraft = ( key, value ) => {
        const text = 'string' === typeof value ? value : '';
        const previous = drafts.has( key ) ? drafts.get( key ) : '';

        if ( '' !== text.trim() ) {
            drafts.set( key, text );
        } else {
            drafts.delete( key );
        }

        notify();
        if ( previous !== ( drafts.has( key ) ? drafts.get( key ) : '' ) ) {
            onDraftChange();
        }
    };

    return {
        /**
         * Slate keeps active IME text in the DOM until compositionend. It cannot be
         * published yet, but leaving the page must still ask before losing it.
         *
         * @return {Function} Stops tracking this composition (also on field unmount).
         */
        registerComposition() {
            const token = {};
            compositions.add( token );
            return () => compositions.delete( token );
        },

        isComposing() {
            return 0 < compositions.size;
        },

        /**
         * Register a function that publishes a field's unpublished value.
         *
         * @param {Function} flush Publishes the value synchronously, through the field's onChange.
         * @return {Function} Unregisters the function again.
         */
        register( flush ) {
            lastKey++;
            const key = lastKey;
            pending.set( key, flush );
            notify();

            return () => {
                pending.delete( key );
                notify();
            };
        },

        /**
         * Register an edit that is still open in its own editor, like a Notes HTML block's
         * changed source. It counts as unsaved, so Save is offered and closing asks, but only
         * a flush at a boundary commits it (flush( { commitDrafts: true } )): saving, closing,
         * moving on, Undo. The ordinary flush of another field's edit leaves it open.
         *
         * @param {Function} commit Puts the edit in the field and publishes it synchronously.
         * @return {Function} Unregisters the function again.
         */
        registerCommit( commit ) {
            lastKey++;
            const key = lastKey;
            commits.set( key, commit );
            notify();

            return () => {
                commits.delete( key );
                notify();
            };
        },

        /**
         * @return {boolean} Whether an edit is still open in its own editor (registerCommit()).
         */
        hasOpenEdits() {
            return 0 < commits.size;
        },

        /**
         * Publish every pending edit now. The fields' onChange handlers queue recipe
         * updates; read the recipe in a setState callback queued after this call.
         *
         * The registrations are taken before any field publishes, and publishing doesn't
         * start another flush: a field's onChange leads to Recipe.onRecipeChange(), which
         * flushes too.
         *
         * @param {Object}  options
         * @param {boolean} options.commitDrafts Also commit edits that are still open in their
         *                                       own editor (registerCommit()), first. Only at
         *                                       boundaries: saving, closing, moving on.
         * @return {number} Number of flushed fields.
         */
        flush( { commitDrafts = false } = {} ) {
            if ( flushing ) {
                return 0;
            }

            const run = ( flushes ) => flushes.forEach( ( flush ) => {
                try {
                    flush();
                } catch ( e ) {
                    // One broken field must not keep the others from publishing.
                    console.error( 'WPRM: could not publish a pending edit', e );
                }
            } );

            let count = 0;
            flushing = true;

            try {
                if ( commitDrafts && commits.size ) {
                    const committed = Array.from( commits.values() );
                    commits = new Map();
                    notify();
                    run( committed );
                    count += committed.length;
                }

                // Taken after the commits: a commit publishes its field's pending edit with it.
                if ( pending.size ) {
                    const flushes = Array.from( pending.values() );
                    pending = new Map();
                    notify();
                    run( flushes );
                    count += flushes.length;
                }
            } finally {
                flushing = false;
            }

            return count;
        },

        /**
         * Text that becomes an edit only when its input commits it, like a line in quick
         * entry: it counts as unsaved, so Save is offered, and backups keep it, but a flush
         * doesn't commit it. Its input commits it when focus moves to Save.
         *
         * @param {string} key   Input.
         * @param {string} value The input's text; empty when there's none.
         */
        setDraft,

        /**
         * @param {string} key Input.
         * @return {string} The input's draft, '' without one.
         */
        getDraft( key ) {
            return drafts.has( key ) ? drafts.get( key ) : '';
        },

        /**
         * @return {Object} Drafts by input, for a backup.
         */
        getDrafts() {
            return Object.fromEntries( drafts );
        },

        /**
         * Something changed that is saved apart from the recipe and has its own Save, like a
         * global ingredient link, which changes every recipe that uses the ingredient. The
         * recipe's Save doesn't cover it and it doesn't make the recipe unsaved, but it is
         * kept while its view is closed, and closing the editor asks before losing it.
         *
         * @param {string} key   What it belongs to.
         * @param {mixed}  value What changed; nothing (undefined, null or false) removes it.
         */
        setSideDraft( key, value ) {
            if ( undefined === value || null === value || false === value ) {
                sideDrafts.delete( key );
            } else {
                sideDrafts.set( key, value );
            }
        },

        /**
         * @param {string} key What it belongs to.
         * @return {mixed} What changed there, undefined without anything.
         */
        getSideDraft( key ) {
            return sideDrafts.get( key );
        },

        /**
         * @return {boolean} Whether anything with its own Save is still unsaved.
         */
        hasSideDrafts() {
            return 0 < sideDrafts.size;
        },

        /**
         * Let an input take a restored draft.
         *
         * @param {string}   key     Input.
         * @param {Function} restore Called with the restored text.
         * @return {Function} Stops listening.
         */
        onDraftRestore( key, restore ) {
            draftRestorers.set( key, restore );

            return () => {
                if ( draftRestorers.get( key ) === restore ) {
                    draftRestorers.delete( key );
                }
            };
        },

        /**
         * Put drafts from a backup back, in the session and in inputs that are open.
         *
         * @param {Object} restored Drafts by input.
         */
        restoreDrafts( restored ) {
            Object.keys( restored || {} ).forEach( ( key ) => {
                const text = 'string' === typeof restored[ key ] ? restored[ key ] : '';

                setDraft( key, text );
                if ( draftRestorers.has( key ) ) {
                    draftRestorers.get( key )( text );
                }
            } );
        },

        /**
         * Track work that completes an earlier edit, like a parse request.
         *
         * @param {Promise} promise Resolves once its result is in the recipe (or dropped).
         * @return {Promise} The same promise.
         */
        track( promise ) {
            tracked.add( promise );

            const untrack = () => tracked.delete( promise );
            promise.then( untrack, untrack );

            return promise;
        },

        /**
         * Whether tracked work is still running.
         *
         * @return {bool}
         */
        isSettling() {
            return 0 < tracked.size;
        },

        /**
         * Wait for the tracked work, but no longer than the timeout: saving must not hang on
         * a slow server. Work tracked while waiting is waited for too.
         *
         * @param {number} timeout Milliseconds.
         * @return {Promise} Resolves to true when everything finished, false on timeout.
         */
        settle( timeout = 3000 ) {
            if ( ! tracked.size ) {
                return Promise.resolve( true );
            }

            return new Promise( ( resolve ) => {
                const timer = setTimeout( () => resolve( false ), timeout );
                const wait = () => {
                    if ( ! tracked.size ) {
                        clearTimeout( timer );
                        resolve( true );
                        return;
                    }

                    Promise.allSettled( Array.from( tracked ) ).then( wait );
                };

                wait();
            } );
        },
    };
};

/**
 * The edit session of the recipe a field belongs to. Null outside the recipe modal, for
 * example in secondary modals, where fields don't take part.
 */
export const EditSessionContext = createContext( null );
