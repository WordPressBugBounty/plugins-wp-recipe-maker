<?php
/**
 * Represents a recipe that doesn't have an associated post.
 *
 * @link       https://bootstrapped.ventures
 * @since      5.2.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Represents a recipe that doesn't have an associated post.
 *
 * @since      5.2.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Recipe_Shell {

	/**
	 * Data associated with this recipe.
	 *
	 * @since    5.2.0
	 * @access   private
	 * @var      array    $data    Recipe data.
	 */
	private $data = array();

	/**
	 * Get new recipe object from associated post.
	 *
	 * @since	5.2.0
	 * @param	object $data mixed Data for this recipe.
	 */
	public function __construct( $data = array() ) {
		$defaults = array(
			'type' => 'food',
			'image_id' => 0,
			'image_url' => '',
			'pin_image_id' => 0,
			'pin_image_url' => '',
			'pin_image_repin_id' => '',
			'video_id' => 0,
			'video_embed' => '',
			'video_thumb_url' => '',
			'name' => '',
			'summary' => '',
			'author_display' => 'default',
			'author_name' => 'custom' === WPRM_Settings::get( 'recipe_author_display_default' ) ? WPRM_Settings::get( 'recipe_author_custom_default' ) : '',
			'author_link' => '',
			'author_bio' => '',
			'rating' => false,
			'servings' => 0,
			'servings_unit' => '',
			'servings_unit_plural' => '',
			'servings_nutrition' => false,
			'servings_advanced_enabled' => false,
			'cost' => '',
			'my_emissions' => false,
			'prep_time' => 0,
			'prep_time_zero' => false,
			'cook_time' => 0,
			'cook_time_zero' => false,
			'total_time' => 0,
			'custom_time' => 0,
			'custom_time_zero' => false,
			'custom_time_label' => '',
			'custom_times' => array(),
			'tags' => array(),
			'equipment' => array(),
			'ingredients' => array(),
			'ingredients_flat' => array(),
			'ingredient_links_type' => 'global',
			'unit_system' => 'default',
			'instructions' => array(),
			'instructions_flat' => array(),
			'notes' => '',
			'nutrition' => array(),
			'custom_fields' => array(),
			'checks_set_aside' => array(),
		);

		// A list of custom times is the truth: the single custom time fields hold its first entry,
		// whatever they were given. Data from before 20.0.0 only has those fields, its list. Shells
		// with an empty list or without custom times, like those built outside a full plugin
		// load, need no sanitizer.
		if ( isset( $data['custom_times'] ) && is_array( $data['custom_times'] ) ) {
			if ( $data['custom_times'] ) {
				$data['custom_times'] = WPRM_Recipe_Sanitizer::sanitize_custom_times( $data['custom_times'] );
				$data = array_merge( $data, WPRM_Recipe_Sanitizer::first_custom_time_fields( $data['custom_times'] ) );
			} else {
				$data = array_merge( $data, array( 'custom_time' => 0, 'custom_time_zero' => false, 'custom_time_label' => '' ) );
			}
		} else {
			$has_custom_time = ( isset( $data['custom_time_label'] ) && is_scalar( $data['custom_time_label'] ) && '' !== (string) $data['custom_time_label'] )
				|| ( isset( $data['custom_time'] ) && is_scalar( $data['custom_time'] ) && 0 < intval( $data['custom_time'] ) )
				|| ! empty( $data['custom_time_zero'] );

			$data['custom_times'] = $has_custom_time ? WPRM_Recipe_Sanitizer::merge_first_custom_time( array(), $data ) : array();
		}

		$this->data = array_merge( $defaults, $data );
	}

	/**
	 * Project only fields read by editor checks. Never use the save sanitizer here:
	 * resolving ingredient, equipment and category names there can create terms.
	 *
	 * @param array $input Unsaved editor data.
	 * @return WPRM_Recipe_Shell
	 */
	public static function for_editor_checks( $input ) {
		$data = array();
		$text = function( $value ) { return is_scalar( $value ) ? sanitize_text_field( (string) $value ) : ''; };
		foreach ( array( 'name', 'summary', 'servings', 'cost' ) as $field ) {
			$data[ $field ] = $text( isset( $input[ $field ] ) ? $input[ $field ] : '' );
		}
		$data['servings'] = floatval( str_replace( ',', '.', $data['servings'] ) );
		$data['type'] = isset( $input['type'] ) && in_array( $input['type'], array( 'food', 'howto', 'other' ), true ) ? $input['type'] : 'food';
		foreach ( array( 'image_id', 'prep_time', 'cook_time', 'total_time' ) as $field ) {
			$data[ $field ] = isset( $input[ $field ] ) && is_scalar( $input[ $field ] ) ? max( 0, intval( $input[ $field ] ) ) : 0;
		}
		$data['image_url'] = isset( $input['image_url'] ) && is_string( $input['image_url'] ) ? esc_url_raw( $input['image_url'] ) : '';
		foreach ( array( 'course', 'cuisine', 'keyword' ) as $taxonomy ) {
			$tags = isset( $input['tags'][ $taxonomy ] ) && is_array( $input['tags'][ $taxonomy ] ) ? $input['tags'][ $taxonomy ] : array();
			$data['tags'][ $taxonomy ] = array_values( array_filter( array_map( function( $tag ) use ( $text ) {
				if ( is_array( $tag ) ) { $tag = isset( $tag['name'] ) ? $tag['name'] : ( isset( $tag['term_id'] ) ? $tag['term_id'] : '' ); }
				return $text( $tag );
			}, $tags ) ) );
		}
		foreach ( array( 'ingredients', 'instructions' ) as $field ) {
			$rows = array();
			if ( isset( $input[ $field . '_flat' ] ) && is_array( $input[ $field . '_flat' ] ) ) {
				$rows = $input[ $field . '_flat' ];
			} elseif ( isset( $input[ $field ] ) && is_array( $input[ $field ] ) ) {
				foreach ( $input[ $field ] as $group ) {
					if ( is_array( $group ) && isset( $group[ $field ] ) && is_array( $group[ $field ] ) ) { $rows = array_merge( $rows, $group[ $field ] ); }
				}
			}
			$projected = array();
			$key = 'ingredients' === $field ? 'name' : 'text';
			foreach ( $rows as $row ) {
				if ( ! is_array( $row ) || ( isset( $row['type'] ) && in_array( $row['type'], array( 'group', 'tip' ), true ) ) ) { continue; }
				$value = $text( isset( $row[ $key ] ) ? $row[ $key ] : '' );
				if ( '' !== $value ) { $projected[] = array( $key => $value ); }
			}
			$data[ $field ] = array( array( $field => $projected ) );
		}
		$data['equipment'] = array();
		foreach ( isset( $input['equipment'] ) && is_array( $input['equipment'] ) ? $input['equipment'] : array() as $row ) {
			if ( is_array( $row ) && ! empty( $row['name'] ) && $text( $row['name'] ) ) { $data['equipment'][] = array( 'name' => $text( $row['name'] ) ); }
		}
		$calories = isset( $input['nutrition']['calories'] ) ? $text( $input['nutrition']['calories'] ) : '';
		$data['nutrition'] = array( 'calories' => '' === $calories ? false : floatval( str_replace( ',', '.', $calories ) ) );
		return new self( $data );
	}

	// Explicit checker getters keep the projection contract separate from __call.
	public function type() { return $this->data['type']; }
	public function name() { return $this->data['name']; }
	public function summary() { return $this->data['summary']; }
	public function servings() { return $this->data['servings']; }
	public function cost() { return $this->data['cost']; }
	public function prep_time() { return $this->data['prep_time']; }
	public function cook_time() { return $this->data['cook_time']; }
	public function total_time() { return $this->data['total_time']; }
	public function custom_times() { return $this->data['custom_times']; }
	public function ingredients() { return $this->data['ingredients']; }
	public function instructions() { return $this->data['instructions']; }
	public function equipment() { return $this->data['equipment']; }
	public function nutrition() { return $this->data['nutrition']; }
	public function rating() { return $this->data['rating']; }
	public function id() { return $this->meta( 'id', 0 ); }
	public function post_status() { return $this->meta( 'post_status', '' ); }
	public function parent_post_id() { return $this->meta( 'parent_post_id', 0 ); }
	public function video_id() { return $this->data['video_id']; }
	public function video_embed() { return $this->data['video_embed']; }
	public function video_metadata() { return $this->meta( 'video_metadata', array() ); }

	/** Read local attachment metadata only; never fetch remote images. */
	public function image_dimensions() {
		$metadata = is_numeric( $this->image_id() ) ? wp_get_attachment_metadata( $this->image_id() ) : false;
		return array(
			'width' => is_array( $metadata ) && isset( $metadata['width'] ) ? intval( $metadata['width'] ) : 0,
			'height' => is_array( $metadata ) && isset( $metadata['height'] ) ? intval( $metadata['height'] ) : 0,
		);
	}

	/**
	 * Get recipe data.
	 *
	 * @since	5.2.0
	 */
	public function get_data() {
		return $this->data;
	}

	/**
	 * Get recipe data for the manage page.
	 *
	 * @since	5.2.0
	 */
	public function get_data_manage() {
		return $this->data;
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

		// Servings related data.
		$recipe['originalServings'] = $this->servings();
		$recipe['nutritionServings'] = $this->servings_nutrition();
		
		$parsed_servings = WPRM_Recipe_Parser::parse_quantity( $this->servings() );
		$recipe['originalServingsParsed'] = is_numeric( $parsed_servings ) && 0 < $parsed_servings ? $parsed_servings : 1;

		$recipe['currentServings'] = $recipe['originalServings'];
		$recipe['currentServingsParsed'] = $recipe['originalServingsParsed'];
		$recipe['currentServingsFormatted'] = $recipe['originalServings'];
		$recipe['currentServingsMultiplier'] = 1;

		$recipe['rating'] = $this->rating();

		return apply_filters( 'wprm_recipe_frontend_data', $recipe, $this );
	}

	/**
	 * Get metadata value.
	 *
	 * @since	5.2.0
	 * @param	mixed $field	Metadata field to retrieve.
	 * @param	mixed $default	Default to return if metadata is not set.
	 */
	public function meta( $field, $default ) {
		if ( isset( $this->data[ $field ] ) ) {
			return $this->data[ $field ];
		}

		return $default;
	}

	/**
	 * Get the recipe author.
	 *
	 * @since	6.0.0
	 */
	public function author() {
		$author = '';

		$display = $this->author_display();
		if ( 'default' === $display ) {
			$display = WPRM_Settings::get( 'recipe_author_display_default' );
		}

		switch ( $display ) {
			case 'disabled':
				// "Don't show": a name still in the field from an earlier choice is not shown, as on a saved recipe.
				$author = '';
				break;
			case 'same':
				$author = WPRM_Settings::get( 'recipe_author_same_name' );
				break;
			default:
				$author = $this->author_name();
		}

		return $author;
	}

	/**
	 * Get the recipe custom author bio.
	 *
	 * @since    9.6.0
	 */
	public function custom_author_bio() {
		return $this->meta( 'author_bio', '' );
	}

	/**
	 * Get the recipe image HTML.
	 *
	 * @since	5.2.0
	 * @param	mixed $size Thumbnail name or size array of the image we want.
	 */
	public function image( $size = 'thumbnail' ) {
		$image_id = $this->image_id();

		if ( 'url' === $image_id ) {
			$css = '';

			$width = is_array( $size ) ? $size[0] : get_option( $size . '_size_w' );
			if ( $width ) {
				$css = 'max-width: ' . $width . 'px; height: auto;';
			}
			$style = WPRM_Shortcode_Helper::get_inline_style( $css );
			
			$img = '<img src="' . esc_url( $this->image_url() ) . '" alt="' . esc_attr( $this->name() ) .'"' . $style . '/>';

			// Disable external recipe image pinning.
			if ( $this->parent_external() && WPRM_Settings::get( 'pinterest_nopin_external_roundup_image' ) ) {
				$img = str_ireplace( '<img ', '<img data-pin-nopin="true" ', $img );
			}

			return $img;
		}

		$img = wp_get_attachment_image( $image_id, $size );

		// Prevent stretching of recipe image in Gutenberg Preview.
		if ( WPRM_Context::is_gutenberg_preview() ) {
			$image_data = $this->image_data( $size );
			if ( $image_data[1] ) {
				$style = 'max-width: ' . $image_data[1] . 'px; height: auto;';
				$img = WPRM_Shortcode_Helper::add_inline_style( $img, $style );
			}
		}

		// Disable external recipe image pinning.
		if ( $this->parent_external() && WPRM_Settings::get( 'pinterest_nopin_external_roundup_image' ) ) {
			$img = str_ireplace( '<img ', '<img data-pin-nopin="true" ', $img );
		}

		// Clickable images (but not in Gutenberg Preview).
		if ( WPRM_Settings::get( 'recipe_image_clickable' ) && ! WPRM_Context::is_gutenberg_preview() ) {
			$full_image_url = $this->image_url( 'full' );
			if ( $full_image_url ) {
				$img = '<a href="' . esc_url( $full_image_url) . '" aria-label="' . __( 'Open recipe image in full size', 'wp-recipe-maker' ) . '">' . $img . '</a>';
			}
		}

		return $img;
	}

	/**
	 * Get the recipe image ID.
	 *
	 * @since	5.8.0
	 * @param	mixed $size Thumbnail name or size array of the image we want.
	 */
	public function image_id() {
		$image_id = $this->data['image_id'];

		if ( ! $image_id ) {
			$image_url = $this->data['image_url'];

			if ( $image_url ) {
				return 'url';
			}
		}

		return $image_id;
	}

	/**
	 * Get the recipe image data.
	 *
	 * @since	5.2.0
	 * @param	mixed $size Thumbnail name or size array of the image we want.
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
	 * Get the recipe ingredients without nested groups.
	 *
	 * @since    1.0.0
	 */
	public function ingredients_without_groups() {
		$ingredients = $this->ingredients();
		$ingredients_without_groups = array();

		foreach ( $ingredients as $ingredient_group ) {
			if ( isset( $ingredient_group['ingredients'] ) && is_array( $ingredient_group['ingredients'] ) ) {
				$ingredients_without_groups = array_merge( $ingredients_without_groups, $ingredient_group['ingredients'] );				
			}
		}

		return $ingredients_without_groups;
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
	 * Get the recipe tags for a certain tag type.
	 *
	 * @since	5.8.0
	 * @param	mixed $taxonomy Taxonomy to get the tags for.
	 */
	public function tags( $taxonomy ) {
		$tags = $this->data['tags'];
		return isset( $tags[ $taxonomy] ) ? $tags[ $taxonomy ] : array();
	}

	/**
	 * Get the recipe video.
	 *
	 * @since	5.8.0
	 */
	public function video() {
		$output = '';
		if ( $this->video_embed() ) {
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
	 * Get the parent post name.
	 *
	 * @since    10.2.0
	 */
	public function parent_post_name() {
		return $this->meta( 'parent_post_name', '' );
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
	 * Replace placeholders in text with details from this recipe.
	 *
	 * @since	8.0.0
	 * @param	string $text Text to replace the placeholders in.
	 */
	public function replace_placeholders( $text ) {
		return WPRM_Placeholder::replace_recipe_placeholders( $this, $text );
	}

	/**
	 * Get the optional nutritional portion count for the complete base recipe.
	 *
	 * @return float|false
	 */
	public function servings_nutrition() {
		return WPRM_Nutrition::parse_servings( $this->meta( 'servings_nutrition', false ) );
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
	 * Catch all other recipe function calls.
	 *
	 * @since	5.2.0
	 */
	public function __call( $name, $arguments ) {
		if ( isset( $this->data[ $name ] ) ) {
			return $this->data[ $name ];
		}

		return false;
	}
}
