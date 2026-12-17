<?php
/**
 * API for managing the recipe revisions.
 *
 * @link       https://bootstrapped.ventures
 * @since      5.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/api
 */

/**
 * API for managing the recipe revisions.
 *
 * @since      5.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/api
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Api_Manage_Revisions {

	/**
	 * Register actions and filters.
	 *
	 * @since    5.0.0
	 */
	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'api_register_data' ) );
	}

	/**
	 * Register data for the REST API.
	 *
	 * @since    5.0.0
	 */
	public static function api_register_data() {
		if ( function_exists( 'register_rest_field' ) ) {
			register_rest_route( 'wp-recipe-maker/v1', '/manage/revision', array(
				'callback' => array( __CLASS__, 'api_manage_revisions' ),
				'methods' => 'POST',
				'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
			) );
			register_rest_route( 'wp-recipe-maker/v1', '/manage/revision/bulk', array(
				'callback' => array( __CLASS__, 'api_manage_revisions_bulk_edit' ),
				'methods' => 'POST',
				'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
			) );
			register_rest_route( 'wp-recipe-maker/v1', '/manage/revision/(?P<id>\d+)', array(
				'callback' => array( __CLASS__, 'api_delete_revision' ),
				'methods' => 'DELETE',
				'args' => array(
					'id' => array(
						'validate_callback' => array( __CLASS__, 'api_validate_numeric' ),
					),
				),
				'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
			));
		}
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
	 * Validate ID in API call.
	 *
	 * @since 6.6.0
	 * @param mixed           $param Parameter to validate.
	 * @param WP_REST_Request $request Current request.
	 * @param mixed           $key Key.
	 */
	public static function api_validate_numeric( $param, $request, $key ) {
		return is_numeric( $param );
	}

	/**
	 * Handle manage recipe revisions call to the REST API.
	 *
	 * @since    5.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_manage_revisions( $request ) {
		// Parameters.
		$params = $request->get_params();

		$page = isset( $params['page'] ) ? intval( $params['page'] ) : 0;
		$page_size = isset( $params['pageSize'] ) ? intval( $params['pageSize'] ) : 25;
		$sorted = isset( $params['sorted'] ) ? $params['sorted'] : array( array( 'id' => 'id', 'desc' => true ) );
		$filtered = isset( $params['filtered'] ) && is_array( $params['filtered'] ) ? $params['filtered'] : array();

		// Existing links to #/revision/recipe_id=<id> show the revisions of that recipe.
		$fixed = isset( $params['filter'] ) && is_array( $params['filter'] ) && 2 === count( $params['filter'] ) ? array_values( $params['filter'] ) : false;
		if ( $fixed && 'recipe_id' === $fixed[0] && 0 < intval( $fixed[1] ) ) {
			$recipe_parent = intval( $fixed[1] );
		}

		// Starting query args.
		$args = array(
			'post_type' => 'revision',
			'post_status' => 'inherit',
			'posts_per_page' => $page_size,
			'offset' => $page * $page_size,
			'meta_query' => array(
				'relation' => 'AND',
				array(
					'key' => 'wprm_recipe',
					'compare' => 'EXISTS',
				),
			),
			'tax_query' => array(),
		);
		if ( isset( $recipe_parent ) ) {
			$args['post_parent'] = $recipe_parent;
		}

		// For restricted roles, paginate only the parents they can edit. Keep the
		// individual capability check below as the final authority for every row.
		if ( isset( $recipe_parent ) || ! WPRM_Manage_Recipe_Search::reads_every_recipe() ) {
			global $wpdb;
			if ( isset( $recipe_parent ) ) {
				$parents = array( $recipe_parent );
			} else {
				// Authors only need their own recipes. Drop other authors before
				// loading any parent posts, even on sites with large archives.
				$type = get_post_type_object( WPRM_POST_TYPE );
				$author = current_user_can( $type->cap->edit_others_posts ) ? '' : $wpdb->prepare( ' AND p.post_author = %d', get_current_user_id() );
				$parents = $wpdb->get_col( $wpdb->prepare(
					"SELECT p.ID FROM {$wpdb->posts} p WHERE p.post_type = %s",
					WPRM_POST_TYPE
				) . $author . " AND EXISTS (SELECT 1 FROM {$wpdb->posts} r WHERE r.post_parent = p.ID AND r.post_type = 'revision')" );
			}
			_prime_post_caches( $parents, false, false );
			$editable = array_filter( $parents, static function( $id ) {
				return current_user_can( 'edit_post', $id );
			} );
			if ( ! $editable ) {
				return rest_ensure_response( array( 'rows' => array(), 'total' => false, 'filtered' => 0, 'pages' => 0 ) );
			}
			$args['post_parent__in'] = array_values( $editable );
		}

		// Order.
		$args['order'] = $sorted[0]['desc'] ? 'DESC' : 'ASC';
		switch( $sorted[0]['id'] ) {
			case 'date':
				$args['orderby'] = 'date';
				break;
			case 'name':
				$args['orderby'] = 'title';
				break;
			case 'recipe_id':
				$args['orderby'] = 'post_parent';
				break;
			default:
			 	$args['orderby'] = 'ID';
		}

		// Filter.
		if ( $filtered ) {
			foreach ( $filtered as $filter ) {
				$value = $filter['value'];
				switch( $filter['id'] ) {
					case 'id':
						$args['wprm_search_id'] = $value;
						break;
					case 'date':
						$args['wprm_search_date'] = $value;
						break;
					case 'name':
						$args['wprm_search_title'] = $value;
						break;
					case 'recipe_id':
						$args['wprm_search_parent'] = $value;
						break;
				}
			}
		}

		// The search box: the revisions of the recipes with that name (or ID), and the ones
		// from when a recipe still had that name.
		$search = WPRM_Manage_Recipe_Search::from_request( $params );
		if ( '' !== $search ) {
			$args['wprm_search_recipe'] = $search;
		}

		add_filter( 'posts_where', array( __CLASS__, 'api_manage_revisions_query_where' ), 10, 2 );
		$query = new WP_Query( $args );
		remove_filter( 'posts_where', array( __CLASS__, 'api_manage_revisions_query_where' ), 10, 2 );

		$revisions = array();
		$posts = $query->posts;
		foreach ( $posts as $post ) {
			if ( WPRM_POST_TYPE !== get_post_type( $post->post_parent ) || ! current_user_can( 'edit_post', $post->post_parent ) || wp_is_post_autosave( $post ) ) {
				continue;
			}
			$recipe_data = WPRM_Recipe_Revisions::stored_revision_data( $post->ID );

			if ( $recipe_data ) {
				$post->id = $post->ID; // For bulk edit.
				// Only used for the optional size column. Never send a historical password.
				unset( $recipe_data['post_password'] );
				$post->recipe_data = $recipe_data;

				$revisions[] = $post;
			}
		}

		$data = array(
			'rows' => array_values( $revisions ),
			'total' => false,
			'filtered' => intval( $query->found_posts ),
			'pages' => ceil( $query->found_posts / $page_size ),
		);

		return rest_ensure_response( $data );
	}

	/**
	 * Filter the where recipes query.
	 *
	 * @since    5.0.0
	 */
	public static function api_manage_revisions_query_where( $where, $wp_query ) {
		global $wpdb;

		// Exclude autosaves before WordPress calculates the page size and total.
		$where .= " AND {$wpdb->posts}.post_name NOT LIKE CONCAT({$wpdb->posts}.post_parent, '-autosave%')";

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

		$recipe_search = $wp_query->get( 'wprm_search_recipe' );
		if ( is_string( $recipe_search ) && '' !== $recipe_search ) {
			$of_recipes = $wpdb->posts . '.post_parent IN (' . WPRM_Manage_Recipe_Search::in_list( WPRM_Manage_Recipe_Search::recipe_ids( $recipe_search ) ) . ')';

			$named = $wpdb->posts . '.post_title LIKE \'%' . esc_sql( $wpdb->esc_like( $recipe_search ) ) . '%\'';

			// The name a recipe had before is part of that recipe: who can't read every recipe
			// only finds it for the recipes that are theirs to read.
			if ( ! WPRM_Manage_Recipe_Search::reads_every_recipe() ) {
				$earlier = WPRM_Manage_Recipe_Search::earlier_name_recipe_ids( $recipe_search );
				$named = $earlier ? '( ' . $named . ' AND ' . $wpdb->posts . '.post_parent IN (' . WPRM_Manage_Recipe_Search::in_list( $earlier ) . ') )' : '1 = 0';
			}

			$where .= ' AND ( ' . $named . ' OR ' . $of_recipes . ' )';
		}

		$parent_search = $wp_query->get( 'wprm_search_parent' );
		if ( $parent_search ) {
			$where .= ' AND ' . $wpdb->posts . '.post_parent LIKE \'%' . esc_sql( $wpdb->esc_like( $parent_search ) ) . '%\'';
		}

		return $where;
	}

	/**
	 * Handle delete revision call to the REST API. Not using the regular revision REST API because of a capability problem.
	 *
	 * @since 6.6.0
	 * @param WP_REST_Request $request Current request.
	 */
	public static function api_delete_revision( $request ) {
		$revision_id = intval( $request['id'] );
		$revision = get_post( $revision_id );

		$revision_parent = wp_is_post_revision( $revision );
		if ( $revision_parent ) {
			$parent = get_post( $revision_parent );

			if ( WPRM_POST_TYPE === $parent->post_type && current_user_can( 'delete_post', $parent->ID ) ) {
				$deleted = wp_delete_post( $revision_id, true );

				return rest_ensure_response( $deleted );
			}
		}

		return rest_ensure_response( false );
	}

	/**
	 * Handle revisions bulk edit call to the REST API.
	 *
	 * @since    6.6.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_manage_revisions_bulk_edit( $request ) {
		// Parameters.
		$params = $request->get_params();

		$ids = isset( $params['ids'] ) ? array_map( 'intval', $params['ids'] ) : array();
		$action = isset( $params['action'] ) ? $params['action'] : false;

		if ( $ids && $action && $action['type'] ) {
			foreach ( $ids as $id ) {
				switch ( $action['type'] ) {
					case 'delete':
						self::api_delete_revision( array( 'id' => $id ) );
						break;
				}
			}

			return rest_ensure_response( true );
		}

		return rest_ensure_response( false );
	}
}

WPRM_Api_Manage_Revisions::init();
