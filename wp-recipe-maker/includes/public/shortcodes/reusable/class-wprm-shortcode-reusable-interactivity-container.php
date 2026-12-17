<?php
/**
 * Internal interactivity component for shortcodes.
 *
 * @link       https://bootstrapped.ventures
 * @since      10.1.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/shortcodes/reusable
 */

require_once( __DIR__ . '/class-wprm-shortcode-reusable-control-options.php' );

/**
 * Reusable interactivity container component for shortcodes.
 *
 * @since      10.1.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/shortcodes/reusable
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Shortcode_Reusable_Interactivity_Container {

	/**
	 * Get attributes for an internal container.
	 *
	 * @since	10.1.0
	 */
	public static function get_atts() {
		return array(
			'interactivity_container' => array(
				'default' => '0',
				'type' => 'toggle',
			),			
			'interactivity_alignment' => array(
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
					'id' => 'interactivity_container',
					'value' => '1',
				),
			),
			'interactivity_vertical_alignment' => array(
				'name' => 'Vertical Alignment',
				'default' => '',
				'type' => 'dropdown',
				'options' => array(
					'' => 'Default',
					'flex-start' => 'Top',
					'center' => 'Middle',
					'flex-end' => 'Bottom',
				),
				'dependency' => array(
					'id' => 'interactivity_container',
					'value' => '1',
				),
			),
			'interactivity_gap' => array(
				'name' => 'Gap',
				'default' => '10px',
				'type' => 'size',
				'dependency' => array(
					'id' => 'interactivity_container',
					'value' => '1',
				),
			),
			'interactivity_order' => array(
				'name' => 'Order',
				'default' => 'regular',
				'type' => 'dropdown',
				'options' => array(
					'regular' => __( 'Regular', 'wp-recipe-maker' ),
					'reverse' => __( 'Reverse', 'wp-recipe-maker' ),
				),
				'dependency' => array(
					'id' => 'interactivity_container',
					'value' => '1',
				),
			),
			'interactivity_float' => array(
				'name' => 'Float',
				'default' => 'none',
				'type' => 'dropdown',
				'options' => array(
					'none' => 'No float, own row',
					'right' => 'Float Right, list wraps around',
				),
				'help' => 'Place the controls next to the first rows, opposite the list markers (mirrored in RTL). With a Narrow Recipe Style, narrow recipe cards show them in their own row again.',
				'dependency' => array(
					'id' => 'interactivity_container',
					'value' => '1',
				),
			),
			'interactivity_top_margin' => array(
				'name' => 'Top Margin',
				'default' => '10px',
				'type' => 'size',
				'dependency' => array(
					'id' => 'interactivity_container',
					'value' => '1',
				),
			),
			'interactivity_horizontal_margin' => array(
				'name' => 'Horizontal Margin',
				'default' => '20px',
				'type' => 'size',
				'dependency' => array(
					'id' => 'interactivity_container',
					'value' => '1',
				),
			),
			'interactivity_bottom_margin' => array(
				'name' => 'Bottom Margin',
				'default' => '0',
				'type' => 'size',
				'dependency' => array(
					'id' => 'interactivity_container',
					'value' => '1',
				),
			),
			'interactivity_background' => array(
				'name' => 'Background Color',
				'default' => '',
				'type' => 'color',
				'dependency' => array(
					'id' => 'interactivity_container',
					'value' => '1',
				),
			),
			'interactivity_text_color' => array(
				'name' => 'Text Color',
				'default' => '',
				'type' => 'color',
				'dependency' => array(
					'id' => 'interactivity_container',
					'value' => '1',
				),
			),
			'interactivity_vertical_padding' => array(
				'name' => 'Vertical Padding',
				'default' => '0px',
				'type' => 'size',
				'dependency' => array(
					'id' => 'interactivity_container',
					'value' => '1',
				),
			),
			'interactivity_horizontal_padding' => array(
				'name' => 'Horizontal Padding',
				'default' => '0px',
				'type' => 'size',
				'dependency' => array(
					'id' => 'interactivity_container',
					'value' => '1',
				),
			),
			'interactivity_narrow' => array(
				'name' => 'Narrow Recipe Style',
				'default' => 'none',
				'type' => 'dropdown',
				'options' => WPRM_Shortcode_Reusable_Control_Options::get_breakpoint_options( 'Same as regular' ),
				'help' => 'Optionally use a different alignment and colors when the recipe card is narrow.',
				'dependency' => array(
					'id' => 'interactivity_container',
					'value' => '1',
				),
			),
			'interactivity_narrow_alignment' => array(
				'name' => 'Narrow Alignment',
				'default' => '',
				'type' => 'dropdown',
				'options' => array(
					'' => 'Same as regular',
					'flex-start' => 'Left',
					'flex-end' => 'Right',
					'center' => 'Center',
					'space-between' => 'Space Between',
					'space-around' => 'Space Around',
				),
				'dependency' => array(
					array(
						'id' => 'interactivity_container',
						'value' => '1',
					),
					array(
						'id' => 'interactivity_narrow',
						'value' => 'none',
						'type' => 'inverse',
					),
				),
			),
			'interactivity_narrow_background' => array(
				'name' => 'Narrow Background Color',
				'default' => '',
				'type' => 'color',
				'dependency' => array(
					array(
						'id' => 'interactivity_container',
						'value' => '1',
					),
					array(
						'id' => 'interactivity_narrow',
						'value' => 'none',
						'type' => 'inverse',
					),
				),
			),
			'interactivity_narrow_text_color' => array(
				'name' => 'Narrow Text Color',
				'default' => '',
				'type' => 'color',
				'dependency' => array(
					array(
						'id' => 'interactivity_container',
						'value' => '1',
					),
					array(
						'id' => 'interactivity_narrow',
						'value' => 'none',
						'type' => 'inverse',
					),
				),
			),
			'interactivity_narrow_vertical_padding' => array(
				'name' => 'Narrow Vertical Padding',
				'default' => '',
				'type' => 'size',
				'help' => 'Leave empty to use the regular padding.',
				'dependency' => array(
					array(
						'id' => 'interactivity_container',
						'value' => '1',
					),
					array(
						'id' => 'interactivity_narrow',
						'value' => 'none',
						'type' => 'inverse',
					),
				),
			),
			'interactivity_narrow_horizontal_padding' => array(
				'name' => 'Narrow Horizontal Padding',
				'default' => '',
				'type' => 'size',
				'help' => 'Leave empty to use the regular padding.',
				'dependency' => array(
					array(
						'id' => 'interactivity_container',
						'value' => '1',
					),
					array(
						'id' => 'interactivity_narrow',
						'value' => 'none',
						'type' => 'inverse',
					),
				),
			),
		);
	}

	/**
	 * Get interactivity container to output.
	 *
	 * @since	10.1.0
	 * @param	mixed $atts Attributes for the shortcode.
	 * @param	string $field Field to get the container for.
	 */
	public static function get_container( $atts, $field ) {
		$classes = array(
			'wprm-interactivity-container',
			'wprm-interactivity-container-' . $field,
		);

		$style = '';

		// Optional different style for narrow recipe cards.
		$narrow = WPRM_Shortcode_Reusable_Control_Options::sanitize_breakpoint( isset( $atts['interactivity_narrow'] ) ? $atts['interactivity_narrow'] : 'none' );
		$narrow_alignment = $narrow && isset( $atts['interactivity_narrow_alignment'] ) && in_array( $atts['interactivity_narrow_alignment'], array( 'flex-start', 'flex-end', 'center', 'space-between', 'space-around' ), true ) ? $atts['interactivity_narrow_alignment'] : false;

		if ( $narrow_alignment ) {
			// Alignment as a variable so the narrow alignment can override it.
			$classes[] = 'wprm-interactivity-container-has-narrow-alignment';
			if ( 'flex-start' !== $atts['interactivity_alignment'] ) {
				$style .= '--wprm-interactivity-alignment: ' . $atts['interactivity_alignment'] . ';';
			}
			$style .= '--wprm-interactivity-narrow-alignment: ' . $narrow_alignment . ';';
		} elseif ( 'flex-start' !== $atts['interactivity_alignment'] ) {
			$style .= 'justify-content: ' . $atts['interactivity_alignment'] . ';';
		}
		// Default stretches the controls to the tallest one.
		if ( isset( $atts['interactivity_vertical_alignment'] ) && in_array( $atts['interactivity_vertical_alignment'], array( 'flex-start', 'center', 'flex-end' ), true ) ) {
			$style .= 'align-items: ' . $atts['interactivity_vertical_alignment'] . ';';
		}
		if ( '10px' !== $atts['interactivity_gap'] ) {
			$style .= 'gap: ' . $atts['interactivity_gap'] . ';';
		}
		if ( 'reverse' === $atts['interactivity_order'] ) {
			$style .= 'flex-direction: row-reverse;';
		}
		if ( '10px' !== $atts['interactivity_top_margin'] || '20px' !== $atts['interactivity_horizontal_margin'] || '0' !== $atts['interactivity_bottom_margin'] ) {
			$style .= 'margin: ' . $atts['interactivity_top_margin'] . ' ' . $atts['interactivity_horizontal_margin'] . ' ' . $atts['interactivity_bottom_margin'] . ';';
		}

		// Optional background, text color and padding. Set as variables so the narrow style can override them.
		$surface = array(
			'background' => 'color',
			'text_color' => 'color',
			'vertical_padding' => 'size',
			'horizontal_padding' => 'size',
		);
		$has_surface = false;

		foreach ( $surface as $key => $type ) {
			$value = isset( $atts[ 'interactivity_' . $key ] ) ? self::sanitize( $atts[ 'interactivity_' . $key ], $type ) : false;

			if ( false !== $value && '0px' !== $value ) {
				$style .= '--wprm-interactivity-' . str_replace( '_', '-', $key ) . ': ' . $value . ';';
				$has_surface = true;
			}

			if ( $narrow ) {
				$narrow_value = isset( $atts[ 'interactivity_narrow_' . $key ] ) ? self::sanitize( $atts[ 'interactivity_narrow_' . $key ], $type ) : false;

				if ( false !== $narrow_value ) {
					$style .= '--wprm-interactivity-narrow-' . str_replace( '_', '-', $key ) . ': ' . $narrow_value . ';';
					$has_surface = true;
				}
			}
		}

		if ( $has_surface ) {
			$classes[] = 'wprm-interactivity-container-has-surface';
		}

		// Optional float, so the list wraps around the controls. Narrow recipe cards put them back in their own row.
		$float = isset( $atts['interactivity_float'] ) && 'right' === $atts['interactivity_float'] ? 'right' : false;
		if ( $float ) {
			$classes[] = 'wprm-interactivity-container-float';
			$classes[] = 'wprm-interactivity-container-float-' . $float;
		}

		if ( $narrow && ( $has_surface || $narrow_alignment || $float ) ) {
			$classes[] = 'wprm-interactivity-container-narrow-' . $narrow;
		}

		// Construct output.
		$container = '<div class="' . esc_attr( implode( ' ', $classes ) ) . '" style="' . esc_attr( $style ) . '">';

		return $container;
	}

	/**
	 * Sanitize a color or size value for the container.
	 *
	 * @since	20.0.0
	 * @param	mixed  $value Value to sanitize.
	 * @param	string $type  Type of value, color or size.
	 * @return	mixed Sanitized value or false if empty or invalid.
	 */
	private static function sanitize( $value, $type ) {
		if ( '' === trim( (string) $value ) ) {
			return false;
		}

		return 'color' === $type ? WPRM_Shortcode_Reusable_Control_Options::sanitize_color( $value ) : WPRM_Shortcode_Reusable_Control_Options::sanitize_size( $value );
	}
}
