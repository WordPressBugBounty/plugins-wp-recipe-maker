/**
 * Backups of unsaved recipe changes on this device
 * (docs/plans/archive/20.0.0-recipe-modal.md, section 8.2).
 *
 * A backup is written 2s after the last change, and right away when the page is hidden or
 * the editor closes, so a crashed or closed tab can offer the changes again. One backup per
 * saved recipe ("draft-{recipeId}") and one per new recipe session ("draft-new-{session}"),
 * so two new recipes in two tabs never share one. Backups older than a week are removed.
 *
 * Every function takes the storage helper from config/storage.js, so this module has no
 * globals and can be tested on its own.
 */

export const BACKUP_DELAY = 2000;
export const BACKUP_MAX_SIZE = 2 * 1024 * 1024;
export const BACKUP_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

/**
 * A random id for a new recipe's editing session.
 *
 * @return {string}
 */
export const createSessionId = () => `${ Date.now().toString( 36 ) }${ Math.random().toString( 36 ).slice( 2, 8 ) }`;

/**
 * Storage name of a recipe's backup.
 *
 * @param {number} recipeId  Saved recipe id, or 0 for a new recipe.
 * @param {string} sessionId Session id of a new recipe.
 * @return {string}
 */
export const getBackupName = ( recipeId, sessionId ) => recipeId ? `draft-${ recipeId }` : `draft-new-${ sessionId }`;

const isValidBackup = ( backup, now ) => !! backup
    && 'object' === typeof backup
    && backup.recipe && 'object' === typeof backup.recipe
    && 'number' === typeof backup.savedAt
    && now - backup.savedAt < BACKUP_MAX_AGE;

/**
 * Read a backup; an expired or broken one is removed.
 *
 * @param {Object} storage Storage helper.
 * @param {string} name    Backup name.
 * @param {number} now     Current time, for tests.
 * @return {Object|null} { name, savedAt, version, recipe, drafts } or null.
 */
export const readBackup = ( storage, name, now = Date.now() ) => {
    const backup = storage.get( name );

    if ( null === backup ) {
        return null;
    }

    if ( ! isValidBackup( backup, now ) ) {
        storage.remove( name );
        return null;
    }

    return { ...backup, name };
};

/**
 * Backups of new recipes from other sessions, newest first.
 *
 * @param {Object} storage          Storage helper.
 * @param {string} currentSessionId This session's id, left out.
 * @param {number} now              Current time, for tests.
 * @return {Array} Backups.
 */
export const listNewRecipeBackups = ( storage, currentSessionId, now = Date.now() ) => storage.names( 'draft-new-' )
    .filter( ( name ) => name !== getBackupName( 0, currentSessionId ) )
    .map( ( name ) => readBackup( storage, name, now ) )
    .filter( Boolean )
    .sort( ( a, b ) => b.savedAt - a.savedAt );

/**
 * Remove all backups older than a week.
 *
 * @param {Object} storage Storage helper.
 * @param {number} now     Current time, for tests.
 */
export const purgeExpiredBackups = ( storage, now = Date.now() ) => {
    storage.names( 'draft-' ).forEach( ( name ) => readBackup( storage, name, now ) );
};

/**
 * A writer for one editing session.
 *
 * @param {Object}   options
 * @param {Object}   options.storage    Storage helper.
 * @param {Function} options.getName    Current backup name (changes when a new recipe gets an id).
 * @param {Function} options.getVersion Recipe version the editor loaded, null for new recipes.
 * @param {Function} options.onChange   Called with { status: 'saved', savedAt } or
 *                                      { status: 'unavailable', reason: 'size' | 'storage' }.
 * @param {Function} options.getDrafts  Drafts to keep with the recipe, by input.
 * @param {Function} options.prepare    The recipe as it is kept, like without what exists in the editor only.
 * @param {Function} options.now        Clock, for tests.
 * @return {Object} { schedule( recipe ), flush( recipe ), cancel(), hasPending(), clear( names ) }.
 */
export const createBackupWriter = ( { storage, getName, getVersion, getDrafts = () => ( {} ), getUnreadable = () => ( {} ), prepare = ( recipe ) => recipe, onChange = () => {}, now = () => Date.now() } ) => {
    let timer = null;
    let pending = null;

    const write = ( recipe ) => {
        const savedAt = now();
        const unreadable = getUnreadable();
        // Drafts: text in inputs that isn't part of the recipe yet, like a quick entry line.
        const backup = {
            savedAt,
            version: getVersion(),
            recipe: prepare( recipe ),
            drafts: getDrafts(),
            ...( unreadable && 'object' === typeof unreadable && Object.keys( unreadable ).length ? { unreadable } : {} ),
        };
        let size = 0;

        try {
            size = JSON.stringify( backup ).length;
        } catch ( e ) {
            onChange( { status: 'unavailable', reason: 'storage' } );
            return false;
        }

        if ( size > BACKUP_MAX_SIZE ) {
            onChange( { status: 'unavailable', reason: 'size' } );
            return false;
        }

        if ( ! storage.set( getName(), backup ) ) {
            onChange( { status: 'unavailable', reason: 'storage' } );
            return false;
        }

        onChange( { status: 'saved', savedAt } );
        return true;
    };

    const cancel = () => {
        if ( timer ) {
            clearTimeout( timer );
            timer = null;
        }
        pending = null;
    };

    return {
        /**
         * Write the recipe after a pause; a newer call replaces it.
         *
         * @param {Object} recipe Recipe with unsaved changes.
         */
        schedule( recipe ) {
            pending = recipe;

            if ( timer ) {
                clearTimeout( timer );
            }
            timer = setTimeout( () => {
                timer = null;
                const scheduled = pending;
                pending = null;
                if ( scheduled ) {
                    write( scheduled );
                }
            }, BACKUP_DELAY );
        },

        /**
         * Write now: the given recipe, or the scheduled one.
         *
         * @param {Object} recipe Optional recipe to write.
         * @return {boolean} Whether a backup was written.
         */
        flush( recipe = null ) {
            const toWrite = recipe || pending;
            cancel();

            return toWrite ? write( toWrite ) : false;
        },

        cancel,

        /**
         * Whether a write is waiting for its pause to end.
         *
         * @return {boolean}
         */
        hasPending() {
            return null !== pending;
        },

        /**
         * Remove backups, after cancelling a scheduled write so it can't bring one back.
         *
         * @param {Array} names Backup names; the current one when empty.
         */
        clear( names = [] ) {
            cancel();
            ( names.length ? names : [ getName() ] ).forEach( ( name ) => storage.remove( name ) );
            onChange( { status: null } );
        },
    };
};

/**
 * What happened to unsaved changes when the editor went away without Close, Save or a queue step:
 * after a crash, the error boundary around the modal reads it to say whether they are kept.
 * true: backed up on this device, false: they could not be, null: there were none.
 *
 * The note says which opening it is about (the editor's args, a new object for every opening):
 * when a recipe replaces another one that has changes and then crashes, the replaced editor goes
 * after the new one started, and its note is not about the recipe that crashed.
 */
let lastUnmount = null;

/**
 * @param {boolean|null} kept  Whether the changes are backed up, or null when there were none.
 * @param {boolean}      isNew Whether the recipe was never saved.
 * @param {Object|null}  owner The args of the editor's opening.
 */
export const noteUnmountBackup = ( kept, isNew = false, owner = null ) => {
    lastUnmount = { kept, isNew, owner };
};

/**
 * Read and forget the last note.
 *
 * @param {Object} owner Optional: only a note about this opening (its args); any other is dropped.
 * @return {Object|null} { kept, isNew, owner }, or null.
 */
export const takeUnmountBackup = ( owner = undefined ) => {
    const result = lastUnmount;
    lastUnmount = null;
    if ( result && undefined !== owner && result.owner !== owner ) {
        return null;
    }
    return result;
};
