<?php
/**
 * Reusable full width list row presentation for shortcodes.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/shortcodes/reusable
 */

/**
 * Reusable full width list row presentation for shortcodes.
 *
 * Rows keep the existing list indentation, so checkboxes, advanced markers and
 * regular list markers stay in their current position. The row background is
 * extended over the indentation with a box-shadow (see _list-rows.scss).
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/shortcodes/reusable
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Shortcode_Reusable_List_Rows {

	/**
	 * Get attributes for the list rows.
	 *
	 * @since	20.0.0
	 * @param	array $extra_dependency Optional extra dependency to add to all attributes.
	 */
	public static function get_atts( $extra_dependency = false ) {
		$rows_dependency = array(
			'id' => 'list_rows',
			'value' => '1',
		);

		$atts = array(
			'list_rows_header' => array(
				'type' => 'header',
				'default' => __( 'List Rows', 'wp-recipe-maker' ),
			),
			'list_rows' => array(
				'name' => 'Full Width Rows',
				'default' => '0',
				'type' => 'toggle',
			),
			'list_row_background' => array(
				'name' => 'Row Background',
				'default' => 'transparent',
				'type' => 'color',
				'dependency' => $rows_dependency,
			),
			'list_row_alternate_background' => array(
				'name' => 'Alternate Row Background',
				'default' => 'transparent',
				'type' => 'color',
				'dependency' => $rows_dependency,
			),
			'list_row_stripes_restart' => array(
				'name' => 'Restart Stripes in Each Group',
				'default' => '1',
				'type' => 'toggle',
				'dependency' => $rows_dependency,
			),
			'list_row_horizontal_padding' => array(
				'name' => 'Row Horizontal Padding',
				'default' => '10px',
				'type' => 'size',
				'dependency' => $rows_dependency,
			),
			'list_row_vertical_padding' => array(
				'name' => 'Row Vertical Padding',
				'default' => '5px',
				'type' => 'size',
				'dependency' => $rows_dependency,
			),
		);

		if ( $extra_dependency ) {
			foreach ( $atts as $key => $att ) {
				if ( isset( $att['dependency'] ) ) {
					$atts[ $key ]['dependency'] = array( $att['dependency'], $extra_dependency );
				} else {
					$atts[ $key ]['dependency'] = $extra_dependency;
				}
			}
		}

		return $atts;
	}

	/**
	 * Check if the full width rows are enabled.
	 *
	 * @since	20.0.0
	 * @param	array $atts Shortcode attributes.
	 */
	public static function is_enabled( $atts ) {
		return isset( $atts['list_rows'] ) && (bool) $atts['list_rows'];
	}

	/**
	 * Get the class to add to the shortcode container.
	 *
	 * @since	20.0.0
	 * @param	array $atts Shortcode attributes.
	 */
	public static function get_container_class( $atts ) {
		return self::is_enabled( $atts ) ? 'wprm-list-rows' : '';
	}

	/**
	 * Get the CSS variables to add to the shortcode container.
	 *
	 * @since	20.0.0
	 * @param	array $atts Shortcode attributes.
	 */
	public static function get_css_variables( $atts ) {
		if ( ! self::is_enabled( $atts ) ) {
			return '';
		}

		$variables = array(
			'background' => self::sanitize_color( isset( $atts['list_row_background'] ) ? $atts['list_row_background'] : '', 'transparent' ),
			'alternate-background' => self::sanitize_color( isset( $atts['list_row_alternate_background'] ) ? $atts['list_row_alternate_background'] : '', 'transparent' ),
			'padding-x' => self::sanitize_size( isset( $atts['list_row_horizontal_padding'] ) ? $atts['list_row_horizontal_padding'] : '', '10px' ),
			'padding-y' => self::sanitize_size( isset( $atts['list_row_vertical_padding'] ) ? $atts['list_row_vertical_padding'] : '', '5px' ),
		);

		// Indentation of the list items, needed to extend the row background over it.
		if ( isset( $atts['force_item_position'] ) && (bool) $atts['force_item_position'] && isset( $atts['list_item_position'] ) ) {
			$variables['indent'] = self::sanitize_size( $atts['list_item_position'], '32px' );
		}

		$output = '';
		foreach ( $variables as $key => $value ) {
			$output .= '--wprm-list-row-' . $key . ': ' . $value . ';';
		}

		return $output;
	}

	/**
	 * Get the class for a specific row.
	 *
	 * @since	20.0.0
	 * @param	array $atts		 Shortcode attributes.
	 * @param	int   $row_index Zero-based index of the row in its stripe sequence.
	 */
	public static function get_row_class( $atts, $row_index ) {
		if ( ! self::is_enabled( $atts ) ) {
			return '';
		}

		return 1 === $row_index % 2 ? 'wprm-list-row wprm-list-row-alternate' : 'wprm-list-row';
	}

	/**
	 * Whether the stripe sequence restarts in each group.
	 *
	 * @since	20.0.0
	 * @param	array $atts Shortcode attributes.
	 */
	public static function stripes_restart( $atts ) {
		return ! isset( $atts['list_row_stripes_restart'] ) || (bool) $atts['list_row_stripes_restart'];
	}

	/**
	 * Sanitize a CSS color value, falling back when invalid.
	 * Allows hex, color keywords, rgb(a)/hsl(a) and CSS variables.
	 *
	 * @since	20.0.0
	 * @param	mixed  $value	 Value to sanitize.
	 * @param	string $fallback Value to use when invalid.
	 */
	public static function sanitize_color( $value, $fallback = 'transparent' ) {
		if ( ! is_string( $value ) ) {
			return $fallback;
		}

		$value = trim( $value );

		if ( preg_match( '/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i', $value )
			|| preg_match( '/^[a-z]{3,30}$/i', $value )
			|| preg_match( '/^(?:rgb|rgba|hsl|hsla)\([0-9.,%\/\sdeg]+\)$/i', $value )
			|| preg_match( '/^var\(\s*--[a-z0-9_-]+\s*(?:,\s*(?:#[0-9a-f]{3,8}|[a-z]{3,30})\s*)?\)$/i', $value ) ) {
			return $value;
		}

		return $fallback;
	}

	/**
	 * Sanitize a non-negative CSS size value, falling back when invalid.
	 * Unitless numbers are interpreted as pixels.
	 *
	 * @since	20.0.0
	 * @param	mixed  $value	 Value to sanitize.
	 * @param	string $fallback Value to use when invalid.
	 */
	public static function sanitize_size( $value, $fallback = '0px' ) {
		if ( ! is_string( $value ) && ! is_int( $value ) && ! is_float( $value ) ) {
			return $fallback;
		}

		$value = trim( (string) $value );

		if ( preg_match( '/^(?:\d+(?:\.\d+)?|\.\d+)$/', $value ) ) {
			return $value . 'px';
		}

		if ( preg_match( '/^(?:\d+(?:\.\d+)?|\.\d+)(?:px|em|rem|%|ch|ex|vw|vh|pt)$/i', $value )
			|| preg_match( '/^var\(\s*--[a-z0-9_-]+\s*\)$/i', $value ) ) {
			return $value;
		}

		return $fallback;
	}

	/**
	 * Sanitize a CSS border style, falling back when invalid.
	 *
	 * @since	20.0.0
	 * @param	mixed  $value	 Value to sanitize.
	 * @param	string $fallback Value to use when invalid.
	 */
	public static function sanitize_border_style( $value, $fallback = 'solid' ) {
		$allowed = array( 'none', 'hidden', 'dotted', 'dashed', 'solid', 'double', 'groove', 'ridge', 'inset', 'outset' );

		return is_string( $value ) && in_array( $value, $allowed, true ) ? $value : $fallback;
	}
}
