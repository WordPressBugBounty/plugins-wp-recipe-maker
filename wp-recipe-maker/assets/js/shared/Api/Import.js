const modalEndpoint = wprm_admin.endpoints.modal;

import ApiWrapper from '../ApiWrapper';

export default {
    /**
     * Split ingredient lines into amount, unit, name and notes on the server.
     *
     * @param {Array|Object} ingredients Lines by index.
     * @param {Object}       options     ApiWrapper options: `silent` for a request the user
     *                                   didn't start, which then resolves to false on an error
     *                                   instead of showing the error popup.
     * @return {Promise}
     */
    parseIngredients(ingredients, options = {}) {
        const data = {
            ingredients,
        };

        return ApiWrapper.call( `${modalEndpoint}/ingredient/parse`, 'POST', data, options );
    },
    // requestOptions: optional ApiWrapper.call() options, like onFailure.
    aiImportRecipe(text, requestOptions = {}) {
        const data = {
            text,
        };

        return ApiWrapper.call( `${modalEndpoint}/ai-recipe-import`, 'POST', data, requestOptions );
    },
};
