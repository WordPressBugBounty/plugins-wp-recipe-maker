import ApiWrapper from 'Shared/ApiWrapper';

/**
 * What a user keeps of the Manage page, stored per user on the server
 * (WPRM_Api_Manage_Preferences): pinned tables, rows per page, and per table the column
 * layout and saved views. Views shared with every user are stored per site.
 *
 * The page starts from the copy printed with it (wprm_admin_manage.preferences), changes it
 * here right away and saves in the background, so nothing waits on a request.
 */

const endpoint = () => `${ wprm_admin.endpoints.manage }/preferences`;

const initial = window.wprm_admin_manage && wprm_admin_manage.preferences ? wprm_admin_manage.preferences : {};

let state = {
    user: {
        pins: null,
        pageSize: null,
        migrated: false,
        tables: {},
        ...( initial.user || {} ),
    },
    shared: initial.shared && ! Array.isArray( initial.shared ) ? initial.shared : {},
};
if ( ! state.user.tables || Array.isArray( state.user.tables ) ) {
    state.user.tables = {};
}

const listeners = new Set();
const emit = () => listeners.forEach( ( listener ) => listener( state ) );

/**
 * Get told when the preferences change, for example after a shared view was saved.
 *
 * @param {Function} listener Called with the new state.
 * @return {Function} Stops listening.
 */
export const subscribe = ( listener ) => {
    listeners.add( listener );
    return () => listeners.delete( listener );
};

// Answers of the server only bring the shared views: this page's own copy of the user's
// preferences is ahead of the server whenever a save is still waiting to be sent.
const fromServer = ( response ) => {
    if ( response && response.user ) {
        state = {
            ...state,
            shared: response.shared && ! Array.isArray( response.shared ) ? response.shared : {},
        };
        emit();
    }
    return response;
};

// Every write of this page goes out one at a time, in the order the changes were made. So the
// server's copy is always the result of the writes that came back, and a failed write can be
// taken back to the last stored value (finding 9 of review 3).
let queue = Promise.resolve();

// A write that doesn't answer within this time counts as failed, so it can't hold up the
// writes after it (finding 5 of review 4).
const WRITE_TIMEOUT = 20000;
// What send() answers for a write that timed out: it may have been stored all the same.
const TIMED_OUT = { timedOut: true };
const send = ( url, method, data, onFailure = null ) => {
    const controller = window.AbortController ? new window.AbortController() : null;
    const timer = controller ? window.setTimeout( () => controller.abort(), WRITE_TIMEOUT ) : null;
    // An aborted call resolves to false, like any other failed write. With onFailure the caller
    // gets the failure (and the server's message) instead of nothing being said.
    const failure = onFailure ? { onFailure } : { silent: true };
    return ApiWrapper.call( url, method, data, { ...failure, ...( controller ? { signal: controller.signal } : {} ) } )
        .then( ( response ) => ( ! response && controller && controller.signal.aborted ? TIMED_OUT : response ) )
        .finally( () => window.clearTimeout( timer ) );
};

const enqueue = ( send ) => {
    const result = queue.then( send );
    queue = result.then( () => null, () => null );
    return result;
};

// Saves of the same thing in quick succession, like dragging a column edge, send only the last.
const timers = {};
const save = ( key, data, delay = 400 ) => {
    window.clearTimeout( timers[ key ] );
    return new Promise( ( resolve ) => {
        timers[ key ] = window.setTimeout( () => {
            // Background saves fail quietly: the page keeps working with what it has.
            enqueue( () => send( endpoint(), 'POST', data ) ).then( ( response ) => resolve( TIMED_OUT === response ? false : response ), () => resolve( false ) );
        }, delay );
    } );
};

/**
 * A save the user asked for, like a view: as soon as the writes before it are done, and the
 * answer says whether it was stored.
 *
 * @param {string} url  Endpoint.
 * @param {string} method HTTP method.
 * @param {Object} data Request body.
 * @return {Promise<Object|false>} The answer, or false when it wasn't stored.
 */
const saveNow = ( url, method, data, isStored = null, onFailure = null ) => enqueue( () => send( url, method, data, onFailure ).then( ( response ) => {
    if ( response && response.user ) {
        return response;
    }
    // A write that timed out can have been stored after all: read what the server has before
    // saying it wasn't, so trying again doesn't make a second view (finding 3 of review 5).
    if ( TIMED_OUT === response && isStored ) {
        return send( endpoint(), 'GET' ).then( ( stored ) => ( stored && stored.user && isStored( stored ) ? stored : false ) );
    }
    return false;
} ) ).then( ( response ) => response || false, () => false );

/**
 * Whether a list of views as the server has it holds this view as it was sent.
 *
 * @param {Array}  views Views.
 * @param {Object} view  View that was sent.
 * @return {boolean} Whether it is there.
 */
const holdsView = ( views, view ) => {
    const found = ( Array.isArray( views ) ? views : [] ).find( ( entry ) => entry && entry.id === view.id );
    if ( ! found ) {
        return false;
    }
    const plain = ( entry ) => JSON.stringify( [
        `${ entry.name || '' }`.trim(),
        `${ entry.search || '' }`,
        ( entry.filters || [] ).map( ( filter ) => [ filter.id, `${ filter.value }` ] ),
        ( entry.sort || [] ).map( ( sort ) => [ sort.id, !! sort.desc ] ),
    ] );
    return plain( found ) === plain( view );
};
const storedSharedViews = ( response, table ) => ( response.shared && response.shared[ table ] ) || [];

export const getPins = () => state.user.pins;

export const setPins = ( pins ) => {
    state = { ...state, user: { ...state.user, pins } };
    emit();
    save( 'pins', { pins } );
};

export const getPageSize = () => state.user.pageSize;

export const setPageSize = ( pageSize ) => {
    state = { ...state, user: { ...state.user, pageSize } };
    save( 'pageSize', { pageSize } );
};

const getTable = ( table ) => state.user.tables[ table ] || {};

const setTable = ( table, changes ) => {
    state = {
        ...state,
        user: {
            ...state.user,
            tables: {
                ...state.user.tables,
                [ table ]: { ...getTable( table ), ...changes },
            },
        },
    };
    emit();
};

/**
 * The columns this user chose for a table: { columns: [ ids in order ], widths: { id: px } }.
 *
 * @param {string} table Table key.
 * @return {Object|null} Layout, or null for the table's default.
 */
export const getLayout = ( table ) => getTable( table ).layout || null;

export const setLayout = ( table, layout ) => {
    setTable( table, { layout } );
    save( `layout-${ table }`, { table, layout } );
};

export const resetLayout = ( table ) => {
    const changed = { ...getTable( table ) };
    delete changed.layout;
    state = { ...state, user: { ...state.user, tables: { ...state.user.tables, [ table ]: changed } } };
    emit();
    save( `layout-${ table }`, { table, layout: null }, 0 );
};

export const getUserViews = ( table ) => getTable( table ).views || [];

/**
 * The views that come with the plugin this user removed from a table (their ids).
 *
 * @param {string} table Table key.
 * @return {Array} Ids.
 */
export const getHiddenViews = ( table ) => ( Array.isArray( getTable( table ).hiddenViews ) ? getTable( table ).hiddenViews : [] );

/*
 * Views of this user (review 7, finding 1). Every change is one operation on one view (store
 * this view, remove it, hide or restore the ones that come with the plugin), which the server
 * applies to what it has at that moment. Its answer is the truth: once no other change of the
 * table's views is waiting, the page takes the views as the server has them, with what other
 * tabs changed meanwhile. A failed change goes back to the server's copy.
 */

const viewsOf = ( tables, table ) => {
    const stored = ( tables && tables[ table ] ) || {};
    return {
        views: Array.isArray( stored.views ) ? stored.views : [],
        hiddenViews: Array.isArray( stored.hiddenViews ) ? stored.hiddenViews : [],
    };
};

// The views of this user as the server last had them, per table.
const serverViews = {};
Object.keys( state.user.tables ).forEach( ( table ) => {
    serverViews[ table ] = viewsOf( state.user.tables, table );
} );
// Changes of a table's views still waiting for their answer.
const waiting = {};

/**
 * Send one operation on the views of a table: shown right away, then the server's answer.
 *
 * @param {string}   table    Table key.
 * @param {Object}   changes  { views, hiddenViews } as the page shows them until the answer.
 * @param {Object}   data     Request body: the table and one operation.
 * @param {Function} isStored ( response ) => whether the server has the change, for a write
 *                            that timed out.
 * @return {Promise<boolean>} Whether it was stored.
 */
const sendViewChange = ( table, changes, data, isStored, onError = null ) => {
    waiting[ table ] = ( waiting[ table ] || 0 ) + 1;
    setTable( table, changes );

    let message = false;
    const onFailure = ( failure ) => {
        message = failure && failure.serverMessage ? failure.serverMessage : false;
    };

    return saveNow( endpoint(), 'POST', data, isStored, onFailure )
        // A refused change goes back to the server's copy as it is now, with what other tabs
        // changed meanwhile (review 8, finding 1), not to the copy of this page's last answer.
        // Read in the queue, so it comes after the writes this page sent before it.
        .then( ( response ) => ( response ? response : enqueue( () => send( endpoint(), 'GET' ) ).then( ( stored ) => {
            if ( stored && stored.user ) {
                serverViews[ table ] = viewsOf( stored.user.tables, table );
            }
            return false;
        } ) ) )
        .then( ( response ) => {
            waiting[ table ] -= 1;
            if ( response ) {
                serverViews[ table ] = viewsOf( response.user.tables, table );
            }
            if ( 0 === waiting[ table ] ) {
                setTable( table, serverViews[ table ] || { views: [], hiddenViews: [] } );
            }
            if ( ! response && onError ) {
                onError( message );
            }
            return !! response;
        } );
};

const storedTable = ( response, table ) => viewsOf( response.user.tables, table );

/**
 * Add a view of this user, or change one (same id): also a changed view that comes with the
 * plugin, which then takes its place (and is back when it was removed).
 *
 * @param {string} table Table key.
 * @param {Object} view  View.
 * @return {Promise<boolean>} Whether it was stored.
 */
export const saveUserView = ( table, view ) => {
    const views = getUserViews( table );
    const saved = { ...view };
    return sendViewChange(
        table,
        {
            views: views.some( ( entry ) => entry.id === view.id ) ? views.map( ( entry ) => ( entry.id === view.id ? saved : entry ) ) : [ ...views, saved ],
            hiddenViews: getHiddenViews( table ).filter( ( id ) => id !== view.id ),
        },
        { table, view },
        ( response ) => holdsView( storedTable( response, table ).views, view ),
    );
};

/**
 * Remove a view of this user. The server refuses it when it would leave no view of the table
 * (another tab may have removed the others): it needs the ids of the views the table comes with.
 *
 * @param {string}   table   Table key.
 * @param {string}   id      View id.
 * @param {Array}    shipped Ids of the views the table comes with.
 * @param {Function} onError ( message ) with the server's reason, or false, when it wasn't removed.
 * @return {Promise<boolean>} Whether it was removed.
 */
export const deleteUserView = ( table, id, shipped = [], onError = null ) => sendViewChange(
    table,
    { views: getUserViews( table ).filter( ( entry ) => entry.id !== id ), hiddenViews: getHiddenViews( table ) },
    { table, deleteView: id, shipped },
    ( response ) => ! storedTable( response, table ).views.some( ( entry ) => entry && entry.id === id ),
    onError,
);

/**
 * Remove a view that comes with the plugin, for this user (and the changes they made to it).
 *
 * @param {string}   table   Table key.
 * @param {string}   id      View id.
 * @param {Array}    shipped Ids of the views the table comes with.
 * @param {Function} onError ( message ) with the server's reason, or false, when it wasn't removed.
 * @return {Promise<boolean>} Whether it was removed.
 */
export const hideBuiltInView = ( table, id, shipped = [], onError = null ) => sendViewChange(
    table,
    { views: getUserViews( table ).filter( ( entry ) => entry.id !== id ), hiddenViews: [ ...getHiddenViews( table ).filter( ( entry ) => entry !== id ), id ] },
    { table, hideView: id, shipped },
    ( response ) => {
        const stored = storedTable( response, table );
        return stored.hiddenViews.includes( id ) && ! stored.views.some( ( entry ) => entry && entry.id === id );
    },
    onError,
);

/**
 * Bring back the views that come with the plugin as they were shipped: the removed ones come
 * back and the changed ones lose their changes. The user's own views stay.
 *
 * @param {string} table Table key.
 * @param {Array}  ids   Ids of the views that come with the plugin.
 * @return {Promise<boolean>} Whether it was stored.
 */
export const restoreBuiltInViews = ( table, ids ) => sendViewChange(
    table,
    { views: getUserViews( table ).filter( ( entry ) => ! ids.includes( entry.id ) ), hiddenViews: [] },
    { table, restoreViews: ids },
    ( response ) => {
        const stored = storedTable( response, table );
        return ! stored.hiddenViews.length && ! stored.views.some( ( entry ) => entry && ids.includes( entry.id ) );
    },
);

export const getSharedViews = ( table ) => state.shared[ table ] || [];

export const saveSharedView = ( table, view ) => saveNow( `${ endpoint() }/shared-view`, 'POST', { table, view }, ( response ) => holdsView( storedSharedViews( response, table ), view ) ).then( fromServer ).then( ( response ) => !! response );

export const deleteSharedView = ( table, id ) => saveNow( `${ endpoint() }/shared-view?table=${ encodeURIComponent( table ) }&id=${ encodeURIComponent( id ) }`, 'DELETE', undefined, ( response ) => ! storedSharedViews( response, table ).some( ( entry ) => entry && entry.id === id ) ).then( fromServer ).then( ( response ) => !! response );

const readLocal = ( key ) => {
    try {
        return window.localStorage.getItem( key );
    } catch ( error ) {
        return null;
    }
};

/**
 * Carry over once what this browser kept before 20.0.0: the chosen columns per table
 * (`wprm-admin-manage-<id>-columns`) and the rows per page. The browser copy is left alone.
 *
 * @param {Object} datatables Tables of the page, by key.
 */
export const migrateLocalStorage = ( datatables ) => {
    if ( state.user.migrated ) {
        return;
    }

    const layouts = {};

    Object.keys( datatables ).forEach( ( table ) => {
        const options = datatables[ table ];

        if ( ! options || ! options.id || getLayout( table ) ) {
            return;
        }

        const saved = readLocal( `wprm-admin-manage-${ options.id }-columns` );
        if ( ! saved ) {
            return;
        }

        try {
            const columns = JSON.parse( saved );
            if ( Array.isArray( columns ) ) {
                const layout = { columns: columns.filter( ( id ) => 'string' === typeof id && ! [ 'bulk_edit', 'actions' ].includes( id ) ), widths: {} };
                setTable( table, { layout } );
                layouts[ table ] = layout;
            }
        } catch ( error ) {
            // Nothing usable stored.
        }
    } );

    const pageSize = Number( readLocal( 'wprm-admin-manage-page-size' ) );
    const data = { layouts };
    if ( ! state.user.pageSize && [ 5, 10, 20, 25, 50, 100, 500 ].includes( pageSize ) ) {
        data.pageSize = pageSize;
        state.user.pageSize = pageSize;
    }

    // A new browser may have no columns to import. Leave the user's other devices eligible.
    data.migrated = 0 < Object.keys( layouts ).length;
    if ( ! data.migrated && ! data.pageSize ) {
        return;
    }
    state.user.migrated = data.migrated;
    enqueue( () => send( endpoint(), 'POST', data ) );
};
