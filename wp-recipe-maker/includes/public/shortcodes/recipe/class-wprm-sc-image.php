<?php
/**
 * Handle the recipe image shortcode.
 *
 * @link       https://bootstrapped.ventures
 * @since      3.2.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/shortcodes/recipe
 */

/**
 * Handle the recipe image shortcode.
 *
 * @since      3.2.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/shortcodes/recipe
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_SC_Image extends WPRM_Template_Shortcode {
	public static $shortcode = 'wprm-recipe-image';

	public static function init() {
		self::$attributes = array(
			'id' => array(
				'default' => '0',
			),
			'default' => array(
				'default' => '',
			),
			'style' => array(
				'default' => 'normal',
				'type' => 'dropdown',
				'options' => array(
					'normal' => 'Normal',
					'rounded' => 'Rounded',
					'circle' => 'Circle',
				),
			),
			'rounded_radius' => array(
				'default' => '5px',
				'type' => 'size',
				'dependency' => array(
					'id' => 'style',
					'value' => 'rounded',
				),
			),
			'size' => array(
				'default' => '',
				'type' => 'image_size'
			),
			'border_width' => array(
				'default' => '0px',
				'type' => 'size',
			),
			'border_style' => array(
				'default' => 'solid',
				'type' => 'dropdown',
				'options' => 'border_styles',
			),
			'border_color' => array(
				'default' => '#666666',
				'type' => 'color',
			),
			'link' => array(
				'default' => '0',
				'type' => 'toggle',
			),
		);
		self::$attributes = array_merge( self::$attributes, self::get_fit_atts() );

		parent::init();
	}

	/**
	 * Get the attributes for the responsive image fill options.
	 * Shared with the general image shortcode.
	 *
	 * @since	20.0.0
	 */
	public static function get_fit_atts() {
		$cover_dependency = array(
			'id' => 'fit',
			'value' => 'cover',
		);

		return array(
			'fit_header' => array(
				'type' => 'header',
				'default' => __( 'Responsive Fill', 'wp-recipe-maker' ),
			),
			'fit' => array(
				'default' => 'default',
				'type' => 'dropdown',
				'options' => array(
					'default' => 'Default',
					'cover' => 'Cover (crop to fill)',
				),
				'help' => 'Cover always uses the full available width and crops the image as needed. The image size setting is still used to pick the image source.',
			),
			'fit_height' => array(
				'default' => 'ratio',
				'type' => 'dropdown',
				'options' => array(
					'ratio' => 'Use aspect ratio',
					'fill' => 'Fill height of parent column',
				),
				'help' => 'To fill the height, the image should be the only block in a layout column that stretches to the height of its row.',
				'dependency' => $cover_dependency,
			),
			'aspect_ratio' => array(
				'default' => '',
				'type' => 'text',
				'help' => 'For example 4:3, 16/9 or 1.5. Leave empty to use the forced image size or the original image ratio.',
				'dependency' => $cover_dependency,
			),
			'min_height' => array(
				'default' => '',
				'type' => 'size',
				'dependency' => $cover_dependency,
			),
			'focal_x' => array(
				'name' => 'Focal Point Horizontal (%)',
				'default' => '50',
				'type' => 'number',
				'dependency' => $cover_dependency,
			),
			'focal_y' => array(
				'name' => 'Focal Point Vertical (%)',
				'default' => '50',
				'type' => 'number',
				'dependency' => $cover_dependency,
			),
			'responsive_breakpoint' => array(
				'default' => 'recipe-600',
				'type' => 'dropdown',
				'options' => array(
					'none' => 'Never',
					'recipe-900' => 'When recipe is 900px or smaller',
					'recipe-800' => 'When recipe is 800px or smaller',
					'recipe-700' => 'When recipe is 700px or smaller',
					'recipe-600' => 'When recipe is 600px or smaller',
					'recipe-500' => 'When recipe is 500px or smaller',
					'recipe-400' => 'When recipe is 400px or smaller',
				),
				'help' => 'Match this with the width at which the parent layout columns stack. Below this width the image stops filling the height and the minimum height is ignored.',
				'dependency' => $cover_dependency,
			),
			'responsive_aspect_ratio' => array(
				'default' => '',
				'type' => 'text',
				'help' => 'Aspect ratio to use below the breakpoint. Leave empty to use the regular aspect ratio.',
				'dependency' => array(
					$cover_dependency,
					array(
						'id' => 'responsive_breakpoint',
						'value' => 'none',
						'type' => 'inverse',
					),
				),
			),
		);
	}

	/**
	 * Get classes and inline style for the responsive image fill options.
	 *
	 * @since	20.0.0
	 * @param	array $atts 		Shortcode attributes.
	 * @param	mixed $size 		Image size that was requested.
	 * @param	bool  $force_size 	Whether the size was forced.
	 * @return	mixed False if fill is not used, array with classes and style otherwise.
	 */
	public static function get_fit( $atts, $size, $force_size ) {
		if ( ! isset( $atts['fit'] ) || 'cover' !== $atts['fit'] ) {
			return false;
		}

		$fill = isset( $atts['fit_height'] ) && 'fill' === $atts['fit_height'];

		$classes = array(
			'wprm-image-fit-cover',
			$fill ? 'wprm-image-fit-fill' : 'wprm-image-fit-ratio',
		);
		$style = '';

		// Aspect ratio, falling back to the forced image size.
		$ratio = self::sanitize_aspect_ratio( isset( $atts['aspect_ratio'] ) ? $atts['aspect_ratio'] : '' );
		if ( false === $ratio && $force_size && is_array( $size ) && $size[0] && $size[1] ) {
			$ratio = self::sanitize_aspect_ratio( $size[0] . '/' . $size[1] );
		}
		if ( false !== $ratio ) {
			$style .= '--wprm-image-fit-aspect-ratio: ' . $ratio . ';';
		}

		$min_height = isset( $atts['min_height'] ) && '' !== trim( $atts['min_height'] ) ? WPRM_SC_Meta_Container::sanitize_css_size( $atts['min_height'] ) : false;
		if ( false !== $min_height ) {
			$style .= '--wprm-image-fit-min-height: ' . $min_height . ';';
		}

		$focal_x = self::sanitize_focal_point( isset( $atts['focal_x'] ) ? $atts['focal_x'] : '' );
		$focal_y = self::sanitize_focal_point( isset( $atts['focal_y'] ) ? $atts['focal_y'] : '' );
		if ( '50' !== $focal_x || '50' !== $focal_y ) {
			$style .= '--wprm-image-fit-position: ' . $focal_x . '% ' . $focal_y . '%;';
		}

		// Responsive behavior, based on the recipe width classes.
		$breakpoint = isset( $atts['responsive_breakpoint'] ) ? $atts['responsive_breakpoint'] : '';
		if ( preg_match( '/^recipe-(400|500|600|700|800|900)$/', $breakpoint ) ) {
			$classes[] = 'wprm-image-fit-responsive-' . $breakpoint;

			$responsive_ratio = self::sanitize_aspect_ratio( isset( $atts['responsive_aspect_ratio'] ) ? $atts['responsive_aspect_ratio'] : '' );
			$responsive_ratio = false !== $responsive_ratio ? $responsive_ratio : $ratio;

			if ( false !== $responsive_ratio ) {
				$classes[] = 'wprm-image-fit-has-responsive-ratio';
				$style .= '--wprm-image-fit-responsive-aspect-ratio: ' . $responsive_ratio . ';';
			}
		}

		return array(
			'classes' => $classes,
			'style' => $style,
		);
	}

	/**
	 * Remove the inline "max-width: ...px; height: auto;" the recipe image adds for URL images
	 * (like the demo recipe) and in the Gutenberg preview. Inline styles would win over the
	 * fit CSS, overflowing the fill height and stopping small images from filling the width.
	 *
	 * @since	20.0.0
	 * @param	string $img Image HTML.
	 * @return	string Image HTML without the inline sizing.
	 */
	public static function remove_shell_size_style( $img ) {
		$img = preg_replace( '/(<img\b[^>]*?\sstyle="[^"]*?)max-width:\s*\d+(?:\.\d+)?px;\s*height:\s*auto;?\s*/i', '$1', $img, 1 );
		return preg_replace( '/(<img\b[^>]*?)\sstyle="\s*"/i', '$1', $img, 1 );
	}

	/**
	 * Sanitize an aspect ratio like 4:3, 16/9, 3x2 or 1.5.
	 *
	 * @since	20.0.0
	 * @param	mixed $value Value to sanitize.
	 * @return	mixed Ratio as a number string or false if invalid.
	 */
	public static function sanitize_aspect_ratio( $value ) {
		$value = strtolower( trim( (string) $value ) );

		if ( ! preg_match( '/^(\d{1,5}(?:\.\d{1,4})?)(?:\s*[:\/x]\s*(\d{1,5}(?:\.\d{1,4})?))?$/', $value, $match ) ) {
			return false;
		}

		$width = floatval( $match[1] );
		$height = isset( $match[2] ) ? floatval( $match[2] ) : 1.0;

		if ( 0 >= $width || 0 >= $height ) {
			return false;
		}

		$ratio = $width / $height;

		// Ignore extreme ratios that would make the image unusable.
		if ( ! is_finite( $ratio ) || 0.1 > $ratio || 10 < $ratio ) {
			return false;
		}

		return rtrim( rtrim( number_format( $ratio, 4, '.', '' ), '0' ), '.' );
	}

	/**
	 * Sanitize a focal point percentage between 0 and 100.
	 *
	 * @since	20.0.0
	 * @param	mixed $value Value to sanitize.
	 * @return	string Percentage without unit, 50 if invalid.
	 */
	public static function sanitize_focal_point( $value ) {
		$value = trim( (string) $value );

		if ( ! is_numeric( $value ) ) {
			return '50';
		}

		$value = floatval( $value );
		if ( ! is_finite( $value ) ) {
			return '50';
		}

		$value = max( 0, min( 100, $value ) );

		return rtrim( rtrim( number_format( $value, 2, '.', '' ), '0' ), '.' );
	}

	/**
	 * Output for the shortcode.
	 *
	 * @since	3.2.0
	 * @param	array $atts Options passed along with the shortcode.
	 */
	public static function shortcode( $atts ) {
		$atts = parent::get_attributes( $atts );

		// Use explicit size if set.
		$size = $atts['size'];
		$force_size = false;

		// If no explicit size set, use value set in settings or default one.
		if ( ! $size ) {
			$settings_size = 'legacy' === WPRM_Settings::get( 'recipe_template_mode' ) ? WPRM_Settings::get( 'template_recipe_image' ) : false;
			$size = $settings_size ? $settings_size : $atts['default'];
		}

		// Check if size should be handled as array.
		preg_match( '/^(\d+)x(\d+)(\!?)$/i', $size, $match );
		if ( ! empty( $match ) ) {
			$size = array( intval( $match[1] ), intval( $match[2] ) );
			$force_size = isset( $match[3] ) && '!' === $match[3];
		}

		$recipe = WPRM_Template_Shortcodes::get_recipe( $atts['id'] );
		if ( ! $recipe || ! $recipe->image_id() ) {
			return apply_filters( parent::get_hook(), '', $atts, $recipe );
		}
		
		// Output.
		$classes = array(
			'wprm-recipe-image',
			'wprm-block-image-' . $atts['style'],
		);

		// Add custom class if set.
		if ( $atts['class'] ) { $classes[] = esc_attr( $atts['class'] ); }

		// Responsive fill.
		$fit = self::get_fit( $atts, $size, $force_size );
		if ( $fit ) {
			$classes = array_merge( $classes, $fit['classes'] );
		}
		
		$thumbnail_size = WPRM_Shortcode_Helper::get_thumbnail_image_size( $recipe->image_id(), $size, $force_size );
		$img = $recipe->image( $thumbnail_size );

		if ( $fit ) {
			$img = self::remove_shell_size_style( $img );
		}

		// Image Style.
		$style = '';
		$style .= 'border-width: ' . $atts['border_width'] . ';';
		$style .= 'border-style: ' . $atts['border_style'] . ';';
		$style .= 'border-color: ' . $atts['border_color'] . ';';

		if ( 'rounded' === $atts['style'] ) {
			$style .= 'border-radius: ' . $atts['rounded_radius'] . ';';
		}

		// Forced size only picks the image source when filling, the CSS handles the dimensions.
		if ( $force_size && ! $fit ) {
			$style .= WPRM_Shortcode_Helper::get_force_image_size_style( $size );
		}

		$img = WPRM_Shortcode_Helper::add_inline_style( $img, $style );

		// Prevent lazy image loading on print page.
		if ( 'print' === WPRM_Context::get() ) {
			$img = str_ireplace( ' class="', ' class="skip-lazy disable-lazyload ', $img );
		}

		// Link image.
		if ( $atts['link'] && $recipe->permalink() ) {
			$url = $recipe->permalink();

			$target = $recipe->parent_url_new_tab() ? ' target="_blank"' : '';
			
			$rel = '';
			if ( $recipe->parent_url_nofollow() ) { $rel .= ' nofollow'; }
			if ( $recipe->parent_url_noopener() ) { $rel .= ' noopener'; }
			$rel = $rel ? ' rel="' . trim( $rel ) . '"' : '';

			if ( false !== stripos( $img, ' href="' ) ) {
				$img = preg_replace( '/\shref=\"[^\"]*"/', ' href="' . esc_url( $url ) . '"' . $target . $rel, $img );
			} else {
				$img = '<a href="' . esc_url( $url ) . '"' . $target . $rel . '>' . $img . '</a>';
			}
		}

		$wrapper_style = $fit ? WPRM_Shortcode_Helper::get_inline_style( $fit['style'] ) : '';

		$output = '<div class="' . esc_attr( implode( ' ', $classes ) ). '"' . $wrapper_style . '>' . $img . '</div>';
		return apply_filters( parent::get_hook(), $output, $atts, $recipe );
	}
}

WPRM_SC_Image::init();