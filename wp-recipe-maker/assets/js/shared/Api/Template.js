import AjaxWrapper from '../AjaxWrapper';

// The Template Editor's own requests are in template-editor/api. What stays here is shared.
export default {
    searchRecipes(input) {
        return AjaxWrapper.call('wprm_search_recipes', {
            search: input,
        }).then((data) => {
            // Return recipes_with_id if available, otherwise empty array.
            return data && data.recipes_with_id ? data.recipes_with_id : [];
        });
    },
};
