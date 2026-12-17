const utilitiesEndpoint = wprm_admin.endpoints.utilities;
import ApiWrapper from '../ApiWrapper';

export default {
    // requestOptions: optional ApiWrapper.call() options, like onFailure.
    getUrlMetadata(url, provider, refresh = false, requestOptions = {}) {
        return ApiWrapper.call( `${utilitiesEndpoint}/url_metadata`, 'POST', { url, provider, refresh }, {
            suppressErrorCodes: [ 'invalid_url', 'invalid_provider', 'invalid_refresh' ].map( code => `wprm_url_metadata_${code}` ),
            returnSuppressedError: true,
            ...requestOptions,
        } );
    },
    // requestOptions: optional ApiWrapper.call() options, like onFailure.
    saveImage(url, requestOptions = {}) {
        const data = {
            url,
        };

        return ApiWrapper.call( `${utilitiesEndpoint}/save_image`, 'POST', data, requestOptions );
    },
    giveFeedback(feedback) {
        const data = {
            feedback,
        };

        return ApiWrapper.call( `${utilitiesEndpoint}/feedback`, 'POST', data );
    },
    // requestOptions: optional ApiWrapper.call() options, like onFailure and returnSuppressedError
    // (a missing post then answers { suppressedErrorCode: 'wprm_post_not_found' }).
    getPostSummary(id, requestOptions = {}) {
        return ApiWrapper.call( `${utilitiesEndpoint}/post_summary/${id}`, 'GET', false, {
            // Missing/deleted posts are handled in the roundup item UI.
            suppressErrorCodes: [ 'wprm_post_not_found' ],
            ...requestOptions,
        } );
    },
    previewRecipe( json, { session, generation, ...options } = {} ) {
        const data = {
            json,
            ...( session ? { session, generation } : {} ),
        };
        return ApiWrapper.call( `${utilitiesEndpoint}/preview`, 'POST', data, options );
    },
};
