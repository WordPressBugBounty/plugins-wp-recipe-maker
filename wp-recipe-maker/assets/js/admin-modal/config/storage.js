import { getModalConfig } from './index';

/**
 * Local storage for the modal, namespaced per user.
 *
 * Keys look like "wprm-modal-{name}-{userId}" so users sharing a browser don't see each
 * other's data. Every call survives blocked or full storage (private windows, quota)
 * by returning the fallback or false instead of throwing.
 *
 * @param {number} userId User the stored data belongs to.
 * @return {Object} Storage helper.
 */
export const createModalStorage = ( userId ) => {
    const key = ( name ) => `wprm-modal-${ name }-${ userId }`;

    return {
        key,
        get( name, fallback = null ) {
            try {
                const raw = window.localStorage.getItem( key( name ) );
                return null === raw ? fallback : JSON.parse( raw );
            } catch ( e ) {
                return fallback;
            }
        },
        set( name, value ) {
            try {
                window.localStorage.setItem( key( name ), JSON.stringify( value ) );
                return true;
            } catch ( e ) {
                return false;
            }
        },
        remove( name ) {
            try {
                window.localStorage.removeItem( key( name ) );
                return true;
            } catch ( e ) {
                return false;
            }
        },
        /**
         * Names of this user's stored values that start with a prefix.
         *
         * @param {string} prefix Name prefix, like "draft-".
         * @return {Array} Names, without the namespace.
         */
        names( prefix = '' ) {
            const start = `wprm-modal-${ prefix }`;
            const end = `-${ userId }`;
            const found = [];

            try {
                for ( let index = 0; index < window.localStorage.length; index++ ) {
                    const stored = window.localStorage.key( index );

                    if ( stored && stored.startsWith( start ) && stored.endsWith( end ) && stored.length >= start.length + end.length ) {
                        found.push( stored.slice( 'wprm-modal-'.length, -end.length ) );
                    }
                }
            } catch ( e ) {
                // Blocked storage has nothing to list.
            }

            return found;
        },
    };
};

/**
 * Storage that lives in memory only, with the same calls: for the example recipe of the
 * onboarding, which must leave nothing behind (docs/plans/archive/20.0.0-onboarding.md, 2.5).
 *
 * @return {Object} Storage helper.
 */
export const createMemoryStorage = () => {
    const values = new Map();
    const key = ( name ) => `wprm-modal-${ name }-example`;

    return {
        key,
        get( name, fallback = null ) {
            return values.has( name ) ? JSON.parse( values.get( name ) ) : fallback;
        },
        set( name, value ) {
            values.set( name, JSON.stringify( value ) );
            return true;
        },
        remove( name ) {
            values.delete( name );
            return true;
        },
        names( prefix = '' ) {
            return Array.from( values.keys() ).filter( ( name ) => name.startsWith( prefix ) );
        },
    };
};

/*
 * The example session (docs/plans/archive/20.0.0-onboarding.md, 2.5): while the onboarding's example
 * recipe is open in the editor, everything the editor would keep on this device (preferences,
 * the right panel, backups) goes to one store in memory, thrown away when the example editor
 * closes. Started and ended by that editor instance (recipe/index.js); nested starts are counted.
 */
let exampleSession = null;

/**
 * Start (or join) the example session.
 *
 * @return {Function} Ends this part of the session again; the last end throws the store away.
 */
export const startExampleSession = () => {
    if ( ! exampleSession ) {
        exampleSession = { depth: 0, storage: createMemoryStorage() };
    }
    exampleSession.depth++;

    let ended = false;
    return () => {
        if ( ended || ! exampleSession ) {
            return;
        }
        ended = true;
        exampleSession.depth--;
        if ( exampleSession.depth <= 0 ) {
            exampleSession = null;
        }
    };
};

/**
 * Whether the example editor is open.
 *
 * @return {boolean}
 */
export const isExampleSession = () => !! exampleSession;

/**
 * Storage helper for the current user, on this device. Use getModalStorage() unless the storage
 * must be the device's also while the example is open.
 *
 * @return {Object} Storage helper.
 */
export const getDeviceModalStorage = () => createModalStorage( getModalConfig().userId );

/**
 * Storage helper for the current user: the example session's memory while the example editor is
 * open, otherwise this device.
 *
 * @return {Object} Storage helper.
 */
export const getModalStorage = () => ( exampleSession ? exampleSession.storage : getDeviceModalStorage() );

/**
 * Read and remove a key from before per-user namespacing, for one-time migrations.
 *
 * @param {string} legacyKey Old local storage key.
 * @return {string|null} The stored value, or null when there was none.
 */
export const takeLegacyStorageValue = ( legacyKey ) => {
    // The example editor leaves this device as it was.
    if ( exampleSession ) {
        return null;
    }

    try {
        const value = window.localStorage.getItem( legacyKey );

        if ( null !== value ) {
            window.localStorage.removeItem( legacyKey );
        }

        return value;
    } catch ( e ) {
        return null;
    }
};
