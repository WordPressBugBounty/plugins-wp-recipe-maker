<?php
/**
 * WordPress personal data export and erasure for collected signup requests.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * WordPress personal data export and erasure for collected signup requests.
 *
 * Works for readers without a WordPress account: records are matched on the
 * email comparison key. Available whether or not capture is enabled or
 * entitled. Erasure removes the contact and all of its consent evidence, and
 * the address's request not to get recipe emails (a block, see
 * WPRM_Email_Collection_Blocks), which the export lists too.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Email_Collection_Privacy {

	/**
	 * Register actions and filters.
	 *
	 * @since    20.0.0
	 */
	public static function init() {
		add_filter( 'wp_privacy_personal_data_exporters', array( __CLASS__, 'register_exporter' ) );
		add_filter( 'wp_privacy_personal_data_erasers', array( __CLASS__, 'register_eraser' ) );
	}

	/**
	 * Register the exporter.
	 *
	 * @since    20.0.0
	 * @param    array $exporters Registered exporters.
	 */
	public static function register_exporter( $exporters ) {
		$exporters['wp-recipe-maker-email-collection'] = array(
			'exporter_friendly_name' => __( 'WP Recipe Maker Newsletter Signup Requests', 'wp-recipe-maker' ),
			'callback' => array( __CLASS__, 'export' ),
		);
		return $exporters;
	}

	/**
	 * Register the eraser.
	 *
	 * @since    20.0.0
	 * @param    array $erasers Registered erasers.
	 */
	public static function register_eraser( $erasers ) {
		$erasers['wp-recipe-maker-email-collection'] = array(
			'eraser_friendly_name' => __( 'WP Recipe Maker Newsletter Signup Requests', 'wp-recipe-maker' ),
			'callback' => array( __CLASS__, 'erase' ),
		);
		return $erasers;
	}

	/**
	 * Whether there is data to look in.
	 *
	 * "Nothing stored" is only answered when none of the feature's tables
	 * exist. Some tables without the others (an upgrade that did not finish, a
	 * partial restore) can still hold records the queries cannot reach, so that,
	 * like an inspection that fails, is an error the administrator can retry.
	 *
	 * @since    20.0.0
	 * @return   string|WP_Error none or complete, or WP_Error when storage is incomplete or could not be checked.
	 */
	private static function storage() {
		$tables = WPRM_Email_Collection_Database::inspect_tables();
		if ( is_wp_error( $tables ) ) {
			return $tables;
		}
		if ( ! array_filter( $tables, 'is_string' ) ) {
			return 'none';
		}
		// Also counts a contacts table this version cannot use as missing.
		$found = WPRM_Email_Collection_Database::inspect_storage();
		if ( is_wp_error( $found ) || in_array( null, $found, true ) ) {
			return new WP_Error( 'wprm_email_collection_storage', 'Storage is incomplete.' );
		}
		return 'complete';
	}

	/**
	 * Export all signup requests and evidence for an email address.
	 *
	 * A comparison key matches at most one contact per purpose, so a single
	 * page is always complete.
	 *
	 * When the records cannot be read, this returns a WP_Error instead of an
	 * empty or partial page: WordPress then shows the error and stops the
	 * export, so no file claiming to hold all of this person's data is
	 * produced without these records, and the request is not marked as
	 * completed. The administrator can retry it.
	 *
	 * @since    20.0.0
	 * @param    string $email Email address.
	 * @param    int    $page  Page, unused.
	 * @return   array|WP_Error Export page, or WP_Error when the records could not be read.
	 */
	public static function export( $email, $page = 1 ) {
		$storage = self::storage();
		if ( is_wp_error( $storage ) ) {
			return WPRM_Email_Collection::error( 'personal_data_failed' );
		}
		if ( 'none' === $storage ) {
			return array( 'data' => array(), 'done' => true );
		}

		$rows = WPRM_Email_Collection::find_by_email( $email );
		$events = is_wp_error( $rows ) ? $rows : WPRM_Email_Collection::get_events_for_contacts( wp_list_pluck( $rows, 'id' ) );
		$blocked_at = is_wp_error( $events ) ? $events : WPRM_Email_Collection_Blocks::blocked_at( $email );
		if ( is_wp_error( $blocked_at ) ) {
			return WPRM_Email_Collection::error( 'personal_data_failed' );
		}
		$group = array(
			'group_id' => 'wprm-email-collection',
			'group_label' => __( 'Newsletter Signup Requests', 'wp-recipe-maker' ),
			'group_description' => __( 'Newsletter signup requests made through WP Recipe Maker on this website, with the wording shown at the time. These requests are not verified subscriptions.', 'wp-recipe-maker' ),
		);

		$data = array();
		foreach ( $rows as $row ) {
			$contact = WPRM_Email_Collection::format_contact( $row );
			$data[] = $group + array(
				'item_id' => 'wprm-email-contact-' . $row->public_id,
				'data' => array(
					array( 'name' => __( 'Email', 'wp-recipe-maker' ), 'value' => $row->email ),
					array( 'name' => __( 'Status', 'wp-recipe-maker' ), 'value' => self::status_label( $contact['state'] ) ),
					array( 'name' => __( 'Address verification', 'wp-recipe-maker' ), 'value' => __( 'Not verified', 'wp-recipe-maker' ) ),
					array( 'name' => __( 'First requested (UTC)', 'wp-recipe-maker' ), 'value' => $contact['created_at'] ),
					array( 'name' => __( 'Last requested (UTC)', 'wp-recipe-maker' ), 'value' => $contact['last_requested_at'] ),
					array( 'name' => __( 'Scheduled deletion (UTC)', 'wp-recipe-maker' ), 'value' => $contact['expires_at'] ? $contact['expires_at'] : __( 'Kept until deleted', 'wp-recipe-maker' ) ),
					array( 'name' => __( 'Recipe', 'wp-recipe-maker' ), 'value' => $contact['source']['recipe']['title'] ),
					array( 'name' => __( 'Page', 'wp-recipe-maker' ), 'value' => $contact['source']['post']['url'] ? $contact['source']['post']['url'] : $contact['source']['post']['title'] ),
				),
			);

			$contact_events = isset( $events[ intval( $row->id ) ] ) ? $events[ intval( $row->id ) ] : array();
			foreach ( $contact_events as $event ) {
				$formatted = WPRM_Email_Collection::format_event( $event );
				$content = $formatted['form']['content'];
				$wording = array();
				foreach ( array( 'heading', 'description', 'submit_label', 'checkbox_label', 'privacy_notice', 'withdrawal_contact' ) as $key ) {
					if ( ! empty( $content[ $key ] ) ) {
						$wording[] = $content[ $key ];
					}
				}

				$data[] = $group + array(
					'item_id' => 'wprm-email-consent-' . $event->public_id,
					'data' => array(
						array( 'name' => __( 'Signup request (UTC)', 'wp-recipe-maker' ), 'value' => $formatted['created_at'] ),
						array( 'name' => __( 'Where the form appeared', 'wp-recipe-maker' ), 'value' => $formatted['placement_label'] ),
						array( 'name' => __( 'Wording shown', 'wp-recipe-maker' ), 'value' => implode( "\n", $wording ) ),
						array( 'name' => __( 'Privacy policy', 'wp-recipe-maker' ), 'value' => isset( $content['privacy_url'] ) ? $content['privacy_url'] : '' ),
						array( 'name' => __( 'Language', 'wp-recipe-maker' ), 'value' => isset( $content['locale'] ) ? $content['locale'] : '' ),
						array( 'name' => __( 'Recipe', 'wp-recipe-maker' ), 'value' => $formatted['recipe']['title'] ),
					),
				);
			}
		}

		// The request not to get recipe emails, with or without a signup request.
		if ( $blocked_at ) {
			$data[] = array(
				'group_id' => 'wprm-email-collection-recipe-emails',
				'group_label' => __( 'Recipe Emails', 'wp-recipe-maker' ),
				'group_description' => __( 'Recipe emails sent through WP Recipe Maker on this website.', 'wp-recipe-maker' ),
				'item_id' => 'wprm-email-block',
				'data' => array(
					array( 'name' => __( 'Recipe emails', 'wp-recipe-maker' ), 'value' => __( 'This address asked not to receive recipe emails from this website.', 'wp-recipe-maker' ) ),
					array( 'name' => __( 'Asked on (UTC)', 'wp-recipe-maker' ), 'value' => WPRM_Email_Collection::format_datetime( $blocked_at ) ),
				),
			);
		}

		return array( 'data' => $data, 'done' => true );
	}

	/**
	 * Erase all signup requests and evidence for an email address.
	 *
	 * Always deletes the first matching batch rather than paging, so rows are
	 * never skipped while the result set shrinks.
	 *
	 * When the records cannot be read or deleted, or the result cannot be
	 * confirmed, this returns a WP_Error. WordPress then reports the erasure as
	 * failed, keeps the request open and offers Retry. A response with
	 * items_retained and done would mark the request completed while the data
	 * may still be stored: items_retained is only for data kept on purpose.
	 *
	 * @since    20.0.0
	 * @param    string $email Email address.
	 * @param    int    $page  Page, unused.
	 * @return   array|WP_Error Eraser response, or WP_Error when the erasure failed or could not be confirmed.
	 */
	public static function erase( $email, $page = 1 ) {
		$response = array(
			'items_removed' => false,
			'items_retained' => false,
			'messages' => array(),
			'done' => true,
		);

		$storage = self::storage();
		if ( is_wp_error( $storage ) ) {
			return WPRM_Email_Collection::error( 'personal_data_erase_failed' );
		}
		if ( 'none' === $storage ) {
			return $response;
		}

		$result = WPRM_Email_Collection::erase_email( $email );

		if ( is_wp_error( $result ) ) {
			return WPRM_Email_Collection::error( 'personal_data_erase_failed' );
		}

		if ( $result['contacts'] > 0 ) {
			$response['items_removed'] = true;
			$response['messages'][] = __( 'WP Recipe Maker deleted the newsletter signup request and its consent records from this website. Copies already downloaded or imported into an email provider are not affected.', 'wp-recipe-maker' );
		}

		// The request not to get recipe emails goes too: what is kept is only a scrambled value, but it is about this address.
		$blocks = WPRM_Email_Collection_Blocks::erase_email( $email );
		if ( is_wp_error( $blocks ) ) {
			return WPRM_Email_Collection::error( 'personal_data_erase_failed' );
		}
		if ( $blocks > 0 ) {
			$response['items_removed'] = true;
			$response['messages'][] = __( 'WP Recipe Maker deleted the request not to receive recipe emails at this address. Recipe emails can be sent to it again when someone asks for one.', 'wp-recipe-maker' );
		}

		// Another batch would only be needed for more than one contact per purpose.
		$remaining = WPRM_Email_Collection::find_by_email( $email );
		if ( is_wp_error( $remaining ) ) {
			// What was deleted stays deleted; a retry finds the rest or completes the request.
			return WPRM_Email_Collection::error( 'personal_data_erase_unconfirmed' );
		}
		$response['done'] = empty( $remaining );

		return $response;
	}

	/**
	 * Reader-facing status label.
	 *
	 * @since    20.0.0
	 * @param    string $state Contact state.
	 */
	private static function status_label( $state ) {
		switch ( $state ) {
			case 'suppressed':
				return __( 'Excluded from newsletter exports', 'wp-recipe-maker' );
			case 'expired':
				return __( 'Signup request expired', 'wp-recipe-maker' );
			default:
				return __( 'Signup requested', 'wp-recipe-maker' );
		}
	}
}

WPRM_Email_Collection_Privacy::init();
