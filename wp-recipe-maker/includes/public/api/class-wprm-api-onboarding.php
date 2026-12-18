<?php
/**
 * REST routes of the onboarding (Home and the guided start).
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/api
 */

/**
 * Routes under wp-recipe-maker/v1/onboarding/ (docs/plans/archive/20.0.0-onboarding.md, 2.3). Each checks
 * what the person may do for that action; a failed action writes nothing.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/api
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Api_Onboarding {

	/**
	 * Register actions and filters.
	 *
	 * @since 20.0.0
	 */
	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'register' ) );
	}

	/**
	 * Register the routes.
	 *
	 * @since 20.0.0
	 */
	public static function register() {
		$namespace = 'wp-recipe-maker/v1';
		$base = '/onboarding';

		register_rest_route( $namespace, $base . '/home', array(
			'methods' => 'GET',
			'callback' => array( __CLASS__, 'home' ),
			// All of Home, or the short Home for writers (home()).
			'permission_callback' => array( __CLASS__, 'can_open_home' ),
		) );
		register_rest_route( $namespace, $base . '/help/check', array(
			'methods' => 'GET',
			'callback' => array( __CLASS__, 'help_check' ),
			'permission_callback' => function() {
				return WPRM_Onboarding::has_full_help() && current_user_can( 'manage_options' );
			},
		) );
		register_rest_route( $namespace, $base . '/features', array(
			'methods' => 'GET',
			'callback' => array( __CLASS__, 'features' ),
			'permission_callback' => array( __CLASS__, 'can_use_home' ),
		) );
		register_rest_route( $namespace, $base . '/state', array(
			'methods' => 'POST',
			'callback' => array( __CLASS__, 'state' ),
			'permission_callback' => array( __CLASS__, 'can_use_home' ),
			'args' => array(
				'event' => array(
					'type' => 'string',
					'required' => true,
				),
				'id' => array(
					'type' => 'string',
				),
			),
		) );
		register_rest_route( $namespace, $base . '/place', array(
			'methods' => 'POST',
			'callback' => array( __CLASS__, 'place' ),
			'permission_callback' => array( __CLASS__, 'can_create_recipes' ),
		) );
		register_rest_route( $namespace, $base . '/posts', array(
			'methods' => 'GET',
			'callback' => array( __CLASS__, 'posts' ),
			'permission_callback' => array( __CLASS__, 'can_create_recipes' ),
		) );
		register_rest_route( $namespace, $base . '/look', array(
			array(
				'methods' => 'GET',
				'callback' => array( __CLASS__, 'get_look' ),
				'permission_callback' => array( __CLASS__, 'can_change_look' ),
			),
			array(
				'methods' => 'POST',
				'callback' => array( __CLASS__, 'apply_look' ),
				'permission_callback' => array( __CLASS__, 'can_change_look' ),
			),
		) );
		register_rest_route( $namespace, $base . '/look/designs', array(
			'methods' => 'GET',
			'callback' => array( __CLASS__, 'look_designs' ),
			'permission_callback' => array( __CLASS__, 'can_change_look' ),
		) );
		register_rest_route( $namespace, $base . '/look/install', array(
			'methods' => 'POST',
			'callback' => array( __CLASS__, 'install_look_design' ),
			'permission_callback' => array( __CLASS__, 'can_change_look' ),
		) );
		register_rest_route( $namespace, $base . '/import', array(
			'methods' => 'GET',
			'callback' => array( __CLASS__, 'import_sources' ),
			'permission_callback' => array( __CLASS__, 'can_import' ),
		) );
		register_rest_route( $namespace, $base . '/import/(?P<uid>[a-z0-9_-]+)', array(
			'methods' => 'GET',
			'callback' => array( __CLASS__, 'import_source' ),
			'permission_callback' => array( __CLASS__, 'can_import' ),
		) );
		register_rest_route( $namespace, $base . '/import/(?P<uid>[a-z0-9_-]+)/(?P<id>[A-Za-z0-9_-]+)', array(
			array(
				'methods' => 'GET',
				'callback' => array( __CLASS__, 'import_describe' ),
				'permission_callback' => array( __CLASS__, 'can_import' ),
			),
			array(
				'methods' => 'POST',
				'callback' => array( __CLASS__, 'import_convert' ),
				'permission_callback' => array( __CLASS__, 'can_import' ),
			),
		) );
		register_rest_route( $namespace, $base . '/done', array(
			'methods' => 'GET',
			'callback' => array( __CLASS__, 'done' ),
			// The closing screen of the guided start, which is part of all of Home.
			'permission_callback' => array( __CLASS__, 'can_finish' ),
		) );
	}

	/**
	 * Whether the person may open Home.
	 *
	 * @since 20.0.0
	 * @return bool
	 */
	public static function can_use_home() {
		return WPRM_Onboarding::can_use_home();
	}

	/**
	 * Whether the person may open Home: all of it, or the short Home for writers.
	 *
	 * @since 20.0.0
	 * @return bool
	 */
	public static function can_open_home() {
		return WPRM_Onboarding::can_open_home();
	}

	/**
	 * Whether the person may use all of Home and create recipes: the guided start's closing screen.
	 *
	 * @since 20.0.0
	 * @return bool
	 */
	public static function can_finish() {
		return WPRM_Onboarding::can_use_home() && WPRM_Onboarding::can( 'create_recipes' );
	}

	/**
	 * Whether the person may create recipes: "Where does this recipe go?" (place, posts), which
	 * the recipe editor opens on Home, the short Home for writers, Help, the Manage page and
	 * the standalone recipe editor. It does not depend on access to Home: each request checks
	 * the recipe (edit_post) and the post (create_posts or edit_post) itself.
	 *
	 * @since 20.0.0
	 * @return bool
	 */
	public static function can_create_recipes() {
		return WPRM_Onboarding::can( 'create_recipes' );
	}

	/**
	 * Whether the person may use Home and choose the look there.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return bool
	 */
	public static function can_change_look( $request ) {
		return WPRM_Onboarding::can_use_home() && WPRM_Onboarding_Look::can_preview( $request );
	}

	/**
	 * Whether the person may use Home and import recipes.
	 *
	 * @since 20.0.0
	 * @return bool
	 */
	public static function can_import() {
		return WPRM_Onboarding::can_use_home() && WPRM_Onboarding_Import::can_import();
	}

	/**
	 * GET import: other plugins' recipes found on the site.
	 *
	 * @since 20.0.0
	 * @return WP_REST_Response
	 */
	public static function import_sources() {
		return rest_ensure_response( array(
			'sources' => WPRM_Onboarding_Import::get_sources(),
		) );
	}

	/**
	 * GET import/<uid>: a source and its recipes, for "Bring your recipes over".
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function import_source( $request ) {
		$source = WPRM_Onboarding_Import::get_source( (string) $request['uid'], absint( $request->get_param( 'page' ) ) );
		return is_wp_error( $source ) ? $source : rest_ensure_response( $source );
	}

	/**
	 * GET import/<uid>/<id>: one recipe described, nothing saved.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function import_describe( $request ) {
		$described = WPRM_Onboarding_Import::describe( (string) $request['uid'], (string) $request['id'] );
		return is_wp_error( $described ) ? $described : rest_ensure_response( $described );
	}

	/**
	 * POST import/<uid>/<id>: convert this one recipe.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function import_convert( $request ) {
		$converted = WPRM_Onboarding_Import::convert( (string) $request['uid'], (string) $request['id'] );
		return is_wp_error( $converted ) ? $converted : rest_ensure_response( $converted );
	}

	/**
	 * GET help/check: Help's site check again, worked out afresh ("Check again"), with the site
	 * details "Copy for support" copies. For manage_options only.
	 *
	 * @since 20.0.0
	 * @return WP_REST_Response
	 */
	public static function help_check() {
		return rest_ensure_response( array(
			'check' => WPRM_Onboarding_Help::get_check( true ),
			'siteDetails' => WPRM_Onboarding_Help::get_site_details(),
		) );
	}

	/**
	 * GET home: what Home shows now.
	 *
	 * @since 20.0.0
	 * @return WP_REST_Response
	 */
	public static function home() {
		return rest_ensure_response( WPRM_Onboarding::can_use_home() ? WPRM_Onboarding_Home::get_data() : WPRM_Onboarding_Home::get_writer_data() );
	}

	/**
	 * GET features: "What WP Recipe Maker can do", when its tab opens.
	 *
	 * @since 20.0.0
	 * @return WP_REST_Response
	 */
	public static function features() {
		return rest_ensure_response( WPRM_Onboarding_Features::get_for_display() );
	}

	/**
	 * POST state: record a step for this person (skip, later, finish, hide-checklist, snooze …).
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function state( $request ) {
		$result = WPRM_Onboarding::record( (string) $request->get_param( 'event' ), (string) $request->get_param( 'id' ) );
		if ( is_wp_error( $result ) ) {
			return $result;
		}
		return rest_ensure_response( array(
			'state' => (object) $result,
		) );
	}

	/**
	 * Post meta holding the request id a draft post was made for, so a repeated request (a lost
	 * answer, a second click in another tab) gets the same post instead of a second one.
	 *
	 * @since 20.0.0
	 */
	const PLACE_REQUEST_META = '_wprm_place_request';

	/**
	 * POST place: put a saved recipe in a new draft post or an existing post, in one request.
	 *
	 * Body: recipeId, destination ('new' or 'existing'), requestId (new: the window's id for this
	 * placement), title (new), postId (existing).
	 *
	 * - A new draft is made once per requestId: a repeat returns the same post.
	 * - Adding to a post that already holds the recipe changes nothing.
	 * - A post someone else is editing right now is refused (WPRM_Recipe_Manager::add_recipe_to_post()).
	 * - The answer says "placed" only when the recipe is linked to the post (its parent post).
	 *   Otherwise it says "pending" with the reason: "busy" when the recipe is being saved
	 *   elsewhere (the link is made on the next admin request), "parent" when the recipe keeps its
	 *   current parent post by the usual rules (WPRM_Recipe_Saver::post_can_sync_recipe()).
	 *
	 * A failure leaves the recipe as it is and says why.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error { status, pendingReason, already, postId, title, postStatus, editUrl, previewUrl, version, parentPost }.
	 */
	public static function place( $request ) {
		$recipe_id = absint( $request->get_param( 'recipeId' ) );
		$destination = (string) $request->get_param( 'destination' );

		if ( ! $recipe_id || WPRM_POST_TYPE !== get_post_type( $recipe_id ) ) {
			return new WP_Error( 'wprm_onboarding_recipe', __( 'This recipe cannot be found.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
		}
		if ( ! WPRM_Recipe_Manager::current_user_can_place_recipe( $recipe_id ) ) {
			return new WP_Error( 'wprm_onboarding_forbidden', __( 'You may not change this recipe.', 'wp-recipe-maker' ), array( 'status' => 403 ) );
		}

		if ( 'new' === $destination ) {
			if ( ! WPRM_Onboarding::can( 'create_posts' ) ) {
				return new WP_Error( 'wprm_onboarding_forbidden', __( 'You may not create posts on this site.', 'wp-recipe-maker' ), array( 'status' => 403 ) );
			}
			$request_id = (string) $request->get_param( 'requestId' );
			if ( ! preg_match( '/^[A-Za-z0-9-]{8,64}$/', $request_id ) ) {
				return new WP_Error( 'wprm_onboarding_invalid', __( 'This request is missing its id. Reload the page and try again.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
			}
			$title = sanitize_text_field( (string) $request->get_param( 'title' ) );
			$place = function() use ( $recipe_id, $title, $request_id ) {
				$existing = self::post_for_request( $request_id, $recipe_id );
				if ( $existing ) {
					return array(
						'post_id' => $existing->ID,
						'edit_link' => get_edit_post_link( $existing->ID, '' ),
						'already' => true,
					);
				}
				$args = array(
					'meta_input' => array( self::PLACE_REQUEST_META => self::request_key( $request_id, $recipe_id ) ),
				);
				if ( '' !== $title ) {
					$args['title'] = $title;
				}
				$result = WPRM_Recipe_Manager::create_post_for_recipe( $recipe_id, $args );
				if ( is_array( $result ) ) {
					$result['already'] = false;
				}
				return $result;
			};
		} elseif ( 'existing' === $destination ) {
			$post_id = absint( $request->get_param( 'postId' ) );
			$checked = WPRM_Recipe_Manager::check_placement_post( $post_id ? get_post( $post_id ) : null );
			if ( is_wp_error( $checked ) ) {
				return $checked;
			}
			$place = function() use ( $recipe_id, $post_id ) {
				return WPRM_Recipe_Manager::add_recipe_to_post( $recipe_id, $post_id );
			};
		} else {
			return new WP_Error( 'wprm_onboarding_invalid', __( 'Choose where the recipe goes.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
		}

		// One placement of a recipe at a time: a second request waits, then finds the post the
		// first one made (or the recipe already in the post).
		$lock = 'place_recipe_' . $recipe_id;
		if ( ! WPRM_Lock::acquire( $lock, 10 ) ) {
			return new WP_Error( 'wprm_onboarding_busy', __( 'This recipe is being placed somewhere else right now. Try again in a moment.', 'wp-recipe-maker' ), array( 'status' => 409 ) );
		}

		try {
			// Saving the post normally queues its recipes' parent link for the next admin load. Link
			// them now instead, so the answer can say whether the recipe is linked.
			$held = WPRM_Recipe_Saver::hold_parent_sync( $place );
			$result = $held['result'];

			if ( is_wp_error( $result ) ) {
				WPRM_Recipe_Saver::queue_held_syncs( $held['recipes'] );
				$data = $result->get_error_data();
				if ( ! is_array( $data ) || empty( $data['status'] ) ) {
					$result->add_data( array( 'status' => 500 ) );
				}
				return $result;
			}

			$post_id = (int) $result['post_id'];
			$others = $held['recipes'];
			$queued = array();
			if ( isset( $others[ $post_id ] ) ) {
				$sync = $others[ $post_id ];
				unset( $others[ $post_id ] );
				$queued = WPRM_Recipe_Saver::sync_recipes_in_post_now( $post_id, $sync['recipe_ids'], $sync['user_id'] );
			}
			WPRM_Recipe_Saver::queue_held_syncs( $others );

			// Nothing was saved (a repeat, or the recipe was in the post already) but the link may
			// still be missing, for example after an earlier "busy". A recipe is only ever linked to
			// a post that really contains it.
			if (
				$post_id !== self::parent_of( $recipe_id )
				&& ! in_array( $recipe_id, array_map( 'intval', $queued ), true )
				&& self::post_contains_recipe( $post_id, $recipe_id )
			) {
				$queued = WPRM_Recipe_Saver::sync_recipes_in_post_now( $post_id, array( $recipe_id ), get_current_user_id() );
			}
		} finally {
			WPRM_Lock::release( $lock );
		}

		$post = get_post( $post_id );
		$linked = $post_id === self::parent_of( $recipe_id );
		$pending_reason = '';
		if ( ! $linked ) {
			$pending_reason = in_array( $recipe_id, array_map( 'intval', (array) $queued ), true ) ? 'busy' : 'parent';
		}

		// Placing the recipe changes it on the site (its parent post): an editor that is still
		// open takes this version and parent, so its next save is not seen as a conflict.
		WPRM_Recipe_Manager::invalidate_recipe( $recipe_id );
		clean_post_cache( $recipe_id );
		$recipe = WPRM_Recipe_Manager::get_recipe( $recipe_id );

		return rest_ensure_response( array(
			'status' => $linked ? 'placed' : 'pending',
			'pendingReason' => $pending_reason,
			'already' => ! empty( $result['already'] ),
			'postId' => $post->ID,
			'title' => html_entity_decode( get_the_title( $post ), ENT_QUOTES, 'UTF-8' ),
			'postStatus' => $post->post_status,
			'editUrl' => $result['edit_link'],
			'previewUrl' => 'publish' === $post->post_status ? get_permalink( $post ) : get_preview_post_link( $post ),
			'version' => $recipe ? WPRM_Ability_Recipe_Projection::version( $recipe ) : '',
			'parentPost' => $recipe ? $recipe->parent_post_details() : null,
		) );
	}

	/**
	 * The recipe's parent post, read from the database.
	 *
	 * @since 20.0.0
	 * @param int $recipe_id Recipe.
	 * @return int Post, 0 for none.
	 */
	private static function parent_of( $recipe_id ) {
		wp_cache_delete( $recipe_id, 'post_meta' );
		return (int) get_post_meta( $recipe_id, 'wprm_parent_post_id', true );
	}

	/**
	 * The value stored with a draft made for a placement request: the request id and the recipe,
	 * so the same id sent for another recipe is a new placement.
	 *
	 * @since 20.0.0
	 * @param string $request_id Request id.
	 * @param int    $recipe_id  Recipe.
	 * @return string
	 */
	private static function request_key( $request_id, $recipe_id ) {
		return $request_id . ':' . absint( $recipe_id );
	}

	/**
	 * Whether a post's stored content holds this recipe (its block, shortcode or placeholder).
	 *
	 * @since 20.0.0
	 * @param int $post_id   Post.
	 * @param int $recipe_id Recipe.
	 * @return bool
	 */
	private static function post_contains_recipe( $post_id, $recipe_id ) {
		clean_post_cache( $post_id );
		$post = get_post( $post_id );
		if ( ! $post ) {
			return false;
		}
		$ids = array_map( 'absint', WPRM_Recipe_Manager::get_recipe_ids_from_content( $post->post_content ) );
		return in_array( absint( $recipe_id ), $ids, true );
	}

	/**
	 * The draft post this person made earlier for this placement request and this recipe.
	 *
	 * A repeat only gets that post back when it was made for the same recipe, still holds the
	 * recipe, and this person may still edit it. Otherwise the request is a new placement.
	 *
	 * @since 20.0.0
	 * @param string $request_id Request id.
	 * @param int    $recipe_id  Recipe.
	 * @return WP_Post|null
	 */
	private static function post_for_request( $request_id, $recipe_id ) {
		$posts = get_posts( array(
			'post_type' => WPRM_Recipe_Manager::get_placement_post_types(),
			'post_status' => WPRM_Recipe_Manager::get_placement_statuses(),
			'author' => get_current_user_id(),
			'meta_key' => self::PLACE_REQUEST_META, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- One request id.
			'meta_value' => self::request_key( $request_id, $recipe_id ), // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_value -- One request id.
			'posts_per_page' => 1,
			'orderby' => 'ID',
			'order' => 'DESC',
			'no_found_rows' => true,
			'suppress_filters' => true,
		) );
		if ( ! $posts ) {
			return null;
		}
		$post = $posts[0];
		if ( ! current_user_can( 'edit_post', $post->ID ) || ! self::post_contains_recipe( $post->ID, $recipe_id ) ) {
			return null;
		}
		return $post;
	}

	/**
	 * GET posts: the posts a recipe can be added to for "A post you already wrote" (the person's
	 * own, or every post for people who may edit others' posts), one related to the recipe, and
	 * the post the recipe is in now.
	 *
	 * Query: search, recipeId, page (1, 2, …).
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response { posts: list of { id, title, status, type, editor }, related: id|0,
	 *                          more: bool, parent: { id, title, status, editUrl, viewUrl }|null }.
	 */
	public static function posts( $request ) {
		$search = sanitize_text_field( (string) $request->get_param( 'search' ) );
		$recipe_id = absint( $request->get_param( 'recipeId' ) );
		$page = max( 1, absint( $request->get_param( 'page' ) ) );
		$per_page = 10;

		$args = array(
			'post_type' => WPRM_Recipe_Manager::get_placement_post_types(),
			'post_status' => WPRM_Recipe_Manager::get_placement_statuses(),
			'posts_per_page' => $per_page + 1,
			'orderby' => 'modified',
			'order' => 'DESC',
			'no_found_rows' => true,
			'suppress_filters' => false,
		);
		// Someone who cannot edit other people's posts, and a writer without all of Home, sees
		// their own posts.
		if ( ! WPRM_Onboarding::can_use_home() || ! current_user_can( 'edit_others_posts' ) ) {
			$args['author'] = get_current_user_id();
		}

		$format = function( $post ) {
			$title = get_the_title( $post );
			return array(
				'id' => $post->ID,
				'title' => '' !== $title ? html_entity_decode( $title, ENT_QUOTES, 'UTF-8' ) : __( '(no title)', 'wp-recipe-maker' ),
				'status' => $post->post_status,
				'type' => $post->post_type,
				'typeName' => 'post' === $post->post_type ? '' : self::post_type_name( $post->post_type ),
				'editor' => WPRM_Recipe_Manager::get_post_editor( $post ),
			);
		};
		$editable = function( $posts ) {
			return array_values( array_filter( $posts, function( $post ) {
				return current_user_can( 'edit_post', $post->ID );
			} ) );
		};

		$query_args = $args;
		$query_args['offset'] = ( $page - 1 ) * $per_page;
		if ( '' !== $search ) {
			$query_args['s'] = $search;
			$query_args['orderby'] = 'relevance';
		}
		$found = get_posts( $query_args );
		$more = count( $found ) > $per_page;
		$posts = $editable( array_slice( $found, 0, $per_page ) );

		// A related post: the best title match for the recipe's name (first page only).
		$related = 0;
		$parent = null;
		if ( $recipe_id && current_user_can( 'read_post', $recipe_id ) ) {
			if ( 1 === $page ) {
				$name = get_the_title( $recipe_id );
				$words = array_filter( preg_split( '/\s+/', strtolower( wp_strip_all_tags( $name ) ) ), function( $word ) {
					return strlen( $word ) > 3;
				} );
				$best = 0;
				foreach ( $editable( get_posts( array_merge( $args, array( 'posts_per_page' => 50 ) ) ) ) as $post ) {
					$title = strtolower( $post->post_title );
					$score = 0;
					foreach ( $words as $word ) {
						if ( false !== strpos( $title, $word ) ) {
							$score++;
						}
					}
					// Posts that already hold a recipe are less likely the place for another.
					if ( $score && false === strpos( $post->post_content, 'wp-recipe-maker/recipe' ) && false === strpos( $post->post_content, '[wprm-recipe' ) ) {
						$score += 0.5;
					}
					if ( $score > $best ) {
						$best = $score;
						$related = $post->ID;
					}
				}
				if ( $related && ! in_array( $related, wp_list_pluck( $posts, 'ID' ), true ) && '' === $search ) {
					array_unshift( $posts, get_post( $related ) );
				}
			}

			// The post the recipe is in now, when this person may read it.
			$parent_id = (int) get_post_meta( $recipe_id, 'wprm_parent_post_id', true );
			$parent_post = $parent_id ? get_post( $parent_id ) : null;
			if ( $parent_post && in_array( $parent_post->post_status, WPRM_Recipe_Manager::get_placement_statuses(), true ) && current_user_can( 'read_post', $parent_post->ID ) ) {
				$parent = array(
					'id' => $parent_post->ID,
					'title' => html_entity_decode( get_the_title( $parent_post ), ENT_QUOTES, 'UTF-8' ),
					'status' => $parent_post->post_status,
					'editUrl' => current_user_can( 'edit_post', $parent_post->ID ) ? get_edit_post_link( $parent_post->ID, 'raw' ) : '',
					'viewUrl' => 'publish' === $parent_post->post_status ? get_permalink( $parent_post ) : '',
				);
			} elseif ( $parent_post && in_array( $parent_post->post_status, WPRM_Recipe_Manager::get_placement_statuses(), true ) ) {
				// Someone who may not read that post only learns the recipe is in one.
				$parent = array(
					'id' => 0,
					'title' => '',
					'status' => '',
					'editUrl' => '',
					'viewUrl' => '',
				);
			}
		}

		return rest_ensure_response( array(
			'posts' => array_map( $format, $posts ),
			'related' => $related,
			'more' => $more,
			'parent' => $parent,
		) );
	}

	/**
	 * Singular name of a post type, for the post picker.
	 *
	 * @since 20.0.0
	 * @param string $type Post type.
	 * @return string
	 */
	private static function post_type_name( $type ) {
		$object = get_post_type_object( $type );
		return $object && isset( $object->labels->singular_name ) ? $object->labels->singular_name : $type;
	}

	/**
	 * GET look: what the look step offers. Query: postId (the recipe's post, optional), recipeId.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function get_look( $request ) {
		$post_id = absint( $request->get_param( 'postId' ) );
		$post_url = '';
		if ( $post_id ) {
			$post = get_post( $post_id );
			if ( ! $post || ! current_user_can( 'edit_post', $post_id ) ) {
				return new WP_Error( 'wprm_onboarding_post', __( 'This post cannot be found.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
			}
			$post_url = 'publish' === $post->post_status ? get_permalink( $post ) : get_preview_post_link( $post );
		}

		$kitchen = WPRM_Onboarding_Look::get_kitchen_examples();
		return rest_ensure_response( array(
			'templates' => WPRM_Onboarding_Look::get_templates(),
			'kitchen' => $kitchen,
			'colors' => WPRM_Onboarding_Look::get_colors(),
			'current' => WPRM_Onboarding_Look::get_current(),
			'buttonsLabel' => WPRM_Onboarding_Look::get_buttons_label(),
			'postUrl' => $post_url,
			'exampleUrl' => WPRM_Onboarding_Example::get_url(),
			'nonce' => wp_create_nonce( WPRM_Onboarding_Look::NONCE ),
		) );
	}

	/**
	 * GET look/designs: the WPRM Kitchen examples of the look step, with Kitchen's catalog asked
	 * again when its copy is old (the only place onboarding asks Kitchen: when the look step is
	 * open). The step shows the copy (or the shipped pictures) at once and swaps in this answer.
	 *
	 * @since 20.0.0
	 * @return WP_REST_Response
	 */
	public static function look_designs() {
		return rest_ensure_response( WPRM_Onboarding_Look::get_kitchen_examples( true ) );
	}

	/**
	 * POST look/install { templateId }: add the WPRM Kitchen design the person picked in the look
	 * step to the site, right before "Use this look" uses it (WPRM_Kitchen_Designs::install(), the
	 * Template Editor's "Add to my site"). Only an example the step offers, drawn live from the
	 * catalog copy. Nothing else changes: using it is POST look.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error { slug, name, templateId, added, templates }.
	 */
	public static function install_look_design( $request ) {
		$template_id = $request->get_param( 'templateId' );
		$offered = false;
		foreach ( WPRM_Onboarding_Look::get_kitchen_examples( false )['designs'] as $design ) {
			if ( $design['reference'] && is_string( $template_id ) && $design['templateId'] === $template_id ) {
				$offered = true;
			}
		}
		$installed = $offered ? false : WPRM_Kitchen_Designs::find_installed( is_string( $template_id ) ? $template_id : '' );
		if ( ! $offered && ! $installed ) {
			return new WP_Error( 'wprm_kitchen_design_unknown', __( 'This WPRM Kitchen design is not available. Reload the page and try again.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
		}
		$result = WPRM_Kitchen_Designs::install( $template_id );
		if ( is_wp_error( $result ) ) {
			return $result;
		}
		$result['templates'] = WPRM_Onboarding_Look::get_templates();
		return rest_ensure_response( $result );
	}

	/**
	 * POST look: "Use this look". Body: look { template, accent, buttons }, seen (required: the
	 * site's look when the step opened, GET look's "current").
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function apply_look( $request ) {
		$result = WPRM_Onboarding_Look::validate( $request->get_param( 'look' ) );
		if ( ! is_wp_error( $result ) ) {
			$result = WPRM_Onboarding_Look::apply( $result, $request->get_param( 'seen' ) );
		}
		if ( is_wp_error( $result ) ) {
			// Nothing was written: the publication is one atomic write.
			$data = $result->get_error_data();
			$result->add_data( array_merge( is_array( $data ) ? $data : array(), array(
				'status' => is_array( $data ) && isset( $data['status'] ) ? $data['status'] : 500,
				'nothingChanged' => true,
			) ) );
			return $result;
		}
		return rest_ensure_response( $result );
	}

	/**
	 * GET done: the closing screen's data. Query: recipeId.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function done( $request ) {
		$result = WPRM_Onboarding_Home::get_done( absint( $request->get_param( 'recipeId' ) ) );
		return is_wp_error( $result ) ? $result : rest_ensure_response( $result );
	}
}

WPRM_Api_Onboarding::init();
