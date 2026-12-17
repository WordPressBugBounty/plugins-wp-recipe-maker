<?php
/**
 * Runs when WP Recipe Maker is deleted from the Plugins page.
 *
 * Only removes data for which the site owner made an explicit remove-data
 * choice. Currently that is email collection: when "Delete Collected Emails on
 * Uninstall" is enabled on a site, that site's signup requests, consent
 * records, form revisions and rate-limit counters are deleted. All other WP
 * Recipe Maker data is kept. Deactivating the plugin never deletes anything.
 * When that data cannot be deleted, the uninstall stops and the plugin stays
 * installed, so the deletion can be retried.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 */

if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit;
}

require_once __DIR__ . '/includes/public/class-wprm-email-collection-database.php';

/**
 * Remove email collection data for the current site when its owner opted in.
 *
 * @since 20.0.0
 * @return bool False when the owner opted in and a table could not be dropped.
 */
function wprm_uninstall_email_collection() {
	$settings = get_option( 'wprm_settings', array() );

	if ( is_array( $settings ) && ! empty( $settings['email_collection_remove_data_on_uninstall'] ) ) {
		return WPRM_Email_Collection_Database::drop_all();
	}

	return true;
}

/**
 * Run the uninstall for this site, or for every site of a network.
 *
 * When collected emails the owner asked to have deleted cannot be dropped on
 * any site, the uninstall is stopped with wp_die() after all sites were
 * handled. WordPress then does not delete the plugin files, so the remaining
 * records stay manageable and the deletion can be retried. The message is
 * plain text: the Plugins screen shows it in a notice, with HTML removed.
 *
 * @since 20.0.0
 */
function wprm_uninstall_run() {
	$failed = array();

	if ( is_multisite() ) {
		$offset = 0;

		do {
			$sites = get_sites( array(
				'fields' => 'ids',
				'number' => 100,
				'offset' => $offset,
			) );

			foreach ( $sites as $site_id ) {
				switch_to_blog( $site_id );
				if ( ! wprm_uninstall_email_collection() ) {
					$failed[] = $site_id;
				}
				restore_current_blog();
			}

			$offset += 100;
		} while ( 100 === count( $sites ) );
	} elseif ( ! wprm_uninstall_email_collection() ) {
		$failed[] = 0;
	}

	if ( ! $failed ) {
		return;
	}

	$message = array(
		__( 'WP Recipe Maker could not delete the collected emails (newsletter signup requests and their consent records), so the plugin was not removed.', 'wp-recipe-maker' ),
		__( 'Please try deleting the plugin again.', 'wp-recipe-maker' ),
		__( 'To remove the plugin and keep the collected emails instead, activate it, switch off “Delete Collected Emails on Uninstall” under WP Recipe Maker Manage → Features → Collected Emails, then deactivate and delete it.', 'wp-recipe-maker' ),
	);

	if ( is_multisite() ) {
		$urls = array_map( 'get_home_url', $failed );
		/* translators: %s: comma-separated list of site addresses. */
		$message[] = sprintf( __( 'This applies to each of these sites, where the collected emails could not be deleted: %s', 'wp-recipe-maker' ), implode( ', ', $urls ) );
	}

	wp_die(
		esc_html( implode( ' ', $message ) ),
		esc_html__( 'Collected emails could not be deleted', 'wp-recipe-maker' ),
		array(
			'response' => 500,
			'back_link' => true,
		)
	);
}

wprm_uninstall_run();
