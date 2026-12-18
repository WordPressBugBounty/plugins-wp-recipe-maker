<?php
/**
 * API for managing the recipes.
 *
 * @link       https://bootstrapped.ventures
 * @since      5.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/api
 */

/**
 * API for managing the recipes.
 *
 * @since      5.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/api
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Api_Manage_Recipes {

	/**
	 * Most recipes "select all that match", "Edit one by one" and bulk edit take at once.
	 *
	 * @since    20.0.0
	 */
	const MAX_IDS = 20000;

	/**
	 * Answers kept for the rest of one request: rows, totals and counts often ask the same.
	 * Emptied when a Manage request starts (reset_request_cache()).
	 *
	 * @since    20.0.0
	 * @var      array
	 */
	private static $request_cache = array();

	/**
	 * Forget what earlier requests in this PHP process found out: recipes, settings and
	 * capability filters may have changed since (WP-CLI and tests run many in one process).
	 *
	 * @since    20.0.0
	 */
	public static function reset_request_cache() {
		self::$request_cache = array();
		WPRM_Manage_Parent_Posts::reset();
	}

	/**
	 * Register actions and filters.
	 *
	 * @since    5.0.0
	 */
	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'api_register_data' ) );

		// Whatever can give a recipe outdated checks: the site is no longer known to be checked.
		foreach ( array( 'added_post_meta', 'updated_post_meta', 'deleted_post_meta' ) as $hook ) {
			add_action( $hook, array( __CLASS__, 'checks_meta_changed' ), 10, 3 );
			add_action( $hook, array( 'WPRM_Manage_Instructions', 'meta_changed' ), 10, 3 );
		}
		add_action( 'save_post_' . WPRM_POST_TYPE, array( __CLASS__, 'forget_checks_done' ) );
		add_action( 'transition_post_status', array( __CLASS__, 'checks_status_changed' ), 10, 3 );
	}

	/**
	 * Register data for the REST API.
	 *
	 * @since    5.0.0
	 */
	public static function api_register_data() {
		if ( function_exists( 'register_rest_field' ) ) {
			register_rest_route( 'wp-recipe-maker/v1', '/manage/recipe', array(
				'callback' => array( __CLASS__, 'api_manage_recipes' ),
				'methods' => 'POST',
				'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
			) );
			register_rest_route( 'wp-recipe-maker/v1', '/manage/recipe/(?P<id>\d+)', array(
				'callback' => array( __CLASS__, 'api_manage_get_recipe' ),
				'methods' => 'POST',
				'args' => array(
					'id' => array(
						'validate_callback' => array( __CLASS__, 'api_validate_numeric' ),
					),
				),
				'permission_callback' => '__return_true',
			));
			register_rest_route( 'wp-recipe-maker/v1', '/manage/recipe/bulk', array(
				'callback' => array( __CLASS__, 'api_manage_recipes_bulk_edit' ),
				'methods' => 'POST',
				'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
			) );
		}
	}

	/**
	 * Validate ID in API call.
	 *
	 * @since    5.0.0
	 * @param    mixed           $param Parameter to validate.
	 * @param    WP_REST_Request $request Current request.
	 * @param    mixed           $key Key.
	 */
	public static function api_validate_numeric( $param, $request, $key ) {
		return is_numeric( $param );
	}

	/**
	 * Required permissions for the API.
	 *
	 * @since    5.0.0
	 */
	public static function api_required_permissions() {
		return current_user_can( WPRM_Settings::get( 'features_manage_access' ) );
	}

	/**
	 * Check if Elite AI features are available.
	 *
	 * @since    10.5.0
	 *
	 * @return   boolean
	 */
	private static function has_elite_ai_access() {
		return WPRM_Settings::get( 'ai_assistant_enabled' ) && class_exists( 'WPRM_Addons' ) && WPRM_Addons::is_active( 'elite' );
	}

	/**
	 * Handle manage get recipe call to the REST API.
	 *
	 * @since    9.2.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_manage_get_recipe( $request ) {
		$params = $request->get_params();
		$format = isset( $params['format'] ) ? $params['format'] : 'frontend';
		$recipe_id = intval( $request['id'] );

		$recipe = WPRM_Recipe_Manager::get_recipe( $recipe_id );

		if ( 'frontend' === $format && ( ! $recipe || ! WPRM_Recipe_Manager::recipe_allows_public_read( $recipe_id, null, $recipe ) ) ) {
			// The page rendering the recipe can still provide its frontend data, after
			// checking that it is accessible and actually contains the recipe.
			$context = isset( $params['public_render_context'] ) ? $params['public_render_context'] : array();
			$public_post_id = WPRM_Recipe_Manager::get_public_render_post_id( $recipe_id, $context );
			$recipe = $public_post_id ? WPRM_Recipe_Manager::get_recipe( $recipe_id, $public_post_id ) : false;
		}

		if ( $recipe ) {
			if ( 'frontend' === $format ) {
				// Only return data if recipe is published, user has permission to edit, or setting allows non-published recipes.
				$published_only = WPRM_Settings::get( 'api_allow_published_only' );
				if ( 'publish' === $recipe->post_status() || current_user_can( 'edit_post', $recipe->id() ) || ! $published_only ) {
					return rest_ensure_response( $recipe->get_data_frontend() );
				}
			}
		}

		return rest_ensure_response( false );
	}

	/**
	 * Handle manage recipes call to the REST API.
	 *
	 * @since    5.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_manage_recipes( $request ) {
		self::reset_request_cache();
		$params = $request->get_params();
		$params['manage_permissions'] = true;

		// "Select all" only asks once the page has a stable count (no checks pending), so it
		// never makes checks itself.
		if ( ! empty( $params['ids_only'] ) && rest_sanitize_boolean( $params['ids_only'] ) ) {
			return rest_ensure_response( self::query_recipe_ids( $params ) );
		}

		// "Try again" after checks that could not be made.
		if ( ! empty( $params['retry_checks'] ) && rest_sanitize_boolean( $params['retry_checks'] ) ) {
			self::forget_failed_checks();
		}

		// Checks that were never stored, or with older settings, are made before a query uses
		// them, a few at a time (refresh_outdated_checks()). Of the requests one page sends at
		// the same time, only one makes them: the counts of the views only report how far the
		// checks are (report_checks) when the rows use them too.
		if ( ! self::uses_checks( $params ) ) {
			$checks = self::no_checks_state();
		} elseif ( ! empty( $params['report_checks'] ) && rest_sanitize_boolean( $params['report_checks'] ) ) {
			$checks = self::checks_state( false );
		} else {
			$checks = self::refresh_outdated_checks( $params );
		}

		if ( ! empty( $params['count_sets'] ) && is_array( $params['count_sets'] ) ) {
			$result = array_merge( self::count_recipe_sets( $params ), $checks );
			return rest_ensure_response( $result );
		}
		$result = self::query_recipes( $params );
		$table_format = isset( $params['format'] ) && is_string( $params['format'] ) && 'table' === sanitize_key( $params['format'] );
		$fields = $table_format && isset( $params['fields'] ) && is_array( $params['fields'] ) ? array_map( 'sanitize_key', array_slice( $params['fields'], 0, 200 ) ) : null;

		// Generate checks that are missing or outdated for the rows shown, so the Checks column is
		// current. Only when it is shown (making checks is the most expensive part of a row), and
		// only while holding the checks lock: when another request is making checks, these rows
		// show what is stored and get theirs on a later load.
		$recipes = $result['recipes'];
		if ( null === $fields || in_array( 'seo', $fields, true ) ) {
			$outdated = array_keys( array_filter( $recipes, function( $recipe ) {
				return WPRM_Seo_Checker::is_outdated( $recipe->seo() ) && ! self::check_failed( $recipe->id() );
			} ) );
			$lock = $outdated ? self::lock_checks() : false;

			if ( $lock ) {
				try {
					foreach ( $outdated as $index ) {
						if ( WPRM_Seo_Checker::update_seo_for( $recipes[ $index ]->id() ) ) {
							$updated_recipe = WPRM_Recipe_Manager::get_recipe( $recipes[ $index ]->id() );
							$recipes[ $index ] = $updated_recipe ? $updated_recipe : $recipes[ $index ];
						}
					}
				} finally {
					self::unlock_checks( $lock );
				}
			}
		}

		$rows = array();
		foreach ( $recipes as $recipe ) {
			$rows[] = $table_format ? $recipe->get_data_manage_table( $fields ) : $recipe->get_data_manage();
		}

		// A request for the rows it names only (skip_total: the stored checks of one recipe, for
		// the editor's list of recipes): none of the counts of a table are worked out.
		if ( ! empty( $params['skip_total'] ) ) {
			return rest_ensure_response( array( 'rows' => $rows ) );
		}

		// How many of the matching recipes this user may change, when the table also lists ones
		// they can only view: "select all that match" selects those.
		$editable = $result['filtered'];
		if ( 'read_post' === self::manage_capability() && ! self::can_edit_all_readable() ) {
			$editable = self::count_recipes( array_merge( $params, array( 'manage_permissions' => 'edit_post' ) ) );
		}

		$nav_counts = WPRM_Manage_Seen::nav_counts();

		$data = array_merge( array(
			'rows' => $rows,
			'total' => $result['total'],
			'filtered' => $result['filtered'],
			'editable' => $editable,
			'approximate' => $result['approximate'],
			'pages' => $result['pages'],
			// The search only used the newest parent posts with a matching title.
			'parent_search_limited' => self::parent_search_limited( $params ),
			// Name of the term a link's fixed filter is on, like the ingredient whose recipes are listed.
			'fixed_filter_term' => self::fixed_filter_term_name( $params ),
			// Counts next to other tables in the navigation, as they are now: a recipe deleted
			// here went to the trash, and ratings or signups came in meanwhile.
			'nav_counts' => array_merge( $nav_counts['counts'], array(
				'trash' => intval( wp_count_posts( WPRM_POST_TYPE )->trash ),
			) ),
			'nav_since' => (object) $nav_counts['since'],
		), $checks );

		return rest_ensure_response( $data );
	}

	/**
	 * Query recipes using the manage page parameters. Returns recipe objects
	 * so callers can decide on the serialization format themselves.
	 *
	 * With $check_edit_permission (the Manage page), only recipes the current user may see there
	 * are counted and returned, see permission_where(). The query does that, so the totals and
	 * pages agree with the rows.
	 *
	 * @since    10.7.0
	 * @param    array   $params Manage page parameters (page, pageSize, sorted, filtered, filter).
	 * @param    boolean $check_edit_permission Whether to keep to the recipes the current user may see on the Manage page.
	 */
	public static function query_recipes( $params, $check_edit_permission = true ) {
		$params['manage_permissions'] = $check_edit_permission;
		$page = isset( $params['page'] ) ? max( 0, intval( $params['page'] ) ) : 0;
		$page_size = isset( $params['pageSize'] ) ? intval( $params['pageSize'] ) : 25;
		$capability = self::permission_for( $params );
		$approximate = false;

		if ( $capability && self::needs_recipe_check() ) {
			// Recipes are checked one by one, so the page is a slice of the checked list and the
			// count is its length: rows, counts and "select all" give the same answer.
			$matching = self::verified_recipes( $params, $capability, true );
			$filtered_recipes = $matching['count'];
			$approximate = $matching['approximate'];
			$page_ids = self::page_of_candidates( $matching, $page, $page_size );
			$posts = array();

			if ( $page_ids ) {
				$posts = get_posts( array(
					'post_type' => WPRM_POST_TYPE,
					'post_status' => 'any',
					'post__in' => $page_ids,
					'orderby' => 'post__in',
					'posts_per_page' => count( $page_ids ),
					'ignore_sticky_posts' => true,
					'suppress_filters' => true,
				) );
			}
		} else {
			$args = self::get_recipe_query_args( $params );
			$query = self::run_recipe_query( $args );
			$posts = $query->posts;
			$filtered_recipes = intval( $query->found_posts );
		}

		$recipes = array();

		self::prime_recipe_manage_caches( $posts );

		foreach ( $posts as $post ) {
			$recipe = WPRM_Recipe_Manager::get_recipe( $post );

			if ( ! $recipe ) {
				continue;
			}

			// Every row is checked on the real recipe, also on the SQL path and past VERIFY_LIMIT.
			if ( $capability && ! self::current_user_can_for_recipe( $capability, $recipe->id() ) ) {
				continue;
			}

			$recipes[] = $recipe;
		}

		// Number of recipes without filters, with the same permissions. Not counted for a
		// request that only wants the rows it names (skip_total): for a user whose recipes
		// are checked one by one, that count is the expensive part.
		if ( ! empty( $params['skip_total'] ) ) {
			$total_recipes = $filtered_recipes;
		} elseif ( $check_edit_permission ) {
			$total = self::count_recipes( array( 'manage_permissions' => true ), true );
			$total_recipes = $total['count'];
			$approximate = $approximate || $total['approximate'];
		} else {
			$total = (array) wp_count_posts( WPRM_POST_TYPE );
			unset( $total['trash'] );

			// Remove recipe submissions from total.
			if ( WPRM_Addons::is_active( 'recipe-submission' ) ) {
				unset( $total['pending'] );
			}
			$total_recipes = array_sum( $total );
		}

		return array(
			'recipes' => array_values( $recipes ),
			'total' => max( 0, $total_recipes ),
			'filtered' => max( 0, $filtered_recipes ),
			'pages' => $page_size > 0 ? ceil( $filtered_recipes / $page_size ) : 0,
			'page' => $page,
			'page_size' => $page_size,
			'approximate' => $approximate,
		);
	}

	/**
	 * Every recipe that matches, as IDs, for "select all that match", bulk edit and "Edit one by one".
	 * Queue snapshots share Manage's filters/order, but never hydrate recipes or refresh SEO.
	 *
	 * These are recipes to change, so only the ones the current user may edit (the query decides,
	 * like it does for the rows); `skipped` is how many more match that this user may only see.
	 * At most MAX_IDS, and the query asks for no more than that.
	 *
	 * @since    10.8.0
	 * @param    array $params Manage page parameters.
	 */
	public static function query_recipe_ids( $params ) {
		$params['manage_permissions'] = 'edit_post';

		$unverified = false;
		$editable = null;
		if ( self::needs_recipe_check() ) {
			// Only recipes that were checked one by one: past VERIFY_LIMIT the selection stops.
			$matching = self::verified_recipes( $params, 'edit_post', true );
			$ids = $matching['ids'];
			$unverified = $matching['approximate'];
			$editable = $matching['count'];
			unset( $matching );
		} else {
			$params['page'] = 0;
			$params['pageSize'] = self::MAX_IDS + 1;
			$args = self::get_recipe_query_args( $params );
			$args['fields'] = 'ids';
			$args['no_found_rows'] = true;
			$args['update_post_meta_cache'] = false;
			$args['update_post_term_cache'] = false;
			$query = self::run_recipe_query( $args );
			$ids = array_map( 'intval', $query->posts );
		}

		$capped = count( $ids ) > self::MAX_IDS;
		$ids = array_slice( $ids, 0, self::MAX_IDS );

		// What this user may see but not edit, so the page can say they were left out. Counted
		// the same way as the rows, so the two numbers add up to what the table says.
		$skipped = 0;
		if ( 'edit_post' !== self::manage_capability() && ! self::can_edit_all_readable() ) {
			$readable = self::count_recipes( array_merge( $params, array( 'manage_permissions' => 'read_post' ) ) );
			$editable = null === $editable ? self::count_recipes( $params ) : $editable;
			$skipped = max( 0, $readable - $editable );
		}

		return array(
			'ids' => $ids,
			'filtered' => count( $ids ),
			'capped' => $capped,
			// More may match past the recipes that were checked one by one (VERIFY_LIMIT): the
			// selection stops at the checked ones.
			'limited' => $unverified,
			'skipped' => $skipped,
		);
	}

	/**
	 * How many recipes each of a few sets of filters leaves, for the counts next to views and
	 * filter options (docs/plans/archive/20.0.0-manage-page.md, decisions 6 and 7). Each set is
	 * { filtered, search, filter }; the count is the number of rows the table would show.
	 * Only counts, so no recipe is loaded. At most MAX_COUNT_SETS sets in one request.
	 *
	 * @since    20.0.0
	 * @param    array $params Parameters with count_sets.
	 */
	public static function count_recipe_sets( $params ) {
		$counts = array();
		$approximate = array();

		foreach ( array_slice( array_values( $params['count_sets'] ), 0, self::MAX_COUNT_SETS ) as $set ) {
			$set = is_array( $set ) ? $set : array();
			$set['manage_permissions'] = true;
			$count = self::count_recipes( $set, true );
			$counts[] = $count['count'];
			$approximate[] = $count['approximate'];
		}

		return array(
			'counts' => $counts,
			'approximate' => $approximate,
		);
	}

	/**
	 * Number of recipes a set of Manage parameters leaves, counted like the rows are listed:
	 * one by one for users that are checked recipe by recipe (see needs_recipe_check()).
	 *
	 * @since    20.0.0
	 * @param    array   $params   Manage page parameters.
	 * @param    boolean $detailed Return array( count, approximate ) instead of the number.
	 * @return   int|array
	 */
	private static function count_recipes( $params, $detailed = false ) {
		$capability = self::permission_for( $params );

		if ( $capability && self::needs_recipe_check() ) {
			unset( $params['sorted'] );
			$matching = self::verified_recipes( $params, $capability, false );
			$count = $matching['count'];
			$approximate = $matching['approximate'];
		} else {
			$params['page'] = 0;
			$params['pageSize'] = 1;
			unset( $params['sorted'] );
			$args = self::get_recipe_query_args( $params );
			$args['fields'] = 'ids';
			$args['orderby'] = 'none';
			$args['update_post_meta_cache'] = false;
			$args['update_post_term_cache'] = false;
			$query = self::run_recipe_query( $args );
			$count = intval( $query->found_posts );
			$approximate = false;
		}

		return $detailed ? array( 'count' => $count, 'approximate' => $approximate ) : $count;
	}

	/**
	 * Most recipes of one list that are checked one by one (verified_recipes()). Past it, the
	 * rest of the list is only counted: counts are then "about", rows of those pages are still
	 * checked one by one, and "select all" stops at the recipes that were checked. A check can
	 * lower it with the wprm_manage_verify_limit filter.
	 *
	 * @since    20.0.0
	 */
	const VERIFY_LIMIT = 20000;

	/**
	 * The capability a set of Manage parameters keeps to, or null for none.
	 *
	 * @since    20.0.0
	 * @param    array $params Manage page parameters.
	 */
	private static function permission_for( $params ) {
		if ( empty( $params['manage_permissions'] ) ) {
			return null;
		}
		if ( in_array( $params['manage_permissions'], array( 'edit_post', 'read_post' ), true ) ) {
			return $params['manage_permissions'];
		}
		return self::manage_capability();
	}

	/**
	 * Whether the recipes of the current user's lists are checked one by one on the real recipe
	 * (verified_recipes()) instead of trusting the SQL of permission_where().
	 *
	 * The SQL follows WordPress' own rules exactly: by status, owner and the user's capabilities.
	 * Only a plugin that decides per recipe (map_meta_cap or user_has_cap) can differ. Users who
	 * may edit the recipes of others and read private ones (editors, administrators) take the SQL
	 * path; everybody else is checked recipe by recipe. A site whose plugins restrict editors
	 * or administrators per recipe can turn the check on for them with the
	 * wprm_manage_verify_recipe_access filter. Rows shown are checked on the real recipe for
	 * everybody, and every write checks again.
	 *
	 * @since    20.0.0
	 */
	public static function needs_recipe_check() {
		$user_id = get_current_user_id();
		$key = 'needs_check|' . $user_id;

		if ( ! isset( self::$request_cache[ $key ] ) ) {
			$post_type = get_post_type_object( WPRM_POST_TYPE );
			$trusted = $post_type && current_user_can( $post_type->cap->edit_others_posts ) && current_user_can( $post_type->cap->read_private_posts );

			/**
			 * Whether the Manage page checks every recipe in a list on the real recipe for this
			 * user, so a plugin that allows or denies per recipe is followed in counts and
			 * "select all" too. Default: everybody who may not edit the recipes of others and
			 * read private ones.
			 *
			 * @since 20.0.0
			 * @param bool    $verify Whether to check recipe by recipe.
			 * @param WP_User $user   Current user.
			 */
			self::$request_cache[ $key ] = (bool) apply_filters( 'wprm_manage_verify_recipe_access', ! $trusted, wp_get_current_user() );
		}

		return self::$request_cache[ $key ];
	}

	/**
	 * The recipes a set of Manage parameters leaves for the current user, in the table's order,
	 * each checked with WordPress on the real recipe. The permission SQL gives the candidates,
	 * by status and owner: a plugin that takes something away per recipe is followed, one that
	 * gives a user more than their role isn't (docs/plans/archive/20.0.0-manage-page.md).
	 *
	 * At most VERIFY_LIMIT candidates are checked. The rest is only counted, so `count` is then
	 * an estimate (`approximate`); `ids` only ever holds checked recipes, `rest` the unchecked
	 * candidates after them, for the pages past the limit (whose rows are checked one by one).
	 * Each list is made once per request; without $need_ids only its count is kept.
	 *
	 * @since    20.0.0
	 * @param    array   $params     Manage page parameters (page and pageSize are ignored).
	 * @param    string  $capability read_post or edit_post.
	 * @param    boolean $need_ids   Whether the IDs are needed, or only the count.
	 * @return   array { count: int, approximate: bool, ids?: int[], rest?: int[] }
	 */
	private static function verified_recipes( $params, $capability, $need_ids ) {
		// Rows, totals and counts of one request often ask for the same list.
		unset( $params['page'], $params['pageSize'] );
		$params['manage_permissions'] = $capability;
		if ( ! $need_ids ) {
			unset( $params['sorted'] );
		}
		$key = 'verified|' . md5( wp_json_encode( array( get_current_user_id(), $capability, $params ) ) );

		if ( isset( self::$request_cache[ $key ] ) && ( ! $need_ids || isset( self::$request_cache[ $key ]['ids'] ) ) ) {
			return self::$request_cache[ $key ];
		}

		$args = self::get_recipe_query_args( $params );
		$args['fields'] = 'ids';
		$args['posts_per_page'] = -1;
		$args['nopaging'] = true;
		$args['no_found_rows'] = true;
		$args['update_post_meta_cache'] = false;
		$args['update_post_term_cache'] = false;
		unset( $args['offset'] );
		if ( ! isset( $params['sorted'] ) ) {
			$args['orderby'] = 'ID';
			$args['order'] = 'DESC';
		}

		$query = self::run_recipe_query( $args );
		$candidates = array_map( 'intval', $query->posts );
		unset( $query );

		$limit = max( 1, intval( apply_filters( 'wprm_manage_verify_limit', self::VERIFY_LIMIT ) ) );
		$rest = count( $candidates ) > $limit ? array_slice( $candidates, $limit ) : array();
		$allowed = array();

		// A few hundred at a time, so a long list doesn't keep every post in memory.
		$forget = ! wp_using_ext_object_cache();
		foreach ( array_chunk( array_slice( $candidates, 0, $limit ), 500 ) as $chunk ) {
			$uncached = $forget ? array_values( array_filter( $chunk, function( $id ) {
				return false === wp_cache_get( $id, 'posts' );
			} ) ) : array();

			_prime_post_caches( $chunk, false, false );

			foreach ( $chunk as $id ) {
				if ( self::current_user_can_for_recipe( $capability, $id ) ) {
					$allowed[] = $id;
				}
			}

			foreach ( $uncached as $id ) {
				wp_cache_delete( $id, 'posts' );
			}
		}
		unset( $candidates );

		$result = array(
			'count' => count( $allowed ) + count( $rest ),
			'approximate' => ! empty( $rest ),
		);
		if ( $need_ids ) {
			$result['ids'] = $allowed;
			$result['rest'] = $rest;
		}

		self::$request_cache[ $key ] = $result;
		return $result;
	}

	/**
	 * The candidate IDs of one page of a verified list: checked ones first, then the unchecked
	 * ones past VERIFY_LIMIT (whose rows query_recipes() checks one by one).
	 *
	 * @since    20.0.0
	 * @param    array $matching  Result of verified_recipes() with IDs.
	 * @param    int   $page      Page, from 0.
	 * @param    int   $page_size Rows per page, 0 or less for every row.
	 * @return   int[]
	 */
	private static function page_of_candidates( $matching, $page, $page_size ) {
		if ( $page_size <= 0 ) {
			return array_merge( $matching['ids'], $matching['rest'] );
		}

		$offset = $page * $page_size;
		$checked = count( $matching['ids'] );
		$ids = array_slice( $matching['ids'], $offset, $page_size );

		if ( count( $ids ) < $page_size && $matching['rest'] ) {
			$ids = array_merge( $ids, array_slice( $matching['rest'], max( 0, $offset - $checked ), $page_size - count( $ids ) ) );
		}

		return $ids;
	}

	/**
	 * What a user must be able to do with a recipe to see it on the Manage page: read it, or
	 * edit it when the site hides recipes a user can't edit (manage_page_show_uneditable).
	 *
	 * @since    20.0.0
	 * @return   string Meta capability.
	 */
	public static function manage_capability() {
		return false === WPRM_Settings::get( 'manage_page_show_uneditable' ) ? 'edit_post' : 'read_post';
	}

	/**
	 * Name of the term a fixed filter (#/recipe/ingredient=12) is on, for its chip. Empty when
	 * the filter is not on a term of a recipe taxonomy, as in get_recipe_query_args().
	 *
	 * @since    20.0.0
	 * @param    array $params Request parameters.
	 */
	private static function fixed_filter_term_name( $params ) {
		$filter = isset( $params['filter'] ) ? $params['filter'] : false;
		if ( ! is_array( $filter ) || 2 !== count( $filter ) || ! is_string( $filter[0] ) || ! is_scalar( $filter[1] ) ) {
			return '';
		}

		$taxonomy = 'wprm_' . $filter[0];
		$term_id = intval( $filter[1] );
		if ( ! $term_id || ! taxonomy_exists( $taxonomy ) ) {
			return '';
		}

		$term = get_term( $term_id, $taxonomy );
		return $term && ! is_wp_error( $term ) ? html_entity_decode( $term->name, ENT_QUOTES | ENT_HTML5, 'UTF-8' ) : '';
	}

	/**
	 * Post statuses the Manage page lists.
	 *
	 * @since    20.0.0
	 */
	private static function manage_statuses() {
		// Exclude recipe submissions.
		$post_status = array( 'publish', 'future', 'draft', 'private' );
		if ( ! WPRM_Addons::is_active( 'recipe-submission' ) ) {
			$post_status[] = 'pending';
		}
		return $post_status;
	}

	/**
	 * Whether the current user may edit every recipe they may read: then the recipes they can only
	 * view need no count of their own (there are none).
	 *
	 * @since    20.0.0
	 */
	public static function can_edit_all_readable() {
		return ! self::needs_recipe_check() && self::permission_where( 'read_post' ) === self::permission_where( 'edit_post' );
	}

	/**
	 * The recipes the current user may see (read_post) or change (edit_post), as SQL on the posts
	 * table, so rows, counts, pages and "select all" agree.
	 *
	 * Per status, it asks WordPress the same capability question it asks for a single recipe,
	 * once for a recipe of someone else and once for the user's own: an author sees their own
	 * drafts, an editor everybody's. So it follows the roles and capabilities of the site,
	 * including plugins that change a role. A plugin that decides per post can't be known in
	 * a query: for users that are checked (needs_recipe_check()), rows, counts and ids are checked
	 * recipe by recipe (verified_recipes()), and bulk edit checks each recipe it changes.
	 *
	 * @since    20.0.0
	 * @param    string $capability read_post or edit_post.
	 * @return   string SQL condition.
	 */
	public static function permission_where( $capability ) {
		global $wpdb;

		$user_id = get_current_user_id();
		$key = 'where|' . $capability . '|' . $user_id;

		if ( ! isset( self::$request_cache[ $key ] ) ) {
			$clauses = array();

			foreach ( self::manage_statuses() as $status ) {
				$all = self::user_can_for_status( $capability, $status, false );
				$own = $user_id && self::user_can_for_status( $capability, $status, true );

				// Reading a recipe behind a password takes being able to edit it (see
				// current_user_can_for_recipe()).
				$edit_all = 'read_post' !== $capability || self::user_can_for_status( 'edit_post', $status, false );
				$edit_own = 'read_post' !== $capability || ( $user_id && self::user_can_for_status( 'edit_post', $status, true ) );

				if ( $all && $edit_all ) {
					$clauses[] = $wpdb->prepare( "{$wpdb->posts}.post_status = %s", $status );
				} elseif ( $all && $edit_own ) {
					$clauses[] = $wpdb->prepare( "( {$wpdb->posts}.post_status = %s AND ( {$wpdb->posts}.post_password = '' OR {$wpdb->posts}.post_author = %d ) )", $status, $user_id );
				} elseif ( $all ) {
					$clauses[] = $wpdb->prepare( "( {$wpdb->posts}.post_status = %s AND {$wpdb->posts}.post_password = '' )", $status );
				} elseif ( $own && $edit_own ) {
					$clauses[] = $wpdb->prepare( "( {$wpdb->posts}.post_status = %s AND {$wpdb->posts}.post_author = %d )", $status, $user_id );
				} elseif ( $own ) {
					$clauses[] = $wpdb->prepare( "( {$wpdb->posts}.post_status = %s AND {$wpdb->posts}.post_author = %d AND {$wpdb->posts}.post_password = '' )", $status, $user_id );
				}
			}

			self::$request_cache[ $key ] = $clauses ? '( ' . implode( ' OR ', $clauses ) . ' )' : '1 = 0';
		}

		return self::$request_cache[ $key ];
	}

	/**
	 * Whether the current user has a capability for a recipe, as the Manage page asks it.
	 *
	 * WordPress lets everybody who may read a published recipe read one behind a password too:
	 * the password guards its content on the site. The Manage page shows that content, so here
	 * reading such a recipe takes being able to edit it. permission_where() says the same in SQL.
	 *
	 * @since    20.0.0
	 * @param    string $capability read_post, edit_post or delete_post.
	 * @param    int    $id         Recipe ID.
	 */
	public static function current_user_can_for_recipe( $capability, $id ) {
		if ( ! current_user_can( $capability, $id ) ) {
			return false;
		}

		if ( 'read_post' === $capability ) {
			$post = get_post( $id );

			if ( $post instanceof WP_Post && '' !== $post->post_password && ! current_user_can( 'edit_post', $id ) ) {
				return false;
			}
		}

		return true;
	}

	/**
	 * Whether the current user has a meta capability for a recipe with this status, of their own
	 * or of someone else. Asked with a recipe that only exists in memory.
	 *
	 * @since    20.0.0
	 * @param    string  $capability read_post, edit_post or delete_post.
	 * @param    string  $status     Post status.
	 * @param    boolean $own        A recipe of the current user.
	 */
	private static function user_can_for_status( $capability, $status, $own ) {
		// For someone else's recipe that is neither public nor private (a draft, pending,
		// scheduled), WordPress answers read_post with edit_post on the stored post, which a
		// recipe in memory isn't (map_meta_cap()). Ask that question directly.
		if ( 'read_post' === $capability && ! $own ) {
			$status_object = get_post_status_object( $status );

			if ( $status_object && ! $status_object->public && ! $status_object->private ) {
				return self::user_can_for_status( 'edit_post', $status, false );
			}
		}

		// An ID no post and no option has: WordPress asks for more when a post is the page for
		// the privacy policy, the posts page or the front page, and compares the ID with the
		// number of those options, which is 0 when none is set.
		$post = new WP_Post( (object) array(
			'ID' => -1,
			'post_type' => WPRM_POST_TYPE,
			'post_status' => $status,
			'post_author' => $own ? (string) get_current_user_id() : '0',
			'filter' => 'raw',
		) );

		return current_user_can( $capability, $post );
	}

	/**
	 * Most count sets one request may ask for: views and the choices of one filter.
	 *
	 * @since    20.0.0
	 */
	const MAX_COUNT_SETS = 40;

	/**
	 * Most recipes whose checks one request brings up to date before it uses them.
	 *
	 * @since    20.0.0
	 */
	const CHECKS_REFRESH_LIMIT = 50;

	/**
	 * Most recipes whose failed checks are looked at one by one, to count and name them.
	 *
	 * @since    20.0.0
	 */
	const FAILED_LOOKUP = 100;

	/**
	 * Whether a request filters or sorts on the stored checks, itself or in one of its count sets.
	 *
	 * @since    20.0.0
	 * @param    array $params Manage page parameters.
	 */
	private static function uses_checks( $params ) {
		$sets = array( $params );
		if ( ! empty( $params['count_sets'] ) && is_array( $params['count_sets'] ) ) {
			$sets = array_merge( $sets, array_slice( array_values( $params['count_sets'] ), 0, self::MAX_COUNT_SETS ) );
		}

		foreach ( $sets as $set ) {
			if ( ! is_array( $set ) ) {
				continue;
			}
			if ( isset( $set['sorted'][0]['id'] ) && 'seo' === $set['sorted'][0]['id'] ) {
				return true;
			}
			if ( isset( $set['filter'] ) && is_array( $set['filter'] ) && isset( $set['filter'][0] ) && 'seo' === $set['filter'][0] ) {
				return true;
			}
			if ( isset( $set['filtered'] ) && is_array( $set['filtered'] ) ) {
				foreach ( $set['filtered'] as $filter ) {
					if ( is_array( $filter ) && isset( $filter['id'] ) && 'seo' === $filter['id'] ) {
						return true;
					}
				}
			}
		}

		return false;
	}

	/**
	 * Meta key that marks a recipe whose checks could not be made with the current settings: its
	 * value is WPRM_Seo_Checker::signature(). Such a recipe isn't pending (it would be tried
	 * forever) and isn't done: the page says it could not be checked.
	 *
	 * @since    20.0.0
	 */
	const CHECK_FAILED_META = 'wprm_seo_failed';

	/**
	 * Option that says a request is making checks right now, so only one request at a time does.
	 *
	 * @since    20.0.0
	 */
	const CHECKS_LOCK = 'wprm_manage_checks_running';

	/**
	 * Option that says no recipe on the site has checks still to make: its value is the
	 * WPRM_Seo_Checker::signature() they were made with. Saves looking through the stored checks
	 * of every recipe on each load; anything that can change that removes it (init()).
	 *
	 * @since    20.0.0
	 */
	const CHECKS_DONE = 'wprm_manage_checks_done';

	/**
	 * Whether no recipe on the site has checks still to make. Looked up once, then remembered.
	 *
	 * @since    20.0.0
	 */
	private static function checks_done() {
		$signature = WPRM_Seo_Checker::signature();
		if ( $signature === get_option( self::CHECKS_DONE ) ) {
			return true;
		}

		// Any recipe, whoever may see it.
		$args = self::outdated_checks_args( false, 1, false );
		$args['no_found_rows'] = true;
		if ( self::run_recipe_query( $args )->posts ) {
			return false;
		}

		update_option( self::CHECKS_DONE, $signature, false );
		return true;
	}

	/**
	 * A recipe's stored checks changed, or whether they could be made.
	 *
	 * @since    20.0.0
	 * @param    mixed  $meta_ids  Meta IDs.
	 * @param    int    $object_id Post ID.
	 * @param    string $meta_key  Meta key.
	 */
	public static function checks_meta_changed( $meta_ids, $object_id, $meta_key ) {
		if ( 'wprm_seo' === $meta_key || self::CHECK_FAILED_META === $meta_key ) {
			self::forget_checks_done();
		}
	}

	/**
	 * A recipe came back from the trash, or was published or unpublished.
	 *
	 * @since    20.0.0
	 * @param    string  $new_status New status.
	 * @param    string  $old_status Old status.
	 * @param    WP_Post $post       Post.
	 */
	public static function checks_status_changed( $new_status, $old_status, $post ) {
		if ( $new_status !== $old_status && $post instanceof WP_Post && WPRM_POST_TYPE === $post->post_type ) {
			self::forget_checks_done();
		}
	}

	/**
	 * The site is no longer known to be checked.
	 *
	 * @since    20.0.0
	 */
	public static function forget_checks_done() {
		if ( false !== get_option( self::CHECKS_DONE ) ) {
			delete_option( self::CHECKS_DONE );
		}
	}

	/**
	 * The checks state of a request that doesn't use the checks.
	 *
	 * @since    20.0.0
	 */
	private static function no_checks_state() {
		return array(
			'checks_pending' => 0,
			'checks_failed' => 0,
			'checks_failed_names' => array(),
			'checks_busy' => false,
		);
	}

	/**
	 * Whether making the checks of this recipe failed with the current settings.
	 *
	 * @since    20.0.0
	 * @param    int $recipe_id Recipe ID.
	 */
	private static function check_failed( $recipe_id ) {
		return WPRM_Seo_Checker::signature() === get_post_meta( $recipe_id, self::CHECK_FAILED_META, true );
	}

	/**
	 * Query args for the recipes this user may see that have no current checks: never made,
	 * made with other settings, or (with $failed) the ones that could not be made.
	 *
	 * @since    20.0.0
	 * @param    boolean $failed      The ones that failed instead of the ones still to do.
	 * @param    int     $limit       Most IDs to return.
	 * @param    boolean $permissions Only the ones this user may see.
	 */
	private static function outdated_checks_args( $failed, $limit, $permissions = true ) {
		$signature = WPRM_Seo_Checker::signature();
		$args = self::get_recipe_query_args( array(
			'page' => 0,
			'pageSize' => $limit,
			'manage_permissions' => $permissions,
		) );
		$args['fields'] = 'ids';
		$args['orderby'] = 'ID';
		$args['order'] = 'DESC';
		$args['update_post_meta_cache'] = false;
		$args['update_post_term_cache'] = false;
		$args['meta_query'][] = array(
			'relation' => 'OR',
			array(
				'key' => 'wprm_seo',
				'compare' => 'NOT EXISTS',
			),
			array(
				'key' => 'wprm_seo',
				'compare' => 'NOT LIKE',
				'value' => 's:9:"signature";s:32:"' . $signature . '";',
			),
		);

		if ( $failed ) {
			$args['meta_query'][] = array(
				'key' => self::CHECK_FAILED_META,
				'value' => $signature,
			);
		} else {
			$args['meta_query'][] = self::not_failed_checks_query();
		}

		return $args;
	}

	/**
	 * Bring the stored checks of recipes this user may see up to date, when they were never made
	 * or were made with other settings (WPRM_Seo_Checker::is_outdated()), at most
	 * CHECKS_REFRESH_LIMIT of them and for at most 3 seconds. The Checks filter and sort work on
	 * what is stored, so a recipe without current checks would otherwise be missing from
	 * "Needs attention".
	 *
	 * Only one request at a time makes checks (CHECKS_LOCK): a page asks its view counts to only
	 * report (report_checks) while its rows make them, but another tab may be open. A request
	 * that finds another one busy only says how far it got.
	 *
	 * A recipe whose checks can't be made (an error, or they are not stored) is marked with
	 * CHECK_FAILED_META. It isn't tried again until the settings change, it is saved, or the
	 * user asks to try again (forget_failed_checks()).
	 *
	 * @since    20.0.0
	 * @param    array $params Manage page parameters.
	 * @return   array checks_pending, checks_failed, checks_failed_names and checks_busy.
	 */
	public static function refresh_outdated_checks( $params ) {
		// On most loads every check is up to date.
		if ( self::checks_done() ) {
			return self::checks_state( false, 0 );
		}

		$query = self::run_recipe_query( self::outdated_checks_args( false, self::CHECKS_REFRESH_LIMIT ) );
		$pending = intval( $query->found_posts );
		$busy = false;
		$lock = false;

		if ( 0 < $pending ) {
			$lock = self::lock_checks();
			$busy = ! $lock;
		}

		if ( 0 < $pending && ! $busy ) {
			try {
				$started = microtime( true );

				foreach ( array_map( 'intval', $query->posts ) as $id ) {
					$made = false;
					try {
						WPRM_Seo_Checker::update_seo_for( $id );
						$made = ! WPRM_Seo_Checker::is_outdated( get_post_meta( $id, 'wprm_seo', true ) );
					} catch ( Throwable $error ) {
						$made = false;
					}

					if ( $made ) {
						delete_post_meta( $id, self::CHECK_FAILED_META );
					} else {
						update_post_meta( $id, self::CHECK_FAILED_META, WPRM_Seo_Checker::signature() );
					}

					// Never more than a few seconds of one request.
					if ( microtime( true ) - $started > 3 ) {
						break;
					}
				}
			} finally {
				self::unlock_checks( $lock );
			}

			// Count again what is left.
			$pending = null;
		}

		return self::checks_state( $busy, $pending );
	}

	/**
	 * How far the checks of the recipes this user may see are.
	 *
	 * @since    20.0.0
	 * @param    bool     $busy    Whether another request was making checks.
	 * @param    int|null $pending Recipes still to check, when already counted.
	 * @return   array checks_pending, checks_failed, checks_failed_names and checks_busy.
	 */
	private static function checks_state( $busy, $pending = null ) {
		if ( null === $pending ) {
			$pending = self::checks_done() ? 0 : intval( self::run_recipe_query( self::outdated_checks_args( false, 1 ) )->found_posts );
		}

		// Recipes whose checks could not be made are rare: only look for them when there are any.
		// Only the ones that pass the same check on the real recipe as the rows are counted and
		// named (the first FAILED_LOOKUP; past that the count is the query's).
		global $wpdb;
		$any_failed = $wpdb->get_var( $wpdb->prepare( "SELECT post_id FROM {$wpdb->postmeta} WHERE meta_key = %s AND meta_value = %s LIMIT 1", self::CHECK_FAILED_META, WPRM_Seo_Checker::signature() ) );
		$failed_count = 0;
		$failed_names = array();

		if ( $any_failed ) {
			$failed = self::run_recipe_query( self::outdated_checks_args( true, self::FAILED_LOOKUP ) );
			$capability = self::manage_capability();
			$readable = array_values( array_filter( array_map( 'intval', $failed->posts ), function( $id ) use ( $capability ) {
				return current_user_can( $capability, $id );
			} ) );

			$failed_count = intval( $failed->found_posts ) > self::FAILED_LOOKUP ? intval( $failed->found_posts ) : count( $readable );
			$failed_names = array_map( function( $id ) {
				$name = get_the_title( $id );
				return $name ? wp_strip_all_tags( $name ) : '#' . $id;
			}, array_slice( $readable, 0, 5 ) );
		}

		return array(
			'checks_pending' => $pending,
			'checks_failed' => $failed_count,
			'checks_failed_names' => $failed_names,
			'checks_busy' => $busy,
		);
	}

	/**
	 * Meta query that leaves out recipes whose checks could not be made with the current
	 * settings: what is stored for them is old, so they match no Checks filter (and are not in
	 * the counts and full-set actions of one). The page lists them under its "could not be
	 * checked" notice instead.
	 *
	 * @since    20.0.0
	 */
	private static function not_failed_checks_query() {
		return array(
			'relation' => 'OR',
			array(
				'key' => self::CHECK_FAILED_META,
				'compare' => 'NOT EXISTS',
			),
			array(
				'key' => self::CHECK_FAILED_META,
				'compare' => '!=',
				'value' => WPRM_Seo_Checker::signature(),
			),
		);
	}

	/**
	 * Try again to make the checks that could not be made, of the recipes this user may see.
	 *
	 * @since    20.0.0
	 */
	private static function forget_failed_checks() {
		$args = self::outdated_checks_args( true, self::MAX_IDS );
		$args['no_found_rows'] = true;
		$query = self::run_recipe_query( $args );

		foreach ( array_map( 'intval', $query->posts ) as $id ) {
			delete_post_meta( $id, self::CHECK_FAILED_META );
		}
	}

	/**
	 * Take the checks lock: an option that only one request can add (INSERT IGNORE on its
	 * unique name), holding "<time>|<token>". A lock older than 30 seconds belongs to a request
	 * that died, or took too long: another request may take it over.
	 *
	 * @since    20.0.0
	 * @return   string|false The value this request holds the lock with, false when it doesn't.
	 */
	private static function lock_checks() {
		global $wpdb;

		for ( $attempt = 0; $attempt < 2; $attempt++ ) {
			$value = time() . '|' . wp_generate_password( 12, false );
			$added = $wpdb->query( $wpdb->prepare( "INSERT IGNORE INTO {$wpdb->options} ( option_name, option_value, autoload ) VALUES ( %s, %s, 'off' )", self::CHECKS_LOCK, $value ) );

			if ( 1 === intval( $added ) ) {
				return $value;
			}

			$held = (string) $wpdb->get_var( $wpdb->prepare( "SELECT option_value FROM {$wpdb->options} WHERE option_name = %s", self::CHECKS_LOCK ) );
			$since = intval( $held );
			if ( '' === $held || $since >= time() - 30 ) {
				return false;
			}
			// Only the stale lock that was read: a request that took it over meanwhile keeps its own.
			$wpdb->query( $wpdb->prepare( "DELETE FROM {$wpdb->options} WHERE option_name = %s AND option_value = %s", self::CHECKS_LOCK, $held ) );
		}

		return false;
	}

	/**
	 * Give the checks lock back, if this request still holds it: one that ran past 30 seconds
	 * may have lost it to another request, whose lock stays.
	 *
	 * @since    20.0.0
	 * @param    string $value The value lock_checks() returned.
	 */
	private static function unlock_checks( $value ) {
		global $wpdb;
		$wpdb->query( $wpdb->prepare( "DELETE FROM {$wpdb->options} WHERE option_name = %s AND option_value = %s", self::CHECKS_LOCK, $value ) );
		wp_cache_delete( self::CHECKS_LOCK, 'options' );
	}

	/** Intersect selections and filters. An empty post__in would match every recipe. */
	private static function restrict_to_ids( $args, $ids ) {
		if ( isset( $args['post__in'] ) ) {
			$ids = array_intersect( $args['post__in'], $ids );
		}
		$args['post__in'] = $ids ? array_values( $ids ) : array( 0 );
		return $args;
	}

	/** Build the same query for table rows and an editable queue snapshot. */
	private static function get_recipe_query_args( $params ) {
		$page = isset( $params['page'] ) ? intval( $params['page'] ) : 0;
		$page_size = isset( $params['pageSize'] ) ? intval( $params['pageSize'] ) : 25;
		$sorted = isset( $params['sorted'] ) ? $params['sorted'] : array( array( 'id' => 'id', 'desc' => true ) );
		$filtered = isset( $params['filtered'] ) && is_array( $params['filtered'] ) ? $params['filtered'] : array();
		$fixed_filter = isset( $params['filter'] ) ? $params['filter'] : false;
		$search = isset( $params['search'] ) && is_string( $params['search'] ) ? trim( $params['search'] ) : '';

		// Starting query args.
		$args = array(
			'post_type' => WPRM_POST_TYPE,
			'post_status' => self::manage_statuses(),
			'posts_per_page' => $page_size,
			'offset' => $page * $page_size,
			'meta_query' => array(
				'relation' => 'AND',
			),
			'tax_query' => array(),
			'lang' => '',
		);

		// Order.
		$args['order'] = $sorted[0]['desc'] ? 'DESC' : 'ASC';
		switch( $sorted[0]['id'] ) {
			case 'date':
				$args['orderby'] = 'date';
				break;
			case 'seo':
				// Recipes without stored checks stay in the list, after the others.
				$args = WPRM_Manage_Sort::by_meta( $args, 'wprm_seo_priority', true );
				break;
			case 'slug':
				$args['orderby'] = 'post_name';
				break;
			case 'name':
				$args['orderby'] = 'title';
				break;
			case 'pin_image_repin_id':
				$args = WPRM_Manage_Sort::by_meta( $args, 'wprm_pin_image_repin_id', false );
				break;
			case 'post_author':
				$args['orderby'] = 'post_author';
				break;
			case 'type':
				$args = WPRM_Manage_Sort::by_meta( $args, 'wprm_type', false );
				break;
			case 'author_display':
				$args = WPRM_Manage_Sort::by_meta( $args, 'wprm_author_display', false );
				break;
			case 'parent_post_id':
				$args = WPRM_Manage_Sort::by_meta( $args, 'wprm_parent_post_id', true );
				break;
			case 'parent_post':
				// The name of the parent post, as far as the user may read it.
				$args = WPRM_Manage_Parent_Posts::sort_by_name( $args );
				break;
			case 'rating':
				$args = WPRM_Manage_Sort::by_meta( $args, 'wprm_rating_average', true );
				break;
			case 'rating_count':
				$args = WPRM_Manage_Sort::by_meta( $args, 'wprm_rating_count', true );
				break;
			case 'prep_time':
				$args = WPRM_Manage_Sort::by_meta( $args, 'wprm_prep_time', true );
				break;
			case 'cook_time':
				$args = WPRM_Manage_Sort::by_meta( $args, 'wprm_cook_time', true );
				break;
			case 'custom_time':
				$args = WPRM_Manage_Sort::by_meta( $args, 'wprm_custom_time', true );
				break;
			case 'total_time':
				$args = WPRM_Manage_Sort::by_meta( $args, 'wprm_total_time', true );
				break;
			case 'servings_nutrition':
				$args = WPRM_Manage_Sort::by_meta( $args, 'wprm_servings_nutrition', true );
				break;
			case 'cost':
				$args = WPRM_Manage_Sort::by_meta( $args, 'wprm_cost' );
				break;
			case 'servings':
				$args = WPRM_Manage_Sort::by_meta( $args, 'wprm_servings', true );
				break;
			default:
				// Check if nutrient. 
				if ( 'nutrition_' === substr( $sorted[0]['id'], 0, 10 ) ) {
					$nutrient = substr( $sorted[0]['id'], 10 );

					$args = WPRM_Manage_Sort::by_meta( $args, 'wprm_nutrition_' . $nutrient, true );
					break;
				}

				// Check if custom field. 
				if ( 'custom_field_' === substr( $sorted[0]['id'], 0, 13 ) ) {
					$custom_field_key = substr( $sorted[0]['id'], 13 );

					$args = WPRM_Manage_Sort::by_meta( $args, 'wprm_custom_field_' . $custom_field_key, false );
					break;
				}

				// Default to order by ID.
			 	$args['orderby'] = 'ID';
		}

		// Filter.
		if ( $filtered ) {
			foreach ( $filtered as $filter ) {
				if ( is_array( $filter ) && isset( $filter['id'] ) && is_string( $filter['id'] ) && isset( $filter['value'] ) ) {
					$args = self::update_args_for_filter( $args, $filter['id'], $filter['value'] );
				}
			}
		}

		// The search box: name, ID, ingredient and parent post (see api_manage_recipes_query_where).
		if ( '' !== $search ) {
			$args['wprm_search'] = substr( $search, 0, 200 );
		}

		// Only the recipes the current user may see on the Manage page, or change (see permission_where()).
		$capability = self::permission_for( $params );
		if ( $capability ) {
			$args['wprm_permission'] = $capability;
		}

		// Only these recipes, like the rows ticked in the table.
		if ( isset( $params['ids'] ) && is_array( $params['ids'] ) ) {
			$ids = array_filter( array_map( 'absint', array_slice( $params['ids'], 0, self::MAX_IDS ) ) );
			$args = self::restrict_to_ids( $args, $ids );
		}

		// Extra fixed filter.
		if ( false !== $fixed_filter && is_array( $fixed_filter ) && 2 === count( $fixed_filter ) ) {
			$taxonomy = 'wprm_' . $fixed_filter[0];
			$term_id = intval( $fixed_filter[1] );

			if ( $term_id && taxonomy_exists( $taxonomy ) ) {
				$args['tax_query'][] = array(
					'taxonomy' => $taxonomy,
					'field' => 'term_id',
					'terms' => $term_id,
				);
			} else {
				$args = self::update_args_for_filter( $args, $fixed_filter[0], urldecode( $fixed_filter[1] ) );
			}
		}

		if ( ! empty( $args['wprm_instruction_filters'] ) ) {
			$args = WPRM_Manage_Instructions::filter_args( $args, $args['wprm_instruction_filters'] );
		}
		return $args;
	}

	/** Keep multilingual query scoping identical for both paths. */
	private static function run_recipe_query( $args ) {
		// Make sure all recipes show up when using WPML, unless filtering by language.
		$filtering_by_language = isset( $args['lang'] ) && $args['lang'];
		$wpml_language_scope = false;
		$previous_language = false;

		if ( $filtering_by_language ) {
			$multilingual = WPRM_Compatibility::multilingual();

			if ( $multilingual && 'wpml' === $multilingual['plugin'] ) {
				$wpml_language_scope = true;
				$previous_language = WPRM_Compatibility::switch_language_context( $args['lang'] );
			}
		}

		global $wpml_query_filter;
		$wpml_query_filters_removed = $wpml_query_filter && ! $filtering_by_language;

		try {
			if ( $wpml_query_filters_removed ) {
				remove_filter( 'posts_join', array( $wpml_query_filter, 'posts_join_filter' ), 10, 2 );
				remove_filter( 'posts_where', array( $wpml_query_filter, 'posts_where_filter' ), 10, 2 );
			}

			add_filter( 'posts_where', array( __CLASS__, 'api_manage_recipes_query_where' ), 10, 2 );
			$query = new WP_Query( $args );
		} finally {
			remove_filter( 'posts_where', array( __CLASS__, 'api_manage_recipes_query_where' ), 10, 2 );

			if ( $wpml_query_filters_removed ) {
				add_filter( 'posts_join', array( $wpml_query_filter, 'posts_join_filter' ), 10, 2 );
				add_filter( 'posts_where', array( $wpml_query_filter, 'posts_where_filter' ), 10, 2 );
			}

			if ( $wpml_language_scope ) {
				WPRM_Compatibility::restore_language_context( $previous_language );
			}
		}

		return $query;
	}

	/**
	 * Prime caches for related objects used while hydrating manage rows.
	 *
	 * @since    10.0.0
	 * @param    array $posts Posts returned for the current manage page.
	 */
	private static function prime_recipe_manage_caches( $posts ) {
		if ( empty( $posts ) ) {
			return;
		}

		$post_ids = wp_list_pluck( $posts, 'ID' );
		$post_ids = array_values( array_unique( array_filter( array_map( 'intval', $post_ids ) ) ) );

		if ( empty( $post_ids ) ) {
			return;
		}

		update_meta_cache( 'post', $post_ids );
		update_object_term_cache( $post_ids, WPRM_POST_TYPE );

		$parent_post_ids = array();
		$attachment_ids = array();
		$user_ids = array();

		foreach ( $posts as $post ) {
			$post_id = intval( $post->ID );

			if ( ! empty( $post->post_author ) ) {
				$user_ids[] = intval( $post->post_author );
			}

			$parent_post_id = intval( get_post_meta( $post_id, 'wprm_parent_post_id', true ) );
			if ( $parent_post_id ) {
				$parent_post_ids[] = $parent_post_id;
			}

			$image_id = intval( get_post_meta( $post_id, '_thumbnail_id', true ) );
			if ( $image_id ) {
				$attachment_ids[] = $image_id;
			}

			$pin_image_id = intval( get_post_meta( $post_id, 'wprm_pin_image_id', true ) );
			if ( $pin_image_id ) {
				$attachment_ids[] = $pin_image_id;
			}

			$submission_user = WPRM_Meta_Storage::read_post_meta_array( $post_id, 'wprm_submission_user', 'submission_user' );
			if ( is_array( $submission_user ) && ! empty( $submission_user['id'] ) ) {
				$user_ids[] = intval( $submission_user['id'] );
			}
		}

		$parent_post_ids = array_values( array_unique( array_filter( array_map( 'intval', $parent_post_ids ) ) ) );
		if ( ! empty( $parent_post_ids ) ) {
			if ( function_exists( '_prime_post_caches' ) ) {
				_prime_post_caches( $parent_post_ids, false, true );
			} else {
				update_meta_cache( 'post', $parent_post_ids );
				foreach ( $parent_post_ids as $parent_post_id ) {
					get_post( $parent_post_id );
				}
			}

			if ( WPRM_Settings::get( 'recipe_image_use_featured' ) ) {
				foreach ( $parent_post_ids as $parent_post_id ) {
					$parent_image_id = intval( get_post_meta( $parent_post_id, '_thumbnail_id', true ) );
					if ( $parent_image_id ) {
						$attachment_ids[] = $parent_image_id;
					}
				}
			}
		}

		$attachment_ids = array_values( array_unique( array_filter( array_map( 'intval', $attachment_ids ) ) ) );
		if ( ! empty( $attachment_ids ) ) {
			if ( function_exists( '_prime_post_caches' ) ) {
				_prime_post_caches( $attachment_ids, false, true );
			} else {
				update_meta_cache( 'post', $attachment_ids );
				foreach ( $attachment_ids as $attachment_id ) {
					get_post( $attachment_id );
				}
			}
		}

		$user_ids = array_values( array_unique( array_filter( array_map( 'intval', $user_ids ) ) ) );
		if ( ! empty( $user_ids ) && function_exists( 'cache_users' ) ) {
			cache_users( $user_ids );
		}
	}

	/**
	 * Filter the where recipes query.
	 *
	 * @since    8.0.0
	 */
	public static function update_args_for_filter( $args, $filter, $value ) {
		switch( $filter ) {
			case 'recipe_check':
				// Reuse the report across saved view counts in this request, never across users.
				$kind = in_array( $value, array( 'multiple', 'duplicate' ), true ) ? $value : 'fields';
				$key = 'recipe_checks_' . get_current_user_id() . '_' . $kind;
				if ( ! isset( self::$request_cache[ $key ] ) ) {
					self::$request_cache[ $key ] = WPRM_Recipe_Checks::view_groups( $kind );
				}
				$ids = is_string( $value ) ? ( self::$request_cache[ $key ][ $value ] ?? array() ) : array();
				$args = self::restrict_to_ids( $args, $ids );
				break;
			case 'seo':
				$seo_types = array(
					'bad' 		=> 5,
					'warning' 	=> 10,
					'rating' 	=> 15,
					'good' 		=> 20,
					'other' 	=> 25,
				);
				if ( is_string( $value ) && 0 === strpos( $value, 'missing:' ) ) {
					// Checks: recipes missing any of these (docs/plans/archive/20.0.0-manage-page.md, decision 9).
					$args['meta_query'][] = self::checks_filter( explode( ',', substr( $value, 8 ) ) );
					$args['meta_query'][] = self::not_failed_checks_query();
				} elseif ( 'all' !== $value && is_string( $value ) && array_key_exists( $value, $seo_types ) ) {
					$args['meta_query'][] = array(
						'key' => 'wprm_seo_priority',
						'value' => $seo_types[ $value ],
					);
					$args['meta_query'][] = self::not_failed_checks_query();
				}
				break;
			case 'id':
				$args['wprm_search_id'] = $value;
				break;
			case 'date':
				$args['wprm_search_date'] = $value;
				break;
			case 'name':
				$args['wprm_search_title'] = $value;
				break;
			case 'slug':
				$args['wprm_search_slug'] = $value;
				break;
			case 'summary':
				$args['wprm_search_content'] = $value;
				break;
			case 'post_author':
				if ( 'all' !== $value ) {
					$args['author'] = $value;
				}
				break;
			case 'type':
				if ( 'all' !== $value ) {
					if ( 'other' === $value ) {
						// Used non-food before other.
						$args['meta_query'][] = array(
							'key' => 'wprm_type',
							'compare' => 'IN',
							'value' => array( 'other', 'non-food' ),
						);
					} else {
						$args['meta_query'][] = array(
							'key' => 'wprm_type',
							'compare' => '=',
							'value' => $value,
						);
					}
				}
				break;
			case 'image':
				if ( 'all' !== $value ) {
					if ( 'yes' === $value ) {
						$args['meta_query'][] = array(
							'key' => '_thumbnail_id',
							'compare' => 'EXISTS'
						);
					} elseif ( 'no' === $value ) {
						$args['meta_query'][] = array(
							'key' => '_thumbnail_id',
							'compare' => 'NOT EXISTS'
						);
					}
				}
				break;
			case 'pin_image':
				if ( 'all' !== $value ) {
					if ( 'yes' === $value ) {
						$args['meta_query'][] = array(
							'key' => 'wprm_pin_image_id',
						'compare' => '>',
								'value' => '0',
						);
					} elseif ( 'no' === $value ) {
						$args['meta_query'][] = array(
							'relation' => 'OR',
							array(
								'key' => 'wprm_pin_image_id',
								'compare' => '=',
								'value' => '0',
							),
							array(
								'key' => 'wprm_pin_image_id',
								'compare' => 'NOT EXISTS'
							),
						);
					}
				}
				break;
			case 'pin_image_repin_id':
				$args['meta_query'][] = array(
					'key' => 'wprm_pin_image_repin_id',
					'compare' => 'LIKE',
					'value' => $value,
				);
				break;
			case 'video':
				if ( 'all' !== $value ) {
					if ( 'yes' === $value ) {
						$args['meta_query'][] = array(
							'relation' => 'OR',
							array(
								'key' => 'wprm_video_id',
								'compare' => '>',
								'value' => '0',
							),
							array(
								'key' => 'wprm_video_embed',
								'compare' => '!=',
								'value' => '',
							),
						);
					} elseif ( 'id' === $value ) {
						$args['meta_query'][] = array(
							'key' => 'wprm_video_id',
							'compare' => '>',
							'value' => '0',
						);
					} elseif ( 'embed' === $value ) {
						$args['meta_query'][] = array(
							'relation' => 'OR',
							array(
								'key' => 'wprm_video_id',
								'compare' => 'NOT EXISTS',
							),
							array(
								'key' => 'wprm_video_id',
								'compare' => '<=',
								'value' => '0',
							),
						);
						$args['meta_query'][] = array(
							'key' => 'wprm_video_embed',
							'compare' => '!=',
							'value' => '',
						);
					} elseif ( 'no' === $value ) {
						$args['meta_query'][] = array(
							'relation' => 'OR',
							array(
								'key' => 'wprm_video_id',
								'compare' => 'NOT EXISTS',
							),
							array(
								'key' => 'wprm_video_id',
								'compare' => '<=',
								'value' => '0',
							),
						);
						$args['meta_query'][] = array(
							'relation' => 'OR',
							array(
								'key' => 'wprm_video_embed',
								'compare' => 'NOT EXISTS',
							),
							array(
								'key' => 'wprm_video_embed',
								'compare' => '=',
								'value' => '',
							),
						);
					}
				}
				break;
			case 'author_display':
				if ( 'all' !== $value ) {
					$args['meta_query'][] = array(
						'key' => 'wprm_author_display',
						'compare' => '=',
						'value' => $value,
					);
				}
				break;
			case 'password_protected':
				if ( 'public' === WPRM_Settings::get( 'post_type_structure' ) && in_array( $value, array( 'yes', 'no' ), true ) ) {
					$args['has_password'] = 'yes' === $value;
				}
				break;
			case 'status':
				if ( 'all' !== $value ) {
					$args['post_status'] = $value;
				}
				break;
			case 'parent_post_id':
				if ( '' !== $value ) {
					$args['meta_query'][] = array(
						'key' => 'wprm_parent_post_id',
						'compare' => 'LIKE',
						'value' => $value,
					);
				}
				break;
			case 'parent_post_name':
				// Part of the parent post's name, as far as the user may read it.
				$args = WPRM_Manage_Parent_Posts::filter_by_name( $args, $value );
				break;
			case 'parent_post':
				if ( 'all' !== $value ) {
					$compare = 'yes' === $value ? 'EXISTS' : 'NOT EXISTS';

					$args['meta_query'][] = array(
						'key' => 'wprm_parent_post_id',
						'compare' => $compare,
					);
				}
				break;
			case 'parent_post_language':
				if ( 'all' !== $value ) {
					// Not directly related to recipe, so needs an extra query.
					$multilingual = WPRM_Compatibility::multilingual();

					if ( $multilingual ) {
						if ( 'wpml' === $multilingual['plugin'] ) {
							$wpml_language_scope = (bool) $value;
							$previous_language = false;

							if ( $wpml_language_scope ) {
								$previous_language = WPRM_Compatibility::switch_language_context( $value );
							}

							try {
								// Get all possible parent post IDs.
								$parent_posts_query = new WP_Query( array(
									'post_type' => 'any',
									'posts_per_page' => -1,
									'post_status' => 'any',
									'suppress_filters' => false,
									'fields' => 'ids',
								) );
							} finally {
								if ( $wpml_language_scope ) {
									WPRM_Compatibility::restore_language_context( $previous_language );
								}
							}

							$parent_posts_ids = $parent_posts_query->posts;

							$args['meta_query'][] = array(
								'key' => 'wprm_parent_post_id',
								'compare' => 'IN',
								'value' => $parent_posts_ids,
							);
						}

						// Polylang.
						if ( 'polylang' === $multilingual['plugin'] ) {
							// Get all possible parent post IDs.
							$parent_posts_query = new WP_Query( array(
								'post_type' => 'any',
								'posts_per_page' => -1,
								'post_status' => 'any',
								'lang' => $value,
								'fields' => 'ids',
							) );
						
							$parent_posts_ids = $parent_posts_query->posts;

							$args['meta_query'][] = array(
								'key' => 'wprm_parent_post_id',
								'compare' => 'IN',
								'value' => $parent_posts_ids,
							);
						}
					}
				}
				break;
			case 'language':
				if ( 'all' !== $value ) {
					// Not directly related to recipe, so needs an extra query.
					$multilingual = WPRM_Compatibility::multilingual();

					if ( $multilingual ) {
						// For both WPML and Polylang.
						$args['lang'] = $value;
					}
				}
				break;
			case 'rating':
				if ( 'all' !== $value ) {
					if ( 'none' === $value ) {
						$args['meta_query'][] = array(
							'key' => 'wprm_rating_average',
							'compare' => '=',
							'value' => '0',
						);
					} elseif ( 'any' === $value ) {
						$args['meta_query'][] = array(
							'key' => 'wprm_rating_average',
							'compare' => '!=',
							'value' => '0',
						);
					} else {
						$stars = intval( $value );

						$args['meta_query'][] = array(
							'key' => 'wprm_rating_average',
							'compare' => '>',
							'value' => $value - 1,
						);

						$args['meta_query'][] = array(
							'key' => 'wprm_rating_average',
							'compare' => '<=',
							'value' => $value,
						);
					}
				}
				break;
			case 'prep_time':
				if ( '' !== $value ) {
					$args['meta_query'][] = self::time_filter( 'wprm_prep_time', $value );
				}
				break;
			case 'cook_time':
				if ( '' !== $value ) {
					$args['meta_query'][] = self::time_filter( 'wprm_cook_time', $value );
				}
				break;
			case 'custom_time':
				if ( '' !== $value ) {
					$args['meta_query'][] = self::time_filter( 'wprm_custom_time', $value );
				}
				break;
			case 'total_time':
				if ( '' !== $value ) {
					$args['meta_query'][] = self::time_filter( 'wprm_total_time', $value );
				}
				break;
			case 'cost':
			case 'servings':
				if ( '' !== $value ) {
					$args['meta_query'][] = array(
						'key' => 'wprm_' . $filter,
						'compare' => 'LIKE',
						'value' => $value,
					);
				}
				break;
			case 'equipment':
				if ( '' !== $value ) {
					$equipment_ids = get_terms(array(
						'taxonomy' => 'wprm_equipment',
						'name__like' => $value,
						'hide_empty' => false,
						'fields' => 'ids',
					));

					$args['tax_query'][] = array(
						'taxonomy' => 'wprm_equipment',
						'field' => 'term_id',
						'terms' => $equipment_ids,
						'operator' => 'IN',
					);
				}
				break;
			case 'ingredient':
				if ( '' !== $value ) {
					$ingredient_ids = get_terms(array(
						'taxonomy' => 'wprm_ingredient',
						'name__like' => $value,
						'hide_empty' => false,
						'fields' => 'ids',
					));

					$args['tax_query'][] = array(
						'taxonomy' => 'wprm_ingredient',
						'field' => 'term_id',
						'terms' => $ingredient_ids,
						'operator' => 'IN',
					);
				}
				break;
			case 'servings_nutrition':
				if ( 'empty' === $value ) {
					$args['meta_query'][] = self::empty_meta_filter( 'wprm_servings_nutrition' );
				} elseif ( is_string( $value ) && '' !== $value ) {
					$clause = self::number_filter( 'wprm_servings_nutrition', $value );
					$clause['type'] = 'DECIMAL(30,10)';
					$args['meta_query'][] = array( 'key' => 'wprm_servings_nutrition', 'value' => 0, 'compare' => '>', 'type' => $clause['type'] );
					$args['meta_query'][] = $clause;
				}
				break;
			case 'servings_advanced':
				if ( 'yes' === $value ) {
					$args['meta_query'][] = array( 'key' => 'wprm_servings_advanced_enabled', 'value' => '1' );
				} elseif ( 'no' === $value ) {
					$args['meta_query'][] = self::empty_meta_filter( 'wprm_servings_advanced_enabled' );
				}
				break;
			case 'step_photos':
			case 'step_ingredients':
				$args['wprm_instruction_filters'][ $filter ] = $value;
				break;
			case 'unit_system':
			case 'ingredient_links_type':
				$default = 'unit_system' === $filter ? 'default' : 'global';
				$options = 'unit_system' === $filter ? array( '1', '2' ) : array( 'custom' );
				$key = 'wprm_' . $filter;
				if ( $default === $value ) {
					$args['meta_query'][] = array(
						'relation' => 'OR',
						array( 'key' => $key, 'compare' => 'NOT EXISTS' ),
						array( 'key' => $key, 'value' => array( '', $default ), 'compare' => 'IN' ),
					);
				} elseif ( in_array( $value, $options, true ) ) {
					$args['meta_query'][] = array( 'key' => $key, 'value' => $value );
				}
				break;
			case 'instructions':
				if ( '' !== $value ) {
					$args['meta_query'][] = array(
						'key' => 'wprm_instructions',
						'compare' => 'LIKE',
						'value' => $value,
					);
				}
				break;
			case 'notes':
				if ( '' !== $value ) {
					$args['meta_query'][] = array(
						'key' => 'wprm_notes',
						'compare' => 'LIKE',
						'value' => $value,
					);
				}
				break;
			case 'submission_author':
				if ( 'all' !== $value ) {
					$compare = 'yes' === $value ? 'EXISTS' : 'NOT EXISTS';

					$args['meta_query'][] = array(
						'key' => 'wprm_submission_user',
						'compare' => $compare,
					);
				}
				break;
			default:
				// Check if nutrient. 
				if ( 'nutrition_' === substr( $filter, 0, 10 ) ) {
					$nutrient = substr( $filter, 10 );

					if ( 'empty' === $value ) {
						$args['meta_query'][] = self::empty_meta_filter( 'wprm_nutrition_' . $nutrient );
					} elseif ( '' !== $value ) {
						$args['meta_query'][] = self::number_filter( 'wprm_nutrition_' . $nutrient, $value );
					}
					break;
				}

				// Check if custom field.
				if ( 'custom_field_' === substr( $filter, 0, 13 ) ) {
					$custom_field_key = substr( $filter, 13 );

					if ( '' !== $value ) {
						$args['meta_query'][] = array(
							'key' => 'wprm_custom_field_' . $custom_field_key,
							'compare' => 'LIKE',
							'value' => $value,
						);
					}
					break;
				}

				// Assume it's a taxonomy if it doesn't match anything else.
				if ( 'all' !== $value ) {
					$taxonomy = 'wprm_' . substr( $filter, 4 ); // Starts with tag_

					if ( 'none' === $value ) {
						$args['tax_query'][] = array(
							'taxonomy' => $taxonomy,
							'operator' => 'NOT EXISTS',
						);
					} elseif ( 'any' === $value ) {
						$args['tax_query'][] = array(
							'taxonomy' => $taxonomy,
							'operator' => 'EXISTS',
						);
					} elseif ( is_string( $value ) && preg_match( '/^(in|not):([0-9,]+)$/', $value, $matches ) ) {
						// Any of these terms, or none of them.
						$args['tax_query'][] = array(
							'taxonomy' => $taxonomy,
							'field' => 'term_id',
							'terms' => array_values( array_filter( array_map( 'intval', explode( ',', $matches[2] ) ) ) ),
							'operator' => 'in' === $matches[1] ? 'IN' : 'NOT IN',
						);
					} else {
						$args['tax_query'][] = array(
							'taxonomy' => $taxonomy,
							'field' => 'term_id',
							'terms' => intval( $value ),
						);
					}
				}
		}

		return $args;
	}

	/**
	 * Filter the where recipes query.
	 *
	 * @since    5.0.0
	 */
	public static function api_manage_recipes_query_where( $where, $wp_query ) {
		global $wpdb;

		$id_search = $wp_query->get( 'wprm_search_id' );
		if ( $id_search ) {
			$where .= ' AND ' . $wpdb->posts . '.ID LIKE \'%' . esc_sql( $wpdb->esc_like( $id_search ) ) . '%\'';
		}

		$date_search = $wp_query->get( 'wprm_search_date' );
		if ( $date_search ) {
			$where .= ' AND ' . WPRM_Manage_Date_Filter::where( $wpdb->posts . '.post_date', $date_search );
		}

		$title_search = $wp_query->get( 'wprm_search_title' );
		if ( $title_search ) {
			$where .= ' AND ' . $wpdb->posts . '.post_title LIKE \'%' . esc_sql( $wpdb->esc_like( $title_search ) ) . '%\'';
		}

		$slug_search = $wp_query->get( 'wprm_search_slug' );
		if ( $slug_search ) {
			$where .= ' AND ' . $wpdb->posts . '.post_name LIKE \'%' . esc_sql( $wpdb->esc_like( $slug_search ) ) . '%\'';
		}

		$search = $wp_query->get( 'wprm_search' );
		if ( is_string( $search ) && '' !== $search ) {
			$like = '%' . $wpdb->esc_like( $search ) . '%';
			$conditions = array(
				$wpdb->prepare( "{$wpdb->posts}.post_title LIKE %s", $like ),
				// Recipes using an ingredient with this name.
				$wpdb->prepare(
					"{$wpdb->posts}.ID IN ( SELECT tr.object_id FROM {$wpdb->term_relationships} tr INNER JOIN {$wpdb->term_taxonomy} tt ON tt.term_taxonomy_id = tr.term_taxonomy_id INNER JOIN {$wpdb->terms} t ON t.term_id = tt.term_id WHERE tt.taxonomy = 'wprm_ingredient' AND t.name LIKE %s )",
					$like
				),
			);

			// Recipes in a post with this title, only for posts the current user may read: the
			// rows only name those (WPRM_Recipe_Manager::get_parent_post_manage_data()).
			$parent_ids = self::readable_parent_ids_with_title( $like );
			if ( $parent_ids ) {
				$conditions[] = "{$wpdb->posts}.ID IN ( SELECT pm.post_id FROM {$wpdb->postmeta} pm WHERE pm.meta_key = 'wprm_parent_post_id' AND pm.meta_value IN ( '" . implode( "','", $parent_ids ) . "' ) )";
			}

			if ( ctype_digit( $search ) ) {
				$conditions[] = $wpdb->prepare( "{$wpdb->posts}.ID = %d", intval( $search ) );
			}

			$where .= ' AND ( ' . implode( ' OR ', $conditions ) . ' )';
		}

		$permission = $wp_query->get( 'wprm_permission' );
		if ( 'read_post' === $permission || 'edit_post' === $permission ) {
			$where .= ' AND ' . self::permission_where( $permission );
		}

		$content_search = $wp_query->get( 'wprm_search_content' );
		if ( $content_search ) {
			$where .= ' AND ' . $wpdb->posts . '.post_content LIKE \'%' . esc_sql( $wpdb->esc_like( $content_search ) ) . '%\'';
		}

		return $where;
	}

	/**
	 * Most readable posts a search on a parent post's title uses.
	 *
	 * @since    20.0.0
	 */
	const MAX_PARENT_MATCHES = 200;

	/**
	 * Most posts with a matching title a search looks through to find those, newest first.
	 *
	 * @since    20.0.0
	 */
	const MAX_PARENT_SCAN = 2000;

	/**
	 * Posts with recipes in them whose title is like this, that the current user may read: the
	 * newest MAX_PARENT_MATCHES, looking through at most MAX_PARENT_SCAN matching posts, so a
	 * short search on a big site doesn't load and check thousands of posts. Whether it stopped
	 * before the last match is in parent_search_limited().
	 *
	 * @since    20.0.0
	 * @param    string $like LIKE pattern, already escaped.
	 * @return   int[] Post IDs.
	 */
	private static function readable_parent_ids_with_title( $like ) {
		global $wpdb;

		// The rows, the counts and "select all" ask the same in one request.
		$key = 'parents|' . get_current_user_id() . '|' . $like;

		if ( ! isset( self::$request_cache[ $key ] ) ) {
			$readable = array();
			$scanned = 0;
			$limited = false;
			$chunk_size = self::MAX_PARENT_MATCHES;

			while ( $scanned < self::MAX_PARENT_SCAN ) {
				$ids = $wpdb->get_col( $wpdb->prepare(
					"SELECT DISTINCT pp.ID FROM {$wpdb->postmeta} pm INNER JOIN {$wpdb->posts} pp ON pp.ID = pm.meta_value WHERE pm.meta_key = 'wprm_parent_post_id' AND pp.post_title LIKE %s ORDER BY pp.ID DESC LIMIT %d OFFSET %d",
					$like,
					$chunk_size + 1,
					$scanned
				) );
				$ids = array_map( 'intval', $ids );
				$more = count( $ids ) > $chunk_size;
				$ids = array_slice( $ids, 0, $chunk_size );
				_prime_post_caches( $ids, false, false );

				foreach ( $ids as $index => $id ) {
					if ( $id && WPRM_Recipe_Manager::current_user_can_read_post( $id ) ) {
						$readable[] = $id;

						if ( count( $readable ) >= self::MAX_PARENT_MATCHES ) {
							// Stopped before the end if this chunk or the query has more.
							$limited = $index < count( $ids ) - 1 || $more ? 'matches' : false;
							break 2;
						}
					}
				}

				$scanned += count( $ids );
				if ( ! $more ) {
					break;
				}
				$limited = $scanned >= self::MAX_PARENT_SCAN ? 'scan' : false;
			}

			self::$request_cache[ $key ] = array(
				'ids' => $readable,
				'limited' => $limited,
			);
		}

		return self::$request_cache[ $key ]['ids'];
	}

	/**
	 * Whether the search of these Manage parameters stopped looking through parent post titles
	 * before the last match (readable_parent_ids_with_title()), so the page can say so.
	 *
	 * @since    20.0.0
	 * @param    array $params Manage page parameters.
	 * @return   string|false 'matches' when it stopped at MAX_PARENT_MATCHES readable posts,
	 *                        'scan' when it looked through MAX_PARENT_SCAN posts first, false
	 *                        when it saw every match.
	 */
	private static function parent_search_limited( $params ) {
		global $wpdb;

		$search = isset( $params['search'] ) && is_string( $params['search'] ) ? substr( trim( $params['search'] ), 0, 200 ) : '';
		if ( '' === $search ) {
			return false;
		}

		$like = '%' . $wpdb->esc_like( $search ) . '%';
		self::readable_parent_ids_with_title( $like );
		return self::$request_cache[ 'parents|' . get_current_user_id() . '|' . $like ]['limited'];
	}

	/**
	 * Filter the number filter.
	 *
	 * @since    10.0.0
	 */
	public static function number_filter( $key, $value ) {
		// Check if value is a range (e.g. "5-10")
		if ( strpos( $value, '-' ) !== false ) {
			$range = explode( '-', $value );
			if ( count( $range ) === 2) {
				$start = trim( $range[0] );
				$end = trim( $range[1] );

				return array(
					'key' => $key,
					'value' => array( $start, $end ),
					'type' => 'numeric',
					'compare' => 'BETWEEN',
				);
			}
		}

		// Check if value has comparison operator (e.g. "<=5", ">99")
		$operators = array( '<=', '>=', '<', '>', '=' );
		foreach ( $operators as $operator ) {
			if ( 0 === strpos( $value, $operator ) ) {
				$number = trim( substr( $value, strlen( $operator ) ) );

				if ( is_numeric( $number ) ) {
					return array(
						'key' => $key,
						'value' => $number,
						'type' => 'numeric',
						'compare' => $operator,
					);
				}
			}
		}

		// Default case: exact match for numeric value
		if ( is_numeric( $value ) ) {
			return array(
				'key' => $key,
				'value' => $value,
				'type' => 'numeric',
				'compare' => '=',
			);
		}

		// Fallback for non-numeric values
		return array(
			'key' => $key,
			'value' => $value,
			'compare' => 'LIKE',
		);
	}

	/**
	 * A time filter: "<=30", ">=30" and "10-30" in minutes, "empty" for no time, or the
	 * older exact match like "30" or "1h 30m".
	 *
	 * @since    20.0.0
	 * @param    string $key   Meta key of the time.
	 * @param    string $value Filter value.
	 */
	public static function time_filter( $key, $value ) {
		$value = trim( (string) $value );

		if ( 'empty' === $value ) {
			return self::empty_meta_filter( $key );
		}

		if ( preg_match( '/^(<=|>=|<|>)\s*\d+(\.\d+)?$/', $value ) || preg_match( '/^\d+(\.\d+)?\s*-\s*\d+(\.\d+)?$/', $value ) ) {
			return self::number_filter( $key, str_replace( ' ', '', $value ) );
		}

		return array(
			'key' => $key,
			'compare' => '=',
			'value' => self::parse_time( $value ),
		);
	}

	/**
	 * Recipes without a value for this meta key, or with 0 or nothing.
	 *
	 * @since    20.0.0
	 * @param    string $key Meta key.
	 */
	public static function empty_meta_filter( $key ) {
		return array(
			'relation' => 'OR',
			array(
				'key' => $key,
				'compare' => 'NOT EXISTS',
			),
			array(
				'key' => $key,
				'compare' => 'IN',
				'value' => array( '', '0' ),
			),
		);
	}

	/**
	 * Recipes whose stored checks (wprm_seo, see WPRM_Seo_Checker::build_result()) name any
	 * of these issues. "required" stands for every issue Google requires.
	 *
	 * The stored checks are a serialized array, so this looks for the serialized form of
	 * the issue ID right before its level, which only issues have.
	 *
	 * @since    20.0.0
	 * @param    array $issues Issue IDs, like image or calories.
	 */
	public static function checks_filter( $issues ) {
		global $wpdb;

		$query = array( 'relation' => 'OR' );

		foreach ( array_slice( $issues, 0, 30 ) as $issue ) {
			$issue = preg_replace( '/[^a-z0-9_]/', '', strtolower( trim( $issue ) ) );

			if ( '' === $issue ) {
				continue;
			}

			if ( 'required' === $issue ) {
				$serialized = 's:5:"level";s:8:"required";';
			} else {
				$serialized = 's:2:"id";s:' . strlen( $issue ) . ':"' . $issue . '";s:5:"level";';
			}

			$query[] = array(
				'key' => 'wprm_seo',
				'compare' => 'LIKE',
				'value' => $serialized,
			);
		}

		if ( 1 === count( $query ) ) {
			// Nothing valid asked for: match nothing rather than everything.
			$query[] = array(
				'key' => 'wprm_seo',
				'compare' => '=',
				'value' => 'wprm-no-check',
			);
		}

		return $query;
	}

	/**
	 * Parse the time filter.
	 *
	 * @since    5.0.0
	 */
	public static function parse_time( $time ) {
		// Assume a number is minutes.
		if ( '' . $time === '' . intval( $time ) ) {
			$time = "{$time} minutes";
		}

		$time .= ' ';

		// Common units.
		$time = str_ireplace( 'd ', 'day ', $time );
		$time = str_ireplace( 'hrs ', 'hours ', $time );
		$time = str_ireplace( 'hr ', 'hour ', $time );
		$time = str_ireplace( 'h ', 'hour ', $time );
		$time = str_ireplace( 'mins ', 'minutes ', $time );
		$time = str_ireplace( 'min ', 'minutes ', $time );
		$time = str_ireplace( 'm ', 'minutes ', $time );

		$now = time();
		$time = strtotime( $time, $now );

		return ( $time - $now ) / 60;
	}

	/**
	 * What the current user must be able to do with each recipe for a bulk edit action.
	 *
	 * @since    20.0.0
	 * @param    string $type Action type.
	 */
	private static function bulk_edit_capability( $type ) {
		if ( in_array( $type, array( 'export', 'print' ), true ) ) {
			return 'read_post';
		}
		if ( 'delete' === $type ) {
			return 'delete_post';
		}
		return 'edit_post';
	}

	/**
	 * Whether an action that changes the status or the owner of a recipe is one the current user
	 * may do to this recipe, besides editing it: publishing needs the publish capability, giving
	 * it to another user the edit-others capability (WPRM_Recipe_Saver::check_status_and_author()).
	 *
	 * @since    20.0.0
	 * @param    int   $id     Recipe ID.
	 * @param    array $action Bulk edit action.
	 */
	private static function bulk_edit_allowed( $id, $action ) {
		$fields = array();

		if ( 'change-status' === $action['type'] ) {
			$fields['post_status'] = isset( $action['options'] ) && is_string( $action['options'] ) ? $action['options'] : '';
		} elseif ( 'change-post-author' === $action['type'] ) {
			$fields['post_author'] = isset( $action['options'] ) && is_scalar( $action['options'] ) ? intval( $action['options'] ) : 0;
		} else {
			return true;
		}

		return true === WPRM_Recipe_Saver::check_status_and_author( $id, $fields );
	}

	/**
	 * The result line for recipes a bulk edit left alone because the user may not change them.
	 *
	 * @since    20.0.0
	 * @param    array $names Names, or #ID for a recipe the user may not read.
	 */
	private static function denied_recipes_message( $names ) {
		$shown = array_slice( $names, 0, 50 );
		$more = count( $names ) - count( $shown );

		return esc_html__( 'You may not change these recipes, so they were left out:', 'wp-recipe-maker' ) . '<br/>' . implode( '<br/>', array_map( 'esc_html', $shown ) ) . ( 0 < $more ? '<br/>' . esc_html( sprintf( __( 'and %d more', 'wp-recipe-maker' ), $more ) ) : '' );
	}

	/**
	 * Handle recipe bulk edit call to the REST API.
	 *
	 * @since    5.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_manage_recipes_bulk_edit( $request ) {
		self::reset_request_cache();

		// Parameters.
		$params = $request->get_params();

		$ids = isset( $params['ids'] ) && is_array( $params['ids'] ) ? array_values( array_filter( array_map( 'intval', array_slice( $params['ids'], 0, self::MAX_IDS ) ) ) ) : array();
		$action = isset( $params['action'] ) && is_array( $params['action'] ) ? $params['action'] : false;

		if ( $ids && $action && ! empty( $action['type'] ) ) {
			// Access to the Manage page doesn't give access to every recipe: each one is checked
			// for what this action does to it, and the others are named in the result.
			$denied_recipes = array();
			$capability = self::bulk_edit_capability( $action['type'] );
			_prime_post_caches( $ids, false, false );
			$ids = array_values( array_filter( $ids, function( $id ) use ( $capability, $action, &$denied_recipes ) {
				if ( WPRM_POST_TYPE === get_post_type( $id ) && current_user_can( $capability, $id ) && self::bulk_edit_allowed( $id, $action ) ) {
					return true;
				}
				$denied_recipes[] = current_user_can( 'read_post', $id ) && get_the_title( $id ) ? get_the_title( $id ) : '#' . $id;
				return false;
			} ) );

			if ( ! $ids ) {
				return rest_ensure_response( array(
					'result' => self::denied_recipes_message( $denied_recipes ),
				) );
			}

			// Do once.
			if ( 'export' === $action['type'] ) {
				if ( WPRM_Addons::is_active( 'premium' ) ) {
					// A download for this user. Nothing is written to a file.
					return WPRM_Export_Download::prepare( 'recipes', $ids, isset( $action['options'] ) ? $action['options'] : array() );
				} else {
					return false;
				}
			} elseif ( 'print' === $action['type'] ) {
				$url = WPRM_Print::bulk_print_url( $ids );

				if ( $url ) {
					return array(
						'result' => __( 'Follow this link to print all of the selected recipes:', 'wp-recipe-maker' ) . '<br/><a href="' . esc_url( $url ) . '" target="_blank">' . esc_html( $url ) . '</a>' . ( $denied_recipes ? '<br/><br/>' . self::denied_recipes_message( $denied_recipes ) : '' ),
					);
				} else {
					return false;
				}
			}

			// Do per post.
			$args = array(
				'post_type' => WPRM_POST_TYPE,
				'post_status' => 'any',
				'nopaging' => true,
				'post__in' => $ids,
				'ignore_sticky_posts' => true,
			);

			$query = new WP_Query( $args );
			$posts = $query->posts;
			$locked_recipes = array();
			$not_saved_recipes = array();
			$unreadable_lists = array();
			foreach ( $posts as $post ) {
				$recipe = WPRM_Recipe_Manager::get_recipe( $post->ID );
				if ( ! $recipe ) {
					continue;
				}
				// Fields that can't be read are left out, so unrelated bulk edits don't replace them.
				$recipe_data = $recipe->without_unreadable_data( $recipe->get_data() );

				switch ( $action['type'] ) {
					case 'remove-terms':
						$remove_terms = array_map( function( $option ) {
							$term_id = intval( $option['term_id'] );

							if ( 0 === $term_id ) {
								$term = get_term_by( 'name', $option['term_id'], 'eafl_category' );

								if ( $term && ! is_wp_error( $term ) ) {
									$term_id = $term->term_id;
								}
							}

							return $term_id;
						}, $action['options']['terms'] );

						$new_terms = array_filter( $recipe_data['tags'][ $action['options']['taxonomy'] ], function( $term ) use ( $remove_terms ) {
							return ! in_array( $term->term_id, $remove_terms );
						});

						if ( count( $new_terms ) !== count( $recipe_data['tags'][ $action['options']['taxonomy'] ] ) ) {
							$recipe_data['tags'][ $action['options']['taxonomy'] ] = $new_terms;
						} else {
							$recipe_data = false;
						}
						break;
					case 'add-terms':
						$recipe_data['tags'][ $action['options']['taxonomy'] ] = array_merge( $recipe_data['tags'][ $action['options']['taxonomy'] ], $action['options']['terms'] );
						break;
					case 'change-status':
						$recipe_data['post_status'] = $action['options'];
						break;
					case 'change-password':
						$recipe_data['post_password'] = $action['options'];
						break;
					case 'change-language':
						$recipe_data['language'] = $action['options'];
						break;
					case 'change-type':
						$recipe_data['type'] = $action['options'];
						break;
					case 'change-post-author':
						$author_id = intval( $action['options'] );

						if ( $author_id ) {
							$recipe_data['post_author'] = $author_id;
						}
						break;
					case 'change-author':
						$recipe_data['author_display'] = $action['options']['author'];
						$recipe_data['author_name'] = $action['options']['author_name'];
						$recipe_data['author_link'] = $action['options']['author_link'];
						break;
					case 'change-servings':
						$recipe_data['servings'] = $action['options']['servings'];
						$recipe_data['servings_unit'] = $action['options']['servings_unit'];
						$recipe_data['servings_unit_plural'] = isset( $action['options']['servings_unit_plural'] ) ? $action['options']['servings_unit_plural'] : '';
						break;
					case 'recalculate-time':
						$recipe_data['total_time'] = intval( $recipe_data['prep_time'] ) + intval( $recipe_data['cook_time'] ) + array_sum( wp_list_pluck( $recipe->custom_times(), 'time' ) );
						break;
					case 'add-equipment':
						$name = $action['options']['name'];

						if ( $recipe->has_unrecoverable_meta( 'equipment' ) ) {
							$recipe_label = $recipe->name() ? $recipe->name() : '#' . $recipe->id();
							$not_saved_recipes[] = $recipe_label . ': ' . __( 'The stored equipment could not be read, so it was not changed.', 'wp-recipe-maker' );
							$recipe_data = false;
						} elseif ( $name ) {
							$equipment = $recipe->equipment();
							$equipment[] = array(
								'amount' => $action['options']['amount'],
								'name' => $name,
								'notes' => $action['options']['notes'],
							);

							$recipe_data['equipment'] = $equipment;
						}
						break;
					case 'custom-nutrition-ingredient':
						$recipe_data = false;

						if ( class_exists( 'WPRMPN_Ingredient_Manager' ) ) {
							$amount = 1;
							$unit = '';
							$name = $recipe->name();
							$nutrients = array();

							$recipe_nutrition = $recipe->nutrition();
							$nutrition_fields = WPRM_Nutrition::get_fields();
							unset( $nutrition_fields['serving_size'] );

							foreach ( $nutrition_fields as $nutrient => $options ) {
								if ( ! isset( $options['type'] ) || 'calculated' !== $options['type'] ) {
									if ( isset( $recipe_nutrition[ $nutrient ] ) ) {
										$nutrients[ $nutrient ] = $recipe_nutrition[ $nutrient ];
									}
								}
							}

							WPRMPN_Ingredient_Manager::save_ingredient( 0, $amount, $unit, $name, $nutrients );
						}
						break;
					case 'ai-nutrition-review':
					case 'ai-unit-conversion-review':
						$recipe_data = false;
						break;
					case 'switch-unit-system':
						if ( $recipe->has_unrecoverable_meta( 'ingredients' ) ) {
							$recipe_label = $recipe->name() ? $recipe->name() : '#' . $recipe->id();
							$not_saved_recipes[] = $recipe_label . ': ' . __( 'The stored ingredients could not be read, so they were not changed.', 'wp-recipe-maker' );
							$recipe_data = false;
							break;
						}

						$new_ingredients = array();
						foreach ( $recipe->ingredients() as $ingredient_group ) {
							$new_ingredient_group = $ingredient_group;
							$new_ingredient_group['ingredients'] = array();
			
							foreach ( $ingredient_group['ingredients'] as $ingredient ) {
								// Make sure converted exists
								if ( ! isset( $ingredient['converted'] ) ) {
									$ingredient['converted'] = array();
								}
								if ( ! isset( $ingredient['converted'][2] ) ) {
									$ingredient['converted'][2] = array(
										'amount' => '',
										'unit' => '',
									);
								}

								// Check if converted value is ''.
								$converted_is_empty = '' === $ingredient['converted'][2]['amount'] && '' === $ingredient['converted'][2]['unit'];

								// Only switch if converted value is not empty. When empty, it just reuses the original value so we can keep that.
								if ( ! $converted_is_empty ) {
								// Store in temp variables.
									$original_amount = $ingredient['amount'];
									$original_unit = $ingredient['unit'];
									$converted_amount = $ingredient['converted'][2]['amount'];
									$converted_unit = $ingredient['converted'][2]['unit'];

									// Switch around.
									$ingredient['amount'] = $converted_amount;
									$ingredient['unit'] = $converted_unit;
									$ingredient['converted'][2]['amount'] = $original_amount;
									$ingredient['converted'][2]['unit'] = $original_unit;
								}

								$new_ingredient_group['ingredients'][] = $ingredient;
							}
			
							$new_ingredients[] = $new_ingredient_group;
						}

						// Store as new ingredients and make sure outdated ingredients_flat is ignored.
						$recipe_data['ingredients'] = $new_ingredients;
						unset( $recipe_data['ingredients_flat'] );
						break;
					case 'change-unit-system':
						$recipe_data['unit_system'] = $action['options'];
						break;
					case 'delete':
						$recipe_data = false;
						wp_trash_post( $recipe->id() );
						break;
					case 'add-to-list':
						$recipe_data = false;
						if ( is_array( $action['options'] ) && isset( $action['options']['id'] ) ) {
							$list_id = intval( $action['options']['id'] );
							$list = WPRM_List_Manager::get_list( $list_id );

							if ( $list && ! current_user_can( 'edit_post', $list_id ) ) {
								$unreadable_lists[ $list_id ] = '#' . $list_id . ': ' . __( 'You may not change this list.', 'wp-recipe-maker' );
							} elseif ( $list && $list->has_unrecoverable_meta( 'items' ) ) {
								// Appending to items that can't be read would replace them.
								$list_label = $list->name() ? $list->name() : '#' . $list_id;
								$unreadable_lists[ $list_id ] = $list_label . ': ' . __( 'The stored list items could not be read, so no recipes were added.', 'wp-recipe-maker' );
							} elseif ( $list ) {
								$items = $list->items();
								$updated_list = array(
									'items' => $items,
								);

								$updated_list['items'][] = array(
									'type' => 'roundup',
									'data' => array(
										'type' => 'internal',
										'id' => $recipe->id(),
										'link' => '',
										'nofollow' => '',
										'new_tab' => '',
										'image' => '',
										'image_url' => '',
										'credit' => '',
										'name' => '',
										'summary' => '',
										'button' => '',
									),
								);

								$updated_list = WPRM_List_Saver::sanitize( $updated_list );
								$list_saved = WPRM_List_Saver::update_list( $list_id, $updated_list );
								if ( is_wp_error( $list_saved ) ) {
									$list_label = $list->name() ? $list->name() : '#' . $list_id;
									$unreadable_lists[ $list_id ] = $list_label . ': ' . $list_saved->get_error_message();
								}
							}
						};
						break;
				}

				if ( $recipe_data ) {
					$recipe_data = WPRM_Recipe_Sanitizer::sanitize( $recipe_data, true );
					$saved = WPRM_Recipe_Saver::update_recipe( $recipe->id(), $recipe_data );

					if ( is_wp_error( $saved ) ) {
						$recipe_label = $recipe->name() ? $recipe->name() : '#' . $recipe->id();

						if ( 'wprm_recipe_not_saved' === $saved->get_error_code() ) {
							$not_saved_recipes[] = $recipe_label . ': ' . $saved->get_error_message();
						} else {
							$locked_recipes[] = $recipe_label;
						}
					}
				}
			}

			if ( 'ai-nutrition-review' === $action['type'] ) {
				if ( self::has_elite_ai_access() && class_exists( 'WPRMP_AI_Nutrition_Review' ) ) {
					$batch = WPRMP_AI_Nutrition_Review::start_batch(
						array(
							'scope' => 'selected',
							'recipe_ids' => $ids,
							'force_review' => false,
						)
					);

					if ( ! is_wp_error( $batch ) ) {
						return array(
							'result' => __( 'The AI nutrition review batch was started. Open the review queue here:', 'wp-recipe-maker' ) . '<br/><a href="' . esc_url( $batch['url'] ) . '">' . esc_html( $batch['url'] ) . '</a>',
						);
					}
				}

				return false;
			}

			if ( 'ai-unit-conversion-review' === $action['type'] ) {
				if ( self::has_elite_ai_access() && class_exists( 'WPRMP_AI_Unit_Conversion_Review' ) ) {
					$batch = WPRMP_AI_Unit_Conversion_Review::start_batch(
						array(
							'scope' => 'selected',
							'recipe_ids' => $ids,
						)
					);

					if ( ! is_wp_error( $batch ) ) {
						return array(
							'result' => __( 'The AI unit conversion review batch was started. Open the review queue here:', 'wp-recipe-maker' ) . '<br/><a href="' . esc_url( $batch['url'] ) . '">' . esc_html( $batch['url'] ) . '</a>',
						);
					}
				}

				return false;
			}

			if ( $locked_recipes || $not_saved_recipes || $unreadable_lists || $denied_recipes ) {
				$result = array();

				if ( $denied_recipes ) {
					$result[] = self::denied_recipes_message( $denied_recipes );
				}

				if ( $locked_recipes ) {
					$result[] = esc_html__( 'These recipes were being saved somewhere else and were not changed. Try again in a moment:', 'wp-recipe-maker' ) . '<br/>' . implode( '<br/>', array_map( 'esc_html', $locked_recipes ) );
				}
				if ( $not_saved_recipes ) {
					$result[] = esc_html__( 'Some fields of these recipes could not be saved:', 'wp-recipe-maker' ) . '<br/>' . implode( '<br/>', array_map( 'esc_html', $not_saved_recipes ) );
				}
				if ( $unreadable_lists ) {
					$result[] = esc_html__( 'These lists could not be updated:', 'wp-recipe-maker' ) . '<br/>' . implode( '<br/>', array_map( 'esc_html', array_values( $unreadable_lists ) ) );
				}

				return rest_ensure_response( array(
					'result' => implode( '<br/><br/>', $result ),
				) );
			}

			return rest_ensure_response( true );
		}

		return rest_ensure_response( false );
	}
}

WPRM_Api_Manage_Recipes::init();
