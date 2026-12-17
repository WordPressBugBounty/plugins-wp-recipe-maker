<?php
/**
 * Shared options for interactive recipe controls.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/shortcodes/reusable
 */

/**
 * Shared options for interactive recipe controls: recipe width breakpoints, width visibility and value sanitizing.
 *
 * Breakpoints use the recipe width classes set by size-conditions.js: .wprm-max-N when the recipe is N pixels or narrower,
 * .wprm-min-N when it is wider. This follows the recipe card width, not the viewport.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/shortcodes/reusable
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Shortcode_Reusable_Control_Options {

	/**
	 * Recipe width breakpoints that have size classes.
	 *
	 * @since	20.0.0
	 * @var		array
	 */
	public static $breakpoints = array( 900, 800, 700, 600, 500, 400 );

	/**
	 * Get dropdown options for a recipe width breakpoint.
	 *
	 * @since	20.0.0
	 * @param	string $none_label Label for the option without breakpoint.
	 * @return	array Dropdown options.
	 */
	public static function get_breakpoint_options( $none_label = 'Never' ) {
		$options = array(
			'none' => $none_label,
		);

		foreach ( self::$breakpoints as $breakpoint ) {
			$options[ 'recipe-' . $breakpoint ] = 'When recipe is ' . $breakpoint . 'px or smaller';
		}

		return $options;
	}

	/**
	 * Sanitize a recipe width breakpoint value like "recipe-600".
	 *
	 * @since	20.0.0
	 * @param	mixed $value Value to sanitize.
	 * @return	mixed Breakpoint in pixels or false if there is no valid breakpoint.
	 */
	public static function sanitize_breakpoint( $value ) {
		if ( is_string( $value ) && preg_match( '/^recipe-(\d{3})$/', $value, $match ) && in_array( intval( $match[1] ), self::$breakpoints, true ) ) {
			return intval( $match[1] );
		}

		return false;
	}

	/**
	 * Get attributes for the placement of controls shown in the section header, used by the section header output.
	 * Only added by shortcodes that can show controls in their header.
	 *
	 * @since	20.0.0
	 * @param	array $controls Attributes that show a control in the header when set to "header".
	 */
	public static function get_header_actions_atts( $controls ) {
		$dependency = array();
		foreach ( $controls as $control ) {
			$dependency[] = array(
				'id' => $control,
				'value' => 'header',
			);
		}

		return array(
			'header_actions_position' => array(
				'name' => 'Header Controls Position',
				'default' => 'after-line',
				'type' => 'dropdown',
				'options' => array(
					'after-line' => 'After the decoration',
					'before-line' => 'Between header text and decoration',
				),
				'dependency' => $dependency,
				'dependency_compare' => 'OR',
			),
			'header_actions_gap' => array(
				'name' => 'Header Controls Gap',
				'default' => '10px',
				'type' => 'size',
				'dependency' => array(
					'id' => 'header_actions_position',
					'value' => 'before-line',
				),
			),
			'header_actions_reflow' => array(
				'name' => 'Move Controls Below Header',
				'default' => 'recipe-600',
				'type' => 'dropdown',
				'options' => self::get_breakpoint_options(),
				'help' => 'Based on the width of the recipe card. The same controls move to their own line below the header text.',
				'dependency' => array(
					'id' => 'header_actions_position',
					'value' => 'before-line',
				),
			),
			'header_actions_reflow_align' => array(
				'name' => 'Moved Controls Alignment',
				'default' => 'header',
				'type' => 'dropdown',
				'options' => array(
					'header' => 'Same as header',
					'flex-start' => 'Left',
					'center' => 'Center',
					'flex-end' => 'Right',
					'space-between' => 'Space Between',
				),
				'dependency' => array(
					array(
						'id' => 'header_actions_position',
						'value' => 'before-line',
					),
					array(
						'id' => 'header_actions_reflow',
						'value' => 'none',
						'type' => 'inverse',
					),
				),
			),
		);
	}

	/**
	 * Get the width visibility attribute for a control.
	 *
	 * @since	20.0.0
	 * @param	array $dependency Optional dependency for the attribute.
	 * @return	array Attribute definition.
	 */
	public static function get_visibility_att( $dependency = false ) {
		$options = array(
			'all' => 'Always show',
		);

		foreach ( self::$breakpoints as $breakpoint ) {
			$options[ 'narrow-' . $breakpoint ] = 'Only when recipe is ' . $breakpoint . 'px or smaller';
		}
		foreach ( self::$breakpoints as $breakpoint ) {
			$options[ 'wide-' . $breakpoint ] = 'Only when recipe is wider than ' . $breakpoint . 'px';
		}

		$att = array(
			'name' => 'Show On',
			'default' => 'all',
			'type' => 'dropdown',
			'options' => $options,
			'help' => 'Based on the width of the recipe card. Use the preview width to check both cases.',
		);

		if ( $dependency ) {
			$att['dependency'] = $dependency;
		}

		return $att;
	}

	/**
	 * Get the class for a width visibility value.
	 *
	 * @since	20.0.0
	 * @param	mixed $value Visibility value, like "narrow-600" or "wide-600".
	 * @return	string Class to add or empty string when always visible.
	 */
	public static function get_visibility_class( $value ) {
		if ( is_string( $value ) && preg_match( '/^(narrow|wide)-(\d{3})$/', $value, $match ) && in_array( intval( $match[2] ), self::$breakpoints, true ) ) {
			return 'wprm-control-visibility-' . $match[1] . '-' . $match[2];
		}

		return '';
	}

	/**
	 * Sanitize a CSS color: hex, rgb(a), hsl(a), a named color or a CSS variable (used by template properties).
	 *
	 * @since	20.0.0
	 * @param	mixed $value Value to sanitize.
	 * @return	mixed Sanitized value or false if invalid.
	 */
	public static function sanitize_color( $value ) {
		$value = trim( (string) $value );

		if (
			preg_match( '/^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/', $value )
			|| preg_match( '/^(?:rgba?|hsla?)\(\s*[0-9.,%\s\/]+\)$/i', $value )
			|| preg_match( '/^[a-zA-Z]{3,20}$/', $value )
			|| preg_match( '/^var\(\s*--[a-zA-Z0-9_-]{1,64}\s*\)$/', $value )
		) {
			return $value;
		}

		return false;
	}

	/**
	 * Sanitize a CSS size like 10px, 1.5em or 50%, or a CSS variable. Unitless numbers are pixels.
	 *
	 * @since	20.0.0
	 * @param	mixed $value Value to sanitize.
	 * @return	mixed Sanitized value or false if invalid.
	 */
	public static function sanitize_size( $value ) {
		$value = trim( (string) $value );

		if ( preg_match( '/^(\d{1,4}(?:\.\d{1,4})?|\.\d{1,4})(px|em|rem|%|vh|vw)?$/i', $value, $match ) ) {
			return $match[1] . ( isset( $match[2] ) && $match[2] ? strtolower( $match[2] ) : 'px' );
		}
		if ( preg_match( '/^var\(\s*--[a-zA-Z0-9_-]{1,64}\s*\)$/', $value ) ) {
			return $value;
		}

		return false;
	}
}
