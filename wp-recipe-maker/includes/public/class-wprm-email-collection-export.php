<?php
/**
 * Protected CSV downloads of collected signup requests and their evidence.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Protected CSV downloads of collected signup requests and their evidence.
 *
 * Downloads are streamed to an authenticated administrator from a POST
 * request; nothing is written to uploads or any public location, and no
 * filter or email appears in a URL. An export is bounded by the highest
 * contact ID when it was previewed, and read in ID order with a keyset
 * cursor, so contacts arriving during the download are neither duplicated nor
 * silently interleaved. Suppressions, deletions and expiry that happen before
 * a row is read are respected.
 *
 * Two encodings: "spreadsheet" (default) prefixes cells a spreadsheet could
 * evaluate as a formula with an apostrophe and adds a UTF-8 BOM. "import"
 * writes values unchanged for email provider imports and must not be opened
 * in a spreadsheet application.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Email_Collection_Export {

	const BATCH_SIZE = 500;
	const NONCE_ACTION = 'wprm_email_collection_export';

	/**
	 * Register actions and filters.
	 *
	 * @since    20.0.0
	 */
	public static function init() {
		add_action( 'wp_ajax_wprm_email_collection_export', array( __CLASS__, 'ajax_download' ) );
	}

	/**
	 * Column headers per export kind.
	 *
	 * @since    20.0.0
	 * @param    string $kind contacts or evidence.
	 */
	public static function columns( $kind ) {
		if ( 'evidence' === $kind ) {
			return array(
				'contact_id', 'email', 'local_state', 'address_verification',
				'event_id', 'action', 'purpose', 'placement', 'event_at_utc',
				'recipe_id', 'recipe_title', 'post_id', 'post_title', 'post_url',
				'form_revision', 'form_locale', 'form_created_at_utc', 'form_superseded_at_utc',
				'heading', 'description', 'email_label', 'email_placeholder', 'submit_label', 'skip_label',
				'privacy_label', 'privacy_url', 'privacy_notice', 'withdrawal_contact', 'contact_label',
				'placement_label', 'checkbox_label', 'confirmation',
			);
		}

		return array(
			'contact_id', 'email', 'local_state', 'local_status', 'address_verification', 'purpose',
			'first_requested_at_utc', 'last_requested_at_utc', 'expires_at_utc', 'request_count',
			'source_recipe_id', 'source_recipe_title', 'source_post_id', 'source_post_title', 'source_post_url',
			'consent_event_count', 'first_consent_event_id', 'first_consent_at_utc', 'first_consent_form_revision', 'first_consent_locale',
			'first_consent_heading', 'first_consent_description', 'first_consent_submit_label', 'first_consent_privacy_notice',
			'first_consent_privacy_url', 'first_consent_withdrawal_contact',
			'latest_consent_event_id', 'latest_consent_at_utc', 'latest_consent_form_revision', 'record_revision',
			'first_consent_placement', 'latest_consent_placement',
		);
	}

	/**
	 * Validate export parameters.
	 *
	 * @since    20.0.0
	 * @param    array $params kind, format, scope, filtered, ids and optional boundary.
	 * @return   array|WP_Error Normalized parameters, or error.
	 */
	public static function normalize_params( $params ) {
		$params = is_array( $params ) ? $params : array();

		$kind = isset( $params['kind'] ) ? $params['kind'] : 'contacts';
		$format = isset( $params['format'] ) ? $params['format'] : 'spreadsheet';
		$scope = isset( $params['scope'] ) ? $params['scope'] : 'eligible';

		if ( ! in_array( $kind, array( 'contacts', 'evidence' ), true )
			|| ! in_array( $format, array( 'spreadsheet', 'import' ), true )
			|| ! in_array( $scope, array( 'eligible', 'filtered', 'selected', 'all' ), true ) ) {
			return WPRM_Email_Collection::error( 'invalid_request' );
		}

		switch ( $scope ) {
			case 'eligible':
				$filters = array( 'state' => 'eligible' );
				break;
			case 'filtered':
				$filters = WPRM_Email_Collection::normalize_filters( isset( $params['filtered'] ) ? $params['filtered'] : array() );
				break;
			case 'selected':
				$ids = WPRM_Email_Collection::validate_ids( isset( $params['ids'] ) ? $params['ids'] : array() );
				$filters = is_wp_error( $ids ) ? $ids : array( 'ids' => $ids );
				break;
			default:
				$filters = array();
		}

		if ( is_wp_error( $filters ) ) {
			return $filters;
		}

		if ( isset( $params['boundary'] ) && '' !== $params['boundary'] && null !== $params['boundary'] ) {
			$boundary = (string) $params['boundary'];
			if ( ! ctype_digit( $boundary ) || strlen( $boundary ) > 19 ) {
				return WPRM_Email_Collection::error( 'invalid_request' );
			}
			$filters['max_id'] = intval( $boundary );
		} else {
			$filters['max_id'] = self::current_boundary();
		}
		if ( is_wp_error( $filters['max_id'] ) ) { return $filters['max_id']; }

		return array(
			'kind' => $kind,
			'format' => $format,
			'scope' => $scope,
			'filters' => $filters,
		);
	}

	/**
	 * Highest contact ID right now.
	 *
	 * @since    20.0.0
	 */
	public static function current_boundary() {
		global $wpdb;
		$table = WPRM_Email_Collection_Database::table( 'contacts' );
		$value = WPRM_Email_Collection_Database::read( 'get_var', "SELECT MAX(id) FROM `$table`" ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		return is_wp_error( $value ) ? WPRM_Email_Collection::error( 'storage_failed' ) : intval( $value );
	}

	/**
	 * Suggested file name.
	 *
	 * @since    20.0.0
	 * @param    array $params Normalized parameters.
	 */
	public static function filename( $params ) {
		$name = 'evidence' === $params['kind'] ? 'wprm-email-consent-evidence' : 'wprm-email-signup-requests';
		$name .= '-' . gmdate( 'Y-m-d-His', WPRM_Email_Collection_Database::timestamp() );
		$name .= 'import' === $params['format'] ? '-provider-import' : '';
		return $name . '.csv';
	}

	/**
	 * Count what an export contains and fix its boundary.
	 *
	 * @since    20.0.0
	 * @param    array $params Normalized parameters.
	 */
	public static function preview( $params ) {
		global $wpdb;
		$contacts = WPRM_Email_Collection_Database::table( 'contacts' );
		$consents = WPRM_Email_Collection_Database::table( 'consents' );
		$where = WPRM_Email_Collection::build_where( $params['filters'] );

		$count = WPRM_Email_Collection_Database::read( 'get_var', WPRM_Email_Collection::prepare( "SELECT COUNT(*) FROM `$contacts`" . $where['sql'], $where['args'] ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		if ( is_wp_error( $count ) ) { return WPRM_Email_Collection::error( 'storage_failed' ); }
		$events = WPRM_Email_Collection_Database::read( 'get_var', WPRM_Email_Collection::prepare( "SELECT COUNT(*) FROM `$consents` WHERE contact_id IN (SELECT id FROM `$contacts`" . $where['sql'] . ')', $where['args'] ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		if ( is_wp_error( $events ) ) { return WPRM_Email_Collection::error( 'storage_failed' ); }
		$count = intval( $count );
		$events = intval( $events );

		return array(
			'kind' => $params['kind'],
			'format' => $params['format'],
			'scope' => $params['scope'],
			'contacts' => $count,
			'events' => $events,
			'rows' => 'evidence' === $params['kind'] ? $events : $count,
			'boundary' => (string) $params['filters']['max_id'],
			'filename' => self::filename( $params ),
		);
	}

	/**
	 * Make a value safe for a spreadsheet cell.
	 *
	 * Values a spreadsheet would evaluate as a formula (after optional leading
	 * whitespace) get a leading apostrophe. Email addresses can legitimately
	 * start with "-", "+" or "=", which is why the import format exists.
	 *
	 * @since    20.0.0
	 * @param    string $value Cell value.
	 */
	public static function neutralize( $value ) {
		if ( '' !== $value && preg_match( '/^[\s\x00]*[=+\-@\x{FF1D}\x{FF0B}\x{FF0D}\x{FF20}]|^[\t\r\n]/u', $value ) ) {
			return "'" . $value;
		}
		return $value;
	}

	/**
	 * Encode one CSV line (RFC 4180, every field quoted, CRLF).
	 *
	 * @since    20.0.0
	 * @param    array  $values Values.
	 * @param    string $format spreadsheet or import.
	 */
	public static function csv_line( $values, $format ) {
		$cells = array();

		foreach ( $values as $value ) {
			$value = null === $value ? '' : ( is_bool( $value ) ? ( $value ? 'yes' : 'no' ) : (string) $value );

			if ( 'spreadsheet' === $format ) {
				$value = self::neutralize( $value );
			}

			$cells[] = '"' . str_replace( '"', '""', $value ) . '"';
		}

		return implode( ',', $cells ) . "\r\n";
	}

	/**
	 * Write an export to a stream.
	 *
	 * @since    20.0.0
	 * @param    array    $params Normalized parameters.
	 * @param    resource $handle Writable stream.
	 * @return   int|WP_Error Data rows written, or failure. Do not publish a partial stream.
	 */
	public static function write( $params, $handle ) {
		global $wpdb;
		$table = WPRM_Email_Collection_Database::table( 'contacts' );
		$format = $params['format'];
		$written = 0;

		if ( 'spreadsheet' === $format ) {
			if ( ! self::write_bytes( $handle, "\xEF\xBB\xBF" ) ) { return WPRM_Email_Collection::error( 'storage_failed' ); }
		}
		if ( ! self::write_bytes( $handle, self::csv_line( self::columns( $params['kind'] ), 'import' ) ) ) { return WPRM_Email_Collection::error( 'storage_failed' ); }

		$last_id = 0;
		do {
			$filters = $params['filters'];
			$where = WPRM_Email_Collection::build_where( $filters );
			$sql = "SELECT * FROM `$table`" . ( $where['sql'] ? $where['sql'] . ' AND' : ' WHERE' ) . ' id > %d ORDER BY id ASC LIMIT %d';
			$rows = WPRM_Email_Collection_Database::read( 'get_results', $wpdb->prepare( $sql, array_merge( $where['args'], array( $last_id, self::BATCH_SIZE ) ) ) ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
			if ( is_wp_error( $rows ) ) { return WPRM_Email_Collection::error( 'storage_failed' ); }
			$rows = is_array( $rows ) ? $rows : array();

			if ( ! $rows ) {
				break;
			}

			$events = WPRM_Email_Collection::get_events_for_contacts( wp_list_pluck( $rows, 'id' ) );
			if ( is_wp_error( $events ) ) { return WPRM_Email_Collection::error( 'storage_failed' ); }
			$all_events = array();
			foreach ( $events as $contact_events ) {
				$all_events = array_merge( $all_events, $contact_events );
			}
			WPRM_Email_Collection::prime_source_posts( array_merge( $rows, $all_events ) );

			foreach ( $rows as $row ) {
				$contact_events = isset( $events[ intval( $row->id ) ] ) ? $events[ intval( $row->id ) ] : array();

				if ( 'evidence' === $params['kind'] ) {
					foreach ( $contact_events as $event ) {
						if ( ! self::write_bytes( $handle, self::csv_line( self::evidence_values( $row, $event ), $format ) ) ) { return WPRM_Email_Collection::error( 'storage_failed' ); }
						$written++;
					}
				} else {
					if ( ! self::write_bytes( $handle, self::csv_line( self::contact_values( $row, $contact_events ), $format ) ) ) { return WPRM_Email_Collection::error( 'storage_failed' ); }
					$written++;
				}

				$last_id = intval( $row->id );
			}

		} while ( count( $rows ) === self::BATCH_SIZE );

		return $written;
	}

	/** Write the entire chunk, including hosts that perform partial writes. */
	private static function write_bytes( $handle, $bytes ) {
		while ( '' !== $bytes ) {
			$written = @fwrite( $handle, $bytes );
			if ( false === $written || 0 === $written ) { return false; }
			$bytes = substr( $bytes, $written );
		}
		return true;
	}

	/**
	 * Decode stored evidence wording.
	 *
	 * @since    20.0.0
	 * @param    object $event Event row joined with its revision.
	 */
	private static function event_content( $event ) {
		$content = $event && isset( $event->content ) ? json_decode( (string) $event->content, true ) : array();
		return is_array( $content ) ? $content : array();
	}

	/**
	 * Get a value from decoded evidence wording.
	 *
	 * @since    20.0.0
	 * @param    array  $content Content.
	 * @param    string $key     Key.
	 */
	private static function content_value( $content, $key ) {
		return isset( $content[ $key ] ) && is_scalar( $content[ $key ] ) ? (string) $content[ $key ] : '';
	}

	/**
	 * Values for a contacts export row.
	 *
	 * @since    20.0.0
	 * @param    object $row    Contact row.
	 * @param    array  $events Event rows for this contact.
	 */
	public static function contact_values( $row, $events ) {
		$first = $events ? $events[0] : null;
		$latest = $events ? $events[ count( $events ) - 1 ] : null;
		$first_content = self::event_content( $first );
		$recipe = WPRM_Email_Collection::describe_post( $row->source_recipe_id );
		$post = WPRM_Email_Collection::describe_post( $row->source_post_id );

		return array(
			$row->public_id,
			$row->email,
			WPRM_Email_Collection::contact_state( $row ),
			$row->status,
			WPRM_Email_Collection::VERIFICATION_UNVERIFIED === $row->verification ? 'not_verified' : $row->verification,
			$row->purpose,
			WPRM_Email_Collection::format_datetime( $row->created_at ),
			WPRM_Email_Collection::format_datetime( $row->last_requested_at ),
			WPRM_Email_Collection::contact_expires_at( $row ),
			intval( $row->request_count ),
			$row->source_recipe_id ? intval( $row->source_recipe_id ) : '',
			$recipe['title'],
			$row->source_post_id ? intval( $row->source_post_id ) : '',
			$post['title'],
			$post['url'],
			count( $events ),
			$first ? $first->public_id : '',
			$first ? WPRM_Email_Collection::format_datetime( $first->created_at ) : '',
			$first && isset( $first->revision_key ) ? $first->revision_key : '',
			self::content_value( $first_content, 'locale' ),
			self::content_value( $first_content, 'heading' ),
			self::content_value( $first_content, 'description' ),
			self::content_value( $first_content, 'submit_label' ),
			self::content_value( $first_content, 'privacy_notice' ),
			self::content_value( $first_content, 'privacy_url' ),
			self::content_value( $first_content, 'withdrawal_contact' ),
			$latest ? $latest->public_id : '',
			$latest ? WPRM_Email_Collection::format_datetime( $latest->created_at ) : '',
			$latest && isset( $latest->revision_key ) ? $latest->revision_key : '',
			intval( $row->record_revision ),
			// Where the form was shown, in words (the evidence file also has the stored ID).
			$first ? WPRM_Email_Collection::place_label( $first->placement ) : '',
			$latest ? WPRM_Email_Collection::place_label( $latest->placement ) : '',
		);
	}

	/**
	 * Values for an evidence export row.
	 *
	 * @since    20.0.0
	 * @param    object $row   Contact row.
	 * @param    object $event Event row joined with its revision.
	 */
	public static function evidence_values( $row, $event ) {
		$content = self::event_content( $event );
		$recipe = WPRM_Email_Collection::describe_post( $event->recipe_id );
		$post = WPRM_Email_Collection::describe_post( $event->post_id );

		return array(
			$row->public_id,
			$row->email,
			WPRM_Email_Collection::contact_state( $row ),
			WPRM_Email_Collection::VERIFICATION_UNVERIFIED === $row->verification ? 'not_verified' : $row->verification,
			$event->public_id,
			$event->action,
			$event->purpose,
			$event->placement,
			WPRM_Email_Collection::format_datetime( $event->created_at ),
			$event->recipe_id ? intval( $event->recipe_id ) : '',
			$recipe['title'],
			$event->post_id ? intval( $event->post_id ) : '',
			$post['title'],
			$post['url'],
			isset( $event->revision_key ) ? $event->revision_key : '',
			isset( $event->locale ) ? $event->locale : '',
			WPRM_Email_Collection::format_datetime( isset( $event->revision_created_at ) ? $event->revision_created_at : null ),
			WPRM_Email_Collection::format_datetime( isset( $event->revision_superseded_at ) ? $event->revision_superseded_at : null ),
			self::content_value( $content, 'heading' ),
			self::content_value( $content, 'description' ),
			self::content_value( $content, 'email_label' ),
			self::content_value( $content, 'email_placeholder' ),
			self::content_value( $content, 'submit_label' ),
			self::content_value( $content, 'skip_label' ),
			self::content_value( $content, 'privacy_label' ),
			self::content_value( $content, 'privacy_url' ),
			self::content_value( $content, 'privacy_notice' ),
			self::content_value( $content, 'withdrawal_contact' ),
			self::content_value( $content, 'contact_label' ),
			WPRM_Email_Collection::place_label( $event->placement ),
			// "Email me this recipe": the newsletter checkbox the reader ticked, and the confirmation.
			self::content_value( $content, 'checkbox_label' ),
			self::content_value( $content, 'confirmation' ),
		);
	}

	/**
	 * Read export parameters from a POST body.
	 *
	 * Lists arrive as JSON strings or arrays so both form posts and fetch work.
	 *
	 * @since    20.0.0
	 * @param    array $post POST data.
	 */
	public static function params_from_post( $post ) {
		$params = array();

		foreach ( array( 'kind', 'format', 'scope', 'boundary' ) as $key ) {
			if ( isset( $post[ $key ] ) && is_scalar( $post[ $key ] ) ) {
				$params[ $key ] = sanitize_key( wp_unslash( $post[ $key ] ) );
			}
		}

		foreach ( array( 'filtered', 'ids' ) as $key ) {
			if ( ! isset( $post[ $key ] ) ) {
				continue;
			}

			$value = wp_unslash( $post[ $key ] );
			if ( is_string( $value ) ) {
				$value = strlen( $value ) <= 65536 ? json_decode( $value, true ) : null;
			}
			$params[ $key ] = is_array( $value ) ? $value : null;
		}

		return $params;
	}

	/**
	 * Stream a CSV download to an authorized administrator.
	 *
	 * @since    20.0.0
	 */
	public static function ajax_download() {
		$method = isset( $_SERVER['REQUEST_METHOD'] ) ? strtoupper( sanitize_key( wp_unslash( $_SERVER['REQUEST_METHOD'] ) ) ) : '';
		if ( 'POST' !== $method ) {
			wp_die( esc_html__( 'Use the Download button on the Manage page.', 'wp-recipe-maker' ), '', array( 'response' => 405 ) );
		}

		if ( ! WPRM_Email_Collection::can_manage() ) {
			wp_die( esc_html__( 'You do not have the required capability to perform this action.', 'wp-recipe-maker' ), '', array( 'response' => 403 ) );
		}

		$nonce = isset( $_POST['_wpnonce'] ) ? sanitize_key( wp_unslash( $_POST['_wpnonce'] ) ) : '';
		if ( ! wp_verify_nonce( $nonce, self::NONCE_ACTION ) ) {
			wp_die( esc_html__( 'This download link has expired. Please reload the page and try again.', 'wp-recipe-maker' ), '', array( 'response' => 403 ) );
		}

		if ( ! WPRM_Email_Collection_Database::is_installed() ) {
			wp_die( esc_html__( 'Email collection storage is not ready.', 'wp-recipe-maker' ), '', array( 'response' => 503 ) );
		}

		$params = self::normalize_params( self::params_from_post( $_POST ) ); // phpcs:ignore WordPress.Security.NonceVerification.Missing
		if ( is_wp_error( $params ) ) {
			wp_die( esc_html( $params->get_error_message() ), '', array( 'response' => 400 ) );
		}

		if ( function_exists( 'set_time_limit' ) ) {
			@set_time_limit( 0 ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged
		}

		// Complete the export in a private, automatically removed temporary file
		// before sending attachment headers. A failed query must never look like
		// a successfully downloaded (but truncated) subscriber list.
		$output = self::prepare_download( $params );
		if ( is_wp_error( $output ) ) {
			wp_die( esc_html__( 'The download could not be prepared. Please try again.', 'wp-recipe-maker' ), '', array( 'response' => 500 ) );
		}

		nocache_headers();
		header( 'Content-Type: text/csv; charset=utf-8' );
		header( 'Content-Disposition: attachment; filename="' . self::filename( $params ) . '"' );
		header( 'Cache-Control: no-store, no-cache, must-revalidate, private' );
		header( 'X-Content-Type-Options: nosniff' );
		header( 'X-Robots-Tag: noindex, nofollow' );

		fpassthru( $output );
		fclose( $output );
		exit;
	}

	/** Build a complete private download, discarding partial results on failure. */
	public static function prepare_download( $params ) {
		// Keep typical exports in memory. Larger exports may spill to the host's
		// temporary directory; closing the stream removes that backing file.
		$handle = fopen( 'php://temp/maxmemory:8388608', 'w+b' );
		if ( ! $handle ) { return WPRM_Email_Collection::error( 'storage_failed' ); }
		try { $result = self::write( $params, $handle ); }
		catch ( Throwable $exception ) { $result = WPRM_Email_Collection::error( 'storage_failed' ); }
		if ( is_wp_error( $result ) || ! rewind( $handle ) ) {
			fclose( $handle );
			return WPRM_Email_Collection::error( 'storage_failed' );
		}
		return $handle;
	}
}

WPRM_Email_Collection_Export::init();
