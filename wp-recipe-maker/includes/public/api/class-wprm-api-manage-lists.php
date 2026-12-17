<?php
/**
 * API for managing the lists.
 *
 * @link       https://bootstrapped.ventures
 * @since      9.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/api
 */

/**
 * API for managing the lists.
 *
 * @since      9.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/api
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Api_Manage_Lists {

	/**
	 * Register actions and filters.
	 *
	 * @since    9.0.0
	 */
	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'api_register_data' ) );
	}

	/**
	 * Register data for the REST API.
	 *
	 * @since    9.0.0
	 */
	public static function api_register_data() {
		if ( function_exists( 'register_rest_field' ) ) {
			register_rest_route( 'wp-recipe-maker/v1', '/manage/list', array(
				'callback' => array( __CLASS__, 'api_manage_lists' ),
				'methods' => 'POST',
				'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
			) );
		}
	}

	/**
	 * Validate ID in API call.
	 *
	 * @since    9.0.0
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
	 * @since    9.0.0
	 */
	public static function api_required_permissions() {
		return current_user_can( WPRM_Settings::get( 'features_manage_access' ) );
	}

	/**
	 * Handle manage lists call to the REST API.
	 *
	 * @since    9.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_manage_lists( $request ) {
		// Parameters.
		$params = $request->get_params();
		WPRM_Manage_Parent_Posts::reset();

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
			'post_type' => WPRM_LIST_POST_TYPE,
			'post_status' => array( 'publish', 'future', 'pending', 'draft', 'private' ),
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
			case 'name':
				$args['orderby'] = 'title';
				break;
			case 'nbr_items':
				$args = WPRM_Manage_Sort::by_meta( $args, 'wprm_nbr_items', true );
				break;
			case 'nbr_items_internal':
				$args = WPRM_Manage_Sort::by_meta( $args, 'wprm_nbr_items_internal', true );
				break;
			case 'nbr_items_external':
				$args = WPRM_Manage_Sort::by_meta( $args, 'wprm_nbr_items_external', true );
				break;
			case 'metadata_name':
				$args = WPRM_Manage_Sort::by_meta( $args, 'wprm_metadata_name', false );
				break;
			case 'metadata_description':
				$args = WPRM_Manage_Sort::by_meta( $args, 'wprm_metadata_description', false );
				break;
			case 'parent_post_id':
				$args = WPRM_Manage_Sort::by_meta( $args, 'wprm_parent_post_id', true );
				break;
			case 'parent_post':
				// The name of the parent post, as far as the user may read it.
				$args = WPRM_Manage_Parent_Posts::sort_by_name( $args );
				break;
			default:
				// Default to order by ID.
			 	$args['orderby'] = 'ID';
		}

		// Filter.
		if ( $filtered ) {
			foreach ( $filtered as $filter ) {
				$args = self::update_args_for_filter( $args, $filter['id'], $filter['value'] );
			}
		}

		add_filter( 'posts_where', array( __CLASS__, 'api_manage_lists_query_where' ), 10, 2 );
		$query = new WP_Query( $args );
		remove_filter( 'posts_where', array( __CLASS__, 'api_manage_lists_query_where' ), 10, 2 );

		$lists = array();
		$posts = $query->posts;

		self::prime_list_manage_caches( $posts );

		foreach ( $posts as $post ) {
			$list = WPRM_List_Manager::get_list( $post );

			if ( ! $list ) {
				continue;
			}

			$lists[] = $list->get_data_manage();
		}

		// Got total number of lists.
		$total = (array) wp_count_posts( WPRM_LIST_POST_TYPE );
		unset( $total['trash'] );

		// Totals.
		$filtered_lists = intval( $query->found_posts );

		$data = array(
			'rows' => array_values( $lists ),
			'total' => array_sum( $total ),
			'filtered' => $filtered_lists,
			'pages' => ceil( $filtered_lists / $page_size ),
		);

		return rest_ensure_response( $data );
	}

	/**
	 * Prime caches for related objects used while hydrating manage rows.
	 *
	 * @since    10.0.0
	 * @param    array $posts Posts returned for the current manage page.
	 */
	private static function prime_list_manage_caches( $posts ) {
		if ( empty( $posts ) ) {
			return;
		}

		$post_ids = wp_list_pluck( $posts, 'ID' );
		$post_ids = array_values( array_unique( array_filter( array_map( 'intval', $post_ids ) ) ) );

		if ( empty( $post_ids ) ) {
			return;
		}

		update_meta_cache( 'post', $post_ids );

		// Items whose recipe or post is gone, for these rows only.
		WPRM_List_Missing_Items::prime( $post_ids );

		$parent_post_ids = array();

		foreach ( $post_ids as $post_id ) {
			$parent_post_id = intval( get_post_meta( $post_id, 'wprm_parent_post_id', true ) );
			if ( $parent_post_id ) {
				$parent_post_ids[] = $parent_post_id;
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
		}
	}

	/**
	 * Filter the where lists query.
	 *
	 * @since    9.0.0
	 */
	public static function update_args_for_filter( $args, $filter, $value ) {
		switch( $filter ) {
			case 'id':
				$args['wprm_search_id'] = $value;
				break;
			case 'date':
				$args['wprm_search_date'] = $value;
				break;
			case 'name':
				$args['wprm_search_title'] = $value;
				break;
			case 'note':
				$args['wprm_search_content'] = $value;
				break;
			case 'metadata_name':
				if ( '' !== $value ) {
					$args['meta_query'][] = array(
						'key' => 'wprm_metadata_name',
						'compare' => 'LIKE',
						'value' => $value,
					);
				}
				break;
			case 'metadata_description':
				if ( '' !== $value ) {
					$args['meta_query'][] = array(
						'key' => 'wprm_metadata_description',
						'compare' => 'LIKE',
						'value' => $value,
					);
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
			case 'missing_items':
				// Lists with an item whose recipe or post was deleted or is in the trash.
				if ( 'yes' === $value ) {
					$ids = WPRM_List_Missing_Items::list_ids();
					if ( isset( $args['post__in'] ) && is_array( $args['post__in'] ) && $args['post__in'] ) {
						$ids = array_intersect( $args['post__in'], $ids );
					}
					// An empty post__in would match every list.
					$args['post__in'] = $ids ? array_values( $ids ) : array( 0 );
				}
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
		}

		return $args;
	}

	/**
	 * Filter the where lists query.
	 *
	 * @since    9.0.0
	 */
	public static function api_manage_lists_query_where( $where, $wp_query ) {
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

		$content_search = $wp_query->get( 'wprm_search_content' );
		if ( $content_search ) {
			$where .= ' AND ' . $wpdb->posts . '.post_content LIKE \'%' . esc_sql( $wpdb->esc_like( $content_search ) ) . '%\'';
		}

		return $where;
	}
}

WPRM_Api_Manage_Lists::init();
