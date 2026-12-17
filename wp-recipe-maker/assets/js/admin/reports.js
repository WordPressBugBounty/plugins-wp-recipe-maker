import '../../css/admin/reports.scss';
import { isAjaxEnvelope, reportAjaxFailure } from 'Shared/AjaxWrapper';

let action = false;
let args = {};
let posts = [];
let posts_total = 0;

function handle_posts() {
	var data = {
		action: 'wprm_' + action,
		security: wprm_admin.nonce,
		posts: JSON.stringify(posts),
		args: args,
    };

	jQuery.post(wprm_admin.ajax_url, data, function(out, textStatus, jqXHR) {
		// "0" or "-1" (logged out, see AjaxWrapper's isLoggedOutResponse()) is valid JSON too, so check
		// that this is the WordPress AJAX envelope before reading it.
		if (!isAjaxEnvelope(out)) {
			reportAjaxFailure(data.action, { jqXHR });
			return;
		}

		if (out.success) {
            posts = out.data.posts_left;
			update_progress_bar();

			if(posts.length > 0) {
				handle_posts();
			} else {
				window.location.search += '&wprm_report_finished=true';
			}
		} else if (out.data && out.data.redirect) {
			window.location = out.data.redirect;
		} else {
			// A WordPress error answer without a page to go to: say why, with the progress so far.
			reportAjaxFailure(data.action, { jqXHR });
		}
	}, 'json').fail(function(jqXHR) {
		// No answer, or one that isn't the expected JSON: stop with the progress so far, and say why.
		reportAjaxFailure(data.action, { jqXHR });
	});
}

function update_progress_bar() {
	const percentage = posts_total ? ( posts_total - posts.length ) * 100 / posts_total : 100;
	const progress = jQuery( '#wprm-reports-progress-container' );
	progress.attr( 'aria-valuenow', percentage.toFixed( 1 ) );
	progress.find( '.wprm-progress-fill' ).css( 'width', percentage + '%' );
	progress.find( '.wprm-progress-percentage' ).text( Math.floor( percentage ) + '%' );
}

jQuery(document).ready(function($) {
	// Batch reports
	if(typeof window.wprm_reports !== 'undefined') {
		action = wprm_reports.action;
		args = wprm_reports.args;
		posts = wprm_reports.posts;
		posts_total = posts.length;
		$( '#wprm-reports-progress-container' ).attr( {
			role: 'progressbar',
			'aria-label': $( '.wprm-report-heading h1' ).text(),
		} );
		update_progress_bar();
		handle_posts();
	}
});
