const rolloutEndpoint = wprm_admin.endpoints.rollout;

import ApiWrapper from '../ApiWrapper';

/**
 * Routes of what's new and of going back to 10.9 (includes/public/api/class-wprm-api-rollout.php).
 */
export default {
    // Background note that the person saw or closed something: never interrupts with a notice.
    seen( id ) {
        return ApiWrapper.call( `${ rolloutEndpoint }/seen`, 'POST', { id }, { silent: true } );
    },
    // requestOptions: optional ApiWrapper.call() options, like onFailure.
    getGoBackPlan( requestOptions = {} ) {
        return ApiWrapper.call( `${ rolloutEndpoint }/go-back`, 'GET', false, requestOptions );
    },
    // Answers { done: true, redirect } or { done: false, error: { code, message, actions } }.
    // answer: { reason, text, contact, email }; the address is only passed on when contact is true.
    goBack( answer, requestOptions = {} ) {
        const { reason = '', text = '', contact = false, email = '' } = answer || {};
        return ApiWrapper.call( `${ rolloutEndpoint }/go-back`, 'POST', { reason, text, contact: !! contact, email: contact ? email : '' }, requestOptions );
    },
};
