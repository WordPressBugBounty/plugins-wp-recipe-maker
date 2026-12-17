<?php
/**
 * Handle the recipe nutrition label shortcode.
 *
 * @link       https://bootstrapped.ventures
 * @since      4.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/shortcodes/recipe
 */

/**
 * Handle the recipe nutrition label shortcode.
 *
 * @since      4.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/shortcodes/recipe
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_SC_Nutrition_Label extends WPRM_Template_Shortcode {
	public static $shortcode = 'wprm-nutrition-label';

	public static function init() {
		$atts = array(
			'id' => array(
				'default' => '0',
			),
			'section_header' => array(
				'type' => 'header',
				'default' => __( 'Header', 'wp-recipe-maker' ),
			),
			'label_header' => array(
				'type' => 'header',
				'default' => __( 'Nutrition Label', 'wp-recipe-maker' ),
			),
			'style' => array(
				'default' => 'label',
				'nutrition_styles' => true,
				'type' => 'dropdown',
				'options' => array(
					'label' => 'Label',
					'simple' => 'Simple Text',
					'grouped' => 'Grouped',
					'compact' => __( 'Compact', 'wp-recipe-maker' ),
					'macros' => __( 'Macros', 'wp-recipe-maker' ),
				),
			),
			'text_nutrients' => array(
				'name' => __( 'Nutrients', 'wp-recipe-maker' ),
				'type' => 'text',
				'default' => '',
				'dependency' => array( 'id' => 'style', 'value' => array( 'simple', 'grouped' ) ),
			),
			'compact_nutrients' => array(
				'name' => __( 'Nutrients', 'wp-recipe-maker' ),
				'type' => 'text',
				'default' => 'calories, fat, carbohydrates, protein, fiber, sugar, sodium',
				'dependency' => array( 'id' => 'style', 'value' => 'compact' ),
			),
			'macros_nutrients' => array(
				'name' => __( 'Nutrients', 'wp-recipe-maker' ),
				'type' => 'text',
				'default' => 'calories, protein, carbohydrates, fat',
				'dependency' => array( 'id' => 'style', 'value' => 'macros' ),
			),
			'nutrition_accent' => array(
				'name' => __( 'Accent color', 'wp-recipe-maker' ),
				'type' => 'color',
				'default' => '#224d41',
				'dependency' => array( 'id' => 'style', 'value' => array( 'compact', 'macros' ) ),
			),
			'group_width' => array(
				'name' => 'Width',
				'default' => '180px',
				'type' => 'size',
				'dependency' => array(
					'id' => 'style',
					'value' => 'grouped',
				),
			),
			'group_alignment' => array(
				'name' => 'Alignment',
				'default' => 'flex-start',
				'type' => 'dropdown',
				'options' => array(
					'flex-start' => 'Left',
					'flex-end' => 'Right',
					'center' => 'Center',
					'space-between' => 'Space Between',
					'space-around' => 'Space Around',
				),
				'dependency' => array(
					'id' => 'style',
					'value' => 'grouped',
				),
			),
			'group_column_gap' => array(
				'name' => 'Column Gap',
				'default' => '10px',
				'type' => 'size',
				'dependency' => array(
					'id' => 'style',
					'value' => 'grouped',
				),
			),
			'group_item_style' => array(
				'name' => 'Item Style',
				'default' => 'text',
				'type' => 'dropdown',
				'options' => array(
					'text' => 'Text',
					'pills' => 'Pills',
				),
				'dependency' => array(
					'id' => 'style',
					'value' => 'grouped',
				),
			),
			'group_flow' => array(
				'name' => 'Flow',
				'default' => 'rows',
				'type' => 'dropdown',
				'options' => array(
					'rows' => 'Row by Row',
					'columns' => 'Two Columns, Top to Bottom',
				),
				'dependency' => array(
					'id' => 'style',
					'value' => 'grouped',
				),
			),
			'group_stack_width' => array(
				'name' => 'Single Column at Recipe Width',
				'default' => '500',
				'type' => 'dropdown',
				'options' => array(
					'' => 'Never',
					'400' => '400px or less',
					'500' => '500px or less',
					'600' => '600px or less',
					'700' => '700px or less',
					'800' => '800px or less',
					'900' => '900px or less',
				),
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'grouped',
					),
					array(
						'id' => 'group_flow',
						'value' => 'columns',
					),
				),
			),
			'group_row_background' => array(
				'name' => 'Row Background',
				'default' => 'transparent',
				'type' => 'color',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'grouped',
					),
					array(
						'id' => 'group_flow',
						'value' => 'columns',
					),
				),
			),
			'group_row_alternate_background' => array(
				'name' => 'Alternate Row Background',
				'default' => 'transparent',
				'type' => 'color',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'grouped',
					),
					array(
						'id' => 'group_flow',
						'value' => 'columns',
					),
				),
			),
			'group_row_horizontal_padding' => array(
				'name' => 'Row Horizontal Padding',
				'default' => '10px',
				'type' => 'size',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'grouped',
					),
					array(
						'id' => 'group_flow',
						'value' => 'columns',
					),
				),
			),
			'group_row_vertical_padding' => array(
				'name' => 'Row Vertical Padding',
				'default' => '5px',
				'type' => 'size',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'grouped',
					),
					array(
						'id' => 'group_flow',
						'value' => 'columns',
					),
				),
			),
			'group_row_border' => array(
				'name' => 'Row Border',
				'default' => '0',
				'type' => 'toggle',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'grouped',
					),
					array(
						'id' => 'group_flow',
						'value' => 'columns',
					),
				),
			),
			'group_row_border_width' => array(
				'name' => 'Row Border Width',
				'default' => '1px',
				'type' => 'size',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'grouped',
					),
					array(
						'id' => 'group_flow',
						'value' => 'columns',
					),
					array(
						'id' => 'group_row_border',
						'value' => '1',
					),
				),
			),
			'group_row_border_style' => array(
				'name' => 'Row Border Style',
				'default' => 'solid',
				'type' => 'dropdown',
				'options' => 'border_styles',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'grouped',
					),
					array(
						'id' => 'group_flow',
						'value' => 'columns',
					),
					array(
						'id' => 'group_row_border',
						'value' => '1',
					),
				),
			),
			'group_row_border_color' => array(
				'name' => 'Row Border Color',
				'default' => '#eeeeee',
				'type' => 'color',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'grouped',
					),
					array(
						'id' => 'group_flow',
						'value' => 'columns',
					),
					array(
						'id' => 'group_row_border',
						'value' => '1',
					),
				),
			),
			'group_column_divider' => array(
				'name' => 'Column Divider',
				'default' => '0',
				'type' => 'toggle',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'grouped',
					),
					array(
						'id' => 'group_flow',
						'value' => 'columns',
					),
				),
			),
			'group_column_divider_width' => array(
				'name' => 'Column Divider Width',
				'default' => '1px',
				'type' => 'size',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'grouped',
					),
					array(
						'id' => 'group_flow',
						'value' => 'columns',
					),
					array(
						'id' => 'group_column_divider',
						'value' => '1',
					),
				),
			),
			'group_column_divider_style' => array(
				'name' => 'Column Divider Style',
				'default' => 'solid',
				'type' => 'dropdown',
				'options' => 'border_styles',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'grouped',
					),
					array(
						'id' => 'group_flow',
						'value' => 'columns',
					),
					array(
						'id' => 'group_column_divider',
						'value' => '1',
					),
				),
			),
			'group_column_divider_color' => array(
				'name' => 'Column Divider Color',
				'default' => '#eeeeee',
				'type' => 'color',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'grouped',
					),
					array(
						'id' => 'group_flow',
						'value' => 'columns',
					),
					array(
						'id' => 'group_column_divider',
						'value' => '1',
					),
				),
			),
			'bottom_border' => array(
				'default' => '0',
				'type' => 'toggle',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'grouped',
					),
					array(
						'id' => 'group_item_style',
						'value' => 'text',
					),
				),
			),
			'bottom_border_gap' => array(
				'default' => '5px',
				'type' => 'size',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'grouped',
					),
					array(
						'id' => 'group_item_style',
						'value' => 'text',
					),
					array(
						'id' => 'bottom_border',
						'value' => '1',
					),
				),
			),
			'bottom_border_width' => array(
				'default' => '1px',
				'type' => 'size',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'grouped',
					),
					array(
						'id' => 'group_item_style',
						'value' => 'text',
					),
					array(
						'id' => 'bottom_border',
						'value' => '1',
					),
				),
			),
			'bottom_border_style' => array(
				'default' => 'solid',
				'type' => 'dropdown',
				'options' => 'border_styles',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'grouped',
					),
					array(
						'id' => 'group_item_style',
						'value' => 'text',
					),
					array(
						'id' => 'bottom_border',
						'value' => '1',
					),
				),
			),
			'bottom_border_color' => array(
				'default' => '#eeeeee',
				'type' => 'color',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'grouped',
					),
					array(
						'id' => 'group_item_style',
						'value' => 'text',
					),
					array(
						'id' => 'bottom_border',
						'value' => '1',
					),
				),
			),
			'pills_row_gap' => array(
				'default' => '10px',
				'type' => 'size',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'grouped',
					),
					array(
						'id' => 'group_item_style',
						'value' => 'pills',
					),
				),
			),
			'pills_background' => array(
				'default' => '#ffffff',
				'type' => 'color',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'grouped',
					),
					array(
						'id' => 'group_item_style',
						'value' => 'pills',
					),
				),
			),
			'pills_border' => array(
				'default' => '#333333',
				'type' => 'color',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'grouped',
					),
					array(
						'id' => 'group_item_style',
						'value' => 'pills',
					),
				),
			),
			'pills_border_width' => array(
				'default' => '1px',
				'type' => 'size',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'grouped',
					),
					array(
						'id' => 'group_item_style',
						'value' => 'pills',
					),
				),
			),
			'pills_border_radius' => array(
				'default' => '100px',
				'type' => 'size',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'grouped',
					),
					array(
						'id' => 'group_item_style',
						'value' => 'pills',
					),
				),
			),
			'pills_horizontal_padding' => array(
				'name' => 'Horizontal Padding',
				'default' => '15px',
				'type' => 'size',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'grouped',
					),
					array(
						'id' => 'group_item_style',
						'value' => 'pills',
					),
				),
			),
			'pills_vertical_padding' => array(
				'name' => 'Vertical Padding',
				'default' => '5px',
				'type' => 'size',
				'dependency' => array(
					array(
						'id' => 'style',
						'value' => 'grouped',
					),
					array(
						'id' => 'group_item_style',
						'value' => 'pills',
					),
				),
			),
		);

		if ( 'legacy' === WPRM_Settings::get( 'nutrition_label_style' ) ) {
			$atts['label_background_color'] = array(
				'default' => '#ffffff',
				'type' => 'color',
				'dependency' => array(
					'id' => 'style',
					'value' => 'label',
				),
			);
			$atts['label_text_color'] = array(
				'default' => '#000000',
				'type' => 'color',
				'dependency' => array(
					'id' => 'style',
					'value' => 'label',
				),
			);
		}

		$atts = array_merge( $atts, array(
				'nutrition_font_size' => array(
					'name' => __( 'Font Size', 'wp-recipe-maker' ),
					'type' => 'size',
					'default' => '16px',
					'dependency' => array( 'id' => 'style', 'value' => array( 'compact', 'macros' ) ),
				),
				'text_style' => array(
					'default' => 'normal',
					'type' => 'dropdown',
					'options' => 'text_styles',
					'dependency' => array(
						'id' => 'style',
						'value' => 'label',
						'type' => 'inverse',
					),
				),
				'macros_icons' => array(
					'name' => __( 'Show icons', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'default' => '1',
					'dependency' => array( 'id' => 'style', 'value' => 'macros' ),
				),
				'header' => array(
					'default' => '',
					'type' => 'text',
				),
				'header_tag' => array(
					'default' => 'h3',
					'type' => 'dropdown',
					'options' => 'header_tags',
					'dependency' => array(
						'id' => 'header',
						'value' => '',
						'type' => 'inverse',
					),
				),
				'header_style' => array(
					'default' => 'bold',
					'type' => 'dropdown',
					'options' => 'text_styles',
					'dependency' => array(
						'id' => 'header',
						'value' => '',
						'type' => 'inverse',
					),
				),
				'container_header' => array(
					'type' => 'header',
					'default' => __( 'Nutrition Container', 'wp-recipe-maker' ),
				),
				'nutrition_header' => array(
					'type' => 'header',
					'default' => __( 'Nutrition Fields', 'wp-recipe-maker' ),
					'dependency' => array(
						'id' => 'style',
						'value' => 'label',
						'type' => 'inverse',
					),
				),
				'label_color' => array(
					'default' => '#777777',
					'type' => 'color',
					'dependency' => array(
						'id' => 'style',
						'value' => array( 'simple', 'grouped' ),
					),
				),
				'value_color' => array(
					'default' => '#333333',
					'type' => 'color',
					'dependency' => array(
						'id' => 'style',
						'value' => array( 'simple', 'grouped' ),
					),
				),
				'label_separator' => array(
					'default' => ': ',
					'type' => 'text',
					'dependency' => array(
						'id' => 'style',
						'value' => array( 'simple', 'grouped' ),
					),
				),
				'label_style' => array(
					'default' => 'normal',
					'type' => 'dropdown',
					'options' => 'text_styles',
					'dependency' => array(
						'id' => 'style',
						'value' => array( 'simple', 'grouped' ),
					),
				),
				'nutrition_separator' => array(
					'default' => ' | ',
					'type' => 'text',
					'dependency' => array(
						'id' => 'style',
						'value' => 'simple',
					),
				),
				'unit_separator' => array(
					'default' => '',
					'type' => 'text',
					'dependency' => array(
						'id' => 'style',
						'value' => array( 'simple', 'grouped' ),
					),
				),
				'nutrition_values' => array(
					'default' => 'serving',
					'type' => 'dropdown',
					'options' => array(
						'serving' => __( 'Per serving', 'wp-recipe-maker' ),
						'100g' => __( 'Per 100g', 'wp-recipe-maker' ),
					),
					'dependency' => array(
						'id' => 'style',
						'value' => 'label',
						'type' => 'inverse',
					),
				),
				'daily' => array(
					'default' => '0',
					'type' => 'toggle',
					'dependency' => array(
						'id' => 'style',
						'value' => array( 'simple', 'grouped' ),
					),
				),
				'daily_seperator' => array(
					'default' => 'parentheses',
					'type' => 'dropdown',
					'options' => array(
						'parentheses' => 'Parentheses',
						'dash' => 'Dash',
						'none' => 'None',
					),
					'dependency' => array(
						array(
							'id' => 'style',
							'value' => array( 'simple', 'grouped' ),
						),
						array(
							'id' => 'daily',
							'value' => '1',
						),
					),
				),
				'align' => array(
					'default' => 'left',
					'type' => 'dropdown',
					'options' => array(
						'left' => 'Aligned left',
						'center' => 'Aligned center',
						'right' => 'Aligned right',
					),
				),
				'separate_value_from_label' => array(
					'default' => '0',
					'type' => 'toggle',
					'dependency' => array(
						'id' => 'style',
						'value' => 'grouped',
					),
				),
			)
		);

		// These options only apply to the row by row flow of the grouped style.
		$row_flow_only = array( 'group_width', 'group_alignment', 'group_column_gap', 'group_item_style', 'bottom_border', 'bottom_border_gap', 'bottom_border_width', 'bottom_border_style', 'bottom_border_color', 'pills_row_gap', 'pills_background', 'pills_border', 'pills_border_width', 'pills_border_radius', 'pills_horizontal_padding', 'pills_vertical_padding' );
		foreach ( $row_flow_only as $key ) {
			$dependency = $atts[ $key ]['dependency'];
			if ( isset( $dependency['id'] ) ) {
				$dependency = array( $dependency );
			}
			$dependency[] = array(
				'id' => 'group_flow',
				'value' => 'columns',
				'type' => 'inverse',
			);
			$atts[ $key ]['dependency'] = $dependency;
		}

		$atts = WPRM_Shortcode_Helper::insert_atts_after_key( $atts, 'section_header', WPRM_Shortcode_Helper::get_section_atts() );
		$atts = WPRM_Shortcode_Helper::insert_atts_after_key( $atts, 'container_header', WPRM_Shortcode_Helper::get_internal_container_atts() );
		self::$attributes = $atts;

		add_filter( 'wprm_template_parse_shortcode', array( __CLASS__, 'parse_shortcode' ), 10, 2 );
		parent::init();
	}

	/** Populate the ordered picker after Premium and custom fields have registered. */
	public static function parse_shortcode( $shortcodes, $shortcode ) {
		if ( self::$shortcode === $shortcode ) {
			$options = array();
			$controls = array();
			$icons = array(
				'calories'             => 'nutrition-flame',
				'protein'              => 'nutrition-egg',
				'carbohydrates'        => 'nutrition-wheat',
				'fat'                  => 'nutrition-droplet',
				'saturated_fat'        => 'nutrition-droplet',
				'polyunsaturated_fat'  => 'nutrition-droplet',
				'monounsaturated_fat'  => 'nutrition-droplet',
				'trans_fat'            => 'nutrition-droplet',
				'fiber'                => 'nutrition-wheat',
				'sodium'               => 'salt',
				'serving_size'         => 'scale',
			);
			$colors = array(
				'calories'      => '#b74e1f',
				'protein'       => '#5e55a2',
				'carbohydrates' => '#947013',
			);
			foreach ( WPRM_Nutrition::get_fields() as $key => $field ) {
				$options[ $key ] = $field['label'];
				// Key overrides by nutrient, so sorting or temporarily hiding one keeps its choices.
				$dependency = array(
					array( 'id' => 'style', 'value' => 'macros' ),
					array( 'id' => 'macros_icons', 'value' => '1' ),
					array( 'id' => 'macros_nutrients', 'type' => 'includes', 'value' => $key ),
				);
				$controls[ 'macro_icon_' . $key ] = array(
					/* translators: %s: nutrient name. */
					'name' => sprintf( __( '%s icon', 'wp-recipe-maker' ), $field['label'] ),
					'type' => 'icon',
					'item_label' => __( 'Icon', 'wp-recipe-maker' ),
					'default' => $icons[ $key ] ?? 'nutrition-chart',
					'dependency' => $dependency,
					'resettable' => true,
				);
				$controls[ 'macro_color_' . $key ] = array(
					/* translators: %s: nutrient name. */
					'name' => sprintf( __( '%s icon color', 'wp-recipe-maker' ), $field['label'] ),
					'type' => 'color',
					'item_label' => __( 'Icon color', 'wp-recipe-maker' ),
					'default' => $colors[ $key ] ?? '',
					'default_from' => isset( $colors[ $key ] ) ? '' : 'nutrition_accent',
					'dependency' => $dependency,
					'resettable' => true,
				);
			}
			$shortcodes[ $shortcode ] = WPRM_Shortcode_Helper::insert_atts_after_key( $shortcodes[ $shortcode ], 'macros_icons', $controls );
			foreach ( array( 'text_nutrients', 'compact_nutrients', 'macros_nutrients' ) as $attribute ) {
				$shortcodes[ $shortcode ][ $attribute ]['ordered'] = array( 'options' => $options, 'search' => true );
			}
			$shortcodes[ $shortcode ]['text_nutrients']['ordered']['emptyText'] = __( 'Showing all active nutrients. Add fields below to show only those you choose.', 'wp-recipe-maker' );
		}
		return $shortcodes;
	}

	/**
	 * Output for the shortcode.
	 *
	 * @since	4.0.0
	 * @param	array $atts Options passed along with the shortcode.
	 */
	public static function shortcode( $atts ) {
		$atts = parent::get_attributes( $atts );

		$recipe = WPRM_Template_Shortcodes::get_recipe( $atts['id'] );
		if ( ! $recipe || 'disabled' === $atts['align'] ) {
			return apply_filters( parent::get_hook(), '', $atts, $recipe );
		}

		$output = '';

		// Show teaser for Premium only shortcode in Template editor.
		if ( $atts['is_template_editor_preview'] ) {
			$output = '<div class="wprm-template-editor-premium-only">The Nutrition Label is only available in <a href="https://bootstrapped.ventures/wp-recipe-maker/get-the-plugin/">WP Recipe Maker Premium</a>.</div>';
		}

		return apply_filters( parent::get_hook(), $output, $atts, $recipe );
	}
}

WPRM_SC_Nutrition_Label::init();