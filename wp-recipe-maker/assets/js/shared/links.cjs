/**
 * One rule for a link someone types in the admin: the roundup window (admin-modal/roundup) and
 * the link fields of the Manage page (ingredient, equipment and term links, grid links) use it.
 * Plain CommonJS, so the node tests (tests/checks/links.test.cjs) load it as the build does.
 */

// wp_allowed_protocols() of WordPress core, for when the page doesn't pass the site's own list
// (wprm_admin.link_protocols). javascript:, data:, file: and the like aren't in it.
const DEFAULT_LINK_PROTOCOLS = [ 'http', 'https', 'ftp', 'ftps', 'mailto', 'news', 'irc', 'irc6', 'ircs', 'gopher', 'nntp', 'feed', 'telnet', 'mms', 'rtsp', 'sms', 'svn', 'tel', 'fax', 'xmpp', 'webcal', 'urn' ];

/**
 * Whether the value is a complete http(s) URL with a host, at most 4096 bytes, without spaces,
 * control characters or backslashes.
 *
 * @param {string} value
 * @return {boolean}
 */
function validHttpUrl( value ) {
    if ( typeof value !== 'string' || ! value || new TextEncoder().encode( value ).length > 4096 || /[\u0000-\u0020\u007f\\]/.test( value ) ) { return false; }
    try { const url = new URL( value ); return [ 'http:', 'https:' ].includes( url.protocol ) && !! url.hostname; } catch ( _ ) { return false; }
}

/**
 * The schemes this site keeps in links (wp_allowed_protocols(), passed as wprm_admin.link_protocols),
 * or undefined for WordPress's default list.
 *
 * @return {string[]|undefined}
 */
function siteLinkProtocols() {
    return 'undefined' !== typeof wprm_admin && wprm_admin && wprm_admin.link_protocols ? Object.values( wprm_admin.link_protocols ) : undefined;
}

/**
 * What is wrong with a link, if anything. A link is fine when WordPress keeps it as that link on
 * the front end (esc_url): a complete http(s) URL, a host without a scheme (example.com/soup/,
 * which WordPress gives http://), a protocol-relative link with a host (//example.com/soup/) and
 * links on the same site (/recipes/soup/, ?p=12, #soup). Spaces in the path or query are fine:
 * WordPress links them as %20. Other schemes WordPress keeps (wp_allowed_protocols(), like mailto:
 * and tel:) are fine with something after the colon.
 * Not: schemes WordPress drops (javascript:, data:, file:…), text that is no host, and ./ or ../
 * links, which WordPress turns into http://./… and http://../….
 *
 * @param {string}   value     The link.
 * @param {string[]} protocols The schemes WordPress keeps (wp_allowed_protocols()); its default list when not given.
 * @return {string} '' when it is fine, 'dot-relative' or 'invalid'.
 */
function linkProblem( value, protocols = DEFAULT_LINK_PROTOCOLS ) {
    if ( typeof value !== 'string' ) { return 'invalid'; }
    const link = value.trim();
    // Only plain spaces inside the link, no tabs, line breaks or other control characters.
    if ( ! link || new TextEncoder().encode( link ).length > 4096 || /[\t\n\v\f\r\u0000-\u001f\u007f\u0085\u00a0\u2028\u2029\\]/.test( link ) ) { return 'invalid'; }
    if ( /^\.\.?(\/|$)/.test( link ) ) { return 'dot-relative'; }
    const encoded = link.replace( / /g, '%20' );
    // A scheme: http(s) needs a host, another one WordPress keeps needs something after the colon.
    // "example.com:8080/soup" reads as a scheme too, and WordPress drops it.
    const scheme = link.match( /^([a-z][a-z0-9+.-]*):/i );
    if ( scheme ) {
        const name = scheme[1].toLowerCase();
        if ( 'http' === name || 'https' === name ) { return validHttpUrl( encoded ) ? '' : 'invalid'; }
        const allowed = Array.isArray( protocols ) && protocols.length ? protocols : DEFAULT_LINK_PROTOCOLS;
        return allowed.map( ( protocol ) => String( protocol ).toLowerCase() ).includes( name ) && link.length > scheme[0].length ? '' : 'invalid';
    }
    // Protocol-relative: a host must follow.
    if ( /^\/\//.test( link ) ) {
        if ( ! /^\/\/[^\/?#\s]/.test( link ) ) { return 'invalid'; }
        return validHttpUrl( `https:${ encoded }` ) ? '' : 'invalid';
    }
    // On the same site.
    if ( /^[\/?#]/.test( link ) ) { return ''; }
    // A host without a scheme, with at least one dot.
    return /^[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)+(?:[\/?#]|$)/u.test( link ) ? '' : 'invalid';
}

/**
 * What to tell the user about a link's problem (linkProblem()).
 *
 * @param {string}   problem 'dot-relative', 'invalid', or '' for none.
 * @param {Function} __wprm  The translation function.
 * @return {string} The message, or '' for no problem.
 */
function linkProblemMessage( problem, __wprm ) {
    if ( 'dot-relative' === problem ) {
        return __wprm( 'Links that start with ./ or ../ don\'t work here. For a page on this site, start with a /.' );
    }
    return problem ? __wprm( 'This doesn\'t look like a link. Start it with https:// or a /.' ) : '';
}

module.exports = { DEFAULT_LINK_PROTOCOLS, validHttpUrl, siteLinkProtocols, linkProblem, linkProblemMessage };
