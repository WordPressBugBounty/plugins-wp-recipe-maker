<?php
/**
 * Providing helper functions to use in the recipe shortcodes.
 *
 * @link       https://bootstrapped.ventures
 * @since      6.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/shortcodes
 */

// Include reusable components.
require_once( WPRM_DIR . 'includes/public/shortcodes/reusable/class-wprm-shortcode-reusable-advanced-list.php' );
require_once( WPRM_DIR . 'includes/public/shortcodes/reusable/class-wprm-shortcode-reusable-label-container.php' );
require_once( WPRM_DIR . 'includes/public/shortcodes/reusable/class-wprm-shortcode-reusable-list-rows.php' );
require_once( WPRM_DIR . 'includes/public/shortcodes/reusable/class-wprm-shortcode-reusable-section-header.php' );
require_once( WPRM_DIR . 'includes/public/shortcodes/reusable/class-wprm-shortcode-reusable-checkbox.php' );
require_once( WPRM_DIR . 'includes/public/shortcodes/reusable/class-wprm-shortcode-reusable-collapsible-button.php' );
require_once( WPRM_DIR . 'includes/public/shortcodes/reusable/class-wprm-shortcode-reusable-interactivity-container.php' );
require_once( WPRM_DIR . 'includes/public/shortcodes/reusable/class-wprm-shortcode-reusable-internal-container.php' );
require_once( WPRM_DIR . 'includes/public/shortcodes/reusable/class-wprm-shortcode-reusable-toggle-switch.php' );

/**
 * Providing helper functions to use in the recipe shortcodes.
 *
 * @since      6.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/shortcodes
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Shortcode_Helper {
	/**
	 * Insert an array of attributes after a specific key.
	 *
	 * @since	10.0.0
	 * @param	array $atts Attributes to insert into.
	 * @param	string $key Key to insert after.
	 * @param	array $atts_to_add Attributes to insert.
	 */
	public static function insert_atts_after_key( $atts, $key, $atts_to_add ) {
		$key_position = array_search( $key, array_keys( $atts ) );

		if ( false === $key_position ) {
			return $atts;
		}

		$new_atts = array_merge( array_slice( $atts, 0, $key_position + 1 ), $atts_to_add );
		$new_atts = array_merge( $new_atts, array_slice( $atts, $key_position + 1 ) );

		return $new_atts;
	}

    /**
	 * Get attributes for the label container.
	 *
	 * @since	6.0.0
	 */
	public static function get_label_container_atts() {
		return WPRM_Shortcode_Reusable_Label_Container::get_atts();
    }

    /**
	 * Get label container.
	 *
	 * @since	6.0.0
	 * @param	mixed $atts Attributes for the shortcode.
	 * @param	string $fields Field to get the container for.
     * @param	string $content Content to put inside the container.
	 */
	public static function get_label_container( $atts, $fields, $content ) {
		return WPRM_Shortcode_Reusable_Label_Container::get_container( $atts, $fields, $content );
	}

	/**
	 * Get attributes for a section.
	 *
	 * @since	6.0.0
	 */
	public static function get_section_atts() {
		return WPRM_Shortcode_Reusable_Section_Header::get_atts();
	}
	
	/**
	 * Get section header to output.
	 *
	 * @since	6.0.0
	 * @param	mixed $atts Attributes for the shortcode.
	 * @param	string $field Field to get the header for.
	 * @param	string $args Optional arguments.
	 */
	public static function get_section_header( $atts, $field, $args = array() ) {
		return WPRM_Shortcode_Reusable_Section_Header::get_header( $atts, $field, $args );
	}

	/**
	 * Get attributes for the advanced list style.
	 *
	 * @since	10.1.0
	 */
	public static function get_advanced_list_atts() {
		return WPRM_Shortcode_Reusable_Advanced_List::get_atts();
	}

	/**
	 * Get attributes for list checkboxes.
	 *
	 * @since	10.0.0
	 */
	public static function get_checkbox_atts() {
		return WPRM_Shortcode_Reusable_Checkbox::get_atts();
	}

	/**
	 * Get attributes for an interactivity container.
	 *
	 * @since	10.1.0
	 */
	public static function get_interactivity_container_atts() {
		return WPRM_Shortcode_Reusable_Interactivity_Container::get_atts();
	}
	
	/**
	 * Get interactivity container to output.
	 *
	 * @since	10.1.0
	 * @param	mixed $atts Attributes for the shortcode.
	 * @param	string $field Field to get the container for.
	 */
	public static function get_interactivity_container( $atts, $field ) {
		return WPRM_Shortcode_Reusable_Interactivity_Container::get_container( $atts, $field );
	}

	/**
	 * Get attributes for an internal container.
	 *
	 * @since	10.0.0
	 */
	public static function get_internal_container_atts() {
		return WPRM_Shortcode_Reusable_Internal_Container::get_atts();
	}
	
	/**
	 * Get internal container to output.
	 *
	 * @since	10.0.0
	 * @param	mixed $atts Attributes for the shortcode.
	 * @param	string $field Field to get the container for.
	 */
	public static function get_internal_container( $atts, $field ) {
		return WPRM_Shortcode_Reusable_Internal_Container::get_container( $atts, $field );
	}

	/**
	 * Get toggle switch to output.
	 *
	 * @since	7.0.0
	 * @param	mixed $atts 	Attributes for the shortcode.
	 * @param	string $args	Arguments for the output.
	 */
	public static function get_toggle_switch( $atts, $args ) {
		return WPRM_Shortcode_Reusable_Toggle_Switch::get_switch( $atts, $args );
	}

	/**
	 * Get attributes for a toggle switch.
	 *
	 * @since	7.0.0
	 */
	public static function get_toggle_switch_atts() {
		return WPRM_Shortcode_Reusable_Toggle_Switch::get_atts();
	}

	/**
	 * Sanitize HTML in shortcode for output.
	 *
	 * @since	8.6.0
	 */
	public static function sanitize_html( $text ) {
		if ( is_array( $text ) || is_object( $text ) ) {
			return '';
		}

		if ( ! is_string( $text ) ) {
			$text = (string) $text;
		}

		if ( $text ) {
			$text = str_replace( '&quot;', '"', $text );
			$text = wp_kses_post( $text );
		}

		return $text;
	}

	/**
	 * Sanitize HTML element in shortcode for output.
	 *
	 * @since	9.2.0
	 */
	public static function sanitize_html_element( $tag ) {
		$allowed = array(
			'p' => 'p',
			'span' => 'span',
			'div' => 'div',
			'h1' => 'h1',
			'h2' => 'h2',
			'h3' => 'h3',
			'h4' => 'h4',
			'h5' => 'h5',
			'h6' => 'h6',
		);

		if ( ! isset( $allowed[ $tag ] ) ) {
			$tag = 'span';
		}

		return $tag;
	}

	/**
	 * Add inline style to image.
	 *
	 * @since	9.1.0
	 */
	public static function add_inline_style( $html, $style, $tag = 'img' ) {
		if ( $html && $style ) {
			$start_pos = stripos( $html, '<' . $tag );

			if ( false !== $start_pos ) {
				$end_pos = stripos( $html, '>', $start_pos );

				if ( false !== $end_pos ) {
					$element = substr( $html, $start_pos, $end_pos - $start_pos + 1 );

					if ( false !== stripos( $element, ' style="' ) ) {
						$element = preg_replace( '/ style="(.*?);?"/i', ' style="$1;wprm_new_style_placeholder"', $element );
						$element = str_replace( 'wprm_new_style_placeholder', esc_attr( $style ), $element );
					} else {
						$element = str_ireplace( '<' . $tag, '<' . $tag . ' style="' . esc_attr( $style ) . '"', $element );
					}

					$html = substr_replace( $html, $element, $start_pos, $end_pos - $start_pos + 1 );
				}
			}
		}

		return $html;
	}

	/**
	 * Get style to force image size.
	 *
	 * @since	9.1.0
	 */
	public static function get_force_image_size_style( $size ) {
		$style = '';

		$style .= 'width: ' . $size[0] . 'px;';
		$style .= 'max-width: 100%;';
		$style .= 'height: ' . $size[1] . 'px;';
		$style .= 'object-fit: cover;';

		return $style;
	}

	/**
	 * Get the thumbnail size they need to get.
	 *
	 * @since	9.2.0
	 */
	public static function get_thumbnail_image_size( $image_id, $size, $force_size ) {
		$thumbnail_size = $size;

		if ( is_array( $size ) && $size[0] && $size[1] && $force_size ) {
			$ratio = $size[0] / $size[1];

			$original_image = wp_get_attachment_image_src( $image_id, 'full' );

			if ( $original_image && $original_image[1] && $original_image[2] ) {
				$original_image_ratio = $original_image[1] / $original_image[2];

				if ( $ratio > $original_image_ratio ) {
					// Need at least the full width.
					$thumbnail_size = array( $size[0], 999999 );
				} else {
					// Need at least the full height.
					$thumbnail_size = array( 999999, $size[1] );
				}
			}
		}

		return $thumbnail_size;
	}

	/**
	 * Get inline style.
	 *
	 * @since	10.0.0
	 * @param string $inline_css CSS to add to the style attribute.
	 */
	public static function get_inline_style( $inline_css ) {
		$style = '';

		// TODO Add setting.
		if ( true ) {
			if ( $inline_css ) {
				$style = ' style="' . esc_attr( $inline_css ) . '"';
			}
		}

		return $style;
	}

	/**
	 * Get inline CSS variables to set.
	 *
	 * @since	10.0.0
	 * @param string $prefix 			Prefix for the variables.
	 * @param array  $atts   			Attributes for the shortcode.
	 * @param array  $defaults 			Default values for the attributes.
	 * @param array  $keys   			Keys to include in the variables.
	 */
	public static function get_inline_css_variables( $prefix, $atts, $defaults, $keys ) {
		$output = '';

		foreach ( $keys as $key ) {
			if ( isset( $atts[ $key ] ) ) {
				$value = $atts[ $key ];
				$default = isset( $defaults[ $key ] ) ? $defaults[ $key ] : null;

				if ( is_null( $default ) || $value !== $default ) {
					$output .= self::get_inline_css_variable_output( $prefix, $key, $value );
				}
			}
		}

		return $output;
	}

	public static function test_inline_css_variables( $prefix, $defaults, $keys ) {
		foreach ( $keys as $key ) {
			$default = isset( $defaults[ $key ] ) ? $defaults[ $key ] : 'DEFAULT NOT FOUND';

			$output = self::get_inline_css_variable_output( $prefix, $key, $default );
			echo $output . '<br/>';
		}
		die();
	}

	/**
	 * Sanitize a free size value: a non-negative length or a single CSS variable.
	 *
	 * @since	20.0.0
	 * @param	mixed $value Raw value, like 5px, 0.25em, 0 or var(--my-gap).
	 * @return	string Clean value or an empty string when invalid or empty.
	 */
	public static function sanitize_css_size( $value ) {
		if ( ! is_string( $value ) && ! is_numeric( $value ) ) {
			return '';
		}

		$value = trim( (string) $value );

		if ( preg_match( '/^(\d{1,4}(?:\.\d{1,3})?|\.\d{1,3})(px|em|rem|%)?$/i', $value, $match ) ) {
			if ( 0.0 === floatval( $match[1] ) ) {
				return '0';
			}

			// Unitless numbers come from typing in the number field before picking a unit.
			$unit = isset( $match[2] ) && '' !== $match[2] ? strtolower( $match[2] ) : 'px';
			return $match[1] . $unit;
		}

		// A single variable without fallback, for template palette values. Case is kept.
		if ( preg_match( '/^var\(--[a-zA-Z0-9_-]{1,60}\)$/', $value ) ) {
			return $value;
		}

		return '';
	}

	/**
	 * Attributes for the optional outer margin and icon gap of button-like links.
	 * Both are empty by default, which keeps the spacing from the stylesheet.
	 *
	 * @since	20.0.0
	 */
	public static function get_link_spacing_atts() {
		return array(
			'button_margin' => array(
				'name' => __( 'Outer Margin', 'wp-recipe-maker' ),
				'default' => '',
				'type' => 'size',
				'help' => __( 'Space around the button on all sides, for example 0 for none. Leave empty to keep the default margin.', 'wp-recipe-maker' ),
				'dependency' => array(
					'id' => 'style',
					'value' => 'text',
					'type' => 'inverse',
				),
			),
			'icon_gap' => array(
				'name' => __( 'Icon Gap', 'wp-recipe-maker' ),
				'default' => '',
				'type' => 'size',
				'help' => __( 'Space between the icon and the text. Leave empty to keep the default (a regular space). Not used without text.', 'wp-recipe-maker' ),
				'dependency' => array(
					'id' => 'icon',
					'value' => '',
					'type' => 'inverse',
				),
			),
		);
	}

	/**
	 * Get the optional outer margin and icon gap for one button-like link.
	 * Nothing changes while both attributes are empty.
	 *
	 * @since	20.0.0
	 * @param	array  $atts Shortcode attributes with style, button_margin and icon_gap.
	 * @param	string $icon Icon HTML for this link, including its trailing space. Empty without icon.
	 * @param	string $text Text of this link. Empty without text.
	 * @return	array  'style' to append to the inline style, 'classes' to add and the 'icon' HTML to output.
	 */
	public static function get_link_spacing( $atts, $icon, $text ) {
		$spacing = array(
			'style' => '',
			'classes' => array(),
			'icon' => $icon,
		);

		if ( 'legacy' === WPRM_Settings::get( 'recipe_template_mode' ) ) {
			return $spacing;
		}

		// Uniform margin replaces the default (0 5px 5px 0 for inline buttons, mirrored in RTL).
		$margin = isset( $atts['button_margin'] ) ? self::sanitize_css_size( $atts['button_margin'] ) : '';
		if ( '' !== $margin && isset( $atts['style'] ) && 'text' !== $atts['style'] ) {
			$spacing['style'] .= 'margin: ' . $margin . ';';
		}

		// The gap replaces the space after the icon, so it is only used with both an icon and text.
		$gap = isset( $atts['icon_gap'] ) ? self::sanitize_css_size( $atts['icon_gap'] ) : '';
		if ( '' !== $gap && $icon && '' !== trim( (string) $text ) ) {
			$spacing['icon'] = rtrim( $icon );
			$spacing['classes'][] = 'wprm-recipe-link-icon-gap';
			$spacing['style'] .= '--wprm-recipe-link-icon-gap: ' . $gap . ';';
		}

		return $spacing;
	}

	public static function get_inline_css_variable_output( $prefix, $key, $value ) {
		$variable_key = strtolower( str_replace( '_', '-', $key ) );

		// Prevent border-width styling problem caused by WordPress.
		$variable_key = str_replace( 'border-width', 'borderwidth', $variable_key );
		$variable_key = str_replace( 'border-top-width', 'border-topwidth', $variable_key );
		$variable_key = str_replace( 'border-right-width', 'border-rightwidth', $variable_key );
		$variable_key = str_replace( 'border-bottom-width', 'border-bottomwidth', $variable_key );
		$variable_key = str_replace( 'border-left-width', 'border-leftwidth', $variable_key );
		$variable_key = str_replace( 'border-top-color', 'border-topcolor', $variable_key );
		$variable_key = str_replace( 'border-right-color', 'border-rightcolor', $variable_key );
		$variable_key = str_replace( 'border-bottom-color', 'border-bottomcolor', $variable_key );
		$variable_key = str_replace( 'border-left-color', 'border-leftcolor', $variable_key );

		$variable = '--wprm-' . $prefix . '-' . $variable_key;
		return $variable . ': ' . $value . ';';
	}
}
