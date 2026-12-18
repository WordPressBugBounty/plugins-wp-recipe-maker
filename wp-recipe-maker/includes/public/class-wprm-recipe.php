<?php
/**
 * Represents a recipe.
 *
 * @link       https://bootstrapped.ventures
 * @since      1.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Represents a recipe.
 *
 * @since      1.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Recipe {

	/**
	 * WP_Post object associated with this recipe post type.
	 *
	 * @since    1.0.0
	 * @access   private
	 * @var      object    $post    WP_Post object of this recipe post type.
	 */
	private $post;

	/**
	 * Metadata associated with this recipe post type.
	 *
	 * @since    1.0.0
	 * @access   private
	 * @var      array    $meta    Recipe metadata.
	 */
	private $meta = false;

	/**
	 * Cached parsed recipe field values.
	 *
	 * @since    10.2.0
	 * @access   private
	 * @var      array    $parsed_fields Parsed recipe field values.
	 */
	private $parsed_fields = array();

	/**
	 * Array meta values read with WPRM_Meta_Storage::read_array(), by meta key.
	 *
	 * @since    20.0.0
	 * @access   private
	 * @var      array    $parsed_meta Parsed array meta values.
	 */
	private $parsed_meta = array();

	/**
	 * Fields whose stored value could not be read, as field => reason.
	 *
	 * @since    20.0.0
	 * @access   private
	 * @var      array    $meta_issues Unreadable fields.
	 */
	private $meta_issues = array();

	/**
	 * Array fields people author, by field name. Their meta key is wprm_ followed by the field.
	 * Unreadable values of these are reported and protected from accidental overwrites.
	 * Each lists the keys get_data() uses for the field.
	 *
	 * @since    20.0.0
	 * @var      array
	 */
	const USER_ARRAY_FIELDS = array(
		'ingredients' => array( 'ingredients', 'ingredients_flat' ),
		'instructions' => array( 'instructions', 'instructions_flat' ),
		'equipment' => array( 'equipment' ),
		'servings_advanced' => array( 'servings_advanced' ),
		'checks_set_aside' => array( 'checks_set_aside' ),
		'submission_user' => array(),
		'nutrition' => array(),
	);

	/**
	 * Get new recipe object from associated post.
	 *
	 * @since    1.0.0
	 * @param		 object $post WP_Post object for this recipe post type.
	 */
	public function __construct( $post ) {
		$this->post = $post;
	}

	/**
	 * Get recipe data.
	 *
	 * With $fields, the fields that take time to build (MANAGE_FIELD_GROUPS) are only built
	 * when one of their keys is asked for. The Manage table asks for what its shown columns use.
	 *
	 * @since    1.0.0
	 * @param    string     $context Data context.
	 * @param    array|null $fields  Top-level keys that are needed, or null for every field.
	 */
	public function get_data( $context = 'default', $fields = null ) {
		$recipe = array();
		$want = function( $key ) use ( $fields ) {
			return null === $fields || in_array( $key, $fields, true );
		};

		// Technical Fields.
		$recipe['id'] = $this->id();

		// Post Type.
		$recipe['slug'] = $this->slug();
		$recipe['post_status'] = $this->post_status();
		$recipe['date'] = $this->date();
		$recipe['date_formatted'] = $this->date_formatted();
		$recipe['post_password'] = $this->post_password();
		$recipe['post_author'] = $this->post_author();
		$recipe['language'] = $this->language();

		// Recipe Details.
		$recipe['type'] = $this->type();
		$recipe['image_id'] = $this->image_id();
		$recipe['image_url'] = $this->image_url( array( 150, 999 ) );
		$recipe['pin_image_id'] = $this->pin_image_id( true );
		$recipe['pin_image_url'] = $this->pin_image_url( array( 150, 999 ) );
		$recipe['pin_image_repin_id'] = $this->pin_image_repin_id();
		$recipe['name'] = $this->name();
		if ( $want( 'summary' ) ) {
			$recipe['summary'] = str_ireplace( '<br>', '<br/>', $this->summary() ); // Otherwise new editor detects change.
		}

		$recipe['author_display'] = $this->author_display( true );
		$recipe['author_name'] = $this->custom_author_name();
		$recipe['author_link'] = $this->custom_author_link();
		$recipe['author_bio'] = $this->custom_author_bio();
		$recipe['cost'] = $this->cost();
		$recipe['servings'] = $this->servings();
		$recipe['servings_unit'] = $this->servings_unit();
		$recipe['servings_unit_plural'] = $this->servings_unit_plural();
		$recipe['servings_nutrition'] = $this->servings_nutrition();
		$recipe['servings_advanced_enabled'] = $this->servings_advanced_enabled();
		$recipe['servings_advanced'] = $this->servings_advanced();
		$recipe['prep_time'] = $this->prep_time();
		$recipe['prep_time_zero'] = $this->prep_time_zero();
		$recipe['cook_time'] = $this->cook_time();
		$recipe['cook_time_zero'] = $this->cook_time_zero();
		$recipe['total_time'] = $this->total_time();
		$recipe['custom_time'] = $this->custom_time();
		$recipe['custom_time_zero'] = $this->custom_time_zero();
		$recipe['custom_time_label'] = $this->custom_time_label();
		$recipe['custom_times'] = $this->custom_times();

		if ( $want( 'tags' ) ) {
			$recipe['tags'] = array();
			$taxonomies = WPRM_Taxonomies::get_taxonomies();
			foreach ( $taxonomies as $taxonomy => $options ) {
				$key = substr( $taxonomy, 5 ); // Get rid of wprm_.
				$recipe['tags'][ $key ] = $this->tags( $key );
			}
		}

		if ( $want( 'equipment' ) ) {
			$recipe['equipment'] = $this->equipment();
		}

		// Ingredients & Instructions.
		if ( $want( 'ingredients' ) ) {
			$recipe['ingredients'] = $this->ingredients();
		}
		if ( $want( 'instructions' ) ) {
			$recipe['instructions'] = $this->instructions();
		}

		// The editor's flat lists, never a column.
		if ( null === $fields ) {
			$recipe['ingredients_flat'] = $this->ingredients_flat();
			$recipe['instructions_flat'] = $this->instructions_flat();
		}

		// Recipe Notes.
		$recipe['video_id'] = $this->video_id();
		if ( $want( 'video_embed' ) ) {
			$recipe['video_embed'] = $this->video_embed();
		}
		$recipe['video_thumb_url'] = $this->video_thumb_url();
		if ( $want( 'notes' ) ) {
			$recipe['notes'] = $this->notes();
		}

		// Recipe Nutrition.
		if ( $want( 'nutrition' ) ) {
			$recipe['nutrition'] = $this->nutrition();
		}

		// Custom Fields.
		if ( $want( 'custom_fields' ) ) {
			$recipe['custom_fields'] = $this->custom_fields();
		}

		// Other fields.
		$recipe['ingredient_links_type'] = $this->ingredient_links_type();
		$recipe['unit_system'] = $this->unit_system( true );
		$recipe['checks_set_aside'] = $this->checks_set_aside();

		if ( 'api' === $context ) {
			$recipe = $this->add_ingredient_unit_forms( $recipe );
			$recipe['rating'] = WPRM_Rating::get_ratings_summary_for( $this->id() );
			$recipe['parent_post_id'] = $this->parent_post_id();
			// Anybody who reads the recipe gets this data, the post it is in is for who may read that post.
			$recipe['parent_post'] = WPRM_Recipe_Manager::current_user_can_read_post( $this->parent_post_id() ) ? $this->parent_post_details() : null;

			// Lets the recipe modal notice changes made elsewhere after it loaded the recipe.
			$recipe['version'] = WPRM_Ability_Recipe_Projection::version( $this );
		} elseif ( 'export' === $context ) {
			$recipe['image_url'] = $this->image_url( 'full' );
			$recipe['pin_image_url'] = $this->pin_image_url( 'full' );
		} elseif ( 'manage' === $context ) {
			$recipe['editable'] = current_user_can( 'edit_post', $this->id() );
			$recipe['password_protected'] = 'public' === WPRM_Settings::get( 'post_type_structure' ) && '' !== $this->post_password();

			// Only who can edit a recipe gets its password, as in WPRM_Api_Recipe.
			if ( ! $recipe['editable'] ) {
				$recipe['post_password'] = '';
			}

			// The post this recipe is in, as far as the current user may read it.
			$parent = WPRM_Recipe_Manager::get_parent_post_manage_data( $this->parent_post_id() );
			$parent_hidden = $parent['parent_post_hidden'];

			// The stored SEO messages name that post.
			if ( $want( 'seo' ) ) {
				$recipe['seo'] = $parent_hidden ? WPRM_Seo_Checker::get_seo_without_parent_title( $this ) : $this->seo();
				$recipe['seo_test_url'] = WPRM_Seo_Checker::get_test_url( $this );
			}
			$recipe['seo_priority'] = $this->seo_priority();

			// Comment and user ratings are queried per recipe.
			if ( $want( 'rating' ) ) {
				$recipe['rating'] = WPRM_Rating::get_ratings_summary_for( $this->id() );
			}
			$recipe['rating_count'] = intval( get_post_meta( $this->id(), 'wprm_rating_count', true ) );

			if ( $want( 'image_dimensions' ) ) {
				$recipe['image_dimensions'] = $this->image_dimensions();
			}

			if ( $parent_hidden ) {
				// The recipe links to that post, unless recipes have their own URL (WPRM_Post_Type::recipe_permalink()).
				$own_permalink = 'public' === WPRM_Settings::get( 'post_type_structure' ) && 'recipe' === WPRM_Settings::get( 'post_type_permalink_priority' );
				$recipe['permalink'] = $own_permalink ? get_permalink( $this->id() ) : '';
			} else {
				$recipe['permalink'] = $this->permalink( true );
			}

			// Parent Post.
			$recipe['parent_post_id'] = $this->parent_post_id();
			$recipe['parent_post'] = $parent['parent_post'];
			$recipe['parent_post_url'] = $parent['parent_post_url'];
			$recipe['parent_post_edit_url'] = $parent['parent_post_edit_url'];
			$recipe['parent_post_hidden'] = $parent_hidden;
			$recipe['parent_post_language'] = $parent_hidden ? false : $this->parent_post_language();

			// Authors.
			$recipe['author'] = $this->author();
			$recipe['post_author_name'] = $this->post_author_name();
			$recipe['post_author_link'] = $this->post_author() ? get_edit_user_link( $this->post_author() ) : '';
	
			// Video.
			$recipe['video_url'] = $this->video_url();
	
			// Unit Conversion.
			$recipe['unit_conversion'] = __( 'n/a', 'wp-recipe-maker' );
			
			// Submission Author.
			$recipe['submission_author'] = $this->submission_author();
			if ( $recipe['submission_author'] && isset( $recipe['submission_author']['id'] ) && $recipe['submission_author']['id'] ) {
				$recipe['submission_author_user_link'] = get_edit_user_link( $recipe['submission_author']['id'] );
	
				$userdata = get_userdata( $recipe['submission_author']['id'] );
				if ( $userdata ) {
					$recipe['submission_author_user_name'] = $userdata->display_name;	
				}
			}
		}

		return apply_filters( 'wprm_recipe_data', $recipe, $this, $context );
	}

	/**
	 * Add singular and plural ingredient forms to recipe data used by the editor.
	 *
	 * @since	10.7.2
	 * @param	array $recipe Recipe data.
	 */
	private function add_ingredient_unit_forms( $recipe ) {
		$add_forms = function( $ingredient ) {
			if ( ! is_array( $ingredient ) ) {
				return $ingredient;
			}

			// Ingredient names need the same explicit form data as units so editor
			// previews can use the configured taxonomy mapping without guessing.
			if ( ! empty( $ingredient['id'] ) ) {
				static $name_forms = array();
				$ingredient_id = intval( $ingredient['id'] );

				if ( ! isset( $name_forms[ $ingredient_id ] ) ) {
					$ingredient_term = get_term( $ingredient_id, 'wprm_ingredient' );
					$ingredient_plural = get_term_meta( $ingredient_id, 'wprm_ingredient_plural', true );

					$name_forms[ $ingredient_id ] = $ingredient_term && ! is_wp_error( $ingredient_term ) && $ingredient_plural
						? array(
							'singular' => $ingredient_term->name,
							'plural' => $ingredient_plural,
						)
						: false;
				}

				if ( $name_forms[ $ingredient_id ] ) {
					$ingredient['name_singular'] = $name_forms[ $ingredient_id ]['singular'];
					$ingredient['name_plural'] = $name_forms[ $ingredient_id ]['plural'];
				}
			}

			$add_unit_forms = function( $values ) {
				if ( ! is_array( $values ) ) {
					return $values;
				}

				$forms = WPRM_Recipe_Parser::get_ingredient_unit_forms_for_term(
					isset( $values['unit'] ) ? $values['unit'] : '',
					isset( $values['unit_id'] ) ? intval( $values['unit_id'] ) : 0
				);

				if ( $forms ) {
					$values['unit_singular'] = $forms['singular'];
					$values['unit_plural'] = $forms['plural'];
				}

				return $values;
			};

			$ingredient = $add_unit_forms( $ingredient );

			if ( isset( $ingredient['converted'] ) && is_array( $ingredient['converted'] ) ) {
				foreach ( $ingredient['converted'] as $system => $converted ) {
					$ingredient['converted'][ $system ] = $add_unit_forms( $converted );
				}
			}

			return $ingredient;
		};

		if ( isset( $recipe['ingredients'] ) && is_array( $recipe['ingredients'] ) ) {
			foreach ( $recipe['ingredients'] as $group_index => $group ) {
				if ( ! isset( $group['ingredients'] ) || ! is_array( $group['ingredients'] ) ) {
					continue;
				}

				foreach ( $group['ingredients'] as $ingredient_index => $ingredient ) {
					$recipe['ingredients'][ $group_index ]['ingredients'][ $ingredient_index ] = $add_forms( $ingredient );
				}
			}
		}

		if ( isset( $recipe['ingredients_flat'] ) && is_array( $recipe['ingredients_flat'] ) ) {
			foreach ( $recipe['ingredients_flat'] as $index => $ingredient ) {
				if ( isset( $ingredient['type'] ) && 'ingredient' === $ingredient['type'] ) {
					$recipe['ingredients_flat'][ $index ] = $add_forms( $ingredient );
				}
			}
		}

		return $recipe;
	}

	/**
	 * Get recipe data for the manage page.
	 * Function still exists for backwards compatibility. The regular get_data( 'manage' ) function should be used instead.
	 *
	 * @since    4.1.0
	 */
	public function get_data_manage() {
		$recipe = $this->get_data( 'manage' );
		return apply_filters( 'wprm_recipe_manage_data', $recipe, $this, 'full' );
	}

	/**
	 * Get recipe data for the built-in manage table.
	 *
	 * The grouped ingredient and instruction fields are used by the table. Their
	 * flattened editor equivalents are intentionally removed after the legacy
	 * manage-data filter runs, avoiding duplicate response serialization without
	 * changing the data shape received by existing filter callbacks.
	 *
	 * With $fields, the large fields no column of the table shows are left out too, so a table
	 * with a few columns doesn't send every ingredient and instruction.
	 *
	 * @since    10.8.2
	 * @param    array|null $fields Top-level keys the shown columns use, or null for every field.
	 */
	public function get_data_manage_table( $fields = null ) {
		$fields = is_array( $fields ) ? self::manage_table_fields( $fields ) : null;
		$requested = $fields;

		// Only build fewer fields when every callback on wprm_recipe_manage_data can take that,
		// and nothing is on wprm_recipe_manage_table_data, which has always had every field.
		// The response leaves out what wasn't asked for either way.
		if ( null !== $fields && ( has_filter( 'wprm_recipe_manage_table_data' ) || ! self::manage_data_callbacks_take_fields() ) ) {
			$fields = null;
		}

		// Build the preview after extensions have supplied their instruction groups.
		$preview = null === $requested || in_array( 'instruction_preview', $requested, true );
		if ( $preview && null !== $fields ) {
			$fields[] = 'instructions';
		}
		$recipe = $this->get_data( 'manage', $fields );

		/**
		 * Recipe data for the Manage page.
		 *
		 * For the Manage table ('table'), $fields lists the top-level keys its shown columns use,
		 * and only those of the large fields (summary, ingredients, instructions, notes, nutrition,
		 * tags, ...) are in $recipe. Null means every key is there, as before 20.0.0.
		 *
		 * A callback declares that it handles such a list by asking for the 4th argument
		 * (add_filter( 'wprm_recipe_manage_data', $callback, 10, 4 )). As long as any callback
		 * on this filter asks for fewer, every request builds the full data and passes null.
		 *
		 * @since 4.1.0
		 * @since 20.0.0 $fields.
		 * @param array       $recipe  Recipe data.
		 * @param WPRM_Recipe $object  Recipe.
		 * @param string      $context 'table' or 'full'.
		 * @param array|null  $fields  Keys asked for, or null for every key.
		 */
		$recipe = apply_filters( 'wprm_recipe_manage_data', $recipe, $this, 'table', $fields );

		unset( $recipe['ingredients_flat'], $recipe['instructions_flat'] );

		// Its callbacks get what they got before 20.0.0: every field but the flat lists.
		$recipe = apply_filters( 'wprm_recipe_manage_table_data', $recipe, $this );

		if ( $preview && isset( $recipe['instructions'] ) && is_array( $recipe['instructions'] ) ) {
			$recipe['instruction_preview'] = WPRM_Manage_Instructions::preview( $recipe['instructions'], $this );
		}

		if ( is_array( $requested ) && is_array( $recipe ) ) {
			foreach ( self::manage_table_large_fields() as $field ) {
				if ( ! in_array( $field, $requested, true ) ) {
					unset( $recipe[ $field ] );
				}
			}
		}

		return $recipe;
	}

	/**
	 * Whether every callback on wprm_recipe_manage_data asks for its 4th argument ($fields), so
	 * it can be given only the fields the table asks for (see get_data_manage_table()).
	 *
	 * @since    20.0.0
	 */
	public static function manage_data_callbacks_take_fields() {
		global $wp_filter;

		if ( empty( $wp_filter['wprm_recipe_manage_data'] ) || ! is_object( $wp_filter['wprm_recipe_manage_data'] ) ) {
			return true;
		}

		foreach ( $wp_filter['wprm_recipe_manage_data']->callbacks as $callbacks ) {
			foreach ( $callbacks as $callback ) {
				if ( intval( $callback['accepted_args'] ) < 4 ) {
					return false;
				}
			}
		}

		return true;
	}

	/**
	 * The fields the Manage table asks for, with the keys that go with them: the Checks column
	 * reads seo and seo_test_url, for example.
	 *
	 * @since    20.0.0
	 * @param    array $fields Top-level keys the shown columns use.
	 */
	public static function manage_table_fields( $fields ) {
		$fields = array_values( array_filter( $fields, 'is_string' ) );

		if ( in_array( 'seo', $fields, true ) ) {
			$fields[] = 'seo_test_url';
		}

		return array_values( array_unique( $fields ) );
	}

	/**
	 * Fields of the Manage table data that can be large, left out when no shown column uses them.
	 *
	 * @since    20.0.0
	 */
	public static function manage_table_large_fields() {
		return apply_filters( 'wprm_recipe_manage_table_large_fields', array(
			'summary',
			'tags',
			'equipment',
			'ingredients',
			'instructions',
			'video_embed',
			'notes',
			'nutrition',
			'custom_fields',
			'unit_conversion',
			'seo',
			'seo_test_url',
			'rating',
			'image_dimensions',
		) );
	}

	/**
	 * Get recipe data for the frontend.
	 *
	 * @since	8.10.0
	 */
	public function get_data_frontend() {
		$recipe = array();

		$recipe['type'] = $this->type();
		$recipe['name'] = $this->name();
		$recipe['slug'] = $this->slug();
		$recipe['image_url'] = $this->image_url( 'full' );
		$recipe['rating'] = $this->rating();

		// Basic ingredients data.
		$ingredients = $this->ingredients_flat();
		$ingredients_only = array();
		foreach ( $ingredients as $index => $ingredient ) {
			if ( 'ingredient' === $ingredient['type'] ) {
				$ingredients_only[] = $ingredients[ $index ];
			}
		}
		$recipe['ingredients'] = $ingredients_only;

		// Servings related data.
		$recipe['originalServings'] = $this->servings();
		
		$parsed_servings = WPRM_Recipe_Parser::parse_quantity( $this->servings() );
		$recipe['originalServingsParsed'] = is_numeric( $parsed_servings ) && 0 < $parsed_servings ? $parsed_servings : 1;
		$recipe['nutritionServings'] = $this->servings_nutrition();

		$recipe['currentServings'] = $recipe['originalServings'];
		$recipe['currentServingsParsed'] = $recipe['originalServingsParsed'];
		$recipe['currentServingsFormatted'] = $recipe['originalServings'];
		$recipe['currentServingsMultiplier'] = 1;

		// No Unit Conversion in free plugin.
		$recipe['originalSystem'] = 1;
		$recipe['currentSystem'] = 1;

		return apply_filters( 'wprm_recipe_frontend_data', $recipe, $this );
	}

	/**
	 * Get metadata value.
	 *
	 * @since    1.0.0
	 * @param		 mixed $field		Metadata field to retrieve.
	 * @param		 mixed $default	Default to return if metadata is not set.
	 */
	public function meta( $field, $default ) {
		if ( ! $this->meta ) {
			$this->meta = get_post_custom( $this->id() );
		}

		if ( isset( $this->meta[ $field ] ) ) {
			$value = $this->meta[ $field ][0];

			// Characters the database could not store are saved as entities, see WPRM_Meta_Storage.
			if ( is_string( $value ) && false !== strpos( $value, '&#' ) && ! WPRM_Meta_Storage::is_raw_key( $field ) ) {
				if ( is_serialized( $value ) ) {
					$unserialized = self::unserialize( $value );
					// A serialized string inside is left alone, decoding it would break its lengths. See meta_array().
					$value = is_array( $unserialized ) ? WPRM_Meta_Storage::decode( $unserialized ) : $value;
				} else {
					$value = WPRM_Meta_Storage::decode( $value );
				}
				$this->meta[ $field ][0] = $value;
			}

			return $value;
		}

		return $default;
	}

	/**
	 * Try to unserialize as best as possible.
	 *
	 * @since    1.22.0
	 * @param	 mixed $maybe_serialized Potentially serialized data.
	 */
	public function unserialize( $maybe_serialized ) {
		if ( ! is_serialized( $maybe_serialized ) ) {
			return $maybe_serialized;
		}

		// Never instantiate objects from stored values.
		$unserialized = @unserialize( trim( $maybe_serialized ), array( 'allowed_classes' => false ) );

		if ( false === $unserialized ) {
			$maybe_serialized = preg_replace('/\s+/', ' ', $maybe_serialized );
			$unserialized = @unserialize( preg_replace_callback( '!s:(\d+):"(.*?)";!', array( $this, 'regex_replace_serialize' ), $maybe_serialized ), array( 'allowed_classes' => false ) );
		}

		return $unserialized;
	}

	/**
	 * Get an array meta value, read from its raw stored row with WPRM_Meta_Storage::read_array().
	 *
	 * Parsed once per recipe object. Extra serialization layers are recovered, values that
	 * cannot be read return an empty array and, for fields people author, show up in meta_issues().
	 *
	 * @since    20.0.0
	 * @param    string $meta_key Meta key, like wprm_ingredients.
	 * @param    string $field    Field for the shape check, like ingredients. See WPRM_Meta_Storage::read_array().
	 * @param    array  $args     Optional. See WPRM_Meta_Storage::read_array().
	 * @return   array
	 */
	public function meta_array( $meta_key, $field, $args = array() ) {
		if ( ! array_key_exists( $meta_key, $this->parsed_meta ) ) {
			if ( ! $this->meta ) {
				$this->meta = get_post_custom( $this->id() );
			}

			// The raw row, not meta(): that decodes entities, which must only happen after unwrapping.
			$raw = isset( $this->meta[ $meta_key ][0] ) ? $this->meta[ $meta_key ][0] : null;
			$issue = null;
			$this->parsed_meta[ $meta_key ] = WPRM_Meta_Storage::read_array( $raw, $field, $issue, $args );

			if ( $issue ) {
				WPRM_Meta_Storage::log_issue( $this->id(), $field, $issue );

				if ( 'unrecoverable' === $issue['status'] && 'wprm_' . $field === $meta_key && array_key_exists( $field, self::USER_ARRAY_FIELDS ) ) {
					$this->meta_issues[ $field ] = $issue['reason'];
				}
			}
		}

		return $this->parsed_meta[ $meta_key ];
	}

	/**
	 * Fields people author whose stored value could not be read.
	 *
	 * @since    20.0.0
	 * @return   array Reason by field, like array( 'ingredients' => 'malformed' ).
	 */
	public function meta_issues() {
		$issues = array();

		foreach ( array_keys( self::USER_ARRAY_FIELDS ) as $field ) {
			if ( $this->has_unrecoverable_meta( $field ) ) {
				$issues[ $field ] = $this->meta_issues[ $field ];
			}
		}

		return $issues;
	}

	/**
	 * Whether the stored value of a field people author could not be read.
	 * Saving that field would replace the stored value, which might still be repaired by hand.
	 *
	 * @since    20.0.0
	 * @param    string $field Field, like ingredients or equipment.
	 * @return   bool
	 */
	public function has_unrecoverable_meta( $field ) {
		if ( ! array_key_exists( $field, self::USER_ARRAY_FIELDS ) ) {
			return false;
		}

		$this->meta_array( 'wprm_' . $field, $field );
		return isset( $this->meta_issues[ $field ] );
	}

	/**
	 * Keys of get_data() that hold fields whose stored value could not be read.
	 * Leave these out of snapshots and exports, so restoring or importing them cannot clear the field.
	 *
	 * @since    20.0.0
	 * @return   array
	 */
	public function unreadable_data_keys() {
		$keys = array();

		foreach ( array_keys( $this->meta_issues() ) as $field ) {
			$keys = array_merge( $keys, self::USER_ARRAY_FIELDS[ $field ] );
		}

		return $keys;
	}

	/**
	 * Remove the fields whose stored value could not be read from recipe data.
	 *
	 * @since    20.0.0
	 * @param    array $data Recipe data, from get_data().
	 * @return   array
	 */
	public function without_unreadable_data( $data ) {
		foreach ( $this->unreadable_data_keys() as $key ) {
			unset( $data[ $key ] );
		}

		return $data;
	}

	/**
	 * Callback for regex to fix serialize issues.
	 *
	 * @since    1.20.0
	 * @param	 mixed $match Regex match.
	 */
	public function regex_replace_serialize( $match ) {
		return ( $match[1] == strlen( $match[2] ) ) ? $match[0] : 's:' . strlen( $match[2] ) . ':"' . $match[2] . '";';
	}

	/**
	 * Get the recipe author.
	 *
	 * @since    1.0.0
	 */
	public function author() {
		$author = '';

		switch ( $this->author_display() ) {
			case 'post_author':
				$author = $this->post_author_name();
				break;
			case 'custom':
				$author = $this->custom_author_name();
				break;
			case 'same':
				$author = WPRM_Settings::get( 'recipe_author_same_name' );
				break;
		}

		return apply_filters( 'wprm_recipe_author', $author, $this );
	}

	/**
	 * Get the recipe author display option.
	 *
	 * @since    1.5.0
	 * @param    boolean $keep_default Whether to replace the default value with the actual one.
	 */
	public function author_display( $keep_default = false ) {
		$default_author_display = WPRM_Settings::get( 'recipe_author_display_default' );

		if ( 'same' === $default_author_display ) {
			return $default_author_display;
		}
		
		// If not forced to "same", use value set for recipe.
		$author_display = $this->meta( 'wprm_author_display', 'default' );

		if ( ! $keep_default && 'default' === $author_display ) {
			$author_display = $default_author_display;
		}

		return $author_display;
	}

	/**
	 * Get the recipe author to use in the metadata.
	 *
	 * @since    1.5.0
	 */
	public function author_meta() {
		switch ( $this->author_display() ) {
			case 'same':
				$name = WPRM_Settings::get( 'recipe_author_same_name' );

				if ( $name ) {
					return $name;
				}
				break;
			case 'custom':
				$custom_name = $this->custom_author_name();
				
				if ( $custom_name ) {
					return $custom_name;
				}
				break;
		}

		// Fall back to author name otherwise.
		return $this->post_author_name();
	}

	/**
	 * Get the URL identifying the recipe author to use in the metadata.
	 *
	 * @since    10.9.0
	 */
	public function author_meta_url() {
		$url = false;

		// Follow the same name resolution as author_meta() so the URL belongs to that name.
		switch ( $this->author_display() ) {
			case 'same':
				if ( WPRM_Settings::get( 'recipe_author_same_name' ) ) {
					$url = WPRM_Settings::get( 'recipe_author_same_link' );
				}
				break;
			case 'custom':
				if ( $this->custom_author_name() ) {
					$url = $this->custom_author_link();
				}
				break;
		}

		// Post author fallback: profile website, or the author archive otherwise.
		if ( false === $url ) {
			$url = '';
			$author_id = $this->post_author();

			if ( $author_id ) {
				$author = get_userdata( $author_id );
				$url = $author && $author->data->user_url ? $author->data->user_url : get_author_posts_url( $author_id );
			}
		}

		$url = esc_url_raw( trim( (string) $url ) );

		return apply_filters( 'wprm_recipe_author_meta_url', $url, $this );
	}

	/**
	 * Get the recipe custom author name.
	 *
	 * @since    1.5.0
	 */
	public function custom_author_name() {
		return $this->meta( 'wprm_author_name', '' );
	}

	/**
	 * Get the recipe custom author link.
	 *
	 * @since    1.20.0
	 */
	public function custom_author_link() {
		return $this->meta( 'wprm_author_link', '' );
	}

	/**
	 * Get the recipe custom author bio.
	 *
	 * @since    9.6.0
	 */
	public function custom_author_bio() {
		return $this->meta( 'wprm_author_bio', '' );
	}

	/**
	 * Get the recipe post author.
	 *
	 * @since    5.0.0
	 */
	public function post_author() {
		return $this->post->post_author;
	}

	/**
	 * Get the recipe post author name.
	 *
	 * @since    1.5.0
	 */
	public function post_author_name() {
		$author_id = $this->post_author();

		if ( $author_id ) {
			$author = get_userdata( $author_id );
			return $author ? $author->data->display_name : '';
		} else {
			return '';
		}
	}

	/**
	 * Get the recipe submission author.
	 *
	 * @since	5.0.0
	 */
	public function submission_author() {
		return $this->meta_array( 'wprm_submission_user', 'submission_user' );
	}

	/**
	 * Get the recipe calories.
	 *
	 * @since    1.0.0
	 */
	public function calories() {
		$nutrition = $this->nutrition();
		return isset( $nutrition['calories'] ) ? $nutrition['calories'] : false;
	}

	/**
	 * Get the recipe cost.
	 *
	 * @since    5.2.0
	 */
	public function cost() {
		return $this->meta( 'wprm_cost', '' );
	}

	/**
	 * Get a recipe custom field.
	 *
	 * @since    5.2.0
	 */
	public function custom_field( $field ) {
		return apply_filters( 'wprm_recipe_custom_field', '', $field, $this );
	}

	/**
	 * Get the recipe custom fields.
	 *
	 * @since    5.2.0
	 */
	public function custom_fields() {
		return apply_filters( 'wprm_recipe_custom_fields', array(), $this );
	}

	/**
	 * Site checks set aside for this recipe ("Not for this recipe" in the editor's Checks).
	 *
	 * @since	20.0.0
	 * @return	array Check ids, see WPRM_Modal_Checks.
	 */
	public function checks_set_aside() {
		return WPRM_Modal_Checks::sanitize_ids( $this->meta_array( 'wprm_checks_set_aside', 'checks_set_aside' ) );
	}

	/**
	 * Get the recipe publish date.
	 *
	 * @since    1.0.0
	 */
	public function date() {
		return $this->post->post_date;
	}

	/**
	 * Get the recipe publish date formatted.
	 *
	 * @since    7.4.0
	 */
	public function date_formatted() {
		$datetime = new DateTime( $this->date() );
		return $datetime->format( 'M j' );
	}

	/**
	 * Get the recipe modified date.
	 *
	 * @since    4.0.0
	 */
	public function date_modified() {
		return $this->post->post_modified;
	}

	/**
	 * Get the recipe version.
	 *
	 * @since	7.6.0
	 */
	public function version() {
		// Introduced in 7.6.0, any recipe created before will be 0.
		// Formatted as a number: 7.6.0 => 07 06 00 => 70600
		return intval( $this->meta( 'wprm_version', 0 ) );
	}

	/**
	 * Get the recipe ID.
	 *
	 * @since    1.0.0
	 */
	public function id() {
		return $this->post->ID;
	}

	/**
	 * Get the recipe type.
	 *
	 * @since    2.4.0
	 */
	public function type() {
		$type = $this->meta( 'wprm_type', 'food' );
		$type = 'non-food' === $type ? 'other' : $type; // Use "other" instead of "non-food" as of 4.0.3.

		return $type;
	}

	/**
	 * Get the recipe seo state.
	 *
	 * @since    8.0.0
	 */
	public function seo() {
		$seo = $this->meta_array( 'wprm_seo', 'seo' );

		// Not calculated yet.
		if ( empty( $seo ) ) {
			$seo = WPRM_Seo_Checker::missing_seo_data();
		}

		return $seo;
	}

	/**
	 * Get the recipe seo priority.
	 *
	 * @since    8.0.0
	 */
	public function seo_priority() {
		return $this->meta( 'wprm_seo_priority', 0 );
	}

	/**
	 * Get the recipe image HTML.
	 *
	 * @since	1.0.0
	 * @param	mixed $size Thumbnail name or size array of the image we want.
	 */
	public function image( $size = 'thumbnail' ) {
		$img = wp_get_attachment_image( $this->image_id(), $size );
		
		// Prevent size issue.
		if ( false !== strpos( $img, ' width="1"' ) ) {
			$width = is_array( $size ) ? $size[0] : false;

			// Get width through thumbnail size if it wasn't an array.
			if ( ! $width ) {
				$width = get_option( $size . '_size_w' );
			}
			$width = intval( $width );

			if ( $width ) {
				$img = str_replace( ' width="1"', ' width="' . intval( $width ) . '"', $img );
			} else {
				$img = str_replace( ' width="1"', ' ', $img );
			}
			$img = str_replace( ' height="1"', ' ', $img );
		}

		// Prevent stretching of recipe image in Gutenberg Preview.
		if ( WPRM_Context::is_gutenberg_preview() ) {
			$image_data = $this->image_data( $size );
			if ( $image_data[1] ) {
				$style = 'max-width: ' . $image_data[1] . 'px; height: auto;';
				$img = WPRM_Shortcode_Helper::add_inline_style( $img, $style );
			}
		}

		// Disable recipe image pinning.
		if ( WPRM_Settings::get( 'pinterest_nopin_recipe_image' ) ) {
			$img = str_ireplace( '<img ', '<img data-pin-nopin="true" ', $img );
		}

		// Clickable images (but not in Gutenberg Preview).
		if ( WPRM_Settings::get( 'recipe_image_clickable' ) && ! WPRM_Context::is_gutenberg_preview() ) {
			$settings_size = WPRM_Settings::get( 'clickable_image_size' );

			preg_match( '/^(\d+)x(\d+)(\!?)$/i', $settings_size, $match );
			if ( ! empty( $match ) ) {
				$size = array( intval( $match[1] ), intval( $match[2] ) );
			} else {
				$size = $settings_size;
			}

			$clickable_image_url = $this->image_url( $size );
			if ( $clickable_image_url ) {
				$img = '<a href="' . esc_url( $clickable_image_url) . '" aria-label="' . __( 'Open larger version of the recipe image', 'wp-recipe-maker' ) . '">' . $img . '</a>';
			}
		}

		return $img;
	}

	/**
	 * Get the recipe image data.
	 *
	 * @since    1.2.0
	 * @param		 mixed $size Thumbnail name or size array of the image we want.
	 */
	public function image_data( $size = 'thumbnail' ) {
		$thumb = false;

		if ( function_exists( 'fly_get_attachment_image_src' ) ) {
			$thumb = fly_get_attachment_image_src( $this->image_id(), $size );
		}

		if ( ! $thumb ) {
			$thumb = wp_get_attachment_image_src( $this->image_id(), $size );
		}

		return $thumb;
	}

	/**
	 * Get the recipe image ID.
	 *
	 * @since    1.0.0
	 */
	public function image_id() {
		$image_id = get_post_thumbnail_id( $this->id() );
		if ( ! $image_id ) {
			$image_id = 0;

			if ( WPRM_Settings::get( 'recipe_image_use_featured' ) ) {
				$parent_post_id = intval( $this->parent_post_id() );

				if ( 0 < $parent_post_id ) {
					$parent_image_id = get_post_thumbnail_id( $parent_post_id );

					if ( $parent_image_id ) {
						$image_id = $parent_image_id;
					}
				}
			}
		}

		return apply_filters( 'wprm_recipe_field', $image_id, 'image_id', $this );
	}

	/**
	 * Get the recipe image URL.
	 *
	 * @since    1.0.0
	 * @param		 mixed $size Thumbnail name or size array of the image we want.
	 */
	public function image_url( $size = 'thumbnail' ) {
		$image_url = '';

		if ( function_exists( 'fly_get_attachment_image_src' ) ) {
			$thumb = fly_get_attachment_image_src( $this->image_id(), $size );

			if ( $thumb ) {
				$image_url = isset( $thumb[0] ) ? $thumb[0] : $thumb['src'];
			}
		}

		if ( ! $image_url ) {
			$thumb = wp_get_attachment_image_src( $this->image_id(), $size );
			$image_url = $thumb && isset( $thumb[0] ) ? $thumb[0] : '';
		}

		return $image_url;
	}

	/**
	 * Get the full-size image dimensions.
	 *
	 * @since    9.2.0
	 */
	public function image_dimensions() {
		$dimensions = array(
			'width' => 0,
			'height' => 0,
		);

		$image_id = $this->image_id();

		if ( $image_id ) {
			$metadata = wp_get_attachment_metadata( $image_id );

			if ( $metadata && isset( $metadata['width'], $metadata['height'] ) ) {
				$dimensions['width'] = intval( $metadata['width'] );
				$dimensions['height'] = intval( $metadata['height'] );
			} else {
				$full = wp_get_attachment_image_src( $image_id, 'full' );

				if ( $full ) {
					$dimensions['width'] = isset( $full[1] ) ? intval( $full[1] ) : 0;
					$dimensions['height'] = isset( $full[2] ) ? intval( $full[2] ) : 0;
				}
			}
		}

		return $dimensions;
	}

	/**
	 * Get the recipe pin image ID.
	 *
	 * @since	4.0.0
	 * @param   boolean $for_editing Whether or not we're retrieving the value for editing.
	 */
	public function pin_image_id( $for_editing = false ) {
		$image_id = '';

		switch ( WPRM_Settings::get( 'pinterest_use_for_image' ) ) {
			case 'recipe_image':
				$image_id = $this->image_id();
				break;
			case 'custom_or_recipe_image':
				if ( ! $for_editing ) {
					$image_id = $this->image_id();
				}
				break;
		}

		return apply_filters( 'wprm_recipe_pin_image_id', $image_id, $for_editing, $this );
	}

	/**
	 * Get the recipe pin image Repin ID.
	 *
	 * @since	8.0.0
	 */
	public function pin_image_repin_id() {
		return $this->meta( 'wprm_pin_image_repin_id', '' );
	}

	/**
	 * Get the recipe pin image url.
	 *
	 * @since	4.0.0
	 * @param	mixed $size Thumbnail name or size array of the image we want.
	 */
	public function pin_image_url( $size = 'full' ) {
		$pin_image_url = '';

		if ( ! $this->pin_image_id() ) {
			return $pin_image_url;
		}

		if ( function_exists( 'fly_get_attachment_image_src' ) ) {
			$thumb = fly_get_attachment_image_src( $this->pin_image_id(), $size );

			if ( $thumb ) {
				$pin_image_url = isset( $thumb[0] ) ? $thumb[0] : $thumb['src'];
			}
		}

		if ( ! $pin_image_url ) {
			$thumb = wp_get_attachment_image_src( $this->pin_image_id(), $size );
			$pin_image_url = $thumb && isset( $thumb[0] ) ? $thumb[0] : '';
		}

		return $pin_image_url;
	}

	/**
	 * Get the recipe pin image url.
	 *
	 * @since	4.0.0
	 */
	public function pin_image_description() {
		$description = '';

		switch ( WPRM_Settings::get( 'pinterest_use_for_description' ) ) {
			case 'recipe_name':
				$description = $this->name();
				break;
			case 'recipe_summary':
				$description = $this->summary();
				break;
			case 'image_title':
				$description = get_the_title( $this->pin_image_id() );
				break;
			case 'image_caption':
				$description = get_the_excerpt( $this->pin_image_id() );
				break;
			case 'image_description':
				$image = get_post( $this->pin_image_id() );
				if ( $image ) {
					$description = $image->post_content;
				}
				break;
			case 'custom':
				$description = WPRM_Settings::get( 'pinterest_custom_description' );
				$description = $this->replace_placeholders( $description );
				break;
		}

		return wp_strip_all_tags( $description );
	}

	/**
	 * Get the recipe slug.
	 *
	 * @since    7.1.0
	 */
	public function slug() {
		return $this->post->post_name;
	}

	/**
	 * Get the recipe post status.
	 *
	 * @since    4.2.0
	 */
	public function post_status() {
		return $this->post->post_status;
	}

	/**
	 * Get the recipe post password.
	 *
	 * @since    8.3.0
	 */
	public function post_password() {
		return $this->post->post_password;
	}

	/**
	 * Get the recipe language.
	 *
	 * @since    7.7.0
	 */
	public function language() {
		return WPRM_Compatibility::get_language_for( $this->id() );
	}

	/**
	 * Get the recipe video.
	 *
	 * @since    2.5.0
	 */
	public function video() {
		$output = '';
		if ( $this->video_id() ) {
			$video_data = $this->video_data();
			$output = '[video';
			$output .= ' width="' . $video_data['width'] . '"';
			$output .= ' height="' . $video_data['height'] . '"';

			if ( in_array( WPRM_Settings::get( 'video_autoplay' ), array( 'main', 'all' ) ) ) { $output .= ' autoplay="true"'; }
			if ( in_array( WPRM_Settings::get( 'video_loop' ), array( 'main', 'all' ) ) ) { $output .= ' loop="true"'; }

			$output .= ' src="' . $this->video_url() . '"';

			$thumb_size = array( $video_data['width'], $video_data['height'] );
			$thumb_url = $this->video_thumb_url( $thumb_size );

			if ( $thumb_url ) {
				$output .= ' poster="' . $thumb_url . '"';
			}

			$output .= '][/video]';
		} elseif ( ! WPRM_Template_Shortcodes::is_print_template() && $this->video_embed() ) {
			// Print pages can bypass consent scripts. Skip embeds before resolving players or previews.
			$embed_code = $this->video_embed();

			// Check if it's a regular URL.
			$url = filter_var( $embed_code, FILTER_SANITIZE_URL );

			if ( filter_var( $url, FILTER_VALIDATE_URL ) ) {
				global $wp_embed;

				if ( isset( $wp_embed ) ) {
					$output = $wp_embed->run_shortcode( '[embed]' . $url . '[/embed]' );
				}
			} else {
				$output = $embed_code;
			}
		}

		return $output;
	}

	/**
	 * Get the recipe video embed code.
	 *
	 * @since    2.5.1
	 */
	public function video_embed() {
		$video_embed = $this->meta( 'wprm_video_embed', '' );
		return apply_filters( 'wprm_recipe_field', $video_embed, 'video_embed', $this );
	}

	/**
	 * Get the recipe video ID.
	 *
	 * @since    2.5.0
	 */
	public function video_id() {
		return max( array( intval( $this->meta( 'wprm_video_id', 0 ) ), 0 ) ); // Make sure to return 0 when set to -1.
	}

	/**
	 * Get the recipe video URL.
	 *
	 * @since    2.5.0
	 */
	public function video_url() {
		return wp_get_attachment_url( $this->video_id() );
	}

	/**
	 * Get the recipe video data.
	 *
	 * @since    2.5.0
	 */
	public function video_data() {
		return wp_get_attachment_metadata( $this->video_id() );
	}

	/**
	 * Get the recipe video thumb url.
	 *
	 * @since    2.5.0
	 */
	public function video_thumb_url( $size = 'thumbnail' ) {
		$image_id = get_post_thumbnail_id( $this->video_id() );
		$image_url = '';

		if ( function_exists( 'fly_get_attachment_image_src' ) ) {
			$thumb = fly_get_attachment_image_src( $image_id, $size );

			if ( $thumb ) {
				$image_url = isset( $thumb[0] ) ? $thumb[0] : $thumb['src'];
			}
		}

		if ( ! $image_url ) {
			$thumb = wp_get_attachment_image_src( $image_id, $size );
			$image_url = $thumb && isset( $thumb[0] ) ? $thumb[0] : '';
		}

		return $image_url;
	}

	/**
	 * Get the recipe video metadata.
	 *
	 * @since    2.5.1
	 */
	public function video_metadata() {
		$metadata = self::videos_metadata();

		if ( is_array( $metadata ) && isset( $metadata['main'] ) ) {
			return $metadata['main'];
		} else {
			return false;
		}
	}

	/**
	 * Get the metadata for all recipe videos.
	 *
	 * @since    5.11.0
	 */
	public function videos_metadata() {
		$metadata = $this->meta_array( 'wprm_video_metadata', 'video_metadata' );

		// Backwards compatibility.
		if ( ! is_array( $metadata ) || ! isset( $metadata['main'] ) || ! isset( $metadata['instructions'] ) ) {
			$metadata = false;
		} else {
			// Characters the database cannot store are saved as entities.
			$metadata = WPRM_MetadataVideo::decode_metadata( $metadata );
		}

		// Check if refresh of metadata is needed.
		$refresh_needed = false;

		if ( $metadata ) {
			$refresh_interval = WPRM_MetadataVideo::get_refresh_interval( $this );
			$metadata_updated = intval( $this->meta( 'wprm_video_metadata_updated', '' ) );
			$refresh_needed = time() - $metadata_updated > $refresh_interval;
			if ( $this->meta( 'wprm_video_metadata_youtube_paused', false ) && WPRM_YouTube::service() ) {
				$refresh_needed = true;
			}
			if ( WPRM_MetadataVideo::youtube_expired( $this->meta( 'wprm_video_metadata_youtube_fetched_at', $metadata_updated ) ) ) {
				$clean = WPRM_MetadataVideo::without_youtube( $metadata );
				$refresh_needed = $refresh_needed || $clean !== $metadata;
				$metadata = $clean;
			}
		}

		if ( ! $metadata || $refresh_needed ) {
			WPRM_MetadataVideo::schedule_refresh( $this );
		}

		return $metadata;
	}

	/**
	 * Get the recipe name.
	 *
	 * @since    1.0.0
	 */
	public function name() {
		// WordPress saves emoji as entities when the posts table can't store them.
		return apply_filters( 'wprm_recipe_field', WPRM_Meta_Storage::decode( $this->post->post_title ), 'name', $this );
	}

	/**
	 * Get the recipe nutrition data.
	 *
	 * @since    1.0.0
	 */
	public function nutrition() {
		if ( ! $this->meta ) {
			$this->meta = get_post_custom( $this->id() );
		}

		// Migration required after version 5.3.0. Unreadable values are kept for a manual repair.
		if ( isset( $this->meta['wprm_nutrition'] ) && ! $this->has_unrecoverable_meta( 'nutrition' ) ) {
			// Migrate deprecated nutrition meta.
			$deprecated_nutrition = $this->meta_array( 'wprm_nutrition', 'nutrition' );
			$meta = $this->meta;
			$migrated_meta = array();

			$migrate_values = array(
				'vitamin_a' => 5000,
				'vitamin_c' => 82.5,
				'calcium' => 1000,
				'iron' => 18,
			);

			foreach ( $deprecated_nutrition as $nutrient => $value ) {
				if ( false !== $value ) {
					$modern_key = 'wprm_nutrition_' . $nutrient;
					// Never let a legacy row overwrite a modern nutrition value already stored on the recipe.
					if ( isset( $this->meta[ $modern_key ][0] ) && '' !== $this->meta[ $modern_key ][0] && false !== $this->meta[ $modern_key ][0] ) {
						continue;
					}

					if ( array_key_exists( $nutrient, $migrate_values ) ) {
						$percentage = $value;
						if ( is_string( $percentage ) ) {
							$percentage = str_replace( ',', '.', trim( $percentage ) );
							$percentage = trim( rtrim( $percentage, '%' ) );
						}

						// Daily needs * currently saved as percentage, round to 1 decimal.
						$value = is_numeric( $percentage ) ? round( $migrate_values[ $nutrient ] * ( floatval( $percentage ) / 100 ), 1 ) : '';
					}

					$migrated_meta[ $modern_key ] = wp_slash( $value );
					$meta[ $modern_key ] = array( $value );
				}
			}

			// Verify every migrated key stored (including already-matching values) before deleting the source row.
			$failed = $migrated_meta ? WPRM_Meta_Storage::update_many( $this->id(), $migrated_meta ) : array();
			if ( ! $failed ) {
				delete_post_meta( $this->id(), 'wprm_nutrition' );
				unset( $this->meta['wprm_nutrition'] );
				foreach ( $migrated_meta as $meta_key => $meta_value ) {
					$this->meta[ $meta_key ] = array( wp_unslash( $meta_value ) );
				}
			}
		} else {
			$meta = $this->meta;
		}

		// Get all meta that starts with wprm_nutrition_
		$keys = array_filter( array_keys( $meta ), function ( $key ) { return 'wprm_nutrition_' === substr( $key, 0, 15 ); } ); 
		$meta_nutrition = array_intersect_key( $meta, array_flip( $keys ) );

		// Drop wprm_nutrition_ from keys.
		$nutrition = array();
		foreach ( $meta_nutrition as $meta_key => $meta_value ) {
			$nutrient = substr( $meta_key, 15 );
			$value = $meta_value[0];

			if ( '' !== $value && false !== $value ) {
				$nutrition[ $nutrient ] = 'serving_unit' === $nutrient ? WPRM_Meta_Storage::decode( $value ) : floatval( $value );
			}
		}

		return apply_filters( 'wprm_recipe_nutrition', $nutrition );
	}

	/**
	 * Does the recipe have a rating?
	 *
	 * @since    1.6.0
	 */
	public function has_rating() {
		$rating = $this->rating();
		return $rating['count'] > 0;
	}

	/**
	 * Get the recipe rating.
	 *
	 * @since    1.1.0
	 */
	public function rating() {
		$rating = $this->meta_array( 'wprm_rating', 'rating' );

		// Recalculate if rating has not been set yet.
		if ( empty( $rating ) ) {
			$rating = WPRM_Rating::update_recipe_rating( $this->id() );
		}

		return apply_filters( 'wprm_recipe_rating', $rating, $this );
	}

	/**
	 * Get the recipe summary.
	 *
	 * @since    1.0.0
	 */
	public function summary() {
		return apply_filters( 'wprm_recipe_field', $this->post->post_content, 'summary', $this );
	}

	/**
	 * Get the recipe servings.
	 *
	 * @since    1.0.0
	 */
	public function servings() {
		return $this->meta( 'wprm_servings', 0 );
	}

	/**
	 * Get the recipe servings unit.
	 *
	 * @since    1.0.0
	 */
	public function servings_unit() {
		return $this->meta( 'wprm_servings_unit', '' );
	}

	/**
	 * Get the optional plural form of the recipe servings unit.
	 *
	 * @since	20.0.0
	 */
	public function servings_unit_plural() {
		return $this->meta( 'wprm_servings_unit_plural', '' );
	}

	/**
	 * Get the servings unit form to display for a number of servings.
	 *
	 * @since	20.0.0
	 * @param	mixed $servings Number of servings. Defaults to the recipe servings.
	 */
	public function servings_unit_for_servings( $servings = false ) {
		$servings = false === $servings ? $this->servings() : $servings;
		return WPRM_Recipe_Parser::get_servings_unit_form( $servings, $this->servings_unit(), $this->servings_unit_plural() );
	}

	/**
	 * Get the optional nutritional portion count for the complete base recipe.
	 * Stored outside the nutrient meta namespace so it is never a nutrition fact.
	 *
	 * @return float|false
	 */
	public function servings_nutrition() {
		return WPRM_Nutrition::parse_servings( $this->meta( 'wprm_servings_nutrition', false ) );
	}

	/**
	 * Get the recipe servings advanced enabled.
	 *
	 * @since	8.0.0
	 */
	public function servings_advanced_enabled() {
		return $this->meta( 'wprm_servings_advanced_enabled', false );
	}

	/**
	 * Get the recipe servings advanced.
	 *
	 * @since	8.0.0
	 */
	public function servings_advanced() {
		$servings_advanced = $this->meta_array( 'wprm_servings_advanced', 'servings_advanced' );

		$defaults = array(
			'shape' => 'round',
			'unit' => 'inch',
			'diameter' => 0,
			'width' => 0,
			'length' => 0,
			'height' => 0,
		);

		if ( ! is_array( $servings_advanced ) ) {
			return $defaults;
		}

		return array_replace_recursive( $defaults, $servings_advanced );
	}

	/**
	 * Get the recipe prep time.
	 *
	 * @since    1.0.0
	 */
	public function prep_time() {
		return $this->meta( 'wprm_prep_time', 0 );
	}

	/**
	 * Does the prep time display with a 0 value.
	 *
	 * @since	 5.0.0
	 */
	public function prep_time_zero() {
		return $this->meta( 'wprm_prep_time_zero', false );
	}

	/**
	 * Get the recipe cook time.
	 *
	 * @since    1.0.0
	 */
	public function cook_time() {
		return $this->meta( 'wprm_cook_time', 0 );
	}

	/**
	 * Does the cook time display with a 0 value.
	 *
	 * @since	 5.0.0
	 */
	public function cook_time_zero() {
		return $this->meta( 'wprm_cook_time_zero', false );
	}

	/**
	 * Get the recipe total time.
	 *
	 * @since    1.0.0
	 */
	public function total_time() {
		return $this->meta( 'wprm_total_time', 0 );
	}

	/**
	 * Get the recipe custom time: the time of the first custom time.
	 *
	 * Returns the stored meta as before 20.0.0 when it is there, see custom_times().
	 *
	 * @since    2.2.0
	 */
	public function custom_time() {
		return $this->first_custom_time_field( 'wprm_custom_time', 'time', 0 );
	}

	/**
	 * Does the custom time display with a 0 value.
	 *
	 * @since	 5.0.0
	 */
	public function custom_time_zero() {
		return $this->first_custom_time_field( 'wprm_custom_time_zero', 'zero', false );
	}

	/**
	 * Get the recipe custom time label.
	 *
	 * @since    2.2.0
	 */
	public function custom_time_label() {
		return $this->first_custom_time_field( 'wprm_custom_time_label', 'label', '' );
	}

	/**
	 * Get a field of the first custom time. Every save also stores it in a meta of its own,
	 * which is returned when it holds that value: with the same value and type as before there
	 * could be several custom times. Without that meta, or when clearing it removed the first
	 * custom time (see custom_times()), it comes from the list.
	 *
	 * @since	20.0.0
	 * @param	string $meta_key Meta key of the field.
	 * @param	string $key      Key of the field in a custom time entry.
	 * @param	mixed  $default  Value without a first custom time.
	 * @return	mixed
	 */
	private function first_custom_time_field( $meta_key, $key, $default ) {
		$times = $this->custom_times();
		$first = $times ? $times[0][ $key ] : $default;

		$missing = new stdClass();
		$value = $this->meta( $meta_key, $missing );

		if ( $missing !== $value ) {
			if ( 'time' === $key ) {
				$same = is_scalar( $value ) && max( 0, intval( $value ) ) === $first;
			} elseif ( 'zero' === $key ) {
				$same = (bool) $value === $first;
			} else {
				$same = is_scalar( $value ) && (string) $value === $first;
			}

			if ( $same ) {
				return $value;
			}
		}

		return $first;
	}

	/**
	 * Get all custom times of the recipe, in order.
	 *
	 * Recipes saved before 20.0.0 only have the single custom time fields, which become
	 * the first entry. Those fields always hold the first entry, as every save copies it
	 * there, so they win when they differ from the list: an older plugin version or code
	 * writing the meta directly changed them since. A single field without its meta changes
	 * nothing, so code that stores only the list keeps every entry.
	 *
	 * @since	20.0.0
	 * @return	array List of custom times with a label, time in minutes and zero (show 0 minutes).
	 */
	public function custom_times() {
		if ( ! isset( $this->parsed_fields['custom_times'] ) ) {
			$stored = $this->meta( 'wprm_custom_times', false );
			$stored = false === $stored ? array() : self::unserialize( $stored );

			$missing = new stdClass();
			$fields = array();
			foreach ( array( 'custom_time', 'custom_time_zero', 'custom_time_label' ) as $field ) {
				$value = $this->meta( 'wprm_' . $field, $missing );

				if ( $missing !== $value ) {
					$fields[ $field ] = $value;
				}
			}

			$times = WPRM_Recipe_Sanitizer::sanitize_custom_times( $stored );
			$this->parsed_fields['custom_times'] = $fields ? WPRM_Recipe_Sanitizer::merge_first_custom_time( $times, $fields ) : $times;
		}

		return $this->parsed_fields['custom_times'];
	}

	/**
	 * Get the recipe tags for a certain tag type.
	 *
	 * @since   1.0.0
	 * @param	mixed $taxonomy Taxonomy to get the tags for.
	 * @param	mixed $names_only Whether to return the names only.
	 */
	public function tags( $taxonomy, $names_only = false ) {
		$taxonomy = 'wprm_' . $taxonomy;
		$terms = get_the_terms( $this->id(), $taxonomy );

		$terms = is_array( $terms ) ? $terms : array();

		if ( $names_only ) {
			$terms = wp_list_pluck( $terms, 'name' );
		}

		return $terms;
	}

	/**
	 * Get the template for this recipe.
	 *
	 * @since    1.0.0
	 * @param		 mixed $type Type of template to get, defaults to single.
	 */
	public function template( $type = 'single' ) {
		return WPRM_Template_Manager::get_template( $this, $type );
	}

	/**
	 * Check if a recipe is in a specific collection.
	 *
	 * @since	4.1.0
	 * @param	mixed $collection_id Collection to check.
	 */
	public function in_collection( $collection_id = 'inbox' ) {
		return apply_filters( 'wprm_recipe_in_collection', false, $collection_id, $this );
	}

	/**
	 * Get the recipe equipment.
	 *
	 * @since	5.2.0
	 */
	public function equipment() {
		$equipment_array = $this->meta_array( 'wprm_equipment', 'equipment' );
		$terms = $this->tags( 'equipment' );

		// Existing equipment may not have a stored UID. Keep persisted IDs stable when
		// items are reordered, and assign missing or duplicate IDs after the highest one.
		$used_uids = array();
		$uid = 0;
		foreach ( $equipment_array as $equipment ) {
			if ( isset( $equipment['uid'] ) && ( is_int( $equipment['uid'] ) && 0 <= $equipment['uid'] || is_string( $equipment['uid'] ) && ctype_digit( $equipment['uid'] ) ) ) {
				$uid = max( $uid, intval( $equipment['uid'] ) + 1 );
			}
		}
		foreach ( $equipment_array as $index => $equipment ) {
			$equipment_uid = isset( $equipment['uid'] ) && ( is_int( $equipment['uid'] ) && 0 <= $equipment['uid'] || is_string( $equipment['uid'] ) && ctype_digit( $equipment['uid'] ) ) ? intval( $equipment['uid'] ) : -1;
			if ( 0 > $equipment_uid || in_array( $equipment_uid, $used_uids, true ) ) {
				$equipment_uid = $uid++;
			}
			$equipment_array[ $index ]['uid'] = $equipment_uid;
			$used_uids[] = $equipment_uid;

			$equipment_id = isset( $equipment['id'] ) ? intval( $equipment['id'] ) : 0;
			$term_key = array_search( $equipment_id, wp_list_pluck( $terms, 'term_id' ) );
			
			if ( false !== $term_key ) {
				$term = $terms[ $term_key ];
				$equipment_array[ $index ]['name'] = $term->name;
			}
		}

		return apply_filters( 'wprm_recipe_field', $equipment_array, 'equipment', $this );
	}

	/**
	 * Get the recipe ingredients.
	 *
	 * @since    1.0.0
	 */
	public function ingredients() {
		if ( ! isset( $this->parsed_fields['ingredients'] ) ) {
			$this->parsed_fields['ingredients'] = $this->meta_array( 'wprm_ingredients', 'ingredients' );
		}

		return apply_filters( 'wprm_recipe_field', $this->parsed_fields['ingredients'], 'ingredients', $this );
	}

	/**
	 * Get the recipe ingredient links type.
	 *
	 * @since    1.14.1
	 */
	public function ingredient_links_type() {
		return $this->meta( 'wprm_ingredient_links_type', 'global' );
	}

	/**
	 * Get the recipe unit system.
	 *
	 * @since    7.0.0
	 * @param    boolean $keep_default Whether to replace the default value with the actual one.
	 */
	public function unit_system( $keep_default = false ) {
		$unit_system = $this->meta( 'wprm_unit_system', 'default' );

		if ( ! $keep_default && 'default' === $unit_system ) {
			$unit_system = WPRM_Settings::get( 'unit_conversion_system_default' );
		}

		return $unit_system;
	}

	/**
	 * Get the recipe ingredients flat.
	 *
	 * @since	5.0.0
	 */
	public function ingredients_flat() {
		if ( isset( $this->parsed_fields['ingredients_flat'] ) ) {
			return $this->parsed_fields['ingredients_flat'];
		}

		$ingredients = $this->ingredients();

		$uid = 0;
		$ingredients_flat = array();

		foreach ( $ingredients as $group_index => $group ) {
			$group_ingredients = isset( $group['ingredients'] ) ? $group['ingredients'] : array();

			if ( 0 !== $group_index || $group['name'] ) {
				if ( ! isset( $group['uid'] ) || -1 === $group['uid'] ) {
					$group['uid'] = $uid;
					$uid++;
				}

				$group['type'] = 'group';
				unset( $group['ingredients'] );

				$ingredients_flat[] = $group;
			}

			foreach ( $group_ingredients as $index => $ingredient ) {
				$ingredient['type'] = 'ingredient';

				if ( ! isset( $ingredient['uid'] ) || -1 === $ingredient['uid'] ) {
					$ingredient['uid'] = $uid;
					$uid++;
				}

				$ingredients_flat[] = $ingredient;
			}
		}

		// Prevent uid problem.
		$max_uid = $ingredients_flat ? max( wp_list_pluck( $ingredients_flat, 'uid' ) ) : -1;
		$used_uids = array();

		foreach ( $ingredients_flat as $index => $ingredient ) {
			while ( in_array( $ingredients_flat[ $index ]['uid'], $used_uids ) ) {
				$ingredients_flat[ $index ]['uid'] = $max_uid + 1;
				$max_uid++;
			}
			$used_uids[] = $ingredients_flat[ $index ]['uid'];
		}

		$this->parsed_fields['ingredients_flat'] = $ingredients_flat;

		return $ingredients_flat;
	}

	/**
	 * Get the recipe ingredients without nested groups.
	 *
	 * @since    1.0.0
	 */
	public function ingredients_without_groups() {
		if ( isset( $this->parsed_fields['ingredients_without_groups'] ) ) {
			return $this->parsed_fields['ingredients_without_groups'];
		}

		$ingredients = $this->ingredients();
		$ingredients_without_groups = array();

		foreach ( $ingredients as $ingredient_group ) {
			if ( isset( $ingredient_group['ingredients'] ) && is_array( $ingredient_group['ingredients'] ) ) {
				$ingredients_without_groups = array_merge( $ingredients_without_groups, $ingredient_group['ingredients'] );				
			}
		}

		$this->parsed_fields['ingredients_without_groups'] = $ingredients_without_groups;

		return $ingredients_without_groups;
	}

	/**
	 * Get the recipe instructions.
	 *
	 * @since    1.0.0
	 */
	public function instructions() {
		if ( ! isset( $this->parsed_fields['instructions'] ) ) {
			$this->parsed_fields['instructions'] = $this->meta_array( 'wprm_instructions', 'instructions' );
		}

		return apply_filters( 'wprm_recipe_field', $this->parsed_fields['instructions'], 'instructions', $this );
	}

	/**
	 * Get the recipe instructions flat.
	 *
	 * @since	5.0.0
	 */
	public function instructions_flat() {
		if ( isset( $this->parsed_fields['instructions_flat'] ) ) {
			return $this->parsed_fields['instructions_flat'];
		}

		$instructions = $this->instructions();

		$uid = 0;
		$instructions_flat = array();

		if ( is_array( $instructions ) ) {
			foreach ( $instructions as $group_index => $group ) {
				$group_instructions = $group['instructions'];
	
				if ( 0 !== $group_index || $group['name'] ) {
					if ( ! isset( $group['uid'] ) || -1 === $group['uid'] ) {
						$group['uid'] = $uid;
						$uid++;
					}

					$group['type'] = 'group';
					unset( $group['instructions'] );
	
					$instructions_flat[] = $group;
					$uid++;
				}
	
				foreach ( $group_instructions as $index => $instruction ) {
					$instruction_type = isset( $instruction['type'] ) && 'tip' === $instruction['type'] ? 'tip' : 'instruction';
					$image_url = '';

					if ( 'instruction' === $instruction_type ) {
						// Include image for preview in modal.
						if ( isset( $instruction['image'] ) && $instruction['image'] ) {
							$thumb = wp_get_attachment_image_src( $instruction['image'], array( 150, 999 ) );
	
							if ( $thumb && isset( $thumb[0] ) ) {
								$image_url = $thumb[0];
							}
						}
					}

					if ( ! isset( $instruction['uid'] ) || -1 === $instruction['uid'] ) {
						$instruction['uid'] = $uid;
						$uid++;
					}

					$instruction['type'] = $instruction_type;
					$instruction['image_url'] = $image_url;
					$instruction['text'] = str_ireplace( '<br>', '<br/>', $instruction['text'] ); // Otherwise new editor detects change.

					if ( 'tip' === $instruction_type ) {
						$instruction['tip_icon'] = isset( $instruction['tip_icon'] ) ? $instruction['tip_icon'] : '';
						$instruction['tip_style'] = isset( $instruction['tip_style'] ) ? $instruction['tip_style'] : '';
						$instruction['tip_accent'] = isset( $instruction['tip_accent'] ) ? $instruction['tip_accent'] : '';
						$instruction['tip_text_color'] = isset( $instruction['tip_text_color'] ) ? $instruction['tip_text_color'] : '';
						$instruction['tip_label'] = isset( $instruction['tip_label'] ) ? $instruction['tip_label'] : '';
						unset( $instruction['image'] );
						unset( $instruction['video'] );
						unset( $instruction['ingredients'] );
					}
	
					$instruction = apply_filters( 'wprm_recipe_instruction', $instruction, $instruction_type );

					$instructions_flat[] = $instruction;
				}
			}
		}

		// Prevent uid problem.
		$max_uid = $instructions_flat ? max( wp_list_pluck( $instructions_flat, 'uid' ) ) : -1;
		$used_uids = array();

		foreach ( $instructions_flat as $index => $ingredient ) {
			while ( in_array( $instructions_flat[ $index ]['uid'], $used_uids ) ) {
				$instructions_flat[ $index ]['uid'] = $max_uid + 1;
				$max_uid++;
			}
			$used_uids[] = $instructions_flat[ $index ]['uid'];
		}

		$this->parsed_fields['instructions_flat'] = $instructions_flat;

		return $instructions_flat;
	}

	/**
	 * Get the recipe instructions without nested groups.
	 *
	 * @since    1.0.0
	 */
	public function instructions_without_groups() {
		$instructions = $this->instructions();
		$instructions_without_groups = array();

		if ( is_array( $instructions ) ) {
			foreach ( $instructions as $instruction_group ) {
				if ( isset( $instruction_group['instructions'] ) && is_array( $instruction_group['instructions'] ) ) {
					foreach ( $instruction_group['instructions'] as $instruction ) {
						$instruction_type = isset( $instruction['type'] ) ? $instruction['type'] : 'instruction';
	
						if ( 'tip' !== $instruction_type ) {
							$instructions_without_groups[] = $instruction;
						}
					}
				}
			}
		}

		return $instructions_without_groups;
	}

	/**
	 * Get the recipe notes.
	 *
	 * @since    1.0.0
	 */
	public function notes() {
		$notes = apply_filters( 'wprm_recipe_field', $this->meta( 'wprm_notes', '' ), 'notes', $this );
		return wpautop( $notes );
	}

	/**
	 * Get the recipe credit.
	 *
	 * @since    9.0.0
	 */
	public function credit() {
		return '';
	}

	/**
	 * Get the parent post.
	 *
	 * @since    4.1.0
	 */
	public function parent_post() {
		$parent_post_id = $this->parent_post_id();
		if ( $parent_post_id ) {
			return get_post( $parent_post_id );
		}
		return false;
	}

	/**
	 * Describe the parent post for the recipe editor: its ID, title, status and URL.
	 * Does not check who is asking, get_data( 'api' ) only uses it for a post the current user may read.
	 *
	 * @since    20.0.0
	 * @return   array|null Null when the recipe is not in a post.
	 */
	public function parent_post_details() {
		$parent = $this->parent_post();

		if ( ! $parent ) {
			return null;
		}

		return array(
			'id' => (int) $parent->ID,
			'title' => get_the_title( $parent ),
			'status' => $parent->post_status,
			'url' => get_permalink( $parent->ID ),
		);
	}

	/**
	 * Get the parent post ID.
	 *
	 * @since    1.0.0
	 */
	public function parent_post_id() {
		return $this->meta( 'wprm_parent_post_id', 0 );
	}

	/**
	 * Get the parent post language.
	 *
	 * @since    6.9.0
	 */
	public function parent_post_language() {
		return WPRM_Compatibility::get_language_for( $this->parent_post_id() );
	}

	/**
	 * Get the parent post name. Empty when the parent is not public and the current user
	 * may not read it, see WPRM_Recipe_Manager::current_user_can_see_parent_post().
	 *
	 * @since    10.2.0
	 * @return   string
	 */
	public function parent_post_name() {
		$parent_post_id = $this->parent_post_id();

		// The title of a post that is not public is only for who may read it.
		if ( ! $parent_post_id || ! WPRM_Recipe_Manager::current_user_can_see_parent_post( $parent_post_id ) ) {
			return '';
		}

		return get_the_title( $parent_post_id );
	}

	/**
	 * Get the parent post name, or fall back to the recipe name.
	 *
	 * @since    10.2.0
	 */
	public function parent_post_or_recipe_name() {
		$parent_post_name = $this->parent_post_name();
		return $parent_post_name ? $parent_post_name : $this->name();
	}

	/**
	 * Get the permalink for this recipe.
	 *
	 * @since    7.1.0
	 */
	public function permalink( $force_own_permalink = false ) {
		// Default to parent URL.
		$permalink = $this->parent_url();

		// If public, recipes have their own URL.
		if ( 'public' === WPRM_Settings::get( 'post_type_structure' ) ) {
			if ( 'recipe' === WPRM_Settings::get( 'post_type_permalink_priority' ) ) {
				$force_own_permalink = true;
			}

			if ( $force_own_permalink || ! $permalink ) {
				$permalink = get_permalink( $this->id() );
			}
		}

		return $permalink;
	}

	/**
	 * Get the parent post URL. WordPress itself gives the plain URL ("?p=", "?page_id="), without
	 * the slug, for a post that is not public to who may not read it.
	 *
	 * @since    1.16.0
	 * @return   string|false False when the parent post no longer exists.
	 */
	public function parent_url() {
		$parent_post_id = $this->parent_post_id();
		return $parent_post_id ? get_permalink( $parent_post_id ) : '';
	}

	/**
	 * Get the parent URL open in new tab preference.
	 *
	 * @since	5.4.2
	 */
	public function parent_url_new_tab() {
		return WPRM_Settings::get( 'recipe_roundup_internal_new_tab' );
	}
	
	/**
	 * Get the parent URL nofollow preference.
	 *
	 * @since	5.2.0
	 */
	public function parent_url_nofollow() {
		return false;
	}

	/**
	 * Get the parent URL noopener preference.
	 *
	 * @since	10.1.0
	 */
	public function parent_url_noopener() {
		return false;
	}

	/**
	 * Get the parent post edit URL.
	 *
	 * @since    5.0.0
	 */
	public function parent_edit_url() {
		$parent_post_id = $this->parent_post_id();
		return $parent_post_id ? get_edit_post_link( $parent_post_id ) : '';
	}

	/**
	 * Get the recipe print URL.
	 *
	 * @since    2.1.0
	 */
	public function print_url( $template = '' ) {
		if ( ! WPRM_Print::has_access() ) {
			return '';
		}

		$home_url = WPRM_Compatibility::get_home_url();
		$query_params = false;

		if ( false !== strpos( $home_url, '?' ) ) {
			$home_url_parts = explode( '?', $home_url, 2 );

			$home_url = trailingslashit( $home_url_parts[0] );
			$query_params = $home_url_parts[1];
		}

		$identifier = $this->print_identifier();

		// Construct URL.
		if ( get_option( 'permalink_structure' ) ) {
			$print_url = $home_url . WPRM_Print::slug() . '/' . $identifier;

			if ( $template ) {
				$print_url .= '/' . $template;
			}

			if ( $query_params ) {
				$print_url .= '?' . $query_params;
			}
		} else {
			$print_url = $home_url . '?' . WPRM_Print::slug() . '=' . $identifier;

			if ( $template ) {
				$print_url .= '/' . $template;
			}

			if ( $query_params ) {
				$print_url .= '&' . $query_params;
			}
		}

		return WPRM_Print::add_public_render_context( $print_url, $this->id() );
	}

	/**
	 * Get the identifier to use in the recipe print URL.
	 *
	 * @since	10.8.2
	 */
	public function print_identifier() {
		if ( 'slug' === WPRM_Settings::get( 'print_recipe_identifier' ) ) {
			return WPRM_Print::get_recipe_identifier( $this->id(), $this->slug() );
		}

		return $this->id();
	}

	/**
	 * Whether or not to show the My Emissions label.
	 *
	 * @since	 7.0.0
	 */
	public function my_emissions() {
		return false; // My Emissions shut down at the end of 2023.
	}

	/**
	 * Replace placeholders in text with details from this recipe.
	 *
	 * @since	8.0.0
	 * @param	string $text Text to replace the placeholders in.
	 */
	public function replace_placeholders( $text ) {
		return WPRM_Placeholder::replace_recipe_placeholders( $this, $text );
	}

	// DEPRECATED.
	public function rating_stars( $show_details = false ) {
		return WPRM_Template_Helper::rating_stars( $this->rating(), $show_details );
	}
	public function prep_time_formatted( $shorthand = false ) {
		return WPRM_Template_Helper::time( 'prep_time', $this->prep_time(), $this->prep_time_zero(), $shorthand );
	}
	public function cook_time_formatted( $shorthand = false ) {
		return WPRM_Template_Helper::time( 'cook_time', $this->cook_time(), $this->cook_time_zero(), $shorthand );
	}
	public function total_time_formatted( $shorthand = false ) {
		return WPRM_Template_Helper::time( 'total_time', $this->total_time(), false, $shorthand );
	}
	public function custom_time_formatted( $shorthand = false ) {
		return WPRM_Template_Helper::time( 'custom_time', $this->custom_time(), $this->custom_time_zero(), $shorthand );
	}
}
