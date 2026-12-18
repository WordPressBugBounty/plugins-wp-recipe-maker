<?php
/**
 * One settings save at a time.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/settings
 */

/**
 * One settings save at a time (docs/plans/archive/20.0.0-settings-page.md, section 6.5).
 *
 * A save reads the stored settings, compares, merges and writes them, and History reads and
 * writes its own list. Two requests doing that at the same time can each read the same value and
 * the later write drops the other's change. Every save holds this lock from its read until its
 * History entry is written.
 *
 * Same lock name, timeout filter, row fallback and error code as the settings lock of the Email
 * Collection work (WPRM_Settings::lock_settings() in the main checkout), so both can run side by
 * side until they are merged into one: a MySQL named lock is re-entrant for the connection that
 * holds it.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/settings
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Settings_Lock {

	/**
	 * The lock this request holds, if any.
	 *
	 * @var array|false
	 */
	private static $settings_lock = false;

	/**
	 * How many times this request asked for the lock it holds.
	 *
	 * @var int
	 */
	private static $depth = 0;

	/**
	 * Name of the lock for settings saves on the current site.
	 *
	 * @since    20.0.0
	 * @return   string
	 */
	public static function settings_lock_name() {
		global $wpdb;
		// Per database and options table, so every site of a network has its own lock. At most 64 characters.
		return 'wprm_settings_' . md5( DB_NAME . '|' . $wpdb->options );
	}

	/**
	 * Whether this request holds the lock now.
	 *
	 * @since    20.0.0
	 * @return   bool
	 */
	public static function is_held() {
		return false !== self::$settings_lock;
	}

	/**
	 * Wait for other settings saves on this site.
	 *
	 * Uses a MySQL/MariaDB named lock, released automatically when a request ends. Databases
	 * without named locks (like the SQLite integration) use a row in the options table instead.
	 * A request that already holds the lock gets it again (a save from inside a settings hook).
	 *
	 * @since    20.0.0
	 * @return   array|WP_Error The lock to release, or wprm_settings_busy when other saves could not be waited for.
	 */
	public static function lock_settings() {
		global $wpdb;

		if ( self::$settings_lock ) {
			self::$depth++;
			return array( 'type' => 'nested' );
		}

		// With read replicas (HyperDB, LudicrousDB), the lock and the stored value must come from the primary.
		if ( method_exists( $wpdb, 'send_reads_to_masters' ) ) {
			$wpdb->send_reads_to_masters();
		}

		$name = self::settings_lock_name();
		$timeout = max( 1, min( 60, intval( apply_filters( 'wprm_settings_lock_timeout', 10 ) ) ) );

		$suppress = $wpdb->suppress_errors( true );
		$acquired = $wpdb->get_var( $wpdb->prepare( 'SELECT GET_LOCK( %s, %d )', $name, $timeout ) );
		$error = (string) $wpdb->last_error;
		$wpdb->suppress_errors( $suppress );

		if ( '1' === (string) $acquired ) {
			self::$settings_lock = array( 'type' => 'named', 'name' => $name );
			self::$depth = 1;
			return self::$settings_lock;
		}

		if ( '' !== $error ) {
			$lock = self::lock_settings_row( $timeout );
			if ( $lock ) {
				self::$settings_lock = $lock;
				self::$depth = 1;
				return $lock;
			}
		}

		return self::busy_error();
	}

	/**
	 * Lock with a row in the options table, for databases without named locks.
	 *
	 * Inserting a row with the same option_name fails while another save holds it. A lock left
	 * behind by a request that died expires after a minute.
	 *
	 * @since    20.0.0
	 * @param    int $timeout Seconds to wait.
	 * @return   array|false
	 */
	private static function lock_settings_row( $timeout ) {
		return self::acquire_row_lock( '_wprm_settings_lock', $timeout );
	}

	/**
	 * Acquire a named lease in the options table on databases without advisory locks.
	 *
	 * @param string $option Dedicated, site-local option name.
	 * @param int    $timeout Seconds to wait.
	 * @return array|false The lease to release, or false if unavailable.
	 */
	public static function acquire_row_lock( $option, $timeout ) {
		global $wpdb;

		$deadline = microtime( true ) + $timeout;
		$suppress = $wpdb->suppress_errors( true );
		$lock = false;

		do {
			$value = ( time() + 60 ) . ':' . wp_generate_password( 20, false );
			$inserted = $wpdb->query( $wpdb->prepare( "INSERT INTO {$wpdb->options} (option_name, option_value, autoload) VALUES (%s, %s, 'no')", $option, $value ) );

			if ( $inserted ) {
				$lock = array( 'type' => 'row', 'option' => $option, 'value' => $value );
				break;
			}

			// Remove an expired lock, but only the exact row that was read.
			$existing = $wpdb->get_var( $wpdb->prepare( "SELECT option_value FROM {$wpdb->options} WHERE option_name = %s", $option ) );
			if ( $existing && intval( $existing ) < time() ) {
				$wpdb->query( $wpdb->prepare( "DELETE FROM {$wpdb->options} WHERE option_name = %s AND option_value = %s", $option, $existing ) );
				continue;
			}

			usleep( 100000 );
		} while ( microtime( true ) < $deadline );

		$wpdb->suppress_errors( $suppress );
		return $lock;
	}

	/**
	 * Whether this request still holds the lock, right before it writes.
	 *
	 * A named lock stays with its connection until it is released. The row lock of the fallback
	 * expires after a minute, and another request may then have removed it and taken its own: a
	 * write after that could drop the other request's save. So a writer that lost the row refuses
	 * to write and reports the lock as busy. There is no renewal: a write that takes longer than a
	 * minute on a database without named locks fails instead of overlapping
	 * (docs/plans/archive/20.0.0-settings-page.md, section 6.5).
	 *
	 * @since    20.0.0
	 * @return   true|WP_Error True while the lock is this request's, wprm_settings_busy when it was lost.
	 */
	public static function verify_held() {
		global $wpdb;

		if ( ! self::$settings_lock ) {
			return self::busy_error();
		}
		if ( 'row' !== self::$settings_lock['type'] ) {
			return true;
		}

		$suppress = $wpdb->suppress_errors( true );
		$value = $wpdb->get_var( $wpdb->prepare( "SELECT option_value FROM {$wpdb->options} WHERE option_name = %s", self::$settings_lock['option'] ) );
		$wpdb->suppress_errors( $suppress );

		return self::$settings_lock['value'] === $value ? true : self::busy_error();
	}

	/**
	 * The error for a lock another save holds.
	 *
	 * @since    20.0.0
	 * @return   WP_Error
	 */
	public static function busy_error() {
		return new WP_Error( 'wprm_settings_busy', __( 'The settings are being saved elsewhere right now, so nothing was saved. Please try again.', 'wp-recipe-maker' ), array( 'status' => 503 ) );
	}

	/**
	 * Let other settings saves continue.
	 *
	 * @since    20.0.0
	 * @param    array $lock Result of lock_settings().
	 */
	public static function unlock_settings( $lock ) {
		global $wpdb;

		if ( ! is_array( $lock ) ) {
			return;
		}
		if ( 'nested' === $lock['type'] ) {
			self::$depth = max( 1, self::$depth - 1 );
			return;
		}

		self::$settings_lock = false;
		self::$depth = 0;
		$suppress = $wpdb->suppress_errors( true );

		if ( 'named' === $lock['type'] ) {
			$wpdb->query( $wpdb->prepare( 'SELECT RELEASE_LOCK( %s )', $lock['name'] ) );
		} else {
			self::release_row_lock( $lock );
		}

		$wpdb->suppress_errors( $suppress );
	}

	/**
	 * Release only the lease held by this writer.
	 *
	 * @param array $lock Lease returned by acquire_row_lock().
	 */
	public static function release_row_lock( $lock ) {
		global $wpdb;
		$wpdb->query( $wpdb->prepare( "DELETE FROM {$wpdb->options} WHERE option_name = %s AND option_value = %s", $lock['option'], $lock['value'] ) );
	}

	/**
	 * The settings as stored in the database right now, not this request's cached copy.
	 *
	 * The row is read from the database and WordPress's option cache is cleared where it differs,
	 * so update_option() compares against the stored value. Without the wprm_settings filter.
	 *
	 * @since    20.0.0
	 * @return   array|WP_Error
	 */
	public static function load_stored_settings() {
		global $wpdb;

		$suppress = $wpdb->suppress_errors( true );
		$row = $wpdb->get_row( $wpdb->prepare( "SELECT option_value FROM {$wpdb->options} WHERE option_name = %s LIMIT 1", 'wprm_settings' ) );
		$failed = '' !== (string) $wpdb->last_error;
		$wpdb->suppress_errors( $suppress );

		if ( $failed ) {
			return new WP_Error( 'wprm_settings_storage_failed', __( 'The settings could not be read. Please try again.', 'wp-recipe-maker' ), array( 'status' => 500 ) );
		}

		wp_cache_delete( 'wprm_settings', 'options' );
		wp_cache_delete( 'alloptions', 'options' );
		wp_cache_delete( 'notoptions', 'options' );

		$settings = $row ? maybe_unserialize( $row->option_value ) : array();
		return is_array( $settings ) ? $settings : array();
	}
}
