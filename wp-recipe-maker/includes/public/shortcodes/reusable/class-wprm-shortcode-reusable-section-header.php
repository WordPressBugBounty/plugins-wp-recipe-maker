<?php
/**
 * Section header component for shortcodes.
 *
 * @link       https://bootstrapped.ventures
 * @since      10.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/shortcodes/reusable
 */

require_once( __DIR__ . '/class-wprm-shortcode-reusable-control-options.php' );

/**
 * Reusable section header component for shortcodes.
 *
 * @since      10.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/shortcodes/reusable
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Shortcode_Reusable_Section_Header {

	/**
	 * Get attributes for a section.
	 *
	 * @since	6.0.0
	 */
	public static function get_atts() {
		return array(
			'header' => array(
				'default' => '',
				'type' => 'text',
				'help' => __( 'Supports recipe placeholders like %recipe_name% and recipe-type text switches like %type{food=Ingredients|howto=Materials|default=Ingredients}%.', 'wp-recipe-maker' ),
			),
			'header_tag' => array(
				'name' => 'Tag',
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
				'name' => 'Style',
				'default' => 'bold',
				'type' => 'dropdown',
				'options' => 'text_styles',
				'dependency' => array(
					'id' => 'header',
					'value' => '',
					'type' => 'inverse',
				),
			),
			'header_align' => array(
				'name' => 'Alignment',
				'default' => 'left',
				'type' => 'dropdown',
				'options' => array(
					'left' => 'Left',
					'center' => 'Center',
					'right' => 'Right',
				),
				'dependency' => array(
                    array(
                        'id' => 'header',
                        'value' => '',
                        'type' => 'inverse',
					),
				),
			),
			'header_background_color' => array(
				'name' => 'Background Color',
				'default' => '',
				'type' => 'color',
				'dependency' => array(
                    array(
                        'id' => 'header',
                        'value' => '',
                        'type' => 'inverse',
					),
				),
			),
			'header_vertical_padding' => array(
				'name' => 'Vertical Padding',
				'default' => '0px',
				'type' => 'size',
				'dependency' => array(
                    array(
                        'id' => 'header',
                        'value' => '',
                        'type' => 'inverse',
					),
				),
			),
			'header_horizontal_padding' => array(
				'name' => 'Horizontal Padding',
				'default' => '0px',
				'type' => 'size',
				'dependency' => array(
                    array(
                        'id' => 'header',
                        'value' => '',
                        'type' => 'inverse',
					),
				),
			),
			'header_bottom_margin' => array(
				'name' => 'Bottom Margin',
				'default' => '0px',
				'type' => 'size',
				'dependency' => array(
                    array(
                        'id' => 'header',
                        'value' => '',
                        'type' => 'inverse',
					),
				),
			),
			'header_decoration' => array(
				'name' => 'Decoration',
				'default' => 'none',
				'type' => 'dropdown',
				'options' => array(
					'none' => 'None',
					'line' => 'Line',
					'icon' => 'Icon',
					'icon-line' => 'Icon & Line',
					'spacer' => 'Spacer',
				),
				'dependency' => array(
					'id' => 'header',
					'value' => '',
					'type' => 'inverse',
				),
			),
			'header_line_width' => array(
				'name' => 'Line Width',
				'default' => '1px',
				'type' => 'size',
				'dependency' => array(
                    array(
                        'id' => 'header',
                        'value' => '',
                        'type' => 'inverse',
					),
					array(
                        'id' => 'header_decoration',
                        'value' => array( 'line', 'icon-line' ),
					),
				),
			),
			'header_line_color' => array(
				'name' => 'Line Color',
				'default' => '#9B9B9B',
				'type' => 'color',
				'dependency' => array(
                    array(
                        'id' => 'header',
                        'value' => '',
                        'type' => 'inverse',
					),
					array(
                        'id' => 'header_decoration',
                        'value' => array( 'line', 'icon-line' ),
					),
				),
			),
			'header_icon' => array(
				'name' => 'Icon',
				'default' => '',
				'type' => 'icon',
				'dependency' => array(
					array(
						'id' => 'header',
						'value' => '',
						'type' => 'inverse',
					),
					array(
						'id' => 'header_decoration',
						'value' => array( 'icon', 'icon-line' ),
					),
				),
			),
			'header_icon_color' => array(
				'name' => 'Icon Color',
				'default' => '#333333',
				'type' => 'color',
				'dependency' => array(
					array(
						'id' => 'header',
						'value' => '',
						'type' => 'inverse',
					),
					array(
						'id' => 'header_decoration',
						'value' => array( 'icon', 'icon-line' ),
					),
					array(
						'id' => 'header_icon',
						'value' => '',
						'type' => 'inverse',
					),
				),
			),
			'header_collapsible' => array(
				'name' => 'Collapsible',
				'default' => '0',
				'type' => 'toggle',
				'dependency' => array(
					'id' => 'header',
					'value' => '',
					'type' => 'inverse',
				),
			),
			'header_icon_collapsed' => array(
				'name' => 'Icon Collapsed',
				'default' => 'arrow-small-up',
				'type' => 'icon',
				'dependency' => array(
					array(
						'id' => 'header',
						'value' => '',
						'type' => 'inverse',
					),
					array(
						'id' => 'header_collapsible',
						'value' => '1',
					),
				),
			),
			'header_icon_expanded' => array(
				'name' => 'Icon Expanded',
				'default' => 'arrow-small-down',
				'type' => 'icon',
				'dependency' => array(
					array(
						'id' => 'header',
						'value' => '',
						'type' => 'inverse',
					),
					array(
						'id' => 'header_collapsible',
						'value' => '1',
					),
				),
			),
			'header_collapsible_icon_color' => array(
				'name' => 'Icon Color',
				'default' => '#333333',
				'type' => 'color',
				'dependency' => array(
					array(
						'id' => 'header',
						'value' => '',
						'type' => 'inverse',
					),
					array(
						'id' => 'header_collapsible',
						'value' => '1',
					),
				),
			),
		);
	}

	/**
	 * Get section header to output.
	 *
	 * @since	6.0.0
	 * @param	mixed $atts Attributes for the shortcode.
	 * @param	string $field Field to get the header for.
	 * @param	string $args Optional arguments.
	 */
	public static function get_header( $atts, $field, $args = array() ) {
		$header = '';

		if ( $atts['header'] ) {
			$classes = array(
				'wprm-recipe-header',
				'wprm-recipe-' . $field . '-header',
				'wprm-block-text-' . $atts['header_style'],
				'wprm-align-' . $atts['header_align'],
				'wprm-header-decoration-' . $atts['header_decoration'],
			);

			// Custom header line style.
			$header_line_style = '';

			if ( '#000000' !== $atts['header_line_color'] ) {
				$header_line_style .= 'border-color: ' . $atts['header_line_color'] . ';';
			}
			if ( '1px' !== $atts['header_line_width'] ) {
				$header_line_style .= 'border-width: ' . $atts['header_line_width'] . ';';
			}

			$header_line_style = WPRM_Shortcode_Helper::get_inline_style( $header_line_style );

			// Add decoration before/after header. The icon is always right before the header text.
			$decoration_before = '';
			$decoration_after = '';
			$icon = '';
			if ( 'line' === $atts['header_decoration'] || 'icon-line' === $atts['header_decoration'] ) {
				if ( 'left' === $atts['header_align'] || 'center' === $atts['header_align'] ) {
					$decoration_after = '<div class="wprm-decoration-line"' . $header_line_style . '></div>';
				}
				if ( 'right' === $atts['header_align'] || 'center' === $atts['header_align'] ) {
					$decoration_before = '<div class="wprm-decoration-line"' . $header_line_style . '></div>';
				}
			} elseif ( 'spacer' === $atts['header_decoration'] ) {
				if ( 'left' === $atts['header_align'] || 'center' === $atts['header_align'] ) {
					$decoration_after = '<div class="wprm-decoration-spacer"></div>';
				}
				if ( 'right' === $atts['header_align'] || 'center' === $atts['header_align'] ) {
					$decoration_before = '<div class="wprm-decoration-spacer"></div>';
				}
			}

			if ( ( 'icon' === $atts['header_decoration'] || 'icon-line' === $atts['header_decoration'] ) && $atts['header_icon'] ) {
				$icon = WPRM_Icon::get( $atts['header_icon'], $atts['header_icon_color'] );

				if ( $icon ) {
					$icon = '<span class="wprm-recipe-icon" aria-hidden="true">' . trim( $icon ) . '</span>';
				}
			}

			// Controls to show in the header, in their regular order.
			$actions = array();
			$actions_with_visibility = false;

			$controls = array();
			if ( 'ingredients' === $field ) {
				$controls = array(
					'unit_conversion' => array( 'WPRM_SC_Unit_Conversion', 'unit_conversion_atts' ),
					'adjustable_servings' => array( 'WPRM_SC_Adjustable_Servings', 'adjustable_servings_atts' ),
				);
			} elseif ( 'instructions' === $field ) {
				$controls = array(
					'cook_mode' => array( 'WPRM_SC_Cook_Mode', 'cook_mode_atts' ),
					'prevent_sleep' => array( 'WPRM_SC_Prevent_Sleep', 'prevent_sleep_atts' ),
					'media_toggle' => array( 'WPRM_SC_Media_Toggle', 'media_toggle_atts' ),
				);
			}

			foreach ( $controls as $control => $control_args ) {
				if ( isset( $atts[ $control ] ) && 'header' === $atts[ $control ] && isset( $args[ $control_args[1] ] ) ) {
					$actions[] = call_user_func( array( $control_args[0], 'shortcode' ), $args[ $control_args[1] ] );

					if ( isset( $args[ $control_args[1] ]['visibility'] ) && WPRM_Shortcode_Reusable_Control_Options::get_visibility_class( $args[ $control_args[1] ]['visibility'] ) ) {
						$actions_with_visibility = true;
					}
				}
			}

			$actions_position = isset( $atts['header_actions_position'] ) && 'before-line' === $atts['header_actions_position'] ? 'before-line' : 'after-line';

			$before_header = $decoration_before . $icon;
			$after_header = $decoration_after;

			if ( $actions && 'after-line' === $actions_position && ! $actions_with_visibility ) {
				// Default output, controls after the decoration. Class is added once per control, as before.
				foreach ( $actions as $action ) {
					$after_header .= '&nbsp;' . $action;
					$classes[] = 'wprm-header-has-actions';
				}
			} else {
				// Controls in their own wrapper. Leave out gated or missing controls so no empty wrapper is output.
				$actions = array_filter( array_map( 'trim', $actions ) );

				if ( $actions ) {
					$classes[] = 'wprm-header-has-actions';
					$classes[] = 'wprm-header-actions-' . $actions_position;

					$actions_style = '';
					$actions_gap = isset( $atts['header_actions_gap'] ) ? WPRM_Shortcode_Reusable_Control_Options::sanitize_size( $atts['header_actions_gap'] ) : false;
					if ( false !== $actions_gap && '10px' !== $actions_gap ) {
						$actions_style = ' style="' . esc_attr( '--wprm-header-actions-gap: ' . $actions_gap . ';' ) . '"';
					}

					$actions_classes = array(
						'wprm-recipe-header-actions',
					);

					if ( 'before-line' === $actions_position ) {
						$reflow = WPRM_Shortcode_Reusable_Control_Options::sanitize_breakpoint( isset( $atts['header_actions_reflow'] ) ? $atts['header_actions_reflow'] : 'recipe-600' );

						if ( $reflow ) {
							$classes[] = 'wprm-header-actions-reflow-' . $reflow;

							$reflow_align = isset( $atts['header_actions_reflow_align'] ) ? $atts['header_actions_reflow_align'] : 'header';
							if ( ! in_array( $reflow_align, array( 'flex-start', 'center', 'flex-end', 'space-between' ), true ) ) {
								$header_align_to_flex = array(
									'left' => 'flex-start',
									'center' => 'center',
									'right' => 'flex-end',
								);
								$reflow_align = isset( $header_align_to_flex[ $atts['header_align'] ] ) ? $header_align_to_flex[ $atts['header_align'] ] : 'flex-start';
							}
							$actions_classes[] = 'wprm-recipe-header-actions-reflow-' . $reflow_align;
						}
					}

					$actions_output = '<div class="' . esc_attr( implode( ' ', $actions_classes ) ) . '"' . $actions_style . '>' . implode( '', $actions ) . '</div>';

					if ( 'after-line' === $actions_position ) {
						$after_header .= $actions_output;
					} elseif ( 'right' === $atts['header_align'] ) {
						// Decoration is before the header text, so the controls go between the decoration and the text.
						$before_header = $decoration_before . $actions_output . $icon;
					} else {
						$after_header = $actions_output . $decoration_after;
					}
				}
			}

			// Header collapsible.
			$collapsible_output = '';
			if ( (bool) $atts['header_collapsible'] ) {
				$collapsible_output = WPRM_Shortcode_Reusable_Collapsible_Button::get_html(
					$atts['header_icon_collapsed'],
					$atts['header_icon_expanded'],
					$atts['header_collapsible_icon_color'],
					'header'
				);

				if ( $collapsible_output ) {
					$classes[] = 'wprm-expandable-container-separated';
					$classes[] = 'wprm-expandable-expanded';

					$after_header .= $collapsible_output;
				}
			}

			// Header text with optional placeholders.
			$header_text = WPRM_i18n::maybe_translate( $atts['header'] );
			if ( isset( $atts['id'] ) ) {
				$recipe = WPRM_Template_Shortcodes::get_recipe( $atts['id'] );
				if ( $recipe ) {
					$header_text = $recipe->replace_placeholders( $header_text );
				}
			}

			// Custom inline styling.
			$style = '';

			if ( '0px' !== $atts['header_vertical_padding'] || '0px' !== $atts['header_horizontal_padding'] ) {
				$style .= 'padding: ' . $atts['header_vertical_padding'] . ' ' . $atts['header_horizontal_padding'] . ';';
			}
			if ( '' !== $atts['header_background_color'] ) {
				$style .= 'background-color: ' . $atts['header_background_color'] . ';';
			}

			$tag = WPRM_Shortcode_Helper::sanitize_html_element( $atts['header_tag'] );
			$header .= '<' . $tag . ' class="' . esc_attr( implode( ' ', $classes ) ) . '" style="' . esc_attr( $style ) . '">' . $before_header . WPRM_Shortcode_Helper::sanitize_html( $header_text ) . $after_header . '</' . $tag . '>';

			if ( '0px' !== $atts['header_bottom_margin'] ) {
				$header .= do_shortcode( '[wprm-spacer size="' . $atts['header_bottom_margin'] . '"]' );
			}
		}

		return $header;
	}
}
