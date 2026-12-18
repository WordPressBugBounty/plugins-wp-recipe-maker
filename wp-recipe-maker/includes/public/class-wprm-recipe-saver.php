<?php
/**
 * Responsible for saving recipes.
 *
 * @link       https://bootstrapped.ventures
 * @since      1.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Responsible for saving recipes.
 *
 * @since      1.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Recipe_Saver {

	/**
	 * Fields that could not be saved during the recipe save in progress, by recipe ID.
	 *
	 * @since 20.0.0
	 * @var   array
	 */
	private static $field_errors = array();

	/**
	 * Recipes found in posts saved while the parent sync is held back, with the user that saved
	 * each post, keyed by post ID. Null when posts get queued for the sync as usual.
	 *
	 * @since 20.0.0
	 * @var   array|null
	 */
	private static $held_syncs = null;

	/**
	 * Post meta with the recipes that still have to be synced with the post, set before an
	 * immediate sync that a retry should finish when it's interrupted. Syncing the post's
	 * recipes removes it.
	 *
	 * @since 20.0.0
	 */
	const PARENT_SYNC_META_KEY = '_wprm_ability_parent_sync';

	/**
	 * Register actions and filters.
	 *
	 * @since    1.0.0
	 */
	public static function init() {
		add_action( 'save_post', array( __CLASS__, 'update_post' ), 10, 2 );
		add_action( 'admin_init', array( __CLASS__, 'update_recipes_check' ) );

		add_filter( 'wp_insert_post_data', array( __CLASS__, 'post_type_switcher_fix' ), 20, 2 );
	}

	/**
	 * Create a new recipe.
	 *
	 * @since    1.0.0
	 * @param		 array    $recipe     Recipe fields to save, not slashed. See update_recipe().
	 * @param		 WP_Error $save_error Optional. Set to the wprm_recipe_not_saved error when some fields could not be stored.
	 * @return		 int ID of the new recipe, 0 when its fields could not be saved.
	 */
	public static function create_recipe( $recipe, &$save_error = null ) {
		$post = array(
			'post_type' => WPRM_POST_TYPE,
			'post_status' => 'draft',
		);

		$recipe_id = wp_insert_post( $post );
		$saved = WPRM_Recipe_Saver::update_recipe( $recipe_id, $recipe, true );

		// Another save holds the new recipe's lock, so these fields weren't saved. That save owns the recipe now.
		// When only some fields could not be stored, the recipe exists and keeps the fields that were saved.
		if ( is_wp_error( $saved ) ) {
			if ( 'wprm_recipe_not_saved' !== $saved->get_error_code() ) {
				return 0;
			}
			$save_error = $saved;
		}

		WPRM_Changelog::log( 'recipe_created', $recipe_id );

		return $recipe_id;
	}

	/**
	 * Save recipe fields.
	 *
	 * Holds the recipe's save lock while saving, so saves of the same recipe never
	 * overlap. Another save of this recipe that is in progress gets a few seconds to finish.
	 *
	 * The fields are taken as they should be stored, usually what WPRM_Recipe_Sanitizer::sanitize()
	 * returned: not slashed. WordPress removes one level of slashes from post fields and post meta
	 * while storing them, so this adds that level, once, for all of them. Passing slashed fields,
	 * like $_POST without wp_unslash(), stores a backslash in front of every quote and backslash.
	 *
	 * @since	1.0.0
	 * @param	int		$id Post ID of the recipe.
	 * @param	array	$recipe Recipe fields to save, not slashed.
	 * @param	boolean $ignore_log Whether this edit should be ignored for the changelog.
	 * @param	array	$log_data Optional data for the changelog entry, like its source.
	 * @return	true|WP_Error WP_Error with the wprm_recipe_locked code when the recipe was not saved,
	 *                        or with the wprm_recipe_not_saved code when some of its fields could not be stored.
	 */
	public static function update_recipe( $id, $recipe, $ignore_log = false, $log_data = array() ) {
		$locked = self::lock_recipe( $id );
		if ( is_wp_error( $locked ) ) {
			return $locked;
		}

		// A save hook can save the same recipe again. Keep each caller's errors separate.
		$recipe_id = intval( $id );
		$outer_errors = isset( self::$field_errors[ $recipe_id ] ) ? self::$field_errors[ $recipe_id ] : null;
		self::$field_errors[ $recipe_id ] = array();
		try {
			$failed = self::update_recipe_fields( $id, $recipe, $ignore_log, $log_data );
		} finally {
			if ( null === $outer_errors ) {
				unset( self::$field_errors[ $recipe_id ] );
			} else {
				self::$field_errors[ $recipe_id ] = $outer_errors;
			}
			self::unlock_recipe( $id );
		}

		return $failed ? self::fields_not_saved_error( $failed ) : true;
	}

	/**
	 * Whether the current user may make the change of status and post author these recipe fields
	 * would make, as WordPress asks when a post is saved (WP_REST_Posts_Controller): publishing,
	 * scheduling or making a recipe private needs the publish capability of the recipe post type
	 * for this recipe, giving it to another user the edit-others capability.
	 *
	 * Only a change is judged: the status the save would write, worked out by the same
	 * post_status_and_date() update_recipe_fields() uses on the sanitized fields, against the
	 * status the recipe has now, and for a new recipe against a draft of the current user.
	 * Values sent back as the editor sends them (a stored date as "Y-m-d H:i:s", which the
	 * sanitizer drops, the current status and owner) never refuse a save.
	 *
	 * Follows update_recipe_fields(): status and date only count for the "public" recipe type,
	 * the post author also when it is set manually.
	 *
	 * @since	20.0.0
	 * @param	int   $id     Post ID of the recipe, 0 for a recipe that doesn't exist yet.
	 * @param	array $recipe Recipe fields about to be saved, as sent (before the sanitizer).
	 * @return	true|WP_Error
	 */
	public static function check_status_and_author( $id, $recipe ) {
		if ( ! is_array( $recipe ) ) {
			return true;
		}

		$post = $id ? get_post( $id ) : null;
		$post_type = get_post_type_object( WPRM_POST_TYPE );
		$current_status = $post ? $post->post_status : 'draft';
		$current_author = $post ? intval( $post->post_author ) : get_current_user_id();
		$public = 'public' === WPRM_Settings::get( 'post_type_structure' );

		if ( $public ) {
			// The status and date as the sanitizer keeps them, then what the saver writes for them.
			$fields = array();
			if ( isset( $recipe['post_status'] ) ) {
				$fields['post_status'] = $recipe['post_status'];
			}
			if ( isset( $recipe['date'] ) && is_string( $recipe['date'] ) ) {
				$fields['date'] = $recipe['date'];
			}

			$written = self::post_status_and_date( $id, WPRM_Recipe_Sanitizer::sanitize( $fields ) );
			$status = isset( $written['post_status'] ) ? $written['post_status'] : $current_status;

			if ( $status !== $current_status && in_array( $status, array( 'publish', 'future', 'private' ), true ) ) {
				$can_publish = $post ? current_user_can( 'publish_post', $post->ID ) : ( $post_type && current_user_can( $post_type->cap->publish_posts ) );

				if ( ! $can_publish ) {
					return new WP_Error( 'wprm_recipe_cannot_publish', __( 'You may not publish, schedule or make private this recipe.', 'wp-recipe-maker' ), array( 'status' => 403 ) );
				}
			}
		}

		if ( $public || 'manual' === WPRM_Settings::get( 'recipe_use_author' ) ) {
			// The owner as the sanitizer keeps it, which is what the saver writes (0: unchanged).
			$author = isset( $recipe['post_author'] ) ? WPRM_Recipe_Sanitizer::author_id( $recipe['post_author'] ) : 0;

			if ( $author && $author !== $current_author && ! ( $post_type && current_user_can( $post_type->cap->edit_others_posts ) ) ) {
				return new WP_Error( 'wprm_recipe_cannot_change_author', __( 'You may not give this recipe to another user.', 'wp-recipe-maker' ), array( 'status' => 403 ) );
			}
		}

		return true;
	}

	/**
	 * The post status and date a save writes for these recipe fields, for the "public" recipe
	 * type. Used by update_recipe_fields() to write them and by check_status_and_author() to
	 * judge them, so both always agree.
	 *
	 * The rules, the same in every timezone of the site:
	 * - A date a minute or more ahead schedules the recipe (status "future"), whatever status
	 *   was sent. Sooner than that is not scheduling: WordPress publishes such a post at once.
	 * - Any other date is stored with the status that was sent, or the status the recipe has.
	 *   A scheduled recipe whose date is moved to the past is published.
	 * - Publishing a recipe whose date is still in the future publishes it now, dated now.
	 *
	 * The recipe date is in the site's timezone and PHP runs in UTC, so "in the future" is always
	 * decided on the UTC date. A date that is written comes with edit_date: without it WordPress
	 * replaces the date of a draft that never had one by the current time.
	 *
	 * @since	20.0.0
	 * @param	int   $id     Post ID of the recipe.
	 * @param	array $recipe Sanitized recipe fields (WPRM_Recipe_Sanitizer).
	 * @return	array Post fields to write: post_date, post_date_gmt and edit_date, and post_status, each only when set.
	 */
	public static function post_status_and_date( $id, $recipe ) {
		$post = array();
		$now = time();

		if ( isset( $recipe['date'] ) && $recipe['date'] ) {
			$post['post_date'] = $recipe['date'];
			$post['post_date_gmt'] = get_gmt_from_date( $recipe['date'] );
			$post['edit_date'] = true;

			$stored_status = $id ? get_post_status( $id ) : false;

			if ( MINUTE_IN_SECONDS <= self::gmt_timestamp( $post['post_date_gmt'] ) - $now ) {
				// A date in the future schedules the recipe.
				$recipe['post_status'] = 'future';
			} elseif ( 'future' === $stored_status && ( ! isset( $recipe['post_status'] ) || ! $recipe['post_status'] ) ) {
				// WordPress publishes a scheduled post whose date has passed. Said here, so that
				// check_status_and_author() sees the recipe gets published.
				$recipe['post_status'] = 'publish';
			}
		}

		if ( isset( $recipe['post_status'] ) && $recipe['post_status'] ) {
			$post['post_status'] = $recipe['post_status'];

			// Publishing while the date, sent or stored, is still in the future: publish now.
			if ( 'publish' === $post['post_status'] ) {
				$date_gmt = isset( $post['post_date_gmt'] ) ? $post['post_date_gmt'] : ( $id ? get_post_field( 'post_date_gmt', $id, 'raw' ) : '' );

				if ( $now < self::gmt_timestamp( $date_gmt ) ) {
					$post['post_date'] = wp_date( 'Y-m-d H:i:s', $now );
					$post['post_date_gmt'] = gmdate( 'Y-m-d H:i:s', $now );
					$post['edit_date'] = true;
				}
			}
		}

		return $post;
	}

	/**
	 * The Unix timestamp of a UTC date as WordPress stores it (post_date_gmt).
	 *
	 * @since	20.0.0
	 * @param	mixed $date_gmt UTC date as "Y-m-d H:i:s".
	 * @return	int Timestamp, 0 for no date: empty, or the "0000-00-00 00:00:00" of a draft that never had one.
	 */
	private static function gmt_timestamp( $date_gmt ) {
		if ( ! is_string( $date_gmt ) || '' === $date_gmt || '0000-00-00 00:00:00' === $date_gmt ) {
			return 0;
		}

		// Explicitly UTC, whatever timezone PHP was set to.
		$timestamp = strtotime( $date_gmt . ' +0000' );

		return $timestamp ? $timestamp : 0;
	}

	/**
	 * Report a recipe field that could not be saved, for fields saved outside of the recipe meta,
	 * like custom fields. Only has an effect while the recipe is being saved.
	 *
	 * @since	20.0.0
	 * @param	int      $id    Post ID of the recipe.
	 * @param	string   $field Field that could not be saved.
	 * @param	WP_Error $error Why the field could not be saved.
	 */
	public static function add_field_error( $id, $field, $error ) {
		$id = intval( $id );

		if ( isset( self::$field_errors[ $id ] ) ) {
			self::$field_errors[ $id ][ $field ] = $error;
		}
	}

	/**
	 * Error for a recipe save where some fields could not be stored.
	 *
	 * @since	20.0.0
	 * @param	array $failed WP_Error by field.
	 * @return	WP_Error
	 */
	private static function fields_not_saved_error( $failed ) {
		$fields = array_map( 'strval', array_keys( $failed ) );
		$unsupported = false;

		foreach ( $failed as $error ) {
			if ( is_wp_error( $error ) && 'wprm_meta_unsupported_characters' === $error->get_error_code() ) {
				$unsupported = true;
			}
		}

		$labels = implode( ', ', array_map( function( $field ) {
			return str_replace( '_', ' ', $field );
		}, $fields ) );

		if ( $unsupported ) {
			/* translators: %s: list of recipe fields. */
			$message = sprintf( __( 'These recipe fields could not be saved: %s. They contain characters the database could not store. Converting the database tables and connection to utf8mb4 fixes this.', 'wp-recipe-maker' ), $labels );
		} else {
			/* translators: %s: list of recipe fields. */
			$message = sprintf( __( 'These recipe fields could not be saved: %s.', 'wp-recipe-maker' ), $labels );
		}

		return new WP_Error( 'wprm_recipe_not_saved', $message, array(
			'status' => 500,
			'fields' => $fields,
		) );
	}

	/**
	 * Acquire the save lock for a recipe. Locks are re-entrant, so code that already
	 * holds a recipe's lock, like an ability checking the version first, can still save it.
	 * Every successful lock must be followed by unlock_recipe().
	 *
	 * @since	20.0.0
	 * @param	int       $id   Post ID of the recipe.
	 * @param	int|float $wait Maximum number of seconds to wait for another save to finish.
	 * @return	true|WP_Error
	 */
	public static function lock_recipe( $id, $wait = 5 ) {
		$name = 'recipe_' . intval( $id );
		$already_held = WPRM_Lock::is_held( $name );

		if ( WPRM_Lock::acquire( $name, $wait ) ) {
			// Another save may have finished while waiting. Saving must start from what it stored,
			// not from what this request had cached before.
			if ( ! $already_held ) {
				clean_post_cache( $id );
				WPRM_Recipe_Manager::invalidate_recipe( $id );
			}

			return true;
		}

		return new WP_Error( 'wprm_recipe_locked', __( 'This recipe is being saved somewhere else. Try again in a moment.', 'wp-recipe-maker' ), array( 'status' => 409 ) );
	}

	/**
	 * Release the save lock for a recipe.
	 *
	 * @since	20.0.0
	 * @param	int $id Post ID of the recipe.
	 */
	public static function unlock_recipe( $id ) {
		WPRM_Lock::release( 'recipe_' . intval( $id ) );
	}

	/**
	 * Save recipe fields while holding the recipe's save lock.
	 *
	 * @since	20.0.0
	 * @param	int		$id Post ID of the recipe.
	 * @param	array	$recipe Recipe fields to save.
	 * @param	boolean $ignore_log Whether this edit should be ignored for the changelog.
	 * @param	array	$log_data Data for the changelog entry.
	 * @return	array	WP_Error by field for the fields that could not be saved.
	 */
	private static function update_recipe_fields( $id, $recipe, $ignore_log, $log_data ) {
		$meta = array();

		// Fields that are replaced while their stored value can't be read: keep that value first.
		$recipe = self::backup_unreadable_fields( $id, $recipe );

		// Invalidate queued video work before changing any recipe fields. This generation
		// token prevents a slow background provider response from overwriting this save.
		if ( class_exists( 'WPRM_MetadataVideo' ) ) {
			WPRM_MetadataVideo::invalidate_refresh( $id );
		}

		// Featured Image.
		if ( isset( $recipe['image_id'] ) ) {
			if ( $recipe['image_id'] ) {
				set_post_thumbnail( $id, $recipe['image_id'] );
			} else {
				delete_post_thumbnail( $id );
			}
		}

		// Make sure language is set first, before setting taxonomies.
		$post_type_structure = WPRM_Settings::get( 'post_type_structure' );
		$language_is_set = array_key_exists( 'language', $recipe );

		if ( 'public' === $post_type_structure ) {
			if ( $language_is_set ) {
				WPRM_Compatibility::set_language_for( $id, $recipe['language'] );
			}
		} else {
			if ( $language_is_set ) {
				WPRM_Compatibility::set_language_for( $id, $recipe['language'] );
			} else {
				// Not manually setting the language, so default to the current admin language.
				$admin_language = WPRM_Compatibility::get_current_admin_language();
				if ( $admin_language ) {
					WPRM_Compatibility::set_language_for( $id, $admin_language );
				}
			}
		}

		// Recipe Taxonomies.
		if ( isset( $recipe['tags'] ) ) {
			$taxonomies = WPRM_Taxonomies::get_taxonomies();

			$term_language = false;
			if ( isset( $recipe['language'] ) && $recipe['language'] ) {
				$term_language = $recipe['language'];
			} else {
				$term_language = WPRM_Compatibility::get_language_for( $id );
			}

			if ( $term_language ) {
				WPRM_Compatibility::set_new_term_language_context( $term_language );
			}

			foreach ( $taxonomies as $taxonomy => $options ) {
				$key = substr( $taxonomy, 5 ); // Get rid of wprm_.
				$terms = isset( $recipe['tags'][ $key ] ) ? $recipe['tags'][ $key ] : array();
				$terms = is_array( $terms ) ? $terms : array( $terms );
				$terms = array_map( array( 'WPRM_Recipe_Sanitizer', 'sanitize_tags' ), $terms );

				// Create new terms one by one. WordPress would stop at the first term it can't create
				// and skip the rest of this taxonomy, while still reporting the save as successful.
				$term_ids = array();
				foreach ( $terms as $term ) {
					if ( is_int( $term ) ) {
						$term_ids[] = $term;
					} elseif ( '' !== trim( (string) $term ) ) {
						$term_id = WPRM_Recipe_Sanitizer::get_term_id_by_name( $taxonomy, $term );
						if ( $term_id ) {
							$term_ids[] = $term_id;
						}
					}
				}

				$result = wp_set_object_terms( $id, array_values( array_unique( $term_ids ) ), $taxonomy, false );
				if ( is_wp_error( $result ) ) {
					WPRM_Term_Charset::record_failure( $taxonomy, implode( ', ', $terms ), $result );
				}
			}

			WPRM_Compatibility::clear_new_term_language_context();
		}

		// Recipe Equipment.
		if ( isset( $recipe['equipment'] ) ) {
			$equipment_ids = array();
			foreach ( $recipe['equipment'] as $equipment ) {
				$equipment_ids[] = intval( $equipment['id'] );
			}
			$equipment_ids = array_unique( $equipment_ids );

			$meta['wprm_equipment'] = $recipe['equipment'];
			wp_set_object_terms( $id, $equipment_ids, 'wprm_equipment', false );
		}

		// Recipe Ingredients.
		if ( isset( $recipe['ingredients'] ) ) {
			$ingredient_ids = array();
			$unit_ids = array();

			foreach ( $recipe['ingredients'] as $ingredient_group ) {
				foreach ( $ingredient_group['ingredients'] as $ingredient ) {
					if ( ! empty( $ingredient['id'] ) ) {
						$ingredient_ids[] = intval( $ingredient['id'] );
					}
					
					// Unit ID from regular ingredient.
					if ( isset( $ingredient['unit_id'] ) && $ingredient['unit_id'] ) {
						$unit_ids[] = intval( $ingredient['unit_id'] );
					}

					// Unit ID from converted ingredients.
					if ( isset( $ingredient['converted'] ) ) {
						foreach ( $ingredient['converted'] as $system => $conversion ) {
							if ( isset( $ingredient['converted'][ $system ]['unit_id'] ) && $ingredient['converted'][ $system ]['unit_id'] ) {
								$unit_ids[] = intval( $ingredient['converted'][ $system ]['unit_id'] );
							}
						}
					}
				}
			}
			$ingredient_ids = array_unique( $ingredient_ids );
			$unit_ids = array_unique( $unit_ids );

			$meta['wprm_ingredients'] = $recipe['ingredients'];
			wp_set_object_terms( $id, $ingredient_ids, 'wprm_ingredient', false );
			wp_set_object_terms( $id, $unit_ids, 'wprm_ingredient_unit', false );
		}

		// Rebuild video details after a save, retaining valid YouTube data while lookups are paused.
		$meta['wprm_video_metadata'] = '';
		if ( isset( $recipe['video_id'] ) )	{
			$meta['wprm_video_id'] = $recipe['video_id'];
		}
		if ( isset( $recipe['video_embed'] ) ) {
			$meta['wprm_video_embed'] = $recipe['video_embed'];
		}

		// Nutrition fields.
		if ( isset( $recipe['nutrition'] ) ) {
			foreach ( $recipe['nutrition'] as $nutrient => $value ) {
				$meta[ 'wprm_nutrition_' . $nutrient ] = $value;
			}
		}

		// Meta Fields.
		if ( isset( $recipe['type'] ) )							{ $meta['wprm_type'] = $recipe['type']; }
		if ( isset( $recipe['pin_image_id'] ) )					{ $meta['wprm_pin_image_id'] = $recipe['pin_image_id']; }
		if ( isset( $recipe['pin_image_repin_id'] ) )			{ $meta['wprm_pin_image_repin_id'] = $recipe['pin_image_repin_id']; }
		if ( isset( $recipe['author_display'] ) )				{ $meta['wprm_author_display'] = $recipe['author_display']; }
		if ( isset( $recipe['author_name'] ) )					{ $meta['wprm_author_name'] = $recipe['author_name']; }
		if ( isset( $recipe['author_link'] ) )					{ $meta['wprm_author_link'] = $recipe['author_link']; }
		if ( isset( $recipe['author_bio'] ) )					{ $meta['wprm_author_bio'] = $recipe['author_bio']; }
		if ( isset( $recipe['servings'] ) )						{ $meta['wprm_servings'] = $recipe['servings']; }
		if ( isset( $recipe['servings_unit'] ) )				{ $meta['wprm_servings_unit'] = $recipe['servings_unit']; }
		if ( isset( $recipe['servings_unit_plural'] ) )			{ $meta['wprm_servings_unit_plural'] = $recipe['servings_unit_plural']; }
		if ( isset( $recipe['servings_nutrition'] ) )			{ $meta['wprm_servings_nutrition'] = $recipe['servings_nutrition']; }
		if ( isset( $recipe['servings_advanced_enabled'] ) )	{ $meta['wprm_servings_advanced_enabled'] = $recipe['servings_advanced_enabled']; }
		if ( isset( $recipe['servings_advanced'] ) )			{ $meta['wprm_servings_advanced'] = $recipe['servings_advanced']; }
		if ( isset( $recipe['cost'] ) )							{ $meta['wprm_cost'] = $recipe['cost']; }
		if ( isset( $recipe['prep_time'] ) )					{ $meta['wprm_prep_time'] = $recipe['prep_time']; }
		if ( isset( $recipe['prep_time_zero'] ) )				{ $meta['wprm_prep_time_zero'] = $recipe['prep_time_zero']; }
		if ( isset( $recipe['cook_time'] ) )					{ $meta['wprm_cook_time'] = $recipe['cook_time']; }
		if ( isset( $recipe['cook_time_zero'] ) )				{ $meta['wprm_cook_time_zero'] = $recipe['cook_time_zero']; }
		if ( isset( $recipe['total_time'] ) )					{ $meta['wprm_total_time'] = $recipe['total_time']; }
		$meta = array_merge( $meta, self::get_custom_times_meta( $id, $recipe ) );
		if ( isset( $recipe['instructions'] ) )					{ $meta['wprm_instructions'] = $recipe['instructions']; }
		if ( isset( $recipe['notes'] ) )						{ $meta['wprm_notes'] = $recipe['notes']; }
		if ( isset( $recipe['ingredient_links_type'] ) )		{ $meta['wprm_ingredient_links_type'] = $recipe['ingredient_links_type']; }
		if ( isset( $recipe['unit_system'] ) )					{ $meta['wprm_unit_system'] = $recipe['unit_system']; }
		if ( isset( $recipe['checks_set_aside'] ) )				{ $meta['wprm_checks_set_aside'] = $recipe['checks_set_aside']; }
		if ( isset( $recipe['import_source'] ) ) 				{ $meta['wprm_import_source'] = $recipe['import_source']; }
		if ( isset( $recipe['import_backup'] ) ) 				{ $meta['wprm_import_backup'] = $recipe['import_backup']; }

		/**
		 * Filters the post meta a recipe save stores.
		 *
		 * The values are not slashed, like the recipe fields: the saver slashes all of them after this filter.
		 *
		 * @param array $meta   Meta values by key.
		 * @param int   $id     Post ID of the recipe.
		 * @param array $recipe Recipe fields that are being saved.
		 */
		$meta = apply_filters( 'wprm_recipe_save_meta', $meta, $id, $recipe );
		if ( '' === ( $meta['wprm_video_metadata'] ?? null ) && ! WPRM_YouTube::service() ) {
			$keep = WPRM_MetadataVideo::retained_youtube( $id, $meta );
			if ( $keep ) {
				$meta['wprm_video_metadata'] = $keep;
				$meta['wprm_video_metadata_youtube_fetched_at'] = get_post_meta( $id, 'wprm_video_metadata_youtube_fetched_at', true ) ?: get_post_meta( $id, 'wprm_video_metadata_updated', true );
				$meta['wprm_video_metadata_updated'] = 0;
			}
		}


		// Store version number.
		$meta['wprm_version'] = WPRM_Version::convert_to_number();

		// Save meta before updating the post, so the revision made by that update includes it.
		// Slashed, because WordPress removes one level of slashes while storing meta.
		$failed_meta = WPRM_Meta_Storage::update_many( $id, wp_slash( $meta ) );
		foreach ( $failed_meta as $key => $error ) {
			// Use the recipe field name, like ingredients for wprm_ingredients.
			self::$field_errors[ intval( $id ) ][ 'wprm_' === substr( $key, 0, 5 ) ? substr( $key, 5 ) : $key ] = $error;
		}

		// Post Fields.
		$post = array(
			'ID' => $id,
		);

		if ( isset( $recipe['name'] ) ) {
			$post['post_title'] = $recipe['name'];

			$post_name_prefix = 'public' === WPRM_Settings::get( 'post_type_structure' ) ? '' : 'wprm-';
			$post['post_name'] = $post_name_prefix . sanitize_title( $recipe['name'] );
		}

		if ( isset( $recipe['summary'] ) ) {
			$post['post_content'] = $recipe['summary'];
		}

		// Only for "public" recipe type or when manually setting author.
		if ( 'public' === WPRM_Settings::get( 'post_type_structure' ) || 'manual' === WPRM_Settings::get( 'recipe_use_author' ) ) {
			if ( isset( $recipe['post_author'] ) && $recipe['post_author'] ) {
				$post['post_author'] = $recipe['post_author'];
			}
		}

		// Only for "public" recipe type.
		if ( 'public' === WPRM_Settings::get( 'post_type_structure' ) ) {
			if ( isset( $recipe['slug'] ) && $recipe['slug'] ) {
				$post['post_name'] = $recipe['slug'];
			}

			// Status and date, shared with check_status_and_author().
			$post = array_merge( $post, self::post_status_and_date( $id, $recipe ) );

			if ( ! isset( $post['post_status'] ) ) {
				if ( isset( $recipe['name'] ) ) {
					// Don't use wprm- in front by default for "public" recipe type.
					$post['post_name'] = sanitize_title( $recipe['name'] );
				}
			}

			if ( isset( $recipe['post_password'] ) ) {
				$post['post_password'] = $recipe['post_password'];
			}
		}

		// Always update post to make sure revision gets made.
		// Slashed, because WordPress removes one level of slashes while storing post fields.
		WPRM_Recipe_Manager::invalidate_recipe( $id );
		$updated = wp_update_post( wp_slash( $post ), true );
		if ( ! $updated || is_wp_error( $updated ) ) {
			self::add_field_error( $id, 'post', is_wp_error( $updated ) ? $updated : new WP_Error( 'wprm_post_not_saved' ) );
		}

		// Keep translated taxonomy terms in sync with the recipe language.
		$term_language = $language_is_set && isset( $recipe['language'] ) ? $recipe['language'] : WPRM_Compatibility::get_language_for( $id );
		self::sync_recipe_term_languages( $id, $term_language );

		if ( ! $ignore_log ) {
			WPRM_Changelog::log( 'recipe_edited', $id, is_array( $log_data ) ? $log_data : array() );
		}

		// Update recipe SEO values afterwards.
		WPRM_Seo_Checker::update_seo_for( $id );

		// Remove cached Instacart data.
		delete_post_meta( $id, 'wprm_instacart_combinations' );

		return self::$field_errors[ intval( $id ) ];
	}

	/**
	 * Back up the stored value of fields a save replaces while it could not be read.
	 *
	 * Saving over a field that could not be read is a deliberate choice in the recipe modal,
	 * which leaves untouched unreadable fields out. The exact stored bytes are kept in
	 * _wprm_unreadable_<field>, so the old value can still be repaired by hand. When that
	 * backup fails, the field and its term relationships are not saved.
	 *
	 * @since	20.0.0
	 * @param	int   $id     Post ID of the recipe.
	 * @param	array $recipe Recipe fields to save.
	 * @return	array Recipe fields that can be saved.
	 */
	private static function backup_unreadable_fields( $id, $recipe ) {
		// Fields with recipe data keys are the ones a save writes. Legacy nutrition is never written.
		$fields = array_intersect( array_keys( array_filter( WPRM_Recipe::USER_ARRAY_FIELDS ) ), array_keys( $recipe ) );
		$post = $fields ? get_post( $id ) : false;

		if ( ! $post ) {
			return $recipe;
		}

		// Not the cached recipe, this must reflect what is stored right now.
		$current = new WPRM_Recipe( $post );

		foreach ( $fields as $field ) {
			if ( ! $current->has_unrecoverable_meta( $field ) ) {
				continue;
			}

			$backup = WPRM_Meta_Storage::backup( $id, 'wprm_' . $field, '_wprm_unreadable_' . $field );
			if ( is_wp_error( $backup ) ) {
				self::$field_errors[ intval( $id ) ][ $field ] = $backup;
				unset( $recipe[ $field ] );
			} elseif ( ! WPRM_Meta_Storage::delete_raw_rows( $id, 'wprm_' . $field ) ) {
				// Leave the field alone if removing the unreadable row failed, so core won't unserialize it.
				self::$field_errors[ intval( $id ) ][ $field ] = new WP_Error( 'wprm_meta_not_saved', __( 'This field could not be saved in the database.', 'wp-recipe-maker' ), array( 'key' => 'wprm_' . $field ) );
				unset( $recipe[ $field ] );
			}
		}

		return $recipe;
	}

	/**
	 * Get the custom times meta for a save.
	 *
	 * A list in custom_times replaces the stored one. Without it, the single custom time fields
	 * that older code saves change only the first custom time, see merge_first_custom_time().
	 * Either way the first entry is copied into those fields, for code that reads only them.
	 * A custom_times value that isn't a list of entries is ignored, so it never removes them.
	 *
	 * Code saving a complete recipe from before 20.0.0, like an older revision, adds the list
	 * first with WPRM_Recipe_Sanitizer::with_custom_times(), as its single fields hold them all.
	 *
	 * @since	20.0.0
	 * @param	int   $id     Recipe ID.
	 * @param	array $recipe Recipe fields to save.
	 * @return	array Meta to store, empty when the save doesn't touch the custom times.
	 */
	private static function get_custom_times_meta( $id, $recipe ) {
		if ( isset( $recipe['custom_times'] ) && WPRM_Recipe_Sanitizer::is_custom_times_list( $recipe['custom_times'] ) ) {
			$times = WPRM_Recipe_Sanitizer::sanitize_custom_times( $recipe['custom_times'] );
		} else {
			$fields = array_intersect_key( $recipe, array_flip( array( 'custom_time', 'custom_time_zero', 'custom_time_label' ) ) );

			if ( ! $fields ) {
				return array();
			}

			$post = get_post( $id );
			$stored = $post ? new WPRM_Recipe( $post ) : false;
			$times = WPRM_Recipe_Sanitizer::merge_first_custom_time( $stored ? $stored->custom_times() : array(), $fields );
		}

		$first = WPRM_Recipe_Sanitizer::first_custom_time_fields( $times );

		return array(
			'wprm_custom_times' => $times,
			'wprm_custom_time' => $first['custom_time'],
			'wprm_custom_time_zero' => $first['custom_time_zero'],
			'wprm_custom_time_label' => $first['custom_time_label'],
		);
	}

	/**
	 * Sync recipe taxonomy terms to translated terms for a specific language.
	 *
	 * Non-destructive: when no translated term exists, the original term remains assigned.
	 *
	 * @since	10.4.0
	 * @param	int          $recipe_id Recipe ID to sync terms for.
	 * @param	false|string $language  Language code to sync to.
	 */
	public static function sync_recipe_term_languages( $recipe_id, $language = false ) {
		$recipe_id = intval( $recipe_id );

		if ( ! $recipe_id ) {
			return;
		}

		if ( ! $language ) {
			$language = WPRM_Compatibility::get_language_for( $recipe_id );
		}

		if ( ! $language ) {
			return;
		}

		$taxonomies = WPRM_Taxonomies::get_taxonomies();

		foreach ( array_keys( $taxonomies ) as $taxonomy ) {
			if ( ! taxonomy_exists( $taxonomy ) ) {
				continue;
			}

			$term_ids = self::get_assigned_term_ids_from_database( $recipe_id, $taxonomy );

			if ( empty( $term_ids ) ) {
				continue;
			}

			$current_term_ids = $term_ids;
			$new_term_ids = array();
			$translated_term_replacements = array();

			foreach ( $term_ids as $term_id ) {
				$term_id = intval( $term_id );
				$translated_term_id = WPRM_Compatibility::get_translated_term_for_language( $term_id, $taxonomy, $language );

				if ( $translated_term_id && $translated_term_id !== $term_id ) {
					$new_term_ids[] = $translated_term_id;
					$translated_term_replacements[ $term_id ] = $translated_term_id;
				} else {
					$new_term_ids[] = $term_id;
				}
			}

			$new_term_ids = array_values( array_unique( $new_term_ids ) );
			sort( $current_term_ids );
			sort( $new_term_ids );

			if ( $current_term_ids !== $new_term_ids && ! empty( $translated_term_replacements ) ) {
				self::replace_term_relationships( $recipe_id, $taxonomy, $translated_term_replacements );
			}
		}
	}

	/**
	 * Get assigned term IDs directly from the database.
	 *
	 * @since	10.8.1
	 * @param	int    $recipe_id Recipe ID.
	 * @param	string $taxonomy  Taxonomy to inspect.
	 */
	private static function get_assigned_term_ids_from_database( $recipe_id, $taxonomy ) {
		global $wpdb;

		$query = $wpdb->prepare(
			"SELECT DISTINCT tt.term_id
			FROM {$wpdb->term_relationships} tr
			INNER JOIN {$wpdb->term_taxonomy} tt ON tr.term_taxonomy_id = tt.term_taxonomy_id
			WHERE tr.object_id = %d AND tt.taxonomy = %s
			ORDER BY tt.term_id ASC",
			$recipe_id,
			$taxonomy
		);

		$term_ids = $wpdb->get_col( $query );

		return is_array( $term_ids ) ? array_values( array_map( 'intval', $term_ids ) ) : array();
	}

	/**
	 * Replace term relationships without clearing unrelated assignments.
	 *
	 * This uses direct relationship updates because multilingual plugins can hide
	 * some term links from the standard replacement flow, which risks leaving old
	 * terms behind or wiping unrelated terms.
	 *
	 * @since	10.8.1
	 * @param	int    $recipe_id    Recipe ID.
	 * @param	string $taxonomy     Taxonomy to update.
	 * @param	array  $replacements Map of source term IDs to translated term IDs.
	 * @return	bool Whether the relationships were replaced successfully.
	 */
	public static function replace_term_relationships( $recipe_id, $taxonomy, $replacements ) {
		global $wpdb;

		if ( ! $recipe_id || ! $taxonomy || ! is_array( $replacements ) || empty( $replacements ) ) {
			return false;
		}

		$current_relationships = self::get_assigned_term_taxonomy_ids_from_database( $recipe_id, $taxonomy );
		if ( empty( $current_relationships ) ) {
			return false;
		}

		$translated_term_ids = array_values( array_unique( array_map( 'intval', $replacements ) ) );
		$translated_term_taxonomy_ids = self::get_term_taxonomy_ids_from_database( $translated_term_ids, $taxonomy );

		$term_taxonomy_ids_to_remove = array();
		$term_taxonomy_ids_to_add = array();

		foreach ( $replacements as $source_term_id => $translated_term_id ) {
			$source_term_id = intval( $source_term_id );
			$translated_term_id = intval( $translated_term_id );

			if ( $source_term_id === $translated_term_id ) {
				continue;
			}

			if ( ! isset( $current_relationships[ $source_term_id ] ) || ! isset( $translated_term_taxonomy_ids[ $translated_term_id ] ) ) {
				continue;
			}

			$term_taxonomy_ids_to_remove[] = intval( $current_relationships[ $source_term_id ] );
			$term_taxonomy_ids_to_add[] = intval( $translated_term_taxonomy_ids[ $translated_term_id ] );
		}

		$term_taxonomy_ids_to_remove = array_values( array_unique( array_filter( $term_taxonomy_ids_to_remove ) ) );
		$term_taxonomy_ids_to_add = array_values( array_unique( array_filter( $term_taxonomy_ids_to_add ) ) );

		if ( empty( $term_taxonomy_ids_to_remove ) && empty( $term_taxonomy_ids_to_add ) ) {
			return false;
		}

		// Add replacements before removing sources. If an insert fails, leaving the
		// original relationship intact is safer than desynchronizing recipe meta.
		if ( ! empty( $term_taxonomy_ids_to_add ) ) {
			foreach ( $term_taxonomy_ids_to_add as $term_taxonomy_id ) {
				$replaced = $wpdb->replace(
					$wpdb->term_relationships,
					array(
						'object_id'        => $recipe_id,
						'term_taxonomy_id' => $term_taxonomy_id,
					),
					array(
						'%d',
						'%d',
					)
				);

				if ( false === $replaced ) {
					return false;
				}
			}
		}

		if ( ! empty( $term_taxonomy_ids_to_remove ) ) {
			$delete_placeholders = implode( ', ', array_fill( 0, count( $term_taxonomy_ids_to_remove ), '%d' ) );
			$delete_arguments = array_merge(
				array( $recipe_id ),
				$term_taxonomy_ids_to_remove
			);

			$deleted = $wpdb->query(
				$wpdb->prepare(
					"DELETE FROM {$wpdb->term_relationships}
					WHERE object_id = %d AND term_taxonomy_id IN ({$delete_placeholders})",
					$delete_arguments
				)
			);

			if ( false === $deleted ) {
				return false;
			}
		}

		$affected_term_taxonomy_ids = array_values( array_unique( array_merge( $term_taxonomy_ids_to_remove, $term_taxonomy_ids_to_add ) ) );
		if ( ! empty( $affected_term_taxonomy_ids ) ) {
			wp_update_term_count( $affected_term_taxonomy_ids, $taxonomy );
		}

		clean_object_term_cache( $recipe_id, WPRM_POST_TYPE );

		return true;
	}

	/**
	 * Get assigned term taxonomy IDs directly from the database.
	 *
	 * @since	10.8.1
	 * @param	int    $recipe_id Recipe ID.
	 * @param	string $taxonomy  Taxonomy to inspect.
	 */
	private static function get_assigned_term_taxonomy_ids_from_database( $recipe_id, $taxonomy ) {
		global $wpdb;

		$query = $wpdb->prepare(
			"SELECT DISTINCT tt.term_id, tt.term_taxonomy_id
			FROM {$wpdb->term_relationships} tr
			INNER JOIN {$wpdb->term_taxonomy} tt ON tr.term_taxonomy_id = tt.term_taxonomy_id
			WHERE tr.object_id = %d AND tt.taxonomy = %s",
			$recipe_id,
			$taxonomy
		);

		$rows = $wpdb->get_results( $query );
		$relationships = array();

		if ( is_array( $rows ) ) {
			foreach ( $rows as $row ) {
				$relationships[ intval( $row->term_id ) ] = intval( $row->term_taxonomy_id );
			}
		}

		return $relationships;
	}

	/**
	 * Get term taxonomy IDs for specific term IDs directly from the database.
	 *
	 * @since	10.8.1
	 * @param	array  $term_ids  Term IDs to look up.
	 * @param	string $taxonomy  Taxonomy to inspect.
	 */
	private static function get_term_taxonomy_ids_from_database( $term_ids, $taxonomy ) {
		global $wpdb;

		$term_ids = array_values( array_unique( array_filter( array_map( 'intval', $term_ids ) ) ) );
		if ( empty( $term_ids ) || ! $taxonomy ) {
			return array();
		}

		$placeholders = implode( ', ', array_fill( 0, count( $term_ids ), '%d' ) );
		$arguments = array_merge( array( $taxonomy ), $term_ids );
		$query = $wpdb->prepare(
			"SELECT term_id, term_taxonomy_id
			FROM {$wpdb->term_taxonomy}
			WHERE taxonomy = %s AND term_id IN ({$placeholders})",
			$arguments
		);

		$rows = $wpdb->get_results( $query );
		$term_taxonomy_ids = array();

		if ( is_array( $rows ) ) {
			foreach ( $rows as $row ) {
				$term_taxonomy_ids[ intval( $row->term_id ) ] = intval( $row->term_taxonomy_id );
			}
		}

		return $term_taxonomy_ids;
	}

	/**
	 * Check if post being saved contains recipes we need to update.
	 *
	 * @since    1.0.0
	 * @param		 int    $id Post ID being saved.
	 * @param		 object $post Post being saved.
	 */
	public static function update_post( $id, $post ) {
		// Use parent post if we're currently updating a revision.
		$revision_parent = wp_is_post_revision( $post );
		if ( $revision_parent ) {
			$post = get_post( $revision_parent );
		}

		$recipe_ids = WPRM_Recipe_Manager::get_recipe_ids_from_post( $post->ID, true );
		$recipe_ids = false === $recipe_ids ? array() : $recipe_ids;
		$recipe_ids = array_map( 'intval', $recipe_ids );
		$recipe_ids = array_values( array_unique( $recipe_ids ) );

		// Make sure post itself is not included.
		if ( in_array( intval( $post->ID ), $recipe_ids, true ) ) {
			$recipe_ids = array_diff( $recipe_ids, array( intval( $post->ID ) ) );
		}

		// Only update recipes the user saving this post is allowed to edit.
		foreach ( $recipe_ids as $key => $recipe_id ) {
			if ( WPRM_POST_TYPE !== get_post_type( $recipe_id ) || ! current_user_can( 'edit_post', $recipe_id ) ) {
				unset( $recipe_ids[ $key ] );
			}
		}
		$recipe_ids = array_values( $recipe_ids );

		if ( count( $recipe_ids ) > 0 ) {
			$acting_user_id = get_current_user_id();

			// Immediately update when importing, otherwise do on next load to prevent issues with other plugins.
			if ( is_array( self::$held_syncs ) ) {
				// The caller syncs or queues these once the post is completely stored.
				$held = isset( self::$held_syncs[ $post->ID ] ) ? self::$held_syncs[ $post->ID ]['recipe_ids'] : array();
				self::$held_syncs[ $post->ID ] = array(
					'user_id'    => $acting_user_id,
					'recipe_ids' => array_values( array_unique( array_merge( $held, $recipe_ids ) ) ),
				);
			} elseif ( isset( $_POST['importer_uid'] ) || ( isset( $_POST['action'] ) && 'wprm_finding_parents' === $_POST['action'] ) ) { // Input var okay.
				self::sync_recipes_in_post_now( $post->ID, $recipe_ids, $acting_user_id );
			} else {
				self::queue_recipes_in_post( $post->ID, $recipe_ids, $acting_user_id );
			}
		}

		if ( WPRM_POST_TYPE === $post->post_type ) {
			// Maybe clear cache of parent post.
			$parent_post_id = get_post_meta( $id, 'wprm_parent_post_id', true );
			$parent_post_id = $parent_post_id ? intval( $parent_post_id ) : false;

			if ( $parent_post_id && $parent_post_id !== $post->ID ) {
				WPRM_Cache::clear( $parent_post_id, false );
			}
		}

		// Fix recipes that have this post as a parent post when they aren't actually inside anymore.
		$args = array(
			'post_type' => WPRM_POST_TYPE,
			'post_status' => 'any',
			'posts_per_page' => -1,
			'meta_query' => array(
				array(
					'key'     => 'wprm_parent_post_id',
					'compare' => '=',
					'value' => $id,
				),
			),
			'fields' => 'ids',
		);

		$query = new WP_Query( $args );
		
		if ( $query->have_posts() ) {
			$ids = $query->posts;

			$removed_recipe_ids = array();

			foreach ( $ids as $id ) {
				if ( ! in_array( intval( $id ), $recipe_ids, true ) && current_user_can( 'edit_post', $id ) ) {
					delete_post_meta( $id, 'wprm_parent_post_id' );
					$removed_recipe_ids[] = $id;
				}
			}

			// These recipes are no longer in a post, so they won't output metadata anymore.
			WPRM_Seo_Checker::update_seo_for_recipes( $removed_recipe_ids );
		}
	}

	/**
	 * Run a callback that saves posts without queueing their recipes for the parent sync.
	 * The recipes found in those posts are returned, so the caller can sync them with
	 * sync_recipes_in_post_now() once the posts are completely stored. The caller must pass
	 * every post it doesn't sync to queue_held_syncs(). When the callback throws, they're all queued.
	 *
	 * @since    20.0.0
	 * @param	 callable $callback Saves the posts.
	 * @return	 array The callback's result as 'result', and as 'recipes' arrays with 'user_id' and 'recipe_ids' by post ID.
	 */
	public static function hold_parent_sync( $callback ) {
		$outer = self::$held_syncs;
		self::$held_syncs = array();
		$done = false;

		try {
			$result = call_user_func( $callback );
			$done = true;
		} finally {
			$recipes = self::$held_syncs;
			self::$held_syncs = $outer;

			if ( ! $done ) {
				self::queue_held_syncs( $recipes );
			}
		}

		return array(
			'result'  => $result,
			'recipes' => $recipes,
		);
	}

	/**
	 * Queue held recipes for the parent sync, like saving their posts normally does.
	 *
	 * @since    20.0.0
	 * @param	 array $held Arrays with 'user_id' and 'recipe_ids' by post ID, from hold_parent_sync().
	 */
	public static function queue_held_syncs( $held ) {
		foreach ( (array) $held as $post_id => $sync ) {
			if ( ! empty( $sync['recipe_ids'] ) ) {
				self::queue_recipes_in_post( $post_id, $sync['recipe_ids'], $sync['user_id'] );
			}
		}
	}

	/**
	 * Update recipes with the data of the post they're in right away. Recipes that are
	 * being saved elsewhere are queued for the next admin load instead.
	 *
	 * @since    20.0.0
	 * @param	 int   $post_id        Post containing the recipes.
	 * @param	 array $recipe_ids     Recipes to update.
	 * @param	 int   $acting_user_id User that requested the update.
	 * @return	 array IDs of the recipes that were queued because they were being saved elsewhere.
	 */
	public static function sync_recipes_in_post_now( $post_id, $recipe_ids, $acting_user_id ) {
		$skipped_recipe_ids = self::update_recipes_in_post( $post_id, $recipe_ids, $acting_user_id );

		if ( $skipped_recipe_ids ) {
			self::queue_recipes_in_post( $post_id, $skipped_recipe_ids, $acting_user_id );
		}

		return $skipped_recipe_ids;
	}

	/**
	 * Queue recipes to get updated with the data of the post they're in on the next admin load.
	 *
	 * @since    20.0.0
	 * @param	 int   $post_id        Post containing the recipes.
	 * @param	 array $recipe_ids     Recipes to update.
	 * @param	 int   $acting_user_id User that requested the update.
	 */
	private static function queue_recipes_in_post( $post_id, $recipe_ids, $acting_user_id ) {
		$post_recipes_to_update = get_option( 'wprm_post_recipes_to_update', array() );
		$post_recipes_to_update[ $post_id ] = array(
			'user_id'    => $acting_user_id,
			'recipe_ids' => array_values( $recipe_ids ),
		);
		update_option( 'wprm_post_recipes_to_update', $post_recipes_to_update );
	}

	/**
	 * Check if post being saved contains recipes we need to update.
	 *
	 * @since    1.19.0
	 */
	public static function update_recipes_check() {
		if ( ! isset( $_POST['action'] ) ) {
			$post_recipes_to_update = get_option( 'wprm_post_recipes_to_update', array() );

			if ( ! empty( $post_recipes_to_update ) ) {
				$retry_later = array();

				$i = 0;
				while ( $i < 10 && ! empty( $post_recipes_to_update ) ) {
					// Get first post to update the recipes for.
					$update = reset( $post_recipes_to_update );
					$post_id = key( $post_recipes_to_update );

					// Entries without an acting user predate the authorization check and cannot be processed safely.
					if ( is_array( $update ) && isset( $update['user_id'], $update['recipe_ids'] ) && is_array( $update['recipe_ids'] ) ) {
						$skipped_recipe_ids = self::update_recipes_in_post( $post_id, $update['recipe_ids'], intval( $update['user_id'] ) );

						if ( $skipped_recipe_ids ) {
							$retry_later[ $post_id ] = array(
								'user_id'    => intval( $update['user_id'] ),
								'recipe_ids' => $skipped_recipe_ids,
							);
						}
					}

					// Update remaing post/recipes to update.
					unset( $post_recipes_to_update[ $post_id ] );
					$i++;
				}

				// Recipes that were being saved elsewhere get synced on a later load.
				foreach ( $retry_later as $post_id => $update ) {
					if ( ! isset( $post_recipes_to_update[ $post_id ] ) ) {
						$post_recipes_to_update[ $post_id ] = $update;
					}
				}

				update_option( 'wprm_post_recipes_to_update', $post_recipes_to_update );
			}
		}
	}

	/**
	 * Check if a post containing a recipe may sync its data to that recipe.
	 *
	 * Only a locked parent post can update its recipe. Without a lock, another post
	 * can only take over when its status does not rank lower than the current parent's.
	 * A parent that is a revision or a revision plugin's copy of a post never keeps the recipe.
	 *
	 * @since	10.9.0
	 * @param	int     $recipe_id Recipe that could get updated.
	 * @param	WP_Post $post      Post containing the recipe.
	 * @return	bool
	 */
	public static function post_can_sync_recipe( $recipe_id, $post ) {
		// A revision plugin's copy of a post never takes over, so two copies can't pass the recipe back and forth.
		if ( self::is_revision_copy( $post ) ) {
			return false;
		}

		$parent_id = intval( get_post_meta( $recipe_id, 'wprm_parent_post_id', true ) );

		if ( ! $parent_id || $parent_id === intval( $post->ID ) ) {
			return true;
		}

		// A deleted or trashed parent no longer owns the recipe.
		$parent_status = get_post_status( $parent_id );
		if ( ! $parent_status || 'trash' === $parent_status ) {
			return true;
		}

		// Neither does a revision, such as an approved PublishPress revision, or a revision plugin's copy of a post.
		if ( 'revision' === get_post_type( $parent_id ) || self::is_revision_copy( $parent_id ) ) {
			return true;
		}

		if ( WPRM_Settings::get( 'parent_post_autolock' ) ) {
			return false;
		}

		return self::post_status_rank( $post->post_status ) >= self::post_status_rank( $parent_status );
	}

	/**
	 * Check if a post is a copy that a revision plugin keeps of another post.
	 *
	 * These copies hold changes that are not approved or published yet, so they
	 * should never sync to, or become the parent post of, a recipe or list.
	 *
	 * @since	10.9.3
	 * @param	int|WP_Post $post Post to check.
	 * @return	bool
	 */
	public static function is_revision_copy( $post ) {
		$post = get_post( $post );

		if ( ! $post ) {
			return false;
		}

		$post_id = intval( $post->ID );

		// PublishPress Revisions stores its revisions as posts with one of these mime types and the base post ID in comment_count.
		if ( in_array( $post->post_mime_type, array( 'draft-revision', 'pending-revision', 'future-revision' ), true ) ) {
			$base_post_id = intval( get_post_meta( $post_id, '_rvy_base_post_id', true ) );
			$base_post_id = $base_post_id ? $base_post_id : intval( $post->comment_count );

			if ( $base_post_id && $base_post_id !== $post_id && get_post_status( $base_post_id ) ) {
				return true;
			}
		}

		// is_plugin_active() is only loaded in admin requests.
		if ( ! function_exists( 'is_plugin_active' ) ) {
			require_once ABSPATH . 'wp-admin/includes/plugin.php';
		}

		$copy_of_meta = array(
			'_post_revision_of' => 'revisionize/revisionize.php',
			'linked_post_id' => 'revision-manager-tmc/revision-manager-tmc.php',
			'_rvy_base_post_id' => 'revisionary/revisionary.php',
		);

		foreach ( $copy_of_meta as $meta_key => $plugin ) {
			$original_post_id = get_post_meta( $post_id, $meta_key, true );

			if ( $original_post_id && is_plugin_active( $plugin ) && get_post_status( $original_post_id ) && intval( $original_post_id ) !== $post_id ) {
				return true;
			}
		}

		// Yoast Duplicate Post Rewrite & Republish copies.
		if ( get_post_meta( $post_id, '_dp_is_rewrite_republish_copy', true ) && is_plugin_active( 'duplicate-post/duplicate-post.php' ) ) {
			return true;
		}

		return false;
	}

	/**
	 * Rank post statuses by how visible a recipe is when following them.
	 *
	 * @since	10.9.0
	 * @param	string $status Post status.
	 * @return	int
	 */
	private static function post_status_rank( $status ) {
		$ranks = array(
			'publish' => 4,
			'future' => 3,
			'private' => 2,
		);

		return isset( $ranks[ $status ] ) ? $ranks[ $status ] : 1;
	}

	/**
	 * Update recipes with post data.
	 *
	 * This changes recipe status, dates and author, so it holds the save lock of each
	 * recipe while updating it. Recipes that are being saved elsewhere are skipped and returned.
	 *
	 * @since    1.20.0
	 * @param	 mixed    $post_id       Post to use the data from.
	 * @param	 array    $recipe_ids    Recipes to update.
	 * @param	 int|null $acting_user_id User that requested the update. Defaults to the current user for direct calls.
	 * @return	 array IDs of the recipes that were skipped because they were being saved elsewhere.
	 */
	public static function update_recipes_in_post( $post_id, $recipe_ids, $acting_user_id = null ) {
		$post = get_post( $post_id );
		$acting_user_id = is_null( $acting_user_id ) ? get_current_user_id() : intval( $acting_user_id );
		$recipe_ids = array_values( array_unique( array_map( 'intval', (array) $recipe_ids ) ) );
		$skipped_recipe_ids = array();

		// Can happen when revision was scheduled and already removed.
		if ( ! $post ) {
			return $skipped_recipe_ids;
		}

		// Copies that revision plugins keep of a post never sync to its recipes.
		if ( self::is_revision_copy( $post ) ) {
			return $skipped_recipe_ids;
		}

		if ( 'trash' !== $post->post_status ) {
			$categories = get_the_terms( $post, 'category' );
			$cat_ids = ! $categories || is_wp_error( $categories ) ? array() : wp_list_pluck( $categories, 'term_id' );

			// Don't use pending for recipe as we use that for Recipe Submissions.
			$recipe_post_status = 'pending' === $post->post_status ? 'draft' : $post->post_status;

			// Prevent recipes from taking over custom post statusses (and being excluded from the manage page).
			$allowed_post_statusses = array( 'publish', 'future', 'draft', 'private' );
			
			if ( ! in_array( $recipe_post_status, $allowed_post_statusses ) ) {
				$recipe_post_status = 'draft';
			}

			// Get language for this post.
			$parent_language = WPRM_Compatibility::get_language_for( $post_id );
			$parent_is_wpml_translation = WPRM_Compatibility::is_wpml_translation_post( $post_id );

			// The saving user authorizes reassignment; the credited writer need not be able to edit the recipe.
			$recipe_post_type = get_post_type_object( WPRM_POST_TYPE );
			$can_take_over_author = 'parent' === WPRM_Settings::get( 'recipe_use_author' )
				&& get_userdata( $post->post_author )
				&& $recipe_post_type
				&& user_can( $acting_user_id, $recipe_post_type->cap->edit_others_posts );

			// Update recipes.
			foreach ( $recipe_ids as $recipe_id ) {
				// Prevent infinite loop.
				if ( $recipe_id === intval( $post_id ) ) {
					continue;
				}

				// Don't hold up the page load for long, skipped recipes are synced again later.
				if ( is_wp_error( self::lock_recipe( $recipe_id, 1 ) ) ) {
					$skipped_recipe_ids[] = $recipe_id;
					continue;
				}

				try {
					self::sync_recipe_with_post( $recipe_id, $post, $acting_user_id, $recipe_post_status, $parent_language, $parent_is_wpml_translation, $can_take_over_author, $cat_ids );
				} finally {
					self::unlock_recipe( $recipe_id );
				}
			}
		} else {
			// Parent got deleted, set as draft and remove parent post relation.
			foreach ( $recipe_ids as $recipe_id ) {
				if ( is_wp_error( self::lock_recipe( $recipe_id, 1 ) ) ) {
					$skipped_recipe_ids[] = $recipe_id;
					continue;
				}

				try {
					if ( ! self::user_can_edit_recipe( $acting_user_id, $recipe_id ) ) {
						continue;
					}

					$current_parent_id = intval( get_post_meta( $recipe_id, 'wprm_parent_post_id', true ) );

					if ( $current_parent_id && intval( $post_id ) !== $current_parent_id ) {
						continue;
					}

					$recipe = array(
						'ID'          => $recipe_id,
						'post_status' => 'draft',
					);
					wp_update_post( $recipe );

					delete_post_meta( $recipe_id, 'wprm_parent_post_id' );
				} finally {
					self::unlock_recipe( $recipe_id );
				}
			}
		}

		// The parent post and its status affect whether metadata gets output.
		WPRM_Seo_Checker::update_seo_for_recipes( array_diff( $recipe_ids, $skipped_recipe_ids ) );

		// Nothing is left to finish for this post. Skipped recipes are queued, and the queue removes it later.
		if ( ! $skipped_recipe_ids && get_post_meta( $post_id, self::PARENT_SYNC_META_KEY, true ) ) {
			delete_post_meta( $post_id, self::PARENT_SYNC_META_KEY );
		}

		return $skipped_recipe_ids;
	}

	/**
	 * Update a recipe with the data of a post it's in, while holding its save lock.
	 *
	 * @since    20.0.0
	 * @param	 int          $recipe_id                  Recipe to update.
	 * @param	 WP_Post      $post                       Post to use the data from.
	 * @param	 int          $acting_user_id             User that requested the update.
	 * @param	 string       $recipe_post_status         Status the recipe gets.
	 * @param	 false|string $parent_language            Language of the post.
	 * @param	 bool         $parent_is_wpml_translation Whether the post is a WPML translation.
	 * @param	 bool         $can_take_over_author       Whether the recipe can get the post author.
	 * @param	 array        $cat_ids                    Categories of the post.
	 */
	private static function sync_recipe_with_post( $recipe_id, $post, $acting_user_id, $recipe_post_status, $parent_language, $parent_is_wpml_translation, $can_take_over_author, $cat_ids ) {
		$post_id = $post->ID;

		// Check the permissions of the user that originally requested this update.
		if ( ! self::user_can_edit_recipe( $acting_user_id, $recipe_id ) ) {
			return;
		}

		// Reusing a recipe in another post must not overwrite its parent's data.
		if ( ! self::post_can_sync_recipe( $recipe_id, $post ) ) {
			return;
		}

		if ( $parent_is_wpml_translation && $parent_language ) {
			$recipe_language = WPRM_Compatibility::get_language_for( $recipe_id );

			// A WPML translated post can contain the original/shared recipe shortcode.
			if ( $recipe_language && $recipe_language !== $parent_language ) {
				return;
			}
		}

		$recipe = array(
			'ID'          	=> $recipe_id,
			'post_status' 	=> $recipe_post_status,
			'post_date' 	=> $post->post_date,
			'post_date_gmt' => $post->post_date_gmt,
			'post_modified' => $post->post_modified,
			'edit_date'		=> true, // Required when going from draft to future.
		);

		if ( $can_take_over_author && intval( $post->post_author ) !== intval( get_post_field( 'post_author', $recipe_id ) ) ) {
			$recipe['post_author'] = $post->post_author;
		}

		wp_update_post( $recipe );

		// Locked parents were already skipped above, so this post becomes the parent.
		update_post_meta( $recipe_id, 'wprm_parent_post_id', $post_id );

		// Make sure recipe language matches parent language, unless manually setting the language for public post type.
		if ( 'public' !== WPRM_Settings::get( 'post_type_structure' ) ) {
			if ( false !== $parent_language ) {
				WPRM_Compatibility::set_language_for( $recipe_id, $parent_language );
				self::sync_recipe_term_languages( $recipe_id, $parent_language );
			}
		}

		// Optionally associate categories with recipes.
		if ( is_object_in_taxonomy( WPRM_POST_TYPE, 'category' ) ) {
			wp_set_post_categories( $recipe_id, $cat_ids );
		}
	}

	/**
	 * Check if a user is allowed to edit a recipe.
	 *
	 * @since    10.8.1
	 * @param	 int $user_id   User to check.
	 * @param	 int $recipe_id Recipe to check.
	 */
	private static function user_can_edit_recipe( $user_id, $recipe_id ) {
		$user_id = intval( $user_id );
		$recipe_id = intval( $recipe_id );

		return $user_id && WPRM_POST_TYPE === get_post_type( $recipe_id ) && user_can( $user_id, 'edit_post', $recipe_id );
	}

	/**
	 * Prevent post type switcher bug from changing our recipe's post type.
	 *
	 * @since    1.4.0
	 * @param		 array $data    Data that might have been modified by Post Type Switcher.
	 * @param	   array $postarr Unmodified post data.
	 */
	public static function post_type_switcher_fix( $data, $postarr ) {
		if ( WPRM_POST_TYPE === $postarr['post_type'] ) {
			$data['post_type'] = WPRM_POST_TYPE;
		}
		return $data;
	}
}

WPRM_Recipe_Saver::init();
