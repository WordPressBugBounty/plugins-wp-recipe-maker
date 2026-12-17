import { __wprm } from './Translations';

// Email searches must never enter the generic API wrapper's diagnostic logs
// or its support-email payload. Errors here are deliberately shown in place.
export async function emailRequest( url, body = undefined, signal = undefined ) {
    const response = await fetch( url, {
        method: body === undefined ? 'GET' : 'POST', credentials: 'same-origin', cache: 'no-store', signal,
        headers: { 'Content-Type': 'application/json', 'X-WP-Nonce': ( window.wpApiSettings && window.wpApiSettings.nonce ) || wprm_admin.api_nonce },
        ...( body === undefined ? {} : { body: JSON.stringify( body ) } ),
    } );
    if ( ! response.ok ) {
        // The error keeps the response's status, code and data (like a settings conflict) for callers that handle it.
        const result = await response.json().catch( () => null );
        const code = result && typeof result.code === 'string' ? result.code : '';
        let message = [ 401, 403 ].includes( response.status ) ? __wprm( 'Your session expired or you do not have permission. Reload this page and sign in again.' ) : __wprm( 'This action could not be completed. Please try again.' );
        if ( response.status === 409 && code === 'wprm_email_collection_restore_expired' && typeof result.message === 'string' ) {
            message = result.message.slice( 0, 1000 );
        }
        const error = new Error( message );
        error.status = response.status;
        error.code = code;
        error.data = result && result.data && typeof result.data === 'object' ? result.data : null;
        throw error;
    }
    return response.json();
}
