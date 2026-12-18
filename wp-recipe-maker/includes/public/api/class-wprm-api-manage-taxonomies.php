<?php
/**
 * API for managing the taxonomies.
 *
 * @link       https://bootstrapped.ventures
 * @since      5.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/api
 */

/**
 * API for managing the taxonomies.
 *
 * @since      5.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/api
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Api_Manage_Taxonomies {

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
			register_rest_route( 'wp-recipe-maker/v1', '/manage/taxonomy', array(
				'callback' => array( __CLASS__, 'api_manage_taxonomies' ),
				'methods' => 'POST',
				'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
			) );
			register_rest_route( 'wp-recipe-maker/v1', '/manage/taxonomy/merge', array(
				'callback' => array( __CLASS__, 'api_manage_taxonomies_merge' ),
				'methods' => 'POST',
				'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
			) );
			register_rest_route( 'wp-recipe-maker/v1', '/manage/taxonomy/clone', array(
				'callback' => array( __CLASS__, 'api_manage_taxonomies_clone' ),
				'methods' => 'POST',
				'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
			) );
			register_rest_route( 'wp-recipe-maker/v1', '/manage/taxonomy/label', array(
				'callback' => array( __CLASS__, 'api_manage_taxonomies_label' ),
				'methods' => 'POST',
				'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
			) );
			register_rest_route( 'wp-recipe-maker/v1', '/manage/taxonomy/language', array(
				'callback' => array( __CLASS__, 'api_manage_taxonomies_language' ),
				'methods' => 'POST',
				'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
			) );
			register_rest_route( 'wp-recipe-maker/v1', '/manage/taxonomy/bulk', array(
				'callback' => array( __CLASS__, 'api_manage_taxonomies_bulk_edit' ),
				'methods' => 'POST',
				'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
			) );
			register_rest_route( 'wp-recipe-maker/v1', '/manage/taxonomy/term-id', array(
				'callback' => array( __CLASS__, 'api_manage_taxonomies_term_id' ),
				'methods' => 'POST',
				'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
			) );
			register_rest_route( 'wp-recipe-maker/v1', '/manage/taxonomy/name-taken', array(
				'callback' => array( __CLASS__, 'api_manage_taxonomies_name_taken' ),
				'methods' => 'POST',
				'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
			) );
			register_rest_route( 'wp-recipe-maker/v1', '/manage/taxonomy/shopping-groups', array(
				'callback' => array( __CLASS__, 'api_manage_taxonomies_shopping_groups' ),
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
	 * Handle manage taxonomies call to the REST API.
	 *
	 * @since    5.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_manage_taxonomies( $request ) {
		// Parameters.
		$params = $request->get_params();

		// The counts next to the table's views.
		if ( WPRM_Manage_Counts::wanted( $params ) ) {
			return WPRM_Manage_Counts::respond( $params, array( __CLASS__, __FUNCTION__ ) );
		}

		$type = isset( $params['type'] ) ? sanitize_key( $params['type'] ) : '';
		$taxonomy = 'wprm_' . $type;

		if ( ! taxonomy_exists( $taxonomy ) ) {
			return false;
		}

		// Different type for links.
		if ( in_array( $type, array( 'ingredient', 'equipment' ) ) ) {
			$link_type = $type;
		} else {
			$link_type = 'term';
		}

		$page = isset( $params['page'] ) ? intval( $params['page'] ) : 0;
		$page_size = isset( $params['pageSize'] ) ? intval( $params['pageSize'] ) : 25;
		$sorted = isset( $params['sorted'] ) ? $params['sorted'] : array( array( 'id' => 'id', 'desc' => true ) );
		$filtered = isset( $params['filtered'] ) ? $params['filtered'] : array();
		$filtered = is_array( $filtered ) ? $filtered : array();
		$fixed_filter = isset( $params['filter'] ) && is_array( $params['filter'] ) && 2 === count( $params['filter'] ) ? $params['filter'] : false;

		if ( $fixed_filter ) {
			$filtered[] = array(
				'id' => sanitize_key( $fixed_filter[0] ),
				'value' => sanitize_text_field( $fixed_filter[1] ),
			);
		}

		// Starting query args.
		$args = array(
			'taxonomy' => $taxonomy,
			'hide_empty' => false,
			'number' => $page_size,
			'offset' => $page * $page_size,
			'count' => true,
		);

		// Order.
		$args['order'] = $sorted[0]['desc'] ? 'DESC' : 'ASC';
		switch( $sorted[0]['id'] ) {
			case 'name':
				$args['orderby'] = 'title';
				break;
			case 'slug':
				$args['orderby'] = 'slug';
				break;
			case 'count':
				$args['orderby'] = 'count';
				break;
			case 'total_count':
				$args['orderby'] = 'none';
				$args['wprm_orderby_total_count'] = true;
				break;
			case 'plural':
				$args = WPRM_Manage_Sort::by_meta( $args, 'wprm_' . $type . '_plural', false );
				break;
			case 'group':
				$args = WPRM_Manage_Sort::by_meta( $args, 'wprmp_ingredient_group', false );
				break;
			case 'eafl':
				$args = WPRM_Manage_Sort::by_meta( $args, 'wprmp_' . $link_type . '_eafl', true );
				break;
			case 'link':
				$args = WPRM_Manage_Sort::by_meta( $args, 'wprmp_' . $link_type . '_link', false );
				break;
			case 'link_nofollow':
				$args = WPRM_Manage_Sort::by_meta( $args, 'wprmp_' . $link_type . '_link_nofollow', false );
				break;
			case 'amazon_asin':
				$args = WPRM_Manage_Sort::by_meta( $args, 'wprmp_amazon_asin', false );
				break;
			// The Amazon product column: by the product's name.
			case 'amazon_product':
			case 'amazon_name':
				$args = WPRM_Manage_Sort::by_meta( $args, 'wprmp_amazon_name', false );
				break;
			case 'amazon_updated':
				$args = WPRM_Manage_Sort::by_meta( $args, 'wprmp_amazon_updated', true );
				break;
			case 'amazon_status':
				$args = WPRM_Manage_Sort::by_meta( $args, 'wprmp_amazon_status', false );
				break;
			case 'wpupg_custom_link':
				$args = WPRM_Manage_Sort::by_meta( $args, 'wpupg_custom_link', false );
				break;
			case 'wpupg_custom_image':
				$args = WPRM_Manage_Sort::by_meta( $args, 'wpupg_custom_image', false );
				break;
			case 'tooltip':
				$args['orderby'] = 'description';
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
					case 'name':
					case 'slug':
						// Special characters are stored encoded in the database because of the rich text editor.
						$value = htmlspecialchars( $value, ENT_QUOTES | ENT_SUBSTITUTE | ENT_HTML401 );

						if ( isset( $args['search'] ) && '' !== $args['search'] && '' !== $value ) {
							// A second text to find, like the search box next to a filter on the
							// slug: both have to match (see api_manage_taxonomies_query()).
							$args['wprm_search_also'][] = $value;
						} else {
							$args['search'] = $value;
						}
						break;
					case 'count':
					case 'total_count':
						// Used by a recipe or not, whatever the status of the recipe (not the trash).
						if ( 'unused' === $value || 'used' === $value ) {
							$args['wprm_filter_used'] = $value;
						}
						break;
					case 'plural':
						if ( 'is:empty' === $value ) {
							$args['wprm_filter_empty_meta'][] = 'wprm_' . $type . '_plural';
						} elseif ( '' !== $value ) {
							$args['meta_query'][] = array(
								'key' => 'wprm_' . $type . '_plural',
								'compare' => 'LIKE',
								'value' => $value,
							);
						}
						break;
					case 'group':
						if ( '' !== $value ) {
							$args['meta_query'][] = array(
								'key' => 'wprmp_ingredient_group',
								'compare' => 'LIKE',
								'value' => $value,
							);
						}
						break;
					case 'eafl':
						if ( '' !== $value ) {
							$args['meta_query'][] = array(
								'key' => 'wprmp_' . $link_type . '_eafl',
								'compare' => 'LIKE',
								'value' => $value,
							);
						}
						break;
					case 'link':
						if ( 'is:empty' === $value ) {
							$args['wprm_filter_empty_meta'][] = 'wprmp_' . $link_type . '_link';
						} elseif ( '' !== $value ) {
							$args['meta_query'][] = array(
								'key' => 'wprmp_' . $link_type . '_link',
								'compare' => 'LIKE',
								'value' => $value,
							);
						}
						break;
					// Equipment, "Link in Recipes": what decides the link recipes use (see
					// recipe_link_source_sql()). Not an address: a cloaked or replaced Easy Affiliate
					// Links link only gets one when it is output. The Link column filters the stored one.
					case 'effective_link':
						if ( 'equipment' === $type && in_array( $value, array( 'eafl', 'own', 'none' ), true ) ) {
							$args['wprm_recipe_link_source'] = $value;
						}
						break;
					// Equipment: its Amazon product by a text in the product's name, or by its exact ASIN.
					case 'amazon_lookup':
						$value = is_scalar( $value ) ? trim( (string) $value ) : '';
						if ( '' !== $value ) {
							$lookup = array(
								'relation' => 'OR',
								array(
									'key' => 'wprmp_amazon_name',
									'compare' => 'LIKE',
									'value' => $value,
								),
							);
							if ( preg_match( '/^[a-z0-9]{10}$/i', $value ) ) {
								$lookup[] = array(
									'key' => 'wprmp_amazon_asin',
									'compare' => 'IN',
									'value' => array_unique( array( $value, strtoupper( $value ) ) ),
								);
							}
							$args['meta_query'][] = $lookup;
						}
						break;
					case 'link_nofollow':
						if ( 'all' !== $value ) {
							$args['meta_query'][] = array(
								'key' => 'wprmp_' . $link_type . '_link_nofollow',
								'compare' => '=',
								'value' => $value,
							);

							// Only when link exists.
							$args['meta_query'][] = array(
								'key' => 'wprmp_' . $type . '_link',
								'compare' => '!=',
								'value' => '',
							);
						}
						break;
					// A product requires a non-empty ASIN.
					case 'amazon_product':
						if ( 'yes' === $value ) {
							$args['meta_query'][] = self::amazon_product_query( true );
						} elseif ( 'no' === $value ) {
							$args['meta_query'][] = self::amazon_product_query( false );
						} else {
							$args = self::amazon_status_filter( $args, $value );
						}
						break;
					// Existing views use the presence of the ASIN meta key, including a stored empty string.
					case 'amazon_asin':
						if ( 'all' !== $value ) {
							$args['meta_query'][] = array(
								'key' => 'wprmp_amazon_asin',
								'compare' => 'yes' === $value ? 'EXISTS' : 'NOT EXISTS',
							);
						}
						break;
					case 'amazon_name':
						if ( '' !== $value ) {
							$args['meta_query'][] = array(
								'key' => 'wprmp_amazon_name',
								'compare' => 'LIKE',
								'value' => $value,
							);
						}
						break;
					// The older Amazon Product Status column, exactly as it filtered (also in saved views
					// and the link of the notification emails).
					case 'amazon_status':
						if ( 'all' !== $value ) {
							if ( 'empty' === $value ) {
								// Filter for items with no ASIN.
								$args['meta_query'][] = array(
									'key' => 'wprmp_amazon_asin',
									'compare' => 'NOT EXISTS',
								);
							} else if ( 'not_in_stock' === $value ) {
								// Filter for any status that is NOT "IN_STOCK".
								// Use custom WHERE clause to exclude items where status is "IN_STOCK" (plain or JSON).
								$args['wprm_filter_not_in_stock'] = true;
								// Also ensure ASIN exists (status only makes sense if ASIN is set).
								$args['meta_query'][] = array(
									'key' => 'wprmp_amazon_asin',
									'compare' => 'EXISTS',
								);
								// Ensure status exists.
								$args['meta_query'][] = array(
									'key' => 'wprmp_amazon_status',
									'compare' => 'EXISTS',
								);
							} else if ( 'notification_statuses' === $value ) {
								$notification_statuses = class_exists( 'WPRMP_Amazon_Status_Notifications' ) ? WPRMP_Amazon_Status_Notifications::get_notification_statuses() : array();

								if ( ! empty( $notification_statuses ) ) {
									$args['meta_query'][] = array(
										'key' => 'wprmp_amazon_status',
										'compare' => 'IN',
										'value' => $notification_statuses,
									);
									// Also ensure ASIN exists (status only makes sense if ASIN is set).
									$args['meta_query'][] = array(
										'key' => 'wprmp_amazon_asin',
										'compare' => 'EXISTS',
									);
									$args['meta_query'][] = array(
										'key' => 'wprmp_amazon_asin',
										'compare' => '!=',
										'value' => '',
									);
								} else {
									$args['meta_query'][] = array(
										'key' => 'wprmp_amazon_status',
										'compare' => '=',
										'value' => '__wprm_no_notification_status__',
									);
								}
							} else {
								// Filter by status type (stored as plain string).
								$args['meta_query'][] = array(
									'key' => 'wprmp_amazon_status',
									'compare' => '=',
									'value' => $value,
								);
								// Also ensure ASIN exists (status only makes sense if ASIN is set).
								$args['meta_query'][] = array(
									'key' => 'wprmp_amazon_asin',
									'compare' => 'EXISTS',
								);
							}
						}
						break;
					case 'image_id':
						if ( 'all' !== $value ) {
							$compare = 'yes' === $value ? 'EXISTS' : 'NOT EXISTS';

							$image_field = 'equipment' === $type || 'ingredient' === $type ? $type : 'term';

							$args['meta_query'][] = array(
								'key' => 'wprmp_' . $image_field . '_image_id',
								'compare' => $compare,
							);
						}
						break;
					case 'product':
						if ( 'all' !== $value && in_array( $type, array( 'ingredient', 'equipment' ), true ) ) {
							$args['meta_query'][] = array(
								'key' => 'wprmp_product',
								'compare' => 'yes' === $value ? 'EXISTS' : 'NOT EXISTS',
							);
						}
						break;
					case 'wpupg_custom_link':
						if ( '' !== $value ) {
							$args['meta_query'][] = array(
								'key' => 'wpupg_custom_link',
								'compare' => 'LIKE',
								'value' => $value,
							);
						}
						break;
					case 'wpupg_custom_image':
						if ( 'all' !== $value ) {
							if ( 'yes' === $value ) {
								$args['meta_query'][] = array(
									'key' => 'wpupg_custom_image',
									'compare' => 'EXISTS',
								);
							} else {
								$args['meta_query'][] = array(
									'key' => 'wpupg_custom_image',
									'compare' => 'NOT EXISTS',
								);
							}
						}
						break;
					case 'tooltip':
						if ( '' !== $value ) {
							$args['description__like'] = $value;
						}
						break;
				}
			}
		}

		add_filter( 'terms_clauses', array( __CLASS__, 'api_manage_taxonomies_query' ), 10, 3 );
		$query = new WP_Term_Query( $args );

		unset( $args['number'] );
		unset( $args['offset'] );
		$filtered_terms = wp_count_terms( $args );
		remove_filter( 'terms_clauses', array( __CLASS__, 'api_manage_taxonomies_query' ), 10, 3 );

		$total_terms = wp_count_terms( array( 'taxonomy' => $taxonomy, 'hide_empty' => false ) );
		$rows = $query->terms ? array_values( $query->terms ) : array();

		self::prime_taxonomy_manage_caches( $rows, $type );

		// Count non-trashed recipes only. Imported terms can also be linked to ordinary posts.
		if ( ! empty( $rows ) ) {
			global $wpdb;
			$term_ids = wp_list_pluck( $rows, 'term_taxonomy_id' );
			$term_ids_placeholder = implode( ',', array_fill( 0, count( $term_ids ), '%d') );
			
			$total_counts = $wpdb->get_results( $wpdb->prepare("
				SELECT tt.term_taxonomy_id, COUNT(p.ID) as total_count
				FROM {$wpdb->term_taxonomy} tt
				LEFT JOIN {$wpdb->term_relationships} tr ON tt.term_taxonomy_id = tr.term_taxonomy_id
				LEFT JOIN {$wpdb->posts} p ON tr.object_id = p.ID
				WHERE tt.term_taxonomy_id IN ({$term_ids_placeholder})
				AND p.post_type = %s
				AND p.post_status != 'trash'
				GROUP BY tt.term_taxonomy_id
			", array_merge( $term_ids, array( WPRM_POST_TYPE ) ) ), OBJECT_K);
			
			// Update counts in returned terms
			foreach ( $rows as $row ) {
				if ( isset( $total_counts[ $row->term_taxonomy_id ] ) ) {
					$row->total_count = $total_counts[$row->term_taxonomy_id]->total_count;
				} else {
					$row->total_count = 0;
				}
			}
		}

		// Extra information needed.
		if ( 'nutrition_ingredient' === $type ) {
			// Nutrition ingredient is a special case.
			foreach( $rows as $index => $row ) {
				$nutrition = WPRMPN_Ingredient_Manager::get_nutrition( $row->term_id );

				if ( $nutrition ) {
					$row->amount = $nutrition['amount'];
					$row->unit = $nutrition['unit'];
					$row->facts = $nutrition['nutrients'];
				} else {
					$row->amount = '';
					$row->unit = '';
					$row->facts = array();
				}
			}
		} else {
			// Only get permalinks if has archive pages.
			$has_archive_pages = WPRM_Taxonomies::has_archive_pages( $taxonomy );

			$default_suitablefordiet_terms = WPRM_Taxonomies::get_diet_taxonomy_terms();

			// Extra information needed for most other taxonomies.
			foreach( $rows as $index => $row ) {
				// Permalink if archive is enabled.
				$row->permalink = false;
				if ( $has_archive_pages ) {
					$permalink = get_term_link( $row->term_id, $taxonomy );
					$row->permalink = is_wp_error( $permalink ) ? false : $permalink;
				}

				$row->language = WPRM_Compatibility::get_term_language( $row->term_id, $taxonomy );

				// Special meta key naming for ingredient and equipment.
				$meta_key = 'term';
				if ( 'ingredient' === $type ) { $meta_key = 'ingredient'; }
				if ( 'equipment' === $type ) { $meta_key = 'equipment'; }

				// Term image.
				$row->image_id = get_term_meta( $row->term_id, 'wprmp_' . $meta_key . '_image_id', true );
				$row->image_url = '';

				if ( $row->image_id ) {
					$thumb = wp_get_attachment_image_src( $row->image_id, array( 150, 999 ) );

					if ( $thumb && isset( $thumb[0] ) ) {
						$row->image_url = $thumb[0];
					}
				}

				// EAFL integration.
				$row->eafl = get_term_meta( $row->term_id, 'wprmp_' . $meta_key . '_eafl', true );

				if ( $row->eafl && class_exists( 'EAFL_Link_Manager' ) ) {
					$link = EAFL_Link_Manager::get_link( $row->eafl );

					if ( $link ) {
						$row->eafl_details = $link->get_data_manage();	
					}
				}

				// Term link.
				$row->link = get_term_meta( $row->term_id, 'wprmp_' . $meta_key . '_link', true );
				$row->link_nofollow = '';
				if ( $row->link ) {
					$link_nofollow = get_term_meta( $row->term_id, 'wprmp_' . $meta_key . '_link_nofollow', true );
					$row->link_nofollow = in_array( $link_nofollow, array( 'default', 'nofollow', 'follow', 'sponsored' ) ) ? $link_nofollow : 'default';
				}

				// Grid integration.
				$row->wpupg_custom_link = get_term_meta( $row->term_id, 'wpupg_custom_link', true );
				$row->wpupg_custom_image = get_term_meta( $row->term_id, 'wpupg_custom_image', true );
				$row->wpupg_custom_image_url = '';

				if ( $row->wpupg_custom_image ) {
					$thumb = wp_get_attachment_image_src( $row->wpupg_custom_image, array( 150, 999 ) );

					if ( $thumb && isset( $thumb[0] ) ) {
						$row->wpupg_custom_image_url = $thumb[0];
					}
				}

				// Type specific fields.
				switch ( $type ) {
					case 'ingredient':
						$row->plural = get_term_meta( $row->term_id, 'wprm_ingredient_plural', true );
						$row->unit_system_names = array(
							1 => array(
								'singular' => get_term_meta( $row->term_id, 'wprm_ingredient_unit_system_1_singular', true ),
								'plural' => get_term_meta( $row->term_id, 'wprm_ingredient_unit_system_1_plural', true ),
							),
							2 => array(
								'singular' => get_term_meta( $row->term_id, 'wprm_ingredient_unit_system_2_singular', true ),
								'plural' => get_term_meta( $row->term_id, 'wprm_ingredient_unit_system_2_plural', true ),
							),
						);
						$row->group = get_term_meta( $row->term_id, 'wprmp_ingredient_group', true );
						$row->product = class_exists( 'WPRMPP_Meta' ) ? WPRMPP_Meta::get_product_from_term_id( $row->term_id ) : false;
						break;
						case 'ingredient_unit':
							$row->plural = get_term_meta( $row->term_id, 'wprm_ingredient_unit_plural', true );
							$row->connector = get_term_meta( $row->term_id, 'wprm_ingredient_unit_connector', true );
							$row->connector_spacing = WPRM_Ingredient_Display::sanitize_connector_spacing( get_term_meta( $row->term_id, 'wprm_ingredient_unit_connector_spacing', true ) );
							$row->connector_pluralizes_ingredient = '1' === get_term_meta( $row->term_id, 'wprm_ingredient_unit_connector_pluralizes_ingredient', true );
							break;
					case 'equipment':
						$row->affiliate_html = get_term_meta( $row->term_id, 'wprmp_equipment_affiliate_html', true );
						$row->amazon_asin = get_term_meta( $row->term_id, 'wprmp_amazon_asin', true );
						$row->amazon_name = get_term_meta( $row->term_id, 'wprmp_amazon_name', true );
						$row->amazon_image = get_term_meta( $row->term_id, 'wprmp_amazon_image', true );
						$row->amazon_image_width = get_term_meta( $row->term_id, 'wprmp_amazon_image_width', true );
						$row->amazon_image_height = get_term_meta( $row->term_id, 'wprmp_amazon_image_height', true );
						$row->amazon_updated = get_term_meta( $row->term_id, 'wprmp_amazon_updated', true );
						$row->amazon_status = get_term_meta( $row->term_id, 'wprmp_amazon_status', true );
						// The link recipes use ("Link in Recipes"), as they output it.
						$row->recipe_link = self::equipment_recipe_link( $row->term_id );
						// Get non-affiliate product URL for linking.
						if ( $row->amazon_asin && class_exists( 'WPRMP_Amazon' ) ) {
							$row->amazon_product_url = WPRMP_Amazon::get_product_url( $row->amazon_asin );
						} else {
							$row->amazon_product_url = '';
						}
						$row->product = class_exists( 'WPRMPP_Meta' ) ? WPRMPP_Meta::get_product_from_term_id( $row->term_id ) : false;
						break;
					case 'suitablefordiet':
						$row->label = get_term_meta( $row->term_id, 'wprm_term_label', true );
						if ( isset( $row->actual_name ) ) {
							$row->name = $row->actual_name;
						}
						$row->is_default = in_array( $row->name, array_keys( $default_suitablefordiet_terms ) );

						break;
					case 'glossary_term':
						$row->tooltip = $row->description;
						break;
				}
			}
		}

		$data = array(
			'rows' => $rows,
			'total' => intval( $total_terms ),
			'filtered' => intval( $filtered_terms ),
			'pages' => ceil( $filtered_terms / $page_size ),
		);

		return rest_ensure_response( $data );
	}

	/**
	 * Prime caches for related objects used while hydrating manage rows.
	 *
	 * @since    10.0.0
	 * @param    array  $rows Term rows returned for the current manage page.
	 * @param    string $type Manage taxonomy type.
	 */
	private static function prime_taxonomy_manage_caches( $rows, $type ) {
		if ( empty( $rows ) ) {
			return;
		}

		$term_ids = wp_list_pluck( $rows, 'term_id' );
		$term_ids = array_values( array_unique( array_filter( array_map( 'intval', $term_ids ) ) ) );

		if ( empty( $term_ids ) ) {
			return;
		}

		update_meta_cache( 'term', $term_ids );

		$meta_key = 'term';
		if ( 'ingredient' === $type ) {
			$meta_key = 'ingredient';
		} elseif ( 'equipment' === $type ) {
			$meta_key = 'equipment';
		}

		$attachment_ids = array();
		foreach ( $term_ids as $term_id ) {
			$image_id = intval( get_term_meta( $term_id, 'wprmp_' . $meta_key . '_image_id', true ) );
			if ( $image_id ) {
				$attachment_ids[] = $image_id;
			}

			$wpupg_custom_image = intval( get_term_meta( $term_id, 'wpupg_custom_image', true ) );
			if ( $wpupg_custom_image ) {
				$attachment_ids[] = $wpupg_custom_image;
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
	}

	/**
	 * Filter the taxonomy query clauses.
	 *
	 * @since	5.0.0
	 */
	public static function api_manage_taxonomies_query( $pieces, $taxonomies, $args ) {
		global $wpdb;

		$order_by_total_count = isset( $args['wprm_orderby_total_count'] ) && $args['wprm_orderby_total_count'];
		if ( $order_by_total_count && 'count' !== $args['fields'] ) {
			$taxonomy = isset( $taxonomies[0] ) ? sanitize_key( $taxonomies[0] ) : '';

			if ( $taxonomy ) {
				// Calculate the all-status count before pagination so sorting works across the complete result set.
				$pieces['join'] .= $wpdb->prepare(
					" LEFT JOIN (
						SELECT tr.term_taxonomy_id, COUNT(p.ID) AS total_count
						FROM {$wpdb->term_relationships} tr
						INNER JOIN {$wpdb->term_taxonomy} count_tt ON count_tt.term_taxonomy_id = tr.term_taxonomy_id
						INNER JOIN {$wpdb->posts} p ON p.ID = tr.object_id
						WHERE count_tt.taxonomy = %s
						AND p.post_type = %s
						AND p.post_status != 'trash'
						GROUP BY tr.term_taxonomy_id
					) wprm_total_counts ON wprm_total_counts.term_taxonomy_id = tt.term_taxonomy_id",
					$taxonomy,
					WPRM_POST_TYPE
				);

				$order = isset( $pieces['order'] ) && 'DESC' === strtoupper( $pieces['order'] ) ? 'DESC' : 'ASC';
				$pieces['fields'] .= ', COALESCE(wprm_total_counts.total_count, 0) AS wprm_total_count';
				$pieces['orderby'] = "ORDER BY wprm_total_count {$order}, t.term_id {$order}";
				$pieces['order'] = '';
			}
		}
		
		// More texts to find in the name or slug, next to the one WordPress searches for.
		if ( isset( $args['wprm_search_also'] ) && is_array( $args['wprm_search_also'] ) ) {
			foreach ( $args['wprm_search_also'] as $text ) {
				$like = '%' . $wpdb->esc_like( $text ) . '%';
				$pieces['where'] .= $wpdb->prepare( ' AND ( t.name LIKE %s OR t.slug LIKE %s )', $like, $like );
			}
		}

		// Equipment by what decides the link recipes use (see recipe_link_source_sql()).
		if ( isset( $args['wprm_recipe_link_source'] ) ) {
			$sql = self::recipe_link_source_sql();
			switch ( $args['wprm_recipe_link_source'] ) {
				case 'eafl':
					$pieces['where'] .= " AND {$sql['eafl']}";
					break;
				case 'own':
					$pieces['where'] .= " AND NOT {$sql['eafl']} AND {$sql['own']}";
					break;
				case 'none':
					$pieces['where'] .= " AND NOT {$sql['eafl']} AND NOT {$sql['own']}";
					break;
			}
		}

		// Terms no recipe uses, or the ones a recipe does use. A recipe in the trash doesn't count.
		$used = isset( $args['wprm_filter_used'] ) ? $args['wprm_filter_used'] : false;
		if ( 'unused' === $used || 'used' === $used ) {
			$pieces['where'] .= ' AND ' . ( 'unused' === $used ? 'NOT ' : '' ) . $wpdb->prepare( "EXISTS (
				SELECT 1 FROM {$wpdb->term_relationships} used_tr
				INNER JOIN {$wpdb->posts} used_p ON used_p.ID = used_tr.object_id
				WHERE used_tr.term_taxonomy_id = tt.term_taxonomy_id
				AND used_p.post_type = %s
				AND used_p.post_status != 'trash'
			)", WPRM_POST_TYPE );
		}

		// Terms with nothing filled in for a field, like no link or no plural. Not a meta query:
		// its "not there or empty" joins every meta of a term, which counts a term several times.
		if ( isset( $args['wprm_filter_empty_meta'] ) && is_array( $args['wprm_filter_empty_meta'] ) ) {
			foreach ( $args['wprm_filter_empty_meta'] as $meta_key ) {
				$pieces['where'] .= $wpdb->prepare(
					" AND NOT EXISTS (
						SELECT 1 FROM {$wpdb->termmeta} empty_tm
						WHERE empty_tm.term_id = t.term_id
						AND empty_tm.meta_key = %s
						AND empty_tm.meta_value != ''
					)",
					$meta_key
				);
			}
		}

		$id_search = isset( $args['wprm_search_id'] ) ? $args['wprm_search_id'] : false;
		if ( $id_search ) {
			$pieces['where'] .= ' AND t.term_id LIKE \'%' . esc_sql( $wpdb->esc_like( $id_search ) ) . '%\'';
		}

		// Filter for "not_in_stock" - exclude items where status is "IN_STOCK".
		$filter_not_in_stock = isset( $args['wprm_filter_not_in_stock'] ) ? $args['wprm_filter_not_in_stock'] : false;
		if ( $filter_not_in_stock ) {
			// Exclude terms where amazon_status is exactly "IN_STOCK".
			$pieces['where'] .= " AND NOT EXISTS (
				SELECT 1 FROM {$wpdb->termmeta} tm
				WHERE tm.term_id = t.term_id
				AND tm.meta_key = 'wprmp_amazon_status'
				AND tm.meta_value = 'IN_STOCK'
			)";
		}

		return $pieces;
	}

	/**
	 * SQL conditions on an equipment (t.term_id) for what decides the link recipes use, as
	 * WPRMP_SC_Equipment::link() decides it: 'eafl' while Easy Affiliate Links is active and the
	 * stored ID is one of its links (in any status: EAFL_Link_Manager::get_link() finds trashed
	 * ones too, and its shortcode then outputs the name without a link); 'own' for a link of its
	 * own (an Amazon product's or one set by hand). Each a correlated EXISTS on the term's meta,
	 * without looking at every link of the site.
	 *
	 * @since	20.0.0
	 * @return	array { eafl, own }
	 */
	private static function recipe_link_source_sql() {
		global $wpdb;

		$eafl = '( 1 = 0 )';
		if ( class_exists( 'EAFL_Link_Manager' ) && defined( 'EAFL_POST_TYPE' ) ) {
			$eafl = $wpdb->prepare(
				"EXISTS ( SELECT 1 FROM {$wpdb->termmeta} wprm_eafl INNER JOIN {$wpdb->posts} wprm_eafl_post ON wprm_eafl_post.ID = CAST( wprm_eafl.meta_value AS UNSIGNED ) AND wprm_eafl_post.post_type = %s WHERE wprm_eafl.term_id = t.term_id AND wprm_eafl.meta_key = %s AND wprm_eafl.meta_value <> '' )",
				EAFL_POST_TYPE,
				'wprmp_equipment_eafl'
			);
		}

		$own = $wpdb->prepare(
			"EXISTS ( SELECT 1 FROM {$wpdb->termmeta} wprm_own WHERE wprm_own.term_id = t.term_id AND wprm_own.meta_key = %s AND TRIM( wprm_own.meta_value ) <> '' )",
			'wprmp_equipment_link'
		);

		return array( 'eafl' => $eafl, 'own' => $own );
	}

	/**
	 * The link recipes use for an equipment, as their equipment list outputs it
	 * (WPRMP_SC_Equipment::link()): with Easy Affiliate Links active and one of its links stored,
	 * that plugin's own [eafl] shortcode output, so its cloaking (the shortlink), replacement,
	 * inactive and trashed links and links without a destination are what visitors get;
	 * otherwise the equipment's own link (an Amazon product's or one set by hand).
	 *
	 * @since	20.0.0
	 * @param	int $term_id Equipment term ID.
	 * @return	array {
	 *     @type string $source      'eafl', 'own' or 'none': what decides it.
	 *     @type string $state       'link' (one address), 'html' (Easy Affiliate Links HTML in place
	 *                               of the name, no one address) or 'text' (the name without a link).
	 *     @type string $href        The address in the recipe (the shortlink of a cloaked link), or ''.
	 *     @type string $destination Where it leads (the link's URL), or ''.
	 *     @type bool   $cloaked     Whether $href is Easy Affiliate Links' shortlink.
	 *     @type int    $eafl_id     The stored Easy Affiliate Links link, 0 without.
	 *     @type string $eafl_name   Its name.
	 *     @type int    $used_id     The link output, another one when replaced.
	 *     @type string $used_name   Its name.
	 *     @type bool   $replaced    Whether a replacement link is output.
	 *     @type string $reason      Why there is no link: 'trashed', 'inactive', 'no_destination'.
	 *     @type bool   $disabled    Whether equipment links are turned off in the settings.
	 * }
	 */
	public static function equipment_recipe_link( $term_id ) {
		$term_id = intval( $term_id );
		$result = array(
			'source' => 'none',
			'state' => 'text',
			'href' => '',
			'destination' => '',
			'cloaked' => false,
			'eafl_id' => 0,
			'eafl_name' => '',
			'used_id' => 0,
			'used_name' => '',
			'replaced' => false,
			'reason' => '',
			'disabled' => class_exists( 'WPRM_Settings' ) && false === WPRM_Settings::get( 'equipment_links_enabled' ),
		);

		$eafl_id = intval( get_term_meta( $term_id, 'wprmp_equipment_eafl', true ) );
		$eafl_link = $eafl_id && class_exists( 'EAFL_Link_Manager' ) ? EAFL_Link_Manager::get_link( $eafl_id ) : false;

		if ( $eafl_link ) {
			$result['source'] = 'eafl';
			$result['eafl_id'] = $eafl_id;
			$result['eafl_name'] = method_exists( $eafl_link, 'name' ) ? (string) $eafl_link->name() : '';

			// The link the shortcode outputs (Easy Affiliate Links Premium's replacement), to explain.
			$used = apply_filters( 'eafl_shortcode_link', $eafl_link, $eafl_id );
			$used_ok = is_object( $used ) && method_exists( $used, 'id' );
			if ( $used_ok ) {
				$result['used_id'] = intval( $used->id() );
				$result['used_name'] = method_exists( $used, 'name' ) ? (string) $used->name() : '';
				$result['replaced'] = $result['used_id'] !== $eafl_id;
			}

			// What the recipe outputs, around a marker in place of the equipment's name.
			$marker = 'wprm-recipe-link-marker';
			$output = shortcode_exists( 'eafl' ) ? trim( do_shortcode( '[eafl id="' . $eafl_id . '"]' . $marker . '[/eafl]' ) ) : '';

			if ( preg_match( '/<a\s([^>]*)>\s*' . preg_quote( $marker, '/' ) . '\s*<\/a>/i', $output, $anchor ) ) {
				$result['state'] = 'link';
				if ( preg_match( '/\shref\s*=\s*("|\')(.*?)\1/i', ' ' . $anchor[1], $href ) ) {
					$result['href'] = html_entity_decode( $href[2], ENT_QUOTES, 'UTF-8' );
				}
				$result['cloaked'] = (bool) preg_match( '/\bclass\s*=\s*("|\')[^"\']*\beafl-link-cloaked\b/i', $anchor[1] );
				if ( preg_match( '/\sdata-eafl-id\s*=\s*("|\')(\d+)\1/i', ' ' . $anchor[1], $id ) ) {
					$rendered = EAFL_Link_Manager::get_link( intval( $id[2] ) );
					if ( $rendered && method_exists( $rendered, 'url' ) ) {
						$result['destination'] = trim( (string) $rendered->url() );
					}
				}
				if ( ! $result['destination'] && ! $result['cloaked'] ) {
					$result['destination'] = $result['href'];
				}
			} elseif ( '' !== $output && false === strpos( $output, $marker ) ) {
				// HTML of its own in place of the name: no one address to show or export.
				$result['state'] = 'html';
			} else {
				$result['state'] = 'text';
				if ( ! $used_ok || ( method_exists( $used, 'post_status' ) && 'trash' === $used->post_status() ) ) {
					$result['reason'] = 'trashed';
				} elseif ( method_exists( $used, 'active' ) && 'no' === $used->active() ) {
					$result['reason'] = 'inactive';
				} else {
					$result['reason'] = 'no_destination';
				}
			}

			return $result;
		}

		$own = trim( (string) get_term_meta( $term_id, 'wprmp_equipment_link', true ) );
		if ( '' !== $own ) {
			$result['source'] = 'own';
			$result['state'] = 'link';
			$result['href'] = $own;
			$result['destination'] = $own;
		}

		return $result;
	}

	/**
	 * Meta query for equipment that has an Amazon product (an ASIN that isn't empty), or that
	 * has none (no ASIN, or an empty one that older saves left).
	 *
	 * @since	20.0.0
	 * @param	bool $has Whether it has one.
	 */
	private static function amazon_product_query( $has ) {
		if ( $has ) {
			return array(
				'key' => 'wprmp_amazon_asin',
				'compare' => '!=',
				'value' => '',
			);
		}

		return array(
			'relation' => 'OR',
			array(
				'key' => 'wprmp_amazon_asin',
				'compare' => 'NOT EXISTS',
			),
			array(
				'key' => 'wprmp_amazon_asin',
				'compare' => '=',
				'value' => '',
			),
		);
	}

	/**
	 * Filter equipment on the availability of its Amazon product, for the Amazon Product column:
	 * one availability type, any but in stock ('not_in_stock') or the ones the notification
	 * settings watch ('notification_statuses'). The older status column keeps its own filter.
	 *
	 * @since	20.0.0
	 * @param	array  $args  Term query arguments.
	 * @param	string $value Filter value.
	 */
	private static function amazon_status_filter( $args, $value ) {
		$value = is_string( $value ) ? $value : '';

		if ( '' === $value || 'all' === $value ) {
			return $args;
		}

		if ( 'empty' === $value ) {
			$args['meta_query'][] = self::amazon_product_query( false );
			return $args;
		}

		// The availability only counts for equipment that has a product.
		$args['meta_query'][] = self::amazon_product_query( true );

		if ( 'not_in_stock' === $value ) {
			// Any status that is not "IN_STOCK" (see api_manage_taxonomies_query()).
			$args['wprm_filter_not_in_stock'] = true;
			$args['meta_query'][] = array(
				'key' => 'wprmp_amazon_status',
				'compare' => 'EXISTS',
			);
		} elseif ( 'notification_statuses' === $value ) {
			$notification_statuses = class_exists( 'WPRMP_Amazon_Status_Notifications' ) ? WPRMP_Amazon_Status_Notifications::get_notification_statuses() : array();

			$args['meta_query'][] = array(
				'key' => 'wprmp_amazon_status',
				'compare' => ! empty( $notification_statuses ) ? 'IN' : '=',
				'value' => ! empty( $notification_statuses ) ? array_values( $notification_statuses ) : '__wprm_no_notification_status__',
			);
		} else {
			$args['meta_query'][] = array(
				'key' => 'wprmp_amazon_status',
				'compare' => '=',
				'value' => sanitize_text_field( $value ),
			);
		}

		return $args;
	}

	/**
	 * Get recipe IDs related to a term without multilingual query filtering.
	 *
	 * @since	10.8.2
	 * @param	int    $term_id  Term ID to find recipes for.
	 * @param	string $taxonomy Taxonomy the term belongs to.
	 */
	private static function get_recipe_ids_for_term( $term_id, $taxonomy ) {
		global $wpdb;

		$query = $wpdb->prepare(
			"SELECT DISTINCT p.ID
			FROM {$wpdb->posts} p
			INNER JOIN {$wpdb->term_relationships} tr ON p.ID = tr.object_id
			INNER JOIN {$wpdb->term_taxonomy} tt ON tr.term_taxonomy_id = tt.term_taxonomy_id
			WHERE p.post_type = %s
			AND p.post_status != 'trash'
			AND tt.taxonomy = %s
			AND tt.term_id = %d",
			WPRM_POST_TYPE,
			$taxonomy,
			intval( $term_id )
		);
		$recipe_ids = $wpdb->get_col( $query );

		return is_array( $recipe_ids ) ? array_values( array_map( 'intval', $recipe_ids ) ) : array();
	}

	/**
	 * Handle taxonomies merge call to the REST API.
	 *
	 * @since    5.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_manage_taxonomies_merge( $request ) {
		// Parameters.
		$params = $request->get_params();

		$type = isset( $params['type'] ) ? sanitize_key( $params['type'] ) : '';
		$taxonomy = 'wprm_' . $type;

		if ( ! taxonomy_exists( $taxonomy ) ) {
			return false;
		}

		$old_id = isset( $params['oldId'] ) ? intval( $params['oldId'] ) : false;
		$new_id = isset( $params['newId'] ) ? intval( $params['newId'] ) : false;

		if ( $old_id && $new_id && $old_id !== $new_id ) {
			$old_term = get_term( $old_id, $taxonomy );
			$new_term = get_term( $new_id, $taxonomy );

			if ( $old_term && ! is_wp_error( $old_term ) && $new_term && ! is_wp_error( $new_term ) ) {
				// Add new term ID to recipes using the old term ID.
				$recipe_ids = self::get_recipe_ids_for_term( $old_term->term_id, $old_term->taxonomy );
				$merge_succeeded = true;

				if ( 'wprm_ingredient' === $old_term->taxonomy ) {
					// Plural forms are only used when explicitly configured.
					$new_ingredient_plural = get_term_meta( $new_term->term_id, 'wprm_ingredient_plural', true );
					$old_ingredient_plural = get_term_meta( $old_term->term_id, 'wprm_ingredient_plural', true );
				}

				if ( 'wprm_ingredient_unit' === $old_term->taxonomy ) {
					// Plural forms are only used when explicitly configured.
					$new_unit_plural = get_term_meta( $new_term->term_id, 'wprm_ingredient_unit_plural', true );
					$old_unit_plural = get_term_meta( $old_term->term_id, 'wprm_ingredient_unit_plural', true );
				}

				// Preflight affected recipes before changing any meta or term relationships so a
				// mix of readable and unreadable recipes cannot partially apply a failed merge.
				$required_field = false;
				if ( 'wprm_ingredient' === $old_term->taxonomy || 'wprm_ingredient_unit' === $old_term->taxonomy ) {
					$required_field = 'ingredients';
				} elseif ( 'wprm_equipment' === $old_term->taxonomy ) {
					$required_field = 'equipment';
				}

				if ( $required_field ) {
					foreach ( $recipe_ids as $recipe_id ) {
						$recipe = WPRM_Recipe_Manager::get_recipe( $recipe_id );

						// A recipe this user may not open (someone else's private recipe) can't be
						// rewritten, and would keep the term that is about to be deleted.
						if ( ! $recipe ) {
							return new WP_Error(
								'wprm_merge_recipe_not_accessible',
								__( 'A recipe that uses it can\'t be opened with your account, so it can\'t be moved to the other one. Ask an administrator to merge these.', 'wp-recipe-maker' ),
								array( 'status' => 403 )
							);
						}
						if ( $recipe->has_unrecoverable_meta( $required_field ) ) {
							return rest_ensure_response( false );
						}
					}
				}

				foreach ( $recipe_ids as $recipe_id ) {
					if ( 'wprm_ingredient' === $old_term->taxonomy ) {
						$recipe = WPRM_Recipe_Manager::get_recipe( $recipe_id );
						if ( ! $recipe ) {
							continue;
						}

						// The stored ingredients can't be read, so they may still use the old term. Keep it and this recipe as is.
						if ( $recipe->has_unrecoverable_meta( 'ingredients' ) ) {
							$merge_succeeded = false;
							continue;
						}
		
						$new_ingredients = array();
						foreach ( $recipe->ingredients() as $ingredient_group ) {
							$new_ingredient_group = $ingredient_group;
							$new_ingredient_group['ingredients'] = array();
		
							foreach ( $ingredient_group['ingredients'] as $ingredient ) {
								if ( intval( $ingredient['id'] ) === $old_term->term_id ) {
									$ingredient['id'] = $new_term->term_id;
									$new_name = $new_term->name;

									// Only ingredients without a unit use the plural name.
									if ( ! isset( $ingredient['unit'] ) || '' === $ingredient['unit'] ) {
										$new_name = WPRM_Recipe_Parser::get_form_for_amount(
											isset( $ingredient['amount'] ) ? $ingredient['amount'] : '',
											isset( $ingredient['name'] ) ? $ingredient['name'] : '',
											$new_term->name,
											$new_ingredient_plural,
											array( $old_ingredient_plural )
										);
									}

									$ingredient['name'] = $new_name;
								}
								$new_ingredient_group['ingredients'][] = $ingredient;
							}
		
							$new_ingredients[] = $new_ingredient_group;
						}
		
						$relationship_updated = WPRM_Recipe_Saver::replace_term_relationships( $recipe->id(), 'wprm_ingredient', array( $old_term->term_id => $new_term->term_id ) );
						if ( ! $relationship_updated ) {
							$merge_succeeded = false;
							continue;
						}
		
						// update_post_meta() unslashes, so slash first to keep literal backslashes.
						WPRM_Meta_Storage::update( $recipe->id(), 'wprm_ingredients', wp_slash( $new_ingredients ) );
					} else if ( 'wprm_ingredient_unit' === $old_term->taxonomy ) {
						$recipe = WPRM_Recipe_Manager::get_recipe( $recipe_id );
						if ( ! $recipe ) {
							continue;
						}

						// The stored ingredients can't be read, so they may still use the old term. Keep it and this recipe as is.
						if ( $recipe->has_unrecoverable_meta( 'ingredients' ) ) {
							$merge_succeeded = false;
							continue;
						}
		
						$new_ingredients = WPRM_Recipe_Parser::replace_ingredient_unit_term(
							$recipe->ingredients(),
							$old_term->term_id,
							$new_term->term_id,
							$new_term->name,
							$new_unit_plural,
							array( $old_unit_plural )
						);
		
						$relationship_updated = WPRM_Recipe_Saver::replace_term_relationships( $recipe->id(), 'wprm_ingredient_unit', array( $old_term->term_id => $new_term->term_id ) );
						if ( ! $relationship_updated ) {
							$merge_succeeded = false;
							continue;
						}
		
						// update_post_meta() unslashes, so slash first to keep literal backslashes.
						WPRM_Meta_Storage::update( $recipe->id(), 'wprm_ingredients', wp_slash( $new_ingredients ) );
					} else if ( 'wprm_equipment' === $old_term->taxonomy ) {
						$recipe = WPRM_Recipe_Manager::get_recipe( $recipe_id );
						if ( ! $recipe ) {
							continue;
						}

						// The stored equipment can't be read, so they may still use the old term. Keep it and this recipe as is.
						if ( $recipe->has_unrecoverable_meta( 'equipment' ) ) {
							$merge_succeeded = false;
							continue;
						}
		
						$new_equipment = array();
						foreach ( $recipe->equipment() as $equipment ) {
							if ( intval( $equipment['id'] ) === $old_term->term_id ) {
								$equipment['id'] = $new_term->term_id;
								$equipment['name'] = $new_term->name;
							}
							$new_equipment[] = $equipment;
						}
		
						$relationship_updated = WPRM_Recipe_Saver::replace_term_relationships( $recipe->id(), 'wprm_equipment', array( $old_term->term_id => $new_term->term_id ) );
						if ( ! $relationship_updated ) {
							$merge_succeeded = false;
							continue;
						}
		
						// update_post_meta() unslashes, so slash first to keep literal backslashes.
						WPRM_Meta_Storage::update( $recipe->id(), 'wprm_equipment', wp_slash( $new_equipment ) );
					} else {
						// Append new term.
						$relationship_updated = WPRM_Recipe_Saver::replace_term_relationships( $recipe_id, $new_term->taxonomy, array( $old_term->term_id => $new_term->term_id ) );
						if ( ! $relationship_updated ) {
							$merge_succeeded = false;
						}
					}
				}

				if ( ! $merge_succeeded ) {
					return rest_ensure_response( false );
				}

				// Delete old term.
				$deleted = wp_delete_term( $old_term->term_id, $taxonomy );
				return rest_ensure_response( ! is_wp_error( $deleted ) && (bool) $deleted );
			}
		}

		return rest_ensure_response( false );
	}


	/**
	 * Handle taxonomies clone call to the REST API.
	 *
	 * @since    9.1.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_manage_taxonomies_clone( $request ) {
		// Parameters.
		$params = $request->get_params();

		$type = isset( $params['type'] ) ? sanitize_key( $params['type'] ) : '';
		$taxonomy = 'wprm_' . $type;

		if ( ! taxonomy_exists( $taxonomy ) ) {
			return false;
		}

		$existing_id = isset( $params['id'] ) ? intval( $params['id'] ) : false;
		$new_name = isset( $params['name'] ) ? WPRM_Recipe_Sanitizer::sanitize_html( $params['name'] ) : '';

		if ( $existing_id && $new_name ) {
			$existing_term = get_term( $existing_id, $taxonomy );

			if ( $existing_term && ! is_wp_error( $existing_term ) ) {
				$existing_meta = get_term_meta( $existing_id );

				$new_term = wp_insert_term( $new_name, $taxonomy, array(
					'description' => $existing_term->description,
					'parent'      => $existing_term->parent,
				) );

				if ( ! is_wp_error( $new_term ) && $new_term['term_id'] ) {
					// Copy all term metadata through Database.
					global $wpdb;

					$wpdb->query( $wpdb->prepare( sprintf( "INSERT INTO %s (`term_id`, `meta_key`, `meta_value`) SELECT %%d, `meta_key`, `meta_value` FROM %s WHERE `term_id` = %%d", $wpdb->termmeta, $wpdb->termmeta ), $new_term['term_id'], $existing_id ) );

					return rest_ensure_response( true );
				}

				// A name that is taken is said as such, like when creating a term.
				if ( is_wp_error( $new_term ) && 'term_exists' === $new_term->get_error_code() ) {
					return new WP_Error( 'term_exists', __( 'A term with this name already exists.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
				}
			}
		}

		return rest_ensure_response( false );
	}

	/**
	 * Handle taxonomies label call to the REST API.
	 *
	 * @since    5.9.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_manage_taxonomies_label( $request ) {
		// Parameters.
		$params = $request->get_params();

		$type = isset( $params['type'] ) ? sanitize_key( $params['type'] ) : '';
		$taxonomy = 'wprm_' . $type;

		if ( ! taxonomy_exists( $taxonomy ) ) {
			return false;
		}

		$id = isset( $params['id'] ) ? intval( $params['id'] ) : false;
		$label = isset( $params['label'] ) ? sanitize_text_field( $params['label'] ) : false;

		if ( $id && $label ) {
			update_term_meta( $id, 'wprm_term_label', $label );
			return rest_ensure_response( true );
		}

		return rest_ensure_response( false );
	}

	/**
	 * Handle taxonomy language change calls to the REST API.
	 *
	 * @since	10.8.0
	 * @param	WP_REST_Request $request Current request.
	 */
	public static function api_manage_taxonomies_language( $request ) {
		$params = $request->get_params();

		$type     = isset( $params['type'] ) ? sanitize_key( $params['type'] ) : '';
		$taxonomy = 'wprm_' . $type;

		if ( ! taxonomy_exists( $taxonomy ) ) {
			return rest_ensure_response( false );
		}

		$id       = isset( $params['id'] ) ? intval( $params['id'] ) : 0;
		$language = isset( $params['language'] ) && $params['language'] ? sanitize_key( $params['language'] ) : false;

		if ( $id && $language ) {
			$updated = WPRM_Compatibility::set_term_language( $id, $taxonomy, $language );
			return rest_ensure_response( (bool) $updated );
		}

		return rest_ensure_response( false );
	}

	/**
	 * Handle shopping list groups call to the REST API.
	 *
	 * @since    10.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_manage_taxonomies_shopping_groups( $request ) {
		global $wpdb;

		$params = $request->get_params();

		$search = isset( $params['search'] ) ? sanitize_text_field( $params['search'] ) : '';
		$search = trim( $search );

		// Limit search string length to prevent abuse.
		if ( strlen( $search ) > 100 ) {
			$search = substr( $search, 0, 100 );
		}

		$limit = isset( $params['limit'] ) ? intval( $params['limit'] ) : 50;
		$limit = min( max( 1, $limit ), 100 );

		if ( '' !== $search ) {
			$query = $wpdb->prepare(
				"
					SELECT tm.meta_value as name, COUNT(*) as count
					FROM {$wpdb->termmeta} tm
					WHERE tm.meta_key = %s
					AND tm.meta_value != ''
					AND tm.meta_value LIKE %s
					GROUP BY tm.meta_value
					ORDER BY count DESC, tm.meta_value ASC
				",
				'wprmp_ingredient_group',
				'%' . $wpdb->esc_like( $search ) . '%'
			);
		} else {
			$query = $wpdb->prepare(
				"
					SELECT tm.meta_value as name, COUNT(*) as count
					FROM {$wpdb->termmeta} tm
					WHERE tm.meta_key = %s
					AND tm.meta_value != ''
					GROUP BY tm.meta_value
					ORDER BY count DESC, tm.meta_value ASC
				",
				'wprmp_ingredient_group'
			);
		}

		$raw_groups = $wpdb->get_results( $query, ARRAY_A );

		$groups_map = array();

		foreach ( $raw_groups as $raw_group ) {
			$name = isset( $raw_group['name'] ) ? trim( $raw_group['name'] ) : '';
			$count = isset( $raw_group['count'] ) ? intval( $raw_group['count'] ) : 0;

			if ( '' === $name ) {
				continue;
			}

			$key = strtolower( $name );

			if ( ! isset( $groups_map[ $key ] ) ) {
				$groups_map[ $key ] = array(
					'name' => $name,
					'count' => $count,
				);
			} else {
				$groups_map[ $key ]['count'] += $count;
			}
		}

		$groups = array_values( $groups_map );

		usort( $groups, function( $a, $b ) {
			if ( $a['count'] !== $b['count'] ) {
				return $a['count'] > $b['count'] ? -1 : 1;
			}

			return strcasecmp( $a['name'], $b['name'] );
		});

		$groups = array_slice( $groups, 0, $limit );

		return rest_ensure_response( array(
			'groups' => $groups,
		) );
	}

	/**
	 * Handle taxonomies bulk edit call to the REST API.
	 *
	 * @since    5.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_manage_taxonomies_bulk_edit( $request ) {
		// Parameters.
		$params = $request->get_params();

		$type = isset( $params['type'] ) ? sanitize_key( $params['type'] ) : '';
		$taxonomy = 'wprm_' . $type;

		if ( ! taxonomy_exists( $taxonomy ) ) {
			return false;
		}

		$ids = isset( $params['ids'] ) ? array_map( 'intval', $params['ids'] ) : array();
		$action = isset( $params['action'] ) ? $params['action'] : false;

		if ( $ids && $action && $action['type'] ) {
			// Do once.
			if ( 'export' === $action['type'] ) {
				if ( class_exists( 'WPRMP_Export_Taxonomies' ) ) {
					// A download for this user. Nothing is written to a file.
					return WPRM_Export_Download::prepare( 'terms', $ids );
				} else {
					return false;
				}
			}

			// Do per term.
			$args = array(
				'taxonomy' => $taxonomy,
				'hide_empty' => false,
				'include' => $ids,
			);

			$query = new WP_Term_Query( $args );
			$terms = $query->terms ? array_values( $query->terms ) : array();

			// Check the entire batch before changing any HTML.
			if ( 'wprm_equipment' === $taxonomy && 'change-html' === $action['type'] ) {
				if ( array_diff( $ids, wp_list_pluck( $terms, 'term_id' ) ) ) {
					return new WP_Error( 'wprm_equipment_missing', __( 'Equipment not found.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
				}
				foreach ( $terms as $term ) {
					if ( ! WPRM_Api_Equipment::can_edit_affiliate_html( $term->term_id ) ) {
						return new WP_Error( 'wprm_equipment_forbidden', __( 'You cannot edit this equipment.', 'wp-recipe-maker' ), array( 'status' => 403 ) );
					}
				}
			}

			foreach ( $terms as $term ) {
				switch ( $action['type'] ) {
					case 'change-group':
						if ( 'wprm_ingredient' === $taxonomy ) {
							$group = sanitize_text_field( $action['options'] );
							update_term_meta( $term->term_id, 'wprmp_ingredient_group', $group );
						}
						break;
					case 'change-link':
						if ( 'wprm_ingredient' === $taxonomy ) {
							$link = trim( $action['options'] );
							update_term_meta( $term->term_id, 'wprmp_ingredient_link', $link );
						}
						if ( 'wprm_equipment' === $taxonomy ) {
							$link = trim( $action['options'] );
							update_term_meta( $term->term_id, 'wprmp_equipment_link', $link );
						}
						break;
					case 'change-nofollow':
						if ( 'wprm_ingredient' === $taxonomy ) {
							$nofollow = in_array( $action['options'], array( 'default', 'nofollow', 'follow', 'sponsored' ), true ) ? $action['options'] : 'default';
							update_term_meta( $term->term_id, 'wprmp_ingredient_link_nofollow', $nofollow );
						}
						if ( 'wprm_equipment' === $taxonomy ) {
							$nofollow = in_array( $action['options'], array( 'default', 'nofollow', 'follow', 'sponsored' ), true ) ? $action['options'] : 'default';
							update_term_meta( $term->term_id, 'wprmp_equipment_link_nofollow', $nofollow );
						}
						break;
					case 'change-html':
						if ( 'wprm_equipment' === $taxonomy ) {
							$html = WPRM_Api_Equipment::allowed_affiliate_html( $action['options'] );
							update_term_meta( $term->term_id, 'wprmp_equipment_affiliate_html', wp_slash( $html ) );
							if ( $html !== get_term_meta( $term->term_id, 'wprmp_equipment_affiliate_html', true ) ) {
								return new WP_Error( 'wprm_equipment_save_failed', __( 'Could not save equipment HTML.', 'wp-recipe-maker' ), array( 'status' => 500 ) );
							}
						}
						break;
					case 'create-nutrition':
						// Sanitize name before lookup.
						$name = WPRM_Recipe_Sanitizer::sanitize_html( $term->name );

						// Find or create term.
						$nutrition_term = term_exists( $name, 'wprm_nutrition_ingredient' );

						if ( 0 === $nutrition_term || null === $nutrition_term ) {
							wp_insert_term( $name, 'wprm_nutrition_ingredient' );
						}
						break;
					case 'delete':
						wp_delete_term( $term->term_id, $taxonomy );
						break;
				}
			}

			return rest_ensure_response( true );
		}

		return rest_ensure_response( false );
	}

	/**
	 * Handle taxonomies term ID call to the REST API.
	 *
	 * @since    5.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_manage_taxonomies_term_id( $request ) {
		// Parameters.
		$params = $request->get_params();

		$taxonomy = isset( $params['taxonomy'] ) ? sanitize_key( $params['taxonomy'] ) : '';
		$name = isset( $params['name'] ) ? sanitize_text_field( $params['name'] ) : '';

		if ( ! $taxonomy || ! $name ) {
			return rest_ensure_response( false );
		}

		// Get or create term ID using the sanitizer function.
		$term_id = WPRM_Recipe_Sanitizer::get_term_id_by_name( $taxonomy, $name );

		return rest_ensure_response( array(
			'term_id' => $term_id,
		) );
	}

	/**
	 * Whether another term of a taxonomy already has a name, for renaming on the Manage page:
	 * WordPress itself lets two terms share a name, and a recipe only ever finds one of them.
	 * Looks at every term with the name, as term_exists() only gives one and tries the slug
	 * first, which a renamed term keeps. Never creates a term.
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request. `type` is the taxonomy without its
	 *                                    prefix, `name` the name, `exclude` the term that is
	 *                                    being renamed.
	 */
	public static function api_manage_taxonomies_name_taken( $request ) {
		$params = $request->get_params();

		$type = isset( $params['type'] ) ? sanitize_key( $params['type'] ) : '';
		$taxonomy = 'wprm_' . $type;
		$name = isset( $params['name'] ) && is_string( $params['name'] ) ? trim( $params['name'] ) : '';
		$exclude = isset( $params['exclude'] ) ? intval( $params['exclude'] ) : 0;

		$none = array( 'term_id' => 0 );

		if ( ! $type || ! taxonomy_exists( $taxonomy ) || '' === $name ) {
			return rest_ensure_response( $none );
		}

		// The name as a save stores it. WordPress takes a slash off the names it looks up.
		$sanitized = WPRM_Recipe_Sanitizer::sanitize_html( $name );

		if ( '' === $sanitized ) {
			return rest_ensure_response( $none );
		}

		$terms = get_terms( array(
			'taxonomy' => $taxonomy,
			'name' => wp_slash( $sanitized ),
			'hide_empty' => false,
			'exclude' => $exclude ? array( $exclude ) : array(),
			'orderby' => 'term_id',
			'order' => 'ASC',
		) );

		if ( is_wp_error( $terms ) || ! is_array( $terms ) ) {
			return rest_ensure_response( $none );
		}

		// The database also matches other accents ("cafe" for "café"). Only the same name, in
		// any capitals, is "taken".
		$plain = function( $text ) {
			$text = html_entity_decode( (string) $text, ENT_QUOTES | ENT_HTML5, 'UTF-8' );
			return function_exists( 'mb_strtolower' ) ? mb_strtolower( $text, 'UTF-8' ) : strtolower( $text );
		};

		foreach ( $terms as $term ) {
			if ( $plain( $term->name ) === $plain( $sanitized ) ) {
				return rest_ensure_response( array(
					'term_id' => $term->term_id,
					'name' => $term->name,
				) );
			}
		}

		return rest_ensure_response( $none );
	}
}

WPRM_Api_Manage_Taxonomies::init();
