const listEndpoint = wprm_admin.endpoints.list;
import ApiWrapper from '../ApiWrapper';

export default {
    // requestOptions: optional ApiWrapper.call() options, like onFailure.
    get(id, requestOptions = {}) {
        return ApiWrapper.call( `${listEndpoint}/${id}?t=${ Date.now() }`, 'GET', false, requestOptions );
    },
    // requestOptions: optional ApiWrapper.call() options, like onFailure.
    save(list, requestOptions = {}) {
        const data = {
            list,
        };

        // Default to create new list.
        let url = listEndpoint;
        let method = 'POST';

        // List ID set? Update an existing one.
        const listId = list.id ? parseInt(list.id) : false;
        if ( listId ) {
            url += `/${listId}`
            method = 'PUT';
        }

        return ApiWrapper.call( url, method, data, requestOptions );
    },
    updateStatus(listId, status) {
        const data = {
            status,
        };

        return ApiWrapper.call( `${listEndpoint}/${listId}`, 'PUT', data );
    },
    delete(id, permanently = false) {
        let endpoint = `${listEndpoint}/${id}`;
        
        if ( permanently ) {
            endpoint += '?force=true';
        }

        return ApiWrapper.call( endpoint, 'DELETE' );
    },
};
