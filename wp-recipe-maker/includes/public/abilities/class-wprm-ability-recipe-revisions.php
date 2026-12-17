<?php
/**
 * Undo for changes made through abilities, using recipe revisions.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/abilities
 */

/**
 * Undo for changes made through abilities, using recipe revisions.
 *
 * WP Recipe Maker stores the recipe data with each revision, but the revision a save makes
 * holds the state after that save. Before an ability changes a recipe, the current state is
 * stored as a revision when the newest one doesn't hold it already, so every change can be
 * undone. Restoring a revision, here or in the WordPress revision screen, saves its recipe data back.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/abilities
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Ability_Recipe_Revisions {
	/**
	 * Recipe fields a restore never changes: where the recipe is published, who wrote it and when.
	 *
	 * @since    20.0.0
	 */
	const KEEP_ON_RESTORE = array( 'id', 'slug', 'post_status', 'post_author', 'post_password', 'date', 'date_formatted', 'parent_post_id', 'language' );

	/**
	 * Register actions and filters.
	 *
	 * @since    20.0.0
	 */
	public static function init() {
		add_filter( '_wp_post_revision_fields', array( __CLASS__, 'remember_restored_revision' ), 10, 2 );
		add_action( 'wp_restore_post_revision', array( __CLASS__, 'restore_from_revision_screen' ), 10, 2 );
	}

	/**
	 * Recipe data of revisions that WordPress is about to restore, by revision ID.
	 *
	 * @var array
	 */
	private static $restoring = array();

	/**
	 * Remember the recipe data of a revision before WordPress restores it. Restoring saves the post
	 * first, which makes a revision and can delete the oldest ones, including the one being restored.
	 *
	 * @since    20.0.0
	 * @param    array         $fields Revision fields.
	 * @param    array|WP_Post $post   Post or revision the fields are for.
	 */
	public static function remember_restored_revision( $fields, $post ) {
		$post = is_array( $post ) ? $post : ( $post instanceof WP_Post ? $post->to_array() : array() );

		if ( isset( $post['ID'], $post['post_type'], $post['post_parent'] ) && 'revision' === $post['post_type'] && WPRM_POST_TYPE === get_post_type( $post['post_parent'] ) ) {
			$data = self::revision_data( $post['ID'] );
			if ( $data ) {
				// Only the most recent ones are needed.
				self::$restoring = array_slice( self::$restoring, -4, null, true );
				self::$restoring[ intval( $post['ID'] ) ] = $data;
			}
		}

		return $fields;
	}

	/**
	 * Schema for the undo information in update results.
	 *
	 * @since    20.0.0
	 */
	public static function undo_schema() {
		return array(
			'type' => 'object',
			'description' => __( 'How to undo this change: restore-recipe-revision with this revision_id brings the recipe back to how it was before. Null when the site keeps no revisions.', 'wp-recipe-maker' ),
			'properties' => array(
				'revision_id' => array( 'type' => array( 'integer', 'null' ) ),
			),
			'required' => array( 'revision_id' ),
			'additionalProperties' => false,
		);
	}

	/**
	 * Check if a recipe keeps enough revisions for an undo: the state before a change and the change itself.
	 *
	 * @since    20.0.0
	 * @param    int $recipe_id Recipe ID.
	 */
	public static function can_undo( $recipe_id ) {
		$post = get_post( $recipe_id );

		if ( ! $post || ! wp_revisions_enabled( $post ) ) {
			return false;
		}

		$keep = wp_revisions_to_keep( $post );
		return 0 > $keep || 2 <= $keep;
	}

	/**
	 * Make sure the newest revision of a recipe holds its current state. Call while holding the recipe lock.
	 *
	 * @since    20.0.0
	 * @param    int $recipe_id Recipe ID.
	 * @return   int|false|WP_Error Revision ID, false when the site keeps no revisions for it, or an error.
	 */
	public static function snapshot( $recipe_id ) {
		if ( ! self::can_undo( $recipe_id ) ) {
			return false;
		}

		$data = self::current_data( $recipe_id );
		$revision_id = self::latest_revision_with( $recipe_id, $data );

		if ( ! $revision_id ) {
			// Only stores a revision when the post or its recipe data differ from the newest one.
			wp_save_post_revision( $recipe_id );
			$revision_id = self::latest_revision_with( $recipe_id, $data );
		}

		if ( ! $revision_id ) {
			// The revision exists but its recipe data was stored from an outdated copy of the recipe.
			$latest = self::latest_revision( $recipe_id );
			if ( $latest && self::post_fields_match( $latest, get_post( $recipe_id ) ) ) {
				WPRM_Meta_Storage::update( $latest->ID, 'wprm_recipe', wp_slash( $data ) );
				$revision_id = self::latest_revision_with( $recipe_id, $data );
			}
		}

		if ( ! $revision_id ) {
			return WPRM_Abilities::error( 'wprm_ability_no_undo', __( 'Could not store the current version of this recipe as a revision, so the change could not be undone later. Nothing was changed.', 'wp-recipe-maker' ), 500 );
		}

		return $revision_id;
	}

	/**
	 * Get the current recipe data, the way revisions store it.
	 *
	 * @since    20.0.0
	 * @param    int $recipe_id Recipe ID.
	 */
	private static function current_data( $recipe_id ) {
		clean_post_cache( $recipe_id );
		WPRM_Recipe_Manager::invalidate_recipe( $recipe_id );

		$recipe = WPRM_Recipe_Manager::get_recipe( $recipe_id );
		return $recipe ? WPRM_Recipe_Revisions::revision_data_for( $recipe ) : array();
	}

	/**
	 * Get the newest revision of a recipe.
	 *
	 * @since    20.0.0
	 * @param    int $recipe_id Recipe ID.
	 * @return   WP_Post|false
	 */
	private static function latest_revision( $recipe_id ) {
		// Newest first. Every user can have an autosave, so look past all of them.
		$revision_ids = wp_get_post_revisions( $recipe_id, array(
			'fields' => 'ids',
			'suppress_filters' => true,
		) );

		// Autosaves change while someone edits, so they are no undo point.
		foreach ( $revision_ids as $revision_id ) {
			if ( ! wp_is_post_autosave( $revision_id ) ) {
				return get_post( $revision_id );
			}
		}

		return false;
	}

	/**
	 * Get the newest revision when it holds this post and recipe data.
	 *
	 * @since    20.0.0
	 * @param    int   $recipe_id Recipe ID.
	 * @param    array $data      Recipe data.
	 * @return   int Revision ID, 0 when the newest revision differs.
	 */
	private static function latest_revision_with( $recipe_id, $data ) {
		$latest = self::latest_revision( $recipe_id );

		if ( ! $latest || ! self::post_fields_match( $latest, get_post( $recipe_id ) ) ) {
			return 0;
		}

		$stored = self::revision_data( $latest->ID );
		return is_array( $stored ) && serialize( self::comparable( $stored ) ) === serialize( self::comparable( $data ) ) ? intval( $latest->ID ) : 0;
	}

	/**
	 * Remove the parts of recipe data that differ without a change: snapshots that recipe data
	 * fills in with the current time when a row doesn't have one stored.
	 *
	 * @since    20.0.0
	 * @param    array $data Recipe data.
	 */
	private static function comparable( $data ) {
		foreach ( $data as $key => $value ) {
			if ( is_array( $value ) ) {
				if ( is_string( $key ) && '_item_snapshot' === substr( $key, -14 ) ) {
					unset( $value['timestamp'] );
				}
				$data[ $key ] = self::comparable( $value );
			}
		}

		return $data;
	}

	/**
	 * Check if a revision has the same post fields as the recipe post.
	 *
	 * @since    20.0.0
	 * @param    WP_Post $revision Revision.
	 * @param    WP_Post $post     Recipe post.
	 */
	private static function post_fields_match( $revision, $post ) {
		foreach ( array_keys( _wp_post_revision_fields( $post ) ) as $field ) {
			if ( normalize_whitespace( $post->$field ) !== normalize_whitespace( $revision->$field ) ) {
				return false;
			}
		}

		return true;
	}

	/**
	 * Get the recipe data stored with a revision.
	 *
	 * @since    20.0.0
	 * @param    int $revision_id Revision ID.
	 * @return   array|false
	 */
	private static function revision_data( $revision_id ) {
		$data = WPRM_Recipe_Revisions::stored_revision_data( $revision_id );
		return is_array( $data ) && $data ? $data : false;
	}

	/**
	 * Check that a revision belongs to a recipe and holds recipe data.
	 *
	 * @since    20.0.0
	 * @param    int $recipe_id   Recipe ID.
	 * @param    int $revision_id Revision ID.
	 * @return   array|WP_Error Recipe data of the revision.
	 */
	public static function get_restorable( $recipe_id, $revision_id ) {
		$revision = wp_get_post_revision( $revision_id );

		if ( ! $revision || intval( $revision->post_parent ) !== intval( $recipe_id ) || wp_is_post_autosave( $revision ) ) {
			return WPRM_Abilities::error( 'wprm_ability_revision_not_found', __( 'This recipe has no revision with this ID. Use the revision_id from the undo of an update.', 'wp-recipe-maker' ), 404 );
		}

		$data = self::revision_data( $revision->ID );
		if ( ! $data ) {
			return WPRM_Abilities::error( 'wprm_ability_revision_not_found', __( 'This revision doesn\'t hold recipe data, so it can\'t be restored here.', 'wp-recipe-maker' ), 404 );
		}

		return $data;
	}

	/**
	 * Map the recipe data of a revision to the fields a restore saves.
	 *
	 * @since    20.0.0
	 * @param    array       $data   Recipe data stored with the revision.
	 * @param    WPRM_Recipe $recipe Recipe as it is now.
	 * @return   array Sanitized recipe fields, ready for the saver.
	 */
	public static function restore_fields( $data, $recipe ) {
		foreach ( self::KEEP_ON_RESTORE as $field ) {
			unset( $data[ $field ] );
		}

		// A revision from before 20.0.0 has every custom time in the single fields. It replaces
		// the whole list, like every other field it holds, instead of changing only the first one.
		$data = WPRM_Recipe_Sanitizer::with_custom_times( $data );

		// Terms are resolved in the recipe language, like a save from the recipe modal.
		$language = $recipe->language();
		$previous_language = false;
		if ( $language ) {
			$previous_language = WPRM_Compatibility::switch_language_context( $language );
			WPRM_Compatibility::set_new_term_language_context( $language );
		}

		try {
			$fields = WPRM_Recipe_Sanitizer::sanitize_with_html_permissions( $data, current_user_can( 'unfiltered_html' ) );
		} finally {
			if ( $language ) {
				WPRM_Compatibility::clear_new_term_language_context();
				WPRM_Compatibility::restore_language_context( $previous_language );
			}
		}

		// The sanitizer adds author and status fields for some settings. A restore never changes them.
		foreach ( self::KEEP_ON_RESTORE as $field ) {
			unset( $fields[ $field ] );
		}
		$fields['language'] = $language;

		return $fields;
	}

	/**
	 * Save the recipe data back when someone restores a recipe revision in WordPress,
	 * which only restores the title and summary by itself.
	 *
	 * @since    20.0.0
	 * @param    int $post_id     Restored post.
	 * @param    int $revision_id Revision that was restored.
	 */
	public static function restore_from_revision_screen( $post_id, $revision_id ) {
		if ( WPRM_POST_TYPE !== get_post_type( $post_id ) ) {
			return;
		}

		$data = self::revision_data( $revision_id );
		if ( ! $data && isset( self::$restoring[ intval( $revision_id ) ] ) ) {
			$data = self::$restoring[ intval( $revision_id ) ];
		}
		unset( self::$restoring[ intval( $revision_id ) ] );

		$recipe = WPRM_Recipe_Manager::get_recipe( $post_id );
		if ( ! $data || ! $recipe ) {
			return;
		}

		$fields = self::restore_fields( $data, $recipe );
		WPRM_Recipe_Saver::update_recipe( $post_id, $fields, false, array( 'source' => 'revision' ) );

		clean_post_cache( $post_id );
		WPRM_Recipe_Manager::invalidate_recipe( $post_id );
	}
}

WPRM_Ability_Recipe_Revisions::init();
