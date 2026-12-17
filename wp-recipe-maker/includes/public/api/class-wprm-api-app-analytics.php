<?php
/**
 * Open up analytics for WPRM Kitchen in the WordPress REST API.
 *
 * @link       https://bootstrapped.ventures
 * @since      10.7.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/api
 */

/**
 * Open up analytics for WPRM Kitchen in the WordPress REST API.
 *
 * @since      10.7.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/api
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Api_App_Analytics {
	/**
	 * Register actions and filters.
	 *
	 * @since    10.7.0
	 */
	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'api_register_data' ) );
	}

	/**
	 * Register data for the REST API.
	 *
	 * @since    10.7.0
	 */
	public static function api_register_data() {
		if ( function_exists( 'register_rest_field' ) ) { // Prevent issue with Jetpack.
			register_rest_route( 'wp-recipe-maker/v1', '/app/analytics/metadata/v1', array(
				'callback' => array( __CLASS__, 'api_metadata' ),
				'methods' => 'GET',
				'permission_callback' => array( 'WPRM_Api_App', 'api_app_permissions' ),
			));
			register_rest_route( 'wp-recipe-maker/v1', '/app/analytics/recipe-metadata/v1', array(
				'callback' => array( __CLASS__, 'api_recipe_metadata' ),
				'methods' => 'GET',
				'permission_callback' => array( 'WPRM_Api_App', 'api_app_permissions' ),
			));
			register_rest_route( 'wp-recipe-maker/v1', '/app/analytics/summary', array(
				'callback' => array( __CLASS__, 'api_app_analytics_summary' ),
				'methods' => 'GET',
				'permission_callback' => array( 'WPRM_Api_App', 'api_app_permissions' ),
			));
			register_rest_route( 'wp-recipe-maker/v1', '/app/analytics/recipe/(?P<id>\d+)', array(
				'callback' => array( __CLASS__, 'api_app_analytics_recipe' ),
				'methods' => 'GET',
				'permission_callback' => array( 'WPRM_Api_App', 'api_app_permissions' ),
			));
			register_rest_route( 'wp-recipe-maker/v1', '/app/analytics/link-targets/v1', array(
				'callback' => array( 'WPRM_Analytics_Export', 'api_link_targets' ),
				'methods' => 'GET',
				'permission_callback' => array( 'WPRM_Api_App', 'api_app_permissions' ),
			));
			register_rest_route( 'wp-recipe-maker/v1', '/app/analytics/export/v1', array(
				'callback' => array( 'WPRM_Analytics_Export', 'api_export' ),
				'methods' => 'GET',
				'permission_callback' => array( 'WPRM_Api_App', 'api_app_permissions' ),
			));
		}
	}

	/**
	 * Bounded, public-only metadata for aggregate analytics identities. No visitor
	 * data or full recipe payloads. The shared Kitchen token and Premium
	 * gate apply, including revocation on every request.
	 */
	public static function api_metadata( $request ) {
		if ( ! WPRM_Settings::get( 'analytics_enabled' ) ) {
			return new WP_Error( 'wprm_analytics_disabled', __( 'Local analytics collection is disabled.', 'wp-recipe-maker' ), array( 'status' => 403 ) );
		}
		$kind = $request->get_param( 'kind' );
		$raw = $request->get_param( 'ids' );
		if ( ! in_array( $kind, array( 'recipe', 'post' ), true ) || ! is_string( $raw ) || strlen( $raw ) > 400 || ! preg_match( '/^[1-9][0-9]*(,[1-9][0-9]*)*$/D', $raw ) ) {
			return new WP_Error( 'wprm_metadata_invalid', 'Provide a kind and up to 25 positive IDs.', array( 'status' => 400 ) );
		}
		$ids = explode( ',', $raw );
		if ( count( $ids ) > 25 || count( array_unique( $ids ) ) !== count( $ids ) ) {
			return new WP_Error( 'wprm_metadata_invalid', __( 'Provide up to 25 unique IDs.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
		}
		foreach ( $ids as $id ) {
			if ( strlen( $id ) > 15 || intval( $id ) < 1 ) {
				return new WP_Error( 'wprm_metadata_invalid', 'ID is outside the supported range.', array( 'status' => 400 ) );
			}
		}
		$ids = array_map( 'intval', $ids );
		// Prime post/meta/term caches for the entire batch, including parent pages.
		_prime_post_caches( $ids, true, true );
		$parents = array();
		$recipes = array();
		if ( 'recipe' === $kind ) {
			foreach ( $ids as $id ) {
				$post = get_post( $id );
				if ( $post && 'wprm_recipe' === $post->post_type && 'publish' === $post->post_status && '' === $post->post_password ) {
					$recipe = WPRM_Recipe_Manager::get_recipe( $id );
					if ( $recipe ) {
						$recipes[ $id ] = $recipe;
						$parents[] = intval( $recipe->parent_post_id() );
					}
				}
			}
			_prime_post_caches( array_values( array_unique( array_filter( $parents ) ) ), true, true );
		}
		$items = array();
		foreach ( $ids as $id ) {
			$item = array( 'kind' => $kind, 'remote_id' => $id, 'state' => 'metadata-missing', 'visibility' => 'unknown', 'title' => null, 'permalink' => null, 'taxonomies' => null );
			$post = get_post( $id );
			if ( 'recipe' === $kind ) {
				$recipe = isset( $recipes[ $id ] ) ? $recipes[ $id ] : false;
				// get_post( 0 ) would return the global post, which the previous recipe's
				// REST check leaves behind, so a recipe without a parent must not ask for it.
				$parent_id = $recipe ? intval( $recipe->parent_post_id() ) : 0;
				$parent = $parent_id > 0 ? get_post( $parent_id ) : false;
				if ( $recipe && self::metadata_post_is_public( $parent ) ) {
					$item['state'] = 'available';
					$item['visibility'] = 'public';
					$item['title'] = self::metadata_text( $recipe->name() );
					$item['permalink'] = get_permalink( $parent );
					$taxonomies = array();
					foreach ( get_object_taxonomies( 'wprm_recipe' ) as $taxonomy ) {
						$terms = get_the_terms( $id, $taxonomy );
						if ( is_array( $terms ) ) {
							$key = preg_replace( '/^wprm_/', '', $taxonomy );
							$taxonomies[ $key ] = array_map( function( $term ) { return array( 'id' => intval( $term->term_id ), 'name' => self::metadata_text( $term->name ) ); }, array_slice( array_values( $terms ), 0, 500 ) );
						}
					}
					$item['taxonomies'] = (object) $taxonomies;
				}
			} elseif ( self::metadata_post_is_public( $post ) ) {
				$item['state'] = 'available';
				$item['visibility'] = 'public';
				$item['title'] = self::metadata_text( $post->post_title );
				$item['permalink'] = get_permalink( $post );
			}
			$items[] = $item;
		}
		$response = rest_ensure_response( array( 'schema_version' => 'wprm.analytics.metadata.v1', 'site_id' => WPRM_Api_App_Kitchen::get_site_id(), 'items' => $items ) );
		$response->header( 'Cache-Control', 'no-store, private' );
		return $response;
	}

	/** Match unauthenticated REST visibility for posts, pages and public types. */
	private static function metadata_post_is_public( $post ) {
		if ( ! $post || ! is_post_publicly_viewable( $post ) || '' !== $post->post_password ) {
			return false;
		}
		$type = get_post_type_object( $post->post_type );
		if ( ! $type || ! $type->show_in_rest ) {
			return false;
		}
		// Respect the post type's REST visibility checks without inheriting a
		// logged-in browser's permissions. Bearer access does not grant editor access.
		$current = get_current_user_id();
		wp_set_current_user( 0 );
		try {
			$namespace = ! empty( $type->rest_namespace ) ? $type->rest_namespace : 'wp/v2';
			$base = ! empty( $type->rest_base ) ? $type->rest_base : $type->name;
			$check = new WP_REST_Request( 'GET', '/' . $namespace . '/' . $base . '/' . $post->ID );
			$check->set_param( 'context', 'view' );
			$check->set_param( '_fields', 'id,status,content.protected' );
			// Dispatch internally so membership/REST filters can deny access too.
			$response = rest_do_request( $check );
			$data = $response->get_data();
			return 200 === $response->get_status() && is_array( $data )
				&& isset( $data['id'], $data['status'] ) && intval( $data['id'] ) === $post->ID
				&& 'publish' === $data['status'] && empty( $data['content']['protected'] );
		} finally {
			wp_set_current_user( $current );
		}
	}

	/** Bound decoded plain-text labels without breaking UTF-8 characters. */
	private static function metadata_text( $value ) {
		$text = html_entity_decode( wp_strip_all_tags( $value ), ENT_QUOTES, 'UTF-8' );
		preg_match( '/^.{0,500}/us', $text, $match );
		return isset( $match[0] ) ? $match[0] : '';
	}

	/**
	 * Name, status, taxonomy terms and public parent link for up to 25 recipes,
	 * read-only. A recipe is available exactly when GET /app/recipes/{id} would
	 * find it, because both use WPRM_Recipe_Manager::get_recipe() for the same
	 * (anonymous) Kitchen request. See docs/analytics/recipe-metadata-v1.md.
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_recipe_metadata( $request ) {
		if ( ! WPRM_Settings::get( 'analytics_enabled' ) ) {
			return new WP_Error( 'wprm_analytics_disabled', __( 'Local analytics collection is disabled.', 'wp-recipe-maker' ), array( 'status' => 403 ) );
		}

		$ids = self::recipe_metadata_ids( $request->get_param( 'ids' ) );
		if ( is_wp_error( $ids ) ) {
			return $ids;
		}

		// Kitchen's bearer never logs in a WordPress user and sends no cookies. Should
		// anything else have authenticated a user or unlocked a post password for this
		// request, it must not widen what Kitchen gets.
		$current_user = get_current_user_id();
		$cookie = defined( 'COOKIEHASH' ) ? 'wp-postpass_' . COOKIEHASH : '';
		$had_cookie = $cookie && isset( $_COOKIE[ $cookie ] );
		$cookie_value = $had_cookie ? $_COOKIE[ $cookie ] : null; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput -- Restored unchanged below.
		wp_set_current_user( 0 );
		if ( $had_cookie ) {
			unset( $_COOKIE[ $cookie ] );
		}
		try {
			$items = self::recipe_metadata_items( $ids );
		} finally {
			if ( $had_cookie ) {
				$_COOKIE[ $cookie ] = $cookie_value;
			}
			wp_set_current_user( $current_user );
		}
		if ( is_wp_error( $items ) ) {
			return $items;
		}

		$response = rest_ensure_response( array( 'schema_version' => 'wprm.analytics.recipe_metadata.v1', 'site_id' => WPRM_Api_App_Kitchen::get_site_id(), 'items' => $items ) );
		$response->header( 'Cache-Control', 'no-store, private' );
		return $response;
	}

	/**
	 * One metadata item per ID, in order, for the current (anonymous) user.
	 *
	 * @since    20.0.0
	 * @param    array $ids Validated recipe IDs.
	 * @return   array|WP_Error
	 */
	private static function recipe_metadata_items( $ids ) {
		global $wpdb;

		// WordPress doesn't cache posts that don't exist, so every later lookup of a
		// deleted ID would query again. Find the recipes in one query and only prime
		// and look up those; any other ID is a recipe GET /app/recipes/{id} can't find.
		$recipe_ids = array_map( 'intval', $wpdb->get_col( $wpdb->prepare(
			"SELECT ID FROM {$wpdb->posts} WHERE post_type = %s AND ID IN (" . implode( ',', array_map( 'intval', $ids ) ) . ')', // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
			WPRM_POST_TYPE
		) ) );
		if ( $wpdb->last_error ) {
			return self::recipe_metadata_unavailable();
		}
		_prime_post_caches( $recipe_ids, true, true );
		if ( ! self::recipe_metadata_posts_loaded( $recipe_ids, WPRM_POST_TYPE ) ) {
			return self::recipe_metadata_unavailable();
		}

		// Parents next, before the access checks, which read the parent of unpublished recipes.
		$parent_ids = array();
		foreach ( $recipe_ids as $id ) {
			$parent_id = self::recipe_metadata_safe_id( get_post_meta( $id, 'wprm_parent_post_id', true ) );
			if ( $parent_id > 0 ) {
				$parent_ids[] = $parent_id;
			}
		}
		$existing_parents = array();
		if ( $parent_ids ) {
			$existing_parents = array_map( 'intval', $wpdb->get_col(
				"SELECT ID FROM {$wpdb->posts} WHERE ID IN (" . implode( ',', array_unique( $parent_ids ) ) . ')' // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
			) );
			if ( $wpdb->last_error ) {
				return self::recipe_metadata_unavailable();
			}
			_prime_post_caches( $existing_parents, true, true );
			if ( ! self::recipe_metadata_posts_loaded( $existing_parents ) ) {
				return self::recipe_metadata_unavailable();
			}
		}

		// The same keys as the "tags" of GET /app/recipes/{id} (WPRM_Recipe::get_data()).
		$taxonomy_keys = array();
		foreach ( array_keys( WPRM_Taxonomies::get_taxonomies() ) as $taxonomy ) {
			$key = substr( $taxonomy, 5 ); // Get rid of wprm_.
			if ( is_string( $key ) && '' !== $key && strlen( $key ) <= 100 && preg_match( '//u', $key ) && ! preg_match( '/[\x00-\x1F\x7F]/', $key ) ) {
				$taxonomy_keys[] = $key;
			}
		}

		$parents = array();
		$items = array();
		foreach ( $ids as $id ) {
			$item = array(
				'remote_id' => $id,
				'state' => 'metadata-missing',
				'post_status' => null,
				'name' => null,
				'taxonomies' => null,
				'parent' => null,
			);

			$recipe = in_array( $id, $recipe_ids, true ) ? WPRM_Recipe_Manager::get_recipe( $id ) : false;
			if ( $recipe ) {
				$item['state'] = 'available';
				$item['post_status'] = self::recipe_metadata_text( $recipe->post_status(), 50 );
				$item['name'] = self::recipe_metadata_text( $recipe->name(), 500 );

				$taxonomies = array();
				foreach ( $taxonomy_keys as $key ) {
					$terms = array();
					foreach ( $recipe->tags( $key ) as $term ) {
						if ( count( $terms ) >= 500 ) {
							break;
						}
						$term_id = is_object( $term ) && isset( $term->term_id, $term->name ) ? self::recipe_metadata_safe_id( $term->term_id ) : 0;
						if ( $term_id > 0 ) {
							$terms[] = array(
								'id' => $term_id,
								'name' => self::recipe_metadata_text( $term->name, 500 ),
							);
						}
					}
					$taxonomies[ $key ] = $terms;
				}
				$item['taxonomies'] = (object) $taxonomies;

				// A published recipe links to its parent when anonymous visitors can read
				// that parent, whether or not the recipe itself has a password.
				$parent_id = self::recipe_metadata_safe_id( $recipe->parent_post_id() );
				if ( 'publish' === $recipe->post_status() && $parent_id > 0 && in_array( $parent_id, $existing_parents, true ) ) {
					if ( ! array_key_exists( $parent_id, $parents ) ) {
						$parents[ $parent_id ] = self::recipe_metadata_parent( $parent_id );
					}
					$item['parent'] = $parents[ $parent_id ];
				}
			}

			$items[] = $item;
		}

		return $items;
	}

	/**
	 * Whether every post the ID queries found can also be loaded. A post that was
	 * found but can't be read means the database failed in between, which must not
	 * turn into "missing" (a recipe deleted at that very moment is retried too).
	 *
	 * @since    20.0.0
	 * @param    array  $ids       Post IDs that exist.
	 * @param    string $post_type Required post type, if any.
	 */
	private static function recipe_metadata_posts_loaded( $ids, $post_type = '' ) {
		global $wpdb;
		if ( $wpdb->last_error ) {
			return false;
		}
		foreach ( $ids as $id ) {
			$post = get_post( $id );
			if ( ! $post instanceof WP_Post || ( $post_type && $post_type !== $post->post_type ) ) {
				return false;
			}
		}
		return true;
	}

	/**
	 * An ID a JSON consumer can read exactly: a positive integer of at most
	 * 9007199254740991 (2^53 - 1), or 0 for anything else. On 32-bit PHP the round
	 * trip refuses values above PHP_INT_MAX, which WordPress can't store there anyway.
	 *
	 * @since    20.0.0
	 * @param    mixed $id ID as stored (int or numeric string).
	 * @return   int
	 */
	private static function recipe_metadata_safe_id( $id ) {
		$id = is_int( $id ) ? (string) $id : ( is_string( $id ) ? $id : '' );
		if ( ! preg_match( '/^[1-9][0-9]{0,15}$/D', $id ) || (string) intval( $id ) !== $id || ( 16 === strlen( $id ) && strcmp( $id, '9007199254740991' ) > 0 ) ) {
			return 0;
		}
		return intval( $id );
	}

	/**
	 * Retryable error for a batch whose lookups failed, instead of reporting recipes as missing.
	 *
	 * @since    20.0.0
	 */
	private static function recipe_metadata_unavailable() {
		return new WP_Error( 'wprm_metadata_unavailable', __( 'Could not look up the recipes. Try again later.', 'wp-recipe-maker' ), array( 'status' => 503 ) );
	}

	/**
	 * Parse 1 to 25 unique positive decimal IDs of at most 15 digits, as metadata v1 does.
	 *
	 * @since    20.0.0
	 * @param    mixed $raw Comma-separated IDs.
	 * @return   array|WP_Error
	 */
	private static function recipe_metadata_ids( $raw ) {
		$invalid = new WP_Error( 'wprm_metadata_invalid', __( 'Provide up to 25 unique positive IDs.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
		if ( ! is_string( $raw ) || strlen( $raw ) > 400 || ! preg_match( '/^[1-9][0-9]*(,[1-9][0-9]*)*$/D', $raw ) ) {
			return $invalid;
		}
		$ids = explode( ',', $raw );
		if ( count( $ids ) > 25 || count( array_unique( $ids ) ) !== count( $ids ) ) {
			return $invalid;
		}
		foreach ( $ids as $id ) {
			// The round trip also refuses IDs that overflow a 32-bit integer.
			if ( strlen( $id ) > 15 || (string) intval( $id ) !== $id ) {
				return $invalid;
			}
		}
		return array_map( 'intval', $ids );
	}

	/**
	 * Public parent ID and link, or null when anonymous visitors can't read the parent.
	 *
	 * @since    20.0.0
	 * @param    int $parent_id Parent post ID.
	 * @return   array|null
	 */
	private static function recipe_metadata_parent( $parent_id ) {
		$parent = get_post( $parent_id );
		if ( ! $parent instanceof WP_Post || ! self::metadata_post_is_public( $parent ) ) {
			return null;
		}

		// A basic check only: the consumer validates the link as a URL and treats one
		// it can't parse as absent.
		$permalink = get_permalink( $parent );
		if ( ! is_string( $permalink ) || strlen( $permalink ) > 2000 || ! preg_match( '~^https?://~', $permalink )
			|| ! preg_match( '//u', $permalink ) || preg_match( '/[\x{0}-\x{20}\x{7F}\s]/u', $permalink ) ) {
			return null;
		}

		return array(
			'id' => intval( $parent->ID ),
			'permalink' => $permalink,
		);
	}

	/**
	 * Plain text without tags, entities, control characters or invalid UTF-8,
	 * cut to a number of characters.
	 *
	 * @since    20.0.0
	 * @param    mixed $value Text to clean.
	 * @param    int   $max   Maximum number of characters.
	 */
	private static function recipe_metadata_text( $value, $max ) {
		$text = is_scalar( $value ) ? (string) $value : '';
		if ( ! preg_match( '//u', $text ) ) {
			// Keep the valid UTF-8 sequences and drop other bytes, without relying on mbstring
			// or iconv. One character per match keeps PCRE's stack use flat for long input.
			$text = preg_match_all( '/[\x00-\x7F]|[\xC2-\xDF][\x80-\xBF]|\xE0[\xA0-\xBF][\x80-\xBF]|[\xE1-\xEC\xEE\xEF][\x80-\xBF]{2}|\xED[\x80-\x9F][\x80-\xBF]|\xF0[\x90-\xBF][\x80-\xBF]{2}|[\xF1-\xF3][\x80-\xBF]{3}|\xF4[\x80-\x8F][\x80-\xBF]{2}/', $text, $valid ) ? implode( '', $valid[0] ) : '';
		}
		$text = html_entity_decode( wp_strip_all_tags( $text ), ENT_QUOTES | ENT_HTML5, 'UTF-8' );
		$text = preg_replace( '/[\x{0}-\x{1F}\x{7F}]/u', '', $text );
		if ( ! is_string( $text ) ) {
			return '';
		}
		preg_match( '/^.{0,' . intval( $max ) . '}/us', $text, $match );
		return isset( $match[0] ) ? $match[0] : '';
	}

	/**
	 * Handle the WPRM Kitchen analytics summary call to the REST API.
	 *
	 * @since    10.7.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_app_analytics_summary( $request ) {
		if ( ! WPRM_Settings::get( 'analytics_enabled' ) ) {
			return rest_ensure_response( array(
				'enabled' => false,
			) );
		}

		$days = self::get_days_param( $request );

		$data = WPRM_Analytics::get_chart_data( $days, 10 );

		// Add image to the top recipes for display in Kitchen.
		foreach ( $data['per_recipe'] as $index => $top_recipe ) {
			$recipe = WPRM_Recipe_Manager::get_recipe( $top_recipe['id'] );
			$data['per_recipe'][ $index ]['image_url'] = $recipe ? (string) $recipe->image_url( 'medium' ) : '';
		}

		return rest_ensure_response( array(
			'enabled' => true,
			'days' => $days,
			'total' => $data['total'],
			'per_day' => $data['per_day'],
			'top_types' => $data['per_type'],
			'top_recipes' => $data['per_recipe'],
		) );
	}

	/**
	 * Handle the WPRM Kitchen recipe analytics call to the REST API.
	 *
	 * @since    10.7.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_app_analytics_recipe( $request ) {
		if ( ! WPRM_Settings::get( 'analytics_enabled' ) ) {
			return rest_ensure_response( array(
				'enabled' => false,
			) );
		}

		$recipe_id = intval( $request['id'] );
		$days = self::get_days_param( $request );

		return rest_ensure_response( array(
			'enabled' => true,
			'days' => $days,
			'recipe_id' => $recipe_id,
			'period' => self::get_per_type_data_for_recipe( $recipe_id, ( $days - 1 ) . ' days ago' ),
			'lifetime' => self::get_per_type_data_for_recipe( $recipe_id ),
		) );
	}

	/**
	 * Get the per-type analytics data for a recipe.
	 *
	 * @since    10.7.0
	 * @param    int   $recipe_id Recipe to get the data for.
	 * @param    mixed $start Optional start of the range. Lifetime when false.
	 */
	private static function get_per_type_data_for_recipe( $recipe_id, $start = false ) {
		$actions = WPRM_Analytics_Database::get_aggregated_actions_for_recipe( $recipe_id, $start );
		$actions = is_array( $actions ) ? $actions : array();

		$types = WPRM_Analytics::get_types();

		$total = 0;
		$per_type = array();

		foreach ( $actions as $action ) {
			if ( ! $action->type || ! array_key_exists( $action->type, $types ) ) {
				continue;
			}

			$total += intval( $action->total );
			$per_type[] = array(
				'id' => $action->type,
				'name' => $types[ $action->type ],
				'total' => intval( $action->total ),
				'unique' => intval( $action->total_unique ),
			);
		}

		usort( $per_type, function( $a, $b ) {
			return $b['total'] - $a['total'];
		} );

		return array(
			'total' => $total,
			'per_type' => $per_type,
		);
	}

	/**
	 * Get the sanitized days parameter from the request.
	 *
	 * @since    10.7.0
	 * @param    WP_REST_Request $request Current request.
	 */
	private static function get_days_param( $request ) {
		$days = intval( $request->get_param( 'days' ) );

		if ( ! $days ) {
			$days = 8;
		}

		return min( 365, max( 1, $days ) );
	}
}

WPRM_Api_App_Analytics::init();
