/**
 * Recipe fields whose stored value the site couldn't read, like ingredients another plugin
 * saved in a broken format (WPRM_Recipe::meta_issues()). They load empty. A save leaves such
 * a field out while the editor didn't change it, so the stored value stays for a repair.
 * Changing it replaces the stored value, which the site backs up first (WPRM_Recipe_Saver).
 */

const hasOwn = ( object, key ) => Object.prototype.hasOwnProperty.call( object, key );

/**
 * The recipe data keys of each field a save writes. Both the grouped and the flat key, as the
 * site saves the grouped one when only that is sent.
 */
export const UNREADABLE_FIELD_KEYS = {
    ingredients: [ 'ingredients', 'ingredients_flat' ],
    instructions: [ 'instructions', 'instructions_flat' ],
    equipment: [ 'equipment' ],
    servings_advanced: [ 'servings_advanced' ],
    checks_set_aside: [ 'checks_set_aside' ],
};

/**
 * The fields of a recipe the site couldn't read.
 *
 * @param {Object} recipe Recipe data from the site.
 * @return {string[]} Fields, like [ 'ingredients' ].
 */
export const getUnreadableFields = ( recipe ) => {
    const issues = recipe && recipe.meta_issues && 'object' === typeof recipe.meta_issues && ! Array.isArray( recipe.meta_issues ) ? recipe.meta_issues : {};
    return Object.keys( issues );
};

/**
 * Remember how the unreadable fields of a recipe look when they load, to tell later whether they changed.
 *
 * @param {Object}   recipe Recipe as the editor has it.
 * @param {string[]} fields Unreadable fields.
 * @return {Object} { field: { key: JSON } } for the fields a save writes.
 */
export const snapshotUnreadable = ( recipe, fields ) => {
    const snapshot = {};

    fields.forEach( ( field ) => {
        if ( hasOwn( UNREADABLE_FIELD_KEYS, field ) ) {
            snapshot[ field ] = {};
            UNREADABLE_FIELD_KEYS[ field ].forEach( ( key ) => {
                snapshot[ field ][ key ] = JSON.stringify( recipe ? recipe[ key ] : undefined );
            } );
        }
    } );

    return snapshot;
};

/**
 * A revision leaves out the fields that couldn't be read when it was made. Fill them in empty so
 * the editor can show them, and return them, so a restore leaves them as the site has them.
 *
 * @param {Object} recipe   Recipe data of the revision, changed in place.
 * @param {Object} defaults Data of an empty recipe.
 * @return {string[]} Fields that were left out.
 */
export const fillLeftOutFields = ( recipe, defaults ) => {
    return Object.keys( UNREADABLE_FIELD_KEYS ).filter( ( field ) => {
        const missing = UNREADABLE_FIELD_KEYS[ field ].filter( ( key ) => ! hasOwn( recipe, key ) );

        missing.forEach( ( key ) => {
            recipe[ key ] = defaults && hasOwn( defaults, key ) ? JSON.parse( JSON.stringify( defaults[ key ] ) ) : [];
        } );

        return 0 < missing.length;
    } );
};

/**
 * What a save sends: the recipe without the unreadable fields the editor didn't change.
 *
 * @param {Object} data     Data to send.
 * @param {Object} snapshot From snapshotUnreadable().
 * @return {Object} Data to send.
 */
export const withoutUntouchedUnreadable = ( data, snapshot ) => {
    let result = data;

    Object.keys( snapshot || {} ).forEach( ( field ) => {
        const keys = Object.keys( snapshot[ field ] );
        const untouched = keys.every( ( key ) => JSON.stringify( data[ key ] ) === snapshot[ field ][ key ] );

        if ( untouched ) {
            result = { ...result };
            keys.forEach( ( key ) => {
                delete result[ key ];
            } );
        }
    } );

    if ( hasOwn( result, 'meta_issues' ) ) {
        result = { ...result };
        delete result.meta_issues;
    }

    return result;
};
