<?php
/**
 * Stop recipe emails to an address: the link in the recipe email and its page.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Stop recipe emails to an address: the link in the recipe email and its page.
 *
 * Anyone can type someone else's address into "Email me this recipe", so every
 * recipe email carries a link the recipient can use to stop further recipe
 * emails from this site to that address.
 *
 * Values, all keyed with a site secret of their own (BLOCK_SECRET_OPTION, not
 * the WordPress salts: a block must keep working when the salts change):
 * - h = HMAC-SHA256( "block:" . comparison key, secret ): stands for the address.
 * - token = h . "-" . the first 32 hex characters of HMAC-SHA256( "link:" . h, secret ).
 *   The site can check a token without knowing the address; a token whose
 *   signature does not match is refused and never written anywhere.
 * - stored = SHA-256( h ): what the blocks table holds. A row is not a usable
 *   link, and none of these values can be turned back into the address.
 *
 * The list and its secret belong together: a list whose secret is gone, or a
 * secret whose list was recreated, can no longer recognise earlier requests.
 * A marker row (MARKER) is written before the first secret, so that state is
 * noticed instead of silently starting over: see state(). An administrator
 * then decides to start a new list (start_over()).
 *
 * Links and blocks do not expire. A block ends when the recipient allows recipe
 * emails again through the link, when the address is erased with the WordPress
 * personal data tools, or when an administrator clears all blocks.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Email_Collection_Blocks {

	/**
	 * REST namespace and route of the page behind the link.
	 *
	 * The page is a REST route rather than a URL on the home page: page caches
	 * that ignore query strings would serve the cached home page instead, while
	 * the public REST API is what "Email me this recipe" itself already needs.
	 *
	 * @since    20.0.0
	 */
	const REST_NAMESPACE = 'wp-recipe-maker/v1';
	const ROUTE_BASE = '/email-collection/stop/';
	const TOKEN_PATTERN = '[a-f0-9]{64}-[a-f0-9]{32}';

	/**
	 * Posted field choosing what the page does: "block" or "allow".
	 *
	 * @since    20.0.0
	 */
	const ACTION_FIELD = 'wprm_email_block_action';

	/**
	 * Marker row of the blocks table: 64 zeros.
	 *
	 * Written before the secret is created and never removed while the list is
	 * in use. No address produces it as a stored value (that would take a
	 * SHA-256 preimage of all zeros), so it is never a block and never counted.
	 *
	 * @since    20.0.0
	 */
	const MARKER = '0000000000000000000000000000000000000000000000000000000000000000';

	/**
	 * Register actions and filters.
	 *
	 * @since    20.0.0
	 */
	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'register_route' ) );
		add_filter( 'rest_pre_serve_request', array( __CLASS__, 'serve_page' ), 10, 3 );
	}

	/*
	|--------------------------------------------------------------------------
	| Secret, token and stored value
	|--------------------------------------------------------------------------
	*/

	/**
	 * Whether a value is a usable secret: 64 lowercase hex characters.
	 *
	 * @since    20.0.0
	 * @param    mixed $secret Value.
	 */
	private static function valid_secret( $secret ) {
		// \z, not $: "$" also matches before a final line feed, and that byte would be part of the key.
		return is_string( $secret ) && 1 === preg_match( '/^[a-f0-9]{64}\z/', $secret );
	}

	/**
	 * Forget what the option caches hold for the secret, like add_option() does.
	 *
	 * @since    20.0.0
	 */
	private static function forget_cached_secret() {
		$name = WPRM_Email_Collection_Database::BLOCK_SECRET_OPTION;
		wp_cache_delete( $name, 'options' );
		$notoptions = wp_cache_get( 'notoptions', 'options' );
		if ( is_array( $notoptions ) && isset( $notoptions[ $name ] ) ) {
			unset( $notoptions[ $name ] );
			wp_cache_set( 'notoptions', $notoptions, 'options' );
		}
	}

	/**
	 * The stored secret: always what the database holds, never an option cache.
	 *
	 * An object cache can still say "no such option" after another request
	 * created the secret, and can still hold a secret whose row is gone or was
	 * replaced (a cache per web server, for instance). A request working from
	 * such a copy would hand out links and store blocks under a secret the rest
	 * of the site no longer uses. The option is not autoloaded, so on a site
	 * without a persistent object cache this is the query get_option() would
	 * run anyway.
	 *
	 * @since    20.0.0
	 * @return   string|WP_Error The secret, an empty string when there is no valid one, or WP_Error when it could not be read.
	 */
	private static function stored_secret() {
		return self::stored_secret_from_database();
	}

	/**
	 * The secret as the database holds it now.
	 *
	 * @since    20.0.0
	 * @return   string|WP_Error The secret, an empty string when there is no valid one, or WP_Error when it could not be read.
	 */
	private static function stored_secret_from_database() {
		global $wpdb;
		$stored = WPRM_Email_Collection_Database::read( 'get_var', $wpdb->prepare( "SELECT option_value FROM `{$wpdb->options}` WHERE option_name = %s", WPRM_Email_Collection_Database::BLOCK_SECRET_OPTION ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		if ( is_wp_error( $stored ) ) {
			return $stored;
		}
		if ( self::valid_secret( $stored ) ) {
			self::forget_cached_secret();
			return $stored;
		}
		return '';
	}

	/**
	 * The option row of the secret, exactly as the database holds it.
	 *
	 * Tells "no row" apart from a row with an empty value: wpdb::get_var()
	 * returns null for both, and INSERT IGNORE does nothing when a row exists.
	 *
	 * @since    20.0.0
	 * @return   string|null|WP_Error The stored value (may be empty or damaged), null when there is no row, or WP_Error when it could not be read.
	 */
	private static function secret_row() {
		global $wpdb;
		$values = WPRM_Email_Collection_Database::read( 'get_col', $wpdb->prepare( "SELECT option_value FROM `{$wpdb->options}` WHERE option_name = %s", WPRM_Email_Collection_Database::BLOCK_SECRET_OPTION ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		if ( is_wp_error( $values ) ) {
			return $values;
		}
		// wpdb::get_col() gives null for an empty value: a row is there when the list has an entry at all.
		return is_array( $values ) && array_key_exists( 0, $values ) ? (string) $values[0] : null;
	}

	/**
	 * Name of the database lock that lets one "start a new list" run at a time.
	 *
	 * Lock names are shared by the whole database server, so the name holds the
	 * database and the table of this site.
	 *
	 * @since    20.0.0
	 */
	private static function reset_lock() {
		return 'wprm_blocks_' . md5( ( defined( 'DB_NAME' ) ? DB_NAME : '' ) . ':' . WPRM_Email_Collection_Database::table( 'blocks' ) );
	}

	/**
	 * The bytes of a value, the way HEX() gives them in SQL.
	 *
	 * Statements that only act while the option row holds one exact value
	 * compare bytes_sql() with this. A plain "=" follows the collation of the
	 * options table, which usually ignores letter case and trailing spaces: a
	 * value this class rejects could then pass for the secret it was read as.
	 *
	 * @since    20.0.0
	 * @param    string $value Value.
	 */
	private static function hex( $value ) {
		return strtoupper( bin2hex( (string) $value ) );
	}

	/**
	 * Rows a statement changed, from what wpdb::query() returned for it.
	 *
	 * wpdb gives an integer. A database drop-in may give the number as a string,
	 * or only true: then the number is not known.
	 *
	 * @since    20.0.0
	 * @param    mixed $result Return value of wpdb::query(), not false.
	 * @return   int|null The number of rows, or null when the database layer did not say.
	 */
	private static function rows( $result ) {
		if ( is_int( $result ) ) {
			return $result;
		}
		return is_string( $result ) && ctype_digit( $result ) ? intval( $result ) : null;
	}

	/**
	 * Number of blocks on a list that can be read with a secret right now.
	 *
	 * One statement: the number is only given while the secret is stored and
	 * the marker is there at that same moment.
	 *
	 * @since    20.0.0
	 * @param    string $secret Valid secret.
	 * @return   int|WP_Error The number of blocks, or WP_Error when the list cannot be read or the lookup failed.
	 */
	private static function readable_count( $secret ) {
		global $wpdb;
		$table = WPRM_Email_Collection_Database::table( 'blocks' );

		$row = WPRM_Email_Collection_Database::read( 'get_row', $wpdb->prepare( "SELECT COUNT(b.block_hash) AS blocks, COUNT(DISTINCT m.block_hash) AS readable FROM `$table` m INNER JOIN `{$wpdb->options}` o ON o.option_name = %s AND " . self::bytes_sql( 'o.option_value' ) . " = %s LEFT JOIN `$table` b ON b.block_hash <> %s WHERE m.block_hash = %s", WPRM_Email_Collection_Database::BLOCK_SECRET_OPTION, self::hex( $secret ), self::MARKER, self::MARKER ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		if ( is_wp_error( $row ) || ! is_object( $row ) || ! isset( $row->blocks, $row->readable ) ) {
			return is_wp_error( $row ) ? $row : new WP_Error( 'wprm_email_collection_storage', 'Blocks could not be counted.' );
		}
		if ( intval( $row->readable ) < 1 ) {
			return self::lost_error();
		}
		return intval( $row->blocks );
	}

	/**
	 * SQL for the bytes of the stored option value, as this request reads them.
	 *
	 * CAST(… AS CHAR) gives the value in the character set of the connection,
	 * which is what PHP gets. Without it, a damaged value with other than ASCII
	 * characters in a table with another character set would never compare
	 * equal to what was read, and could not be replaced.
	 *
	 * @since    20.0.0
	 * @param    string $column Column, with its table alias when there is one.
	 */
	private static function bytes_sql( $column = 'option_value' ) {
		return "HEX(CAST($column AS CHAR))";
	}

	/**
	 * SQL condition, with its values, that holds while the option row is still what this request read.
	 *
	 * @since    20.0.0
	 * @param    string|null $row Value from secret_row(): the stored value, or null for no row.
	 * @return   array SQL and the values for its placeholders.
	 */
	private static function option_as_read( $row ) {
		global $wpdb;
		$name = WPRM_Email_Collection_Database::BLOCK_SECRET_OPTION;

		if ( null === $row ) {
			return array( "NOT EXISTS (SELECT 1 FROM `{$wpdb->options}` WHERE option_name = %s)", array( $name ) );
		}
		return array( "EXISTS (SELECT 1 FROM `{$wpdb->options}` WHERE option_name = %s AND " . self::bytes_sql() . ' = %s)', array( $name, self::hex( $row ) ) );
	}

	/**
	 * SQL condition on the marker, for statements that change the blocks table themselves.
	 *
	 * MySQL does not let such a statement read its own table in a plain
	 * subquery; a counted, derived table is read before the statement runs.
	 *
	 * @since    20.0.0
	 * @param    bool $there Whether the marker has to be there (true) or missing (false).
	 * @return   string SQL with one %s placeholder, for the marker.
	 */
	private static function marker_sql( $there ) {
		$table = WPRM_Email_Collection_Database::table( 'blocks' );
		return "(SELECT marker_rows FROM (SELECT COUNT(*) AS marker_rows FROM `$table` WHERE block_hash = %s) AS marker_check) " . ( $there ? '> 0' : '= 0' );
	}

	/**
	 * Whether a stored value is on the list, for a list that can be read with a secret right now.
	 *
	 * One statement: the answer "not on the list" is only given when the secret
	 * is stored and the marker is there at that same moment. A table that was
	 * recreated since the secret was read holds no row for anyone, and that is
	 * not "not on the list".
	 *
	 * @since    20.0.0
	 * @param    string $stored Stored value.
	 * @param    string $secret Valid secret the value was made with.
	 * @return   bool|WP_Error Whether it is on the list, or WP_Error when the list cannot be read (any more) or the lookup failed.
	 */
	private static function lookup( $stored, $secret ) {
		global $wpdb;
		$table = WPRM_Email_Collection_Database::table( 'blocks' );

		$row = WPRM_Email_Collection_Database::read( 'get_row', $wpdb->prepare( "SELECT COUNT(b.block_hash) AS found, COUNT(*) AS readable FROM `$table` m INNER JOIN `{$wpdb->options}` o ON o.option_name = %s AND " . self::bytes_sql( 'o.option_value' ) . " = %s LEFT JOIN `$table` b ON b.block_hash = %s WHERE m.block_hash = %s", WPRM_Email_Collection_Database::BLOCK_SECRET_OPTION, self::hex( $secret ), $stored, self::MARKER ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		if ( is_wp_error( $row ) || ! is_object( $row ) || ! isset( $row->found, $row->readable ) ) {
			return is_wp_error( $row ) ? $row : new WP_Error( 'wprm_email_collection_storage', 'Block lookup failed.' );
		}
		if ( intval( $row->readable ) < 1 ) {
			return self::lost_error();
		}
		return intval( $row->found ) > 0;
	}

	/**
	 * Whether the list can be read with a secret right now: that secret is stored and the marker is there.
	 *
	 * One statement, so both hold at the same moment.
	 *
	 * @since    20.0.0
	 * @param    string $secret Valid secret.
	 * @return   bool|WP_Error
	 */
	private static function readable_with( $secret ) {
		global $wpdb;
		$table = WPRM_Email_Collection_Database::table( 'blocks' );

		$found = WPRM_Email_Collection_Database::read( 'get_var', $wpdb->prepare( "SELECT COUNT(*) FROM `$table` m INNER JOIN `{$wpdb->options}` o ON o.option_name = %s AND " . self::bytes_sql( 'o.option_value' ) . " = %s WHERE m.block_hash = %s", WPRM_Email_Collection_Database::BLOCK_SECRET_OPTION, self::hex( $secret ), self::MARKER ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		if ( is_wp_error( $found ) || null === $found ) {
			return is_wp_error( $found ) ? $found : new WP_Error( 'wprm_email_collection_storage', 'List lookup failed.' );
		}
		return intval( $found ) > 0;
	}

	/**
	 * State of the list for a secret read before.
	 *
	 * @since    20.0.0
	 * @param    string $secret Valid secret, or an empty string.
	 * @return   string|WP_Error ready, new, pending or lost; WP_Error when the table could not be read.
	 */
	private static function list_state( $secret ) {
		global $wpdb;

		$marker = self::has_stored( self::MARKER );
		if ( is_wp_error( $marker ) ) {
			return $marker;
		}
		if ( '' !== $secret ) {
			// A secret without its marker: the table was recreated or emptied from outside.
			return $marker ? 'ready' : 'lost';
		}

		$table = WPRM_Email_Collection_Database::table( 'blocks' );
		$other = WPRM_Email_Collection_Database::read( 'get_var', $wpdb->prepare( "SELECT block_hash FROM `$table` WHERE block_hash <> %s LIMIT 1", self::MARKER ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		if ( is_wp_error( $other ) ) {
			return $other;
		}
		if ( null !== $other ) {
			// Blocks without the secret that made them.
			return 'lost';
		}
		// No secret yet: a new list, or one whose creation did not finish.
		return $marker ? 'pending' : 'new';
	}

	/**
	 * State of the block list.
	 *
	 * - ready: secret and marker are there; earlier blocks are recognised.
	 * - new: no secret, no marker, no blocks: the secret is created on first use.
	 * - pending: marker without a secret and without blocks: a first use that
	 *   has not finished (or is running now); the secret is created on next use.
	 * - lost: blocks without a valid secret, or a secret without its marker
	 *   (the table was recreated or emptied). Earlier requests cannot be read;
	 *   nothing is created or repaired until an administrator starts a new list.
	 *
	 * The secret is read before the table. A first use writes the marker before
	 * the secret, so a request running at the same time can see "no secret yet",
	 * but never a secret without its marker.
	 *
	 * Not detected: table and secret both gone (looks like a new list), and a
	 * secret replaced by another valid value.
	 *
	 * @since    20.0.0
	 * @return   string|WP_Error ready, new, pending or lost; WP_Error when it could not be read.
	 */
	public static function state() {
		$secret = self::stored_secret();
		if ( is_wp_error( $secret ) ) {
			return $secret;
		}
		if ( defined( 'WPRM_EMAIL_COLLECTION_RACE_CHECK' ) && WPRM_EMAIL_COLLECTION_RACE_CHECK ) {
			// Test-only: lets the checks run another request's first use between the two reads.
			do_action( 'wprm_email_collection_block_state_between_reads' );
		}
		$state = self::list_state( $secret );

		if ( 'lost' === $state && '' === $secret ) {
			// Another request may have created the secret and stored a block between the two reads.
			$secret = self::stored_secret_from_database();
			if ( is_wp_error( $secret ) ) {
				return $secret;
			}
			if ( '' !== $secret ) {
				$state = self::list_state( $secret );
			}
		}

		return $state;
	}

	/**
	 * Error for a list whose earlier requests cannot be read.
	 *
	 * @since    20.0.0
	 */
	private static function lost_error() {
		return new WP_Error( 'wprm_email_collection_blocks_lost', 'The list of addresses that asked not to get recipe emails cannot be read with the current secret.' );
	}

	/**
	 * The site secret for links and blocks.
	 *
	 * Stored in a non-autoloaded option of its own. Created on first use, after
	 * the marker row (see state()). add_option() is not safe for this, because
	 * it writes with ON DUPLICATE KEY UPDATE, so two first requests at the same
	 * moment would each keep their own secret and one email would carry a link
	 * that never works. Instead the row is inserted with INSERT IGNORE and read
	 * back from the database: whoever inserted first wins, and everyone uses
	 * that value.
	 *
	 * @since    20.0.0
	 * @param    bool $create Create the secret when the list is new.
	 * @return   string|WP_Error The secret, an empty string when there is none yet and $create is false, or WP_Error when
	 *                           the list is lost or the secret could not be read or created.
	 */
	public static function secret( $create = true ) {
		// The option row exactly as this request finds it: what is written below depends on it.
		$row = self::secret_row();
		if ( is_wp_error( $row ) ) {
			return $row;
		}
		$secret = self::valid_secret( $row ) ? $row : '';
		if ( '' !== $secret ) {
			self::forget_cached_secret();
		}
		$state = '' === $secret ? self::state() : self::list_state( $secret );
		if ( is_wp_error( $state ) ) {
			return $state;
		}
		if ( 'lost' === $state ) {
			return self::lost_error();
		}
		if ( 'ready' === $state ) {
			if ( '' === $secret ) {
				// state() found a secret another request created between the reads. Never hand out
				// an empty one when it is gone again: links and blocks would be made without a key.
				$secret = self::stored_secret();
				if ( ! is_wp_error( $secret ) && '' === $secret ) {
					return new WP_Error( 'wprm_email_collection_block_secret', 'The block secret could not be read.' );
				}
			}
			return $secret;
		}
		if ( ! $create ) {
			return '';
		}

		if ( defined( 'WPRM_EMAIL_COLLECTION_RACE_CHECK' ) && WPRM_EMAIL_COLLECTION_RACE_CHECK ) {
			// Test-only: lets the checks hold competing first requests here, after each read "no secret".
			do_action( 'wprm_email_collection_block_secret_race' );
		}

		global $wpdb;
		$table = WPRM_Email_Collection_Database::table( 'blocks' );
		$name = WPRM_Email_Collection_Database::BLOCK_SECRET_OPTION;

		// The marker first, so no request ever sees a secret without it. Only while the option row
		// is still what this request read at the start (no secret): when another request created
		// the secret since, the marker is its to write. Writing it here regardless would give a
		// table that was recreated in the meantime its marker back, and a lost list would read
		// as ready, without its blocks and without the warning for the owner.
		list( $as_read, $as_read_values ) = self::option_as_read( $row );
		WPRM_Email_Collection_Database::quiet( 'query', array( $wpdb->prepare( "INSERT IGNORE INTO `$table` (block_hash, created_at) SELECT %s, %s FROM (SELECT 1) AS one WHERE $as_read", array_merge( array( self::MARKER, WPRM_Email_Collection_Database::now() ), $as_read_values ) ) ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		if ( true !== self::has_stored( self::MARKER ) ) {
			return new WP_Error( 'wprm_email_collection_block_secret', 'The block list could not be started.' );
		}

		$candidate = bin2hex( random_bytes( 32 ) );
		// Only on a list without blocks and with its marker, checked by the statement that writes.
		// The state was read above; blocks put back since (a restore of the table alone) must not
		// get a new secret beside them: that would turn a lost list into a readable one that
		// honours none of them. And a table recreated since must not get a secret without a marker.
		$no_blocks = "NOT EXISTS (SELECT 1 FROM `$table` WHERE block_hash <> %s) AND EXISTS (SELECT 1 FROM `$table` WHERE block_hash = %s)";
		WPRM_Email_Collection_Database::quiet( 'query', array( $wpdb->prepare( "INSERT IGNORE INTO `{$wpdb->options}` (option_name, option_value, autoload) SELECT %s, %s, %s FROM (SELECT 1) AS one WHERE $no_blocks", $name, $candidate, 'no', self::MARKER, self::MARKER ) ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		$stored = self::secret_row();

		if ( is_string( $stored ) && ! self::valid_secret( $stored ) ) {
			// An empty or damaged value, on a list without blocks: nothing valid is there to keep.
			// Replace it only while it still is the value read here. Of two requests doing this at
			// the same moment one changes the row; the other changes nothing and reads that value.
			// A plain update_option() would let the second overwrite a secret the first has
			// already used for a link or a block.
			WPRM_Email_Collection_Database::quiet( 'query', array( $wpdb->prepare( "UPDATE `{$wpdb->options}` SET option_value = %s WHERE option_name = %s AND " . self::bytes_sql() . " = %s AND $no_blocks", $candidate, $name, self::hex( $stored ), self::MARKER, self::MARKER ) ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
			$stored = self::secret_row();
		}
		self::forget_cached_secret();

		if ( ! is_string( $stored ) || ! self::valid_secret( $stored ) ) {
			return new WP_Error( 'wprm_email_collection_block_secret', 'The block secret could not be created.' );
		}
		if ( true !== self::readable_with( $stored ) ) {
			// The marker went since it was written: a secret on a list that cannot be read is not handed out.
			return self::lost_error();
		}

		return $stored;
	}

	/**
	 * The value standing for an address: h.
	 *
	 * @since    20.0.0
	 * @param    string $email  Email address.
	 * @param    string $secret Site secret.
	 */
	private static function address_value( $email, $secret ) {
		return hash_hmac( 'sha256', 'block:' . WPRM_Email_Collection::comparison_key( $email ), $secret );
	}

	/**
	 * Signature of a token: proves the site made h.
	 *
	 * @since    20.0.0
	 * @param    string $value  h.
	 * @param    string $secret Site secret.
	 */
	private static function signature( $value, $secret ) {
		return substr( hash_hmac( 'sha256', 'link:' . $value, $secret ), 0, 32 );
	}

	/**
	 * What the blocks table stores for h.
	 *
	 * @since    20.0.0
	 * @param    string $value h.
	 */
	private static function stored_value( $value ) {
		return hash( 'sha256', $value );
	}

	/**
	 * Token for an address, for the link in the recipe email.
	 *
	 * @since    20.0.0
	 * @param    string $email Email address.
	 * @return   string|WP_Error Token, or WP_Error when the secret is unavailable or the list is lost.
	 */
	public static function token( $email ) {
		$secret = self::secret();
		if ( is_wp_error( $secret ) ) {
			return $secret;
		}

		$value = self::address_value( $email, $secret );
		return $value . '-' . self::signature( $value, $secret );
	}

	/**
	 * Check a token against a secret and return the h it carries.
	 *
	 * @since    20.0.0
	 * @param    mixed  $token  Token from a link.
	 * @param    string $secret Valid secret, or an empty string.
	 * @return   string|false h, or false when the token is not one this site made.
	 */
	private static function verify_with( $token, $secret ) {
		if ( '' === $secret || ! is_string( $token ) || 1 !== preg_match( '/^([a-f0-9]{64})-([a-f0-9]{32})\z/', $token, $parts ) ) {
			return false;
		}
		return hash_equals( self::signature( $parts[1], $secret ), $parts[2] ) ? $parts[1] : false;
	}

	/**
	 * Check a token and return the h it carries.
	 *
	 * Never creates the secret: without one, no token can be valid. On a lost
	 * list no token is accepted.
	 *
	 * @since    20.0.0
	 * @param    mixed $token Token from a link.
	 * @return   string|false h, or false when the token is not one this site made.
	 */
	public static function verify_token( $token ) {
		if ( ! is_string( $token ) || 1 !== preg_match( '/^' . self::TOKEN_PATTERN . '\z/', $token ) ) {
			return false;
		}
		$secret = self::secret( false );
		return is_wp_error( $secret ) ? false : self::verify_with( $token, $secret );
	}

	/**
	 * Page URL for a token.
	 *
	 * @since    20.0.0
	 * @param    string $token Token.
	 */
	private static function url_for_token( $token ) {
		return rest_url( self::REST_NAMESPACE . self::ROUTE_BASE . $token );
	}

	/**
	 * Link for the recipe email: a page on this site, carrying a token, never the address.
	 *
	 * @since    20.0.0
	 * @param    string $email Email address.
	 * @return   string|WP_Error URL, or WP_Error when the secret is unavailable or the list is lost.
	 */
	public static function url( $email ) {
		$token = self::token( $email );
		return is_wp_error( $token ) ? $token : self::url_for_token( $token );
	}

	/*
	|--------------------------------------------------------------------------
	| Block list
	|--------------------------------------------------------------------------
	*/

	/**
	 * Whether a stored value is in the blocks table.
	 *
	 * @since    20.0.0
	 * @param    string $stored Stored value.
	 * @return   bool|WP_Error Whether it is there, or WP_Error when the lookup failed.
	 */
	private static function has_stored( $stored ) {
		global $wpdb;
		$table = WPRM_Email_Collection_Database::table( 'blocks' );

		$found = WPRM_Email_Collection_Database::read( 'get_var', $wpdb->prepare( "SELECT COUNT(*) FROM `$table` WHERE block_hash = %s", $stored ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		if ( is_wp_error( $found ) || null === $found ) {
			return is_wp_error( $found ) ? $found : new WP_Error( 'wprm_email_collection_storage', 'Block lookup failed.' );
		}
		return intval( $found ) > 0;
	}

	/**
	 * Whether recipe emails to an address are blocked.
	 *
	 * Creates the secret when the list is new: the email that follows needs it
	 * for its link. On a lost list this is an error, so nothing is sent.
	 *
	 * @since    20.0.0
	 * @param    string $email Email address.
	 * @return   bool|WP_Error Whether it is blocked, or WP_Error when that could not be checked.
	 */
	public static function is_blocked( $email ) {
		$secret = self::secret();
		if ( is_wp_error( $secret ) ) {
			return $secret;
		}
		return self::lookup( self::stored_value( self::address_value( $email, $secret ) ), $secret );
	}

	/**
	 * Block the address a verified token stands for. Idempotent.
	 *
	 * The row is only written while the database still holds the secret the
	 * token was checked with, and the marker: a block stored under a secret
	 * that was replaced in the meantime would never match again, while the page
	 * said "Done", and a list that was lost in the meantime gets no new rows.
	 *
	 * Only reports success after reading the block back together with that
	 * secret and the marker, in one statement. So a write a database layer
	 * dropped is never reported as a block, and neither is a block that was
	 * already there when the secret was replaced or removed or the list was
	 * emptied: the page then says it did not work, instead of "Done" for a
	 * block that no longer counts.
	 *
	 * @since    20.0.0
	 * @param    string $value  h, from verify_with().
	 * @param    string $secret The secret the token was checked with.
	 * @return   true|WP_Error
	 */
	public static function block( $value, $secret ) {
		global $wpdb;
		$table = WPRM_Email_Collection_Database::table( 'blocks' );
		$stored = self::stored_value( $value );

		if ( ! self::valid_secret( $secret ) || self::MARKER === $stored ) {
			return new WP_Error( 'wprm_email_collection_storage', 'Block could not be stored.' );
		}

		$inserted = WPRM_Email_Collection_Database::quiet( 'query', array( $wpdb->prepare( "INSERT IGNORE INTO `$table` (block_hash, created_at) SELECT %s, %s FROM `{$wpdb->options}` o INNER JOIN `$table` m ON m.block_hash = %s WHERE o.option_name = %s AND " . self::bytes_sql( 'o.option_value' ) . " = %s LIMIT 1", $stored, WPRM_Email_Collection_Database::now(), self::MARKER, WPRM_Email_Collection_Database::BLOCK_SECRET_OPTION, self::hex( $secret ) ) ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		if ( false === $inserted ) {
			return new WP_Error( 'wprm_email_collection_storage', 'Block could not be stored.' );
		}

		$found = WPRM_Email_Collection_Database::read( 'get_var', $wpdb->prepare( "SELECT COUNT(*) FROM `$table` b INNER JOIN `$table` m ON m.block_hash = %s INNER JOIN `{$wpdb->options}` o ON o.option_name = %s AND " . self::bytes_sql( 'o.option_value' ) . " = %s WHERE b.block_hash = %s", self::MARKER, WPRM_Email_Collection_Database::BLOCK_SECRET_OPTION, self::hex( $secret ), $stored ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		if ( is_wp_error( $found ) || 1 !== intval( $found ) ) {
			return new WP_Error( 'wprm_email_collection_storage', 'Block could not be confirmed.' );
		}
		return true;
	}

	/**
	 * Lift the block of the address a verified token stands for. Idempotent.
	 *
	 * The row is only removed while the database still holds the secret the
	 * token was checked with, and the marker. On a list that was lost in the meantime nothing
	 * is removed: its rows are what shows that it is lost, and removing the
	 * last one would let the next request start a new list by itself. Success
	 * is only reported for a list that can be read at that moment.
	 *
	 * @since    20.0.0
	 * @param    string $value  h, from verify_with().
	 * @param    string $secret The secret the token was checked with.
	 * @return   true|WP_Error
	 */
	public static function unblock( $value, $secret ) {
		$removed = self::lift( $value, $secret );
		return is_wp_error( $removed ) ? $removed : true;
	}

	/**
	 * Remove the block of the address a verified token stands for, and tell how many rows this request removed.
	 *
	 * @since    20.0.0
	 * @param    string $value  h, from verify_with().
	 * @param    string $secret The secret the token was checked with.
	 * @return   int|WP_Error Rows removed by this request (0 when the address was not, or no longer, on the list), or WP_Error.
	 */
	private static function lift( $value, $secret ) {
		global $wpdb;
		$table = WPRM_Email_Collection_Database::table( 'blocks' );
		$stored = self::stored_value( $value );

		if ( ! self::valid_secret( $secret ) ) {
			return new WP_Error( 'wprm_email_collection_storage', 'Block could not be removed.' );
		}

		// wpdb and the database drop-ins record the statement they are about to run: when this is
		// still empty afterwards, a database layer dropped the statement and nothing was removed.
		$wpdb->last_query = null;
		$deleted = WPRM_Email_Collection_Database::quiet( 'query', array( $wpdb->prepare( "DELETE FROM `$table` WHERE block_hash = %s AND block_hash <> %s AND EXISTS (SELECT 1 FROM `{$wpdb->options}` WHERE option_name = %s AND " . self::bytes_sql() . ' = %s) AND ' . self::marker_sql( true ), $stored, self::MARKER, WPRM_Email_Collection_Database::BLOCK_SECRET_OPTION, self::hex( $secret ), self::MARKER ) ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		if ( false === $deleted || empty( $wpdb->last_query ) ) {
			return new WP_Error( 'wprm_email_collection_storage', 'Block could not be removed.' );
		}
		$rows = self::rows( $deleted );
		if ( null !== $rows && $rows > 0 ) {
			// The statement only matches on a list that can be read with this secret, so a row it
			// removed is confirmation enough. Looking again could find the same address blocked
			// anew in the meantime, and take that for a failure: "try again" would lift the new block.
			return $rows;
		}

		// Nothing was removed: the address was not on the list, or the list could not be read.
		$found = self::lookup( $stored, $secret );
		if ( false !== $found ) {
			return is_wp_error( $found ) ? $found : new WP_Error( 'wprm_email_collection_storage', 'Removing the block could not be confirmed.' );
		}
		// A layer that does not say how many rows went: the address is not on the list now, count it as removed.
		return null === $rows ? 1 : 0;
	}

	/**
	 * When an address was blocked, for the personal data export.
	 *
	 * @since    20.0.0
	 * @param    string $email Email address.
	 * @return   string|null|WP_Error UTC date and time (MySQL format), null when not blocked, or WP_Error when it could not
	 *                                be read (also on a lost list: whether there is a block is unknown).
	 */
	public static function blocked_at( $email ) {
		$secret = self::secret( false );
		if ( is_wp_error( $secret ) || '' === $secret ) {
			// Without a secret no block can exist.
			return is_wp_error( $secret ) ? $secret : null;
		}

		global $wpdb;
		$table = WPRM_Email_Collection_Database::table( 'blocks' );
		// The date and "the list can be read" in one statement: a date is only given, and "no block"
		// only answered, while the secret is stored and the marker is there at that moment.
		$row = WPRM_Email_Collection_Database::read( 'get_row', $wpdb->prepare( "SELECT MAX(b.created_at) AS created_at, COUNT(*) AS readable FROM `$table` m INNER JOIN `{$wpdb->options}` o ON o.option_name = %s AND " . self::bytes_sql( 'o.option_value' ) . " = %s LEFT JOIN `$table` b ON b.block_hash = %s WHERE m.block_hash = %s", WPRM_Email_Collection_Database::BLOCK_SECRET_OPTION, self::hex( $secret ), self::stored_value( self::address_value( $email, $secret ) ), self::MARKER ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		if ( is_wp_error( $row ) || ! is_object( $row ) || ! isset( $row->readable ) ) {
			return is_wp_error( $row ) ? $row : new WP_Error( 'wprm_email_collection_storage', 'Block lookup failed.' );
		}
		if ( intval( $row->readable ) < 1 ) {
			return self::lost_error();
		}
		return null === $row->created_at ? null : (string) $row->created_at;
	}

	/**
	 * Remove the block of an address, for the personal data eraser.
	 *
	 * @since    20.0.0
	 * @param    string $email Email address.
	 * @return   int|WP_Error Blocks removed (0 or 1), or WP_Error when that failed, could not be confirmed, or the list is lost.
	 */
	public static function erase_email( $email ) {
		$secret = self::secret( false );
		if ( is_wp_error( $secret ) || '' === $secret ) {
			return is_wp_error( $secret ) ? $secret : 0;
		}

		$value = self::address_value( $email, $secret );
		// An error, and so a retry for the privacy tool, when the list cannot be read at this moment.
		$found = self::lookup( self::stored_value( $value ), $secret );
		if ( is_wp_error( $found ) ) {
			return $found;
		}
		if ( ! $found ) {
			return 0;
		}

		// What this request removed: of two erasers at the same moment, only one removed the block.
		$removed = self::lift( $value, $secret );
		return is_wp_error( $removed ) ? $removed : min( 1, max( 0, $removed ) );
	}

	/**
	 * Number of blocked addresses. The marker is not one.
	 *
	 * On a lost list this counts the rows that can no longer be read.
	 *
	 * @since    20.0.0
	 * @return   int|WP_Error
	 */
	public static function count() {
		global $wpdb;
		$table = WPRM_Email_Collection_Database::table( 'blocks' );
		$count = WPRM_Email_Collection_Database::read( 'get_var', $wpdb->prepare( "SELECT COUNT(*) FROM `$table` WHERE block_hash <> %s", self::MARKER ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		if ( is_wp_error( $count ) || null === $count ) {
			return is_wp_error( $count ) ? $count : new WP_Error( 'wprm_email_collection_storage', 'Blocks could not be counted.' );
		}
		return intval( $count );
	}

	/**
	 * Remove every block, keeping the list and its secret. Administrators only (checked by the route).
	 *
	 * Refused on a lost list: that needs start_over(), which says what it means.
	 *
	 * @since    20.0.0
	 * @return   int|WP_Error Blocks removed, or WP_Error when they could not all be removed.
	 */
	public static function clear_all() {
		$secret = self::secret( false );
		if ( is_wp_error( $secret ) ) {
			// Also a lost list.
			return $secret;
		}
		if ( '' === $secret ) {
			// A list that is new or has not finished its first use holds no blocks.
			return 0;
		}

		$before = self::count();
		if ( is_wp_error( $before ) ) {
			return $before;
		}

		global $wpdb;
		$table = WPRM_Email_Collection_Database::table( 'blocks' );
		// Only while the secret read above is still stored and the marker is there: a list that was
		// lost since keeps its rows, so the owner can still put back what is missing instead of
		// losing every block.
		// wpdb and the database drop-ins record the statement they are about to run: when this is
		// still empty afterwards, a database layer dropped the statement and nothing was removed.
		$wpdb->last_query = null;
		$deleted = WPRM_Email_Collection_Database::quiet( 'query', array( $wpdb->prepare( "DELETE FROM `$table` WHERE block_hash <> %s AND EXISTS (SELECT 1 FROM `{$wpdb->options}` WHERE option_name = %s AND " . self::bytes_sql() . ' = %s) AND ' . self::marker_sql( true ), self::MARKER, WPRM_Email_Collection_Database::BLOCK_SECRET_OPTION, self::hex( $secret ), self::MARKER ) ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		if ( false === $deleted || empty( $wpdb->last_query ) ) {
			return new WP_Error( 'wprm_email_collection_storage', 'Blocks could not be removed.' );
		}
		$rows = self::rows( $deleted );
		if ( null !== $rows && $rows > 0 ) {
			// The statement only matches on a list that can be read with this secret, and then it
			// matches every block: rows it removed are confirmation enough. Nothing is read again
			// to decide that. A read that fails, or an address blocked right after, must not turn
			// a clear that worked into "try again": trying again would remove the new block.
			return $rows;
		}

		// Nothing was removed, or the database layer did not say: there was nothing to clear (any
		// more), or the list could not be read. One statement tells which.
		$after = self::readable_count( $secret );
		if ( is_wp_error( $after ) ) {
			return new WP_Error( 'wprm_email_collection_storage', 'Removing the blocks could not be confirmed.' );
		}
		if ( $after > 0 ) {
			// Blocks are there that this request did not remove: they came in just now, or the list
			// could not be read at the moment of the statement. Not "cleared", and not a blind
			// "try again" either: the owner looks at the number first.
			return new WP_Error( 'wprm_email_collection_blocks_changed', 'No block was removed and the list holds blocks.' );
		}
		return null === $rows ? max( 0, $before ) : 0;
	}

	/**
	 * Start a new list after the old one became unreadable. Administrators only (checked by the route).
	 *
	 * Removes every block (they cannot be read any more), keeps or writes the
	 * marker, and removes a secret that is not valid; the next recipe email
	 * creates a new one. A valid secret stays. Refused unless the list is lost.
	 *
	 * @since    20.0.0
	 * @return   int|WP_Error Rows that were removed, or WP_Error.
	 */
	public static function start_over() {
		global $wpdb;

		// One at a time: a second run waits, then finds a list that can be read and
		// stops, instead of removing the blocks accepted since the first one finished.
		$lock = self::reset_lock();
		$locked = WPRM_Email_Collection_Database::read( 'get_var', $wpdb->prepare( 'SELECT GET_LOCK(%s, %d)', $lock, 5 ) );
		if ( is_wp_error( $locked ) || 1 !== intval( $locked ) ) {
			return new WP_Error( 'wprm_email_collection_storage', 'Another request is starting a new list.' );
		}

		try {
			return self::start_over_locked( $lock );
		} finally {
			WPRM_Email_Collection_Database::quiet( 'query', array( $wpdb->prepare( 'SELECT RELEASE_LOCK(%s)', $lock ) ) );
		}
	}

	/**
	 * Start a new list, while holding the lock of start_over().
	 *
	 * Reader requests do not take that lock. They do nothing while the list is
	 * lost, but the list stops being lost as soon as the unreadable rows are
	 * gone: from then on a request can create a secret and store a block. So
	 * the secret row is read before the rows are removed, and afterwards only
	 * removed when it still holds that same invalid value. A row that was not
	 * there, or that a request has replaced with a new secret, is left alone.
	 *
	 * A named lock belongs to the database connection. When that connection is
	 * lost, WordPress opens a new one and carries on, without the lock: another
	 * start over can then run and finish, and blocks can be accepted, before
	 * this one removes its rows. So the statement that removes the rows only
	 * matches while this connection holds the lock, and a run that finds it no
	 * longer does stops there.
	 *
	 * @since    20.0.0
	 * @param    string $lock Name of the lock held: reset_lock(), letters, digits and underscores only.
	 * @return   int|WP_Error Rows that were removed, or WP_Error.
	 */
	private static function start_over_locked( $lock ) {
		$state = self::state();
		if ( is_wp_error( $state ) ) {
			return $state;
		}
		if ( 'lost' !== $state ) {
			return new WP_Error( 'wprm_email_collection_blocks_not_lost', 'The list can be read: nothing to start over.' );
		}

		$before = self::count();
		if ( is_wp_error( $before ) ) {
			return $before;
		}
		$row = self::secret_row();
		if ( is_wp_error( $row ) ) {
			return $row;
		}
		// The list has to be lost for the option row read here: every write below depends on that row.
		$secret = self::valid_secret( $row ) ? $row : '';
		$lost = self::list_state( $secret );
		if ( is_wp_error( $lost ) ) {
			return $lost;
		}
		if ( 'lost' !== $lost ) {
			return new WP_Error( 'wprm_email_collection_blocks_not_lost', 'The list can be read: nothing to start over.' );
		}

		global $wpdb;
		$table = WPRM_Email_Collection_Database::table( 'blocks' );
		// The rows only go while the list is still lost the way this run found it: the option row
		// unchanged and, for a valid secret, the marker still missing. A secret or a marker put back
		// in the meantime (a restore) makes the blocks readable again, and those must stay.
		list( $as_read, $as_read_values ) = self::option_as_read( $row );
		$still_lost = $as_read . ( '' !== $secret ? ' AND ' . self::marker_sql( false ) : '' );
		$still_lost_values = array_merge( $as_read_values, '' !== $secret ? array( self::MARKER ) : array() );
		// The marker is never removed, so no request in between sees a secret without it.
		// Only while this connection holds the lock: see above.
		// A statement a database layer dropped leaves last_query empty: see clear_all().
		$wpdb->last_query = null;
		$deleted = WPRM_Email_Collection_Database::quiet( 'query', array( $wpdb->prepare( "DELETE FROM `$table` WHERE block_hash <> %s AND $still_lost AND IS_USED_LOCK('$lock') = CONNECTION_ID()", array_merge( array( self::MARKER ), $still_lost_values ) ) ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		if ( false !== $deleted && empty( $wpdb->last_query ) ) {
			$deleted = false;
		}
		$holding = WPRM_Email_Collection_Database::read( 'get_var', "SELECT IS_USED_LOCK('$lock') = CONNECTION_ID()" ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		$held = ! is_wp_error( $holding ) && 1 === intval( $holding );
		// Without the lock, stop: nothing was removed, unless the statement above did remove rows.
		// It only matches while this connection holds the lock, so rows it removed went while the
		// lock was held, and the connection was lost after that. Stopping here would then answer
		// "try again" for rows that are gone; the state read at the end decides instead.
		if ( false === $deleted || ( ! $held && intval( self::rows( $deleted ) ) < 1 ) ) {
			return new WP_Error( 'wprm_email_collection_storage', 'The list could not be started again.' );
		}
		if ( $held ) {
			// The marker, only while the option row is still the one read above (see secret()) and
			// this connection still holds the lock, checked by the statement itself: the connection
			// can also be replaced after the check above. When this write fails, the state read
			// below decides: with the marker already there, the rows gone is all that was needed.
			// And only on a table without block rows: rows put back since the statement above (a
			// restore of the table alone) are not this run's to make readable.
			$holds = "IS_USED_LOCK('$lock') = CONNECTION_ID()";
			$no_rows = "(SELECT block_rows FROM (SELECT COUNT(*) AS block_rows FROM `$table` WHERE block_hash <> %s) AS block_check) = 0";
			WPRM_Email_Collection_Database::quiet( 'query', array( $wpdb->prepare( "INSERT IGNORE INTO `$table` (block_hash, created_at) SELECT %s, %s FROM (SELECT 1) AS one WHERE $as_read AND $no_rows AND $holds", array_merge( array( self::MARKER, WPRM_Email_Collection_Database::now() ), $as_read_values, array( self::MARKER ) ) ) ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared

			if ( is_string( $row ) && ! self::valid_secret( $row ) ) {
				// A damaged value would otherwise be replaced only on the next use; remove it now,
				// unless a request has replaced it with a new secret in the meantime. When this
				// fails the value stays for that next use: the rows are gone and the list can be
				// used, so it is not reported as a start over that failed.
				WPRM_Email_Collection_Database::quiet( 'query', array( $wpdb->prepare( "DELETE FROM `{$wpdb->options}` WHERE option_name = %s AND " . self::bytes_sql() . " = %s AND $holds", WPRM_Email_Collection_Database::BLOCK_SECRET_OPTION, self::hex( $row ) ) ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
				self::forget_cached_secret();
			}
		}
		// Without the lock (the connection was replaced after the rows went) nothing more is written:
		// another start over may have run since, and what this run read no longer says what the list
		// is. A list that only missed its marker stays lost then, and the owner starts over again.

		$after = self::state();
		if ( is_wp_error( $after ) || 'lost' === $after ) {
			return new WP_Error( 'wprm_email_collection_storage', 'Starting a new list could not be confirmed.' );
		}
		$rows = self::rows( $deleted );
		return null === $rows ? max( 0, $before ) : $rows;
	}

	/*
	|--------------------------------------------------------------------------
	| The page behind the link
	|--------------------------------------------------------------------------
	*/

	/**
	 * Register the page behind the link: public, like the other reader routes.
	 *
	 * @since    20.0.0
	 */
	public static function register_route() {
		register_rest_route( self::REST_NAMESPACE, self::ROUTE_BASE . '(?P<token>' . self::TOKEN_PATTERN . ')', array(
			// HEAD is answered like GET by the REST server.
			'methods' => array( 'GET', 'POST' ),
			'callback' => array( __CLASS__, 'api_page' ),
			// The token is the capability. A logged-in browser sends its cookies without
			// a REST nonce, so WordPress handles it as a logged-out request.
			'permission_callback' => '__return_true',
		) );
	}

	/**
	 * Whether a REST route is the page behind the link.
	 *
	 * @since    20.0.0
	 * @param    string $route Route.
	 */
	private static function is_page_route( $route ) {
		return is_string( $route ) && 1 === preg_match( '#^/' . preg_quote( self::REST_NAMESPACE, '#' ) . preg_quote( self::ROUTE_BASE, '#' ) . self::TOKEN_PATTERN . '$#', $route );
	}

	/**
	 * REST callback: the page, as an HTML response.
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_page( $request ) {
		if ( ! defined( 'DONOTCACHEPAGE' ) ) {
			define( 'DONOTCACHEPAGE', true );
		}

		$method = strtoupper( (string) $request->get_method() );
		$fields = 'POST' === $method ? $request->get_body_params() : array();
		$page = self::page( $request->get_param( 'token' ), $method, $fields );

		$response = new WP_REST_Response( $page['html'], $page['status'] );
		foreach ( $page['headers'] as $name => $value ) {
			$response->header( $name, $value );
		}
		return $response;
	}

	/**
	 * Send the page as HTML instead of JSON.
	 *
	 * Only for this route's own responses (a string body). Errors of the REST
	 * server itself (another plugin refusing the request, for example) stay JSON.
	 *
	 * @since    20.0.0
	 * @param    bool             $served  Whether the request was served already.
	 * @param    WP_HTTP_Response $result  Result.
	 * @param    WP_REST_Request  $request Request.
	 */
	public static function serve_page( $served, $result, $request ) {
		if ( $served || ! ( $result instanceof WP_HTTP_Response ) || ! ( $request instanceof WP_REST_Request ) || ! self::is_page_route( $request->get_route() ) || ! is_string( $result->get_data() ) ) {
			return $served;
		}

		if ( ! headers_sent() ) {
			// Sent again last: the REST server's no-cache headers for logged-in visitors must not replace these.
			foreach ( $result->get_headers() as $name => $value ) {
				header( $name . ': ' . $value );
			}
		}
		if ( 'HEAD' !== strtoupper( (string) $request->get_method() ) ) {
			echo $result->get_data(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Built from escaped parts in render().
		}
		return true;
	}

	/**
	 * What a posted body asks for.
	 *
	 * Only explicit actions count: the form's block or allow action, or the
	 * one-click body of RFC 8058 ("List-Unsubscribe=One-Click").
	 *
	 * @since    20.0.0
	 * @param    array $fields Posted fields.
	 * @return   string block, allow, or an empty string.
	 */
	private static function posted_action( $fields ) {
		$fields = is_array( $fields ) ? $fields : array();
		$action = isset( $fields[ self::ACTION_FIELD ] ) && is_string( $fields[ self::ACTION_FIELD ] ) ? $fields[ self::ACTION_FIELD ] : '';
		if ( in_array( $action, array( 'block', 'allow' ), true ) ) {
			return $action;
		}
		if ( isset( $fields['List-Unsubscribe'] ) && is_string( $fields['List-Unsubscribe'] ) && 'one-click' === strtolower( trim( $fields['List-Unsubscribe'] ) ) ) {
			return 'block';
		}
		return '';
	}

	/**
	 * Answer a request to the link.
	 *
	 * GET (and HEAD) never change anything: mail scanners open every link in an
	 * email. A POST changes something only when it asks for it: the form's
	 * block or allow action, or the one-click POST of RFC 8058. Any other POST
	 * gets the page with a 400 and changes nothing. No nonce: the token is the
	 * capability, and only the holder of the email has it.
	 *
	 * On a list whose earlier requests cannot be read (see state()), every
	 * request answers that it did not work, and nothing is written.
	 *
	 * @since    20.0.0
	 * @param    mixed  $token  Token from the URL.
	 * @param    string $method Request method.
	 * @param    array  $fields Posted fields (unslashed).
	 * @return   array status (int), headers (name => value) and html (string).
	 */
	public static function page( $token, $method, $fields = array() ) {
		$site = self::site_name();
		$failed = function() {
			return self::render( 503, __( 'That did not work', 'wp-recipe-maker' ), __( 'Please try again later.', 'wp-recipe-maker' ) );
		};

		$secret = self::secret( false );
		if ( is_wp_error( $secret ) ) {
			return $failed();
		}

		$value = self::verify_with( $token, $secret );
		if ( false === $value ) {
			return self::render( 400, __( 'This link is not valid.', 'wp-recipe-maker' ), '' );
		}

		$url = self::url_for_token( $token );

		if ( 'POST' === strtoupper( (string) $method ) ) {
			$action = self::posted_action( $fields );

			if ( 'allow' === $action ) {
				if ( is_wp_error( self::unblock( $value, $secret ) ) ) {
					return $failed();
				}
				return self::render(
					200,
					__( 'Recipe emails allowed again', 'wp-recipe-maker' ),
					/* translators: %s: name of the website. */
					sprintf( __( 'Done. %s can send recipes to this address again when someone asks for one.', 'wp-recipe-maker' ), $site ),
					self::form( $url, 'block' )
				);
			}

			if ( 'block' === $action ) {
				if ( is_wp_error( self::block( $value, $secret ) ) ) {
					return $failed();
				}
				return self::render(
					200,
					__( 'Recipe emails stopped', 'wp-recipe-maker' ),
					/* translators: %s: name of the website. */
					sprintf( __( 'Done. %s will not send recipes to this address again.', 'wp-recipe-maker' ), $site ),
					self::form( $url, 'allow' )
				);
			}

			// Not a request this page understands: show where things stand, change nothing.
			return self::current( $value, $secret, $url, 400 );
		}

		return self::current( $value, $secret, $url, 200 );
	}

	/**
	 * The page for where things stand, with the button that changes it.
	 *
	 * @since    20.0.0
	 * @param    string $value  h.
	 * @param    string $secret The secret the token was checked with.
	 * @param    string $url    Page URL.
	 * @param    int    $status HTTP status.
	 */
	private static function current( $value, $secret, $url, $status ) {
		$site = self::site_name();
		// Not the form with its button for a list that was lost since the link was checked.
		$blocked = self::lookup( self::stored_value( $value ), $secret );
		if ( is_wp_error( $blocked ) ) {
			return self::render( 503, __( 'That did not work', 'wp-recipe-maker' ), __( 'Please try again later.', 'wp-recipe-maker' ) );
		}

		if ( $blocked ) {
			return self::render(
				$status,
				__( 'Recipe emails stopped', 'wp-recipe-maker' ),
				/* translators: %s: name of the website. */
				sprintf( __( '%s does not send recipes to this address any more.', 'wp-recipe-maker' ), $site ),
				self::form( $url, 'allow' )
			);
		}

		return self::render(
			$status,
			__( 'Stop recipe emails', 'wp-recipe-maker' ),
			/* translators: %s: name of the website. */
			sprintf( __( 'Someone asked %s to email a recipe to this address. If you do not want recipe emails from this website, press the button below. Nothing changes until you do.', 'wp-recipe-maker' ), $site ),
			self::form( $url, 'block' )
		);
	}

	/**
	 * Name of the website as plain text.
	 *
	 * @since    20.0.0
	 */
	private static function site_name() {
		$name = trim( html_entity_decode( wp_strip_all_tags( (string) get_bloginfo( 'name' ) ), ENT_QUOTES, 'UTF-8' ) );
		return '' === $name ? __( 'This website', 'wp-recipe-maker' ) : $name;
	}

	/**
	 * The one-button form of the page (escaped HTML).
	 *
	 * @since    20.0.0
	 * @param    string $url    Page URL with the token.
	 * @param    string $action block or allow.
	 */
	private static function form( $url, $action ) {
		$label = 'allow' === $action ? __( 'Allow recipe emails to this address again', 'wp-recipe-maker' ) : __( "Don't send recipes to this address again", 'wp-recipe-maker' );

		return '<form method="post" action="' . esc_url( $url ) . '">'
			. '<input type="hidden" name="' . esc_attr( self::ACTION_FIELD ) . '" value="' . esc_attr( $action ) . '">'
			. '<button type="submit" class="' . esc_attr( 'allow' === $action ? 'secondary' : 'primary' ) . '">' . esc_html( $label ) . '</button>'
			. '</form>';
	}

	/**
	 * The standalone page: own minimal HTML, not the theme.
	 *
	 * @since    20.0.0
	 * @param    int    $status  HTTP status.
	 * @param    string $heading Heading (plain text).
	 * @param    string $text    Sentence under the heading (plain text), may be empty.
	 * @param    string $form    Escaped form HTML, may be empty.
	 * @return   array status, headers and html.
	 */
	private static function render( $status, $heading, $text, $form = '' ) {
		$site = self::site_name();
		$lang = (string) get_bloginfo( 'language' );

		// Plain and readable on a phone; focus visible; text and buttons above 4.5:1 contrast.
		$css = 'body{margin:0;padding:24px 16px;background:#f6f7f7;color:#1d2327;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;font-size:17px;line-height:1.5}'
			. 'main{max-width:520px;margin:8vh auto 0;background:#fff;border:1px solid #c3c4c7;border-radius:8px;padding:24px}'
			. '.site{margin:0 0 8px;color:#50575e;font-size:15px}'
			. 'h1{font-size:22px;line-height:1.3;margin:0 0 12px}'
			. 'p{margin:0 0 20px}'
			. 'form{margin:0}'
			. 'button{font:inherit;font-size:16px;min-height:44px;padding:10px 18px;border-radius:6px;cursor:pointer;max-width:100%;white-space:normal}'
			. 'button.primary{background:#1d4ed8;border:2px solid #1d4ed8;color:#fff}'
			. 'button.secondary{background:#fff;border:2px solid #1d4ed8;color:#1d4ed8}'
			. 'button:focus-visible{outline:3px solid #111827;outline-offset:3px}';

		$html = '<!DOCTYPE html><html' . ( '' !== $lang ? ' lang="' . esc_attr( $lang ) . '"' : '' ) . '><head><meta charset="UTF-8">'
			. '<meta name="viewport" content="width=device-width, initial-scale=1">'
			. '<meta name="robots" content="noindex, nofollow">'
			. '<meta name="referrer" content="no-referrer">'
			. '<title>' . esc_html( $heading . ' - ' . $site ) . '</title>'
			. '<style>' . $css . '</style></head><body><main>'
			. '<p class="site">' . esc_html( $site ) . '</p>'
			. '<h1>' . esc_html( $heading ) . '</h1>'
			. ( '' !== $text ? '<p>' . esc_html( $text ) . '</p>' : '' )
			. $form
			. '</main></body></html>';

		return array(
			'status' => intval( $status ),
			'headers' => array(
				'Content-Type' => 'text/html; charset=UTF-8',
				'Cache-Control' => 'no-store, no-cache, must-revalidate, private, max-age=0',
				'X-Robots-Tag' => 'noindex, nofollow',
				// The URL holds the token: never send it to another site.
				'Referrer-Policy' => 'no-referrer',
				'X-Content-Type-Options' => 'nosniff',
				'X-Frame-Options' => 'DENY',
				'Content-Security-Policy' => "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
			),
			'html' => $html,
		);
	}
}

WPRM_Email_Collection_Blocks::init();
