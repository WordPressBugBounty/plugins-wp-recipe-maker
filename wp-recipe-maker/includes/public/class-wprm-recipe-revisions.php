<?php
/**
 * Responsible for recipes revisions.
 *
 * @link       https://bootstrapped.ventures
 * @since      5.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Responsible for recipe revisions.
 *
 * @since      5.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Recipe_Revisions {

	/**
	 * Register actions and filters.
	 *
	 * @since    1.0.0
	 */
	public static function init() {
		add_action( 'save_post', array( __CLASS__, 'save_revision' ), 20, 2 );

		add_filter( 'wp_save_post_revision_post_has_changed', array( __CLASS__, 'compare_revision' ), 10, 3 );
	}

	/**
	 * Save recipe data for revisions.
	 *
	 * @since	5.0.0
	 * @param	int    $id Post ID being saved.
	 * @param	object $post Post being saved.
	 */
	public static function save_revision( $id, $post ) {
		$parent_id = wp_is_post_revision( $post );

		if ( $parent_id && WPRM_POST_TYPE === get_post_type( $parent_id ) ) {
			$parent = WPRM_Recipe_Manager::get_recipe( $parent_id );

			if ( $parent ) {
				// Store current recipe values with revision. Meta storage expects slashed values, like update_post_meta().
				// Fields that can't be read are left out, so restoring the revision leaves them untouched.
				$data = self::revision_data_for( $parent );
				WPRM_Meta_Storage::update( $id, 'wprm_recipe', wp_slash( $data ) );
			}
		}
	}

	/**
	 * Compare revision changes.
	 *
	 * @since	5.0.0
	 * @param bool    $post_has_changed Whether the post has changed.
	 * @param WP_Post $last_revision    The last revision post object.
	 * @param WP_Post $post             The post object.
	 */
	public static function compare_revision( $post_has_changed, $last_revision, $post ) {
		if ( ! $post_has_changed && WPRM_POST_TYPE === $post->post_type ) {
			$recipe = WPRM_Recipe_Manager::get_recipe( $post );

			if ( $recipe ) {
				$data = self::revision_data_for( $recipe );
				$revision_data = self::stored_revision_data( $last_revision->ID );

				$post_has_changed = serialize( $data ) !== serialize( $revision_data );
			}
		}
		return $post_has_changed;
	}

	/**
	 * Get the recipe data a revision stores, without the fields whose stored value can't be read.
	 *
	 * @since	20.0.0
	 * @param	WPRM_Recipe $recipe Recipe.
	 * @return	array
	 */
	public static function revision_data_for( $recipe ) {
		return $recipe->without_unreadable_data( $recipe->get_data() );
	}

	/**
	 * Get the recipe data stored with a revision. Recipe tags are stored as term objects.
	 *
	 * @since	20.0.0
	 * @param	int $revision_id Revision ID.
	 * @return	array Recipe data, empty when the revision holds none or it can't be read.
	 */
	public static function stored_revision_data( $revision_id ) {
		$issue = null;
		return WPRM_Meta_Storage::read_post_meta_array( $revision_id, 'wprm_recipe', 'revision', $issue, array(
			'allowed_classes' => array( 'WP_Term', 'stdClass' ),
		) );
	}
}

WPRM_Recipe_Revisions::init();
