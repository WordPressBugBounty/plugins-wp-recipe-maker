import { isAjaxEnvelope, reportAjaxFailure } from 'Shared/AjaxWrapper';
import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';

jQuery( document ).ready( function( $ ) {
	if ( ! window.wprm_import ) {
		return;
	}

	let remaining = wprm_import.recipes;
	const total = remaining.length;
	let converted = 0;
	const skipped = { busy: 0, converted: 0, unconfirmed: 0, missing: 0 };

	function progress() {
		const processed = total - remaining.length;
		const percent = Math.floor( processed / total * 100 );
		$( '#wprm-import-progress-bar' ).css( 'width', percent + '%' ).toggleClass( 'wprm-progress-complete', processed === total );
		$( '#wprm-import-progress-container .wprm-progress-percentage' ).text( percent + '%' );
		$( '#wprm-import-summary' ).text( formatText( __wprm( '%processed% of %total% processed · %converted% converted' ), { processed, total, converted } ) );
	}

	function finish( stopped ) {
		const messages = [];
		if ( skipped.busy ) {
			messages.push( formatText( __wprm( 'In progress elsewhere and skipped here: %count%. Check the remaining recipes later.' ), { count: skipped.busy } ) );
		}
		if ( skipped.converted ) {
			messages.push( formatText( __wprm( 'Already converted: %count%.' ), { count: skipped.converted } ) );
		}
		if ( skipped.unconfirmed || skipped.missing ) {
			messages.push( formatText( __wprm( 'Could not confirm conversion for %count%. Check your posts before trying again.' ), { count: skipped.unconfirmed + skipped.missing } ) );
		}
		$( '#wprm-import-state' ).text( stopped ? __wprm( 'Conversion stopped' ) : __wprm( 'Conversion finished' ) );
		$( '#wprm-import-note' ).text( stopped
			? __wprm( 'The last batch could not be confirmed. Check your posts before converting any remaining recipes.' )
			: __wprm( 'Check the converted recipes in their posts, including the ingredient amounts and units.' ) );
		$( '#wprm-import-skipped' ).text( messages.join( ' ' ) );
		$( '.wprm-import-status .wprm-import-actions' ).show();
		if ( ! converted ) {
			$( '#wprm-import-finished' ).text( __wprm( 'Back to import recipes' ) );
		}
	}

	function nextBatch() {
		const data = {
			action: 'wprm_import_recipes',
			security: wprm_admin.nonce,
			importer_uid: wprm_import.importer_uid,
			post_data: wprm_import.post_data,
			recipes: remaining,
		};
		function stop( jqXHR ) {
			finish( true );
			reportAjaxFailure( data.action, { jqXHR } );
		}
		$.post( wprm_admin.ajax_url, data, function( out, textStatus, jqXHR ) {
			if ( isAjaxEnvelope( out ) && ! out.success && out.data && out.data.redirect ) {
				window.location = out.data.redirect;
				return;
			}
			if ( ! isAjaxEnvelope( out ) || ! out.success || ! out.data || ! Array.isArray( out.data.recipes_left ) || out.data.recipes_left.length >= remaining.length ) {
				stop( jqXHR );
				return;
			}

			const reasons = Object.values( out.data.recipes_skipped || {} );
			reasons.forEach( reason => {
				if ( Object.prototype.hasOwnProperty.call( skipped, reason ) ) {
					skipped[ reason ]++;
				}
			} );
			const attempted = remaining.length - out.data.recipes_left.length;
			converted += out.data.converted_count;
			skipped.missing += attempted - reasons.length - out.data.converted_count;
			remaining = out.data.recipes_left;
			progress();
			if ( remaining.length ) {
				nextBatch();
			} else {
				finish( false );
			}
		}, 'json' ).fail( stop );
	}

	progress();
	nextBatch();
} );
