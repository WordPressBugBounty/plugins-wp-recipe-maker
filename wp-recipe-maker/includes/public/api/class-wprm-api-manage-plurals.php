<?php
/**
 * API for updating recipes after the plural of an ingredient or unit changes.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/api
 */

/**
 * API for updating recipes after the plural of an ingredient or unit changes.
 *
 * Saving the plural itself still goes through the regular term endpoint. These endpoints
 * preview and apply the recipe text changes that follow from it, always opt-in.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/api
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Api_Manage_Plurals {

	/**
	 * Default number of recipes to check per preview request.
	 *
	 * @since 20.0.0
	 */
	const PREVIEW_LIMIT = 50;

	/**
	 * Maximum number of recipes to check per preview request.
	 *
	 * @since 20.0.0
	 */
	const PREVIEW_MAX_LIMIT = 100;

	/**
	 * Maximum number of recipes to update per apply request.
	 *
	 * @since 20.0.0
	 */
	const APPLY_MAX_RECIPES = 10;

	/**
	 * Maximum number of changes per apply request.
	 *
	 * @since 20.0.0
	 */
	const APPLY_MAX_CHANGES = 500;

	/**
	 * Register actions and filters.
	 *
	 * @since    20.0.0
	 */
	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'api_register_data' ) );
	}

	/**
	 * Register data for the REST API.
	 *
	 * @since    20.0.0
	 */
	public static function api_register_data() {
		if ( function_exists( 'register_rest_field' ) ) { // Prevent issue with Jetpack.
			register_rest_route( 'wp-recipe-maker/v1', '/manage/taxonomy/plural/preview', array(
				'callback' => array( __CLASS__, 'api_preview' ),
				'methods' => 'POST',
				'permission_callback' => array( 'WPRM_Api_Manage_Taxonomies', 'api_required_permissions' ),
			) );
			register_rest_route( 'wp-recipe-maker/v1', '/manage/taxonomy/plural/apply', array(
				'callback' => array( __CLASS__, 'api_apply' ),
				'methods' => 'POST',
				'permission_callback' => array( 'WPRM_Api_Manage_Taxonomies', 'api_required_permissions' ),
			) );
		}
	}

	/**
	 * Preview the recipe text changes for a batch of recipes using a term.
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_preview( $request ) {
		$params = $request->get_params();

		$context = self::get_term_context( $params );
		if ( is_wp_error( $context ) ) {
			return $context;
		}

		// Page by recipe ID instead of position, so recipes that get unlinked during a scan don't shift the rest.
		$after = isset( $params['after'] ) ? max( 0, intval( $params['after'] ) ) : 0;
		$limit = isset( $params['limit'] ) ? intval( $params['limit'] ) : self::PREVIEW_LIMIT;
		$limit = min( self::PREVIEW_MAX_LIMIT, max( 1, $limit ) );

		$result = array(
			'total_recipes' => 0,
			'checked_recipes' => 0,
			'next_after' => null,
			'plural' => $context['plural'],
			'changes' => array(),
			'skipped' => array(),
			'counts' => WPRM_Term_Plural_Updater::empty_counts(),
		);

		// Clearing a plural never suggests anything.
		if ( '' === $context['plural'] ) {
			return rest_ensure_response( $result );
		}

		$result['total_recipes'] = self::count_recipes_for_term( $context['term']->term_id, $context['taxonomy'] );

		// Get one extra ID to know if there is another page.
		$recipe_ids = self::get_recipe_ids_for_term( $context['term']->term_id, $context['taxonomy'], $after, $limit + 1 );
		if ( count( $recipe_ids ) > $limit ) {
			$recipe_ids = array_slice( $recipe_ids, 0, $limit );
			$result['next_after'] = end( $recipe_ids );
		}
		$result['checked_recipes'] = count( $recipe_ids );

		// Load the posts and their meta for the whole page at once instead of one query per recipe.
		_prime_post_caches( $recipe_ids, false, true );

		foreach ( $recipe_ids as $recipe_id ) {
			$recipe = WPRM_Recipe_Manager::get_recipe( $recipe_id );
			if ( ! $recipe ) {
				continue;
			}

			$suggestions = WPRM_Term_Plural_Updater::get_suggestions(
				self::get_stored_ingredients( $recipe ),
				$context['type'],
				$context['term']->term_id,
				$context['singular'],
				$context['plural'],
				$context['previous_plurals']
			);

			$recipe_data = array(
				'recipe_id' => $recipe->id(),
				'recipe_name' => html_entity_decode( wp_strip_all_tags( (string) $recipe->name() ), ENT_QUOTES, 'UTF-8' ),
			);

			foreach ( $suggestions['changes'] as $change ) {
				$result['changes'][] = array_merge( $recipe_data, $change );
			}
			foreach ( $suggestions['skipped'] as $skipped ) {
				$result['skipped'][] = array_merge( $recipe_data, $skipped );
			}
			foreach ( $suggestions['counts'] as $outcome => $count ) {
				$result['counts'][ $outcome ] += $count;
			}
		}

		return rest_ensure_response( $result );
	}

	/**
	 * Apply previewed recipe text changes for a batch of recipes.
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_apply( $request ) {
		$params = $request->get_params();

		$context = self::get_term_context( $params );
		if ( is_wp_error( $context ) ) {
			return $context;
		}

		// The preview was made for a specific plural. Never apply it to a different one.
		$previewed_plural = isset( $params['plural'] ) && is_scalar( $params['plural'] ) ? sanitize_text_field( $params['plural'] ) : '';
		if ( '' === $context['plural'] || $previewed_plural !== $context['plural'] ) {
			return new WP_Error( 'wprm_plural_changed', __( 'The plural was changed since these suggestions were made. Check the recipes again.', 'wp-recipe-maker' ), array( 'status' => 409 ) );
		}

		$changes = isset( $params['changes'] ) && is_array( $params['changes'] ) ? $params['changes'] : array();
		if ( count( $changes ) > self::APPLY_MAX_CHANGES ) {
			return new WP_Error( 'wprm_plural_too_many_changes', __( 'Too many changes in one request.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
		}

		// Group the changes per recipe.
		$changes_per_recipe = array();
		foreach ( $changes as $change ) {
			$change = self::sanitize_change( $change );
			if ( $change ) {
				$changes_per_recipe[ $change['recipe_id'] ][] = $change;
			}
		}

		if ( count( $changes_per_recipe ) > self::APPLY_MAX_RECIPES ) {
			return new WP_Error( 'wprm_plural_too_many_recipes', __( 'Too many recipes in one request.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
		}

		$results = array();
		foreach ( $changes_per_recipe as $recipe_id => $recipe_changes ) {
			$results[] = self::apply_to_recipe( $recipe_id, $recipe_changes, $context );
		}

		return rest_ensure_response( array(
			'results' => $results,
		) );
	}

	/**
	 * Apply changes to a single recipe while holding its save lock.
	 *
	 * @since	20.0.0
	 * @param	int   $recipe_id Recipe ID.
	 * @param	array $changes   Sanitized changes for this recipe.
	 * @param	array $context   Term context.
	 */
	private static function apply_to_recipe( $recipe_id, $changes, $context ) {
		$result = array(
			'recipe_id' => $recipe_id,
			'status' => 'skipped',
			'updated' => array(),
			'skipped' => array(),
		);

		$post = get_post( $recipe_id );
		if ( ! $post || WPRM_POST_TYPE !== $post->post_type || 'trash' === $post->post_status ) {
			$result['status'] = 'not_found';
			return $result;
		}

		if ( ! current_user_can( 'edit_post', $recipe_id ) ) {
			$result['status'] = 'not_allowed';
			return $result;
		}

		$locked = WPRM_Recipe_Saver::lock_recipe( $recipe_id, 1 );
		if ( is_wp_error( $locked ) ) {
			$result['status'] = 'locked';
			return $result;
		}

		try {
			// Acquiring the lock cleared the cache, so this is what's stored right now.
			$recipe = WPRM_Recipe_Manager::get_recipe( $recipe_id );
			if ( ! $recipe ) {
				$result['status'] = 'not_found';
				return $result;
			}

			$applied = WPRM_Term_Plural_Updater::apply_changes(
				self::get_stored_ingredients( $recipe ),
				$context['type'],
				$context['term']->term_id,
				$context['singular'],
				$context['plural'],
				$context['previous_plurals'],
				$changes
			);

			$result['skipped'] = $applied['skipped'];

			if ( $applied['updated'] ) {
				// Regular recipe save, so there's a revision, a changelog entry and fresh caches.
				$saved = WPRM_Recipe_Saver::update_recipe( $recipe_id, array( 'ingredients' => $applied['ingredients'] ), false, array( 'source' => 'plural_update' ) );

				if ( is_wp_error( $saved ) ) {
					$result['status'] = 'wprm_recipe_locked' === $saved->get_error_code() ? 'locked' : 'failed';
					$result['skipped'] = array();
					return $result;
				}

				$result['status'] = 'updated';
				$result['updated'] = $applied['updated'];
			}
		} finally {
			WPRM_Recipe_Saver::unlock_recipe( $recipe_id );
		}

		return $result;
	}

	/**
	 * Get the term, its forms and the matching taxonomy from the request.
	 *
	 * @since	20.0.0
	 * @param	array $params Request parameters.
	 * @return	array|WP_Error
	 */
	private static function get_term_context( $params ) {
		$type = isset( $params['type'] ) && is_string( $params['type'] ) ? sanitize_key( $params['type'] ) : '';
		if ( ! in_array( $type, WPRM_Term_Plural_Updater::get_types(), true ) ) {
			return new WP_Error( 'wprm_plural_invalid_type', __( 'This type of term does not have a plural.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
		}

		$taxonomy = 'wprm_' . $type;
		$term_id = isset( $params['id'] ) ? intval( $params['id'] ) : 0;
		$term = $term_id ? get_term( $term_id, $taxonomy ) : false;

		if ( ! $term || is_wp_error( $term ) ) {
			return new WP_Error( 'wprm_plural_invalid_term', __( 'This term could not be found.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
		}

		// Always use the stored forms. The previous plural only adds text to recognise.
		$plural = trim( (string) get_term_meta( $term->term_id, $taxonomy . '_plural', true ) );
		$previous_plural = isset( $params['previous_plural'] ) && is_scalar( $params['previous_plural'] ) ? trim( sanitize_text_field( $params['previous_plural'] ) ) : '';

		return array(
			'type' => $type,
			'taxonomy' => $taxonomy,
			'term' => $term,
			'singular' => $term->name,
			'plural' => $plural,
			'previous_plurals' => '' !== $previous_plural ? array( $previous_plural ) : array(),
		);
	}

	/**
	 * Get a page of non-trashed recipe IDs linked to a term, in ascending ID order.
	 *
	 * @since	20.0.0
	 * @param	int    $term_id  Term ID to find recipes for.
	 * @param	string $taxonomy Taxonomy the term belongs to.
	 * @param	int    $after    Only return recipes with a higher ID than this.
	 * @param	int    $limit    Maximum number of IDs to return.
	 */
	private static function get_recipe_ids_for_term( $term_id, $taxonomy, $after, $limit ) {
		global $wpdb;

		$recipe_ids = $wpdb->get_col( $wpdb->prepare(
			"SELECT DISTINCT p.ID
			FROM {$wpdb->posts} p
			INNER JOIN {$wpdb->term_relationships} tr ON p.ID = tr.object_id
			INNER JOIN {$wpdb->term_taxonomy} tt ON tr.term_taxonomy_id = tt.term_taxonomy_id
			WHERE p.post_type = %s
			AND p.post_status != 'trash'
			AND tt.taxonomy = %s
			AND tt.term_id = %d
			AND p.ID > %d
			ORDER BY p.ID ASC
			LIMIT %d",
			WPRM_POST_TYPE,
			$taxonomy,
			intval( $term_id ),
			intval( $after ),
			intval( $limit )
		) );

		return is_array( $recipe_ids ) ? array_values( array_map( 'intval', $recipe_ids ) ) : array();
	}

	/**
	 * Count the non-trashed recipes linked to a term.
	 *
	 * @since	20.0.0
	 * @param	int    $term_id  Term ID to count recipes for.
	 * @param	string $taxonomy Taxonomy the term belongs to.
	 */
	private static function count_recipes_for_term( $term_id, $taxonomy ) {
		global $wpdb;

		return intval( $wpdb->get_var( $wpdb->prepare(
			"SELECT COUNT(DISTINCT p.ID)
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
		) ) );
	}

	/**
	 * Get the ingredients as stored, without display filters.
	 *
	 * @since	20.0.0
	 * @param	WPRM_Recipe $recipe Recipe to get the ingredients for.
	 */
	private static function get_stored_ingredients( $recipe ) {
		// Fresh from the raw row, with storage entities decoded. Empty when it can't be read, so nothing gets rewritten.
		return WPRM_Meta_Storage::read_post_meta_array( $recipe->id(), 'wprm_ingredients', 'ingredients' );
	}

	/**
	 * Sanitize a change sent back from the preview.
	 *
	 * The text values are only compared with what's stored, never written as is.
	 *
	 * @since	20.0.0
	 * @param	mixed $change Change to sanitize.
	 * @return	array|false
	 */
	private static function sanitize_change( $change ) {
		if ( ! is_array( $change ) || ! isset( $change['recipe_id'], $change['group'], $change['index'], $change['current'], $change['suggested'] ) ) {
			return false;
		}

		$recipe_id = intval( $change['recipe_id'] );
		if ( 0 >= $recipe_id ) {
			return false;
		}

		$text = function( $value ) {
			return is_scalar( $value ) ? (string) $value : '';
		};

		$system = null;
		if ( isset( $change['system'] ) && is_scalar( $change['system'] ) && '' !== (string) $change['system'] ) {
			$system = is_int( $change['system'] ) || ctype_digit( (string) $change['system'] ) ? intval( $change['system'] ) : sanitize_key( $change['system'] );
		}

		return array(
			'recipe_id' => $recipe_id,
			'group' => intval( $change['group'] ),
			'index' => intval( $change['index'] ),
			'uid' => isset( $change['uid'] ) && is_numeric( $change['uid'] ) ? intval( $change['uid'] ) : null,
			'location' => isset( $change['location'] ) && 'converted' === $change['location'] ? 'converted' : 'main',
			'system' => $system,
			'amount' => isset( $change['amount'] ) ? $text( $change['amount'] ) : '',
			'current' => $text( $change['current'] ),
			'suggested' => $text( $change['suggested'] ),
		);
	}
}

WPRM_Api_Manage_Plurals::init();
