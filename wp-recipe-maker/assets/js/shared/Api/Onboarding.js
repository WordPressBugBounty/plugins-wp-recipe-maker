const onboardingEndpoint = wprm_admin.endpoints.onboarding;

import ApiWrapper from '../ApiWrapper';

/**
 * Routes of the onboarding (includes/public/api/class-wprm-api-onboarding.php).
 */
export default {
    getHome() {
        return ApiWrapper.call( `${ onboardingEndpoint }/home` );
    },
    getFeatures() {
        return ApiWrapper.call( `${ onboardingEndpoint }/features` );
    },
    // Background note of a step for this person: never interrupts with a notice.
    record( event, id = '' ) {
        return ApiWrapper.call( `${ onboardingEndpoint }/state`, 'POST', { event, id }, { silent: true } );
    },
    // requestOptions: optional ApiWrapper.call() options, like onFailure.
    place( data, requestOptions = {} ) {
        return ApiWrapper.call( `${ onboardingEndpoint }/place`, 'POST', data, requestOptions );
    },
    searchPosts( search, recipeId, signal, page = 1 ) {
        const query = new URLSearchParams( { search, recipeId: recipeId || 0, page } );
        return ApiWrapper.call( `${ onboardingEndpoint }/posts?${ query.toString() }`, 'GET', false, { silent: true, signal } );
    },
    getLook( postId ) {
        return ApiWrapper.call( `${ onboardingEndpoint }/look?postId=${ postId ? parseInt( postId, 10 ) : 0 }` );
    },
    // The WPRM Kitchen examples, with Kitchen's catalog asked again when its copy is old.
    getLookDesigns() {
        return ApiWrapper.call( `${ onboardingEndpoint }/look/designs`, 'GET', false, { silent: true } );
    },
    // Add the picked WPRM Kitchen design to the site, right before using it (connected sites only).
    // requestOptions: optional ApiWrapper.call() options, like onFailure.
    installLookDesign( templateId, requestOptions = {} ) {
        return ApiWrapper.call( `${ onboardingEndpoint }/look/install`, 'POST', { templateId }, requestOptions );
    },
    // requestOptions: optional ApiWrapper.call() options, like onFailure.
    // seen: the site's look when the step opened (GET look's "current"), to refuse a stale apply.
    applyLook( look, seen, requestOptions = {} ) {
        return ApiWrapper.call( `${ onboardingEndpoint }/look`, 'POST', { look, seen }, requestOptions );
    },
    // Help's "Check again" (WPRM_Onboarding_Help::get_check()).
    getHelpCheck() {
        return ApiWrapper.call( `${ onboardingEndpoint }/help/check` );
    },
    // "Bring your recipes over" (WPRM_Onboarding_Import).
    getImportSources() {
        return ApiWrapper.call( `${ onboardingEndpoint }/import`, 'GET', false, { silent: true } );
    },
    // page: the next 100 recipes of the picker, from 0.
    getImportSource( uid, page = 0 ) {
        return ApiWrapper.call( `${ onboardingEndpoint }/import/${ encodeURIComponent( uid ) }${ page ? `?page=${ parseInt( page, 10 ) }` : '' }` );
    },
    describeImport( uid, id ) {
        return ApiWrapper.call( `${ onboardingEndpoint }/import/${ encodeURIComponent( uid ) }/${ encodeURIComponent( id ) }` );
    },
    // requestOptions: optional ApiWrapper.call() options, like onFailure.
    convertImport( uid, id, requestOptions = {} ) {
        return ApiWrapper.call( `${ onboardingEndpoint }/import/${ encodeURIComponent( uid ) }/${ encodeURIComponent( id ) }`, 'POST', {}, requestOptions );
    },
    // The licence card on Home: the paid plugin's own licence route (WPRMP_Api_License).
    activateLicence( productId, licenseKey ) {
        return ApiWrapper.call( onboardingEndpoint.replace( /\/onboarding$/, '/license/update' ), 'POST', { product_id: productId, license_key: licenseKey } );
    },
    getDone( recipeId ) {
        return ApiWrapper.call( `${ onboardingEndpoint }/done?recipeId=${ parseInt( recipeId, 10 ) }` );
    },
};
