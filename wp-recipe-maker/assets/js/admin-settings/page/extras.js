/**
 * Extra parts under a row's control, for features that need more than the control (section 5 of
 * the plan): by setting id, or for every row that has a key in its structure, like Email
 * Collection's `place`. A component gets { row, value, values }.
 *
 *   addRowExtra( { id: 'email_collection_enabled' }, Readiness );
 *   addRowExtra( { key: 'place' }, PlaceNote );
 */
const byId = {};
const byKey = {};

export const addRowExtra = ( { id, key }, Component ) => {
    if ( id ) {
        byId[ id ] = [ ...( byId[ id ] || [] ), Component ];
    }
    if ( key ) {
        byKey[ key ] = [ ...( byKey[ key ] || [] ), Component ];
    }
};

export const getRowExtras = ( row ) => [
    ...( row.id && byId[ row.id ] ? byId[ row.id ] : [] ),
    ...Object.keys( byKey ).filter( ( key ) => undefined !== row[ key ] ).flatMap( ( key ) => byKey[ key ] ),
];

/**
 * Parts drawn under a row, across the whole width of the section (a chapter's starting points
 * under its main switch), by setting id. Only in a chapter, not in search results. A component
 * gets { row, state }.
 */
const afterById = {};

export const addRowAfter = ( id, Component ) => {
    afterById[ id ] = [ ...( afterById[ id ] || [] ), Component ];
};

export const getRowAfter = ( row ) => ( row.id && afterById[ row.id ] ? afterById[ row.id ] : [] );

/**
 * The same, drawn above a row (starting points at the top of a section's rows).
 */
const beforeById = {};

export const addRowBefore = ( id, Component ) => {
    beforeById[ id ] = [ ...( beforeById[ id ] || [] ), Component ];
};

export const getRowBefore = ( row ) => ( row.id && beforeById[ row.id ] ? beforeById[ row.id ] : [] );
