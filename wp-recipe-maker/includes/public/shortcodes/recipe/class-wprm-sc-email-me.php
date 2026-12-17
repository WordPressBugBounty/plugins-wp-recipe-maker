<?php
/**
 * Handle the "Email Me the Recipe" shortcode.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/shortcodes/recipe
 */

/**
 * Handle the "Email Me the Recipe" shortcode.
 *
 * A button that opens the "Email me this recipe" form (Email Collection). It
 * only shows when that place can ask the current visitor, so it never leads
 * to a form that cannot work.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/shortcodes/recipe
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_SC_Email_Me extends WPRM_Template_Shortcode {
	public static $shortcode = 'wprm-recipe-email-me';

	public static function init() {
		self::$attributes = array(
			'id' => array(
				'default' => '0',
			),
			'style' => array(
				'default' => 'text',
				'type' => 'dropdown',
				'options' => array(
					'text' => 'Text',
					'button' => 'Button',
					'inline-button' => 'Inline Button',
					'wide-button' => 'Full Width Button',
				),
			),
			'icon' => array(
				'default' => '',
				'type' => 'icon',
			),
			'text' => array(
				'default' => __( 'Email Me the Recipe', 'wp-recipe-maker' ),
				'type' => 'text',
			),
			'text_style' => array(
				'default' => 'normal',
				'type' => 'dropdown',
				'options' => 'text_styles',
			),
			'icon_color' => array(
				'default' => '#333333',
				'type' => 'color',
				'dependency' => array(
					'id' => 'icon',
					'value' => '',
					'type' => 'inverse',
				),
			),
			'text_color' => array(
				'default' => '#333333',
				'type' => 'color',
				'dependency' => array(
					'id' => 'text',
					'value' => '',
					'type' => 'inverse',
				),
			),
			'horizontal_padding' => array(
				'default' => '5px',
				'type' => 'size',
				'dependency' => array(
					'id' => 'style',
					'value' => 'text',
					'type' => 'inverse',
				),
			),
			'vertical_padding' => array(
				'default' => '5px',
				'type' => 'size',
				'dependency' => array(
					'id' => 'style',
					'value' => 'text',
					'type' => 'inverse',
				),
			),
			'button_color' => array(
				'default' => '#ffffff',
				'type' => 'color',
				'dependency' => array(
					'id' => 'style',
					'value' => 'text',
					'type' => 'inverse',
				),
			),
			'border_color' => array(
				'default' => '#333333',
				'type' => 'color',
				'dependency' => array(
					'id' => 'style',
					'value' => 'text',
					'type' => 'inverse',
				),
			),
			'border_radius' => array(
				'default' => '0px',
				'type' => 'size',
				'dependency' => array(
					'id' => 'style',
					'value' => 'text',
					'type' => 'inverse',
				),
			),
		);
		parent::init();
	}

	/**
	 * Whether the button can be shown to the current visitor for a recipe.
	 *
	 * Not in print, feeds or AMP, not on previews or pages where a filter turns
	 * the prompt off, and only while "Email me this recipe" asks this visitor
	 * (switched on, prompt enabled, Premium, privacy link, storage) and the
	 * visitor may print the recipe. The parent post is not rendered for this:
	 * the button is part of that post, so rendering it here would never end.
	 * The request checks the full rule.
	 *
	 * @since	20.0.0
	 * @param	mixed $recipe Recipe.
	 */
	public static function is_available( $recipe ) {
		if ( 'print' === WPRM_Context::get() || is_feed() || ( function_exists( 'is_amp_endpoint' ) && is_amp_endpoint() ) ) {
			return false;
		}

		if ( ! WPRM_Email_Collection::page_offers_prompt() || ! WPRM_Email_Collection::is_place_active( WPRM_Email_Collection_Recipe_Email::PLACEMENT ) ) {
			return false;
		}

		// The page the recipe is being shown on, when that is not its parent post. A button
		// placed before the recipe card comes first, so nothing is remembered yet: then the
		// current page counts when the visitor may read it and its content holds the recipe
		// (the check the request makes for the page it names, without rendering anything).
		$page = WPRM_Recipe_Manager::get_public_render_context( $recipe->id() );
		if ( ! $page ) {
			$page = WPRM_Recipe_Manager::get_public_render_post_id( $recipe->id(), array( 'wprm_public_post' => (string) get_the_ID() ) );
		}

		return WPRM_Print::has_permission( $recipe, $page, false );
	}

	/**
	 * Output for the shortcode.
	 *
	 * @since	20.0.0
	 * @param	array $atts Options passed along with the shortcode.
	 */
	public static function shortcode( $atts ) {
		$atts = parent::get_attributes( $atts );

		$recipe = WPRM_Template_Shortcodes::get_recipe( $atts['id'] );
		if ( ! $recipe || ! $recipe->id() ) {
			return apply_filters( parent::get_hook(), '', $atts, $recipe );
		}

		// Shown in the Template Editor so it can be placed and styled before the place is switched on.
		if ( ! $atts['is_template_editor_preview'] && ! self::is_available( $recipe ) ) {
			return apply_filters( parent::get_hook(), '', $atts, $recipe );
		}

		// Get optional icon.
		$icon = '';
		if ( $atts['icon'] ) {
			$icon = WPRM_Icon::get( $atts['icon'], $atts['icon_color'] );

			if ( $icon ) {
				$icon = '<span class="wprm-recipe-icon wprm-recipe-email-me-icon" aria-hidden="true">' . $icon . '</span> ';
			}
		}

		// Output.
		$classes = array(
			'wprm-recipe-email-me',
			'wprm-recipe-link',
			'wprm-block-text-' . $atts['text_style'],
		);

		// Add custom class if set.
		if ( $atts['class'] ) { $classes[] = esc_attr( $atts['class'] ); }

		$css = 'color: ' . $atts['text_color'] . ';';
		if ( 'text' !== $atts['style'] ) {
			$classes[] = 'wprm-recipe-email-me-' . $atts['style'];
			$classes[] = 'wprm-recipe-link-' . $atts['style'];
			$classes[] = 'wprm-color-accent';

			$css .= 'background-color: ' . $atts['button_color'] . ';';
			$css .= 'border-color: ' . $atts['border_color'] . ';';
			$css .= 'border-radius: ' . $atts['border_radius'] . ';';
			$css .= 'padding: ' . $atts['vertical_padding'] . ' ' . $atts['horizontal_padding'] . ';';
		}

		// Text and optional aria-label.
		$text = WPRM_i18n::maybe_translate( $atts['text'] );

		$aria_label = '';
		if ( ! $text ) {
			$aria_label = ' aria-label="' . esc_attr__( 'Email Me the Recipe', 'wp-recipe-maker' ) . '"';
		}

		$style = WPRM_Shortcode_Helper::get_inline_style( $css );
		$output = '<button type="button" class="' . esc_attr( implode( ' ', $classes ) ) . '" data-recipe-id="' . esc_attr( $recipe->id() ) . '" aria-haspopup="dialog"' . $style . $aria_label . '>' . $icon . WPRM_Shortcode_Helper::sanitize_html( $text ) . '</button>';
		return apply_filters( parent::get_hook(), $output, $atts, $recipe );
	}
}

WPRM_SC_Email_Me::init();
