import { publishAdminRuntime } from './runtime/admin';
// Shared vendors.
import ReactDOM from 'react-dom';
import React from 'react';
import ApiWrapper from './shared/ApiWrapper';
import { installRequestFailureHost } from './shared/RequestFailureNotice';
import { confirmDialog, alertDialog, promptDialog } from './shared/DialogRequest';

// Global variables.
import { createHooks } from '@wordpress/hooks';
let hooks = publishAdminRuntime( createHooks() );

// The one notice for failed requests of every Free and Premium admin bundle. Renders nothing until one fails.
installRequestFailureHost();

// The plugin's own dialogs, for scripts that aren't bundled (like the Classic editor's TinyMCE plugin).
window.WPRM_Dialog = { confirm: confirmDialog, alert: alertDialog, prompt: promptDialog };

const getModalEndpoint = () => {
	if (
		'undefined' === typeof wprm_admin
		|| ! wprm_admin.endpoints
		|| ! wprm_admin.endpoints.modal
	) {
		return '';
	}

	return wprm_admin.endpoints.modal;
};

hooks.addFilter( 'api', 'wp-recipe-maker/ingredient-unit-connector-api', ( api ) => {
	if ( ! api.modal ) {
		api.modal = {};
	}

	if ( 'function' !== typeof api.modal.getIngredientUnitConnector ) {
		api.modal.getIngredientUnitConnector = ( unit, create = false ) => {
			const modalEndpoint = getModalEndpoint();

			if ( ! modalEndpoint ) {
				return Promise.resolve( false );
			}

			return ApiWrapper.call( `${ modalEndpoint }/ingredient-unit/connector`, 'POST', {
				unit,
				create,
			} );
		};
	}

	return api;
} );

// Apply this in the shared bundle so older Premium bundles use the same metadata route.
hooks.addFilter( 'api', 'wp-recipe-maker/ingredient-metadata-api', ( api ) => {
	const updateTaxonomyMeta = api.manage.updateTaxonomyMeta;
	// requestOptions (like onFailure) are passed on in both cases, or the caller's own way of showing a
	// failure is lost and the shared notice opens as well.
	api.manage.updateTaxonomyMeta = function( type, id, meta, requestOptions = {} ) {
		if ( 'ingredient' === type ) {
			return ApiWrapper.call( `${ wprm_admin.endpoints.manage }/ingredient/${ id }/meta`, 'POST', { ingredient: meta }, requestOptions );
		}
		return updateTaxonomyMeta.call( this, type, id, meta, requestOptions );
	};
	return api;
} );

// Queued Premium entries can import Free's shared API before Webpack assigns
// this entry's library export. Publish the existing hook namespace first.
window.WPRecipeMakerAdmin = window.WPRecipeMakerAdmin || {};
window.WPRecipeMakerAdmin['wp-recipe-maker/dist/shared'] = { hooks };

export { hooks };
