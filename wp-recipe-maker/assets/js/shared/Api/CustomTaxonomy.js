const customTaxonomiesEndpoint = wprm_admin.endpoints.custom_taxonomies;

import ApiWrapper from 'Shared/ApiWrapper';

export default {
    // requestOptions: optional ApiWrapper.call() options, like onFailure.
    save( editing, taxonomy, requestOptions = {} ) {
        const data = {
            ...taxonomy,
        };

        const method = editing ? 'PUT' : 'POST';

        return ApiWrapper.call( customTaxonomiesEndpoint, method, data, requestOptions );
    },
};
