import Api from 'Shared/Api';

import { getModalConfig } from './index';
import { getModalStorage, isExampleSession, takeLegacyStorageValue } from './storage';
import { ITEM_KINDS, resetLayout, showEverything } from './resolve';

/**
 * Per-user preferences of the recipe modal.
 *
 * Only explicit choices are stored (docs/plans/archive/20.0.0-recipe-modal.md, section 6.3).
 * The server copy arrives with the page in wprm_admin_modal.preferences. A copy in local
 * storage lets a change from another tab apply right away and keeps a change that
 * couldn't reach the server yet, which is sent again on the next load.
 *
 * Every server save increases the revision, which decides which copy is newer. Saves
 * run one at a time, so an older request can never overwrite a newer one.
 */

const CACHE_NAME = 'preferences';
const SAVE_DELAY = 1000;
const LEGACY_INSTRUCTIONS_MODE_KEY = 'wprm-modal-edit-mode';

let current = null;
const listeners = new Set();
let serverSnapshot = null;
let saveTimer = null;
let saving = false;
let saveAgain = false;

const isPlainObject = ( value ) => value && 'object' === typeof value && ! Array.isArray( value );

/**
 * Bring any stored value into the shape of the data contract.
 *
 * @param {*} value Stored or received preferences.
 * @return {Object} Preferences.
 */
export const normalizePreferences = ( value ) => {
    const preferences = isPlainObject( value ) ? value : {};
    const map = ( key ) => isPlainObject( preferences[ key ] ) ? { ...preferences[ key ] } : {};

    return {
        version: 1,
        base: 'everything' === preferences.base ? 'everything' : 'site',
        sections: map( 'sections' ),
        tools: map( 'tools' ),
        fields: map( 'fields' ),
        modes: map( 'modes' ),
        dismissed: Array.isArray( preferences.dismissed ) ? [ ...preferences.dismissed ] : [],
        shared: map( 'shared' ),
        revision: parseInt( preferences.revision, 10 ) || 0,
        modified: parseInt( preferences.modified, 10 ) || 0,
    };
};

// The newest server copy this page knows: from the page load, or from its own last save.
const getServerSnapshot = () => serverSnapshot || normalizePreferences( getModalConfig().preferences );

const writeCache = ( synced ) => {
    getModalStorage().set( CACHE_NAME, {
        synced,
        preferences: current,
    } );
};

const save = () => {
    saveTimer = null;

    // The example editor changes preferences in memory only (storage.js, startExampleSession()).
    if ( isExampleSession() ) {
        return Promise.resolve();
    }

    if ( saving ) {
        // Sent with the latest preferences once the running request finished.
        saveAgain = true;
        return Promise.resolve();
    }

    saving = true;

    const sent = current;
    const { revision, modified, ...payload } = sent;

    return Api.modal.savePreferences( payload ).then( ( saved ) => {
        if ( saved ) {
            serverSnapshot = normalizePreferences( saved );

            // Only mark as synced when nothing changed while the request was running.
            if ( current === sent ) {
                current = {
                    ...current,
                    revision: serverSnapshot.revision,
                    modified: serverSnapshot.modified,
                };
                writeCache( true );
            }
        }
    } ).catch( () => {
        // Stays unsynced in the cache and is sent again on the next load.
    } ).then( () => {
        saving = false;

        if ( saveAgain ) {
            saveAgain = false;
            return save();
        }
    } );
};

const notify = () => {
    listeners.forEach( ( listener ) => listener() );
};

const scheduleSave = () => {
    if ( saveTimer ) {
        clearTimeout( saveTimer );
    }

    saveTimer = setTimeout( save, SAVE_DELAY );
};

/**
 * (Re)load the preferences. Called whenever the recipe modal opens, to pick up changes
 * made in other tabs since this page loaded.
 *
 * @return {Object} Preferences.
 */
export const loadPreferences = () => {
    resolvePreferences();
    notify();

    return current;
};

const resolvePreferences = () => {
    const server = getServerSnapshot();
    const cached = getModalStorage().get( CACHE_NAME );
    let resolved = server;
    let needsSave = false;

    if ( cached && isPlainObject( cached.preferences ) ) {
        const cachedPreferences = normalizePreferences( cached.preferences );

        if ( ! cached.synced ) {
            resolved = cachedPreferences;
            needsSave = true;
        } else if ( cachedPreferences.revision > server.revision ) {
            // Saved from another tab after this page loaded.
            resolved = cachedPreferences;
        }
    }

    // The instructions view remembered before 20.0.0. Sections always open on their plain
    // view now, so the old value is only cleaned up.
    takeLegacyStorageValue( LEGACY_INSTRUCTIONS_MODE_KEY );

    current = resolved;

    if ( needsSave ) {
        writeCache( false );
        scheduleSave();
    }

    return current;
};

/**
 * Get notified whenever the preferences change, in this tab.
 *
 * @param {Function} listener Called without arguments.
 * @return {Function} Unsubscribes again.
 */
export const subscribePreferences = ( listener ) => {
    listeners.add( listener );

    return () => {
        listeners.delete( listener );
    };
};

/**
 * Get the current preferences.
 *
 * @return {Object} Preferences.
 */
export const getPreferences = () => current || resolvePreferences();

/**
 * Change the preferences and save them in the background.
 *
 * @param {Function} updater Gets the current preferences, returns the new ones.
 * @return {Object} New preferences.
 */
export const updatePreferences = ( updater ) => {
    const previous = getPreferences();

    current = {
        ...normalizePreferences( updater( previous ) ),
        // Keeps the server revision until the save response replaces it.
        revision: previous.revision,
        modified: previous.modified,
    };

    writeCache( false );
    scheduleSave();
    notify();

    return current;
};

/**
 * Set the user's explicit choice for a section, tool or optional field.
 *
 * @param {string} kind  'section', 'tool' or 'field'.
 * @param {string} id    Item id, tools and fields prefixed with their section.
 * @param {*}      value 'always' or 'optional' for sections, true or false for tools,
 *                       'always' or 'used' for fields. Null removes the choice.
 * @return {Object} New preferences.
 */
export const setItemPreference = ( kind, id, value ) => updatePreferences( ( preferences ) => {
    const key = ITEM_KINDS[ kind ].key;
    const map = { ...preferences[ key ] };

    if ( null === value ) {
        delete map[ id ];
    } else {
        map[ id ] = value;
    }

    return {
        ...preferences,
        [ key ]: map,
    };
} );

// The shared recipe notices a user dismissed, oldest first. Only the latest are kept.
const SHARED_NOTICES_KEPT = 100;

/**
 * Key of a recipe in the dismissed shared recipe notices. Prefixed so the keys keep their
 * order: plain numbers would be sorted as numbers.
 *
 * @param {number} recipeId Recipe ID.
 * @return {string} Key.
 */
export const getSharedNoticeKey = ( recipeId ) => `r${ recipeId }`;

/**
 * Remember that the shared recipe notice was dismissed for a recipe, and at how many posts:
 * it shows again once the recipe is found in more posts.
 *
 * @param {number} recipeId Recipe ID.
 * @param {number} count    Number of posts the recipe was found in.
 * @return {Object} New preferences.
 */
export const dismissSharedNotice = ( recipeId, count ) => updatePreferences( ( preferences ) => {
    const key = getSharedNoticeKey( recipeId );
    const shared = { ...preferences.shared };

    // Moved to the end, as the most recent.
    delete shared[ key ];
    shared[ key ] = String( count );

    const keys = Object.keys( shared );
    keys.slice( 0, Math.max( 0, keys.length - SHARED_NOTICES_KEPT ) ).forEach( ( old ) => {
        delete shared[ old ];
    } );

    return {
        ...preferences,
        shared,
    };
} );

/**
 * Show every section, tool and field from now on; later individual choices apply on top.
 *
 * @return {Object} New preferences.
 */
export const showEverythingPreferences = () => updatePreferences( showEverything );

/**
 * Follow the site default again for sections, tools and fields.
 *
 * @return {Object} New preferences.
 */
export const resetPreferences = () => updatePreferences( resetLayout );

/**
 * Forget the preferences of this page, so they are read again from the server copy and this
 * device: when the example editor closes, its changes are thrown away.
 */
export const forgetPreferences = () => {
    if ( saveTimer ) {
        clearTimeout( saveTimer );
        saveTimer = null;
    }
    current = null;
    notify();
};

/**
 * Save a pending change right away, for example before the page unloads.
 *
 * @return {Promise} Resolves once the save finished.
 */
export const flushPreferences = () => {
    if ( ! saveTimer ) {
        return Promise.resolve();
    }

    clearTimeout( saveTimer );
    return save();
};
