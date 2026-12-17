<?php
/**
 * API for managing the ratings.
 *
 * @link       https://bootstrapped.ventures
 * @since      5.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/api
 */

/**
 * API for managing the ratings.
 *
 * @since      5.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/api
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Api_Manage_Ratings {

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
			register_rest_route( 'wp-recipe-maker/v1', '/manage/rating', array(
				'callback' => array( __CLASS__, 'api_manage_ratings' ),
				'methods' => 'POST',
				'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
			) );
			register_rest_route( 'wp-recipe-maker/v1', '/manage/rating/bulk', array(
				'callback' => array( __CLASS__, 'api_manage_ratings_bulk_edit' ),
				'methods' => 'POST',
				'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
			) );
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
	 * Handle manage taxonomies call to the REST API.
	 *
	 * @since    5.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_manage_ratings( $request ) {
		global $wpdb;

		// Parameters.
		$params = $request->get_params();

		// The counts next to the table's views.
		if ( WPRM_Manage_Counts::wanted( $params ) ) {
			return WPRM_Manage_Counts::respond( $params, array( __CLASS__, __FUNCTION__ ) );
		}

		$page = isset( $params['page'] ) ? intval( $params['page'] ) : 0;
		$page_size = isset( $params['pageSize'] ) ? intval( $params['pageSize'] ) : 25;
		$sorted = isset( $params['sorted'] ) ? $params['sorted'] : array( array( 'id' => 'id', 'desc' => true ) );
		$filtered = isset( $params['filtered'] ) ? $params['filtered'] : array();

		// Starting query args.
		$args = array(
			'limit' => $page_size,
			'offset' => $page * $page_size,
			'filter' => array(),
		);

		// Order.
		$args['order'] = $sorted[0]['desc'] ? 'DESC' : 'ASC';
		$args['orderby'] = $sorted[0]['id'];

		// Which rows are new since this user last opened the table (and, on the first request
		// of a visit, that everything is seen now).
		$seen = WPRM_Manage_Seen::for_request( 'rating', $params );

		// Filter.
		if ( $filtered ) {
			foreach ( $filtered as $filter ) {
				$value = $filter['value'];
				switch( $filter['id'] ) {
					case 'date':
						$args['filter'][] = WPRM_Manage_Date_Filter::where( 'date', $value );
						break;
					case 'rating':
						if ( 'low' === $value ) {
							// One to three stars: the ratings to look at.
							$args['filter'][] = 'rating BETWEEN 1 AND 3';
						} elseif ( 'all' !== $value ) {
							$args['filter'][] = 'rating = "' . esc_sql( intval( $value ) ) . '"';
						}
						break;
					case 'is_new':
						// New since this user last opened the table: the rows that get the mark.
						if ( 'yes' === $value ) {
							$args['filter'][] = $seen ? 'id > ' . intval( $seen['after'] ) : '1 = 0';
						}
						break;
					case 'type':
						if ( 'user' === $value ) {
							$args['filter'][] = 'recipe_id > 0';
						} elseif ( 'comment' === $value ) {
							$args['filter'][] = 'comment_id > 0';
						}
						break;
					case 'approved':
						if ( 'yes' === $value ) {
							$args['filter'][] = 'approved = 1';
						} elseif ( 'no' === $value ) {
							$args['filter'][] = 'approved = 0';
						}
						break;
					case 'has_comment':
						if ( 'yes' === $value ) {
							$args['filter'][] = 'has_comment = 1';
						} elseif ( 'no' === $value ) {
							$args['filter'][] = 'has_comment = 0';
						}
						break;
					case 'user_id':
						// Only digits filter on an ID (review 7); other text matches nothing.
						$args['filter'][] = ctype_digit( trim( (string) $value ) ) ? 'user_id LIKE "%' . esc_sql( $wpdb->esc_like( intval( $value ) ) ) . '%"' : '1 = 0';
						break;
					case 'ip':
						$args['filter'][] = 'ip LIKE "%' . esc_sql( $wpdb->esc_like( $value ) ) . '%"';
						break;
					case 'comment_id':
						// Only digits filter on an ID (review 7); other text matches nothing.
						$args['filter'][] = ctype_digit( trim( (string) $value ) ) ? 'comment_id LIKE "%' . esc_sql( $wpdb->esc_like( intval( $value ) ) ) . '%"' : '1 = 0';
						break;
					case 'recipe_id':
						// Only digits filter on an ID (review 7); other text matches nothing.
						$args['filter'][] = ctype_digit( trim( (string) $value ) ) ? 'recipe_id LIKE "%' . esc_sql( $wpdb->esc_like( intval( $value ) ) ) . '%"' : '1 = 0';
						break;
					case 'post_id':
						// Only digits filter on an ID (review 7); other text matches nothing.
						$args['filter'][] = ctype_digit( trim( (string) $value ) ) ? 'post_id LIKE "%' . esc_sql( $wpdb->esc_like( intval( $value ) ) ) . '%"' : '1 = 0';
						break;
				}
			}

		}

		// A link to the rows of one recipe, post or user, like #/rating/recipe_id=12: exactly those.
		$fixed = isset( $params['filter'] ) && is_array( $params['filter'] ) && 2 === count( $params['filter'] ) ? array_values( $params['filter'] ) : false;
		if ( $fixed && 'recipe_id' === $fixed[0] ) {
			// The ratings of a recipe are the ones given to it directly and the comment ratings,
			// which have no recipe ID, left on the recipe itself or on its parent post. The same
			// ratings make up the count in the Recipes table that links here.
			$fixed_recipe_id = intval( $fixed[1] );
			$fixed_recipe = $fixed_recipe_id ? WPRM_Recipe_Manager::get_recipe( $fixed_recipe_id ) : false;
			$comment_post_ids = array( $fixed_recipe_id );

			if ( $fixed_recipe && $fixed_recipe->parent_post_id() ) {
				$comment_post_ids[] = intval( $fixed_recipe->parent_post_id() );
			}

			$args['filter'][] = '( recipe_id = ' . $fixed_recipe_id . ' OR ( recipe_id = 0 AND comment_id > 0 AND post_id IN (' . implode( ', ', array_map( 'intval', $comment_post_ids ) ) . ') ) )';
		} elseif ( $fixed && in_array( $fixed[0], array( 'post_id', 'comment_id', 'user_id' ), true ) ) {
			$args['filter'][] = $fixed[0] . ' = ' . intval( $fixed[1] );
		}

		// The search box: the ratings of the recipes with that name (or ID). Like a link to the
		// ratings of one recipe above, that is what was given to a recipe directly and the
		// comment ratings left on the recipe or on the post it is in.
		$search = WPRM_Manage_Recipe_Search::from_request( $params );
		if ( '' !== $search ) {
			$search_recipe_ids = WPRM_Manage_Recipe_Search::recipe_ids( $search );

			if ( $search_recipe_ids ) {
				$args['filter'][] = '( recipe_id IN (' . WPRM_Manage_Recipe_Search::in_list( $search_recipe_ids ) . ') OR ( recipe_id = 0 AND comment_id > 0 AND post_id IN (' . WPRM_Manage_Recipe_Search::in_list( WPRM_Manage_Recipe_Search::comment_post_ids( $search_recipe_ids ) ) . ') ) )';
			} else {
				$args['filter'][] = '1 = 0';
			}
		}

		if ( $args['filter'] ) {
			$args['where'] = implode( ' AND ', $args['filter'] );
		}
		
		$query = WPRM_Rating_Database::get_ratings( $args );

		$total = $query['total'] ? $query['total'] : 0;
		// Copies: the rows of a query are kept for the rest of the request (WPRM_Rating_Database),
		// and what is added below depends on who asks.
		$rows = $query['ratings'] ? array_map( function( $row ) { return clone $row; }, array_values( $query['ratings'] ) ) : array();

		self::prime_rating_manage_caches( $rows );

		// Add extra infromation for the manage page.
		foreach ( $rows as $row ) {
			$row->type = 0 < $row->recipe_id ? 'user' : 'comment';
			$row->is_new = $seen && intval( $row->id ) > $seen['after'];

			if ( 0 < $row->user_id ) {
				$user = get_userdata( $row->user_id );

				if ( $user ) {
					$row->user = $user->display_name;
					$row->user_link = get_edit_user_link( $row->user_id );
				}
			}

			if ( 'user' === $row->type ) {
				$recipe = WPRM_Recipe_Manager::get_recipe( $row->recipe_id );

				if ( $recipe ) {
					$row->recipe = $recipe->name();

					$parent_post_id = $recipe->parent_post_id();

					if ( $parent_post_id ) {
						$row->post_id = $parent_post_id;
					}
				}
			} else {
				$comment = get_comment( $row->comment_id );

				if ( $comment ) {
					$content = trim( substr( $comment->comment_content, 0, 50 ) );

					if ( strlen( $comment->comment_content ) > 50 ) {
						$content .= '...';
					}

					$row->comment = $content;
					$row->comment_link = get_edit_comment_link( $row->comment_id );
					$row->comment_author = $comment->comment_author;
				}

				// A comment rating belongs to the recipe in the post it was left on, for who may
				// read that post: which recipe a private post holds is part of that post.
				if ( $row->post_id && WPRM_Recipe_Manager::current_user_can_read_post( $row->post_id ) ) {
					$post_recipe_ids = WPRM_Recipe_Manager::get_recipe_ids_from_post( $row->post_id );
					$post_recipe = $post_recipe_ids ? WPRM_Recipe_Manager::get_recipe( $post_recipe_ids[0] ) : false;

					if ( $post_recipe ) {
						$row->post_recipe_id = $post_recipe->id();
						$row->recipe = $post_recipe->name();
					}
				}
			}

			if ( $row->post_id ) {
				// The title is for who may read that post, the edit link for who may also edit it.
				$can_read_post = WPRM_Recipe_Manager::current_user_can_read_post( $row->post_id );
				$row->post = $can_read_post ? get_the_title( $row->post_id ) : '';
				$row->post_link = $can_read_post && current_user_can( 'edit_post', $row->post_id ) ? get_edit_post_link( $row->post_id ) : '';
			}
		}

		$data = array(
			'rows' => $rows,
			'total' => WPRM_Rating_Database::count_ratings(),
			'filtered' => $total,
			'pages' => ceil( $total / $page_size ),
		);

		if ( $seen ) {
			$data['new_after'] = $seen['after'];
			$data['new_since'] = $seen['since'];
		}

		return rest_ensure_response( $data );
	}

	/**
	 * Prime caches for related objects used while hydrating manage rows.
	 *
	 * @since    10.0.0
	 * @param    array $rows Rating rows returned for the current manage page.
	 */
	private static function prime_rating_manage_caches( $rows ) {
		if ( empty( $rows ) ) {
			return;
		}

		$user_ids = array();
		$comment_ids = array();
		$recipe_ids = array();
		$post_ids = array();

		foreach ( $rows as $row ) {
			if ( ! empty( $row->user_id ) ) {
				$user_ids[] = intval( $row->user_id );
			}

			if ( ! empty( $row->comment_id ) ) {
				$comment_ids[] = intval( $row->comment_id );
			}

			if ( ! empty( $row->recipe_id ) ) {
				$recipe_ids[] = intval( $row->recipe_id );
			}

			if ( ! empty( $row->post_id ) ) {
				$post_ids[] = intval( $row->post_id );
			}
		}

		$recipe_ids = array_values( array_unique( array_filter( array_map( 'intval', $recipe_ids ) ) ) );
		if ( ! empty( $recipe_ids ) ) {
			if ( function_exists( '_prime_post_caches' ) ) {
				_prime_post_caches( $recipe_ids, false, true );
			} else {
				update_meta_cache( 'post', $recipe_ids );
				foreach ( $recipe_ids as $recipe_id ) {
					get_post( $recipe_id );
				}
			}

			foreach ( $recipe_ids as $recipe_id ) {
				$parent_post_id = intval( get_post_meta( $recipe_id, 'wprm_parent_post_id', true ) );
				if ( $parent_post_id ) {
					$post_ids[] = $parent_post_id;
				}
			}
		}

		$post_ids = array_values( array_unique( array_filter( array_map( 'intval', $post_ids ) ) ) );
		if ( ! empty( $post_ids ) ) {
			if ( function_exists( '_prime_post_caches' ) ) {
				_prime_post_caches( $post_ids, false, true );
			} else {
				update_meta_cache( 'post', $post_ids );
				foreach ( $post_ids as $post_id ) {
					get_post( $post_id );
				}
			}
		}

		$comment_ids = array_values( array_unique( array_filter( array_map( 'intval', $comment_ids ) ) ) );
		if ( ! empty( $comment_ids ) ) {
			if ( function_exists( '_prime_comment_caches' ) ) {
				_prime_comment_caches( $comment_ids, true );
			} else {
				foreach ( $comment_ids as $comment_id ) {
					get_comment( $comment_id );
				}
			}
		}

		$user_ids = array_values( array_unique( array_filter( array_map( 'intval', $user_ids ) ) ) );
		if ( ! empty( $user_ids ) && function_exists( 'cache_users' ) ) {
			cache_users( $user_ids );
		}
	}

	/**
	 * Handle ratings bulk edit call to the REST API.
	 *
	 * @since    5.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_manage_ratings_bulk_edit( $request ) {
		// Parameters.
		$params = $request->get_params();

		$ids = isset( $params['ids'] ) ? array_map( 'intval', $params['ids'] ) : array();
		$action = isset( $params['action'] ) ? $params['action'] : false;

		if ( $ids && $action && $action['type'] ) {
			switch ( $action['type'] ) {
				case 'delete':
					WPRM_Rating_Database::delete_ratings( $ids );
					break;
			}

			return rest_ensure_response( true );
		}

		return rest_ensure_response( false );
	}
}

WPRM_Api_Manage_Ratings::init();
