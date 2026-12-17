<?php
/**
 * Short named locks that work across requests.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Short named locks that work across requests.
 *
 * A lock is a row in the options table, created with INSERT IGNORE like core's
 * WP_Upgrader::create_lock(), so it works on MySQL, MariaDB and SQLite. Locks are
 * re-entrant within a request, expire after a while so a crashed request can't
 * block anything for long, and are released at shutdown in case a fatal error
 * skipped the regular release. Work that holds a lock for longer than it lasts
 * can lose it to another request, so keep the work done while holding it short.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Lock {
	/**
	 * Prefix for the option names used as locks.
	 *
	 * @since    20.0.0
	 */
	const OPTION_PREFIX = 'wprm_lock_';

	/**
	 * Seconds after which another request can take over a lock.
	 *
	 * @since    20.0.0
	 */
	const EXPIRES = 30;

	/**
	 * Seconds an import lock lasts: longer than a web request can run on normal hosting, so a
	 * slow conversion (step photos to download) keeps its lock to the end.
	 *
	 * @since    20.0.0
	 */
	const IMPORT_EXPIRES = 600;

	/**
	 * Seconds to wait between attempts while a lock is taken.
	 *
	 * @since    20.0.0
	 */
	const RETRY_INTERVAL = 0.1;

	/**
	 * Locks held by this request, keyed by options table and name.
	 *
	 * @since    20.0.0
	 * @var      array
	 */
	private static $held = array();

	/**
	 * Whether the shutdown release has been registered.
	 *
	 * @since    20.0.0
	 * @var      bool
	 */
	private static $shutdown_registered = false;

	/**
	 * Acquire a lock, waiting for another request to release it if needed.
	 * A request that already holds the lock gets it again and has to release it once more.
	 *
	 * @since    20.0.0
	 * @param    string    $name    Lock name. Letters, numbers, dashes and underscores.
	 * @param    int|float $wait    Maximum number of seconds to wait for the lock.
	 * @param    int       $expires Seconds after which another request can take the lock over
	 *                              (since 20.0.0). Longer than the work can take: the import uses
	 *                              IMPORT_EXPIRES. Ignored when this request holds the lock already.
	 * @return   bool Whether this request now holds the lock.
	 */
	public static function acquire( $name, $wait = 5, $expires = self::EXPIRES ) {
		global $wpdb;

		$name = self::sanitize_name( $name );
		$table = $wpdb->options;
		$key = self::key( $name );

		if ( isset( self::$held[ $key ] ) ) {
			self::$held[ $key ]['depth']++;
			return true;
		}

		$option = self::OPTION_PREFIX . $name;
		$deadline = microtime( true ) + max( 0, floatval( $wait ) );

		while ( true ) {
			$value = ( time() + max( 1, intval( $expires ) ) ) . ':' . wp_generate_password( 20, false );
			$acquired = $wpdb->query( $wpdb->prepare( "INSERT IGNORE INTO `{$table}` ( `option_name`, `option_value`, `autoload` ) VALUES ( %s, %s, 'off' ) /* LOCK */", $option, $value ) );

			if ( false === $acquired ) {
				// The lock can't be stored at all. Saving without it beats blocking every save.
				self::hold( $key, $table, $option, false );
				return true;
			}

			if ( ! $acquired ) {
				$current = $wpdb->get_var( $wpdb->prepare( "SELECT `option_value` FROM `{$table}` WHERE `option_name` = %s /* LOCK */", $option ) );

				// Released in the meantime, so try again right away.
				if ( null === $current ) {
					if ( microtime( true ) < $deadline ) {
						continue;
					}

					return false;
				}

				// Take over an expired lock, unless another request took it over first.
				if ( self::is_expired( $current ) ) {
					$acquired = $wpdb->query( $wpdb->prepare( "UPDATE `{$table}` SET `option_value` = %s WHERE `option_name` = %s AND `option_value` = %s /* LOCK */", $value, $option, $current ) );
				}
			}

			if ( $acquired ) {
				self::hold( $key, $table, $option, $value );
				return true;
			}

			if ( microtime( true ) >= $deadline ) {
				return false;
			}

			usleep( intval( self::RETRY_INTERVAL * 1000000 ) );
		}
	}

	/**
	 * Release a lock held by this request. Re-entrant locks are released once every acquire has been released.
	 *
	 * @since    20.0.0
	 * @param    string $name Lock name.
	 */
	public static function release( $name ) {
		$key = self::key( self::sanitize_name( $name ) );

		if ( ! isset( self::$held[ $key ] ) ) {
			return;
		}

		self::$held[ $key ]['depth']--;

		if ( 0 < self::$held[ $key ]['depth'] ) {
			return;
		}

		$lock = self::$held[ $key ];
		unset( self::$held[ $key ] );

		self::delete( $lock );
	}

	/**
	 * Release every lock this request still holds. Runs at shutdown.
	 *
	 * @since    20.0.0
	 */
	public static function release_all() {
		foreach ( self::$held as $lock ) {
			self::delete( $lock );
		}

		self::$held = array();
	}

	/**
	 * Check if this request holds a lock.
	 *
	 * @since    20.0.0
	 * @param    string $name Lock name.
	 */
	public static function is_held( $name ) {
		return isset( self::$held[ self::key( self::sanitize_name( $name ) ) ] );
	}

	/**
	 * Check that a lock this request took is still its own in the database: not expired and
	 * taken over by another request. A lock that could not be stored at all counts as owned,
	 * as acquire() let the work go ahead without it.
	 *
	 * @since    20.0.0
	 * @param    string $name Lock name.
	 * @return   bool
	 */
	public static function still_owned( $name ) {
		global $wpdb;

		$key = self::key( self::sanitize_name( $name ) );
		if ( ! isset( self::$held[ $key ] ) ) {
			return false;
		}

		$lock = self::$held[ $key ];
		if ( false === $lock['value'] ) {
			return true;
		}

		$current = $wpdb->get_var( $wpdb->prepare( "SELECT `option_value` FROM `{$lock['table']}` WHERE `option_name` = %s /* LOCK */", $lock['option'] ) );
		return $current === $lock['value'] && ! self::is_expired( $current );
	}

	/**
	 * Get the key of a held lock. On multisite every site has its own options table,
	 * so the same name on another site is another lock.
	 *
	 * @since    20.0.0
	 * @param    string $name Sanitized lock name.
	 */
	private static function key( $name ) {
		global $wpdb;
		return $wpdb->options . ':' . $name;
	}

	/**
	 * Remember a lock held by this request.
	 *
	 * @since    20.0.0
	 * @param    string       $key    Key of the held lock.
	 * @param    string       $table  Options table the lock is stored in.
	 * @param    string       $option Option name of the lock.
	 * @param    string|false $value  Stored lock value, false if the lock couldn't be stored.
	 */
	private static function hold( $key, $table, $option, $value ) {
		self::$held[ $key ] = array(
			'table' => $table,
			'option' => $option,
			'value' => $value,
			'depth' => 1,
		);

		if ( ! self::$shutdown_registered ) {
			register_shutdown_function( array( __CLASS__, 'release_all' ) );
			self::$shutdown_registered = true;
		}
	}

	/**
	 * Delete a stored lock, but only if it's still the one this request created.
	 * Uses the table the lock was stored in, even after switching to another site.
	 *
	 * @since    20.0.0
	 * @param    array $lock Held lock.
	 */
	private static function delete( $lock ) {
		global $wpdb;

		if ( false === $lock['value'] ) {
			return;
		}

		$wpdb->query( $wpdb->prepare( "DELETE FROM `{$lock['table']}` WHERE `option_name` = %s AND `option_value` = %s /* LOCK */", $lock['option'], $lock['value'] ) );
	}

	/**
	 * Check if a stored lock value has expired.
	 *
	 * @since    20.0.0
	 * @param    string $value Stored lock value.
	 */
	private static function is_expired( $value ) {
		$expires = intval( strtok( (string) $value, ':' ) );
		return $expires <= time();
	}

	/**
	 * Make a lock name safe to use in an option name.
	 *
	 * @since    20.0.0
	 * @param    string $name Lock name.
	 */
	private static function sanitize_name( $name ) {
		return substr( preg_replace( '/[^a-z0-9_\-]/', '', strtolower( (string) $name ) ), 0, 150 );
	}
}
