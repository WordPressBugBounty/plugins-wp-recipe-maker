<?php
/**
 * Input contracts for the recipe write abilities.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/abilities
 */

/**
 * Input contracts for the recipe write abilities.
 *
 * Agents write plain text, which gets escaped and turned into the HTML the recipe
 * editor stores. Input is mapped to only the internal fields it changes, so
 * everything else about the recipe stays exactly as it is.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/abilities
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Ability_Recipe_Input {
	/**
	 * Highest number of minutes accepted for a time, one year.
	 *
	 * @since    20.0.0
	 */
	const MAX_MINUTES = 525600;

	/**
	 * Fields an update can change, besides id and expected_version.
	 *
	 * @since    20.0.0
	 */
	const UPDATE_FIELDS = array( 'name', 'summary', 'servings', 'servings_unit', 'servings_unit_plural', 'times', 'notes', 'tags' );

	/**
	 * Schema for the recipe name.
	 *
	 * @since    20.0.0
	 */
	private static function name_schema() {
		return array(
			'type' => 'string',
			'minLength' => 1,
			'maxLength' => 200,
			'description' => __( 'Recipe name. Plain text.', 'wp-recipe-maker' ),
		);
	}

	/**
	 * Schemas for the simple fields that both create and update accept.
	 *
	 * @since    20.0.0
	 */
	private static function simple_field_schemas() {
		return array(
			'name' => self::name_schema(),
			'summary' => array(
				'type' => 'string',
				'maxLength' => 10000,
				'description' => __( 'Short description of the recipe. Plain text, blank lines separate paragraphs. An empty string clears it.', 'wp-recipe-maker' ),
			),
			'servings' => array(
				'type' => 'number',
				'minimum' => 0.01,
				'maximum' => 100000,
				'description' => __( 'Number of servings the recipe makes, its base yield. Changing it never changes ingredient amounts or nutrition values.', 'wp-recipe-maker' ),
			),
			'servings_unit' => array(
				'type' => 'string',
				'maxLength' => 100,
				'description' => __( 'What a serving is, like "slices" or "cookies". Plain text. An empty string clears it.', 'wp-recipe-maker' ),
			),
			'servings_unit_plural' => array(
				'type' => 'string',
				'maxLength' => 100,
				'description' => __( 'Optional plural of the servings unit, used instead of servings_unit when there is more than 1 serving. Set servings_unit to the singular form, like "slice" and "slices". Plain text. An empty string clears it.', 'wp-recipe-maker' ),
			),
			'times' => self::times_schema(),
			'notes' => array(
				'type' => 'string',
				'maxLength' => 50000,
				'description' => __( 'Recipe notes. Plain text, blank lines separate paragraphs. An empty string clears them.', 'wp-recipe-maker' ),
			),
		);
	}

	/**
	 * Schema for recipe times.
	 *
	 * @since    20.0.0
	 */
	private static function times_schema() {
		$minutes = array(
			'type' => array( 'integer', 'null' ),
			'minimum' => 0,
			'maximum' => self::MAX_MINUTES,
		);

		return array(
			'type' => 'object',
			'minProperties' => 1,
			'description' => __( 'Times in minutes. Only the times included here change. 0 shows as "0 minutes", null removes a time.', 'wp-recipe-maker' ),
			'properties' => array(
				'prep' => array_merge( $minutes, array( 'description' => __( 'Prep time in minutes.', 'wp-recipe-maker' ) ) ),
				'cook' => array_merge( $minutes, array( 'description' => __( 'Cook time in minutes. Called active time for How-to instructions.', 'wp-recipe-maker' ) ) ),
				'custom' => array_merge( $minutes, array( 'description' => __( 'Custom time in minutes, labelled with custom_label. For example resting time. Changes the first custom time only; ignored when custom_times is given.', 'wp-recipe-maker' ) ) ),
				'custom_label' => array(
					'type' => 'string',
					'maxLength' => 100,
					'description' => __( 'Label for the custom time, like "Resting Time". Plain text. Changes the first custom time only; ignored when custom_times is given.', 'wp-recipe-maker' ),
				),
				'custom_times' => array(
					'type' => 'array',
					'maxItems' => 20,
					'description' => __( 'All custom times, in order, like resting and marinating time. Replaces the existing list; an empty list removes them all. When given, custom and custom_label are ignored.', 'wp-recipe-maker' ),
					'items' => array(
						'type' => 'object',
						'properties' => array(
							'label' => array(
								'type' => 'string',
								'maxLength' => 100,
								'description' => __( 'Label, like "Marinating Time". Plain text.', 'wp-recipe-maker' ),
							),
							'minutes' => array_merge( $minutes, array( 'description' => __( 'Time in minutes. 0 shows as "0 minutes", null keeps only the label.', 'wp-recipe-maker' ) ) ),
						),
						'required' => array( 'label', 'minutes' ),
						'additionalProperties' => false,
					),
				),
				'total' => array(
					'type' => array( 'integer', 'null' ),
					'minimum' => 1,
					'maximum' => self::MAX_MINUTES,
					'description' => __( 'Total time in minutes, null removes it. When left out, the total follows the other times if it was their sum before. A total that differs from the sum is kept as it is.', 'wp-recipe-maker' ),
				),
			),
			'additionalProperties' => false,
		);
	}

	/**
	 * Input schema for update-recipe.
	 *
	 * @since    20.0.0
	 */
	public static function update_schema() {
		return array(
			'type' => 'object',
			'properties' => array_merge(
				array(
					'id' => array(
						'type' => 'integer',
						'minimum' => 1,
						'description' => __( 'ID of the recipe to update.', 'wp-recipe-maker' ),
					),
					'expected_version' => array(
						'type' => 'string',
						'minLength' => 1,
						'maxLength' => 100,
						'description' => __( 'The version from get-recipe, or from the previous update. The update fails with wprm_ability_conflict when the recipe changed since.', 'wp-recipe-maker' ),
					),
				),
				self::simple_field_schemas(),
				array(
					'tags' => self::tags_schema( __( 'Terms to set, keyed by taxonomy key from list-taxonomies. Each taxonomy you include gets exactly these terms, an empty list removes them all, and taxonomies you leave out don\'t change. Example: {"course": ["Dessert"], "suitablefordiet": []}. Names that don\'t exist yet are created when you are allowed to manage terms, except diets.', 'wp-recipe-maker' ) ),
					'allow_formatting_loss' => array(
						'type' => 'boolean',
						'description' => __( 'Accept that the summary or notes you change lose their formatting, like links or bold text. Only set this after checking with the person, when wprm_ability_formatting_loss said what would be lost.', 'wp-recipe-maker' ),
					),
				)
			),
			'required' => array( 'id', 'expected_version' ),
			'additionalProperties' => false,
		);
	}

	/**
	 * Input schema for create-recipe.
	 *
	 * @since    20.0.0
	 */
	public static function create_schema() {
		$inline_text = function( $description, $max_length = 500 ) {
			return array(
				'type' => 'string',
				'maxLength' => $max_length,
				'description' => $description,
			);
		};

		$fields = self::simple_field_schemas();
		$fields['times']['description'] = __( 'Times in minutes. 0 shows as "0 minutes". The total defaults to the sum of the other times.', 'wp-recipe-maker' );
		$fields['times']['properties']['total']['description'] = __( 'Total time in minutes. Defaults to the sum of the other times.', 'wp-recipe-maker' );

		return array(
			'type' => 'object',
			'properties' => array_merge(
				array(
					'request_id' => array(
						'type' => 'string',
						'minLength' => 1,
						'maxLength' => 100,
						'pattern' => '^[A-Za-z0-9._:\-]+$',
						'description' => __( 'Unique ID you choose for this create request, like a UUID. Retrying with the same request_id and input returns the recipe created the first time instead of a duplicate.', 'wp-recipe-maker' ),
					),
					'name' => self::name_schema(),
					'type' => array(
						'type' => 'string',
						'enum' => array( 'food', 'howto', 'other' ),
						'description' => __( 'Recipe type: food recipe, How-to instructions or other. Defaults to food.', 'wp-recipe-maker' ),
					),
				),
				$fields,
				array(
					'tags' => self::tags_schema( __( 'Term names keyed by taxonomy key from list-taxonomies. Example: {"course": ["Main Course"], "cuisine": ["Italian"]}. Names that don\'t exist yet are created when you are allowed to manage terms.', 'wp-recipe-maker' ) ),
					'equipment' => array(
						'type' => 'array',
						'maxItems' => 50,
						'description' => __( 'Equipment needed, as names or objects with a name.', 'wp-recipe-maker' ),
						'items' => self::equipment_item_schema(),
					),
					'ingredient_groups' => array(
						'type' => 'array',
						'maxItems' => 30,
						'description' => __( 'Ingredients, in groups. Use one group with an empty name when the recipe has no groups.', 'wp-recipe-maker' ),
						'items' => array(
							'type' => 'object',
							'properties' => array(
								'name' => $inline_text( __( 'Group name, like "For the sauce". Empty for no heading.', 'wp-recipe-maker' ), 200 ),
								'ingredients' => array(
									'type' => 'array',
									'maxItems' => 200,
									'items' => self::ingredient_item_schema(),
								),
							),
							'required' => array( 'ingredients' ),
							'additionalProperties' => false,
						),
					),
					'instruction_groups' => array(
						'type' => 'array',
						'maxItems' => 30,
						'description' => __( 'Instructions, in groups. Use one group with an empty name when the recipe has no groups.', 'wp-recipe-maker' ),
						'items' => array(
							'type' => 'object',
							'properties' => array(
								'name' => $inline_text( __( 'Group name, like "Make the dough". Empty for no heading.', 'wp-recipe-maker' ), 200 ),
								'steps' => array(
									'type' => 'array',
									'maxItems' => 200,
									'items' => self::step_item_schema( false ),
								),
							),
							'required' => array( 'steps' ),
							'additionalProperties' => false,
						),
					),
				)
			),
			'required' => array( 'request_id', 'name' ),
			'additionalProperties' => false,
		);
	}

	/**
	 * Schema for tags: term names keyed by taxonomy key.
	 *
	 * @since    20.0.0
	 * @param    string $description Description of the field.
	 */
	private static function tags_schema( $description ) {
		return array(
			'type' => 'object',
			'maxProperties' => 20,
			'description' => $description,
			'additionalProperties' => array(
				'type' => 'array',
				'maxItems' => 50,
				'items' => array(
					'type' => 'string',
					'minLength' => 1,
					'maxLength' => 200,
				),
			),
		);
	}

	/**
	 * Schema for a single-line text value of a row.
	 *
	 * @since    20.0.0
	 * @param    string $description Description of the value.
	 * @param    int    $max_length  Maximum length.
	 */
	public static function inline_text_schema( $description, $max_length = 500 ) {
		return array(
			'type' => 'string',
			'maxLength' => $max_length,
			'description' => $description,
		);
	}

	/**
	 * Schema for a new ingredient: a full line or its parts.
	 *
	 * @since    20.0.0
	 */
	public static function ingredient_item_schema() {
		return array(
			'oneOf' => array(
				array(
					'type' => 'string',
					'minLength' => 1,
					'maxLength' => 500,
					'description' => __( 'A full ingredient line like "200 g flour, sifted", split into amount, unit, name and notes automatically. The split is simple: for a line with a package size, parentheses or an uncommon unit, like "1 can (400 g) beans, drained", send an object instead.', 'wp-recipe-maker' ),
				),
				array(
					'type' => 'object',
					'description' => __( 'An ingredient split into its parts, like {"amount": "1", "unit": "can", "name": "borlotti beans", "notes": "400 g, drained"}.', 'wp-recipe-maker' ),
					'properties' => array(
						'amount' => self::inline_text_schema( __( 'Amount, like "200" or "1 1/2".', 'wp-recipe-maker' ), 100 ),
						'unit' => self::inline_text_schema( __( 'Unit, like "g" or "cups".', 'wp-recipe-maker' ), 100 ),
						'name' => array( 'type' => 'string', 'minLength' => 1, 'maxLength' => 500 ),
						'notes' => self::inline_text_schema( __( 'Notes, like "sifted".', 'wp-recipe-maker' ) ),
					),
					'required' => array( 'name' ),
					'additionalProperties' => false,
				),
			),
		);
	}

	/**
	 * Schema for a new instruction step.
	 *
	 * @since    20.0.0
	 * @param    bool $with_type Whether the step can be a tip.
	 */
	public static function step_item_schema( $with_type ) {
		$properties = array(
			'text' => array( 'type' => 'string', 'minLength' => 1, 'maxLength' => 5000 ),
		);

		if ( $with_type ) {
			$properties['type'] = array(
				'type' => 'string',
				'enum' => array( 'instruction', 'tip' ),
				'description' => __( 'An instruction step (the default) or a tip shown between the steps.', 'wp-recipe-maker' ),
			);
		}

		return array(
			'oneOf' => array(
				array( 'type' => 'string', 'minLength' => 1, 'maxLength' => 5000 ),
				array(
					'type' => 'object',
					'properties' => $properties,
					'required' => array( 'text' ),
					'additionalProperties' => false,
				),
			),
		);
	}

	/**
	 * Schema for a new equipment item.
	 *
	 * @since    20.0.0
	 */
	public static function equipment_item_schema() {
		return array(
			'oneOf' => array(
				array( 'type' => 'string', 'minLength' => 1, 'maxLength' => 500 ),
				array(
					'type' => 'object',
					'properties' => array(
						'name' => array( 'type' => 'string', 'minLength' => 1, 'maxLength' => 500 ),
						'amount' => self::inline_text_schema( __( 'How many are needed.', 'wp-recipe-maker' ), 100 ),
						'notes' => self::inline_text_schema( __( 'Notes about this equipment.', 'wp-recipe-maker' ) ),
					),
					'required' => array( 'name' ),
					'additionalProperties' => false,
				),
			),
		);
	}

	/**
	 * Map a validated new ingredient to its stored fields, without UID or term.
	 *
	 * @since    20.0.0
	 * @param    string|array $ingredient Ingredient line or parts.
	 */
	public static function map_ingredient_item( $ingredient ) {
		if ( is_string( $ingredient ) ) {
			$ingredient = WPRM_Recipe_Parser::parse_ingredient( self::single_line( $ingredient ) );
		}

		return array(
			'amount' => isset( $ingredient['amount'] ) ? self::inline_html( $ingredient['amount'] ) : '',
			'unit' => isset( $ingredient['unit'] ) ? self::inline_html( $ingredient['unit'] ) : '',
			'name' => self::inline_html( $ingredient['name'] ),
			'notes' => isset( $ingredient['notes'] ) ? self::inline_html( $ingredient['notes'] ) : '',
		);
	}

	/**
	 * Map a validated new step to its stored fields, without UID.
	 *
	 * @since    20.0.0
	 * @param    string|array $step Step text or object.
	 */
	public static function map_step_item( $step ) {
		$text = is_array( $step ) ? $step['text'] : $step;
		$row = array(
			'text' => self::block_html( $text ),
		);

		if ( is_array( $step ) && isset( $step['type'] ) && 'tip' === $step['type'] ) {
			$row['type'] = 'tip';
		}

		return $row;
	}

	/**
	 * Map a validated new equipment item to its stored fields, without UID or term.
	 *
	 * @since    20.0.0
	 * @param    string|array $equipment Equipment name or object.
	 */
	public static function map_equipment_item( $equipment ) {
		$equipment = is_array( $equipment ) ? $equipment : array( 'name' => $equipment );

		return array(
			'name' => self::inline_html( $equipment['name'] ),
			'amount' => isset( $equipment['amount'] ) ? self::inline_html( $equipment['amount'] ) : '',
			'notes' => isset( $equipment['notes'] ) ? self::inline_html( $equipment['notes'] ) : '',
		);
	}

	/**
	 * Input schema for create-post-for-recipe.
	 *
	 * @since    20.0.0
	 */
	public static function create_post_schema() {
		return array(
			'type' => 'object',
			'properties' => array(
				'recipe_id' => array(
					'type' => 'integer',
					'minimum' => 1,
					'description' => __( 'ID of the draft recipe to put in the new post.', 'wp-recipe-maker' ),
				),
				'expected_version' => array(
					'type' => 'string',
					'minLength' => 1,
					'maxLength' => 100,
					'description' => __( 'The recipe version from get-recipe, create-recipe or update-recipe.', 'wp-recipe-maker' ),
				),
				'request_id' => array(
					'type' => 'string',
					'minLength' => 1,
					'maxLength' => 100,
					'pattern' => '^[A-Za-z0-9._:\-]+$',
					'description' => __( 'Unique ID you choose for this request, like a UUID. Retrying with the same request_id and input returns the post created the first time instead of a duplicate.', 'wp-recipe-maker' ),
				),
				'post_type' => array(
					'type' => 'string',
					'minLength' => 1,
					'maxLength' => 20,
					'default' => 'post',
					// Checked when running, post types can be registered after the abilities.
					'description' => __( 'Type of post to create, like "post" or "page". Defaults to post.', 'wp-recipe-maker' ),
				),
				'title' => array(
					'type' => 'string',
					'minLength' => 1,
					'maxLength' => 200,
					'description' => __( 'Post title. Plain text. Defaults to the recipe name.', 'wp-recipe-maker' ),
				),
				'content' => array(
					'type' => 'string',
					'description' => __( 'Article body as text, post HTML or WordPress blocks. Leave out recipe cards. The recipe is appended automatically.', 'wp-recipe-maker' ),
				),
				'excerpt' => array(
					'type' => 'string',
					'description' => __( 'Optional post excerpt. Supports post HTML.', 'wp-recipe-maker' ),
				),
				'another_post' => array(
					'type' => 'boolean',
					'default' => false,
					'description' => __( 'Set to true to create a post even though the recipe is in a post already. Only do this when someone asked for another post.', 'wp-recipe-maker' ),
				),
			),
			'required' => array( 'recipe_id', 'expected_version', 'request_id' ),
			'additionalProperties' => false,
		);
	}

	/**
	 * Map update input to the internal recipe fields that actually change.
	 *
	 * @since    20.0.0
	 * @param    array       $input  Validated update input, without id and expected_version.
	 * @param    WPRM_Recipe $recipe Recipe as it is stored now.
	 * @return   array Internal recipe fields to save. Empty when nothing changes.
	 */
	public static function map_update( $input, $recipe ) {
		// Raw stored values, without the display filters of the recipe getters.
		$post = get_post( $recipe->id() );
		// Characters the database could not store are saved as entities, so those are decoded to compare.
		$current = WPRM_Meta_Storage::decode( array(
			'name' => $post->post_title,
			'summary' => $post->post_content,
			'servings' => floatval( get_post_meta( $post->ID, 'wprm_servings', true ) ),
			'servings_unit' => (string) get_post_meta( $post->ID, 'wprm_servings_unit', true ),
			'servings_unit_plural' => (string) get_post_meta( $post->ID, 'wprm_servings_unit_plural', true ),
			'notes' => (string) get_post_meta( $post->ID, 'wprm_notes', true ),
		) );
		$wanted = self::map_simple_fields( $input );
		$changes = array();

		foreach ( $wanted as $field => $value ) {
			if ( 'servings' === $field ) {
				$changed = floatval( $value ) !== $current['servings'];
			} elseif ( in_array( $field, array( 'name', 'servings_unit', 'servings_unit_plural' ), true ) ) {
				// Compare the way the saver stores them.
				$changed = sanitize_text_field( $value ) !== $current[ $field ];
			} else {
				$changed = $value !== $current[ $field ];
			}

			if ( $changed ) {
				$changes[ $field ] = $value;
			}
		}

		if ( isset( $input['times'] ) ) {
			$changes = array_merge( $changes, self::map_update_times( $input['times'], $recipe ) );
		}

		return $changes;
	}

	/**
	 * Map create input to internal recipe fields.
	 *
	 * @since    20.0.0
	 * @param    array $input     Validated create input.
	 * @param    array $term_ids  Resolved tags: existing term IDs or new term names, keyed by taxonomy.
	 */
	public static function map_create( $input, $term_ids ) {
		$recipe = self::map_simple_fields( $input );
		$recipe['type'] = isset( $input['type'] ) ? $input['type'] : 'food';

		if ( isset( $input['times'] ) ) {
			$recipe = array_merge( $recipe, self::map_create_times( $input['times'] ) );
		}

		if ( $term_ids ) {
			$recipe['tags'] = array();
			foreach ( $term_ids as $taxonomy => $terms ) {
				$recipe['tags'][ substr( $taxonomy, 5 ) ] = $terms;
			}
		}

		if ( ! empty( $input['equipment'] ) ) {
			$recipe['equipment'] = array();
			foreach ( $input['equipment'] as $equipment ) {
				$recipe['equipment'][] = self::map_equipment_item( $equipment );
			}
		}

		// New rows get unique UIDs, numbered the same way the recipe editor numbers them.
		if ( ! empty( $input['ingredient_groups'] ) ) {
			$uid = 0;
			$recipe['ingredients'] = array();
			foreach ( array_values( $input['ingredient_groups'] ) as $group_index => $group ) {
				$name = isset( $group['name'] ) ? self::inline_html( $group['name'] ) : '';
				$ingredients = array();

				$group_uid = 0 !== $group_index || '' !== $name ? $uid++ : -1;

				foreach ( $group['ingredients'] as $ingredient ) {
					$ingredients[] = array_merge( array( 'uid' => $uid++ ), self::map_ingredient_item( $ingredient ) );
				}

				$recipe['ingredients'][] = array(
					'name' => $name,
					'uid' => $group_uid,
					'ingredients' => $ingredients,
				);
			}
		}

		if ( ! empty( $input['instruction_groups'] ) ) {
			$uid = 0;
			$recipe['instructions'] = array();
			foreach ( array_values( $input['instruction_groups'] ) as $group_index => $group ) {
				$name = isset( $group['name'] ) ? self::inline_html( $group['name'] ) : '';
				$instructions = array();

				$group_uid = 0 !== $group_index || '' !== $name ? $uid++ : -1;

				foreach ( $group['steps'] as $step ) {
					$instructions[] = array_merge( array( 'uid' => $uid++ ), self::map_step_item( $step ) );
				}

				$recipe['instructions'][] = array(
					'name' => $name,
					'uid' => $group_uid,
					'instructions' => $instructions,
				);
			}
		}

		return $recipe;
	}

	/**
	 * Map the simple text and number fields.
	 *
	 * @since    20.0.0
	 * @param    array $input Validated input.
	 */
	private static function map_simple_fields( $input ) {
		$recipe = array();

		// The saver runs sanitize_text_field on these, which strips tags.
		foreach ( array( 'name', 'servings_unit', 'servings_unit_plural' ) as $field ) {
			if ( isset( $input[ $field ] ) ) {
				$recipe[ $field ] = self::text_field( $input[ $field ] );
			}
		}

		foreach ( array( 'summary', 'notes' ) as $field ) {
			if ( isset( $input[ $field ] ) ) {
				$recipe[ $field ] = self::block_html( $input[ $field ] );
			}
		}

		if ( isset( $input['servings'] ) ) {
			$recipe['servings'] = floatval( $input['servings'] );
		}

		return $recipe;
	}

	/**
	 * Map a times patch onto the stored times.
	 *
	 * @since    20.0.0
	 * @param    array       $times  Times input.
	 * @param    WPRM_Recipe $recipe Recipe as it is stored now.
	 */
	private static function map_update_times( $times, $recipe ) {
		$current = array(
			'prep' => array( intval( $recipe->prep_time() ), (bool) $recipe->prep_time_zero() ),
			'cook' => array( intval( $recipe->cook_time() ), (bool) $recipe->cook_time_zero() ),
		);
		$current_custom_times = $recipe->custom_times();
		$current_total = intval( $recipe->total_time() );
		$current_sum = $current['prep'][0] + $current['cook'][0] + self::sum_custom_times( $current_custom_times );

		$changes = array();
		$new = $current;

		foreach ( array_keys( $current ) as $time ) {
			if ( array_key_exists( $time, $times ) ) {
				$new[ $time ] = self::time_value( $times[ $time ] );

				if ( $new[ $time ] !== $current[ $time ] ) {
					$changes[ $time . '_time' ] = $new[ $time ][0];
					$changes[ $time . '_time_zero' ] = $new[ $time ][1];
				}
			}
		}

		$new_custom_times = self::map_custom_times( $times, $current_custom_times );

		if ( $new_custom_times !== $current_custom_times ) {
			$changes['custom_times'] = $new_custom_times;
		}

		if ( array_key_exists( 'total', $times ) ) {
			$total = null === $times['total'] ? 0 : intval( $times['total'] );
		} elseif ( $current_total === $current_sum ) {
			// The total was the sum of the other times, so it keeps following them.
			$total = $new['prep'][0] + $new['cook'][0] + self::sum_custom_times( $new_custom_times );
		} else {
			$total = $current_total;
		}

		if ( $total !== $current_total ) {
			$changes['total_time'] = $total;
		}

		return $changes;
	}

	/**
	 * Map the times of a new recipe.
	 *
	 * @since    20.0.0
	 * @param    array $times Times input.
	 */
	private static function map_create_times( $times ) {
		$recipe = array();
		$sum = 0;

		foreach ( array( 'prep', 'cook' ) as $time ) {
			if ( array_key_exists( $time, $times ) ) {
				$value = self::time_value( $times[ $time ] );
				$recipe[ $time . '_time' ] = $value[0];
				$recipe[ $time . '_time_zero' ] = $value[1];
				$sum += $value[0];
			}
		}

		$custom_times = self::map_custom_times( $times, array() );
		if ( $custom_times ) {
			$recipe['custom_times'] = $custom_times;
			$sum += self::sum_custom_times( $custom_times );
		}

		if ( array_key_exists( 'total', $times ) ) {
			// Without a total, null keeps it from being the sum of the other times.
			$recipe['total_time'] = null === $times['total'] ? 0 : intval( $times['total'] );
		} elseif ( 0 < $sum ) {
			$recipe['total_time'] = $sum;
		}

		return $recipe;
	}

	/**
	 * Map the custom times input onto a list of custom times: custom_times replaces the list.
	 * Without it, custom and custom_label change the first entry and leave later ones alone.
	 *
	 * @since    20.0.0
	 * @param    array $times   Times input.
	 * @param    array $current Custom times as they are stored now.
	 * @return   array Custom times as the saver stores them.
	 */
	private static function map_custom_times( $times, $current ) {
		$custom_times = $current;

		if ( array_key_exists( 'custom_times', $times ) ) {
			// The list wins: custom and custom_label next to it are ignored.
			$custom_times = array();

			foreach ( $times['custom_times'] as $time ) {
				$value = self::time_value( $time['minutes'] );
				$custom_times[] = array(
					'label' => self::text_field( $time['label'] ),
					'time' => $value[0],
					'zero' => $value[1],
				);
			}

			return WPRM_Recipe_Sanitizer::sanitize_custom_times( $custom_times );
		}

		$first = array();
		if ( array_key_exists( 'custom', $times ) ) {
			$value = self::time_value( $times['custom'] );
			$first['custom_time'] = $value[0];
			$first['custom_time_zero'] = $value[1];
		}
		if ( array_key_exists( 'custom_label', $times ) ) {
			// Stored the way the saver stores it, to compare.
			$first['custom_time_label'] = sanitize_text_field( self::text_field( $times['custom_label'] ) );
		}

		return $first ? WPRM_Recipe_Sanitizer::merge_first_custom_time( $custom_times, $first ) : $custom_times;
	}

	/**
	 * Total minutes of a list of custom times.
	 *
	 * @since    20.0.0
	 * @param    array $custom_times Custom times.
	 */
	private static function sum_custom_times( $custom_times ) {
		return array_sum( wp_list_pluck( $custom_times, 'time' ) );
	}

	/**
	 * Convert a time input to its stored minutes and "show zero" flag.
	 *
	 * @since    20.0.0
	 * @param    int|null $minutes Minutes, null to remove the time.
	 * @return   array Minutes and whether a zero time is shown.
	 */
	private static function time_value( $minutes ) {
		if ( null === $minutes ) {
			return array( 0, false );
		}

		$minutes = intval( $minutes );
		return array( $minutes, 0 === $minutes );
	}

	/**
	 * Collapse plain text to a single line.
	 *
	 * @since    20.0.0
	 * @param    string $text Plain text.
	 */
	public static function single_line( $text ) {
		return trim( preg_replace( '/\s+/u', ' ', (string) $text ) );
	}

	/**
	 * Prepare plain text for a field the saver stores with sanitize_text_field.
	 * Shortcode brackets are encoded, so the text can't run shortcodes.
	 *
	 * @since    20.0.0
	 * @param    string $text Plain text.
	 */
	public static function text_field( $text ) {
		return str_replace( array( '[', ']' ), array( '&#91;', '&#93;' ), self::single_line( $text ) );
	}

	/**
	 * Convert plain text to the HTML of a single-line editor field. Text that looks like
	 * HTML or a shortcode is shown as written instead of being interpreted.
	 *
	 * @since    20.0.0
	 * @param    string $text Plain text.
	 */
	public static function inline_html( $text ) {
		return self::escape( self::single_line( $text ) );
	}

	/**
	 * Convert plain text to the HTML of a multi-line editor field: blank lines separate
	 * paragraphs and other line breaks are kept.
	 *
	 * @since    20.0.0
	 * @param    string $text Plain text.
	 */
	public static function block_html( $text ) {
		$text = trim( str_replace( array( "\r\n", "\r" ), "\n", (string) $text ) );

		if ( '' === $text ) {
			return '';
		}

		$paragraphs = preg_split( '/\n\s*\n/', $text );
		$html = '';

		foreach ( $paragraphs as $paragraph ) {
			$lines = array_map( function( $line ) {
				return self::escape( trim( preg_replace( '/[ \t]+/', ' ', $line ) ) );
			}, explode( "\n", trim( $paragraph ) ) );

			$html .= '<p>' . implode( '<br>', $lines ) . '</p>';
		}

		return $html;
	}

	/**
	 * Escape plain text, including shortcode brackets so text can't run shortcodes.
	 *
	 * @since    20.0.0
	 * @param    string $text Plain text.
	 */
	private static function escape( $text ) {
		return str_replace( array( '[', ']' ), array( '&#91;', '&#93;' ), esc_html( $text ) );
	}

	/**
	 * Get a stable fingerprint of create input, to recognize retries of the same request.
	 *
	 * @since    20.0.0
	 * @param    array $input Validated create input.
	 */
	public static function fingerprint( $input ) {
		unset( $input['request_id'] );

		$canonical = function( $value ) use ( &$canonical ) {
			if ( ! is_array( $value ) ) {
				return $value;
			}

			$value = array_map( $canonical, $value );
			if ( array_keys( $value ) !== range( 0, count( $value ) - 1 ) ) {
				ksort( $value );
			}

			return $value;
		};

		return hash( 'sha256', wp_json_encode( $canonical( $input ) ) );
	}
}
