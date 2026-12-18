/**
 * Recipe checks that run in the editor right away, before the server check returns
 * (docs/plans/archive/20.0.0-recipe-modal.md, section 9.2). They use the server checker's issue ids,
 * so the merged list counts each issue once.
 *
 * Issue shape, shared with POST /wp-recipe-maker/v1/modal/check:
 * { id, level: 'required' | 'recommended' | 'optional', group: 'information' | 'improvements',
 *   message, target: { section, field } }
 */

const stripTags = ( value ) => String( value || '' ).replace( /<[^>]*>/g, '' ).trim();

/**
 * Checks on the recipe as it is in the editor.
 *
 * @param {Object} recipe Recipe.
 * @param {Object} labels Translated messages: name, image.
 * @return {Array} Issues.
 */
export const getClientIssues = ( recipe, labels ) => {
    const issues = [];

    // Recipes of type Other output no metadata.
    if ( ! recipe || 'other' === recipe.type ) {
        return issues;
    }

    if ( ! stripTags( recipe.name ) ) {
        issues.push( { id: 'name', level: 'required', group: 'information', message: labels.name, target: { section: 'general', field: 'name' } } );
    }

    // A media library photo, or an external one as imports can leave (image_id 'url'), as the
    // server check accepts them.
    const hasPhoto = 0 < parseInt( recipe.image_id, 10 )
        || ( 'url' === recipe.image_id && /^https?:\/\//i.test( `${ recipe.image_url || '' }` ) );

    if ( ! hasPhoto ) {
        issues.push( {
            id: 'image',
            // How-to instructions only recommend an image.
            level: 'howto' === recipe.type ? 'recommended' : 'required',
            group: 'information',
            message: labels.image,
            target: { section: 'general', field: 'photo' },
        } );
    }

    return issues;
};

/**
 * Merge client and server issues. The client's version of an issue wins, because it
 * reflects the recipe as it is now; the server's other issues follow.
 *
 * @param {Array} clientIssues Issues from getClientIssues().
 * @param {Array} serverIssues Issues from the last server check.
 * @param {Array} clientIds    Ids the client checks, so a server issue the client no longer
 *                             finds (a name was just typed) is dropped right away.
 * @return {Array} Issues.
 */
export const mergeIssues = ( clientIssues, serverIssues, clientIds = [ 'name', 'image' ] ) => {
    const byId = new Map();

    ( serverIssues || [] ).forEach( ( issue ) => {
        if ( issue && issue.id && ! clientIds.includes( issue.id ) ) {
            byId.set( issue.id, issue );
        }
    } );
    clientIssues.forEach( ( issue ) => byId.set( issue.id, issue ) );

    return Array.from( byId.values() );
};

/**
 * Total time as Google reads it: the total time, or prep plus cook time.
 *
 * @param {Object} recipe Recipe.
 * @return {number} Minutes, 0 when unknown.
 */
export const getSearchTotalTime = ( recipe ) => {
    const total = parseInt( recipe.total_time, 10 ) || 0;
    if ( total ) {
        return total;
    }

    const prep = parseInt( recipe.prep_time, 10 ) || 0;
    const cook = parseInt( recipe.cook_time, 10 ) || 0;

    return prep && cook ? prep + cook : 0;
};
