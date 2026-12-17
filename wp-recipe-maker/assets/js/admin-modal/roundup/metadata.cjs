// Pure roundup merge rules, shared by the modal and Node regression tests.
const escapeText = value => String( value ).replace( /[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ char ]) );
const decodeText = value => value.replace( /&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, ( whole, entity ) => {
    const key = entity.toLowerCase();
    if ( key[0] !== '#' ) { return ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' })[ key ]; }
    const code = key[1] === 'x' ? parseInt( key.slice(2), 16 ) : parseInt( key.slice(1), 10 );
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint( code ) : whole;
} );
function summarySignature( value, legacy = false ) {
    value = String( value || '' ).replace( /\r\n?/g, '\n' );
    if ( legacy ) { return value; }
    // Only normalize the editor's plain paragraph serialization. Formatting is a real edit.
    if ( /<(?!\/?p(?:\s|>)|br\s*\/?>)[^>]+>/i.test( value ) || /<p\s+[^>]+>/i.test( value ) ) { return `formatted:${value}`; }
    return decodeText( value.replace( /<\/p>\s*<p>/gi, '\n' ).replace( /<br\s*\/?>/gi, '\n' ).replace( /<\/?p>/gi, '' ) ).replace( /\u00a0/g, ' ' );
}
function valueSignature( field, value, legacy ) {
    return field === 'image' ? JSON.stringify( [ Number( value && value.id ) || 0, value && value.url || '' ] ) : field === 'summary' ? summarySignature( value, legacy ) : String( value || '' );
}
function hasProtectedDetails( current, autoValues = {}, protectedFields = {}, legacy = false ) {
    return [ 'name', 'summary', 'image', 'credit' ].some( field => {
        if ( protectedFields[ field ] ) { return true; } // Deliberately cleared fields are edits too.
        const empty = field === 'image' ? !( current.image && ( current.image.id || current.image.url ) ) : valueSignature( field, current[ field ], legacy ) === '';
        const unchangedAuto = Object.prototype.hasOwnProperty.call( autoValues, field ) && valueSignature( field, current[ field ], legacy ) === valueSignature( field, autoValues[ field ], legacy );
        return ! empty && ! unchangedAuto;
    } );
}
function mergeMetadata( current, data, autoValues = {}, protectedFields = {}, legacy = false, replace = false ) {
    const candidates = {
        name: data.title || '',
        summary: data.summary ? ( legacy ? data.summary : `<p>${escapeText( data.summary )}</p>` ) : '',
        image: data.image_url ? { id: -1, url: data.image_url } : null,
        credit: data.image_url ? data.credit || '' : '',
    };
    const updates = {};
    let kept = 0;
    for ( const field of Object.keys( candidates ) ) {
        if ( ! candidates[ field ] ) { continue; }
        // Never assign a fetched image's credit to a different, protected image.
        if ( field === 'credit' && ! updates.image && current.image && current.image.url !== data.image_url ) { continue; }
        const empty = field === 'image' ? !( current.image && ( current.image.id || current.image.url ) ) : valueSignature( field, current[ field ], legacy ) === '';
        const unchangedAuto = Object.prototype.hasOwnProperty.call( autoValues, field ) && valueSignature( field, current[ field ], legacy ) === valueSignature( field, autoValues[ field ], legacy );
        if ( replace || ( ! protectedFields[ field ] && ( empty || unchangedAuto ) ) ) { updates[ field ] = candidates[ field ]; }
        else { kept++; }
    }
    // A replacement image must not inherit an untouched or explicitly replaced credit.
    const unchangedCredit = ! protectedFields.credit && Object.prototype.hasOwnProperty.call( autoValues, 'credit' ) && current.credit === autoValues.credit;
    if ( updates.image && ! candidates.credit && ( replace || unchangedCredit ) ) { updates.credit = ''; }
    return { updates, kept };
}
function clearAutofilled( current, autoValues, protectedFields = {}, legacy = false ) {
    const updates = {};
    for ( const field of Object.keys( autoValues ) ) {
        if ( ! protectedFields[ field ] && valueSignature( field, current[ field ], legacy ) === valueSignature( field, autoValues[ field ], legacy ) ) {
            updates[ field ] = field === 'image' ? { id: 0, url: '' } : '';
        }
    }
    // Saving an image locally protects it; keep its attribution with it on URL changes.
    if ( ! updates.image && current.image && ( current.image.id || current.image.url ) ) { delete updates.credit; }
    return updates;
}
function retryMessage( seconds, __wprm ) {
    const value = Math.max( 1, Math.ceil( Number( seconds ) || 1 ) );
    if ( value < 60 ) { return value === 1 ? __wprm( 'Try again in 1 second.' ) : __wprm( 'Try again in %s seconds.' ).replace( '%s', value ); }
    if ( value < 3600 ) {
        const minutes = Math.ceil( value / 60 );
        return minutes === 1 ? __wprm( 'Try again in about 1 minute.' ) : __wprm( 'Try again in about %s minutes.' ).replace( '%s', minutes );
    }
    const hours = Math.ceil( value / 3600 );
    return hours === 1 ? __wprm( 'Try again in about 1 hour.' ) : __wprm( 'Try again in about %s hours.' ).replace( '%s', hours );
}
function missingDetailsMessage( data, __wprm ) {
    const fields = [];
    if ( ! data.title ) { fields.push( __wprm( 'Name' ) ); }
    if ( ! data.summary ) { fields.push( __wprm( 'Summary' ) ); }
    if ( ! data.image_url ) { fields.push( __wprm( 'Image' ) ); }
    return fields.length ? __wprm( 'Missing details: %s.' ).replace( '%s', fields.join( ', ' ) ) : '';
}
// The link rule is shared with the Manage page's link fields (shared/links.cjs).
const { DEFAULT_LINK_PROTOCOLS, validHttpUrl, linkProblem } = require( '../../shared/links.cjs' );

// Load details needs a complete http(s) URL with a host.
const validMetadataUrl = validHttpUrl;

/**
 * What is wrong with a roundup item's link, if anything (linkProblem() in shared/links.cjs).
 *
 * @param {string} value The link.
 * @param {string[]} protocols The schemes WordPress keeps (wp_allowed_protocols()); its default list when not given.
 * @return {string} '' when it can be saved, 'dot-relative' or 'invalid'.
 */
const roundupLinkProblem = ( value, protocols = DEFAULT_LINK_PROTOCOLS ) => linkProblem( value, protocols );

/**
 * Whether a roundup item's link can be saved (roundupLinkProblem).
 *
 * @param {string} value The link.
 * @param {string[]} protocols The schemes WordPress keeps.
 * @return {boolean}
 */
function validRoundupLink( value, protocols = DEFAULT_LINK_PROTOCOLS ) {
    return '' === roundupLinkProblem( value, protocols );
}
function currentRequest( request, generation, state ) {
    return request.generation === generation && request.url === state.link && state.type === 'external';
}
module.exports = { escapeText, summarySignature, valueSignature, hasProtectedDetails, mergeMetadata, clearAutofilled, retryMessage, missingDetailsMessage, validMetadataUrl, validRoundupLink, roundupLinkProblem, currentRequest, DEFAULT_LINK_PROTOCOLS };
