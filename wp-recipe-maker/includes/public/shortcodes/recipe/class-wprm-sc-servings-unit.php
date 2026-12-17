<?php
/**
 * Handle the recipe servings unit shortcode.
 *
 * @link       https://bootstrapped.ventures
 * @since      3.2.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/shortcodes/recipe
 */

/**
 * Handle the recipe servings unit shortcode.
 *
 * @since      3.2.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/shortcodes/recipe
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_SC_Servings_Unit extends WPRM_Template_Shortcode {
	public static $shortcode = 'wprm-recipe-servings-unit';

	public static function init() {
		self::$attributes = array(
			'id' => array(
				'default' => '0',
			),
			'text_style' => array(
				'default' => 'normal',
				'type' => 'dropdown',
				'options' => 'text_styles',
			),
		);
		parent::init();
	}

	/**
	 * Output for the shortcode.
	 *
	 * @since	3.2.0
	 * @param	array $atts Options passed along with the shortcode.
	 */
	public static function shortcode( $atts ) {
		$atts = parent::get_attributes( $atts );

		$recipe = WPRM_Template_Shortcodes::get_recipe( $atts['id'] );
		if ( ! $recipe || ! $recipe->servings_unit() ) {
			return apply_filters( parent::get_hook(), '', $atts, $recipe );
		}

		// Output.
		$classes = array(
			'wprm-recipe-servings-unit',
			'wprm-recipe-details-unit',
			'wprm-block-text-' . $atts['text_style'],
		);

		// Add custom class if set.
		if ( $atts['class'] ) { $classes[] = esc_attr( $atts['class'] ); }

		$dynamic = self::get_dynamic_attributes( $recipe );
		if ( $dynamic ) { $classes[] = $dynamic['class']; }
		$data = $dynamic ? $dynamic['attributes'] : '';

		$output = '<span class="' . esc_attr( implode( ' ', $classes ) ) . '"' . $data . '>' . $recipe->servings_unit_for_servings() . '</span>';
		return apply_filters( parent::get_hook(), $output, $atts, $recipe );
	}

	/**
	 * Get the class and data attributes that allow adjustable servings to switch between the singular and plural unit.
	 * Not for units containing shortcodes, as those can't be swapped as plain text.
	 *
	 * @since	20.0.0
	 * @param	mixed $recipe Recipe to get the attributes for.
	 * @return	array|false Class and escaped attributes string, false when the unit doesn't change.
	 */
	public static function get_dynamic_attributes( $recipe ) {
		$singular = $recipe->servings_unit();
		$plural = $recipe->servings_unit_plural();

		if ( ! $singular || ! $plural || false !== strpos( $singular . $plural, '[' ) ) {
			return false;
		}

		return array(
			'class' => 'wprm-recipe-servings-unit-' . $recipe->id(),
			'attributes' => ' data-recipe="' . esc_attr( $recipe->id() ) . '" data-servings-unit-singular="' . esc_attr( $singular ) . '" data-servings-unit-plural="' . esc_attr( $plural ) . '"',
		);
	}
}

WPRM_SC_Servings_Unit::init();