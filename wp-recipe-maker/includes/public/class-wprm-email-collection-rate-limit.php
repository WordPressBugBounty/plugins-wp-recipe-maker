<?php
/**
 * Bounded anti-abuse counters for public email signup requests.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Bounded anti-abuse counters for public email signup requests.
 *
 * Counters are kept apart from contacts and consent evidence. A client is
 * mapped to one of 4096 keyed-hash buckets (IPv4 address or IPv6 /64), so no
 * IP address is stored, the table cannot grow beyond a few thousand rows per
 * window, and readers sharing a bucket only share a generous limit. A separate
 * site-wide counter bounds distributed floods. Signup limits never use an email
 * address as a key, so nobody can lock another reader out of signing up by
 * submitting their address. Recipe emails also count per recipient address
 * (hit_recipient(), a keyed hash), because anyone can type someone else's.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Email_Collection_Rate_Limit {

	/**
	 * Get the active limits.
	 *
	 * @since    20.0.0
	 */
	public static function limits() {
		/**
		 * Filter the public signup rate limits.
		 *
		 * @since 20.0.0
		 * @param array $limits Window length in seconds, attempts per client bucket and site-wide attempts per window.
		 */
		$limits = apply_filters( 'wprm_email_collection_rate_limits', array(
			'window' => 600,
			'per_client' => 10,
			'global' => 300,
		) );

		return array(
			'window' => max( 60, min( DAY_IN_SECONDS, intval( isset( $limits['window'] ) ? $limits['window'] : 600 ) ) ),
			'per_client' => max( 1, intval( isset( $limits['per_client'] ) ? $limits['per_client'] : 10 ) ),
			'global' => max( 1, intval( isset( $limits['global'] ) ? $limits['global'] : 300 ) ),
		);
	}

	/**
	 * Count an attempt for the current client.
	 *
	 * The limit never fails open: when either counter cannot be updated or
	 * read (a missing table after a partial restore, failing writes), the
	 * attempt is refused, even if contacts could still be stored.
	 *
	 * @since    20.0.0
	 * @return   true|int|WP_Error True when allowed, seconds until the window resets when limited, or WP_Error when the counters are unavailable.
	 */
	public static function hit() {
		$limits = self::limits();
		$now = WPRM_Email_Collection_Database::timestamp();
		$window_start = $now - ( $now % $limits['window'] );
		$retry_after = max( 1, $window_start + $limits['window'] - $now );

		$client_hits = self::increment( self::client_bucket(), $window_start );
		if ( false === $client_hits ) {
			return new WP_Error( 'wprm_email_collection_rate_limit_storage', 'Client counter unavailable.' );
		}
		if ( $client_hits > $limits['per_client'] ) {
			return $retry_after;
		}

		$global_hits = self::increment( 'global', $window_start );
		if ( false === $global_hits ) {
			return new WP_Error( 'wprm_email_collection_rate_limit_storage', 'Site-wide counter unavailable.' );
		}
		if ( $global_hits > $limits['global'] ) {
			return $retry_after;
		}

		// Old windows are also removed hourly; this keeps busy sites bounded between runs.
		if ( 1 === wp_rand( 1, 50 ) ) {
			self::cleanup();
		}

		return true;
	}

	/**
	 * Limit on recipe emails per recipient address.
	 *
	 * @since    20.0.0
	 * @return   array Emails per address and the period in seconds.
	 */
	public static function recipient_limits() {
		/**
		 * Filter how many recipe emails one address can receive in a period.
		 *
		 * Anyone can type someone else's address, so this bounds what a stranger can send it.
		 *
		 * @since 20.0.0
		 * @param array $limits per_recipient (emails) and period (seconds, at least one hour, at most a week).
		 */
		$limits = apply_filters( 'wprm_email_collection_recipient_limits', array(
			'per_recipient' => 3,
			'period' => DAY_IN_SECONDS,
		) );

		return array(
			'per_recipient' => max( 1, intval( isset( $limits['per_recipient'] ) ? $limits['per_recipient'] : 3 ) ),
			'period' => max( HOUR_IN_SECONDS, min( 7 * DAY_IN_SECONDS, intval( isset( $limits['period'] ) ? $limits['period'] : DAY_IN_SECONDS ) ) ),
		);
	}

	/**
	 * Count a recipe email to an address.
	 *
	 * Counted per hour in the same table, under a keyed hash of the address
	 * (bucket "r" + 15 hex characters), and summed over the period, so the
	 * address itself is never stored. Like hit(), this never fails open.
	 *
	 * @since    20.0.0
	 * @param    string $email Recipient address.
	 * @return   true|int|WP_Error True when allowed, seconds until the next try when limited, or WP_Error when the counter is unavailable.
	 */
	public static function hit_recipient( $email ) {
		global $wpdb;
		$table = WPRM_Email_Collection_Database::table( 'rate_limits' );
		$limits = self::recipient_limits();
		$now = WPRM_Email_Collection_Database::timestamp();
		$hour = $now - ( $now % HOUR_IN_SECONDS );
		$bucket = self::recipient_bucket( $email );

		$unavailable = new WP_Error( 'wprm_email_collection_rate_limit_storage', 'Recipient counter unavailable.' );
		// Emails are counted per hour. An hour is counted for as long as any moment of it
		// lies within the period, so the limit is never looser than stated.
		$counted = function() use ( $wpdb, $table, $bucket, $now, $limits ) {
			return WPRM_Email_Collection_Database::read( 'get_var', $wpdb->prepare( "SELECT COALESCE(SUM(hits), 0) FROM `$table` WHERE bucket = %s AND window_start > %d", $bucket, $now - $limits['period'] - HOUR_IN_SECONDS ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		};

		// A request over the limit is not counted: asking again must not keep the address blocked.
		$sent = $counted();
		if ( is_wp_error( $sent ) || null === $sent ) {
			return $unavailable;
		}
		if ( intval( $sent ) >= $limits['per_recipient'] ) {
			return HOUR_IN_SECONDS;
		}

		// Only whether the count was written matters here: the total is read below, and a
		// failed read after a written count must reach the take-back.
		if ( false === self::increment( $bucket, $hour, false ) ) {
			return $unavailable;
		}

		// A request that is not let through gives its count back, as far as the database allows.
		$take_back = function() use ( $wpdb, $table, $bucket, $hour ) {
			WPRM_Email_Collection_Database::quiet( 'query', array( $wpdb->prepare( "UPDATE `$table` SET hits = hits - 1 WHERE bucket = %s AND window_start = %d AND hits > 0", $bucket, $hour ) ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		};

		// Requests arriving together: whoever pushed the count over the limit takes its own count back.
		$sent = $counted();
		if ( is_wp_error( $sent ) || null === $sent ) {
			$take_back();
			return $unavailable;
		}
		if ( intval( $sent ) > $limits['per_recipient'] ) {
			$take_back();
			return HOUR_IN_SECONDS;
		}

		return true;
	}

	/**
	 * Counter bucket for a recipient address: a keyed hash, never the address.
	 *
	 * @since    20.0.0
	 * @param    string $email Recipient address.
	 */
	public static function recipient_bucket( $email ) {
		return 'r' . substr( hash_hmac( 'sha256', WPRM_Email_Collection::comparison_key( $email ), wp_salt( 'nonce' ) ), 0, 15 );
	}

	/**
	 * Get the bucket for the current client.
	 *
	 * @since    20.0.0
	 */
	public static function client_bucket() {
		$ip = isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) : '';

		/**
		 * Filter the client IP used for the signup rate limit bucket.
		 *
		 * Sites behind a trusted reverse proxy can map the forwarded client
		 * address here. Never trust client-supplied headers without a proxy.
		 * The address is only hashed into a bucket and never stored.
		 *
		 * @since 20.0.0
		 * @param string $ip Remote address.
		 */
		$ip = apply_filters( 'wprm_email_collection_client_ip', $ip );

		$packed = is_string( $ip ) ? @inet_pton( $ip ) : false; // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged
		if ( false === $packed ) {
			return 'client-unknown';
		}

		// Group IPv6 clients by /64, the usual allocation for a single subscriber.
		if ( 16 === strlen( $packed ) ) {
			$packed = substr( $packed, 0, 8 );
		}

		return 'c' . substr( hash_hmac( 'sha256', $packed, wp_salt( 'nonce' ) ), 0, 3 );
	}

	/**
	 * Atomically increment a counter.
	 *
	 * @since    20.0.0
	 * @param    string $bucket       Bucket key.
	 * @param    int    $window_start Start of the current window.
	 * @param    bool   $read         Read the hits back. Without it, true means the count was written.
	 * @return   int|bool Hits in this window (true without $read), or false when counting failed.
	 */
	private static function increment( $bucket, $window_start, $read = true ) {
		global $wpdb;
		$table = WPRM_Email_Collection_Database::table( 'rate_limits' );

		$update = $wpdb->prepare( "UPDATE `$table` SET hits = hits + 1 WHERE bucket = %s AND window_start = %d", $bucket, $window_start ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		$updated = WPRM_Email_Collection_Database::quiet( 'query', array( $update ) );

		if ( false === $updated ) {
			return false;
		}

		if ( 0 === intval( $updated ) ) {
			$inserted = WPRM_Email_Collection_Database::quiet( 'query', array( $wpdb->prepare( "INSERT IGNORE INTO `$table` (bucket, window_start, hits) VALUES (%s, %d, 1)", $bucket, $window_start ) ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared

			if ( false === $inserted ) {
				return false;
			}

			// Another request created the row first.
			if ( 0 === intval( $inserted ) && false === WPRM_Email_Collection_Database::quiet( 'query', array( $update ) ) ) {
				return false;
			}
		}

		if ( ! $read ) {
			return true;
		}

		$hits = WPRM_Email_Collection_Database::read( 'get_var', $wpdb->prepare( "SELECT hits FROM `$table` WHERE bucket = %s AND window_start = %d", $bucket, $window_start ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		return is_wp_error( $hits ) || null === $hits ? false : intval( $hits );
	}

	/**
	 * Remove counters from previous windows.
	 *
	 * @since    20.0.0
	 */
	public static function cleanup() {
		global $wpdb;
		$table = WPRM_Email_Collection_Database::table( 'rate_limits' );
		$limits = self::limits();
		$now = WPRM_Email_Collection_Database::timestamp();
		$current_window = $now - ( $now % $limits['window'] );
		$recipient_limits = self::recipient_limits();

		// Recipient counters ("r" buckets) are kept for as long as hit_recipient() counts them.
		return WPRM_Email_Collection_Database::quiet( 'query', array( $wpdb->prepare( "DELETE FROM `$table` WHERE ( window_start < %d AND bucket NOT LIKE %s ) OR window_start <= %d", $current_window, 'r%', $now - $recipient_limits['period'] - HOUR_IN_SECONDS ) ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
	}
}
