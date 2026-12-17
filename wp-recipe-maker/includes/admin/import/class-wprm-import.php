<?php
/**
 * Abstract class for importing to WPRM.
 *
 * @link       https://bootstrapped.ventures
 * @since      1.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin/import
 */

/**
 * Abstract class for importing to WPRM.
 *
 * @since      1.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin/import
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
abstract class WPRM_Import {
	/**
	 * Get the UID of this import source.
	 *
	 * @since    1.0.0
	 */
	abstract public function get_uid();

	/**
	 * Get the name of this import source.
	 *
	 * @since    1.0.0
	 */
	abstract public function get_name();

	/**
	 * Whether or not this importer requires a manual search for recipes.
	 *
	 * @since    1.10.0
	 */
	abstract public function requires_search();

	/**
	 * Get HTML for the import settings.
	 *
	 * @since    1.3.0
	 */
	abstract public function get_settings_html();

	/**
	 * Get the total number of recipes to import.
	 *
	 * @since    1.10.0
	 */
	abstract public function get_recipe_count();

	/**
	 * Get a list of recipes that are available to import.
	 *
	 * @since    1.0.0
	 * @param	 int $page Page of recipes to get.
	 */
	abstract public function get_recipes( $page = 0 );

	/**
	 * Get recipe with the specified ID in the import format.
	 *
	 * @since    1.0.0
	 * @param		 mixed $id ID of the recipe we want to import.
	 * @param		 array $post_data POST data passed along when submitting the form.
	 */
	abstract public function get_recipe( $id, $post_data );

	/**
	 * Replace the original recipe with the newly imported WPRM one.
	 *
	 * @since    1.0.0
	 * @param		 mixed $id ID of the recipe we want replace.
	 * @param		 mixed $wprm_id ID of the WPRM recipe to replace with.
	 * @param		 array $post_data POST data passed along when submitting the form.
	 */
	abstract public function replace_recipe( $id, $wprm_id, $post_data );

	/**
	 * Whether get_recipe() runs in "describe" mode right now: the import array is wanted to show
	 * what an import would bring (Home, "Bring your recipes over"), and nothing may be written.
	 *
	 * @since 20.0.0
	 * @var bool
	 */
	protected $describing = false;

	/**
	 * Images the import would copy to the Media Library, found while describing.
	 *
	 * @since 20.0.0
	 * @var array
	 */
	protected $described_uploads = array();

	/**
	 * Whether this importer can describe a recipe without saving anything. An importer that says
	 * yes makes sure get_recipe() creates no terms, term meta, attachments or posts while
	 * $this->describing is set.
	 *
	 * @since 20.0.0
	 * @return bool
	 */
	public function can_describe() {
		return false;
	}

	/**
	 * The import settings a person gets without changing anything on the import screen.
	 *
	 * @since 20.0.0
	 * @return array POST data like the import screen's form sends.
	 */
	public function get_default_post_data() {
		return array();
	}

	/**
	 * The recipe in the import format, the way an import with the default settings would make it,
	 * without writing anything.
	 *
	 * @since 20.0.0
	 * @param mixed $id ID of the recipe in the other plugin.
	 * @return array|false|WP_Error Import array, false when the importer cannot describe.
	 */
	public function describe_recipe( $id ) {
		if ( ! $this->can_describe() ) {
			return false;
		}

		$this->describing = true;
		$this->described_uploads = array();
		try {
			$recipe = $this->get_recipe( $id, $this->get_default_post_data() );
			$recipe = apply_filters( 'wprm_import_recipe_' . $this->get_uid(), $recipe, $id, $this->get_default_post_data() );
		} finally {
			$this->describing = false;
		}

		if ( is_array( $recipe ) ) {
			$recipe['described_uploads'] = $this->described_uploads;
		}
		return $recipe;
	}

	/**
	 * What converting means for a recipe beyond its fields: the posts it shows in, its ratings.
	 *
	 * @since 20.0.0
	 * @param mixed $id     ID of the recipe in the other plugin.
	 * @param array $recipe Import array from describe_recipe().
	 * @return array {
	 *     @type array  $posts   Posts that show the recipe now: ID => title.
	 *     @type string $place   'same' (the card takes its place), 'end' (the recipe's own page
	 *                           becomes a post with the card at the end), '' (unknown).
	 *     @type int    $ratings Ratings that come along with the import.
	 *     @type float  $average Their average.
	 *     @type int    $comment_ratings Approved star ratings across the source posts.
	 *     @type array  $comment_ratings_by_post Counts by post ID for shared cards.
	 * }
	 */
	public function describe_extras( $id, $recipe ) {
		return array(
			'posts' => array(),
			'place' => '',
			'ratings' => 0,
			'average' => 0,
			'comment_ratings' => 0,
		);
	}

	/**
	 * Posts the next replace_recipe() may write to, or null for no limit. Set by the conversion
	 * on Home (WPRM_Onboarding_Import::convert()) to the posts it checked and locked, so the
	 * importer writes to no other post.
	 *
	 * @since 20.0.0
	 * @var int[]|null
	 */
	protected $write_limit = null;

	/**
	 * Limit the posts replace_recipe() writes to, or lift the limit with null.
	 *
	 * @since 20.0.0
	 * @param int[]|null $post_ids Posts.
	 */
	public function limit_writes_to( $post_ids ) {
		$this->write_limit = null === $post_ids ? null : array_map( 'intval', (array) $post_ids );
	}

	/**
	 * Star ratings in the comments of posts, the ones Tools > Find Ratings reads.
	 *
	 * @since 20.0.0
	 * @param array  $post_ids Posts.
	 * @param string $meta_key Comment meta of the other plugin.
	 * @return int Number of rated comments.
	 */
	protected function count_comment_ratings( $post_ids, $meta_key ) {
		return array_sum( $this->comment_ratings_by_post( $post_ids, $meta_key ) );
	}

	/**
	 * Count each approved comment once, keeping the parent post's share separate.
	 *
	 * @since 20.0.0
	 * @param array  $post_ids Posts.
	 * @param string $meta_key Comment meta of the other plugin.
	 * @return array Counts indexed by post ID.
	 */
	protected function comment_ratings_by_post( $post_ids, $meta_key ) {
		$post_ids = array_filter( array_map( 'intval', (array) $post_ids ) );
		if ( ! $post_ids ) {
			return array();
		}

		global $wpdb;
		$in = implode( ',', $post_ids );
		$counts = $wpdb->get_results( $wpdb->prepare(
			"SELECT c.comment_post_ID AS post_id, COUNT(DISTINCT c.comment_ID) AS ratings
			FROM {$wpdb->comments} c INNER JOIN {$wpdb->commentmeta} m ON m.comment_id = c.comment_ID
			WHERE c.comment_post_ID IN ($in) AND c.comment_approved = '1'
			AND m.meta_key = %s AND m.meta_value BETWEEN 1 AND 5
			GROUP BY c.comment_post_ID",
			$meta_key
		) );
		return array_map( 'intval', wp_list_pluck( $counts, 'ratings', 'post_id' ) );
	}
}
