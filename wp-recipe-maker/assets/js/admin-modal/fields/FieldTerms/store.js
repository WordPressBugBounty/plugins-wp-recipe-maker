import he from 'he';

/**
 * The terms the editor knows per taxonomy: the most used ones it was loaded with, and what
 * searches and the recipe added. A rename changes a term here, so every row shows the new
 * name without the recipe itself changing.
 */

const stores = {};

const decoded = ( term ) => ( { ...term, name: he.decode( String( term.name || '' ) ) } );

const createStore = ( taxonomy ) => {
    const category = ( wprm_admin_modal.categories || {} )[ taxonomy ] || {};
    const terms = new Map();
    const listeners = new Set();
    let version = 0;

    ( category.terms || [] ).forEach( ( term ) => terms.set( term.term_id, decoded( term ) ) );

    const changed = () => {
        version++;
        listeners.forEach( ( listener ) => listener() );
    };

    return {
        subscribe: ( listener ) => {
            listeners.add( listener );
            return () => listeners.delete( listener );
        },
        getVersion: () => version,
        get: ( id ) => terms.get( id ) || null,
        // Most used first: the order they were loaded in, then what was added later.
        all: () => Array.from( terms.values() ),
        /**
         * Add terms. What is known stays as it is, unless `replace` says the terms are fresh
         * from the server.
         */
        put: ( added, replace = false ) => {
            let any = false;

            ( added || [] ).forEach( ( term ) => {
                if ( term && 'number' === typeof term.term_id && ( replace || ! terms.has( term.term_id ) ) ) {
                    terms.set( term.term_id, { ...( terms.get( term.term_id ) || {} ), ...decoded( term ) } );
                    any = true;
                }
            } );

            if ( any ) {
                changed();
            }
        },
        rename: ( id, name ) => {
            const term = terms.get( id );

            if ( term ) {
                terms.set( id, { ...term, name } );

                // Other fields that read the loaded list, like the bulk edit window.
                const loaded = ( category.terms || [] ).find( ( other ) => other.term_id === id );
                if ( loaded ) {
                    loaded.name = name;
                }
                changed();
            }
        },
    };
};

/**
 * The term store of a taxonomy.
 *
 * @param {string} taxonomy Taxonomy key, like "course".
 * @return {Object} Store.
 */
export const getTermStore = ( taxonomy ) => {
    if ( ! stores[ taxonomy ] ) {
        stores[ taxonomy ] = createStore( taxonomy );
    }

    return stores[ taxonomy ];
};
