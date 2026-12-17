<?php
/**
 * Agent-friendly read projection of a recipe, used by the abilities.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/abilities
 */

/**
 * Agent-friendly read projection of a recipe, used by the abilities.
 *
 * Text is plain text, times are in minutes and unknown values are null instead of zero.
 * This is a stable read contract, not an editing payload: never save it back as recipe data.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/abilities
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Ability_Recipe_Projection {
	/**
	 * Recipe meta outside the wprm_ prefix that is part of the editable recipe: the nutrition
	 * calculation stored by Premium (WPRMP_Nutrition_Calculation). A save that only changes it is a
	 * new version too, so a save from an editor opened before is caught.
	 *
	 * @since    20.0.0
	 */
	const VERSION_EXTRA_META = array( 'wprmp_nutrition_calculation' );

	/**
	 * Recipe meta that is derived from other data or visitor activity. Changing it
	 * doesn't change the editable recipe, so it's left out of the version.
	 *
	 * @since    20.0.0
	 */
	const VERSION_IGNORED_META = array( 'wprm_seo', 'wprm_seo_priority', 'wprm_rating', 'wprm_rating_average', 'wprm_rating_count', 'wprm_rating_no_text_comments', 'wprm_instacart_combinations' );

	/**
	 * Inline WPRM shortcodes that get resolved to readable text. Other shortcodes are left as they are.
	 *
	 * @since    20.0.0
	 */
	const INLINE_SHORTCODES = array( 'wprm-temperature', 'wprm-ingredient', 'wprm-glossary', 'wprm-pan-size', 'wprm-condition', 'adjustable', 'timer' );

	/**
	 * Get the recipe summary used in recipe lists.
	 *
	 * @since    20.0.0
	 * @param    WPRM_Recipe $recipe Recipe to project.
	 */
	public static function summary( $recipe ) {
		$nutrition = self::nutrition( $recipe );

		return array(
			'id' => intval( $recipe->id() ),
			'version' => self::version( $recipe ),
			'name' => self::to_plain_text( $recipe->name() ),
			'status' => (string) $recipe->post_status(),
			'type' => self::type( $recipe ),
			'permalink' => self::permalink( $recipe ),
			'edit_url' => self::edit_url( $recipe ),
			'image_url' => self::nullable_string( $recipe->image_url( 'full' ) ),
			'date' => self::post_date( $recipe, 'date' ),
			'modified' => self::post_date( $recipe, 'modified' ),
			'servings' => self::positive_number( $recipe->servings() ),
			'servings_unit' => self::to_plain_text( $recipe->servings_unit() ),
			'servings_unit_plural' => self::to_plain_text( $recipe->servings_unit_plural() ),
			'times' => self::times( $recipe ),
			'tags' => self::tags( $recipe ),
			'rating' => self::rating( $recipe ),
			'nutrition' => array(
				'present' => $nutrition['present'],
			),
			'seo' => self::seo( $recipe ),
		);
	}

	/**
	 * Get the full recipe projection.
	 *
	 * @since    20.0.0
	 * @param    WPRM_Recipe $recipe Recipe to project.
	 */
	public static function full( $recipe ) {
		$data = self::summary( $recipe );
		$version = $data['version'];

		$data['summary'] = self::to_plain_text( $recipe->summary(), $recipe );
		$data['cost'] = self::to_plain_text( $recipe->cost(), $recipe );
		$language = $recipe->language();
		$data['language'] = is_string( $language ) && '' !== $language ? $language : null;
		$data['parent_post'] = self::parent_post( $recipe );
		$data['equipment'] = self::equipment( $recipe, $version );
		$data['ingredient_groups'] = self::ingredient_groups( $recipe, $version );
		$data['instruction_groups'] = self::instruction_groups( $recipe, $version );
		$data['notes'] = self::to_plain_text( $recipe->notes(), $recipe );
		$data['nutrition'] = self::nutrition( $recipe );

		return $data;
	}

	/**
	 * Get an opaque version of the editable recipe state. Changes whenever the recipe,
	 * its status, its taxonomy terms or any of its own meta change, but not for derived
	 * data like SEO results and ratings. Doesn't depend on the modified timestamp alone.
	 *
	 * @since    20.0.0
	 * @param    WPRM_Recipe $recipe Recipe to get the version for.
	 */
	public static function version( $recipe ) {
		$post = get_post( $recipe->id() );

		if ( ! $post ) {
			return '';
		}

		$meta = array();
		foreach ( (array) get_post_meta( $post->ID ) as $key => $values ) {
			$key = (string) $key;
			$is_recipe_meta = '_thumbnail_id' === $key || 0 === strpos( $key, 'wprm_' ) || in_array( $key, self::VERSION_EXTRA_META, true );
			$is_derived = in_array( $key, self::VERSION_IGNORED_META, true ) || 0 === strpos( $key, 'wprm_video_metadata' );

			if ( $is_recipe_meta && ! $is_derived ) {
				$meta[ $key ] = $values;
			}
		}
		ksort( $meta );

		$terms = array();
		foreach ( array_keys( WPRM_Taxonomies::get_taxonomies( true ) ) as $taxonomy ) {
			$object_terms = get_the_terms( $post->ID, $taxonomy );
			$term_ids = is_array( $object_terms ) ? array_map( 'intval', wp_list_pluck( $object_terms, 'term_id' ) ) : array();
			sort( $term_ids );
			$terms[ $taxonomy ] = $term_ids;
		}
		ksort( $terms );

		$state = array(
			'post' => array(
				$post->post_status,
				$post->post_title,
				$post->post_content,
				$post->post_excerpt,
				$post->post_name,
				$post->post_password,
				$post->post_parent,
				$post->post_author,
				$post->post_date_gmt,
				$post->post_modified_gmt,
			),
			'meta' => $meta,
			'terms' => $terms,
		);

		return 'v1-' . substr( hash( 'sha256', serialize( $state ) ), 0, 32 );
	}

	/**
	 * Convert recipe HTML to plain text. Paragraphs and list items become line breaks,
	 * entities are decoded and supported inline WPRM shortcodes are resolved without
	 * running any shortcode callbacks.
	 *
	 * @since    20.0.0
	 * @param    mixed       $html   HTML to convert.
	 * @param    WPRM_Recipe $recipe Optional recipe the text belongs to.
	 */
	public static function to_plain_text( $html, $recipe = null ) {
		if ( is_int( $html ) || is_float( $html ) ) {
			$html = (string) $html;
		}
		if ( ! is_string( $html ) || '' === $html ) {
			return '';
		}

		$text = self::resolve_inline_shortcodes( $html, $recipe );

		// Whitespace in HTML source isn't meaningful, only the tags below create line breaks.
		$text = preg_replace( '/[ \t\r\n]+/', ' ', $text );
		$text = preg_replace( '/<br\s*\/?>/i', "\n", $text );
		$text = preg_replace( '/<li\b[^>]*>/i', "\n- ", $text );
		$text = preg_replace( '/<\/(p|div|h[1-6]|ul|ol|blockquote|table|tr)>/i', "\n\n", $text );
		$text = wp_strip_all_tags( $text );
		$text = html_entity_decode( $text, ENT_QUOTES | ENT_HTML5, 'UTF-8' );
		$text = str_replace( "\xC2\xA0", ' ', $text );
		$text = preg_replace( "/[ \t\r]+/", ' ', $text );
		$text = preg_replace( "/ *\n */", "\n", $text );
		$text = preg_replace( "/\n{3,}/", "\n\n", $text );

		return trim( $text );
	}

	/**
	 * Replace supported inline WPRM shortcodes with their readable text.
	 *
	 * @since    20.0.0
	 * @param    string      $text   Text to resolve the shortcodes in.
	 * @param    WPRM_Recipe $recipe Optional recipe the text belongs to.
	 */
	public static function resolve_inline_shortcodes( $text, $recipe = null ) {
		if ( false === strpos( $text, '[' ) ) {
			return $text;
		}

		$pattern = '/' . get_shortcode_regex( self::INLINE_SHORTCODES ) . '/';
		$callback = function( $match ) use ( $recipe ) {
			// Escaped shortcode like [[timer]].
			if ( '[' === $match[1] && ']' === $match[6] ) {
				return substr( $match[0], 1, -1 );
			}

			$atts = shortcode_parse_atts( $match[3] );
			$atts = is_array( $atts ) ? $atts : array();
			$content = isset( $match[5] ) ? $match[5] : '';

			switch ( $match[2] ) {
				case 'wprm-temperature':
					$value = isset( $atts['value'] ) ? trim( (string) $atts['value'] ) : '';
					$unit = strtoupper( isset( $atts['unit'] ) ? (string) $atts['unit'] : (string) WPRM_Settings::get( 'default_temperature_unit' ) );
					return '' === $value ? '' : $value . ( in_array( $unit, array( 'C', 'F' ), true ) ? ' °' . $unit : '' );
				case 'wprm-ingredient':
					return isset( $atts['text'] ) ? (string) $atts['text'] : '';
				case 'wprm-glossary':
					if ( '' !== $content ) {
						return $content;
					}
					$term = isset( $atts['id'] ) && intval( $atts['id'] ) ? get_term( intval( $atts['id'] ), 'wprm_glossary_term' ) : false;
					return $term && ! is_wp_error( $term ) ? $term->name : '';
				case 'wprm-pan-size':
					return $recipe && method_exists( 'WPRM_Shortcode_Other', 'get_pan_size_text' ) ? (string) WPRM_Shortcode_Other::get_pan_size_text( $recipe ) : '';
				default:
					// Conditions, timers and adjustable quantities wrap readable content.
					return $content;
			}
		};

		// Resolve nested shortcodes, like a timer inside a condition.
		for ( $i = 0; $i < 5; $i++ ) {
			$resolved = preg_replace_callback( $pattern, $callback, $text );

			if ( null === $resolved || $resolved === $text ) {
				break;
			}
			$text = $resolved;
		}

		return $text;
	}

	/**
	 * Get the stored nutrition, its units and the serving it describes.
	 *
	 * @since    20.0.0
	 * @param    WPRM_Recipe $recipe Recipe to get the nutrition for.
	 */
	public static function nutrition( $recipe ) {
		$stored = $recipe->nutrition();
		$stored = is_array( $stored ) ? $stored : array();
		$fields = WPRM_Nutrition::get_fields( true );

		$values = array();
		foreach ( $stored as $nutrient => $value ) {
			if ( 'serving_size' === $nutrient || 'serving_unit' === $nutrient || ! is_numeric( $value ) ) {
				continue;
			}

			$field = isset( $fields[ $nutrient ] ) && is_array( $fields[ $nutrient ] ) ? $fields[ $nutrient ] : array();
			$values[ (string) $nutrient ] = array(
				'value' => floatval( $value ),
				'unit' => isset( $field['unit'] ) && '' !== $field['unit'] ? (string) $field['unit'] : null,
				'label' => isset( $field['label'] ) ? (string) $field['label'] : (string) $nutrient,
			);
		}

		$servings = self::positive_number( $recipe->servings() );
		$nutrition_servings = $recipe->servings_nutrition();

		if ( $nutrition_servings ) {
			$servings_per_recipe = floatval( $nutrition_servings );
			$source = 'nutrition_servings';
		} elseif ( null !== $servings ) {
			$servings_per_recipe = $servings;
			$source = 'recipe_servings';
		} else {
			$servings_per_recipe = null;
			$source = 'unknown';
		}

		$serving_size = isset( $stored['serving_size'] ) && is_numeric( $stored['serving_size'] ) && 0 < floatval( $stored['serving_size'] ) ? floatval( $stored['serving_size'] ) : null;
		$serving_unit = isset( $stored['serving_unit'] ) && is_string( $stored['serving_unit'] ) ? trim( $stored['serving_unit'] ) : '';
		if ( '' === $serving_unit && null !== $serving_size ) {
			$serving_unit = trim( (string) WPRM_Settings::get( 'nutrition_default_serving_unit' ) );
		}

		return array(
			'present' => ! empty( $values ),
			'basis' => array(
				'type' => 'per_nutritional_serving',
				'servings_per_recipe' => $servings_per_recipe,
				'servings_source' => $source,
				'serving_size' => $serving_size,
				'serving_unit' => '' !== $serving_unit ? $serving_unit : null,
			),
			'values' => (object) $values,
		);
	}

	/**
	 * Get the SEO check result with readable, actionable issues.
	 *
	 * @since    20.0.0
	 * @param    WPRM_Recipe $recipe Recipe to get the SEO result for.
	 */
	public static function seo( $recipe ) {
		$seo = $recipe->seo();

		if ( ! is_array( $seo ) || WPRM_Seo_Checker::is_outdated( $seo ) || ! isset( $seo['type'] ) || 'missing' === $seo['type'] ) {
			return array(
				'status' => 'unassessed',
				'type' => 'missing',
				'issues' => array(),
				'notes' => array( __( 'The SEO check has not run for this recipe with the current settings yet.', 'wp-recipe-maker' ) ),
			);
		}

		$type = in_array( $seo['type'], array( 'bad', 'warning', 'rating', 'good', 'other' ), true ) ? $seo['type'] : 'other';
		$fix_urls = WPRM_Seo_Checker::get_fix_urls( $recipe );

		$issues = array();
		$stored_issues = isset( $seo['issues'] ) && is_array( $seo['issues'] ) ? $seo['issues'] : array();
		foreach ( $stored_issues as $issue ) {
			if ( ! is_array( $issue ) || ! isset( $issue['id'] ) ) {
				continue;
			}

			$target = isset( $issue['target'] ) && is_string( $issue['target'] ) ? $issue['target'] : '';
			$issues[] = array(
				'code' => (string) $issue['id'],
				'level' => isset( $issue['level'] ) ? (string) $issue['level'] : 'recommended',
				'field' => self::seo_issue_field( $issue['id'] ),
				'message' => self::seo_issue_message( $issue, $recipe ),
				'fix_url' => $target && isset( $fix_urls[ $target ] ) ? (string) $fix_urls[ $target ] : null,
			);
		}

		$notes = array();
		if ( 'other' === $type ) {
			$notes[] = __( 'No recipe metadata is output because this recipe has the "Other" type.', 'wp-recipe-maker' );
		} else {
			$notes = self::seo_notes( $recipe );
		}

		if ( 'other' === $type ) {
			$status = 'not_applicable';
		} else {
			$status = $issues ? 'issues' : 'good';
		}

		return array(
			'status' => $status,
			'type' => $type,
			'issues' => $issues,
			'notes' => array_values( array_filter( $notes ) ),
		);
	}

	/**
	 * Get the informational SEO notes. Built from the current recipe state instead of copying
	 * the stored notes, as those can contain the title of a parent post the user can't read.
	 *
	 * @since    20.0.0
	 * @param    WPRM_Recipe $recipe Recipe to get the notes for.
	 */
	private static function seo_notes( $recipe ) {
		$notes = array();

		// Same conditions as WPRM_Seo_Checker::check_eligibility().
		if ( 'public' === WPRM_Settings::get( 'post_type_structure' ) ) {
			if ( 'publish' !== $recipe->post_status() ) {
				$notes[] = __( 'Metadata will be output once this recipe is published.', 'wp-recipe-maker' );
			}
		} else {
			$parent_post_id = intval( $recipe->parent_post_id() );
			$parent_post = $parent_post_id ? get_post( $parent_post_id ) : null;

			if ( $parent_post && WPRM_POST_TYPE !== $parent_post->post_type && ! in_array( $parent_post->post_status, array( 'publish', 'trash' ), true ) ) {
				$readable_parent = self::parent_post( $recipe );

				if ( $readable_parent ) {
					$title = '' !== $readable_parent['title'] ? $readable_parent['title'] : '#' . $parent_post_id;
					/* translators: %s: title of the post the recipe is in. */
					$notes[] = sprintf( __( 'Metadata will be output once "%s" is published.', 'wp-recipe-maker' ), $title );
				} else {
					$notes[] = __( 'Metadata will be output once the post this recipe is in is published.', 'wp-recipe-maker' );
				}
			}
		}

		// Only adds a note while the video details are still being fetched.
		WPRM_Seo_Checker::check_video( $recipe, $notes );

		return $notes;
	}

	/**
	 * Get the recipe field an SEO issue is about.
	 *
	 * @since    20.0.0
	 * @param    string $code SEO issue ID.
	 */
	private static function seo_issue_field( $code ) {
		$fields = array(
			'image_size' => 'image',
			'rating' => 'rating',
			'ratings_disabled' => 'rating',
			'not_in_post' => 'parent_post',
			'not_first_recipe' => 'parent_post',
			'video_unavailable' => 'video',
			'video_name' => 'video',
			'video_image' => 'video',
			'video_upload_date' => 'video',
			'video_description' => 'video',
		);

		if ( isset( $fields[ $code ] ) ) {
			return $fields[ $code ];
		}

		return in_array( $code, array( 'summary', 'servings', 'times', 'ingredients', 'instructions', 'course', 'cuisine', 'keyword', 'calories', 'name', 'image', 'cost', 'equipment' ), true ) ? $code : null;
	}

	/**
	 * Get a readable message for a stored SEO issue.
	 *
	 * @since    20.0.0
	 * @param    array       $issue  Stored SEO issue.
	 * @param    WPRM_Recipe $recipe Recipe the issue belongs to.
	 */
	private static function seo_issue_message( $issue, $recipe ) {
		$code = (string) $issue['id'];
		$howto = 'howto' === $recipe->type();

		switch ( $code ) {
			case 'rating':
				return __( 'There are no ratings for this recipe yet.', 'wp-recipe-maker' );
			case 'ratings_disabled':
				return __( 'Star ratings are turned off, so this recipe can\'t get any ratings. Turn on comment ratings or user ratings on the settings page.', 'wp-recipe-maker' );
			case 'not_in_post':
				return __( 'This recipe isn\'t in any post yet, so Google can\'t see its recipe metadata. Add it to a post to fix this. Already in a post? Use "Find Parent Posts" on the WP Recipe Maker > Tools page.', 'wp-recipe-maker' );
			case 'not_first_recipe':
				return __( 'No metadata is output for this recipe because it isn\'t the first recipe in its parent post and the "Only show metadata for first recipe" setting is enabled.', 'wp-recipe-maker' );
			case 'image_size':
				$width = isset( $issue['data']['width'] ) ? intval( $issue['data']['width'] ) : 0;
				$recommended = isset( $issue['data']['recommended'] ) ? intval( $issue['data']['recommended'] ) : WPRM_Seo_Checker::RECOMMENDED_IMAGE_WIDTH;
				/* translators: %1$d: image width, %2$d: recommended minimum width. */
				return sprintf( __( 'Your image is %1$dpx wide. Google recommends images that are at least %2$dpx wide for large previews in Search and Discover.', 'wp-recipe-maker' ), $width, $recommended );
			case 'video_unavailable':
				return __( 'Your video is left out of the metadata because its details (name, thumbnail or upload date) could not be retrieved. Check the video or use "Refresh Video Metadata" on the WP Recipe Maker > Tools page.', 'wp-recipe-maker' );
		}

		$labels = array(
			'name' => __( 'Name', 'wp-recipe-maker' ),
			'image' => __( 'Image', 'wp-recipe-maker' ),
			'summary' => $howto ? __( 'Description', 'wp-recipe-maker' ) : __( 'Summary', 'wp-recipe-maker' ),
			'servings' => __( 'Servings', 'wp-recipe-maker' ),
			'times' => $howto ? __( 'Total Time', 'wp-recipe-maker' ) : __( 'Times', 'wp-recipe-maker' ),
			'ingredients' => $howto ? __( 'Materials', 'wp-recipe-maker' ) : __( 'Ingredients', 'wp-recipe-maker' ),
			'instructions' => __( 'Instructions', 'wp-recipe-maker' ),
			'equipment' => __( 'Equipment', 'wp-recipe-maker' ),
			'cost' => __( 'Estimated Cost', 'wp-recipe-maker' ),
			'course' => __( 'Course', 'wp-recipe-maker' ),
			'cuisine' => __( 'Cuisine', 'wp-recipe-maker' ),
			'keyword' => __( 'Keyword', 'wp-recipe-maker' ),
			'calories' => __( 'Calories', 'wp-recipe-maker' ),
			'video_name' => __( 'Video name', 'wp-recipe-maker' ),
			'video_image' => __( 'Video image', 'wp-recipe-maker' ),
			'video_upload_date' => __( 'Video upload date', 'wp-recipe-maker' ),
			'video_description' => __( 'Video description', 'wp-recipe-maker' ),
		);
		$label = isset( $labels[ $code ] ) ? $labels[ $code ] : $code;

		if ( isset( $issue['level'] ) && 'required' === $issue['level'] ) {
			/* translators: %s: name of the recipe field. */
			return sprintf( __( 'Missing required field: %s', 'wp-recipe-maker' ), $label );
		}

		/* translators: %s: name of the recipe field. */
		return sprintf( __( 'Missing recommended field: %s', 'wp-recipe-maker' ), $label );
	}

	/**
	 * Get the recipe times in minutes. Unset times are null, unless set to display as zero.
	 *
	 * @since    20.0.0
	 * @param    WPRM_Recipe $recipe Recipe to get the times for.
	 */
	public static function times( $recipe ) {
		$minutes = function( $value, $zero = false ) {
			$value = intval( $value );

			if ( 0 < $value ) {
				return $value;
			}

			return $zero ? 0 : null;
		};

		return array(
			'prep' => $minutes( $recipe->prep_time(), $recipe->prep_time_zero() ),
			'cook' => $minutes( $recipe->cook_time(), $recipe->cook_time_zero() ),
			'custom' => $minutes( $recipe->custom_time(), $recipe->custom_time_zero() ),
			'custom_label' => self::to_plain_text( $recipe->custom_time_label() ),
			'custom_times' => array_map( function( $time ) use ( $minutes ) {
				return array(
					'label' => self::to_plain_text( $time['label'] ),
					'minutes' => $minutes( $time['time'], $time['zero'] ),
				);
			}, $recipe->custom_times() ),
			'total' => $minutes( $recipe->total_time() ),
		);
	}

	/**
	 * Get the recipe tag names, keyed by taxonomy key without the wprm_ prefix.
	 *
	 * @since    20.0.0
	 * @param    WPRM_Recipe $recipe Recipe to get the tags for.
	 */
	public static function tags( $recipe ) {
		$tags = array();

		foreach ( WPRM_Taxonomies::get_taxonomies() as $taxonomy => $options ) {
			$key = substr( $taxonomy, 5 );
			$tags[ $key ] = array_values( array_map( function( $term ) {
				return self::to_plain_text( $term->name );
			}, $recipe->tags( $key ) ) );
		}

		return (object) $tags;
	}

	/**
	 * Get the stored rating summary.
	 *
	 * @since    20.0.0
	 * @param    WPRM_Recipe $recipe Recipe to get the rating for.
	 */
	public static function rating( $recipe ) {
		$rating = $recipe->rating();

		return array(
			'average' => isset( $rating['average'] ) ? floatval( $rating['average'] ) : 0.0,
			'count' => isset( $rating['count'] ) ? intval( $rating['count'] ) : 0,
		);
	}

	/**
	 * Get the parent post, if the current user is allowed to see it.
	 *
	 * @since    20.0.0
	 * @param    WPRM_Recipe $recipe Recipe to get the parent post for.
	 */
	public static function parent_post( $recipe ) {
		$parent_post_id = intval( $recipe->parent_post_id() );
		$parent_post = $parent_post_id ? get_post( $parent_post_id ) : null;

		if ( ! $parent_post || 'trash' === $parent_post->post_status || ! current_user_can( 'read_post', $parent_post_id ) ) {
			return null;
		}

		return array(
			'id' => $parent_post_id,
			'title' => self::to_plain_text( $parent_post->post_title ),
			'url' => self::nullable_string( get_permalink( $parent_post ) ),
			'status' => (string) $parent_post->post_status,
		);
	}

	/**
	 * Get the grouped ingredients with row identifiers.
	 *
	 * @since    20.0.0
	 * @param    WPRM_Recipe $recipe  Recipe to get the ingredients for.
	 * @param    string      $version Recipe version, for legacy row identifiers.
	 */
	public static function ingredient_groups( $recipe, $version ) {
		$groups = self::normalize_groups( $recipe->ingredients(), 'ingredients' );
		$uid_counts = self::count_uids( $groups, 'ingredients' );

		$output = array();
		foreach ( $groups as $group_index => $group ) {
			$ingredients = array();

			foreach ( $group['ingredients'] as $index => $ingredient ) {
				$ingredients[] = array(
					'row_id' => self::row_id( 'ingredient', $ingredient, $uid_counts, $group_index . '-' . $index, $version ),
					'amount' => self::to_plain_text( isset( $ingredient['amount'] ) ? $ingredient['amount'] : '', $recipe ),
					'unit' => self::to_plain_text( isset( $ingredient['unit'] ) ? $ingredient['unit'] : '', $recipe ),
					'name' => self::to_plain_text( isset( $ingredient['name'] ) ? $ingredient['name'] : '', $recipe ),
					'notes' => self::to_plain_text( isset( $ingredient['notes'] ) ? $ingredient['notes'] : '', $recipe ),
					'linked_data' => WPRM_Ability_Recipe_Rows::linked_data( $ingredient ),
				);
			}

			$output[] = array(
				'row_id' => self::row_id( 'ingredient-group', $group, $uid_counts, (string) $group_index, $version ),
				'name' => self::to_plain_text( isset( $group['name'] ) ? $group['name'] : '', $recipe ),
				'ingredients' => $ingredients,
			);
		}

		return $output;
	}

	/**
	 * Get the grouped instructions and tips with row identifiers.
	 *
	 * @since    20.0.0
	 * @param    WPRM_Recipe $recipe  Recipe to get the instructions for.
	 * @param    string      $version Recipe version, for legacy row identifiers.
	 */
	public static function instruction_groups( $recipe, $version ) {
		$groups = self::normalize_groups( $recipe->instructions(), 'instructions' );
		$uid_counts = self::count_uids( $groups, 'instructions' );

		$output = array();
		foreach ( $groups as $group_index => $group ) {
			$steps = array();

			foreach ( $group['instructions'] as $index => $instruction ) {
				$steps[] = array(
					'row_id' => self::row_id( 'instruction', $instruction, $uid_counts, $group_index . '-' . $index, $version ),
					'type' => isset( $instruction['type'] ) && 'tip' === $instruction['type'] ? 'tip' : 'instruction',
					'name' => self::to_plain_text( isset( $instruction['name'] ) ? $instruction['name'] : '', $recipe ),
					'text' => self::to_plain_text( isset( $instruction['text'] ) ? $instruction['text'] : '', $recipe ),
				);
			}

			$output[] = array(
				'row_id' => self::row_id( 'instruction-group', $group, $uid_counts, (string) $group_index, $version ),
				'name' => self::to_plain_text( isset( $group['name'] ) ? $group['name'] : '', $recipe ),
				'steps' => $steps,
			);
		}

		return $output;
	}

	/**
	 * Get the equipment with row identifiers.
	 *
	 * @since    20.0.0
	 * @param    WPRM_Recipe $recipe  Recipe to get the equipment for.
	 * @param    string      $version Recipe version, for legacy row identifiers.
	 */
	public static function equipment( $recipe, $version ) {
		// equipment() fills in missing UIDs in memory, so check the stored ones for row identity.
		$stored = array_values( $recipe->meta_array( 'wprm_equipment', 'equipment' ) );
		$uid_counts = self::count_uids( array( array( 'uid' => -1, 'items' => $stored ) ), 'items' );

		$output = array();
		foreach ( array_values( (array) $recipe->equipment() ) as $index => $equipment ) {
			if ( ! is_array( $equipment ) ) {
				continue;
			}

			$stored_row = isset( $stored[ $index ] ) && is_array( $stored[ $index ] ) ? $stored[ $index ] : array();
			$output[] = array(
				'row_id' => self::row_id( 'equipment', $stored_row, $uid_counts, (string) $index, $version ),
				'name' => self::to_plain_text( isset( $equipment['name'] ) ? $equipment['name'] : '', $recipe ),
				'amount' => self::to_plain_text( isset( $equipment['amount'] ) ? $equipment['amount'] : '', $recipe ),
				'notes' => self::to_plain_text( isset( $equipment['notes'] ) ? $equipment['notes'] : '', $recipe ),
			);
		}

		return $output;
	}

	/**
	 * Make sure groups and their items are arrays.
	 *
	 * @since    20.0.0
	 * @param    mixed  $groups    Stored groups.
	 * @param    string $items_key Key of the items in each group.
	 */
	private static function normalize_groups( $groups, $items_key ) {
		$normalized = array();

		foreach ( is_array( $groups ) ? array_values( $groups ) : array() as $group ) {
			if ( ! is_array( $group ) ) {
				continue;
			}

			$items = isset( $group[ $items_key ] ) && is_array( $group[ $items_key ] ) ? $group[ $items_key ] : array();
			$group[ $items_key ] = array_values( array_filter( $items, 'is_array' ) );
			$normalized[] = $group;
		}

		return $normalized;
	}

	/**
	 * Count how often each stored UID is used by groups and their items, which share one UID space.
	 *
	 * @since    20.0.0
	 * @param    array  $groups    Normalized groups.
	 * @param    string $items_key Key of the items in each group.
	 */
	public static function count_uids( $groups, $items_key ) {
		$counts = array();

		foreach ( $groups as $group ) {
			$rows = array_merge( array( $group ), isset( $group[ $items_key ] ) && is_array( $group[ $items_key ] ) ? $group[ $items_key ] : array() );

			foreach ( $rows as $row ) {
				$uid = self::stored_uid( $row );

				if ( null !== $uid ) {
					$counts[ $uid ] = isset( $counts[ $uid ] ) ? $counts[ $uid ] + 1 : 1;
				}
			}
		}

		return $counts;
	}

	/**
	 * Get the valid stored UID of a row.
	 *
	 * @since    20.0.0
	 * @param    mixed $row Stored row.
	 */
	private static function stored_uid( $row ) {
		if ( ! is_array( $row ) || ! isset( $row['uid'] ) ) {
			return null;
		}

		$uid = $row['uid'];
		if ( is_int( $uid ) && 0 <= $uid ) {
			return $uid;
		}
		if ( is_string( $uid ) && ctype_digit( $uid ) ) {
			return intval( $uid );
		}

		return null;
	}

	/**
	 * Get an opaque row identifier. Rows with a valid unique stored UID keep the same identifier
	 * across versions. Other rows get a position-based identifier that is only valid for this version.
	 * Reading never saves new UIDs.
	 *
	 * @since    20.0.0
	 * @param    string $prefix     Row type prefix.
	 * @param    array  $row        Stored row.
	 * @param    array  $uid_counts UID usage counts from count_uids().
	 * @param    string $position   Position of the row, used for legacy rows.
	 * @param    string $version    Recipe version.
	 */
	public static function row_id( $prefix, $row, $uid_counts, $position, $version ) {
		$uid = self::stored_uid( $row );

		if ( null !== $uid && isset( $uid_counts[ $uid ] ) && 1 === $uid_counts[ $uid ] ) {
			return $prefix . '-' . $uid;
		}

		return $prefix . '-legacy-' . $position . '@' . substr( preg_replace( '/^v\d+-/', '', $version ), 0, 8 );
	}

	/**
	 * Get the recipe type, using "other" for unknown values like the SEO checker does.
	 *
	 * @since    20.0.0
	 * @param    WPRM_Recipe $recipe Recipe to get the type for.
	 */
	private static function type( $recipe ) {
		$type = $recipe->type();
		return in_array( $type, array( 'food', 'howto', 'other' ), true ) ? $type : 'other';
	}

	/**
	 * Get the public URL of the recipe, without revealing a parent post the user can't read.
	 *
	 * @since    20.0.0
	 * @param    WPRM_Recipe $recipe Recipe to get the URL for.
	 */
	private static function permalink( $recipe ) {
		$parent_post_id = intval( $recipe->parent_post_id() );

		if ( $parent_post_id && ! self::parent_post( $recipe ) ) {
			// WPRM_Post_Type::recipe_permalink() points recipe URLs to the parent post, unless the recipe URL has priority.
			$own_permalink = 'public' === WPRM_Settings::get( 'post_type_structure' ) && 'recipe' === WPRM_Settings::get( 'post_type_permalink_priority' );
			return $own_permalink ? self::nullable_string( get_permalink( $recipe->id() ) ) : null;
		}

		return self::nullable_string( $recipe->permalink( true ) );
	}

	/**
	 * Get the URL to edit the recipe in the WordPress admin.
	 *
	 * @since    20.0.0
	 * @param    WPRM_Recipe $recipe Recipe to get the URL for.
	 */
	private static function edit_url( $recipe ) {
		return add_query_arg( array(
			'page' => 'wprm_manage',
			'action' => 'edit',
			'recipe_id' => $recipe->id(),
		), admin_url( 'admin.php' ) );
	}

	/**
	 * Get a post date as an ISO 8601 date in UTC.
	 *
	 * @since    20.0.0
	 * @param    WPRM_Recipe $recipe Recipe to get the date for.
	 * @param    string      $field  Either date or modified.
	 */
	private static function post_date( $recipe, $field ) {
		// The local date is always set, the GMT date isn't for drafts.
		$date = get_post_datetime( $recipe->id(), $field, 'local' );
		return $date ? $date->setTimezone( new DateTimeZone( 'UTC' ) )->format( 'Y-m-d\TH:i:s\Z' ) : null;
	}

	/**
	 * Get a positive number, or null for missing and invalid values.
	 *
	 * @since    20.0.0
	 * @param    mixed $value Value to convert.
	 */
	private static function positive_number( $value ) {
		if ( is_string( $value ) ) {
			$value = str_replace( ',', '.', trim( $value ) );
		}

		return is_numeric( $value ) && 0 < floatval( $value ) && is_finite( floatval( $value ) ) ? floatval( $value ) : null;
	}

	/**
	 * Get a non-empty string, or null.
	 *
	 * @since    20.0.0
	 * @param    mixed $value Value to convert.
	 */
	private static function nullable_string( $value ) {
		return is_string( $value ) && '' !== $value ? $value : null;
	}

	/**
	 * Output schema for the recipe summary in lists.
	 *
	 * @since    20.0.0
	 */
	public static function summary_schema() {
		$nullable_string = array( 'type' => array( 'string', 'null' ) );
		$nullable_minutes = array( 'type' => array( 'integer', 'null' ), 'minimum' => 0 );

		$properties = array(
			'id' => array( 'type' => 'integer', 'description' => __( 'Recipe ID.', 'wp-recipe-maker' ) ),
			'version' => array( 'type' => 'string', 'description' => __( 'Opaque version of the editable recipe state. Changes whenever the recipe changes.', 'wp-recipe-maker' ) ),
			'name' => array( 'type' => 'string' ),
			'status' => array( 'type' => 'string', 'description' => __( 'Post status: publish, future, draft, private or pending.', 'wp-recipe-maker' ) ),
			'type' => array( 'type' => 'string', 'enum' => array( 'food', 'howto', 'other' ) ),
			'permalink' => array_merge( $nullable_string, array( 'description' => __( 'Public URL of the recipe or the post it is in, if any.', 'wp-recipe-maker' ) ) ),
			'edit_url' => array( 'type' => 'string', 'description' => __( 'URL to edit the recipe in the WordPress admin.', 'wp-recipe-maker' ) ),
			'image_url' => $nullable_string,
			'date' => array_merge( $nullable_string, array( 'description' => __( 'Post date in UTC (ISO 8601). The publish date for published recipes.', 'wp-recipe-maker' ) ) ),
			'modified' => array_merge( $nullable_string, array( 'description' => __( 'Last modified date in UTC (ISO 8601).', 'wp-recipe-maker' ) ) ),
			'servings' => array( 'type' => array( 'number', 'null' ), 'description' => __( 'Base yield of the recipe, null when not set.', 'wp-recipe-maker' ) ),
			'servings_unit' => array( 'type' => 'string' ),
			'servings_unit_plural' => array( 'type' => 'string', 'description' => __( 'Optional plural of the servings unit, used when there is more than 1 serving. Empty when the servings unit is always used.', 'wp-recipe-maker' ) ),
			'times' => array(
				'type' => 'object',
				'description' => __( 'Times in minutes. Null when not set.', 'wp-recipe-maker' ),
				'properties' => array(
					'prep' => $nullable_minutes,
					'cook' => $nullable_minutes,
					'custom' => $nullable_minutes,
					'custom_label' => array( 'type' => 'string' ),
					'custom_times' => array(
						'type' => 'array',
						'description' => __( 'All custom times in order. custom and custom_label are the first one.', 'wp-recipe-maker' ),
						'items' => array(
							'type' => 'object',
							'properties' => array(
								'label' => array( 'type' => 'string' ),
								'minutes' => $nullable_minutes,
							),
							'required' => array( 'label', 'minutes' ),
							'additionalProperties' => false,
						),
					),
					'total' => $nullable_minutes,
				),
				'required' => array( 'prep', 'cook', 'custom', 'custom_label', 'custom_times', 'total' ),
				'additionalProperties' => false,
			),
			'tags' => array(
				'type' => 'object',
				'description' => __( 'Term names, keyed by taxonomy (for example course, cuisine, keyword).', 'wp-recipe-maker' ),
				'additionalProperties' => array( 'type' => 'array', 'items' => array( 'type' => 'string' ) ),
			),
			'rating' => array(
				'type' => 'object',
				'properties' => array(
					'average' => array( 'type' => 'number' ),
					'count' => array( 'type' => 'integer' ),
				),
				'required' => array( 'average', 'count' ),
				'additionalProperties' => false,
			),
			'nutrition' => array(
				'type' => 'object',
				'properties' => array(
					'present' => array( 'type' => 'boolean', 'description' => __( 'Whether at least one nutrient value is stored. Zero counts as a stored value.', 'wp-recipe-maker' ) ),
				),
				'required' => array( 'present' ),
				'additionalProperties' => false,
			),
			'seo' => self::seo_schema(),
		);

		return array(
			'type' => 'object',
			'properties' => $properties,
			'required' => array_keys( $properties ),
			'additionalProperties' => false,
		);
	}

	/**
	 * Output schema for the full recipe projection.
	 *
	 * @since    20.0.0
	 */
	public static function full_schema() {
		$schema = self::summary_schema();
		$text = array( 'type' => 'string' );

		$schema['properties']['summary'] = array_merge( $text, array( 'description' => __( 'Recipe summary as plain text.', 'wp-recipe-maker' ) ) );
		$schema['properties']['cost'] = array_merge( $text, array( 'description' => __( 'Estimated cost, mostly used for How-to recipes.', 'wp-recipe-maker' ) ) );
		$schema['properties']['language'] = array( 'type' => array( 'string', 'null' ), 'description' => __( 'Language code on multilingual sites.', 'wp-recipe-maker' ) );
		$schema['properties']['parent_post'] = array(
			'type' => array( 'object', 'null' ),
			'description' => __( 'The post the recipe is in. Null when there is none or you are not allowed to see it.', 'wp-recipe-maker' ),
			'properties' => array(
				'id' => array( 'type' => 'integer' ),
				'title' => $text,
				'url' => array( 'type' => array( 'string', 'null' ) ),
				'status' => $text,
			),
			'required' => array( 'id', 'title', 'url', 'status' ),
			'additionalProperties' => false,
		);
		$schema['properties']['equipment'] = array(
			'type' => 'array',
			'items' => array(
				'type' => 'object',
				'properties' => array(
					'row_id' => $text,
					'name' => $text,
					'amount' => $text,
					'notes' => $text,
				),
				'required' => array( 'row_id', 'name', 'amount', 'notes' ),
				'additionalProperties' => false,
			),
		);
		$schema['properties']['ingredient_groups'] = array(
			'type' => 'array',
			'description' => __( 'Ingredient groups in order. The first group often has an empty name.', 'wp-recipe-maker' ),
			'items' => array(
				'type' => 'object',
				'properties' => array(
					'row_id' => $text,
					'name' => $text,
					'ingredients' => array(
						'type' => 'array',
						'items' => array(
							'type' => 'object',
							'properties' => array(
								'row_id' => $text,
								'amount' => $text,
								'unit' => $text,
								'name' => $text,
								'notes' => $text,
								'linked_data' => array(
									'type' => 'array',
									'description' => __( 'Data tied to this ingredient that the text doesn\'t show: a custom link, a unit conversion, a product for purchases or a split over several steps. Renaming an ingredient with linked data needs same_ingredient in update-recipe-rows.', 'wp-recipe-maker' ),
									'items' => array( 'type' => 'string', 'enum' => WPRM_Ability_Recipe_Rows::LINKED_DATA ),
								),
							),
							'required' => array( 'row_id', 'amount', 'unit', 'name', 'notes', 'linked_data' ),
							'additionalProperties' => false,
						),
					),
				),
				'required' => array( 'row_id', 'name', 'ingredients' ),
				'additionalProperties' => false,
			),
		);
		$schema['properties']['instruction_groups'] = array(
			'type' => 'array',
			'description' => __( 'Instruction groups in order. Steps are instructions or tips.', 'wp-recipe-maker' ),
			'items' => array(
				'type' => 'object',
				'properties' => array(
					'row_id' => $text,
					'name' => $text,
					'steps' => array(
						'type' => 'array',
						'items' => array(
							'type' => 'object',
							'properties' => array(
								'row_id' => $text,
								'type' => array( 'type' => 'string', 'enum' => array( 'instruction', 'tip' ) ),
								'name' => $text,
								'text' => $text,
							),
							'required' => array( 'row_id', 'type', 'name', 'text' ),
							'additionalProperties' => false,
						),
					),
				),
				'required' => array( 'row_id', 'name', 'steps' ),
				'additionalProperties' => false,
			),
		);
		$schema['properties']['notes'] = array_merge( $text, array( 'description' => __( 'Recipe notes as plain text.', 'wp-recipe-maker' ) ) );
		$schema['properties']['nutrition'] = array(
			'type' => 'object',
			'properties' => array(
				'present' => array( 'type' => 'boolean', 'description' => __( 'Whether at least one nutrient value is stored. Zero counts as a stored value.', 'wp-recipe-maker' ) ),
				'basis' => array(
					'type' => 'object',
					'description' => __( 'Nutrient values describe one nutritional serving. servings_per_recipe is how many of those the base recipe makes.', 'wp-recipe-maker' ),
					'properties' => array(
						'type' => array( 'type' => 'string', 'enum' => array( 'per_nutritional_serving' ) ),
						'servings_per_recipe' => array( 'type' => array( 'number', 'null' ) ),
						'servings_source' => array( 'type' => 'string', 'enum' => array( 'nutrition_servings', 'recipe_servings', 'unknown' ) ),
						'serving_size' => array( 'type' => array( 'number', 'null' ) ),
						'serving_unit' => array( 'type' => array( 'string', 'null' ) ),
					),
					'required' => array( 'type', 'servings_per_recipe', 'servings_source', 'serving_size', 'serving_unit' ),
					'additionalProperties' => false,
				),
				'values' => array(
					'type' => 'object',
					'description' => __( 'Stored nutrient values, keyed by nutrient. Nutrients without a stored value are left out.', 'wp-recipe-maker' ),
					'additionalProperties' => array(
						'type' => 'object',
						'properties' => array(
							'value' => array( 'type' => 'number' ),
							'unit' => array( 'type' => array( 'string', 'null' ) ),
							'label' => $text,
						),
						'required' => array( 'value', 'unit', 'label' ),
						'additionalProperties' => false,
					),
				),
			),
			'required' => array( 'present', 'basis', 'values' ),
			'additionalProperties' => false,
		);

		$schema['required'] = array_keys( $schema['properties'] );

		return $schema;
	}

	/**
	 * Output schema for the SEO check result.
	 *
	 * @since    20.0.0
	 */
	private static function seo_schema() {
		return array(
			'type' => 'object',
			'description' => __( 'Result of the WP Recipe Maker SEO check for Google recipe metadata. "unassessed" means the check has not run yet, not that the recipe is fine.', 'wp-recipe-maker' ),
			'properties' => array(
				'status' => array( 'type' => 'string', 'enum' => array( 'issues', 'good', 'not_applicable', 'unassessed' ) ),
				'type' => array( 'type' => 'string', 'enum' => array( 'bad', 'warning', 'rating', 'good', 'other', 'missing' ) ),
				'issues' => array(
					'type' => 'array',
					'items' => array(
						'type' => 'object',
						'properties' => array(
							'code' => array( 'type' => 'string' ),
							'level' => array( 'type' => 'string', 'description' => __( 'required, recommended or rating.', 'wp-recipe-maker' ) ),
							'field' => array( 'type' => array( 'string', 'null' ) ),
							'message' => array( 'type' => 'string' ),
							'fix_url' => array( 'type' => array( 'string', 'null' ) ),
						),
						'required' => array( 'code', 'level', 'field', 'message', 'fix_url' ),
						'additionalProperties' => false,
					),
				),
				'notes' => array( 'type' => 'array', 'items' => array( 'type' => 'string' ) ),
			),
			'required' => array( 'status', 'type', 'issues', 'notes' ),
			'additionalProperties' => false,
		);
	}
}
