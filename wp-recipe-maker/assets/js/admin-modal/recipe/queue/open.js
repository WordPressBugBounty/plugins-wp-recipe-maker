import Api from 'Shared/Api';
import ApiWrapper from 'Shared/ApiWrapper';

const unavailableCodes = [ 'rest_post_invalid_id', 'rest_forbidden_context', 'rest_cannot_read', 'rest_cannot_edit' ];
export const normalizeQueueIds = ( ids ) => Array.from( new Set( ( Array.isArray( ids ) ? ids : [] ).map( Number ).filter( ( id ) => Number.isInteger( id ) && 0 < id ) ) ).slice( 0, 20000 );

// Where the editor has the field of a check, by the id the checks store with a recipe
// (WPRM_Seo_Checker). A check without a field in the editor, like "Not in a post" or a
// missing rating, has none: the recipe then opens on its name, with the Checks panel.
const checkTargets = {
    name: { section: 'general', field: 'name' },
    image: { section: 'general', field: 'photo' },
    image_size: { section: 'general', field: 'photo' },
    summary: { section: 'general', field: 'summary' },
    servings: { section: 'general', field: 'servings' },
    cost: { section: 'general', field: 'cost' },
    times: { section: 'times' },
    equipment: { section: 'equipment' },
    ingredients: { section: 'ingredients' },
    instructions: { section: 'instructions' },
    course: { section: 'categories', field: 'course' },
    cuisine: { section: 'categories', field: 'cuisine' },
    keyword: { section: 'categories', field: 'keyword' },
    calories: { section: 'nutrition', field: 'calories' },
    video_name: { section: 'general', field: 'video' },
    video_image: { section: 'general', field: 'video' },
    video_upload_date: { section: 'general', field: 'video' },
    video_description: { section: 'general', field: 'video' },
    video_unavailable: { section: 'general', field: 'video' },
};

/**
 * The checks a list was filtered on, from the value of the Checks filter ("missing:image,calories").
 *
 * @param {Array} filters The table's filters, [ { id, value } ].
 * @return {Array} Check ids, "required" for anything Google requires. Empty for another filter.
 */
export const getQueueChecks = ( filters ) => {
    const checks = [];
    ( Array.isArray( filters ) ? filters : [] ).forEach( ( entry ) => {
        if ( entry && 'seo' === entry.id && 'string' === typeof entry.value && 0 === entry.value.indexOf( 'missing:' ) ) {
            entry.value.substring( 8 ).split( ',' ).map( ( id ) => id.trim() ).forEach( ( id ) => {
                if ( /^[a-z0-9_]+$/.test( id ) && ! checks.includes( id ) ) {
                    checks.push( id );
                }
            } );
        }
    } );
    return checks;
};

/**
 * Where a recipe of a list filtered on checks opens: the field of the first of those checks
 * this recipe is missing, in the order the filter names them. A check without a field in the
 * editor ("Not in a post", ratings) is passed over for the next one that has a field.
 *
 * @param {Object} seo    The recipe's stored checks: { issues: [ { id, level } ] }.
 * @param {Array}  checks Check ids the list was filtered on.
 * @return {Object|null} { section, field }, or null for the name.
 */
export const getQueueTarget = ( seo, checks ) => {
    const issues = seo && Array.isArray( seo.issues ) ? seo.issues.filter( ( issue ) => issue && issue.id ) : [];
    for ( const check of ( Array.isArray( checks ) ? checks : [] ) ) {
        const issue = issues.find( ( entry ) => ( 'required' === check ? 'required' === entry.level : entry.id === check ) && checkTargets[ entry.id ] );
        if ( issue ) {
            return checkTargets[ issue.id ];
        }
    }
    return null;
};

// Where the editor has the field of a Manage column, by the column's id.
const columnTargets = {
    name: { section: 'general', field: 'name' },
    type: { section: 'general', field: 'type' },
    summary: { section: 'general', field: 'summary' },
    servings: { section: 'general', field: 'servings' },
    image: { section: 'general', field: 'photo' },
    image_size: { section: 'general', field: 'photo' },
    pin_image: { section: 'general', field: 'pin_image' },
    pin_image_repin_id: { section: 'general', field: 'pin_image' },
    video: { section: 'general', field: 'video' },
    author_display: { section: 'general', field: 'author' },
    author: { section: 'general', field: 'author' },
    prep_time: { section: 'times', field: 'prep_time' },
    cook_time: { section: 'times', field: 'cook_time' },
    custom_time: { section: 'times', field: 'custom_time' },
    total_time: { section: 'times', field: 'total_time' },
    equipment: { section: 'equipment' },
    ingredient: { section: 'ingredients' },
    unit_conversion: { section: 'ingredients' },
    instructions: { section: 'instructions' },
    notes: { section: 'notes' },
    nutrition: { section: 'nutrition' },
};
const columnPrefixes = { tag_: 'categories', nutrition_: 'nutrition', custom_field_: 'custom-fields' };

const getColumnTarget = ( id ) => {
    if ( 'string' !== typeof id ) {
        return null;
    }
    if ( Object.prototype.hasOwnProperty.call( columnTargets, id ) ) {
        return columnTargets[ id ];
    }
    const prefix = Object.keys( columnPrefixes ).find( ( entry ) => 0 === id.indexOf( entry ) && id.length > entry.length );
    return prefix ? { section: columnPrefixes[ prefix ], field: id.substring( prefix.length ) } : null;
};

/**
 * Where every recipe of a list filtered on a field opens: that field in the editor, like
 * Calories for "Calories is empty". With several such filters an "is empty" one goes first,
 * then the order they were added in. The Checks filter is not one of these: what a recipe is
 * missing differs per recipe (getQueueTarget()), and comes before this.
 *
 * @param {Array} filters The table's filters, [ { id, value, empty } ]: `empty` for one that asks
 *                        for recipes with nothing in the field.
 * @return {Object|null} { section, field }, or null when no filter is on a field of the editor.
 */
export const getQueueStart = ( filters ) => {
    const entries = ( Array.isArray( filters ) ? filters : [] ).filter( ( entry ) => entry && 'seo' !== entry.id && getColumnTarget( entry.id ) );
    const first = entries.find( ( entry ) => true === entry.empty ) || entries[0];
    return first ? getColumnTarget( first.id ) : null;
};

/**
 * The checks stored with a recipe, as the Manage table has them. False when they can't be had.
 */
const loadStoredChecks = ( id, signal ) => ApiWrapper.call( `${ wprm_admin.endpoints.manage }/recipe`, 'POST', {
    route: 'recipe', type: 'recipe', format: 'table', ids: [ id ], fields: [ 'seo' ], page: 0, pageSize: 1, skip_total: true,
}, { signal, silent: true } ).then( ( data ) => ( data && Array.isArray( data.rows ) && data.rows[0] && data.rows[0].seo ? data.rows[0].seo : false ), () => false );

/**
 * Load a recipe of the list for the editor.
 *
 * @param {number}      id     Recipe ID.
 * @param {AbortSignal} signal Stops the requests.
 * @param {Array}       checks Check ids the list was filtered on: the answer then says where
 *                             this recipe opens (`target`, null for its name).
 */
export const loadQueueRecipe = async ( id, signal, checks = [] ) => {
    // Asked for at the same time as the recipe, so the list is as fast as without.
    const stored = Array.isArray( checks ) && checks.length ? loadStoredChecks( id, signal ) : Promise.resolve( false );
    const result = await Api.recipe.getForEditing( id, { signal, suppressErrorCodes: unavailableCodes, returnSuppressedError: true } );
    if ( result && unavailableCodes.includes( result.suppressedErrorCode ) ) {
        return { unavailable: true };
    }
    if ( ! result || ! result.recipe || ! result.recipe.id ) {
        throw new Error( 'Could not load the next recipe.' );
    }
    return { recipe: result.recipe, target: getQueueTarget( await stored, checks ) };
};

// A recipe of a list opens on its name, unless the list says otherwise: a check it is missing
// (loadQueueRecipe()'s target), or else the field the list was filtered on (queue.start).
export const QUEUE_START = { section: 'general', field: 'name' };

/**
 * Start from an editable snapshot, skipping entries that disappeared before opening.
 * Resolves to true when the editor opened, false when no recipe could be opened, and null when
 * isCurrent() said, right before opening, that the list is no longer wanted.
 *
 * `checks` are the check ids the list was filtered on (getQueueChecks()): each recipe then
 * opens at the first of those it is missing. `start` is the field the list was filtered on
 * (getQueueStart()), for a recipe without such a check.
 */
export const openRecipeQueue = async ( { ids, label, showChecks = false, checks = [], start = null, editorArgs = {}, isCurrent = null } ) => {
    ids = normalizeQueueIds( ids );
    const progress = {};
    for ( let index = 0; index < ids.length; index++ ) {
        const next = await loadQueueRecipe( ids[ index ], undefined, checks );
        if ( isCurrent && ! isCurrent() ) {
            return null;
        }
        if ( next.unavailable ) {
            progress[ ids[ index ] ] = 'skipped';
        } else {
            window.WPRM_Modal.open( 'recipe', {
                ...editorArgs,
                recipe: next.recipe,
                scrollToGroup: next.target || start || QUEUE_START,
                // atField: this recipe opens at the field of a check or filter (Shell then keeps that field in view).
                queue: { ids, index, label, showChecks, checks, start, atField: !! ( next.target || start ), progress, skippedUnavailable: index },
            } );
            return true;
        }
    }
    return false;
};
