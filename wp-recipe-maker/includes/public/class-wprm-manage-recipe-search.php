<?php
/**
 * The search box of the Manage tables whose rows are about a recipe.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Ratings, Analytics and Revisions list rows about a recipe, and only store its ID. Their
 * search box takes the name of the recipe (or its ID): here the recipes that are meant are
 * looked up, so each table can filter on their IDs.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Manage_Recipe_Search {

	/**
	 * Most recipes one search looks at, the newest first.
	 *
	 * @since    20.0.0
	 */
	const LIMIT = 1000;

	/**
	 * The search of a request, as text.
	 *
	 * @since    20.0.0
	 * @param    array $params Request parameters.
	 * @return   string Empty when the request does not search.
	 */
	public static function from_request( $params ) {
		$search = is_array( $params ) && isset( $params['search'] ) && is_scalar( $params['search'] ) ? (string) $params['search'] : '';
		return trim( sanitize_text_field( $search ) );
	}

	/**
	 * How many times a user who can't read every recipe gets another LIMIT of matches looked
	 * at, so recipes of others don't push their own out of the search.
	 *
	 * @since    20.0.0
	 */
	const BATCHES = 5;

	/**
	 * The recipes a search is about: the ones with the text in their name and, for a number,
	 * the recipe with that ID. Recipes in the trash count too, as their rows are still listed.
	 *
	 * Only recipes the current user may read: the rows of another recipe stay in these tables
	 * without its name, and a search must not tell whether that name has the text in it.
	 *
	 * @since    20.0.0
	 * @param    string $search Text to search for.
	 * @return   array Recipe IDs, the newest first. Empty when nothing matches.
	 */
	public static function recipe_ids( $search ) {
		global $wpdb;

		$search = trim( (string) $search );
		if ( '' === $search ) {
			return array();
		}

		$everything = self::reads_every_recipe();
		$like = '%' . $wpdb->esc_like( $search ) . '%';
		$found = array();
		$below = PHP_INT_MAX;

		for ( $batch = 0; $batch < self::BATCHES; $batch++ ) {
			$ids = array_map( 'intval', $wpdb->get_col( $wpdb->prepare(
				"SELECT ID FROM {$wpdb->posts} WHERE post_type = %s AND post_status <> 'auto-draft' AND post_title LIKE %s AND ID < %d ORDER BY ID DESC LIMIT %d",
				WPRM_POST_TYPE,
				$like,
				$below,
				self::LIMIT
			) ) );

			if ( ! $ids ) {
				break;
			}

			$below = min( $ids );
			$found = array_merge( $found, $everything ? $ids : self::readable( $ids ) );

			// Who reads every recipe has the newest LIMIT; anybody else goes on until that many are theirs to read.
			if ( $everything || count( $ids ) < self::LIMIT || self::LIMIT <= count( $found ) ) {
				break;
			}
		}

		$found = array_slice( $found, 0, self::LIMIT );

		if ( ctype_digit( $search ) && WPRM_POST_TYPE === get_post_type( intval( $search ) ) && ( $everything || self::readable( array( intval( $search ) ) ) ) ) {
			array_unshift( $found, intval( $search ) );
		}

		return array_values( array_unique( array_filter( $found ) ) );
	}

	/**
	 * The recipes that had the text in their name before, going by their revisions, as far as
	 * the current user may read them.
	 *
	 * @since    20.0.0
	 * @param    string $search Text to search for.
	 * @return   array Recipe IDs, the newest first.
	 */
	public static function earlier_name_recipe_ids( $search ) {
		global $wpdb;

		$search = trim( (string) $search );
		if ( '' === $search ) {
			return array();
		}

		$ids = array_map( 'intval', $wpdb->get_col( $wpdb->prepare(
			"SELECT DISTINCT r.post_parent FROM {$wpdb->posts} r INNER JOIN {$wpdb->posts} p ON p.ID = r.post_parent WHERE r.post_type = 'revision' AND p.post_type = %s AND r.post_title LIKE %s ORDER BY r.post_parent DESC LIMIT %d",
			WPRM_POST_TYPE,
			'%' . $wpdb->esc_like( $search ) . '%',
			self::LIMIT
		) ) );

		return self::reads_every_recipe() ? $ids : self::readable( $ids );
	}

	/**
	 * The posts of a list the current user may read.
	 *
	 * @since    20.0.0
	 * @param    array $ids Post IDs.
	 * @return   array Post IDs.
	 */
	private static function readable( $ids ) {
		$ids = array_values( array_filter( array_map( 'intval', (array) $ids ) ) );
		if ( ! $ids ) {
			return array();
		}

		_prime_post_caches( $ids, false, false );
		return array_values( array_filter( $ids, array( 'WPRM_Recipe_Manager', 'current_user_can_read_post' ) ) );
	}

	/**
	 * Whether the current user may read every recipe, whatever its status or author. WordPress
	 * asks the right to read for any recipe and, for a recipe of somebody else: the right to
	 * read private ones for a private recipe, and the right to edit it for a draft, a pending
	 * or a scheduled one.
	 *
	 * @since    20.0.0
	 * @return   boolean
	 */
	public static function reads_every_recipe() {
		$post_type = get_post_type_object( WPRM_POST_TYPE );

		if ( ! $post_type ) {
			return false;
		}

		foreach ( array( 'read', 'read_private_posts', 'edit_others_posts', 'edit_published_posts', 'edit_private_posts' ) as $cap ) {
			if ( ! current_user_can( $post_type->cap->$cap ) ) {
				return false;
			}
		}

		return true;
	}

	/**
	 * Where a comment rating of these recipes was left: on the recipe itself or on the post it
	 * is in. A parent post only counts for who may read it: which recipe a private post holds
	 * is part of that post.
	 *
	 * @since    20.0.0
	 * @param    array $recipe_ids Recipe IDs.
	 * @return   array Post IDs.
	 */
	public static function comment_post_ids( $recipe_ids ) {
		$recipe_ids = array_values( array_unique( array_filter( array_map( 'intval', (array) $recipe_ids ) ) ) );
		if ( ! $recipe_ids ) {
			return array();
		}

		// Only the parent of each recipe is read: all the data of up to LIMIT recipes is not needed here.
		global $wpdb;
		$parent_ids = $wpdb->get_col( "SELECT DISTINCT meta_value FROM {$wpdb->postmeta} WHERE meta_key = 'wprm_parent_post_id' AND post_id IN (" . self::in_list( $recipe_ids ) . ')' ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared -- A list of integers.
		$parent_ids = array_values( array_unique( array_filter( array_map( 'intval', $parent_ids ) ) ) );

		if ( $parent_ids ) {
			_prime_post_caches( $parent_ids, false, false );
			$parent_ids = array_filter( $parent_ids, array( 'WPRM_Recipe_Manager', 'current_user_can_read_post' ) );
		}

		return array_values( array_unique( array_merge( $recipe_ids, $parent_ids ) ) );
	}

	/**
	 * A list of IDs for an SQL "IN ( ... )".
	 *
	 * @since    20.0.0
	 * @param    array $ids IDs.
	 * @return   string Like "12, 34". "0" for none, which no row has.
	 */
	public static function in_list( $ids ) {
		$ids = array_filter( array_map( 'intval', (array) $ids ) );
		return $ids ? implode( ', ', $ids ) : '0';
	}
}
