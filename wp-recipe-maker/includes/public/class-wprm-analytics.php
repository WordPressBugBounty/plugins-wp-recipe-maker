<?php
/**
 * Responsible for the recipe analytics.
 *
 * @link       https://bootstrapped.ventures
 * @since      6.5.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Responsible for the recipe analytics.
 *
 * @since      6.5.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Analytics {
	/**
	 * Name of the visitor cookie.
	 *
	 * @since    10.9.2
	 */
	const VISITOR_COOKIE = 'wprm_analytics_visitor';

	/**
	 * Default visitor cookie lifetime in seconds (90 days).
	 *
	 * @since    10.9.2
	 */
	const COOKIE_LIFETIME_DEFAULT = 7776000;

	/**
	 * Maximum visitor cookie lifetime in seconds (400 days, the browser limit).
	 *
	 * @since    10.9.2
	 */
	const COOKIE_LIFETIME_MAX = 34560000;

	/**
	 * Option with the end of the one-time retention grace period, see get_retention_grace_until().
	 *
	 * @since    20.0.0
	 */
	const RETENTION_GRACE_OPTION = 'wprm_analytics_retention_grace_until';

	/**
	 * Request cache for per-recipe action counts.
	 *
	 * @since    10.8.0
	 * @access   private
	 * @var      array $action_count_cache Cached action counts for the current request.
	 */
	private static $action_count_cache = array();

	/**
	 * Register actions and filters.
	 *
	 * @since    6.7.0
	 */
	public static function init() {
		add_action( 'wprm_daily_cron', array( __CLASS__, 'remove_old_actions' ) );
		add_filter( 'wprm_admin_notices', array( __CLASS__, 'retention_grace_notice' ) );

		// WP Consent API loads its functions on plugins_loaded, so register on init.
		add_action( 'init', array( __CLASS__, 'register_cookie_info' ) );
	}

	/**
	 * Whether the WP Consent API plugin is active on this site.
	 *
	 * @since    20.0.0
	 * @return   bool
	 */
	public static function consent_api_active() {
		return function_exists( 'wp_has_consent' );
	}

	/**
	 * Cookie prefix WP Consent API uses for its category cookies.
	 *
	 * Preserves an explicitly empty prefix so "_statistics" stays readable.
	 *
	 * @since    20.0.0
	 * @return   string Prefix, "wp_consent" by default.
	 */
	public static function get_consent_cookie_prefix() {
		if ( class_exists( 'WP_Consent_API' ) && isset( WP_Consent_API::$config ) && is_object( WP_Consent_API::$config ) && method_exists( WP_Consent_API::$config, 'consent_cookie_prefix' ) ) {
			$prefix = WP_Consent_API::$config->consent_cookie_prefix();
			return is_string( $prefix ) ? $prefix : 'wp_consent';
		}

		if ( self::consent_api_active() ) {
			$prefix = apply_filters( 'wp_consent_cookie_prefix', 'wp_consent' );
			return is_string( $prefix ) ? $prefix : 'wp_consent';
		}

		return 'wp_consent';
	}

	/**
	 * Read the raw WP Consent API statistics cookie value using literal cookie-name matching.
	 *
	 * Prefers the raw Cookie header when present so prefixes containing whitespace, dots,
	 * or brackets are not lost to PHP's $_COOKIE key normalization.
	 *
	 * @since    20.0.0
	 * @param    string $cookie_name Full consent cookie name.
	 * @return   string|false|null Raw cookie value when present, false when absent, or null when unreadable.
	 */
	private static function read_statistics_consent_cookie( $cookie_name ) {
		if ( preg_match( '/[;=]/', $cookie_name ) ) {
			return null;
		}

		$has_http_cookie = isset( $_SERVER['HTTP_COOKIE'] ) && is_string( $_SERVER['HTTP_COOKIE'] ) && '' !== $_SERVER['HTTP_COOKIE'];

		if ( $has_http_cookie ) {
			$pairs = explode( ';', $_SERVER['HTTP_COOKIE'] );
			foreach ( $pairs as $pair ) {
				$pos = strpos( $pair, '=' );
				if ( false === $pos ) {
					continue;
				}

				$name = trim( substr( $pair, 0, $pos ) );
				if ( $name === $cookie_name ) {
					return trim( substr( $pair, $pos + 1 ) );
				}
			}

			// Raw Cookie header is authoritative when present; do not fall back to PHP-normalized $_COOKIE keys.
			return false;
		}

		if ( array_key_exists( $cookie_name, $_COOKIE ) ) {
			return is_string( $_COOKIE[ $cookie_name ] ) ? wp_unslash( $_COOKIE[ $cookie_name ] ) : null;
		}

		// PHP rewrites whitespace, dots and '[' in cookie names to '_' when populating $_COOKIE.
		// If cookies were received without HTTP_COOKIE, we cannot reliably verify a name containing them.
		if ( ! empty( $_COOKIE ) && preg_match( '/[\s.\[]/', $cookie_name ) ) {
			return null;
		}

		return false;
	}

	/**
	 * Whether the current request has consent for local analytics ("statistics").
	 *
	 * Without WP Consent API nothing changes. With it, explicit "deny" cookies are
	 * always honored (even when PHP has no consent type or normalizes the cookie name),
	 * and a dynamic wait hook (wp_consent_api_waitfor_consent_hook) requires an exact
	 * "allow" cookie rather than trusting a PHP fallback type. See docs/analytics/visitor-cookie.md.
	 *
	 * @since    20.0.0
	 * @return   bool
	 */
	public static function has_statistics_consent() {
		if ( ! self::consent_api_active() ) {
			return true;
		}

		$cookie_name = self::get_consent_cookie_prefix() . '_statistics';
		$cookie = self::read_statistics_consent_cookie( $cookie_name );

		if ( null === $cookie ) {
			return false;
		}

		if ( 'deny' === $cookie ) {
			return false;
		}

		$wait_for_consent = (bool) apply_filters( 'wp_consent_api_waitfor_consent_hook', false );

		// When the consent type is resolved dynamically in the browser (e.g., geo-IP),
		// do not trust a PHP default/fallback opt-out type before an explicit "allow" cookie exists.
		if ( $wait_for_consent && 'allow' !== $cookie ) {
			return false;
		}

		$consent_type = function_exists( 'wp_get_consent_type' ) ? wp_get_consent_type() : '';

		if ( $consent_type ) {
			// Require a literal cookie match so PHP's $_COOKIE key normalization (e.g. wp.consent_statistics)
			// or URL decoding (e.g. %61llow) cannot turn a cookie the browser rejects into a grant.
			// A present-but-empty cookie ('' !== false) is rejected in optout mode, matching upstream PHP.
			if ( false !== strpos( $consent_type, 'optout' ) ) {
				if ( false !== $cookie && 'allow' !== $cookie ) {
					return false;
				}
			} elseif ( 'allow' !== $cookie ) {
				return false;
			}

			// Upstream wp_has_consent() reads $_COOKIE[ $cookie_name ], which misses names PHP normalizes.
			if ( preg_match( '/[\s.\[]/', $cookie_name ) ) {
				return (bool) apply_filters( 'wp_has_consent', true, 'statistics', null );
			}
		}

		return (bool) wp_has_consent( 'statistics' );
	}

	/**
	 * Describe the visitor cookie to WP Consent API, for cookie policies and banners.
	 *
	 * @since    20.0.0
	 */
	public static function register_cookie_info() {
		if ( ! function_exists( 'wp_add_cookie_info' ) || ! WPRM_Settings::get( 'analytics_enabled' ) ) {
			return;
		}

		$lifetime = self::get_cookie_lifetime();
		$expires = self::format_cookie_lifetime( $lifetime );

		wp_add_cookie_info(
			self::VISITOR_COOKIE,
			'WP Recipe Maker',
			'statistics',
			$expires,
			__( 'Count unique visitors for recipe analytics.', 'wp-recipe-maker' ),
			__( 'Random visitor ID. Analytics actions are stored with the IP address, user agent, and WordPress user ID when logged in.', 'wp-recipe-maker' ),
			false,
			false,
			'HTTP'
		);
	}

	/**
	 * Format a cookie lifetime in seconds as a human-readable duration.
	 *
	 * @since    20.0.0
	 * @param    int $lifetime Lifetime in seconds.
	 * @return   string
	 */
	public static function format_cookie_lifetime( $lifetime ) {
		if ( 0 === $lifetime % 86400 ) {
			$days = (int) ( $lifetime / 86400 );
			/* translators: %d: number of days. */
			return sprintf( _n( '%d day', '%d days', $days, 'wp-recipe-maker' ), $days );
		}

		if ( 0 === $lifetime % 3600 ) {
			$hours = (int) ( $lifetime / 3600 );
			/* translators: %d: number of hours. */
			return sprintf( _n( '%d hour', '%d hours', $hours, 'wp-recipe-maker' ), $hours );
		}

		if ( 0 === $lifetime % 60 ) {
			$minutes = (int) ( $lifetime / 60 );
			/* translators: %d: number of minutes. */
			return sprintf( _n( '%d minute', '%d minutes', $minutes, 'wp-recipe-maker' ), $minutes );
		}

		if ( $lifetime < 60 ) {
			/* translators: %d: number of seconds. */
			return sprintf( _n( '%d second', '%d seconds', $lifetime, 'wp-recipe-maker' ), $lifetime );
		}

		return human_time_diff( 0, $lifetime );
	}

	
	/**
	 * Returns an array of available action types for recipe analytics.
	*
	* @since	9.8.0
	* @return	array Array of action types.
	*/
	public static function get_types() {
		$types = array(
			'print' => __( 'Print', 'wp-recipe-maker' ),

			'equipment-link' => __( 'Equipment Link', 'wp-recipe-maker' ),
			'ingredient-link' => __( 'Ingredient Link', 'wp-recipe-maker' ),
			'instruction-link' => __( 'Instruction Link', 'wp-recipe-maker' ),

			'adjust-servings' => __( 'Adjust Servings', 'wp-recipe-maker' ),
			'unit-conversion' => __( 'Unit Conversion', 'wp-recipe-maker' ),

			'comment' => __( 'Comment', 'wp-recipe-maker' ),
			'user-rating' => __( 'User Rating', 'wp-recipe-maker' ),

			'jump-to-recipe' => __( 'Jump to Recipe', 'wp-recipe-maker' ),
			'jump-to-video' => __( 'Jump to Video', 'wp-recipe-maker' ),

			'pin-button' => __( 'Pin Button', 'wp-recipe-maker' ),
			'facebook-share-button' => __( 'Facebook Share', 'wp-recipe-maker' ),
			'messenger-share-button' => __( 'Messenger Share', 'wp-recipe-maker' ),
			'twitter-share-button' => __( 'Twitter Share', 'wp-recipe-maker' ),
			'bluesky-share-button' => __( 'Bluesky Share', 'wp-recipe-maker' ),
			'mastodon-share-button' => __( 'Mastodon Share', 'wp-recipe-maker' ),
			'tumblr-share-button' => __( 'Tumblr Share', 'wp-recipe-maker' ),
			'text-share-button' => __( 'Text Share', 'wp-recipe-maker' ),
			'whatsapp-share-button' => __( 'WhatsApp Share', 'wp-recipe-maker' ),
			'email-share-button' => __( 'Email Share', 'wp-recipe-maker' ),
			'google-preferred-sources-button' => __( 'Google Preferred Sources Button', 'wp-recipe-maker' ),

			'favorite-button' => __( 'Favorite Button', 'wp-recipe-maker' ),
			'add-to-collections-button' => __( 'Add to Recipe Collections', 'wp-recipe-maker' ),
			'add-to-shopping-list-button' => __( 'Add to Quick Access Shopping List', 'wp-recipe-maker' ),
			'cook-mode-button' => __( 'Cook Mode', 'wp-recipe-maker' ),
			'product-add-to-cart' => __( 'Product Add to Cart', 'wp-recipe-maker' ),
			'add-products-to-cart' => __( 'Add Products to Cart', 'wp-recipe-maker' ),
		);

		return apply_filters( 'wprm_analytics_types', $types );
	}

	/**
	 * Get the number of actions of a specific type for a single recipe.
	 *
	 * This is the supported public accessor for displaying recipe analytics.
	 * Counts only include data still present according to the analytics retention
	 * setting.
	 *
	 * @since    10.8.0
	 * @param    int    $recipe_id Recipe to get the count for.
	 * @param    string $type Action type to count.
	 * @param    array  $args Optional count arguments. Supports "start" and "unique".
	 * @return   int Number of matching actions.
	 */
	public static function get_action_count_for_recipe( $recipe_id, $type, $args = array() ) {
		$recipe_id = intval( $recipe_id );
		$type = sanitize_key( $type );
		$types = self::get_types();

		if ( ! $recipe_id || ! array_key_exists( $type, $types ) ) {
			return 0;
		}

		$args = wp_parse_args( $args, array(
			'start' => false,
			'unique' => false,
		) );

		$start = false === $args['start'] ? false : (string) $args['start'];
		$unique = (bool) $args['unique'];
		$cache_key = implode( '|', array( $recipe_id, $type, false === $start ? '' : $start, $unique ? '1' : '0' ) );

		if ( ! array_key_exists( $cache_key, self::$action_count_cache ) ) {
			self::$action_count_cache[ $cache_key ] = WPRM_Analytics_Database::get_action_count_for_recipe( $recipe_id, $type, $start, $unique );
		}

		return self::$action_count_cache[ $cache_key ];
	}

	/**
	 * Register a specific action.
	 *
	 * @since    6.5.0
	 * @param    int $recipe_id Recipe to register the action for.
	 * @param    int $post_id 	Post to register the action for.
	 * @param    string $type 	Type of action to register.
	 * @param    mixed $meta 	Meta for the action.
	 * @param    string $uid 	Visitor UID.
	 */
	public static function register_action( $recipe_id, $post_id, $type, $meta = array(), $uid = '' ) {
		if ( WPRM_Settings::get( 'analytics_enabled' ) ) {
			// Respect "Do Not Track" request.
			if ( isset( $_SERVER['HTTP_DNT'] ) && 1 == $_SERVER['HTTP_DNT'] ) {
				return;
			}

			// Respect WP Consent API "statistics" consent, before any visitor data or cookie is touched.
			// Callers (ratings, comments) keep working: only the analytics row is skipped.
			if ( ! self::has_statistics_consent() ) {
				return;
			}

			// Check if this action is excluded from being tracked.
			$exclude_actions = WPRM_Settings::get( 'analytics_exclude_actions' );
			$exclude_actions = preg_split( "/\r\n|\n|\r/", $exclude_actions );

			if ( in_array( $type, $exclude_actions ) ) {
				return;
			}

			// Add/sanitize meta.
			$sanitized_meta = array();

			switch ( $type ) {
				case 'print':
					$sanitized_meta['location'] = isset( $meta['location'] ) ? sanitize_key( $meta['location'] ) : 'unknown';
					break;
				case 'equipment-link':
					$sanitized_meta['type'] = isset( $meta['type'] ) ? sanitize_key( $meta['type'] ) : 'unknown';
				case 'ingredient-link':
					$sanitized_meta['name'] = isset( $meta['name'] ) ? sanitize_text_field( $meta['name'] ) : 'unknown';
				case 'instruction-link':
					$sanitized_meta['url'] = self::sanitize_link_url( isset( $meta['url'] ) ? $meta['url'] : '' );
					break;
				case 'adjust-servings':
				case 'unit-conversion':
					$sanitized_meta['type'] = isset( $meta['type'] ) ? sanitize_key( $meta['type'] ) : 'unknown';
					break;
				case 'comment':
					$sanitized_meta['comment_id'] = isset( $meta['comment_id'] ) ? intval( $meta['comment_id'] ) : 'unknown';
				case 'user-rating':
					$sanitized_meta['rating'] = isset( $meta['rating'] ) ? intval( $meta['rating'] ) : 'unknown';
					break;
				case 'generate-shopping-list':
					$sanitized_meta['collection'] = isset( $meta['collection'] ) ? sanitize_text_field( $meta['collection'] ) : 'unknown';
					break;
				case 'favorite-button':
					$action = isset( $meta['action'] ) ? sanitize_key( $meta['action'] ) : 'unknown';
					$sanitized_meta['action'] = in_array( $action, array( 'add', 'remove' ), true ) ? $action : 'unknown';
					break;
				case 'google-preferred-sources-button':
					$mode = isset( $meta['mode'] ) ? sanitize_key( $meta['mode'] ) : 'unknown';
					$sanitized_meta['mode'] = in_array( $mode, array( 'official', 'custom' ), true ) ? $mode : 'unknown';
					break;
				case 'product-add-to-cart':
					$item_type = isset( $meta['item_type'] ) ? sanitize_key( $meta['item_type'] ) : 'unknown';
					$item_type = in_array( $item_type, array( 'ingredient', 'equipment' ), true ) ? $item_type : 'unknown';

					$sanitized_meta['product_id'] = isset( $meta['product_id'] ) ? intval( $meta['product_id'] ) : 0;
					$sanitized_meta['product_name'] = isset( $meta['product_name'] ) ? sanitize_text_field( $meta['product_name'] ) : 'unknown';
					$sanitized_meta['item_type'] = $item_type;
					$sanitized_meta['item_name'] = isset( $meta['item_name'] ) ? sanitize_text_field( $meta['item_name'] ) : 'unknown';
					$sanitized_meta['quantity'] = isset( $meta['quantity'] ) ? max( 1, intval( $meta['quantity'] ) ) : 1;

					if ( isset( $meta['variation_id'] ) && intval( $meta['variation_id'] ) ) {
						$sanitized_meta['variation_id'] = intval( $meta['variation_id'] );
					}
					break;
			}

			$visitor = self::get_visitor();

			// Should exclude this IP? Checked before the visitor ID so excluded requests never get a cookie.
			if ( isset( $visitor['ip'] ) && self::should_exclude_ip( $visitor['ip'] ) ) {
				return;
			}

			// Visitor UID.
			$uid = self::sanitize_visitor_id( $uid );
			$visitor_id = $uid ? $uid : self::get_visitor_id();

			// Construct and register action.
			$action = array(
				'recipe_id' => $recipe_id,
				'post_id' => $post_id,
				'type' => $type,
				'meta' => $sanitized_meta,
				'visitor_id' => $visitor_id,
				'visitor' => $visitor,
			);

			WPRM_Analytics_Database::add( $action );
		}
	}

	/**
	 * Sanitize a client-supplied link URL for storage in action meta.
	 * Only bounded absolute http(s) URLs are kept; the scheme check stops
	 * esc_url_raw from prefixing http:// to arbitrary text.
	 *
	 * @since    10.9.0
	 * @param    mixed $url URL sent by the browser.
	 * @return   string Sanitized URL or 'unknown'.
	 */
	public static function sanitize_link_url( $url ) {
		$url = is_string( $url ) ? trim( $url ) : '';
		$url = preg_match( '#^https?://#i', $url ) ? esc_url_raw( $url, array( 'http', 'https' ) ) : '';

		return $url && strlen( $url ) <= 2048 ? $url : 'unknown';
	}

	/**
	 * Get visitor ID for a server-side analytics action.
	 *
	 * Reads the bounded visitor cookie and only writes it when a new identifier
	 * is issued or a legacy cookie is adopted. Valid cookies are never renewed.
	 * See docs/analytics/visitor-cookie.md for the full lifecycle.
	 *
	 * @since    6.5.0
	 * @return   string Visitor ID.
	 */
	public static function get_visitor_id() {
		$raw = isset( $_COOKIE[ self::VISITOR_COOKIE ] ) && is_string( $_COOKIE[ self::VISITOR_COOKIE ] ) ? wp_unslash( $_COOKIE[ self::VISITOR_COOKIE ] ) : '';
		$lifetime = self::get_cookie_lifetime();
		$state = self::resolve_visitor_cookie( $raw, time(), $lifetime );

		if ( $state['write'] ) {
			self::write_visitor_cookie( $state['id'], $state['issued_at'], $lifetime );
		}

		return $state['id'];
	}

	/**
	 * Issue a new visitor ID and store it in the bounded visitor cookie.
	 *
	 * @since    6.5.0
	 * @return   string Visitor ID.
	 */
	public static function set_visitor_id() {
		$visitor_id = self::generate_visitor_id();
		self::write_visitor_cookie( $visitor_id, time(), self::get_cookie_lifetime() );

		return $visitor_id;
	}

	/**
	 * Get the effective visitor cookie lifetime in seconds.
	 *
	 * The same value is passed to the frontend so PHP and JS agree.
	 *
	 * @since    10.9.2
	 * @return   int Lifetime in seconds.
	 */
	public static function get_cookie_lifetime() {
		/**
		 * Filter the lifetime of the wprm_analytics_visitor cookie.
		 *
		 * Duration in seconds, counted from when a visitor ID is issued. The
		 * lifetime is not rolling: later analytics actions do not extend it.
		 * Invalid, non-finite or non-positive values fall back to the default and
		 * values above 400 days are capped at 400 days.
		 *
		 * Example: add_filter( 'wprm_analytics_cookie_lifetime', function() { return 30 * DAY_IN_SECONDS; } );
		 *
		 * @since 10.9.2
		 * @param int $lifetime Lifetime in seconds. Default 90 days.
		 */
		$lifetime = apply_filters( 'wprm_analytics_cookie_lifetime', self::COOKIE_LIFETIME_DEFAULT );

		return self::normalize_cookie_lifetime( $lifetime );
	}

	/**
	 * Validate a cookie lifetime value.
	 * Must stay in sync with normalizeAnalyticsCookieLifetime() in analytics.js.
	 *
	 * @since    10.9.2
	 * @param    mixed $lifetime Lifetime in seconds.
	 * @return   int Valid lifetime in seconds.
	 */
	public static function normalize_cookie_lifetime( $lifetime ) {
		if ( is_int( $lifetime ) || is_float( $lifetime ) ) {
			$value = (float) $lifetime;
		} elseif ( is_string( $lifetime ) && preg_match( '/^\d+(\.\d+)?$/', trim( $lifetime ) ) ) {
			$value = (float) trim( $lifetime );
		} else {
			return self::COOKIE_LIFETIME_DEFAULT;
		}

		if ( ! is_finite( $value ) || $value < 1 ) {
			return self::COOKIE_LIFETIME_DEFAULT;
		}

		return (int) min( floor( $value ), self::COOKIE_LIFETIME_MAX );
	}

	/**
	 * Interpret a raw visitor cookie value.
	 * Must stay in sync with resolveAnalyticsVisitorCookie() in analytics.js.
	 *
	 * Statuses: "valid" (bounded cookie still within its lifetime, no write),
	 * "legacy" (unversioned cookie from before bounded lifetimes, keeps its ID
	 * but gets a bounded cookie once), "expired", "invalid" and "missing" (a new
	 * ID gets issued).
	 *
	 * @since    10.9.2
	 * @param    string   $raw Raw (unslashed, URL-decoded) cookie value.
	 * @param    int      $now Current Unix timestamp.
	 * @param    int      $lifetime Effective lifetime in seconds.
	 * @param    callable $generate Optional ID generator, used for new IDs.
	 * @return   array    Keys: id, issued_at, status, write.
	 */
	public static function resolve_visitor_cookie( $raw, $now, $lifetime, $generate = null ) {
		$raw = is_string( $raw ) ? $raw : '';
		$status = '' === $raw ? 'missing' : 'invalid';

		if ( preg_match( '/^v1\.(\d{1,12})\.([a-z0-9_-]{1,64})$/', $raw, $match ) ) {
			$issued_at = intval( $match[1] );

			// Future timestamps are tolerated up to one lifetime to absorb client clock skew.
			if ( 0 < $issued_at && $issued_at <= $now + $lifetime ) {
				if ( $issued_at + $lifetime > $now ) {
					return array( 'id' => $match[2], 'issued_at' => $issued_at, 'status' => 'valid', 'write' => false );
				}
				$status = 'expired';
			}
		} elseif ( 'missing' !== $status && 0 !== strpos( $raw, 'v1.' ) ) {
			// Legacy cookies stored the bare ID. Keep the ID as previously recorded (sanitize_key) so unique counts stay continuous.
			$legacy_id = preg_replace( '/[^a-z0-9_\-]/', '', strtolower( $raw ) );

			if ( '' !== $legacy_id && strlen( $legacy_id ) <= 64 ) {
				return array( 'id' => $legacy_id, 'issued_at' => $now, 'status' => 'legacy', 'write' => true );
			}
		}

		$id = $generate ? call_user_func( $generate ) : self::generate_visitor_id();
		return array( 'id' => $id, 'issued_at' => $now, 'status' => $status, 'write' => true );
	}

	/**
	 * Format the bounded visitor cookie value.
	 *
	 * @since    10.9.2
	 * @param    string $visitor_id Visitor ID.
	 * @param    int    $issued_at Unix timestamp the ID was issued or adopted.
	 * @return   string Cookie value.
	 */
	public static function format_visitor_cookie( $visitor_id, $issued_at ) {
		return 'v1.' . intval( $issued_at ) . '.' . $visitor_id;
	}

	/**
	 * Sanitize a visitor ID received from the frontend.
	 * Accepts the bare ID or a full bounded cookie value (from a stale cached script).
	 *
	 * @since    10.9.2
	 * @param    mixed $uid Visitor ID.
	 * @return   string Sanitized visitor ID.
	 */
	public static function sanitize_visitor_id( $uid ) {
		$uid = is_string( $uid ) ? $uid : '';

		if ( preg_match( '/^v1\.\d{1,12}\.([a-z0-9_-]{1,64})$/', $uid, $match ) ) {
			return $match[1];
		}

		return sanitize_key( $uid );
	}

	/**
	 * Generate a new visitor ID.
	 *
	 * @since    10.9.2
	 * @return   string Visitor ID.
	 */
	private static function generate_visitor_id() {
		return sanitize_key( uniqid( '', true ) );
	}

	/**
	 * Write the visitor cookie for the current request and response.
	 *
	 * @since    10.9.2
	 * @param    string $visitor_id Visitor ID.
	 * @param    int    $issued_at Unix timestamp the ID was issued or adopted.
	 * @param    int    $lifetime Effective lifetime in seconds.
	 */
	private static function write_visitor_cookie( $visitor_id, $issued_at, $lifetime ) {
		$value = self::format_visitor_cookie( $visitor_id, $issued_at );
		$expires = $issued_at + $lifetime;

		// Prevent repeated writes when multiple actions are registered in the same request.
		$_COOKIE[ self::VISITOR_COOKIE ] = $value;

		if ( headers_sent() ) {
			return;
		}

		$options = self::get_visitor_cookie_options( $expires );

		if ( PHP_VERSION_ID >= 70300 ) {
			setcookie( self::VISITOR_COOKIE, $value, $options );
		} else {
			setcookie( self::VISITOR_COOKIE, $value, $options['expires'], $options['path'] . '; samesite=' . $options['samesite'], '', $options['secure'], $options['httponly'] );
		}
	}

	/**
	 * Cookie attributes for the visitor cookie, matching setAnalyticsVisitorCookie() in analytics.js.
	 * Host-only, not HttpOnly because the frontend analytics script reads the same cookie.
	 *
	 * @since    10.9.2
	 * @param    int $expires Unix timestamp the cookie expires.
	 * @return   array setcookie() options.
	 */
	private static function get_visitor_cookie_options( $expires ) {
		return array(
			'expires' => $expires,
			'path' => '/',
			'secure' => is_ssl(),
			'httponly' => false,
			'samesite' => 'Lax',
		);
	}

	/**
	 * Get visitor information.
	 *
	 * @since    6.5.0
	 */
	public static function get_visitor() {
		$visitor = array(
			'ip' => self::get_user_ip(),
		);

		if ( isset( $_SERVER['HTTP_USER_AGENT'] ) ) {
			$visitor['user_agent'] = sanitize_text_field( wp_unslash( $_SERVER['HTTP_USER_AGENT'] ) );
		}

		return $visitor;
	}

	/**
	 * Get the IP address of the current user.
	 * Source: http://stackoverflow.com/questions/6717926/function-to-get-user-ip-address
	 *
	 * @since    6.5.0
	 */
	public static function get_user_ip() {
		foreach ( array( 'REMOTE_ADDR', 'HTTP_CLIENT_IP', 'HTTP_X_FORWARDED_FOR', 'HTTP_X_FORWARDED', 'HTTP_X_CLUSTER_CLIENT_IP', 'HTTP_FORWARDED_FOR', 'HTTP_FORWARDED' ) as $key ) {
			if ( array_key_exists( $key, $_SERVER ) === true ) {
				$server_value = sanitize_text_field( wp_unslash( $_SERVER[ $key ] ) );
				foreach ( array_map( 'trim', explode( ',', $server_value ) ) as $ip ) {
					if ( filter_var( $ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE ) !== false ) {
						return $ip;
					}
				}
			}
		}
		return 'unknown';
	}

	/**
	 * Check if a specific IP address should be excluded.
	 *
	 * @since    7.1.0
	 * @param    string $ip IP address to check.
	 */
	public static function should_exclude_ip( $ip ) {
		// IP addresses to exclude.
		$exclude_ips_raw = WPRM_Settings::get( 'analytics_exclude_ips' );
		$exclude_ips_raw = preg_split( "/\r\n|\n|\r/", $exclude_ips_raw );

		$exclude_ips = array();
		$exclude_ip_ranges = array();

		foreach ( $exclude_ips_raw as $exclude_ip ) {
			if ( strpos( $exclude_ip, '-' ) ) {
				$range_ips = explode( '-', $exclude_ip );

				if ( 2 === count( $range_ips ) ) {
					$from = ip2long( trim( $range_ips[0] ) );
					$to = ip2long( trim( $range_ips[1] ) );

					if ( $from && $to && $from <= $to ) {
						$exclude_ip_ranges[] = array(
							'from' => $from,
							'to' => $to,
						);
					}
				}
			} else {
				$exclude_ips[] = trim( $exclude_ip );
			}
		}

		// Check if should be excluded.
		if ( in_array( $ip, $exclude_ips ) ) {
			return true;
		} else {
			$ip_long = ip2long( $ip );

			if ( $ip_long ) {
				foreach ( $exclude_ip_ranges as $range ) {
					if ( $ip_long >= $range['from'] && $ip_long <= $range['to'] ) {
						return true;
					}
				}
			}
		}

		return false;
	}

	/**
	 * Get optional meta that was set in the frontend.
	 *
	 * @since    6.5.0
	 */
	public static function get_frontend_meta() {
		$cookie = isset( $_COOKIE[ 'wprm_analytics_meta' ] ) ? sanitize_text_field( wp_unslash( $_COOKIE[ 'wprm_analytics_meta' ] ) ) : false;

		if ( $cookie ) {
			$decoded = json_decode( stripslashes( $cookie ), true );

			if ( $decoded ) {
				return $decoded;
			}
		}

		return array();
	}

	/**
	 * Remove old actions.
	 *
	 * @since    7.4.0
	 */
	public static function remove_old_actions() {
		// Turning off collection does not change the retention period for existing records.
		// Checks the grace period first: the first cleanup after the update decides it.
		$grace = self::retention_grace_active();
		$days = self::get_retention_days();
		if ( $days && ! $grace ) {
			WPRM_Analytics_Database::purge( $days );
		}
	}

	/**
	 * When the cleanup of a site that kept old records with tracking off may start.
	 *
	 * Before 20.0.0, turning off tracking paused the cleanup. Decided once, at the first
	 * cleanup or plugin admin page after the update: a site that has tracking off and records
	 * past its retention period gets a grace period to change Days to Keep first. Zero otherwise.
	 *
	 * @since 20.0.0
	 * @return int Unix timestamp, or zero for no grace period.
	 */
	public static function get_retention_grace_until() {
		$until = get_option( self::RETENTION_GRACE_OPTION, false );

		if ( false === $until ) {
			$days = self::get_retention_days();
			$until = 0;
			if ( ! WPRM_Settings::get( 'analytics_enabled' ) && $days && WPRM_Analytics_Database::has_actions_to_purge( $days ) ) {
				// Keep local time and clamp to the last day of a shorter month.
				$now = current_datetime();
				$next = $now->modify( 'first day of next month' );
				$day = min( (int) $now->format( 'j' ), (int) $next->format( 't' ) );
				$until = $next->setDate( (int) $next->format( 'Y' ), (int) $next->format( 'n' ), $day )->getTimestamp();
			}
			// add_option() keeps the first decision when two requests race.
			if ( ! add_option( self::RETENTION_GRACE_OPTION, $until, '', false ) ) {
				$until = get_option( self::RETENTION_GRACE_OPTION, $until );
			}
		}

		return (int) $until;
	}

	/**
	 * Whether the cleanup is postponed. Turning tracking back on ends the grace period,
	 * as the cleanup also ran with tracking on before 20.0.0.
	 *
	 * @since 20.0.0
	 * @return bool
	 */
	public static function retention_grace_active() {
		return current_datetime()->getTimestamp() < self::get_retention_grace_until() && ! WPRM_Settings::get( 'analytics_enabled' );
	}

	/**
	 * Tell administrators when the postponed cleanup starts.
	 *
	 * @since 20.0.0
	 * @param array $notices Notices to display.
	 * @return array
	 */
	public static function retention_grace_notice( $notices ) {
		$days = self::get_retention_days();
		if ( ! self::retention_grace_active() || ! $days ) {
			return $notices;
		}

		if ( ! current_user_can( 'manage_options' ) ) {
			return $notices;
		}

		$cutoff = WPRM_Analytics_Database::get_purge_cutoff( $days );
		$count = WPRM_Analytics_Database::count_actions_before( $cutoff );
		if ( ! $count ) {
			return $notices;
		}

		$actions = array();
		if ( current_user_can( WPRM_Settings::get( 'features_manage_access' ) ) ) {
			// Manage date ranges include the end date. Cleanup excludes the cutoff day.
			$actions[] = array(
				'label' => __( 'View affected records', 'wp-recipe-maker' ),
				'url' => admin_url( 'admin.php?page=wprm_manage#/analytics/created_at=range:..' . $cutoff->modify( '-1 day' )->format( 'Y-m-d' ) ),
			);
		}

		$link = '<a href="' . esc_url( admin_url( 'admin.php?page=wprm_settings#analytics_days_to_keep' ) ) . '">' . esc_html__( 'Days to Keep', 'wp-recipe-maker' ) . '</a>';
		$notices[] = array(
			'id' => 'analytics_retention_grace',
			'title' => __( 'Local analytics cleanup', 'wp-recipe-maker' ),
			'text' => sprintf(
				/* translators: 1: number of affected records, 2: retention period, e.g. 90 days. */
				esc_html( _n( '%1$s record is already older than %2$s.', '%1$s records are already older than %2$s.', $count, 'wp-recipe-maker' ) ),
				esc_html( number_format_i18n( $count ) ),
				/* translators: %d: days of local analytics data to keep. */
				sprintf( esc_html( _n( '%d day', '%d days', $days, 'wp-recipe-maker' ) ), $days )
			) . ' ' . sprintf(
				/* translators: 1: date cleanup starts, 2: link to the Days to Keep setting. */
				esc_html__( 'From %1$s, daily cleanup removes records past this limit even when tracking is off. To keep all records, set %2$s to Unlimited before then.', 'wp-recipe-maker' ),
				esc_html( wp_date( get_option( 'date_format' ), self::get_retention_grace_until() ) ),
				$link
			),
			'actions' => $actions,
			'capability' => 'manage_options',
			'location' => array( 'wprm_dashboard', 'wprm_manage', 'wprm_settings' ),
		);

		return $notices;
	}

	/**
	 * Number of whole days to keep, or zero for unlimited retention.
	 *
	 * @since 20.0.0
	 * @return int
	 */
	public static function get_retention_days() {
		$retention = WPRM_Settings::get( 'analytics_days_to_keep' );
		if ( 'unlimited' === $retention ) {
			return 0;
		}

		$days = intval( $retention );
		return 0 < $days ? $days : 90;
	}

	/**
	 * Get analytics data for the dashboard charts.
	 *
	 * @since    7.4.0
	 */
	public static function get_dashboard_chart_data() {
		global $wpdb;
		$today = current_datetime();
		$data = self::get_chart_data( 7, 5, $today );
		$table = WPRM_Analytics_Database::get_table_name();

		// A visitor can take several actions on several days. The daily buckets
		// cannot be added to get the unique counts shown on Home.
		foreach ( array( 'per_recipe' => 'recipe_id', 'per_type' => 'type' ) as $group => $column ) {
			if ( ! $data[ $group ] ) {
				continue;
			}
			$counts = $wpdb->get_results( $wpdb->prepare(
				"SELECT `$column` AS bucket, COUNT(DISTINCT NULLIF(visitor_id, '')) AS visitors
				FROM `$table` WHERE created_at BETWEEN %s AND %s GROUP BY `$column`",
				$today->modify( '-6 days' )->format( 'Y-m-d 00:00:00' ), $today->format( 'Y-m-d 23:59:59' )
			), OBJECT_K );
			foreach ( $data[ $group ] as $index => $row ) {
				$data[ $group ][ $index ]['unique'] = isset( $counts[ $row['id'] ] ) ? (int) $counts[ $row['id'] ]->visitors : null;
				if ( 'per_recipe' === $group ) {
					$data[ $group ][ $index ]['editable'] = current_user_can( 'edit_post', $row['id'] );
				}
			}
		}
		$data['week'] = self::weekly_comparison( $today );
		return $data;
	}

	/** Compare the same site-local calendar days as the reports, including today so far. */
	private static function weekly_comparison( $today ) {
		global $wpdb;
		$table = WPRM_Analytics_Database::get_table_name();
		$excluded = preg_split( '/\r\n|\n|\r/', (string) WPRM_Settings::get( 'analytics_exclude_actions' ) );
		$week = array( 'showPrints' => ! in_array( 'print', $excluded, true ) );
		if ( current_user_can( WPRM_Settings::get( 'features_reports_access' ) ) ) {
			$week['report'] = admin_url( 'admin.php?page=wprm_report_recipe_interactions' );
			if ( WPRM_Addons::is_active( 'elite' ) ) {
				$week['collections'] = admin_url( 'admin.php?page=wprm_report_recipe_collections' );
				$saves = get_transient( 'wprm_home_collections_' . get_current_user_id() );
				if ( $saves && wp_date( 'Y-m-d', $saves['time'] ) === $today->format( 'Y-m-d' ) ) {
					$saves['asOf'] = wp_date( get_option( 'time_format' ), $saves['time'] );
					$week['saves'] = $saves;
				}
			}
		}

		$start = $today->modify( '-13 days' )->format( 'Y-m-d 00:00:00' );
		$middle = $today->modify( '-6 days' )->format( 'Y-m-d 00:00:00' );
		$end = $today->format( 'Y-m-d 23:59:59' );
		$retention = self::get_retention_days();
		$oldest = $wpdb->get_var( "SELECT DATE(MIN(created_at)) FROM $table" );
		if ( ! $oldest || $oldest > substr( $start, 0, 10 ) || ( $retention && $retention < 14 ) ) {
			return $week;
		}
		$previous = $wpdb->get_row( $wpdb->prepare(
			"SELECT COUNT(*) AS total, SUM(type = 'print') AS prints FROM $table WHERE created_at >= %s AND created_at < %s",
			$start, $middle
		) );
		if ( ! $previous ) {
			return $week;
		}
		$week['previous'] = array( 'total' => (int) $previous->total, 'prints' => (int) $previous->prints );
		if ( ! $week['showPrints'] ) {
			return $week;
		}
		// Rank by additional prints, so tiny denominators don't win on percentages.
		$trending = $wpdb->get_results( $wpdb->prepare(
			"SELECT * FROM (
				SELECT recipe_id, SUM(created_at >= %s) AS recent, SUM(created_at < %s) AS prior_count
				FROM $table WHERE type = 'print' AND recipe_id > 0 AND created_at BETWEEN %s AND %s
				GROUP BY recipe_id
			) AS prints WHERE prior_count > 0 AND recent >= prior_count + 2
			ORDER BY (recent - prior_count) DESC, recent DESC, recipe_id LIMIT 5",
			$middle, $middle, $start, $end
		) );
		foreach ( $trending as $row ) {
			if ( 'publish' !== get_post_status( $row->recipe_id ) || ! current_user_can( 'read_post', $row->recipe_id ) ) {
				continue;
			}
			$recipe = WPRM_Recipe_Manager::get_recipe( $row->recipe_id );
			if ( $recipe && $recipe->name() ) {
				$week['trend'] = array(
					'name' => $recipe->name(),
					'current' => (int) $row->recent,
					'previous' => (int) $row->prior_count,
				);
				break;
			}
		}
		return $week;
	}

	/**
	 * Get aggregated analytics chart data for a period of days.
	 *
	 * @since    10.7.0
	 * @param    int $days Number of days to get the data for, including today.
	 * @param    int $top_recipes_limit Maximum number of top recipes to return.
	 * @param    DateTimeImmutable|null $today Site day for the admin dashboard.
	 */
	public static function get_chart_data( $days = 8, $top_recipes_limit = 5, $today = null ) {
		$days = max( 1, intval( $days ) );

		$total_actions = 0;
		$per_day = array();
		$per_type = array();
		$per_recipe = array();

		$date_format = 'M j';

		// Initialize all days in the period so days without actions show up as 0.
		$per_day_lookup = array();
		for ( $i = $days - 1; $i >= 0; $i-- ) {
			$datetime = $today ? $today->modify( "-$i days" ) : new DateTime( $i . ' days ago' );

			$per_day_lookup[ $datetime->format( 'Y-m-d' ) ] = count( $per_day );
			$per_day[] = array(
				'date' => $today ? wp_date( $date_format, $datetime->getTimestamp() ) : $datetime->format( $date_format ),
				'total' => 0,
			);
		}

		$actions = $today
			? WPRM_Analytics_Database::get_aggregated_actions_between( key( $per_day_lookup ), $today->format( 'Y-m-d' ) )
			: WPRM_Analytics_Database::get_aggregated_actions_between( ( $days - 1 ) . ' days ago', 'now' );
		$actions = is_array( $actions ) ? $actions : array();

		foreach ( $actions as $action ) {
			$total = intval( $action->total );
			$unique = intval( $action->total_unique );

			// Per day.
			if ( isset( $per_day_lookup[ $action->day ] ) ) {
				$per_day[ $per_day_lookup[ $action->day ] ]['total'] += $total;
			}
			$total_actions += $total;

			// Per action type.
			if ( $action->type ) {
				if ( ! isset( $per_type[ $action->type ] ) ) {
					$per_type[ $action->type ] = array(
						'total' => 0,
						'unique' => 0,
					);
				}
				$per_type[ $action->type ]['total'] += $total;
				$per_type[ $action->type ]['unique'] += $unique;
			}

			// Per recipe.
			$recipe_id = intval( $action->recipe_id );
			if ( $recipe_id ) {
				if ( ! isset( $per_recipe[ '' . $recipe_id ] ) ) {
					$per_recipe[ '' . $recipe_id ] = array(
						'total' => 0,
						'unique' => 0,
					);
				}
				$per_recipe[ '' . $recipe_id ]['total'] += $total;
				$per_recipe[ '' . $recipe_id ]['unique'] += $unique;
			}
		}

		// Sort by total interactions.
		uasort( $per_type, function($a, $b) {
			if ( $a['total'] == $b['total'] ) {
				return 0;
			}
			return $a['total'] > $b['total'] ? -1 : 1;
		} );

		uasort( $per_recipe, function($a, $b) {
			if ( $a['total'] == $b['total'] ) {
				return 0;
			}
			return $a['total'] > $b['total'] ? -1 : 1;
		} );

		// Get names for top types.
		$top_types = array();
		$types = self::get_types();

		foreach ( $per_type as $type => $interactions ) {
			if ( array_key_exists( $type, $types ) ) {
				$top_types[] = array(
					'id' => $type,
					'name' => $types[ $type ],
					'total' => $interactions['total'],
					'unique' => $interactions['unique'],
				);
			}
		}

		// Get names for top recipes.
		$top_recipes = array();

		foreach ( $per_recipe as $recipe_id => $interactions ) {
			$recipe = WPRM_Recipe_Manager::get_recipe( $recipe_id );

			if ( $recipe ) {
				$top_recipes[] = array(
					'id' => $recipe->id(),
					'recipeId' => $recipe->id(),
					'permalink' => $recipe->permalink(),
					'name' => $recipe->name(),
					'total' => $interactions['total'],
					'unique' => $interactions['unique'],
				);
			}

			// Stop when reaching the limit.
			if ( $top_recipes_limit <= count( $top_recipes ) ) {
				break;
			}
		}

		return array(
			'total' => $total_actions,
			'per_day' => $per_day,
			'per_type' => $top_types,
			'per_recipe' => $top_recipes,
		);
	}
}
WPRM_Analytics::init();
