<?php
/**
 * What is new in a table of the Manage page since a user last opened it.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * What is new in a table of the Manage page since a user last opened it: the count next to
 * Ratings and Collected Emails, and the mark on their new rows.
 *
 * Both tables number their rows as they come in, so "new" is every row after the last one a
 * user saw. That number is kept per user and table (user meta). A user who never opened the
 * table counts from the moment this site got version 20.0.0 (an option, decided once).
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Manage_Seen {

	/**
	 * Option with the last row of every table when this site got 20.0.0.
	 *
	 * @since    20.0.0
	 */
	const BASELINE_OPTION = 'wprm_manage_seen_baseline';

	/**
	 * User meta with the last row a user saw, by table key.
	 *
	 * @since    20.0.0
	 */
	const USER_META = 'wprm_manage_seen';

	/**
	 * The user meta key on this site. In a network every site numbers its own rows, and user
	 * meta is shared by all of them, so there each site gets a key of its own.
	 *
	 * @since    20.0.0
	 */
	public static function user_meta_key() {
		global $wpdb;

		return is_multisite() ? $wpdb->get_blog_prefix() . self::USER_META : self::USER_META;
	}

	/**
	 * Keys of the tables of the Manage page that say what is new.
	 *
	 * @since    20.0.0
	 */
	public static function tables() {
		return array( 'rating', 'email-contacts' );
	}

	/**
	 * Whether the current user gets to know what is new in a table: only who can open it.
	 *
	 * @since    20.0.0
	 * @param    string $table Table key.
	 */
	public static function can_see( $table ) {
		if ( ! in_array( $table, self::tables(), true ) || ! is_user_logged_in() ) {
			return false;
		}
		if ( ! current_user_can( WPRM_Settings::get( 'features_manage_access' ) ) ) {
			return false;
		}
		if ( 'email-contacts' === $table ) {
			return WPRM_Email_Collection::can_manage() && WPRM_Email_Collection_Database::is_installed();
		}

		return WPRM_Api_Manage_Preferences::can_open_table( $table );
	}

	/**
	 * The database table and the kind of rows that count for a table of the Manage page.
	 *
	 * @since    20.0.0
	 * @param    string $table Table key.
	 * @return   string|false Table name, false when it has none (yet).
	 */
	private static function database_table( $table ) {
		if ( 'rating' === $table ) {
			return WPRM_Rating_Database::get_table_name();
		}
		if ( 'email-contacts' === $table && WPRM_Email_Collection_Database::is_installed() ) {
			return WPRM_Email_Collection_Database::table( 'contacts' );
		}

		return false;
	}

	/**
	 * Read one number from a table, without an error on screen when the table is missing.
	 *
	 * @since    20.0.0
	 * @param    string $query Prepared query.
	 * @return   int|false Number, false when the query failed.
	 */
	private static function read_number( $query ) {
		global $wpdb;

		$suppressed = $wpdb->suppress_errors( true );
		$wpdb->last_error = '';
		$value = $wpdb->get_var( $query ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
		$failed = '' !== (string) $wpdb->last_error;
		$wpdb->suppress_errors( $suppressed );

		return $failed ? false : intval( $value );
	}

	/**
	 * The last row of a table now.
	 *
	 * @since    20.0.0
	 * @param    string $table Table key.
	 * @return   int|false Row number (0 for an empty table), false when it can't be read.
	 */
	private static function newest( $table ) {
		$database_table = self::database_table( $table );

		if ( ! $database_table ) {
			// No table yet: nothing came in.
			return 'email-contacts' === $table ? 0 : false;
		}

		return self::read_number( "SELECT MAX(id) FROM `$database_table`" );
	}

	/**
	 * How many rows of a table came in after a row.
	 *
	 * @since    20.0.0
	 * @param    string $table Table key.
	 * @param    int    $after Row number.
	 */
	private static function count_after( $table, $after ) {
		global $wpdb;
		$database_table = self::database_table( $table );

		if ( ! $database_table ) {
			return 0;
		}

		return intval( self::read_number( $wpdb->prepare( "SELECT COUNT(*) FROM `$database_table` WHERE id > %d", $after ) ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
	}

	/**
	 * Decide, once per site, from where a user who never opened a table counts: the last row
	 * of every table now. Called when this site gets 20.0.0 (WPRM_Migrations).
	 *
	 * @since    20.0.0
	 * @param    bool $is_update Whether the site had an earlier version before.
	 */
	public static function decide_baseline( $is_update ) {
		if ( is_array( get_option( self::BASELINE_OPTION, false ) ) ) {
			return;
		}

		$baseline = array(
			'update' => (bool) $is_update,
		);
		foreach ( self::tables() as $table ) {
			$baseline[ $table ] = max( 0, intval( self::newest( $table ) ) );
		}

		add_option( self::BASELINE_OPTION, $baseline, '', true );
	}

	/**
	 * From where a user who never opened a table counts.
	 *
	 * @since    20.0.0
	 */
	private static function baseline() {
		$baseline = get_option( self::BASELINE_OPTION, false );

		if ( ! is_array( $baseline ) ) {
			// A site that never ran the check in the admin: decide now.
			self::decide_baseline( true );
			$baseline = get_option( self::BASELINE_OPTION, array() );
		}

		return is_array( $baseline ) ? $baseline : array();
	}

	/**
	 * The last row of a table the current user saw.
	 *
	 * @since    20.0.0
	 * @param    string $table Table key.
	 * @return   array `after`: row number; `since`: 'visit' (the user's last visit), 'update'
	 *                 (this site's update to 20.0.0) or 'start' (a site that began on 20.0.0).
	 */
	public static function last_seen( $table ) {
		$seen = get_user_meta( get_current_user_id(), self::user_meta_key(), true );

		if ( is_array( $seen ) && isset( $seen[ $table ] ) ) {
			return array(
				'after' => max( 0, intval( $seen[ $table ] ) ),
				'since' => 'visit',
			);
		}

		$baseline = self::baseline();

		return array(
			'after' => isset( $baseline[ $table ] ) ? max( 0, intval( $baseline[ $table ] ) ) : 0,
			'since' => empty( $baseline['update'] ) ? 'start' : 'update',
		);
	}

	/**
	 * The current user opened a table: everything in it now is seen.
	 *
	 * @since    20.0.0
	 * @param    string $table Table key.
	 * @return   array What the user had seen before, see last_seen().
	 */
	public static function mark_seen( $table ) {
		$previous = self::last_seen( $table );
		$newest = self::newest( $table );

		// A table that can't be read keeps what it had.
		if ( false !== $newest ) {
			$seen = get_user_meta( get_current_user_id(), self::user_meta_key(), true );
			$seen = is_array( $seen ) ? $seen : array();

			// The table's last row as it is now, also when that is lower than before: a table
			// that was emptied starts numbering again.
			$seen[ $table ] = $newest;
			update_user_meta( get_current_user_id(), self::user_meta_key(), $seen );
		}

		return $previous;
	}

	/**
	 * What a request for the rows of a table says about new rows.
	 *
	 * The first request after a table opens asks to mark it as seen (`mark_seen`) and gets back
	 * what the user had seen before. Later requests of the same visit (another page, a sort)
	 * send that along (`new_after`), so the rows keep their mark until the table is left.
	 *
	 * @since    20.0.0
	 * @param    string $table  Table key.
	 * @param    array  $params Request parameters.
	 * @return   array|false `after` and `since` as in last_seen(), `marked` when this request
	 *                       marked the table as seen; false when rows get no mark.
	 */
	public static function for_request( $table, $params ) {
		if ( ! self::can_see( $table ) ) {
			return false;
		}

		if ( ! empty( $params['mark_seen'] ) ) {
			$seen = self::mark_seen( $table );
			$seen['marked'] = true;
			return $seen;
		}

		if ( isset( $params['new_after'] ) && is_numeric( $params['new_after'] ) ) {
			return array(
				'after' => max( 0, intval( $params['new_after'] ) ),
				'since' => isset( $params['new_since'] ) && in_array( $params['new_since'], array( 'visit', 'update', 'start' ), true ) ? $params['new_since'] : 'visit',
				'marked' => false,
			);
		}

		return false;
	}

	/**
	 * The counts next to the tables in the navigation of the Manage page, for the current user.
	 *
	 * @since    20.0.0
	 * @return   array `counts`: number by table key; `since`: from when a count runs, by table key.
	 */
	public static function nav_counts() {
		$counts = array();
		$since = array();

		foreach ( self::tables() as $table ) {
			if ( self::can_see( $table ) ) {
				$seen = self::last_seen( $table );
				$counts[ $table ] = self::count_after( $table, $seen['after'] );
				$since[ $table ] = $seen['since'];
			}
		}

		return array(
			'counts' => $counts,
			'since' => $since,
		);
	}
}
