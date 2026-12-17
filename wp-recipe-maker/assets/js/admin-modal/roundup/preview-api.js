import ApiWrapper from 'Shared/ApiWrapper';

// Keep this new API operation with its consumer. Other admin entries can have already
// initialized the shared Utilities object from an older cached bundle.
// requestOptions: optional ApiWrapper.call() options, like onFailure.
export function previewRoundup( item, listTemplate, previewTemplate = '', requestOptions = {} ) {
    const payload = Array.isArray( item ) ? { items: item } : { item };
    return ApiWrapper.call( `${wprm_admin.endpoints.utilities}/roundup_preview`, 'POST', { ...payload, list_template: listTemplate, preview_template: previewTemplate }, {
        suppressErrorCodes: [ 'wprm_roundup_preview_invalid', 'wprm_roundup_preview_forbidden' ],
        ...requestOptions,
    } );
}
