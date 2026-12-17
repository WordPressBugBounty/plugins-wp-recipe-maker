/**
 * Which fixed filters (#/<table>/<key>=<value>) the route of a table applies: true for any
 * filter of the table, or the keys it matches exactly. A table can say so with fixedFilters.
 */
const FIXED_FILTERS_BY_ROUTE = {
    recipe: true,
    taxonomy: true,
    revision: [ 'recipe_id' ],
    rating: [ 'recipe_id', 'post_id', 'comment_id', 'user_id' ],
    analytics: [ 'recipe_id', 'post_id', 'user_id' ],
    changelog: [ 'object_id', 'user_id' ],
};

export const getFixedFilters = ( options ) => {
    if ( ! options ) {
        return [];
    }
    if ( Object.prototype.hasOwnProperty.call( options, 'fixedFilters' ) ) {
        return options.fixedFilters;
    }
    return FIXED_FILTERS_BY_ROUTE[ options.route ] || [];
};
