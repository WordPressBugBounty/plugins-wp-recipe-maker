<?php
/**
 * Handle the recipe meta container shortcode.
 *
 * @link       https://bootstrapped.ventures
 * @since      6.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/shortcodes/recipe
 */

/**
 * Handle the recipe meta container shortcode.
 *
 * @since      6.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/shortcodes/recipe
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_SC_Meta_Container extends WPRM_Template_Shortcode {
	public static $shortcode = 'wprm-recipe-meta-container';

	public static function init() {
		$atts = array(
			'id' => array(
				'default' => '0',
			),
			'fields' => array(
				'default' => 'tags',
				'type' => 'dropdown',
				'options' => array(
					'tags' => 'All Recipe Taxonomies',
					'times' => 'All Recipe Times',
					'custom' => 'Custom',
				),
			),
			'selected_fields' => array(
				'default' => '',
				'type' => 'text',
				// Its options are set per site in parse_shortcode(): picked and ordered in the Template
				// Editor (20.0.0), stored as the same comma-separated text.
				'dependency' => array(
					'id' => 'fields',
					'value' => 'custom',
				),
			),
			'container_style_header' => array(
				'type' => 'header',
				'default' => __( 'Container Style', 'wp-recipe-maker' ),
			),
			'style' => array(
				'default' => 'separate',
				'type' => 'dropdown',
				'options' => array(
					'inline' => 'Inline',
					'separate' => 'On its own line',
					'separated' => 'On separate lines',
					'columns' => 'Columns',
					'table' => 'Table',
					'pills' => 'Pills',
					'timeline' => 'Time Timeline',
				),
			),
			'timeline_info' => array(
				'type' => 'info',
				'default' => '',
				'text' => __( 'The timeline only shows recipe time fields. Other selected fields are left out.', 'wp-recipe-maker' ),
				'dependency' => array(
					'id' => 'style',
					'value' => 'timeline',
				),
			),
			'timeline_label_position' => array(
				'default' => 'above',
				'type' => 'dropdown',
				'options' => array(
					'above' => 'Label above value',
					'below' => 'Label below value',
				),
				'dependency' => array(
					'id' => 'style',
					'value' => 'timeline',
				),
			),
			'timeline_gap' => array(
				'default' => '10px',
				'type' => 'size',
				'dependency' => array(
					'id' => 'style',
					'value' => 'timeline',
				),
			),
			'timeline_circle_size' => array(
				'default' => '56px',
				'type' => 'size',
				'help' => 'Minimum size of the circle. Longer values grow into a rounded shape instead of overflowing.',
				'dependency' => array(
					'id' => 'style',
					'value' => 'timeline',
				),
			),
			'timeline_circle_font_size' => array(
				'default' => '0.9em',
				'type' => 'size',
				'dependency' => array(
					'id' => 'style',
					'value' => 'timeline',
				),
			),
			'timeline_circle_background' => array(
				'default' => '#333333',
				'type' => 'color',
				'dependency' => array(
					'id' => 'style',
					'value' => 'timeline',
				),
			),
			'timeline_circle_text' => array(
				'default' => '#ffffff',
				'type' => 'color',
				'dependency' => array(
					'id' => 'style',
					'value' => 'timeline',
				),
			),
			'timeline_circle_border_width' => array(
				'default' => '0px',
				'type' => 'size',
				'dependency' => array(
					'id' => 'style',
					'value' => 'timeline',
				),
			),
			'timeline_circle_border' => array(
				'default' => '#333333',
				'type' => 'color',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'timeline',
					),
					array(
						'id' => 'timeline_circle_border_width',
						'value' => '0px',
						'type' => 'inverse',
					),
				),
			),
			'timeline_line_width' => array(
				'default' => '2px',
				'type' => 'size',
				'dependency' => array(
					'id' => 'style',
					'value' => 'timeline',
				),
			),
			'timeline_line_color' => array(
				'default' => '#333333',
				'type' => 'color',
				'dependency' => array(
					'id' => 'style',
					'value' => 'timeline',
				),
			),
			'inline_separator' => array(
				'default' => 'none',
				'type' => 'dropdown',
				'options' => array(
					'none' => 'None',
					'dot' => 'Dot',
					'short-dash' => 'Short Dash',
					'long-dash' => 'Long Dash',
					'short-line' => 'Short Line',
					'long-line' => 'Long Line',
				),
				'dependency' => array(
					'id' => 'style',
					'value' => 'inline',
				),
			),
			'separator_color' => array(
				'default' => '#aaaaaa',
				'type' => 'color',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'inline',
					),
					array(
						'id' => 'inline_separator',
						'value' => 'none',
						'type' => 'inverse',
					),
				),
			),
			'pills_alignment' => array(
				'default' => 'flex-start',
				'type' => 'dropdown',
				'options' => array(
					'flex-start' => 'Left',
					'center' => 'Center',
					'flex-end' => 'Right',
					'space-around' => 'Space Around',
					'space-between' => 'Space Between',
				),
				'dependency' => array(
					'id' => 'style',
					'value' => 'pills',
				),
			),
			'pills_gap' => array(
				'default' => '10px',
				'type' => 'size',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'pills',
					),
					array(
						'id' => 'tag_term_style',
						'value' => 'pills',
					),
				),
				'dependency_compare' => 'OR',
			),
			'pills_background' => array(
				'default' => '#333333',
				'type' => 'color',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'pills',
					),
					array(
						'id' => 'tag_term_style',
						'value' => 'pills',
					),
				),
				'dependency_compare' => 'OR',
			),
			'pills_text' => array(
				'default' => '#ffffff',
				'type' => 'color',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'pills',
					),
					array(
						'id' => 'tag_term_style',
						'value' => 'pills',
					),
				),
				'dependency_compare' => 'OR',
			),
			'pills_border' => array(
				'default' => '#333333',
				'type' => 'color',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'pills',
					),
					array(
						'id' => 'tag_term_style',
						'value' => 'pills',
					),
				),
				'dependency_compare' => 'OR',
			),
			'pills_border_width' => array(
				'default' => '0px',
				'type' => 'size',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'pills',
					),
					array(
						'id' => 'tag_term_style',
						'value' => 'pills',
					),
				),
				'dependency_compare' => 'OR',
			),
			'pills_border_radius' => array(
				'default' => '100px',
				'type' => 'size',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'pills',
					),
					array(
						'id' => 'tag_term_style',
						'value' => 'pills',
					),
				),
				'dependency_compare' => 'OR',
			),
			'pills_horizontal_padding' => array(
				'default' => '15px',
				'type' => 'size',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'pills',
					),
					array(
						'id' => 'tag_term_style',
						'value' => 'pills',
					),
				),
				'dependency_compare' => 'OR',
			),
			'pills_vertical_padding' => array(
				'default' => '5px',
				'type' => 'size',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'pills',
					),
					array(
						'id' => 'tag_term_style',
						'value' => 'pills',
					),
				),
				'dependency_compare' => 'OR',
			),
			'table_borders' => array(
				'default' => 'top-bottom',
				'type' => 'dropdown',
				'options' => array(
					'none' => 'None',
					'inside-only' => 'Inside Only',
					'all' => 'All around',
					'top-bottom' => 'Top and Bottom',
					'left-right' => 'Left and Right',
					'top' => 'Top',
					'bottom' => 'Bottom',
					'left' => 'Left',
					'right' => 'Right',
				),
				'dependency' => array(
					'id' => 'style',
					'value' => 'table',
				),
			),
			'table_borders_inside' => array(
				'default' => '1',
				'type' => 'toggle',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'table',
					),
					array(
						'id' => 'table_borders',
						'value' => 'none',
						'type' => 'inverse',
					),
					array(
						'id' => 'table_borders',
						'value' => 'inside-only',
						'type' => 'inverse',
					),
				),
			),
			'table_border_width' => array(
				'default' => '1px',
				'type' => 'size',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'table',
					),
					array(
						'id' => 'table_borders',
						'value' => 'none',
						'type' => 'inverse',
					),
				),
			),
			'table_border_style' => array(
				'default' => 'dotted',
				'type' => 'dropdown',
				'options' => 'border_styles',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'table',
					),
					array(
						'id' => 'table_borders',
						'value' => 'none',
						'type' => 'inverse',
					),
				),
			),
			'table_border_color' => array(
				'default' => '#666666',
				'type' => 'color',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'table',
					),
					array(
						'id' => 'table_borders',
						'value' => 'none',
						'type' => 'inverse',
					),
				),
			),
			'text_style' => array(
				'default' => 'normal',
				'type' => 'dropdown',
				'options' => 'text_styles',
				'dependency' => array(
					'id' => 'container',
					'value' => '1',
				),
			),
			'tag_header' => array(
				'type' => 'header',
				'default' => __( 'Tag Term Fields', 'wp-recipe-maker' ),
				'dependency' => array(
					array(
						'id' => 'fields',
						'value' => 'tags',
					),
					// Custom dependencies set dynamically.
				),
				'dependency_compare' => 'OR',
			),
			'tag_separator' => array(
				'default' => ', ',
				'type' => 'text',
				'dependency' => array(
					array(
						'id' => 'fields',
						'value' => 'tags',
					),
					// Custom dependencies set dynamically.
				),
				'dependency_compare' => 'OR',
			),
			'tag_term_style' => array(
				'default' => 'text',
				'type' => 'dropdown',
				'options' => array(
					'text' => 'Terms joined by separator',
					'pills' => 'Each term as a separate pill',
				),
				'dependency' => array(
					array(
						'id' => 'fields',
						'value' => 'tags',
					),
					// Custom dependencies set dynamically.
				),
				'dependency_compare' => 'OR',
			),
			'tag_display_style' => array(
				'default' => 'text',
				'type' => 'dropdown',
				'options' => array(
					'text' => 'Text',
					'images' => 'Images',
					'text_images' => 'Text with Images',
				),
				'dependency' => array(
					array(
						'id' => 'fields',
						'value' => 'tags',
					),
					// Custom dependencies set dynamically.
				),
				'dependency_compare' => 'OR',
			),
			'tag_image_tooltip' => array(
				'default' => 'none',
				'type' => 'dropdown',
				'options' => array(
					'none' => 'No Tooltip',
					'term' => 'Show term name',
					'title' => 'Show image title attribute',
					'caption' => 'Show image caption attribute',
					'description' => 'Show image description attribute',
				),
				'dependency' => array(
					'id' => 'tag_display_style',
					'value' => 'text',
					'type' => 'inverse',
				),
			),
			'tag_image_size' => array(
				'default' => '30x30',
				'type' => 'image_size',
				'dependency' => array(
					'id' => 'tag_display_style',
					'value' => 'text',
					'type' => 'inverse',
				),
			),
			'tag_image_position' => array(
				'default' => 'left',
				'type' => 'dropdown',
				'options' => array(
					'left' => 'Left',
					'top' => 'Top',
					'right' => 'Right',
					'bottom' => 'Bottom',
				),
				'dependency' => array(
					'id' => 'tag_display_style',
					'value' => 'text_images',
				),
			),
			'time_header' => array(
				'type' => 'header',
				'default' => __( 'Time Fields', 'wp-recipe-maker' ),
				'dependency' => array(
					array(
						'id' => 'fields',
						'value' => 'times',
					),
					// Custom dependencies set dynamically.
				),
				'dependency_compare' => 'OR',
			),
			'time_shorthand' => array(
				'default' => '0',
				'type' => 'toggle',
				'dependency' => array(
					array(
						'id' => 'fields',
						'value' => 'times',
					),
					// Custom dependencies set dynamically.
				),
				'dependency_compare' => 'OR',
			),
			'nutrition_header' => array(
				'type' => 'header',
				'default' => __( 'Nutrition Fields', 'wp-recipe-maker' ),
				'dependency' => array(), // Custom dependencies set dynamically.
				'dependency_compare' => 'OR',
			),
			'nutrition_unit' => array(
				'default' => '0',
				'type' => 'toggle',
				'dependency' => array(), // Custom dependencies set dynamically.
				'dependency_compare' => 'OR',
			),
			'nutrition_unit_separator' => array(
				'default' => '',
				'type' => 'text',
				'dependency' => array(), // Custom dependencies set dynamically.
				'dependency_compare' => 'OR',
			),
			'nutrition_daily' => array(
				'default' => '0',
				'type' => 'toggle',
				'dependency' => array(), // Custom dependencies set dynamically.
				'dependency_compare' => 'OR',
			),
			'custom_field_header' => array(
				'type' => 'header',
				'default' => __( 'Custom Field', 'wp-recipe-maker' ),
				'dependency' => array(
					array(
						'id' => 'selected_fields',
						'value' => 'actual_values_set_in_parse_shortcode_below',
					),
				),
				'dependency_compare' => 'OR',
			),
			'custom_field_image_size' => array(
				'default' => 'thumbnail',
				'type' => 'image_size',
				'dependency' => array(
					array(
						'id' => 'selected_fields',
						'value' => 'actual_values_set_in_parse_shortcode_below',
					),
				),
				'dependency_compare' => 'OR',
			),
			'adjustable_servings_header' => array(
				'type' => 'header',
				'default' => __( 'Servings Field', 'wp-recipe-maker' ),
				'dependency' => array(
					array(
						'id' => 'selected_fields',
						'value' => 'servings',
						'type' => 'includes',
					),
				),
			),
			'servings_adjustable' => array (
				'default' => 'tooltip',
				'type' => 'dropdown',
				'options' => 'adjustable_servings',
				'dependency' => array(
					array(
						'id' => 'selected_fields',
						'value' => 'servings',
						'type' => 'includes',
					),
				),
			),
			'servings_button_background' => array(
				'default' => '#333333',
				'type' => 'color',
				'dependency' => array(
					array(
						'id' => 'selected_fields',
						'value' => 'servings',
						'type' => 'includes',
					),
					array(
						'id' => 'servings_adjustable',
						'value' => 'text-buttons',
					),
				),
			),
			'servings_button_accent' => array(
				'default' => '#ffffff',
				'type' => 'color',
				'dependency' => array(
					array(
						'id' => 'selected_fields',
						'value' => 'servings',
						'type' => 'includes',
					),
					array(
						'id' => 'servings_adjustable',
						'value' => 'text-buttons',
					),
				),
			),
			'servings_button_radius' => array(
				'default' => '3px',
				'type' => 'size',
				'dependency' => array(
					array(
						'id' => 'selected_fields',
						'value' => 'servings',
						'type' => 'includes',
					),
					array(
						'id' => 'servings_adjustable',
						'value' => 'text-buttons',
					),
				),
			),
			'appearance_header' => array(
				'type' => 'header',
				'default' => __( 'Appearance', 'wp-recipe-maker' ),
			),
			'custom_block_color' => array(
				'default' => '0',
				'type' => 'toggle',
			),
			'block_color' => array(
				'default' => '#333333',
				'type' => 'color',
				'dependency' => array(
					'id' => 'custom_block_color',
					'value' => '1',
				),
			),
			'custom_label_color' => array(
				'default' => '0',
				'type' => 'toggle',
			),
			'label_color' => array(
				'default' => '#333333',
				'type' => 'color',
				'dependency' => array(
					'id' => 'custom_label_color',
					'value' => '1',
				),
			),
			'custom_link_color' => array(
				'default' => '0',
				'type' => 'toggle',
			),
			'link_color' => array(
				'default' => '#333333',
				'type' => 'color',
				'dependency' => array(
					'id' => 'custom_link_color',
					'value' => '1',
				),
			),
			'defaults_header' => array(
				'type' => 'header',
				'default' => __( 'Defaults', 'wp-recipe-maker' ),
			),
			'icon' => array(
				'default' => '',
				'type' => 'icon',
			),
			'icon_color' => array(
				'default' => '#333333',
				'type' => 'color',
			),
			'label_separator' => array(
				'default' => ' ',
				'type' => 'text',
			),
			'label_style' => array(
				'default' => 'normal',
				'type' => 'dropdown',
				'options' => 'text_styles',
			),
			// Not actually shown in Template Editor. Only for backwards compatibility.
			'container' => array(
				'default' => '1',
			),
			// Label attributes get added dynamically.
		);

		self::$attributes = $atts;

		add_filter( 'wprm_template_parse_shortcode', array( __CLASS__, 'parse_shortcode' ), 10, 3 );

		parent::init();
	}

	/**
	 * Add dynamic shortcode attributes.
	 *
	 * @since	6.0.0
	 * @param	array $shortcodes 	All shortcodes to parse.
	 * @param	array $shortcode 	Shortcode getting parsed.
	 * @param	array $atts 		Shortcode attributes.
	 */
	public static function parse_shortcode( $shortcodes, $shortcode, $attributes ) {
		if ( 'wprm-recipe-meta-container' === $shortcode ) {
			$fields_with_labels = array(
				'author' => __( 'Author', 'wp-recipe-maker' ),
				'cost' => __( 'Cost', 'wp-recipe-maker' ),
				'servings' => __( 'Servings', 'wp-recipe-maker' ),
			);

			// Add Times and set dependency for time specific attributes.
			$times = array(
				'prep_time' => __( 'Prep Time', 'wp-recipe-maker' ),
				'cook_time' => __( 'Cook Time', 'wp-recipe-maker' ),
				'custom_time' => __( 'Custom Time', 'wp-recipe-maker' ),
				'total_time' => __( 'Total Time', 'wp-recipe-maker' ),
			);
			foreach ( $times as $key => $label ) {
				$fields_with_labels[ $key ] = $label;

				$time_dependency = array(
					'id' => 'selected_fields',
					'value' => $key,
					'type' => 'includes',
				);
				
				$shortcodes[ $shortcode ][ 'time_header' ]['dependency'][] = $time_dependency;
				$shortcodes[ $shortcode ][ 'time_shorthand' ]['dependency'][] = $time_dependency;
			}

			// Add Nutrients.
			$nutrition_fields = WPRM_Nutrition::get_fields();
			foreach ( $nutrition_fields as $nutrient => $options ) {
				$fields_with_labels[ $nutrient ] = $options['label'];

				$nutrition_dependency = array(
					'id' => 'selected_fields',
					'value' => $nutrient,
					'type' => 'includes',
				);

				$shortcodes[ $shortcode ][ 'nutrition_header' ]['dependency'][] = $nutrition_dependency;
				$shortcodes[ $shortcode ][ 'nutrition_unit' ]['dependency'][] = $nutrition_dependency;
				$shortcodes[ $shortcode ][ 'nutrition_unit_separator' ]['dependency'][] = $nutrition_dependency;
				$shortcodes[ $shortcode ][ 'nutrition_daily' ]['dependency'][] = $nutrition_dependency;
			}

			// Add Custom Fields.
			$custom_fields = class_exists( 'WPRM_Addons' ) && WPRM_Addons::is_active( 'custom-fields' ) ? WPRMPCF_Manager::get_custom_fields() : array();
			foreach ( $custom_fields as $key => $custom_field ) {
				$fields_with_labels[ $key ] = $custom_field['name'];

				if ( 'image' === $custom_field['type'] ) {
					$image_field_dependency = array(
						'id' => 'selected_fields',
						'value' => $key,
						'type' => 'includes',
					);

					$shortcodes[ $shortcode ]['custom_field_header']['dependency'][] = $image_field_dependency;
					$shortcodes[ $shortcode ]['custom_field_image_size']['dependency'][] = $image_field_dependency;
				}
			}
			
			// Add Taxonomies and set dependency for time specific attributes.
			$taxonomies = WPRM_Taxonomies::get_taxonomies();
			foreach ( $taxonomies as $taxonomy => $options ) {
				$key = substr( $taxonomy, 5 );
				$fields_with_labels[ $key ] = $options['singular_name'];

				$tag_dependency = array(
					'id' => 'selected_fields',
					'value' => $key,
					'type' => 'includes',
				);

				$shortcodes[ $shortcode ]['tag_header']['dependency'][] = $tag_dependency;
				$shortcodes[ $shortcode ]['tag_separator']['dependency'][] = $tag_dependency;
				$shortcodes[ $shortcode ]['tag_display_style']['dependency'][] = $tag_dependency;
				$shortcodes[ $shortcode ]['tag_term_style']['dependency'][] = $tag_dependency;

				// Add a second set for wprm_% so that it matches both wprm_course and course. But only if not set yet.
				$key = 'wprm_' . $key;
				if ( ! array_key_exists( $key, $fields_with_labels ) ) {
					$fields_with_labels[ $key ] = $options['singular_name'];

					$tag_dependency = array(
						'id' => 'selected_fields',
						'value' => $key,
						'type' => 'includes',
					);

					$shortcodes[ $shortcode ]['tag_header']['dependency'][] = $tag_dependency;
					$shortcodes[ $shortcode ]['tag_separator']['dependency'][] = $tag_dependency;
					$shortcodes[ $shortcode ]['tag_display_style']['dependency'][] = $tag_dependency;
				$shortcodes[ $shortcode ]['tag_term_style']['dependency'][] = $tag_dependency;
				}
			}

			// The fields to pick from in the Template Editor, grouped by kind (20.0.0). The taxonomies
			// once, without their prefix; the prefixed form is read as the same field. Custom fields
			// are added by their add-on through the wprm_template_meta_container_field_groups filter.
			$details = array(
				'author' => $fields_with_labels['author'],
				'cost' => $fields_with_labels['cost'],
				'servings' => $fields_with_labels['servings'],
			);
			$nutrients = array();
			foreach ( $nutrition_fields as $nutrient => $options ) {
				$nutrients[ $nutrient ] = $options['label'];
			}
			$taxonomy_fields = array();
			$aliases = array();
			foreach ( $taxonomies as $taxonomy => $options ) {
				$taxonomy_fields[ substr( $taxonomy, 5 ) ] = $options['singular_name'];
				$aliases[ $taxonomy ] = substr( $taxonomy, 5 );
			}
			$groups = array(
				'details' => array( 'name' => __( 'Details', 'wp-recipe-maker' ), 'options' => $details ),
				'times' => array( 'name' => __( 'Times', 'wp-recipe-maker' ), 'options' => $times ),
				'nutrition' => array( 'name' => __( 'Nutrition', 'wp-recipe-maker' ), 'options' => $nutrients ),
				'taxonomies' => array( 'name' => __( 'Taxonomies', 'wp-recipe-maker' ), 'options' => $taxonomy_fields ),
			);
			$groups = apply_filters( 'wprm_template_meta_container_field_groups', $groups );
			$shortcodes[ $shortcode ]['selected_fields']['ordered'] = self::ordered_description( $groups, $aliases );

			// Add label and icon attributes to shortcode.
			foreach ( $fields_with_labels as $key => $label ) {
				$dependency = array(
					array(
						'id' => 'selected_fields',
						'value' => $key,
						'type' => 'includes',
					),
				);

				// Special case when all times are displayed.
				if ( in_array( $key, array_keys( $times ) ) ) {
					$dependency[] = array(
						'id' => 'fields',
						'value' => 'times',
					);
				}

				// Special case when all tags are displayed.
				if ( in_array( 'wprm_' . $key, array_keys( $taxonomies ) ) ) {
					$dependency[] = array(
						'id' => 'fields',
						'value' => 'tags',
					);
				}

				$shortcodes[ $shortcode ][ $key . '_header'] = array(
					'type' => 'header',
					'default' => $label,
					'dependency' => $dependency,
					'dependency_compare' => 'OR',
				);

				// Add Label and Icon attributes.
				if ( 'custom_time' !== $key ) { // Special case, doesn't have a label.
					$shortcodes[ $shortcode ]['label_' . $key] = array(
						'default' => $label,
						'type' => 'text',
						'dependency' => $dependency,
						'dependency_compare' => 'OR',
					);
				}
				$shortcodes[ $shortcode ]['accessibility_label_' . $key] = array(
					'default' => '',
					'type' => 'text',
					'dependency' => $dependency,
					'dependency_compare' => 'OR',
				);
				$shortcodes[ $shortcode ]['icon_' . $key] = array(
					'default' => '',
					'type' => 'icon',
					'dependency' => $dependency,
					'dependency_compare' => 'OR',
				);
			}
		}

		return $shortcodes;
	}

	/**
	 * The description of the fields to pick from for the Template Editor's ordered list: every
	 * option once (the first group that has a key keeps it), the groups by name with their keys,
	 * the prefixed taxonomy names as aliases, and how shortcode() reads the list.
	 *
	 * @since	20.0.0
	 * @param	array $groups  Groups: key => array( 'name' => name, 'options' => key => name ).
	 * @param	array $aliases Other names of a field: alias => key.
	 * @return	array Description.
	 */
	public static function ordered_description( $groups, $aliases ) {
		$options = array();
		$named_groups = array();
		foreach ( (array) $groups as $group ) {
			if ( ! is_array( $group ) || empty( $group['options'] ) || ! is_array( $group['options'] ) ) {
				continue;
			}
			$keys = array();
			foreach ( $group['options'] as $key => $name ) {
				$key = strtolower( trim( (string) $key ) );
				if ( '' === $key || isset( $options[ $key ] ) ) {
					continue;
				}
				$options[ $key ] = (string) $name;
				$keys[] = $key;
			}
			if ( $keys ) {
				$named_groups[] = array(
					'name' => isset( $group['name'] ) ? (string) $group['name'] : '',
					'keys' => $keys,
				);
			}
		}
		// An alias that is a field of its own (a custom field called wprm_course) stays that field.
		$aliases = array_diff_key( (array) $aliases, $options );

		return array(
			'options' => $options,
			'groups' => $named_groups,
			'aliases' => $aliases,
			// As shortcode() reads it: semicolons count as commas, trimmed, in lower case.
			'separators' => ',;',
			'case' => 'lower',
			'search' => true,
		);
	}

	/**
	 * Output for the shortcode.
	 *
	 * @since	6.0.0
	 * @param	array $atts Options passed along with the shortcode.
	 */
	public static function shortcode( $atts ) {
		$atts = parent::get_attributes( $atts );

		$recipe = WPRM_Template_Shortcodes::get_recipe( $atts['id'] );
		if ( ! $recipe ) {
			return apply_filters( parent::get_hook(), '', $atts, $recipe );
		}

		// Get all possible fields (but only when needed).
		$times = array( 'prep_time', 'cook_time', 'custom_time', 'total_time' );
		$taxonomies = 'times' === $atts['fields'] ? array() : WPRM_Taxonomies::get_taxonomies();

		if ( 'custom' === $atts['fields'] ) {
			$custom_fields = class_exists( 'WPRM_Addons' ) && WPRM_Addons::is_active( 'custom-fields' ) ? WPRMPCF_Manager::get_custom_fields() : array();
			$nutrition_fields = WPRM_Nutrition::get_fields();
		} else {
			$custom_fields = array();
			$nutrition_fields = array();
		}

		// Get all meta fields to output.
		$fields = array();

		switch ( $atts['fields'] ) {
			case 'times':
				$fields = $times;
				break;
			case 'tags':
				$taxonomies = WPRM_Taxonomies::get_taxonomies();
				foreach ( $taxonomies as $taxonomy => $options ) {
					$key = substr( $taxonomy, 5 );
		
					// Hide keywords from template setting.
					if ( 'keyword' === $key && ! WPRM_Settings::get( 'metadata_keywords_in_template' ) ) {
						continue;
					}

					$fields[] = $key;
				}
				break;
			case 'custom':
				$fields = explode( ',', str_replace( ';', ',', $atts['selected_fields'] ) );
				break;
		}

		$is_timeline = 'timeline' === $atts['style'];
		$tag_term_pills = 'pills' === $atts['tag_term_style'];

		// Loop over all fields to output.
		$fields_output = array();
		$fields_term_pills = array();

		foreach ( $fields as $field ) {
			$field = strtolower( trim( $field ) );

			// The timeline presentation only makes sense for recipe times.
			if ( $is_timeline && ! in_array( $field, $times ) ) {
				continue;
			}

			$field_shortcode = false;
			$field_atts = $atts;
			$field_atts['label_container'] = '1';
			$field_atts['label'] = isset( $atts['label_' . $field ] ) ? $atts['label_' . $field ] : '';
			$field_atts['accessibility_label'] = isset( $atts['accessibility_label_' . $field ] ) ? $atts['accessibility_label_' . $field ] : '';
			$field_atts['icon'] = isset( $atts['icon_' . $field] ) && $atts['icon_' . $field] ? $atts['icon_' . $field] : $atts['icon'];

			if ( 'author' === $field ) {
				$field_shortcode = 'WPRM_SC_Author';
			} elseif ( 'cost' === $field ) {
				$field_shortcode = 'WPRM_SC_Cost';
			} elseif ( 'servings' === $field ) {
				$field_shortcode = 'WPRM_SC_Servings';
				$field_atts['adjustable'] = $atts['servings_adjustable'];
				$field_atts['button_background'] = $atts['servings_button_background'];
				$field_atts['button_accent'] = $atts['servings_button_accent'];
				$field_atts['button_radius'] = $atts['servings_button_radius'];
			} elseif ( in_array( $field, $times ) ) {
				$field_shortcode = 'WPRM_SC_Time';
				$field_atts['type'] = substr( $field, 0, strlen( $field ) - 5 );
				$field_atts['shorthand'] = $atts['time_shorthand'];
			} elseif ( in_array( 'wprm_' . $field, array_keys( $taxonomies ) ) ) {
				$field_shortcode = 'WPRM_SC_Tag';
				$field_atts['key'] = $field;
				$field_atts['separator'] = $atts['tag_separator'];
				$field_atts['term_style'] = $atts['tag_term_style'];
				$field_atts['display_style'] = $atts['tag_display_style'];
				$field_atts['image_tooltip'] = $atts['tag_image_tooltip'];
				$field_atts['image_size'] = $atts['tag_image_size'];
				$field_atts['image_position'] = $atts['tag_image_position'];
			} elseif ( in_array( $field, array_keys( $nutrition_fields ) ) ) {
				$field_shortcode = 'WPRM_SC_Nutrition';
				$field_atts['field'] = $field;
				$field_atts['unit'] = $atts['nutrition_unit'];
				$field_atts['unit_separator'] = $atts['nutrition_unit_separator'];
				$field_atts['daily'] = $atts['nutrition_daily'];
			} elseif ( in_array( $field, array_keys( $custom_fields ) ) ) {
				$field_shortcode = 'WPRM_SC_Custom_Field';
				$field_atts['key'] = $field;
				$field_atts['image_size'] = $atts['custom_field_image_size'];
			} elseif ( in_array( $field, array_keys( $taxonomies ) ) ) {
				// Added afterwards to make sure both wprm_course and course match, without accidentally interfering with existing custom fields.
				$field_shortcode = 'WPRM_SC_Tag';
				$field_atts['key'] = substr( $field, 5 );
				$field_atts['separator'] = $atts['tag_separator'];
				$field_atts['term_style'] = $atts['tag_term_style'];
				$field_atts['display_style'] = $atts['tag_display_style'];
				$field_atts['image_tooltip'] = $atts['tag_image_tooltip'];
				$field_atts['image_size'] = $atts['tag_image_size'];
				$field_atts['image_position'] = $atts['tag_image_position'];
			}

			if ( $field_shortcode && class_exists( $field_shortcode ) ) {
				// Each custom time is an item of its own: a pill, column or circle.
				if ( 'custom_time' === $field ) {
					$field_outputs = WPRM_SC_Time::custom_time_items( $field_atts );
				} else {
					$field_outputs = array( call_user_func( array( $field_shortcode, 'shortcode' ), $field_atts ) );
				}

				foreach ( $field_outputs as $field_output ) {
					if ( $field_output ) {
						$fields_output[] = $field_output;
						$fields_term_pills[] = $tag_term_pills && 'WPRM_SC_Tag' === $field_shortcode;
					}
				}
			}
		}

		if ( ! $fields_output ) {
			return apply_filters( parent::get_hook(), '', $atts, $recipe );
		}

		$show_container = (bool) $atts['container'];

		$output = '';

		// Output container.
		if ( $show_container ) {
			$classes = array(
				'wprm-recipe-meta-container',
				'wprm-recipe-' . $atts['fields'] . '-container',
				'wprm-recipe-details-container',
				'wprm-recipe-details-container-' . $atts['style'],
				'wprm-block-text-' . $atts['text_style'],
			);
			$style = '';

			// Add custom class if set.
			if ( $atts['class'] ) { $classes[] = esc_attr( $atts['class'] ); }

			// Table style classes.
			if ( 'table' === $atts['style'] ) {
				$classes[] = 'wprm-recipe-table-borders-' . $atts['table_borders'];

				if ( (bool) $atts['table_borders_inside'] ) {
					$classes[] = 'wprm-recipe-table-borders-inside';
				} else {
					$classes[] = 'wprm-recipe-table-borders-empty';
				}

				if ( 'none' === $atts['table_borders'] ) {
					$atts['table_border_width'] = 0;
				}

				$style .= 'border-width: ' . $atts['table_border_width'] . ';';
				$style .= 'border-style: ' . $atts['table_border_style'] . ';';
				$style .= 'border-color: ' . $atts['table_border_color'] . ';';
			}

			// Pills style.
			if ( 'pills' === $atts['style'] ) {
				if ( '10px' !== $atts['pills_gap'] ) {
					$style .= 'gap: ' . $atts['pills_gap'] . ';';
				}
				if ( 'flex-start' !== $atts['pills_alignment'] ) {
					$style .= 'justify-content: ' . $atts['pills_alignment'] . ';';
				}
				if ( '5px' !== $atts['pills_vertical_padding'] ) {
					$style .= '--pill-padding-vertical: ' . $atts['pills_vertical_padding'] . ';';
				}
				if ( '15px' !== $atts['pills_horizontal_padding'] ) {
					$style .= '--pill-padding-horizontal: ' . $atts['pills_horizontal_padding'] . ';';
				}
				if ( '#333333' !== $atts['pills_background'] ) {
					$style .= '--pill-background-color: ' . $atts['pills_background'] . ';';
				}
				if ( '#ffffff' !== $atts['pills_text'] ) {
					$style .= '--pill-text-color: ' . $atts['pills_text'] . ';';
				}
				if ( '0px' !== $atts['pills_border_width'] ) {
					$style .= '--pill-borderwidth: ' . $atts['pills_border_width'] . ';';

					if ( '#333333' !== $atts['pills_border'] ) {
						$style .= '--pill-border-color: ' . $atts['pills_border'] . ';';
					}
				}
				if ( '100px' !== $atts['pills_border_radius'] ) {
					$style .= '--pill-border-radius: ' . $atts['pills_border_radius'] . ';';
				}
			}

			// Individual tag term pills use the pill settings, even outside of the pills style.
			if ( $tag_term_pills && in_array( true, $fields_term_pills, true ) ) {
				$classes[] = 'wprm-recipe-meta-container-term-pills';
				$style .= self::get_term_pills_style( $atts );
			}

			// Timeline style.
			if ( $is_timeline ) {
				$classes[] = 'wprm-recipe-timeline-label-' . ( 'below' === $atts['timeline_label_position'] ? 'below' : 'above' );
				$style .= self::get_timeline_style( $atts );
			}

			// Inline style classes.
			if ( 'inline' === $atts['style'] ) {
				if ( 'none' !== $atts['inline_separator'] ) {
					$classes[] = 'wprm-inline-separator';
					$classes[] = 'wprm-inline-separator-' . $atts['inline_separator'];
				}

				$style .= parent::get_inline_css_variables( 'meta-container', $atts, array( 'separator_color' ) );
			}

			// Custom colors.
			$variables_to_use = array();
			
			if ( (bool) $atts['custom_block_color'] ) { $variables_to_use[] = 'block_color'; }
			if ( (bool) $atts['custom_label_color'] ) { $variables_to_use[] = 'label_color'; }
			if ( (bool) $atts['custom_link_color'] ) { $variables_to_use[] = 'link_color'; }

			if ( $variables_to_use ) {
				$classes[] = 'wprm-meta-container-custom-color';
				$style .= parent::get_inline_css_variables( 'meta-container', $atts, $variables_to_use );
			}

			// Maybe need inline style.
			$inline_style = WPRM_Shortcode_Helper::get_inline_style( $style );

			$output = $show_container ? '<div class="' . esc_attr( implode( ' ', $classes ) ) . '"' . $inline_style . '>' : '';
		}

		// Output individual fields.
		foreach ( $fields_output as $index => $field_output ) {
			// Tag fields with individual term pills already wrap each term, so don't wrap the field again.
			$wrap_in_pill = 'pills' === $atts['style'] && ! $fields_term_pills[ $index ];

			if ( $wrap_in_pill ) {
				$output .= '<div class="wprm-recipe-meta-container-pill">';
			}

			$output .= $field_output;

			if ( $wrap_in_pill ) {
				$output .= '</div>';
			}
		}

		// Maybe close container.
		if ( $show_container ) {
			$output .= '</div>';
		}

		return apply_filters( parent::get_hook(), $output, $atts, $recipe );
	}

	/**
	 * Get the CSS variables for the timeline style.
	 * Only valid values that differ from the defaults are output.
	 *
	 * @since	20.0.0
	 * @param	array $atts Shortcode attributes.
	 */
	private static function get_timeline_style( $atts ) {
		$defaults = parent::get_defaults();
		$variables = array(
			'timeline_gap' => 'size',
			'timeline_circle_size' => 'size',
			'timeline_circle_font_size' => 'size',
			'timeline_circle_background' => 'color',
			'timeline_circle_text' => 'color',
			'timeline_circle_border_width' => 'size',
			'timeline_circle_border' => 'color',
			'timeline_line_width' => 'size',
			'timeline_line_color' => 'color',
		);

		$style = '';
		foreach ( $variables as $key => $type ) {
			$value = isset( $atts[ $key ] ) ? trim( $atts[ $key ] ) : '';

			if ( ! isset( $defaults[ $key ] ) || $value === $defaults[ $key ] ) {
				continue;
			}

			$value = 'color' === $type ? self::sanitize_css_color( $value ) : self::sanitize_css_size( $value );

			if ( false !== $value ) {
				$style .= WPRM_Shortcode_Helper::get_inline_css_variable_output( 'meta-container', $key, $value );
			}
		}

		return $style;
	}

	/**
	 * Get the pill CSS variables for individual tag term pills.
	 * Uses the same variables as the pills container style so both look identical.
	 *
	 * @since	20.0.0
	 * @param	array $atts Shortcode attributes.
	 */
	private static function get_term_pills_style( $atts ) {
		$defaults = parent::get_defaults();
		$variables = array(
			'pills_gap' => array( '--pill-gap', 'size' ),
			'pills_vertical_padding' => array( '--pill-padding-vertical', 'size' ),
			'pills_horizontal_padding' => array( '--pill-padding-horizontal', 'size' ),
			'pills_background' => array( '--pill-background-color', 'color' ),
			'pills_text' => array( '--pill-text-color', 'color' ),
			'pills_border_width' => array( '--pill-borderwidth', 'size' ),
			'pills_border' => array( '--pill-border-color', 'color' ),
			'pills_border_radius' => array( '--pill-border-radius', 'size' ),
		);

		// The pills container style already outputs these, except for the gap variable.
		if ( 'pills' === $atts['style'] ) {
			$variables = array_intersect_key( $variables, array( 'pills_gap' => true ) );
		}

		$style = '';
		foreach ( $variables as $key => $variable ) {
			$value = isset( $atts[ $key ] ) ? trim( $atts[ $key ] ) : '';

			if ( ! isset( $defaults[ $key ] ) || $value === $defaults[ $key ] ) {
				continue;
			}

			$value = 'color' === $variable[1] ? self::sanitize_css_color( $value ) : self::sanitize_css_size( $value );

			if ( false !== $value ) {
				$style .= $variable[0] . ': ' . $value . ';';
			}
		}

		return $style;
	}

	/**
	 * Sanitize a CSS size value, like 10px, 1.5em or 50%.
	 * Unitless numbers are interpreted as pixels.
	 *
	 * @since	20.0.0
	 * @param	mixed $value Value to sanitize.
	 * @return	mixed Sanitized value or false if invalid.
	 */
	public static function sanitize_css_size( $value ) {
		$value = strtolower( trim( (string) $value ) );

		if ( preg_match( '/^(\d{1,4}(?:\.\d{1,4})?|\.\d{1,4})(px|em|rem|%|vh|vw)?$/', $value, $match ) ) {
			return $match[1] . ( isset( $match[2] ) && $match[2] ? $match[2] : 'px' );
		}

		return false;
	}

	/**
	 * Sanitize a CSS color value: hex, rgb(a), hsl(a), a named color or a CSS variable (used by template properties).
	 *
	 * @since	20.0.0
	 * @param	mixed $value Value to sanitize.
	 * @return	mixed Sanitized value or false if invalid.
	 */
	public static function sanitize_css_color( $value ) {
		$value = trim( (string) $value );

		// Custom property names are case-sensitive, so a CSS variable is kept as is.
		if ( preg_match( '/^var\(\s*--[a-zA-Z0-9_-]{1,64}\s*\)$/', $value ) ) {
			return $value;
		}

		$value = strtolower( $value );

		if (
			preg_match( '/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/', $value )
			|| preg_match( '/^(?:rgba?|hsla?)\(\s*[0-9.,%\s\/]+\)$/', $value )
			|| preg_match( '/^[a-z]{3,20}$/', $value )
		) {
			return $value;
		}

		return false;
	}
}

WPRM_SC_Meta_Container::init();