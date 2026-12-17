<?php
/**
 * Administrator REST endpoints for collected signup requests.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/api
 */

/**
 * Administrator REST endpoints for collected signup requests.
 *
 * Every route requires manage_options, independent of the configurable
 * Manage page capability, and the usual REST cookie nonce. A WPRM Kitchen
 * bearer token does not authenticate a WordPress user and therefore has no
 * access. Available whether or not capture is enabled or entitled.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/api
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Api_Manage_Email_Collection {

	/**
	 * Register actions and filters.
	 *
	 * @since    20.0.0
	 */
	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'api_register_data' ) );
	}

	/**
	 * Register data for the REST API.
	 *
	 * @since    20.0.0
	 */
	public static function api_register_data() {
		if ( ! function_exists( 'register_rest_field' ) ) {
			return;
		}

		$routes = array(
			'/manage/email-contacts' => array( 'POST', 'api_list' ),
			'/manage/email-contacts/(?P<id>[a-f0-9]{32})' => array( 'GET', 'api_get_contact' ),
			'/manage/email-contacts/bulk' => array( 'POST', 'api_bulk' ),
			'/manage/email-collection/status' => array( 'GET', 'api_status' ),
			'/manage/email-collection/cleanup' => array( 'POST', 'api_cleanup' ),
			'/manage/email-collection/purge' => array( 'POST', 'api_purge' ),
			'/manage/email-collection/blocks/clear' => array( 'POST', 'api_clear_blocks' ),
			'/manage/email-collection/blocks/start-over' => array( 'POST', 'api_start_over_blocks' ),
			'/manage/email-collection/export' => array( 'POST', 'api_export' ),
			'/manage/email-collection/preview' => array( array( 'GET', 'POST' ), 'api_preview_form' ),
			'/manage/email-collection/settings/(?P<scope>form|data)' => array( array( 'GET', 'POST' ), 'api_scoped_settings' ),
		);

		foreach ( $routes as $route => $handler ) {
			register_rest_route( 'wp-recipe-maker/v1', $route, array(
				'callback' => array( __CLASS__, $handler[1] ),
				'methods' => $handler[0],
				'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
			) );
		}
	}

	/**
	 * Required permissions: administrators only.
	 *
	 * @since    20.0.0
	 */
	public static function api_required_permissions() {
		return WPRM_Email_Collection::can_manage();
	}

	/**
	 * Uncacheable response.
	 *
	 * @since    20.0.0
	 * @param    mixed $data Response data or WP_Error.
	 */
	private static function respond( $data ) {
		$response = is_wp_error( $data ) ? rest_convert_error_to_response( $data ) : rest_ensure_response( $data );
		$response->header( 'Cache-Control', 'no-store, no-cache, must-revalidate, private' );
		return $response;
	}

	/**
	 * Storage must be installed for data operations.
	 *
	 * @since    20.0.0
	 */
	private static function storage_error() {
		if ( WPRM_Email_Collection_Database::is_installed() ) {
			return false;
		}

		return new WP_Error( 'wprm_email_collection_storage_not_ready', __( 'Email collection storage is not ready.', 'wp-recipe-maker' ), array( 'status' => 503 ) );
	}

	/**
	 * List contacts for the Manage table.
	 *
	 * Body: page, pageSize (1-500), sorted [{ id, desc }], filtered [{ id, value }].
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_list( $request ) {
		$error = self::storage_error();
		if ( $error ) {
			return self::respond( $error );
		}

		$params = $request->get_params();
		$page = isset( $params['page'] ) ? intval( $params['page'] ) : 0;
		$page_size = isset( $params['pageSize'] ) ? intval( $params['pageSize'] ) : 25;

		if ( $page < 0 || $page > 1000000 || $page_size < 1 || $page_size > WPRM_Email_Collection::MAX_IDS ) {
			return self::respond( WPRM_Email_Collection::error( 'invalid_request' ) );
		}

		$orderby = 'created_at';
		$order = 'DESC';
		if ( ! empty( $params['sorted'] ) ) {
			$sort = is_array( $params['sorted'] ) ? reset( $params['sorted'] ) : null;
			$columns = array(
				'created_at' => 'created_at',
				'last_requested_at' => 'last_requested_at',
				'email' => 'email',
				'status' => 'status',
				'state' => 'status',
				'request_count' => 'request_count',
			);

			if ( ! is_array( $sort ) || ! isset( $sort['id'] ) || ! is_string( $sort['id'] ) || ! isset( $columns[ $sort['id'] ] ) ) {
				return self::respond( WPRM_Email_Collection::error( 'invalid_request' ) );
			}

			$orderby = $columns[ $sort['id'] ];
			$order = empty( $sort['desc'] ) || 'false' === $sort['desc'] ? 'ASC' : 'DESC';
		}

		$filters = WPRM_Email_Collection::normalize_filters( isset( $params['filtered'] ) ? $params['filtered'] : array() );
		if ( is_wp_error( $filters ) ) {
			return self::respond( $filters );
		}

		// Which rows are new since this user last opened the table (and, on the first request
		// of a visit, that everything is seen now).
		$seen = WPRM_Manage_Seen::for_request( 'email-contacts', $params );

		$result = WPRM_Email_Collection::query_contacts( array(
			'filters' => $filters,
			'orderby' => $orderby,
			'order' => $order,
			'limit' => $page_size,
			'offset' => $page * $page_size,
			'new_after' => $seen ? $seen['after'] : null,
		) );

		if ( is_wp_error( $result ) ) { return self::respond( $result ); }
		$result['pages'] = (int) ceil( $result['filtered'] / $page_size );
		if ( $seen ) {
			$result['new_after'] = $seen['after'];
			$result['new_since'] = $seen['since'];
		}
		return self::respond( $result );
	}

	/**
	 * Get a contact with its consent evidence.
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_get_contact( $request ) {
		$error = self::storage_error();
		if ( $error ) {
			return self::respond( $error );
		}

		$contact = WPRM_Email_Collection::get_contact( $request['id'] );
		if ( ! $contact ) {
			return self::respond( new WP_Error( 'wprm_email_collection_not_found', __( 'Contact not found.', 'wp-recipe-maker' ), array( 'status' => 404 ) ) );
		}

		return self::respond( $contact );
	}

	/**
	 * Suppress, unsuppress or delete selected contacts.
	 *
	 * Body: action (suppress, unsuppress, delete), ids (max 500 public IDs),
	 * preview (count only), confirm (required to delete).
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_bulk( $request ) {
		$error = self::storage_error();
		if ( $error ) {
			return self::respond( $error );
		}

		$action = $request->get_param( 'action' );
		if ( ! in_array( $action, array( 'suppress', 'unsuppress', 'delete' ), true ) ) {
			return self::respond( WPRM_Email_Collection::error( 'invalid_request' ) );
		}

		$ids = WPRM_Email_Collection::validate_ids( $request->get_param( 'ids' ) );
		if ( is_wp_error( $ids ) ) {
			return self::respond( $ids );
		}

		$preview = rest_sanitize_boolean( $request->get_param( 'preview' ) );

		if ( 'delete' === $action ) {
			if ( $preview ) {
				$counts = WPRM_Email_Collection::count_for_delete( $ids );
				return self::respond( is_wp_error( $counts ) ? $counts : array( 'action' => $action, 'preview' => true ) + $counts );
			}
			if ( true !== rest_sanitize_boolean( $request->get_param( 'confirm' ) ) ) {
				return self::respond( new WP_Error( 'wprm_email_collection_confirmation_required', __( 'Please confirm deleting these records.', 'wp-recipe-maker' ), array( 'status' => 400 ) ) );
			}

			$result = WPRM_Email_Collection::delete_contacts( $ids );
			if ( is_wp_error( $result ) ) {
				return self::respond( WPRM_Email_Collection::error( 'storage_failed' ) );
			}

			return self::respond( array( 'action' => $action, 'preview' => false ) + $result );
		}

		$status = 'suppress' === $action ? WPRM_Email_Collection::STATUS_SUPPRESSED : WPRM_Email_Collection::STATUS_REQUESTED;

		if ( $preview ) {
			$filters = WPRM_Email_Collection::build_where( array( 'ids' => $ids ) );
			global $wpdb;
			$table = WPRM_Email_Collection_Database::table( 'contacts' );
			$count = WPRM_Email_Collection_Database::read( 'get_var', WPRM_Email_Collection::prepare( "SELECT COUNT(*) FROM `$table`" . $filters['sql'] . ' AND status <> %s', array_merge( $filters['args'], array( $status ) ) ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
			if ( is_wp_error( $count ) ) { return self::respond( WPRM_Email_Collection::error( 'storage_failed' ) ); }
			$count = intval( $count );
			$blocked = 'unsuppress' === $action ? WPRM_Email_Collection::expired_exclusions( $ids ) : 0;
			if ( is_wp_error( $blocked ) ) { return self::respond( $blocked ); }
			return self::respond( array( 'action' => $action, 'preview' => true, 'contacts' => $count, 'blocked_expired' => $blocked ) );
		}

		$changed = WPRM_Email_Collection::set_status( $ids, $status );
		if ( is_wp_error( $changed ) ) {
			return self::respond( $changed );
		}

		return self::respond( array( 'action' => $action, 'preview' => false, 'contacts' => $changed ) );
	}

	/**
	 * Availability, counts and cleanup status.
	 *
	 * Always checks the storage now instead of trusting the last check, and
	 * creates or recreates missing tables while the feature is enabled.
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_status( $request ) {
		WPRM_Email_Collection_Database::refresh( (bool) WPRM_Email_Collection::setting( 'enabled' ) );
		return self::respond( WPRM_Email_Collection::get_status() );
	}

	/**
	 * Run expiry cleanup now.
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_cleanup( $request ) {
		$error = self::storage_error();
		if ( $error ) {
			return self::respond( $error );
		}

		return self::respond( WPRM_Email_Collection::scheduled_cleanup() );
	}

	/**
	 * Delete all collected records in batches.
	 *
	 * Body: confirm = "delete-all". Repeat until remaining is 0.
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_purge( $request ) {
		$error = self::storage_error();
		if ( $error ) {
			return self::respond( $error );
		}

		if ( 'delete-all' !== $request->get_param( 'confirm' ) ) {
			return self::respond( new WP_Error( 'wprm_email_collection_confirmation_required', __( 'Please confirm deleting all collected email records.', 'wp-recipe-maker' ), array( 'status' => 400 ) ) );
		}

		$result = WPRM_Email_Collection::delete_all_batch( 500 );
		if ( is_wp_error( $result ) ) {
			return self::respond( WPRM_Email_Collection::error( 'storage_failed' ) );
		}

		return self::respond( $result );
	}

	/**
	 * Remove every "stop recipe emails" block, so those addresses can get recipe emails again.
	 *
	 * Body: confirm = "clear-blocks". Blocks are opt-outs, not collected emails:
	 * the purge above never touches them. Single blocks cannot be listed or
	 * lifted here, because the addresses are not kept.
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_clear_blocks( $request ) {
		$error = self::storage_error();
		if ( $error ) {
			return self::respond( $error );
		}

		if ( 'clear-blocks' !== $request->get_param( 'confirm' ) ) {
			return self::respond( new WP_Error( 'wprm_email_collection_confirmation_required', __( 'Please confirm clearing all blocks.', 'wp-recipe-maker' ), array( 'status' => 400 ) ) );
		}

		$cleared = WPRM_Email_Collection_Blocks::clear_all();
		if ( is_wp_error( $cleared ) && 'wprm_email_collection_blocks_lost' === $cleared->get_error_code() ) {
			return self::respond( new WP_Error( 'wprm_email_collection_blocks_lost', __( 'Earlier requests not to get recipe emails can no longer be read on this website. Start a new list instead.', 'wp-recipe-maker' ), array( 'status' => 409 ) ) );
		}
		if ( is_wp_error( $cleared ) && 'wprm_email_collection_blocks_changed' === $cleared->get_error_code() ) {
			// Not "try again" by itself: blocks that came in just now would go with it.
			return self::respond( new WP_Error( 'wprm_email_collection_blocks_changed', __( 'No blocks were cleared, because the list changed at the same moment. Reload this page to see how many addresses are blocked now, and clear again if you still want to.', 'wp-recipe-maker' ), array( 'status' => 409 ) ) );
		}
		if ( is_wp_error( $cleared ) ) {
			return self::respond( new WP_Error( 'wprm_email_collection_storage_failed', __( 'The blocks could not be cleared. Please try again.', 'wp-recipe-maker' ), array( 'status' => 500 ) ) );
		}

		// What is on the list now: an address blocked since the clear is counted here, not as a failure.
		$remaining = WPRM_Email_Collection_Blocks::count();

		return self::respond( array( 'cleared' => $cleared, 'remaining' => is_wp_error( $remaining ) ? null : $remaining ) );
	}

	/**
	 * Start a new list of addresses that asked not to get recipe emails, after the old one became unreadable.
	 *
	 * Body: confirm = "start-over". Only when the list is lost (its secret is
	 * gone, or the table was recreated): recipe emails are paused until then.
	 * Addresses that asked before can get recipe emails again afterwards.
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_start_over_blocks( $request ) {
		$error = self::storage_error();
		if ( $error ) {
			return self::respond( $error );
		}

		if ( 'start-over' !== $request->get_param( 'confirm' ) ) {
			return self::respond( new WP_Error( 'wprm_email_collection_confirmation_required', __( 'Please confirm starting a new list.', 'wp-recipe-maker' ), array( 'status' => 400 ) ) );
		}

		$removed = WPRM_Email_Collection_Blocks::start_over();
		if ( is_wp_error( $removed ) && 'wprm_email_collection_blocks_not_lost' === $removed->get_error_code() ) {
			return self::respond( new WP_Error( 'wprm_email_collection_blocks_not_lost', __( 'The list can be read, so there is nothing to start over.', 'wp-recipe-maker' ), array( 'status' => 409 ) ) );
		}
		if ( is_wp_error( $removed ) ) {
			return self::respond( new WP_Error( 'wprm_email_collection_storage_failed', __( 'A new list could not be started. Please try again.', 'wp-recipe-maker' ), array( 'status' => 500 ) ) );
		}

		return self::respond( array( 'removed' => $removed, 'lost' => false ) );
	}

	/**
	 * Prepare a download: count rows and fix the export boundary.
	 *
	 * Body: kind (contacts, evidence), format (spreadsheet, import),
	 * scope (eligible, filtered, selected, all), filtered, ids.
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_export( $request ) {
		$error = self::storage_error();
		if ( $error ) {
			return self::respond( $error );
		}

		$params = WPRM_Email_Collection_Export::normalize_params( array(
			'kind' => $request->get_param( 'kind' ),
			'format' => $request->get_param( 'format' ),
			'scope' => $request->get_param( 'scope' ),
			'filtered' => $request->get_param( 'filtered' ),
			'ids' => $request->get_param( 'ids' ),
		) );
		if ( is_wp_error( $params ) ) {
			return self::respond( $params );
		}

		$preview = WPRM_Email_Collection_Export::preview( $params );
		if ( is_wp_error( $preview ) ) { return self::respond( $preview ); }
		$preview['download'] = array(
			'url' => admin_url( 'admin-ajax.php' ),
			'method' => 'POST',
			'fields' => array(
				'action' => 'wprm_email_collection_export',
				'_wpnonce' => wp_create_nonce( WPRM_Email_Collection_Export::NONCE_ACTION ),
				'kind' => $params['kind'],
				'format' => $params['format'],
				'scope' => $params['scope'],
				'boundary' => $preview['boundary'],
				'filtered' => wp_json_encode( 'filtered' === $params['scope'] ? $request->get_param( 'filtered' ) : array() ),
				'ids' => wp_json_encode( 'selected' === $params['scope'] ? $params['filters']['ids'] : array() ),
			),
		);

		return self::respond( $preview );
	}

	/**
	 * Resolved form for the saved settings, for previews. Never collects anything.
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_preview_form( $request ) {
		if ( strlen( (string) $request->get_body() ) > 32768 ) { return self::respond( WPRM_Email_Collection::error( 'invalid_request' ) ); }
		$settings = $request->get_param( 'settings' );
		$placement = $request->get_param( 'placement' );
		$form = WPRM_Email_Collection::preview_form( null === $settings ? array() : $settings, null === $placement ? WPRM_Email_Collection::PLACEMENT : $placement );
		if ( is_wp_error( $form ) ) { return self::respond( $form ); }

		return self::respond( array(
			'form' => $form,
			'capture' => WPRM_Email_Collection::capture_status(),
			'warnings' => WPRM_Email_Collection::setup_warnings(),
		) );
	}

	/**
	 * Read or save the signup form settings (scope form) or the retention and uninstall settings (scope data).
	 *
	 * GET returns { settings }: the stored values of that scope. POST body:
	 * changes (changed values by ID), base (the stored values the page started
	 * from, for the same IDs) and optionally reviewed (stored values from a
	 * conflict the user chose to overwrite). Returns settings and, for the form,
	 * updated readiness information after saving,
	 * or 409 wprm_email_collection_settings_conflict with data conflicts and
	 * settings when a field changed elsewhere; nothing is saved then. 503
	 * wprm_settings_busy when other settings saves could not be waited for.
	 * Works with capture disabled and without Premium.
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_scoped_settings( $request ) {
		$scope = $request->get_param( 'scope' );

		if ( 'GET' === $request->get_method() ) {
			return self::respond( array( 'settings' => WPRM_Email_Collection::get_scoped_settings( $scope ) ) );
		}

		if ( strlen( (string) $request->get_body() ) > 65536 ) {
			return self::respond( WPRM_Email_Collection::error( 'invalid_request' ) );
		}

		$body = $request->get_json_params();
		if ( ! is_array( $body ) || array_diff( array_keys( $body ), array( 'changes', 'base', 'reviewed' ) ) ) {
			return self::respond( WPRM_Email_Collection::error( 'invalid_request' ) );
		}

		$result = WPRM_Email_Collection::save_scoped_settings(
			$scope,
			isset( $body['changes'] ) ? $body['changes'] : null,
			isset( $body['base'] ) ? $body['base'] : null,
			isset( $body['reviewed'] ) ? $body['reviewed'] : array()
		);

		// A saved privacy link can change whether the prompt is live. Refresh the editor's notices too.
		if ( 'form' === $scope && ! is_wp_error( $result ) ) {
			$capture = WPRM_Email_Collection::capture_status();
			$result['readiness'] = array(
				'capture' => $capture,
				'places' => array_values( WPRM_Email_Collection::place_statuses( $capture ) ),
				'warnings' => WPRM_Email_Collection::setup_warnings(),
			);
		}

		return self::respond( $result );
	}
}

WPRM_Api_Manage_Email_Collection::init();
