<?php
/**
 * Responsible for the email collection database tables.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Responsible for the email collection database tables.
 *
 * Signup requests live in dedicated tables under the current site's prefix:
 * contacts (one per purpose and email comparison key), consent events (the
 * evidence for each request), form revisions (the exact wording a reader saw),
 * short-lived anti-abuse counters and the addresses that asked not to get
 * recipe emails (kept only as a scrambled value, see
 * WPRM_Email_Collection_Blocks). Nothing here is autoloaded or shared
 * between sites, and table names are resolved on every call so switch_to_blog()
 * keeps sites isolated.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Email_Collection_Database {

	/**
	 * Current version of the email collection database structure.
	 *
	 * @since    20.0.0
	 * @var      string
	 */
	const VERSION = '1.2';

	/**
	 * Option storing the installed database version.
	 *
	 * @since    20.0.0
	 */
	const VERSION_OPTION = 'wprm_email_collection_db_version';

	/**
	 * Option storing the result of the last storage engine check.
	 *
	 * @since    20.0.0
	 */
	const STATE_OPTION = 'wprm_email_collection_db_state';

	/**
	 * Option storing the site secret for "stop recipe emails" links and blocks.
	 *
	 * Defined here (not in WPRM_Email_Collection_Blocks) because uninstall only
	 * loads this class and must remove it.
	 *
	 * @since    20.0.0
	 */
	const BLOCK_SECRET_OPTION = 'wprm_email_collection_block_secret';

	/**
	 * Transient preventing repeated failed migrations on every request.
	 *
	 * @since    20.0.0
	 */
	const RETRY_TRANSIENT = 'wprm_email_collection_db_retry';

	/**
	 * Seconds before a state marked stale (or a check that could not run) is checked again.
	 *
	 * @since    20.0.0
	 */
	const STALE_RECHECK_DELAY = 60;

	/**
	 * Whether transaction() is running a callback.
	 *
	 * @since    20.0.0
	 * @var      bool
	 */
	private static $in_transaction = false;

	/**
	 * Whether a failure inside the running transaction should drop the verified state.
	 *
	 * @since    20.0.0
	 * @var      bool
	 */
	private static $pending_invalidation = false;

	/**
	 * Register actions and filters.
	 *
	 * @since    20.0.0
	 */
	public static function init() {
		add_action( 'plugins_loaded', array( __CLASS__, 'check_database_version' ), 1 );
		add_filter( 'wpmu_drop_tables', array( __CLASS__, 'drop_tables_with_site' ), 10, 2 );
	}

	/**
	 * Table names for the current site.
	 *
	 * @since    20.0.0
	 * @return   array Table names keyed by purpose.
	 */
	public static function tables() {
		global $wpdb;

		return array(
			'contacts' => $wpdb->prefix . 'wprm_email_contacts',
			'consents' => $wpdb->prefix . 'wprm_email_consents',
			'revisions' => $wpdb->prefix . 'wprm_email_form_revisions',
			'rate_limits' => $wpdb->prefix . 'wprm_email_rate_limits',
			'blocks' => $wpdb->prefix . 'wprm_email_blocks',
		);
	}

	/**
	 * Get a single table name for the current site.
	 *
	 * @since    20.0.0
	 * @param    string $table Table key.
	 */
	public static function table( $table ) {
		$tables = self::tables();
		return $tables[ $table ];
	}

	/**
	 * Check if the correct database version is present.
	 *
	 * Creates the tables when the feature is first enabled, and recreates them
	 * on an enabled site when the last storage check found some missing. Both
	 * are retried at most hourly after a failure.
	 *
	 * @since    20.0.0
	 */
	public static function check_database_version() {
		$current_version = get_option( self::VERSION_OPTION, '0.0' );
		$installed = version_compare( $current_version, self::VERSION ) >= 0;

		if ( $installed ) {
			// Only recreate tables the last storage check found missing. This reads
			// the autoloaded state option and runs no query otherwise.
			$state = get_option( self::STATE_OPTION, array() );
			if ( ! is_array( $state ) || ! array_key_exists( 'tables', $state ) || false !== $state['tables'] ) {
				return;
			}
		}

		if ( '0.0' === $current_version || $installed ) {
			// The option is already saved when its update hook runs. The settings
			// object's cache is refreshed afterwards, and defaults need translations.
			$settings = get_option( 'wprm_settings', array() );
			if ( empty( $settings['email_collection_enabled'] ) ) {
				return;
			}
		}

		// A failed migration is retried at most hourly instead of on every request.
		if ( get_transient( self::RETRY_TRANSIENT ) ) {
			return;
		}

		self::update_database( $current_version );
	}

	/**
	 * Create or update the email collection tables.
	 *
	 * The version option is only updated after all tables are verified, so a
	 * failed or partial migration is retried later instead of being recorded.
	 *
	 * @since    20.0.0
	 * @param    mixed $from Database version to update from.
	 * @return   bool Whether the tables are ready.
	 */
	public static function update_database( $from = '0.0' ) {
		global $wpdb;

		$tables = self::tables();
		$charset_collate = $wpdb->get_charset_collate();

		// Explicit InnoDB: contacts and their evidence must commit atomically.
		$sql = array();
		$sql[] = "CREATE TABLE {$tables['contacts']} (
		id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
		public_id char(32) NOT NULL,
		purpose varchar(32) NOT NULL,
		email varchar(254) NOT NULL,
		email_hash char(64) NOT NULL,
		status varchar(20) NOT NULL,
		verification varchar(20) NOT NULL,
		record_revision int(10) unsigned NOT NULL DEFAULT '1',
		request_count int(10) unsigned NOT NULL DEFAULT '1',
		source_recipe_id bigint(20) unsigned NOT NULL DEFAULT '0',
		source_post_id bigint(20) unsigned NOT NULL DEFAULT '0',
		last_submission_hash char(64) NOT NULL DEFAULT '',
		created_at datetime NOT NULL,
		last_requested_at datetime NOT NULL,
		status_changed_at datetime NULL,
		updated_at datetime NOT NULL,
		PRIMARY KEY (id),
		UNIQUE KEY public_id (public_id),
		UNIQUE KEY purpose_email (purpose,email_hash),
		KEY status_requested (status,last_requested_at),
		KEY created_at (created_at),
		KEY source_recipe_id (source_recipe_id)
		) ENGINE=InnoDB $charset_collate;";

		$sql[] = "CREATE TABLE {$tables['consents']} (
		id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
		public_id char(32) NOT NULL,
		contact_id bigint(20) unsigned NOT NULL,
		action varchar(32) NOT NULL,
		purpose varchar(32) NOT NULL,
		placement varchar(32) NOT NULL,
		form_revision_id bigint(20) unsigned NOT NULL,
		recipe_id bigint(20) unsigned NOT NULL DEFAULT '0',
		post_id bigint(20) unsigned NOT NULL DEFAULT '0',
		submission_hash char(64) NOT NULL DEFAULT '',
		created_at datetime NOT NULL,
		PRIMARY KEY (id),
		UNIQUE KEY public_id (public_id),
		UNIQUE KEY contact_action_revision (contact_id,action,form_revision_id),
		KEY form_revision_id (form_revision_id)
		) ENGINE=InnoDB $charset_collate;";

		$sql[] = "CREATE TABLE {$tables['revisions']} (
		id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
		revision_key char(32) NOT NULL,
		purpose varchar(32) NOT NULL,
		placement varchar(32) NOT NULL,
		locale varchar(20) NOT NULL,
		content longtext NOT NULL,
		created_at datetime NOT NULL,
		superseded_at datetime NULL,
		PRIMARY KEY (id),
		UNIQUE KEY revision_key (revision_key),
		KEY current_lookup (purpose,placement,locale)
		) ENGINE=InnoDB $charset_collate;";

		$sql[] = "CREATE TABLE {$tables['rate_limits']} (
		bucket varchar(16) NOT NULL,
		window_start int(10) unsigned NOT NULL,
		hits int(10) unsigned NOT NULL DEFAULT '0',
		PRIMARY KEY (bucket,window_start)
		) ENGINE=InnoDB $charset_collate;";

		// Addresses that asked not to get recipe emails, as a hash of a keyed hash (since 1.2).
		$sql[] = "CREATE TABLE {$tables['blocks']} (
		block_hash char(64) NOT NULL,
		created_at datetime NOT NULL,
		PRIMARY KEY (block_hash)
		) ENGINE=InnoDB $charset_collate;";

		require_once( ABSPATH . 'wp-admin/includes/upgrade.php' );
		dbDelta( $sql );

		// dbDelta() reports nothing when it fails, so look before recording the version:
		// every table (sites at 1.1 lack the blocks table), and the column that tables
		// from version 1.0 lack.
		$found = self::inspect_storage();
		$complete = ! is_wp_error( $found ) && count( array_filter( $found, 'is_string' ) ) === count( $tables );

		if ( $complete ) {
			update_option( self::VERSION_OPTION, self::VERSION );
			delete_transient( self::RETRY_TRANSIENT );
		} else {
			set_transient( self::RETRY_TRANSIENT, 1, HOUR_IN_SECONDS );
		}

		// Record what was found either way, so a failed repair keeps capture off.
		if ( self::is_installed() ) {
			self::record_state( $found );
		}

		return $complete;
	}

	/**
	 * Check if a table exists in the current database.
	 *
	 * @since    20.0.0
	 * @param    string $table Table name.
	 * @return   bool Whether it exists. False when the check failed.
	 */
	public static function table_exists( $table ) {
		global $wpdb;

		$found = self::read( 'get_var', $wpdb->prepare( 'SHOW TABLES LIKE %s', $wpdb->esc_like( $table ) ) );
		return is_string( $found ) && strtolower( $found ) === strtolower( $table );
	}

	/**
	 * Find this feature's tables and their storage engines.
	 *
	 * One information_schema query on MySQL/MariaDB. Some hosts' database
	 * proxies block or filter information_schema while ordinary queries work:
	 * when that query fails, does not list every table or hides an engine, the
	 * tables are looked up again with SHOW TABLE STATUS, which also reports the engine. Only when
	 * neither lookup works is the check reported as failed (capture stays off).
	 *
	 * @since    20.0.0
	 * @return   array|WP_Error Engine (string) or null when missing, keyed by table key, or WP_Error when the check failed.
	 */
	public static function inspect_tables() {
		global $wpdb;
		$tables = self::tables();
		$found = array_fill_keys( array_keys( $tables ), null );

		// The SQLite Database Integration (Playground) is transactional.
		if ( defined( 'DB_ENGINE' ) && 'sqlite' === DB_ENGINE ) {
			foreach ( $tables as $key => $table ) {
				$name = self::read( 'get_var', $wpdb->prepare( 'SHOW TABLES LIKE %s', $wpdb->esc_like( $table ) ) );
				if ( is_wp_error( $name ) ) {
					return $name;
				}
				$found[ $key ] = is_string( $name ) && strtolower( $name ) === strtolower( $table ) ? 'sqlite' : null;
			}
			return $found;
		}

		$rows = self::read( 'get_results', $wpdb->prepare(
			'SELECT TABLE_NAME AS table_name, ENGINE AS engine FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN (' . implode( ', ', array_fill( 0, count( $tables ), '%s' ) ) . ')',
			array_values( $tables )
		) );

		if ( ! is_wp_error( $rows ) ) {
			$found = self::match_tables( $rows, 'table_name', 'engine' );
			// A missing table or an engine the metadata does not show is looked up directly.
			if ( ! in_array( null, $found, true ) && ! in_array( '', $found, true ) ) {
				return $found;
			}
		}

		// Blocked, failing or incomplete metadata: look the tables up directly.
		return self::inspect_tables_by_status();
	}

	/**
	 * inspect_tables(), with a contacts table this version cannot write to counted as missing.
	 *
	 * Version 1.1 added last_submission_hash to the contacts table. A table
	 * without it (an upgrade that did not finish, or a table restored from an
	 * older backup next to a newer version option) exists and is transactional,
	 * but every signup would fail on it. Counted as missing, it is repaired the
	 * way a missing table is: update_database() adds the column.
	 *
	 * @since    20.0.0
	 * @return   array|WP_Error Like inspect_tables().
	 */
	public static function inspect_storage() {
		global $wpdb;

		$found = self::inspect_tables();
		if ( is_wp_error( $found ) || ! is_string( $found['contacts'] ) ) {
			return $found;
		}

		$table = self::table( 'contacts' );
		$columns = self::read( 'get_col', "SHOW COLUMNS FROM `$table`" ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		if ( is_wp_error( $columns ) ) {
			return $columns;
		}
		if ( ! in_array( 'last_submission_hash', array_map( 'strtolower', (array) $columns ), true ) ) {
			$found['contacts'] = null;
		}

		return $found;
	}

	/**
	 * Find this feature's tables and engines with SHOW TABLE STATUS.
	 *
	 * Fallback for inspect_tables(). All of this feature's tables share the prefix
	 * "{site prefix}wprm_email_", so one statement covers them. The prefix is
	 * escaped for LIKE (an "_" or "%" in a site prefix would otherwise be a
	 * wildcard) and the returned names are compared exactly as well.
	 *
	 * @since    20.0.0
	 * @return   array|WP_Error Engine (string) or null when missing, keyed by table key, or WP_Error when the lookup failed.
	 */
	private static function inspect_tables_by_status() {
		global $wpdb;

		$rows = self::read( 'get_results', $wpdb->prepare( 'SHOW TABLE STATUS LIKE %s', $wpdb->esc_like( $wpdb->prefix . 'wprm_email_' ) . '%' ) );
		if ( is_wp_error( $rows ) ) {
			return $rows;
		}

		return self::match_tables( $rows, 'Name', 'Engine' );
	}

	/**
	 * Match table rows from a metadata lookup to this feature's tables.
	 *
	 * @since    20.0.0
	 * @param    array  $rows          Result rows.
	 * @param    string $name_column   Column holding the table name.
	 * @param    string $engine_column Column holding the storage engine.
	 * @return   array Engine (string) or null when missing, keyed by table key.
	 */
	private static function match_tables( $rows, $name_column, $engine_column ) {
		$tables = self::tables();
		$found = array_fill_keys( array_keys( $tables ), null );
		$keys = array_flip( array_map( 'strtolower', $tables ) );

		foreach ( (array) $rows as $row ) {
			$name = isset( $row->$name_column ) ? strtolower( (string) $row->$name_column ) : '';
			if ( isset( $keys[ $name ] ) ) {
				// A table whose engine cannot be read still exists.
				$found[ $keys[ $name ] ] = isset( $row->$engine_column ) && is_string( $row->$engine_column ) ? $row->$engine_column : '';
			}
		}

		return $found;
	}

	/**
	 * Check if the contact and consent tables use transactional storage.
	 *
	 * @since    20.0.0
	 * @param    array|WP_Error|null $found Result of inspect_tables(), or null to inspect now.
	 */
	public static function detect_transactional_storage( $found = null ) {
		$found = null === $found ? self::inspect_tables() : $found;
		$transactional = ! is_wp_error( $found );

		if ( $transactional ) {
			foreach ( array( 'contacts', 'consents' ) as $key ) {
				$engine = isset( $found[ $key ] ) ? strtolower( $found[ $key ] ) : '';
				if ( ! in_array( $engine, array( 'innodb', 'sqlite' ), true ) ) {
					$transactional = false;
				}
			}
		}

		/**
		 * Filter whether the email collection tables support transactions.
		 *
		 * Capture stays unavailable without transactional storage. Only override
		 * this for a verified transactional engine other than InnoDB.
		 *
		 * @since 20.0.0
		 * @param bool $transactional Detected transactional support.
		 */
		return (bool) apply_filters( 'wprm_email_collection_transactional_storage', $transactional );
	}

	/**
	 * Whether the current site's tables are installed at the current version.
	 *
	 * This is the recorded migration, not a check that the tables still exist:
	 * see readiness() for that.
	 *
	 * @since    20.0.0
	 */
	public static function is_installed() {
		return version_compare( get_option( self::VERSION_OPTION, '0.0' ), self::VERSION ) >= 0;
	}

	/**
	 * Whether the current site's tables can store signup requests atomically.
	 *
	 * Only true after the tables and their engines were actually verified.
	 *
	 * @since    20.0.0
	 */
	public static function is_transactional() {
		return 'ready' === self::readiness();
	}

	/**
	 * Verified storage state for the current site.
	 *
	 * The stored result of the last check is used as is, so readiness costs no
	 * query on page views and there is no recheck on a timer. It is checked
	 * again when something gives a reason to: a failing storage operation (or a
	 * check that could not run) marks the state stale, and a stale state is
	 * checked after STALE_RECHECK_DELAY seconds; an administrator opening the
	 * storage status forces a check. Sites that never installed the tables are
	 * never checked.
	 *
	 * One thing only a check can see is a table converted to a
	 * non-transactional engine, because its queries keep working: that is
	 * noticed at the next forced or failure-triggered check.
	 *
	 * @since    20.0.0
	 * @param    bool $force Check now, whatever the age of the stored state.
	 * @return   array State with tables, transactional, stale and checked.
	 */
	public static function state( $force = false ) {
		if ( ! self::is_installed() ) {
			return array();
		}

		$state = get_option( self::STATE_OPTION, array() );
		$state = is_array( $state ) ? $state : array();
		$checked = isset( $state['checked'] ) ? intval( $state['checked'] ) : 0;
		$age = self::timestamp() - $checked;

		if ( $force || ! $checked || $age < 0 || ( ! empty( $state['stale'] ) && $age >= self::STALE_RECHECK_DELAY ) ) {
			$state = self::record_state( self::inspect_storage() );
		}

		return $state;
	}

	/**
	 * Storage readiness for capture.
	 *
	 * @since    20.0.0
	 * @param    bool $force Check now instead of using a recent check.
	 * @return   string ready, not_installed, tables_missing, not_transactional or unverified.
	 */
	public static function readiness( $force = false ) {
		if ( ! self::is_installed() ) {
			return 'not_installed';
		}

		$state = self::state( $force );

		if ( ! empty( $state['stale'] ) ) {
			return 'unverified';
		}
		if ( empty( $state['tables'] ) ) {
			return 'tables_missing';
		}
		return empty( $state['transactional'] ) ? 'not_transactional' : 'ready';
	}

	/**
	 * Check the storage now, and recreate missing tables when asked to.
	 *
	 * Used when an administrator opens the storage status.
	 *
	 * @since    20.0.0
	 * @param    bool $repair Create or recreate missing tables (only when the feature is enabled).
	 * @return   string Readiness, see readiness().
	 */
	public static function refresh( $repair = false ) {
		$readiness = self::readiness( true );

		if ( $repair && in_array( $readiness, array( 'not_installed', 'tables_missing' ), true ) ) {
			self::update_database( get_option( self::VERSION_OPTION, '0.0' ) );
			$readiness = self::readiness();
		}

		return $readiness;
	}

	/**
	 * Store the result of a storage check.
	 *
	 * @since    20.0.0
	 * @param    array|WP_Error $found Result of inspect_storage().
	 * @return   array Stored state.
	 */
	private static function record_state( $found ) {
		$now = self::timestamp();
		$state = array(
			'version' => get_option( self::VERSION_OPTION, '0.0' ),
			'checked' => $now,
			'checked_at' => gmdate( 'Y-m-d H:i:s', $now ),
		);

		if ( is_wp_error( $found ) ) {
			// Unknown is not verified: capture stays off and the check is repeated soon.
			$state['tables'] = null;
			$state['missing'] = array();
			$state['transactional'] = false;
			$state['stale'] = true;
		} else {
			$state['missing'] = array_keys( array_filter( $found, 'is_null' ) );
			$state['tables'] = empty( $state['missing'] );
			$state['transactional'] = $state['tables'] && self::detect_transactional_storage( $found );
			$state['stale'] = false;
		}

		update_option( self::STATE_OPTION, $state, true );
		return $state;
	}

	/**
	 * Forget the verified storage state, so the next readiness check verifies again.
	 *
	 * Capture is off until then. Cheap: one option write, skipped when already stale.
	 *
	 * @since    20.0.0
	 */
	public static function forget_readiness() {
		$state = get_option( self::STATE_OPTION, array() );

		if ( ! is_array( $state ) || empty( $state['stale'] ) ) {
			$state = is_array( $state ) ? $state : array();
			$state['stale'] = true;
			update_option( self::STATE_OPTION, $state, true );
		}
	}

	/**
	 * React to a failed query: errors suggesting missing or broken tables drop the verified state.
	 *
	 * Never logs the error, which can contain query values.
	 *
	 * @since    20.0.0
	 * @param    string $error Database error message.
	 */
	public static function note_failure( $error ) {
		if ( ! self::is_installed() ) {
			return;
		}

		// MySQL/MariaDB 1146/1932 (missing table), 1054 (missing column), 1194/1195
		// (crashed), 1812/1813 (tablespace), 1017 (missing file), 1286 (unknown
		// engine), 1036 (read only); "no such table/column" on SQLite.
		if ( preg_match( "/doesn't exist|does not exist|no such (table|column)|unknown column|unknown table|marked as crashed|tablespace|can't find file|unknown storage engine|is read only/i", (string) $error ) ) {
			if ( self::$in_transaction ) {
				// Persisted by transaction() after ROLLBACK or COMMIT. Later
				// failures in the same transaction cannot undo the first one.
				self::$pending_invalidation = true;
				return;
			}
			self::forget_readiness();
		}
	}

	/**
	 * Drop this feature's tables when a multisite site is deleted.
	 *
	 * @since    20.0.0
	 * @param    array $tables  Tables WordPress is about to drop.
	 * @param    int   $site_id Site being deleted.
	 */
	public static function drop_tables_with_site( $tables, $site_id ) {
		global $wpdb;

		$prefix = $wpdb->get_blog_prefix( $site_id );
		foreach ( array( 'wprm_email_contacts', 'wprm_email_consents', 'wprm_email_form_revisions', 'wprm_email_rate_limits', 'wprm_email_blocks' ) as $table ) {
			$tables[] = $prefix . $table;
		}

		return $tables;
	}

	/**
	 * Run a callback inside a database transaction.
	 *
	 * Errors are kept out of the PHP error log: queries for this feature contain
	 * email addresses, and wpdb logs the full failing query by default.
	 *
	 * Callbacks must stop at the first failed statement and return it as a
	 * WP_Error (with the database error in data.db_error): a later statement
	 * would clear wpdb's error. A failure that drops the verified storage
	 * state is persisted after ROLLBACK (or COMMIT), outside the transaction.
	 *
	 * @since    20.0.0
	 * @param    callable $callback Callback returning a result, or WP_Error to roll back.
	 * @return   mixed|WP_Error Callback result, or WP_Error when the transaction failed.
	 */
	public static function transaction( $callback ) {
		global $wpdb;

		$suppressed = $wpdb->suppress_errors( true );

		// Failures noted while the transaction is open are only remembered: an
		// options write now would be rolled back with the transaction on InnoDB,
		// while a persistent object cache could already hold the new value.
		$outer = self::$in_transaction;
		self::$in_transaction = true;

		try {
			if ( false === $wpdb->query( 'START TRANSACTION' ) ) {
				$error = (string) $wpdb->last_error;
				self::note_failure( $error );
				return new WP_Error( 'wprm_email_collection_storage', 'Could not start transaction.', array( 'db_error' => $error ) );
			}

			$result = call_user_func( $callback );

			if ( is_wp_error( $result ) ) {
				$data = $result->get_error_data();
				self::note_failure( is_array( $data ) && isset( $data['db_error'] ) ? $data['db_error'] : $wpdb->last_error );
				$wpdb->query( 'ROLLBACK' );
				return $result;
			}

			if ( false === $wpdb->query( 'COMMIT' ) ) {
				$error = (string) $wpdb->last_error;
				self::note_failure( $error );
				$wpdb->query( 'ROLLBACK' );
				return new WP_Error( 'wprm_email_collection_storage', 'Could not commit transaction.', array( 'db_error' => $error ) );
			}

			return $result;
		} catch ( Throwable $exception ) {
			$wpdb->query( 'ROLLBACK' );
			return new WP_Error( 'wprm_email_collection_storage', 'Transaction failed.' );
		} finally {
			// Runs after ROLLBACK or COMMIT, so the invalidation is persisted outside the transaction.
			self::$in_transaction = $outer;
			$wpdb->suppress_errors( $suppressed );

			if ( ! $outer && self::$pending_invalidation ) {
				self::$pending_invalidation = false;
				self::forget_readiness();
			}
		}
	}

	/**
	 * Run a query without logging the query text on failure.
	 *
	 * The result is whatever wpdb returns: meant for writes, whose return value
	 * (false on failure) is checked by the caller. Use read() for every read:
	 * wpdb's getters return the same empty value for a failed query as for one
	 * without rows, and an earlier result for a cancelled one.
	 *
	 * @since    20.0.0
	 * @param    string $method wpdb method to call.
	 * @param    array  $args   Arguments for the method.
	 */
	public static function quiet( $method, $args ) {
		global $wpdb;

		$suppressed = $wpdb->suppress_errors( true );
		try {
			// wpdb clears this itself, except when it is not connected and
			// returns before running anything. Clear it so it describes this call.
			$wpdb->last_error = '';
			$result = call_user_func_array( array( $wpdb, $method ), $args );
			if ( '' !== (string) $wpdb->last_error ) {
				self::note_failure( $wpdb->last_error );
			}
			return $result;
		} finally {
			$wpdb->suppress_errors( $suppressed );
		}
	}

	/**
	 * Run a statement and tell whether it reached the database.
	 *
	 * wpdb::query() returns false for a statement cancelled through the "query"
	 * filter, but database drop-ins differ: LudicrousDB returns 0, the same as
	 * for a statement that ran and matched nothing. wpdb and the drop-ins
	 * (LudicrousDB, HyperDB, the SQLite integration) all record the statement
	 * they are about to run in last_query, so that is cleared first: when it is
	 * still empty afterwards, nothing ran.
	 *
	 * @since    20.0.0
	 * @param    string $query    Statement to run.
	 * @param    mixed  $executed Set to the return value of wpdb::query().
	 * @return   bool Whether the statement ran without wpdb::query() reporting failure.
	 */
	private static function ran( $query, &$executed = null ) {
		global $wpdb;

		$wpdb->last_query = null;
		$executed = $wpdb->query( $query );

		return false !== $executed && ! empty( $wpdb->last_query );
	}

	/**
	 * Run a read query, telling a failed query apart from an empty result.
	 *
	 * wpdb::get_col() and get_results() return an empty array when the query
	 * fails, and get_var() and get_row() return null, exactly as for a query
	 * without rows. Worse, wpdb::query() applies the "query" filter before it
	 * flushes its result buffers: when a filter cancels the query (returns an
	 * empty string), query() returns false without an error and the getters
	 * read whatever the previous query left behind.
	 *
	 * So the query runs once through wpdb::query(), whose return value decides:
	 * false is a failure, whatever last_error says (it is also false on an
	 * unusable connection), and so is a statement that never ran (see ran()).
	 * Only after that is the result of this execution
	 * taken from wpdb's buffer. The failure is decided before anything else can
	 * run a query or write an option. The query text is never logged.
	 *
	 * @since    20.0.0
	 * @param    string $method wpdb read method: get_var, get_row, get_col or get_results.
	 * @param    string $query  Prepared query.
	 * @return   mixed|WP_Error Query result (like the wpdb method), or WP_Error when the query failed.
	 */
	public static function read( $method, $query ) {
		global $wpdb;

		$suppressed = $wpdb->suppress_errors( true );
		try {
			// A cancelled query leaves last_error untouched: clear it so it describes this call.
			$wpdb->last_error = '';
			$ran = self::ran( $query, $executed );
			$error = (string) $wpdb->last_error;
		} finally {
			$wpdb->suppress_errors( $suppressed );
		}

		if ( ! $ran || '' !== $error ) {
			self::note_failure( $error );
			return new WP_Error( 'wprm_email_collection_storage', 'Query failed.', array( 'db_error' => $error ) );
		}

		// Read the buffer of the execution above. get_var() and get_col() read it
		// for a null query; get_row() and get_results() return null without one.
		switch ( $method ) {
			case 'get_var':
				return $wpdb->get_var( null );
			case 'get_col':
				return $wpdb->get_col( null );
			case 'get_row':
				return is_array( $wpdb->last_result ) && isset( $wpdb->last_result[0] ) && $wpdb->last_result[0] ? $wpdb->last_result[0] : null;
			default:
				return is_array( $wpdb->last_result ) ? array_values( $wpdb->last_result ) : array();
		}
	}

	/**
	 * Generate a random opaque public identifier.
	 *
	 * @since    20.0.0
	 */
	public static function generate_public_id() {
		return bin2hex( random_bytes( 16 ) );
	}

	/**
	 * Current Unix timestamp for email collection records.
	 *
	 * @since    20.0.0
	 */
	public static function timestamp() {
		/**
		 * Filter the current time for email collection records. Intended for tests.
		 *
		 * @since 20.0.0
		 * @param int $timestamp Current Unix timestamp.
		 */
		return intval( apply_filters( 'wprm_email_collection_now', time() ) );
	}

	/**
	 * Current UTC time in MySQL format.
	 *
	 * @since    20.0.0
	 */
	public static function now() {
		return gmdate( 'Y-m-d H:i:s', self::timestamp() );
	}

	/**
	 * Remove this feature's tables and options for the current site.
	 *
	 * Only used for the explicit remove-data choice. Never touches other WPRM data.
	 * When a table cannot be dropped, the options are kept: without them the
	 * remaining records would look like an empty, never-used feature.
	 *
	 * @since    20.0.0
	 * @return   bool Whether every table was dropped.
	 */
	public static function drop_all() {
		$dropped = true;

		global $wpdb;

		foreach ( self::tables() as $table ) {
			$suppressed = $wpdb->suppress_errors( true );
			try {
				$ran = self::ran( "DROP TABLE IF EXISTS `$table`" ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
			} finally {
				$wpdb->suppress_errors( $suppressed );
			}

			// Only a table that is verifiably gone counts: the options are removed next.
			$left = $ran ? self::read( 'get_var', $wpdb->prepare( 'SHOW TABLES LIKE %s', $wpdb->esc_like( $table ) ) ) : true;
			if ( null !== $left ) {
				$dropped = false;
			}
		}

		if ( ! $dropped ) {
			return false;
		}

		// The block secret goes with the blocks table: without the table it protects nothing.
		foreach ( array( self::VERSION_OPTION, self::STATE_OPTION, self::BLOCK_SECRET_OPTION, 'wprm_email_collection_cleanup', 'wprm_email_collection_revisions_seen' ) as $option ) {
			delete_option( $option );
		}
		delete_transient( self::RETRY_TRANSIENT );

		return true;
	}
}

WPRM_Email_Collection_Database::init();
