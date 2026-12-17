/**
 * REST client for /wp-recipe-maker/v1/template-editor/*.
 *
 * Every call resolves (never rejects) to { ok: true, data } or { ok: false, code, status, message,
 * data, failure }. Codes the caller names in `expect` (like a 409 conflict) come back to the
 * caller without a notice. Other failures open the shared request failure notice, unless the
 * caller passes inline: true to show the failure in its own place (with RequestFailureInline).
 */
import ApiWrapper from 'Shared/ApiWrapper';
import { parseJson, showRequestFailure } from 'Shared/RequestFailure';

const endpoints = () => ( window.wprm_admin && window.wprm_admin.endpoints ) || {};
const base = () => endpoints().template_editor || '/wp-json/wp-recipe-maker/v1/template-editor';

/**
 * An address with its query: on sites without pretty permalinks the REST address already has
 * one (?rest_route=...), so the parameters are added to it.
 *
 * @param {string} url Address, possibly with two question marks.
 * @return {string} Address.
 */
export const address = ( url ) => {
	const first = url.indexOf( '?' );
	return -1 === first ? url : url.slice( 0, first + 1 ) + url.slice( first + 1 ).replace( /\?/g, '&' );
};

const query = ( params ) => {
	const pairs = Object.entries( params || {} ).filter( ( [ , value ] ) => undefined !== value && null !== value && '' !== value );
	return pairs.length ? '?' + pairs.map( ( [ key, value ] ) => `${ encodeURIComponent( key ) }=${ encodeURIComponent( value ) }` ).join( '&' ) : '';
};

/**
 * Call a route.
 *
 * @param {string} path Path below template-editor/.
 * @param {string} method HTTP method.
 * @param {object|false} body JSON body.
 * @param {object} options { expect: [ codes ], inline, signal, silent }.
 * @return {Promise<object>} Result.
 */
export function call( path, method = 'GET', body = false, options = {} ) {
	let failure = null;
	return ApiWrapper.call( address( base() + path ), method, body, {
		signal: options.signal,
		onFailure: ( description ) => {
			failure = description;
		},
	} ).then( ( data ) => {
		if ( ! failure && false !== data ) {
			return { ok: true, data };
		}
		if ( ! failure ) {
			// Aborted.
			return { ok: false, code: 'aborted', aborted: true };
		}
		const parsed = parseJson( failure.bodyText || '' );
		const json = parsed.ok && parsed.json && 'object' === typeof parsed.json ? parsed.json : {};
		const result = {
			ok: false,
			code: json.code || failure.code || failure.kind || 'failed',
			status: failure.status || ( failure.response && failure.response.status ) || 0,
			message: json.message || '',
			data: json.data || {},
			failure,
		};
		const expected = ( options.expect || [] ).includes( result.code );
		if ( ! expected && ! options.inline && ! options.silent ) {
			showRequestFailure( failure );
		}
		result.expected = expected;
		return result;
	} );
}

const slugPath = ( slug ) => `/templates/${ encodeURIComponent( slug ) }`;

// What visitors get can change with these calls for templates the call does not name (a site
// style reaches every template that follows it): whoever keeps something drawn listens here.
const liveChangeListeners = new Set();
export const onLiveChange = ( callback ) => {
	liveChangeListeners.add( callback );
	return () => liveChangeListeners.delete( callback );
};
const live = ( promise ) => promise.then( ( result ) => {
	if ( result.ok ) {
		liveChangeListeners.forEach( ( callback ) => callback() );
	}
	return result;
} );

export default {
	overview: ( options = {} ) => call( '/overview', 'GET', false, options ),
	places: ( params = {} ) => call( '/places' + query( params ) ),
	reviewPlaces: ( places, siteStyles ) => call( '/places/review', 'POST', { places: places || null, siteStyles: siteStyles || null } ),
	updatePlaces: ( body ) => live( call( '/places', 'POST', body, { expect: [ 'wprm_template_places_changed', 'wprm_template_site_styles_changed', 'wprm_template_review_changed' ] } ) ),
	recipes: () => call( '/recipes' ),
	chooseRecipe: ( recipeId, recipeType = '' ) => call( '/recipes', 'POST', { recipeId, recipeType } ),
	savePanels: ( panels ) => call( '/panels', 'POST', panels, { silent: true } ),
	render: ( body, options = {} ) => call( '/render', 'POST', body, { inline: true, ...options } ),
	thumbnails: ( body ) => call( '/thumbnails', 'POST', body, { inline: true } ),
	// Quiet: without an answer the designs that ship with the plugin stay.
	kitchenDesigns: () => call( '/kitchen-designs', 'GET', false, { silent: true } ),
	// Add a design of Kitchen's catalog (the server's copy) to the site's templates.
	installKitchenDesign: ( templateId ) => call( '/kitchen-designs/install', 'POST', { templateId }, { inline: true } ),
	create: ( name, type, content = null, request = '' ) => call( '/templates', 'POST', { name, type, ...( content ? { content } : {} ), ...( request ? { request } : {} ) }, { inline: true } ),
	open: ( slug ) => call( slugPath( slug ), 'GET', false, { expect: [ 'wprm_template_missing' ] } ),
	duplicate: ( slug, name, draft = null, session = '' ) => call( slugPath( slug ) + '/duplicate', 'POST', draft ? { name, draft, session } : { name }, { inline: true } ),
	remove: ( slug, body ) => live( call( slugPath( slug ), 'DELETE', body, { inline: true, expect: [ 'wprm_template_places_changed', 'wprm_template_stale', 'wprm_template_in_use' ] } ) ),
	saveDraft: ( slug, body ) => call( slugPath( slug ) + '/draft', 'POST', body, {
		inline: true,
		expect: [ 'wprm_template_draft_conflict', 'wprm_template_stale', 'wprm_template_missing' ],
	} ),
	discardDraft: ( slug, body ) => call( slugPath( slug ) + '/draft', 'DELETE', body, { inline: true, expect: [ 'wprm_template_draft_conflict' ] } ),
	rebaseDraft: ( slug, body ) => call( slugPath( slug ) + '/draft/rebase', 'POST', body, { inline: true, expect: [ 'wprm_template_draft_conflict', 'wprm_template_base_changed' ] } ),
	presence: ( slug, session, leaving = false ) => call( slugPath( slug ) + '/presence', 'POST', { session, leaving }, { silent: true } ),
	review: ( slug, body ) => call( slugPath( slug ) + '/review', 'POST', body, { inline: true } ),
	publish: ( slug, body ) => live( call( slugPath( slug ) + '/publish', 'POST', body, {
		inline: true,
		expect: [ 'wprm_template_review_changed', 'wprm_template_draft_conflict', 'wprm_template_stale', 'wprm_template_places_changed', 'wprm_template_site_styles_changed', 'wprm_template_nothing_changed', 'wprm_template_no_draft' ],
	} ) ),
	versions: ( slug ) => call( slugPath( slug ) + '/versions' ),
	version: ( id ) => call( `/versions/${ id }`, 'GET', false, { expect: [ 'wprm_template_version_missing' ] } ),
	restore: ( slug, id, body ) => call( slugPath( slug ) + `/versions/${ id }/restore`, 'POST', body, { inline: true, expect: [ 'wprm_template_draft_conflict', 'wprm_template_version_missing' ] } ),
	undo: ( id ) => live( call( `/publications/${ id }/undo`, 'POST', false, { inline: true, expect: [ 'wprm_template_changed_since', 'wprm_template_publication_missing' ] } ) ),
	urls: ( slug, params ) => call( slugPath( slug ) + '/urls' + query( params ) ),
	searchPosts: ( search ) => {
		const url = endpoints().search || '/wp-json/wp/v2/search';
		return ApiWrapper.call( address( `${ url }${ query( { search, per_page: 10, type: 'post' } ) }` ), 'GET', false, { silent: true } )
			.then( ( list ) => ( Array.isArray( list ) ? list.map( ( post ) => ( { id: post.id, text: post.title } ) ) : [] ) );
	},
	realPost: ( slug, params ) => call( slugPath( slug ) + '/real-post' + query( params ), 'GET', false, { inline: true } ),
};
