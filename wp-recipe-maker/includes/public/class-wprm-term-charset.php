<?php
/**
 * Keep recipe terms working when the database cannot store some characters.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Keep recipe terms working when the database cannot store some characters.
 *
 * On utf8/utf8mb3 databases emoji cannot be stored, on latin1 non-Latin text cannot.
 * WordPress then fails to create the term, or stores "?" instead, which can make
 * different names match the same term. Characters that cannot be stored are saved
 * as numeric HTML entities instead. Term names already hold entities (like &amp;),
 * so they display as before.
 *
 * The encoding is decided before saving and runs for name lookups too, so a name
 * finds the same term it was saved as.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Term_Charset {

	/**
	 * Term meta that holds alternative names for a term.
	 *
	 * @since 20.0.0
	 * @var array
	 */
	const NAME_META_KEYS = array(
		'wprm_ingredient_plural',
		'wprm_ingredient_unit_plural',
		'wprm_ingredient_unit_system_1_singular',
		'wprm_ingredient_unit_system_1_plural',
		'wprm_ingredient_unit_system_2_singular',
		'wprm_ingredient_unit_system_2_plural',
		'wprm_term_label',
	);

	/**
	 * Terms that could not be saved, for each save that is collecting them.
	 *
	 * @since 20.0.0
	 * @var array
	 */
	private static $scopes = array();

	/**
	 * Stored names before an update, as hex, keyed by term ID.
	 *
	 * @since 20.0.0
	 * @var array
	 */
	private static $snapshots = array();

	/**
	 * Register actions and filters.
	 *
	 * @since 20.0.0
	 */
	public static function init() {
		// After the core sanitization (priority 30), which keeps numeric entities.
		add_filter( 'pre_term_name', array( __CLASS__, 'encode_name' ), 40, 2 );
		add_filter( 'pre_term_description', array( __CLASS__, 'encode_description' ), 40, 2 );

		add_filter( 'wp_insert_term_data', array( __CLASS__, 'insert_term_slug' ), 10, 3 );
		add_filter( 'wp_update_term_data', array( __CLASS__, 'update_term_slug' ), 10, 4 );

		add_action( 'created_term', array( __CLASS__, 'verify_created_term' ), 1, 4 );
		add_action( 'edit_terms', array( __CLASS__, 'snapshot_term' ), 10, 3 );
		add_action( 'edited_terms', array( __CLASS__, 'verify_edited_term' ), 1, 3 );

		foreach ( self::NAME_META_KEYS as $meta_key ) {
			add_filter( 'sanitize_term_meta_' . $meta_key, array( __CLASS__, 'encode_meta' ) );
		}
	}

	/**
	 * Whether a taxonomy belongs to WP Recipe Maker.
	 *
	 * @since 20.0.0
	 * @param mixed $taxonomy Taxonomy name.
	 * @return bool
	 */
	public static function is_recipe_taxonomy( $taxonomy ) {
		return is_string( $taxonomy ) && 0 === strpos( $taxonomy, 'wprm_' );
	}

	/**
	 * Term name as it gets stored on this site.
	 *
	 * Runs when saving terms and when looking them up by name.
	 *
	 * @since 20.0.0
	 * @param mixed  $name     Sanitized term name.
	 * @param string $taxonomy Taxonomy of the term.
	 * @return mixed
	 */
	public static function encode_name( $name, $taxonomy = '' ) {
		global $wpdb;

		if ( ! self::is_recipe_taxonomy( $taxonomy ) ) {
			return $name;
		}

		return WPRM_Db_Charset::encode_unstorable( $name, $wpdb->terms, 'name' );
	}

	/**
	 * Term description as it gets stored on this site.
	 *
	 * @since 20.0.0
	 * @param mixed  $description Sanitized term description.
	 * @param string $taxonomy    Taxonomy of the term.
	 * @return mixed
	 */
	public static function encode_description( $description, $taxonomy = '' ) {
		global $wpdb;

		if ( ! self::is_recipe_taxonomy( $taxonomy ) ) {
			return $description;
		}

		return WPRM_Db_Charset::encode_unstorable( $description, $wpdb->term_taxonomy, 'description' );
	}

	/**
	 * Term meta with an alternative name, as it gets stored on this site.
	 *
	 * Also used to look these names up again.
	 *
	 * @since 20.0.0
	 * @param mixed $value Meta value.
	 * @return mixed
	 */
	public static function encode_meta( $value ) {
		global $wpdb;
		return WPRM_Db_Charset::encode_unstorable( $value, $wpdb->termmeta, 'meta_value' );
	}

	/**
	 * Use the slug a database with full Unicode support would get for a new term.
	 *
	 * WordPress derives the slug from the stored name and removes entities, so
	 * "Chili &#x1f336;" would get "chili" instead of "chili-%f0%9f%8c%b6". That
	 * would also stop lookups by the original name from matching on slug.
	 *
	 * @since 20.0.0
	 * @param array  $data     Term data to insert.
	 * @param string $taxonomy Taxonomy slug.
	 * @param array  $args     Sanitized term arguments.
	 * @return array
	 */
	public static function insert_term_slug( $data, $taxonomy, $args ) {
		if ( ! self::is_recipe_taxonomy( $taxonomy ) || ! empty( $args['slug'] ) ) {
			return $data;
		}

		$slug = self::get_slug( $data['name'], (object) $args );
		if ( $slug ) {
			$data['slug'] = $slug;
		}

		return $data;
	}

	/**
	 * Use the slug a database with full Unicode support would get when a slug is reset.
	 *
	 * @since 20.0.0
	 * @param array  $data     Term data to update.
	 * @param int    $term_id  Term ID.
	 * @param string $taxonomy Taxonomy slug.
	 * @param array  $args     Sanitized term arguments.
	 * @return array
	 */
	public static function update_term_slug( $data, $term_id, $taxonomy, $args ) {
		if ( ! self::is_recipe_taxonomy( $taxonomy ) || ! isset( $args['slug'] ) || '' !== (string) $args['slug'] ) {
			return $data;
		}

		$slug = self::get_slug( $data['name'], (object) array_merge( $args, array( 'term_id' => $term_id ) ) );
		if ( $slug ) {
			$data['slug'] = $slug;
		}

		return $data;
	}

	/**
	 * Unique slug from the original characters of an encoded term name.
	 *
	 * @since 20.0.0
	 * @param string $name Stored term name.
	 * @param object $term Term with at least taxonomy and parent.
	 * @return string|false Slug, false when the name was not encoded.
	 */
	private static function get_slug( $name, $term ) {
		global $wpdb;

		$decoded = WPRM_Db_Charset::decode_non_ascii_entities( $name );
		if ( $decoded === $name ) {
			return false;
		}

		// Names typed with entities on a database that can store everything keep the default slug.
		if ( 'none' === WPRM_Db_Charset::get_mode( WPRM_Db_Charset::get_storage_charsets( $wpdb->terms, 'name' ) ) ) {
			return false;
		}

		$slug = sanitize_title( $decoded );
		return $slug ? wp_unique_term_slug( $slug, $term ) : false;
	}

	/**
	 * Make sure a new term name was stored exactly.
	 *
	 * @since 20.0.0
	 * @param int    $term_id  Term ID.
	 * @param int    $tt_id    Term taxonomy ID.
	 * @param string $taxonomy Taxonomy slug.
	 * @param array  $args     Sanitized term arguments.
	 */
	public static function verify_created_term( $term_id, $tt_id, $taxonomy, $args = array() ) {
		if ( self::is_recipe_taxonomy( $taxonomy ) && isset( $args['name'] ) ) {
			self::verify_name( $term_id, $taxonomy, wp_unslash( $args['name'] ) );
		}
	}

	/**
	 * Keep the stored name before an update, so a failed update can be undone.
	 *
	 * @since 20.0.0
	 * @param int    $term_id  Term ID.
	 * @param string $taxonomy Taxonomy slug.
	 * @param array  $args     Sanitized term arguments.
	 */
	public static function snapshot_term( $term_id, $taxonomy, $args = array() ) {
		global $wpdb;

		unset( self::$snapshots[ $term_id ] );

		if ( self::is_recipe_taxonomy( $taxonomy ) && isset( $args['name'] ) && self::needs_verification( wp_unslash( $args['name'] ) ) ) {
			$hex = $wpdb->get_var( $wpdb->prepare( "SELECT HEX( name ) FROM {$wpdb->terms} WHERE term_id = %d", $term_id ) );

			if ( is_string( $hex ) ) {
				self::$snapshots[ $term_id ] = $hex;
			}
		}
	}

	/**
	 * Make sure an updated term name was stored exactly.
	 *
	 * @since 20.0.0
	 * @param int    $term_id  Term ID.
	 * @param string $taxonomy Taxonomy slug.
	 * @param array  $args     Sanitized term arguments.
	 */
	public static function verify_edited_term( $term_id, $taxonomy, $args = array() ) {
		if ( self::is_recipe_taxonomy( $taxonomy ) && isset( $args['name'] ) ) {
			$snapshot = isset( self::$snapshots[ $term_id ] ) ? self::$snapshots[ $term_id ] : false;
			unset( self::$snapshots[ $term_id ] );

			self::verify_name( $term_id, $taxonomy, wp_unslash( $args['name'] ), $snapshot );
		}
	}

	/**
	 * Whether a name could have been altered by the database.
	 *
	 * @since 20.0.0
	 * @param string $name Name that was saved.
	 * @return bool
	 */
	private static function needs_verification( $name ) {
		global $wpdb;

		return is_string( $name )
			&& preg_match( '/[^\x00-\x7F]/', $name )
			&& 'none' !== WPRM_Db_Charset::get_mode( WPRM_Db_Charset::get_storage_charsets( $wpdb->terms, 'name' ) );
	}

	/**
	 * Check a stored name byte for byte, and store it as plain ASCII when it was altered.
	 *
	 * Reading the name in PHP is not enough: a narrower connection already alters the
	 * characters it reads. HEX() values are plain ASCII.
	 *
	 * @since 20.0.0
	 * @param int          $term_id  Term ID.
	 * @param string       $taxonomy Taxonomy slug.
	 * @param string       $name     Name that was saved.
	 * @param string|false $snapshot Stored name before an update, as hex.
	 * @return bool Whether the name is stored correctly.
	 */
	private static function verify_name( $term_id, $taxonomy, $name, $snapshot = false ) {
		global $wpdb;

		if ( ! self::needs_verification( $name ) || self::is_stored( $term_id, $name ) ) {
			return true;
		}

		// The charsets did not behave as expected. Entities for every non-ASCII character fit in any charset.
		$ascii = WPRM_Db_Charset::encode_non_ascii( $name );
		if ( $ascii !== $name ) {
			$wpdb->update( $wpdb->terms, array( 'name' => $ascii ), array( 'term_id' => $term_id ) );
			clean_term_cache( $term_id, $taxonomy );

			if ( self::is_stored( $term_id, $ascii ) ) {
				return true;
			}
		}

		if ( false !== $snapshot ) {
			$wpdb->query( $wpdb->prepare( "UPDATE {$wpdb->terms} SET name = UNHEX( %s ) WHERE term_id = %d", $snapshot, $term_id ) );
			clean_term_cache( $term_id, $taxonomy );
		}

		self::record_failure( $taxonomy, $name );
		return false;
	}

	/**
	 * Whether a term name is stored with exactly these characters.
	 *
	 * @since 20.0.0
	 * @param int    $term_id Term ID.
	 * @param string $name    Expected name.
	 * @return bool
	 */
	private static function is_stored( $term_id, $name ) {
		global $wpdb;

		// Compare column bytes, not a Unicode interpretation of them. Legacy latin1
		// connections can store UTF-8 bytes as latin1 and return the original PHP bytes.
		$expected = "X'" . bin2hex( $name ) . "'";
		$charsets = WPRM_Db_Charset::get_storage_charsets( $wpdb->terms, 'name', false );
		foreach ( $charsets as $charset ) {
			$expected = "CONVERT( $expected USING $charset )";
		}
		// Also reverse the conversions: matching a lossy expected value such as "?"
		// is not proof of a successful save, even when the initial probe said it fits.
		$roundtrip = 'name';
		foreach ( array_reverse( $charsets ) as $charset ) {
			$roundtrip = "CONVERT( $roundtrip USING $charset )";
		}
		$matches = $wpdb->get_var( $wpdb->prepare( "SELECT HEX( name ) = HEX( $expected ) AND HEX( $roundtrip ) = %s FROM {$wpdb->terms} WHERE term_id = %d", strtoupper( bin2hex( $name ) ), $term_id ) );
		return '1' === (string) $matches;
	}

	/**
	 * Start collecting the terms that can't be saved, for a save that reports them.
	 *
	 * Always pair with stop_collecting(), in a finally block. Collecting can be nested:
	 * a failure is reported to every save that is collecting.
	 *
	 * @since 20.0.0
	 */
	public static function start_collecting() {
		self::$scopes[] = array();
	}

	/**
	 * Stop collecting, and get the terms that could not be saved since start_collecting().
	 *
	 * @since 20.0.0
	 * @return array Messages, one per term.
	 */
	public static function stop_collecting() {
		$failures = array_pop( self::$scopes );
		return is_array( $failures ) ? $failures : array();
	}

	/**
	 * Remember a term that could not be saved, for the saves that report them.
	 *
	 * @since 20.0.0
	 * @param string        $taxonomy Taxonomy slug.
	 * @param string        $name     Term name.
	 * @param WP_Error|null $error    Error returned while saving, if any.
	 */
	public static function record_failure( $taxonomy, $name, $error = null ) {
		global $wpdb;

		if ( ! self::$scopes ) {
			return;
		}

		$taxonomy_object = get_taxonomy( $taxonomy );
		$label = $taxonomy_object && isset( $taxonomy_object->labels->singular_name ) ? $taxonomy_object->labels->singular_name : $taxonomy;
		$name = html_entity_decode( (string) $name, ENT_QUOTES | ENT_HTML5, 'UTF-8' );

		/* translators: %1$s: taxonomy name, like Course. %2$s: term name. */
		$message = sprintf( __( '%1$s "%2$s" could not be saved.', 'wp-recipe-maker' ), $label, $name );

		if ( preg_match( '/[^\x00-\x7F]/', $name ) && 'none' !== WPRM_Db_Charset::get_mode( WPRM_Db_Charset::get_storage_charsets( $wpdb->terms, 'name' ) ) ) {
			$message .= ' ' . __( 'The database cannot store some of its characters. Converting the database to utf8mb4 solves this.', 'wp-recipe-maker' );
		} elseif ( is_wp_error( $error ) && $error->get_error_message() ) {
			$message .= ' ' . wp_strip_all_tags( $error->get_error_message() );
		}

		foreach ( self::$scopes as $index => $failures ) {
			if ( ! in_array( $message, $failures, true ) ) {
				self::$scopes[ $index ][] = $message;
			}
		}
	}
}

WPRM_Term_Charset::init();
