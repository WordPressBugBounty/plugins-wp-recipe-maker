const manageEndpoint = wprm_admin.endpoints.manage;
const ratingEndpoint = wprm_admin.endpoints.rating;
const taxonomyEndpoint = wprm_admin.endpoints.taxonomy;

import ApiWrapper from '../ApiWrapper';


export default {
    getRecipeIds( args ) {
        // Only the ids, for the "one by one" queue.
        return ApiWrapper.call( `${manageEndpoint}/recipe`, 'POST', { ...args, ids_only: true } );
    },
    getData(args) {
        // Every caller gets the answer to its own request: the table decides which answer is
        // the latest one (DataTable.fetchData). A failed request resolves to false.
        return ApiWrapper.call( `${manageEndpoint}/${args.route}`, 'POST', args ).then( ( json ) => json, () => false );
    },
    deleteUserRatings(id) {
        return ApiWrapper.call( `${ratingEndpoint}/recipe/${id}`, 'DELETE' );
    },
    getTerm(type, id) {
        return ApiWrapper.call( `${taxonomyEndpoint}${type}/${id}` );
    },
    // requestOptions, here and below: optional ApiWrapper.call() options, like onFailure.
    createTerm(type, name, requestOptions = {}) {
        const data = {
            name,
        };

        return ApiWrapper.call( `${taxonomyEndpoint}${type}`, 'POST', data, requestOptions );
    },
    cloneTerm(type, id, name, requestOptions = {}) {
        const data = {
            type,
            id,
            name,
        };

        return ApiWrapper.call( `${manageEndpoint}/taxonomy/clone`, 'POST', data, requestOptions );
    },
    deleteTerm(type, id) {
        return ApiWrapper.call( `${taxonomyEndpoint}${type}/${id}?force=true`, 'DELETE' );
    },
    renameTerm(type, id, name, requestOptions = {}) {
        const data = {
            name,
        };

        return ApiWrapper.call( `${taxonomyEndpoint}${type}/${id}`, 'POST', data, requestOptions );
    },
    changeTermSlug(type, id, slug, requestOptions = {}) {
        const data = {
            slug,
        };

        return ApiWrapper.call( `${taxonomyEndpoint}${type}/${id}`, 'POST', data, requestOptions );
    },
    changeTermDescription(type, id, description, requestOptions = {}) {
        const data = {
            description,
        };

        return ApiWrapper.call( `${taxonomyEndpoint}${type}/${id}`, 'POST', data, requestOptions );
    },
    renameTermLabel(type, id, label, requestOptions = {}) {
        const data = {
            type,
            id,
            label,
        };

        return ApiWrapper.call( `${manageEndpoint}/taxonomy/label`, 'POST', data, requestOptions );
    },
    updateTermLanguage(type, id, language) {
        const data = {
            type,
            id,
            language,
        };

        return ApiWrapper.call( `${manageEndpoint}/taxonomy/language`, 'POST', data );
    },
    mergeTerm(type, oldId, newId, requestOptions = {}) {
        const data = {
            type,
            oldId,
            newId,
        };

        return ApiWrapper.call( `${manageEndpoint}/taxonomy/merge`, 'POST', data, requestOptions );
    },
    // requestOptions: optional ApiWrapper.call() options, like onFailure.
    updateTaxonomyMeta(type, id, meta, requestOptions = {}) {
        let data = {};
        data[ type ] = meta;

        return ApiWrapper.call( `${taxonomyEndpoint}${type}/${id}`, 'POST', data, requestOptions );
    },
    // requestOptions: optional ApiWrapper.call() options, like onFailure.
    previewPluralUpdate(type, id, previousPlural, after = 0, requestOptions = {}) {
        const data = {
            type,
            id,
            previous_plural: previousPlural,
            after,
        };

        return ApiWrapper.call( `${manageEndpoint}/taxonomy/plural/preview`, 'POST', data, requestOptions );
    },
    applyPluralUpdate(type, id, plural, previousPlural, changes) {
        const data = {
            type,
            id,
            plural,
            previous_plural: previousPlural,
            changes,
        };

        // The plural changed since the preview. The modal shows its own message.
        return ApiWrapper.call( `${manageEndpoint}/taxonomy/plural/apply`, 'POST', data, {
            suppressErrorCodes: [ 'wprm_plural_changed' ],
            returnSuppressedError: true,
        } );
    },
    bulkEdit(route, type, ids, action, requestOptions = {}) {
        const data = {
            type,
            ids,
            action,
        };

        return ApiWrapper.call( `${manageEndpoint}/${route}/bulk`, 'POST', data, requestOptions );
    },
    // Another term with this name, as { term_id, name }; term_id is 0 when there is none.
    // Quiet: false when the site did not answer.
    nameTaken(type, name, exclude = 0) {
        const data = {
            type,
            name,
            exclude,
        };

        return ApiWrapper.call( `${manageEndpoint}/taxonomy/name-taken`, 'POST', data, { silent: true } );
    },
    // requestOptions: optional ApiWrapper.call() options, like onFailure.
    getTermId(taxonomy, name, requestOptions = {}) {
        const data = {
            taxonomy,
            name,
        };

        return ApiWrapper.call( `${manageEndpoint}/taxonomy/term-id`, 'POST', data, requestOptions );
    },
    getShoppingGroups(search = '') {
        const data = {
            search,
            limit: 50,
        };

        return ApiWrapper.call( `${manageEndpoint}/taxonomy/shopping-groups`, 'POST', data ).then((response) => {
            return response && response.groups ? response.groups : [];
        });
    },
};
