<?php
/**
 * Strict recipe query for abilities, limited to recipes the current user can edit.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/abilities
 */

/**
 * Strict recipe query for abilities, limited to recipes the current user can edit.
 *
 * Unlike the Manage page query, authorization happens for every candidate before
 * counting and paginating, independent of the Manage page settings, so totals never
 * include recipes the user can't edit. See docs/plans/abilities-api-mcp.md §4.4.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/abilities
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Ability_Recipe_Query {
	/**
	 * Default maximum number of candidate recipes to authorize in one call.
	 *
	 * @since    20.0.0
	 */
	const DEFAULT_MAX_SCAN = 10000;

	/**
	 * Maximum number of unassessed recipes to calculate the SEO for in one call.
	 *
	 * @since    20.0.0
	 */
	const SEO_REFRESH_LIMIT = 50;

	/**
	 * Nutrition meta keys that describe the serving, not a nutrient value.
	 *
	 * @since    20.0.0
	 */
	const NUTRITION_SERVING_KEYS = array( 'wprm_nutrition_serving_size', 'wprm_nutrition_serving_unit' );

	/**
	 * Recipe statuses abilities can see. Recipe submissions are excluded.
	 *
	 * @since    20.0.0
	 */
	public static function supported_statuses() {
		$statuses = array( 'publish', 'future', 'draft', 'private' );

		if ( ! WPRM_Addons::is_active( 'recipe-submission' ) ) {
			$statuses[] = 'pending';
		}

		return $statuses;
	}

	/**
	 * Maximum number of candidate recipes to authorize in one call.
	 *
	 * @since    20.0.0
	 */
	public static function max_scan() {
		return max( 1, intval( apply_filters( 'wprm_abilities_max_scan', self::DEFAULT_MAX_SCAN ) ) );
	}

	/**
	 * Get the ordered IDs of all recipes matching the filters that the current user can edit.
	 *
	 * @since    20.0.0
	 * @param    array $filters {
	 *     @type array  $statuses  Post statuses to include.
	 *     @type string $type      Recipe type (food, howto, other) or empty for all.
	 *     @type array  $term_ids  Term IDs to match, keyed by taxonomy. Any term within a taxonomy matches.
	 *     @type string $search    Case-insensitive substring of the recipe name.
	 *     @type string $nutrition Either any, present or missing.
	 *     @type string $orderby   Either date, name, rating or total_time.
	 *     @type string $order     Either asc or desc.
	 * }
	 * @return   array|WP_Error Authorized recipe IDs, in order.
	 */
	public static function get_authorized_ids( $filters ) {
		$candidates = self::get_candidate_ids( $filters );

		if ( is_wp_error( $candidates ) ) {
			return $candidates;
		}

		return self::authorize( $candidates );
	}

	/**
	 * Get the ordered IDs of all recipes matching the filters, before authorization.
	 *
	 * @since    20.0.0
	 * @param    array $filters See get_authorized_ids().
	 * @return   array|WP_Error Candidate recipe IDs, or an error when there are too many to check.
	 */
	public static function get_candidate_ids( $filters ) {
		$filters = wp_parse_args( $filters, array(
			'statuses' => self::supported_statuses(),
			'type' => '',
			'term_ids' => array(),
			'search' => '',
			'nutrition' => 'any',
			'orderby' => 'date',
			'order' => 'desc',
		) );

		$statuses = array_values( array_intersect( (array) $filters['statuses'], self::supported_statuses() ) );
		if ( empty( $statuses ) ) {
			return array();
		}

		$max_scan = self::max_scan();
		$args = array(
			'post_type' => WPRM_POST_TYPE,
			'post_status' => $statuses,
			'posts_per_page' => $max_scan + 1,
			'fields' => 'ids',
			'no_found_rows' => true,
			'ignore_sticky_posts' => true,
			'cache_results' => false,
			'update_post_meta_cache' => false,
			'update_post_term_cache' => false,
			'meta_query' => array(),
			'tax_query' => array(),
			'lang' => '', // Show recipes in all languages with Polylang.
			'wprm_ability_query' => array(
				'search' => is_string( $filters['search'] ) ? trim( $filters['search'] ) : '',
				'nutrition' => $filters['nutrition'],
				'orderby' => $filters['orderby'],
				'order' => 'asc' === strtolower( $filters['order'] ) ? 'ASC' : 'DESC',
			),
		);

		// Recipes without a stored type are food recipes, "non-food" is the old name for "other".
		switch ( $filters['type'] ) {
			case 'food':
				$args['meta_query'][] = array(
					'relation' => 'OR',
					array( 'key' => 'wprm_type', 'compare' => 'IN', 'value' => array( 'food', '' ) ),
					array( 'key' => 'wprm_type', 'compare' => 'NOT EXISTS' ),
				);
				break;
			case 'howto':
				$args['meta_query'][] = array( 'key' => 'wprm_type', 'compare' => '=', 'value' => 'howto' );
				break;
			case 'other':
				$args['meta_query'][] = array( 'key' => 'wprm_type', 'compare' => 'IN', 'value' => array( 'other', 'non-food' ) );
				break;
		}

		foreach ( (array) $filters['term_ids'] as $taxonomy => $term_ids ) {
			$args['tax_query'][] = array(
				'taxonomy' => $taxonomy,
				'field' => 'term_id',
				'terms' => array_map( 'intval', (array) $term_ids ),
				'operator' => 'IN',
				'include_children' => false,
			);
		}
		if ( 1 < count( $args['tax_query'] ) ) {
			$args['tax_query']['relation'] = 'AND';
		}

		// Same as the Manage page: show recipes in all languages with WPML.
		global $wpml_query_filter;
		$removed_join = $wpml_query_filter && remove_filter( 'posts_join', array( $wpml_query_filter, 'posts_join_filter' ), 10 );
		$removed_where = $wpml_query_filter && remove_filter( 'posts_where', array( $wpml_query_filter, 'posts_where_filter' ), 10 );

		try {
			add_filter( 'posts_clauses', array( __CLASS__, 'query_clauses' ), 10, 2 );
			$query = new WP_Query( $args );
		} finally {
			remove_filter( 'posts_clauses', array( __CLASS__, 'query_clauses' ), 10 );

			if ( $removed_join ) {
				add_filter( 'posts_join', array( $wpml_query_filter, 'posts_join_filter' ), 10, 2 );
			}
			if ( $removed_where ) {
				add_filter( 'posts_where', array( $wpml_query_filter, 'posts_where_filter' ), 10, 2 );
			}
		}

		$ids = array_map( 'intval', $query->posts );

		if ( count( $ids ) > $max_scan ) {
			return WPRM_Abilities::error(
				'wprm_ability_query_too_broad',
				sprintf(
					/* translators: %d: maximum number of recipes. */
					__( 'More than %d recipes match these filters, which is too many to check permissions for in one request. Narrow the results with filters like status, type, terms, search or nutrition.', 'wp-recipe-maker' ),
					$max_scan
				),
				400
			);
		}

		if ( 'present' === $filters['nutrition'] || 'missing' === $filters['nutrition'] ) {
			$ids = self::filter_legacy_nutrition( $ids, $filters['nutrition'] );
		}

		return $ids;
	}

	/**
	 * Apply the nutrition filter to recipes that still have nutrition in the format from before 5.3.0.
	 * WPRM_Recipe::nutrition() migrates those when the recipe gets read and then only uses the old values,
	 * so check those values with the same rules instead of changing anything here.
	 *
	 * @since    20.0.0
	 * @param    array  $ids       Candidate recipe IDs, in order.
	 * @param    string $nutrition Either present or missing.
	 */
	private static function filter_legacy_nutrition( $ids, $nutrition ) {
		global $wpdb;

		// Most sites don't have any nutrition left in the old format.
		if ( empty( $ids ) || ! $wpdb->get_var( $wpdb->prepare( "SELECT 1 FROM {$wpdb->postmeta} WHERE meta_key = %s LIMIT 1", 'wprm_nutrition' ) ) ) {
			return $ids;
		}

		$present = array();
		foreach ( array_chunk( array_map( 'intval', $ids ), 1000 ) as $chunk ) {
			$rows = $wpdb->get_results( $wpdb->prepare(
				"SELECT post_id, meta_value FROM {$wpdb->postmeta} WHERE meta_key = %s AND post_id IN (" . implode( ',', $chunk ) . ') ORDER BY meta_id ASC',
				'wprm_nutrition'
			) );

			foreach ( $rows as $row ) {
				$id = intval( $row->post_id );

				// Only the first value gets migrated, like WPRM_Recipe::meta().
				if ( ! isset( $present[ $id ] ) ) {
					$present[ $id ] = self::legacy_nutrition_present( $row->meta_value );
				}
			}
		}

		return array_values( array_filter( $ids, function( $id ) use ( $present, $nutrition ) {
			if ( ! isset( $present[ $id ] ) ) {
				return true;
			}

			return 'present' === $nutrition ? $present[ $id ] : ! $present[ $id ];
		} ) );
	}

	/**
	 * Check if nutrition in the format from before 5.3.0 has a nutrient value after migrating it,
	 * using the same rules as WPRM_Recipe::nutrition().
	 *
	 * @since    20.0.0
	 * @param    string $serialized Stored wprm_nutrition meta value.
	 */
	public static function legacy_nutrition_present( $serialized ) {
		$legacy = WPRM_Meta_Storage::read_array( $serialized, 'nutrition' );

		$percentages = array( 'vitamin_a', 'vitamin_c', 'calcium', 'iron' );
		foreach ( $legacy as $nutrient => $value ) {
			if ( false === $value || in_array( 'wprm_nutrition_' . $nutrient, self::NUTRITION_SERVING_KEYS, true ) ) {
				continue;
			}

			// Daily value percentages get converted to amounts, anything that isn't a number becomes empty.
			if ( in_array( $nutrient, $percentages, true ) ) {
				$percentage = is_string( $value ) ? trim( rtrim( str_replace( ',', '.', trim( $value ) ), '%' ) ) : $value;

				if ( is_numeric( $percentage ) ) {
					return true;
				}
			} elseif ( '' !== $value ) {
				// Anything but an empty string is a value, null becomes 0.
				return true;
			}
		}

		return false;
	}

	/**
	 * Add the name search, nutrition filter and ordering to the candidate query.
	 *
	 * @since    20.0.0
	 * @param    array    $clauses Query clauses.
	 * @param    WP_Query $query   Current query.
	 */
	public static function query_clauses( $clauses, $query ) {
		$options = $query->get( 'wprm_ability_query' );

		if ( ! is_array( $options ) ) {
			return $clauses;
		}

		global $wpdb;

		if ( '' !== $options['search'] ) {
			$clauses['where'] .= $wpdb->prepare( " AND {$wpdb->posts}.post_title LIKE %s", '%' . $wpdb->esc_like( $options['search'] ) . '%' );
		}

		if ( 'present' === $options['nutrition'] || 'missing' === $options['nutrition'] ) {
			// At least one stored nutrient value, like WPRM_Recipe::nutrition(). Zero and NULL (read as 0) are values, an empty string is not.
			// LENGTH instead of <> '', which ignores trailing spaces in most collations while PHP counts " " as a value.
			$has_nutrition = $wpdb->prepare(
				"EXISTS ( SELECT 1 FROM {$wpdb->postmeta} wprm_n WHERE wprm_n.post_id = {$wpdb->posts}.ID AND wprm_n.meta_key LIKE %s AND wprm_n.meta_key NOT IN ( %s, %s ) AND ( wprm_n.meta_value IS NULL OR LENGTH( wprm_n.meta_value ) > 0 ) )",
				$wpdb->esc_like( 'wprm_nutrition_' ) . '%',
				self::NUTRITION_SERVING_KEYS[0],
				self::NUTRITION_SERVING_KEYS[1]
			);
			// Nutrition from before 5.3.0 is stored in a single field until the recipe gets read. Those recipes stay candidates for filter_legacy_nutrition().
			$has_legacy_nutrition = $wpdb->prepare(
				"EXISTS ( SELECT 1 FROM {$wpdb->postmeta} wprm_l WHERE wprm_l.post_id = {$wpdb->posts}.ID AND wprm_l.meta_key = %s )",
				'wprm_nutrition'
			);
			$clauses['where'] .= ' AND ( ' . ( 'missing' === $options['nutrition'] ? 'NOT ' : '' ) . $has_nutrition . ' OR ' . $has_legacy_nutrition . ' )';
		}

		$order = 'ASC' === $options['order'] ? 'ASC' : 'DESC';
		$id_order = "{$wpdb->posts}.ID {$order}";

		switch ( $options['orderby'] ) {
			case 'name':
				$clauses['orderby'] = "{$wpdb->posts}.post_title {$order}, {$id_order}";
				break;
			case 'rating':
			case 'total_time':
				// Recipes without a value always come last, in both directions. Zero means no rating or time.
				$meta_key = 'rating' === $options['orderby'] ? 'wprm_rating_average' : 'wprm_total_time';
				$value = $wpdb->prepare(
					"NULLIF( ( SELECT MAX( CAST( wprm_s.meta_value AS DECIMAL(20,4) ) ) FROM {$wpdb->postmeta} wprm_s WHERE wprm_s.post_id = {$wpdb->posts}.ID AND wprm_s.meta_key = %s AND wprm_s.meta_value <> '' ), 0 )",
					$meta_key
				);
				$clauses['orderby'] = "( {$value} IS NULL ) ASC, {$value} {$order}, {$id_order}";
				break;
			default:
				$clauses['orderby'] = "{$wpdb->posts}.post_date {$order}, {$id_order}";
		}

		return $clauses;
	}

	/**
	 * Keep only the recipes the current user can edit, preserving their order.
	 * Checks every recipe, so custom per-post capability filters are respected.
	 *
	 * @since    20.0.0
	 * @param    array $ids Candidate recipe IDs.
	 */
	public static function authorize( $ids ) {
		$authorized = array();
		$release_cache = ! wp_using_ext_object_cache();

		foreach ( array_chunk( array_map( 'intval', $ids ), 500 ) as $chunk ) {
			$loaded = function_exists( '_get_non_cached_ids' ) ? _get_non_cached_ids( $chunk, 'posts' ) : array();
			_prime_post_caches( $chunk, false, false );

			foreach ( $chunk as $id ) {
				if ( current_user_can( 'edit_post', $id ) ) {
					$authorized[] = $id;
				}
			}

			// Only keep a bounded number of posts in memory on large sites.
			if ( $release_cache ) {
				foreach ( $loaded as $id ) {
					wp_cache_delete( $id, 'posts' );
				}
			}
		}

		return $authorized;
	}

	/**
	 * Check if a single recipe is visible to abilities for the current user.
	 *
	 * @since    20.0.0
	 * @param    mixed $recipe_id Recipe ID to check.
	 */
	public static function can_access_recipe( $recipe_id ) {
		$recipe_id = intval( $recipe_id );
		$post = 0 < $recipe_id ? get_post( $recipe_id ) : null;

		return $post instanceof WP_Post
			&& WPRM_POST_TYPE === $post->post_type
			&& in_array( $post->post_status, self::supported_statuses(), true )
			&& current_user_can( 'edit_post', $recipe_id );
	}

	/**
	 * Get the SEO state of recipes, calculating a limited number of unassessed ones first.
	 * Stored results only count as assessed when calculated with the current checker signature.
	 *
	 * @since    20.0.0
	 * @param    array $ids Recipe IDs, already authorized.
	 * @return   array SEO state (issues, clean or unassessed), keyed by recipe ID.
	 */
	public static function get_seo_states( $ids ) {
		$states = self::read_seo_states( $ids );

		$unassessed = array_keys( $states, 'unassessed', true );
		$limit = max( 0, intval( apply_filters( 'wprm_abilities_seo_refresh_limit', self::SEO_REFRESH_LIMIT ) ) );
		$refresh = array_slice( $unassessed, 0, $limit );

		if ( $refresh ) {
			foreach ( $refresh as $id ) {
				WPRM_Seo_Checker::update_seo_for( $id );
			}

			$states = array_replace( $states, self::read_seo_states( $refresh ) );
		}

		return $states;
	}

	/**
	 * Read the stored SEO state of recipes directly from the database.
	 *
	 * @since    20.0.0
	 * @param    array $ids Recipe IDs.
	 */
	private static function read_seo_states( $ids ) {
		global $wpdb;

		$states = array();
		$signature = '"signature";s:32:"' . WPRM_Seo_Checker::signature() . '";';

		foreach ( array_chunk( array_map( 'intval', $ids ), 1000 ) as $chunk ) {
			$in = implode( ',', $chunk );

			// phpcs:disable WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- IDs are integers.
			$current = $wpdb->get_col( $wpdb->prepare(
				"SELECT post_id FROM {$wpdb->postmeta} WHERE meta_key = 'wprm_seo' AND meta_value LIKE %s AND post_id IN ( {$in} )",
				'%' . $wpdb->esc_like( $signature ) . '%'
			) );
			$priorities = $wpdb->get_results( "SELECT post_id, meta_value FROM {$wpdb->postmeta} WHERE meta_key = 'wprm_seo_priority' AND post_id IN ( {$in} )", OBJECT_K );
			// phpcs:enable

			$current = array_flip( array_map( 'intval', $current ) );

			foreach ( $chunk as $id ) {
				$priority = isset( $priorities[ $id ] ) ? intval( $priorities[ $id ]->meta_value ) : 0;

				if ( ! isset( $current[ $id ] ) || 0 === $priority ) {
					$states[ $id ] = 'unassessed';
				} else {
					// Bad (5), warning (10) and rating (15) have issues. Good (20) and other (25) don't.
					$states[ $id ] = $priority < 20 ? 'issues' : 'clean';
				}
			}
		}

		return $states;
	}
}
