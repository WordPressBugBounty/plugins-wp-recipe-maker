<?php
/**
 * Handle the recipe rating shortcode.
 *
 * @link       https://bootstrapped.ventures
 * @since      3.2.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/shortcodes/recipe
 */

/**
 * Handle the recipe rating shortcode.
 *
 * @since      3.2.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/shortcodes/recipe
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_SC_Rating extends WPRM_Template_Shortcode {
	public static $shortcode = 'wprm-recipe-rating';

	private static $uid = 0;

	public static function init() {
		self::$attributes = array(
			'id' => array(
				'default' => '0',
			),
			'display' => array(
				'default' => 'stars',
				'type' => 'dropdown',
				'options' => array(
					'stars' => 'Stars',
					'stars-details' => 'Stars with Details',
					'details' => 'Details',
					'average' => 'Average',
					'count' => 'Total # Ratings',
				),
			),
			'style' => array(
				'default' => 'separate',
				'type' => 'dropdown',
				'options' => array(
					'inline' => 'Inline',
					'separate' => 'On its own line',
				),
				'dependency' => array(
					'id' => 'display',
					'value' => 'stars-details',
				),
			),
			'details_format' => array(
				'default' => 'settings',
				'type' => 'dropdown',
				'options' => array(
					'settings' => 'Rating Details Settings',
					'votes' => 'Vote Count ("12 votes")',
					'votes-parentheses' => 'Vote Count in Parentheses ("(12 votes)")',
					'average-votes' => 'Average Before Stars, Vote Count After',
				),
				'dependency' => array(
					array(
						'id' => 'display',
						'value' => 'stars',
						'type' => 'inverse'
					),
					array(
						'id' => 'display',
						'value' => 'average',
						'type' => 'inverse'
					),
					array(
						'id' => 'display',
						'value' => 'count',
						'type' => 'inverse'
					),
				),
			),
			'text_style' => array(
				'default' => 'normal',
				'type' => 'dropdown',
				'options' => 'text_styles',
				'dependency' => array(
					'id' => 'display',
					'value' => 'stars',
					'type' => 'inverse',
				),
			),
			'voteable' => array(
				'default' => '1',
				'type' => 'toggle',
				'dependency' => array(
					array(
						'id' => 'display',
						'value' => 'details',
						'type' => 'inverse'
					),
					array(
						'id' => 'display',
						'value' => 'average',
						'type' => 'inverse'
					),
					array(
						'id' => 'display',
						'value' => 'count',
						'type' => 'inverse'
					),
				),
			),
			'icon' => array(
				'default' => 'star-alt-empty',
				'type' => 'icon',
			),
			'icon_color' => array(
				'default' => '#343434',
				'type' => 'color',
				'dependency' => array(
					'id' => 'icon',
					'value' => '',
					'type' => 'inverse',
				),
			),
			'icon_size' => array(
				'default' => '1em',
				'type' => 'size',
				'dependency' => array(
					'id' => 'icon',
					'value' => '',
					'type' => 'inverse',
				),
			),
			'icon_padding' => array(
				'default' => '0px',
				'type' => 'size',
				'dependency' => array(
					'id' => 'icon',
					'value' => '',
					'type' => 'inverse',
				),
			),
			'average_decimals' => array(
				'default' => '2',
				'type' => 'text',
				'dependency' => array(
					array(
						'id' => 'display',
						'value' => 'stars',
						'type' => 'inverse'
					),
					array(
						'id' => 'display',
						'value' => 'count',
						'type' => 'inverse'
					),
				),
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
		$explicit_icon_set = isset( $atts['icon'] );
		$atts = parent::get_attributes( $atts );

		// Manually set default, based on star icon setting.
		if ( ! $explicit_icon_set && 'pointy' === WPRM_Settings::get( 'rating_stars_style' ) ) {
			$atts['icon'] = 'star-empty';
		}

		$recipe = WPRM_Template_Shortcodes::get_recipe( $atts['id'] );
		if ( ! $recipe || ! $recipe->rating() ) {
			return apply_filters( parent::get_hook(), '', $atts, $recipe );
		}
		
		$rating = $recipe->rating();
		$decimals = intval( $atts['average_decimals'] );

		if ( 'stars' === $atts['display'] || 'stars-details' === $atts['display'] ) {
			$output = self::get_stars( $rating, $atts, $recipe );

			if ( ! $output ) {
				return apply_filters( parent::get_hook(), '', $atts, $recipe );
			}
		} else {
			$output = '<div class="wprm-recipe-rating wprm-recipe-rating-recipe-' . esc_attr( $recipe->id() ) . '" data-decimals="' . esc_attr( $decimals ) . '">';
		}

		// Get formatted average.
		$formatted_average = WPRM_Recipe_Parser::format_quantity( $rating['average'], $decimals );

		if ( 'details' === $atts['display'] || 'stars-details' === $atts['display'] ) {
			$classes = array(
				'wprm-recipe-rating-details',
				'wprm-block-text-' . $atts['text_style'],
			);

			// Add custom class if set.
			if ( $atts['class'] ) { $classes[] = esc_attr( $atts['class'] ); }

			$format = WPRM_Rating::sanitize_details_format( $atts['details_format'] );

			if ( 'settings' === $format ) {
				$output .= '<div class="' . esc_attr( implode( ' ', $classes ) ) . '">' . WPRM_Rating::get_formatted_rating( $rating, $decimals ) . '</div>';
			} else {
				// Compact formats ignore the rating details settings. The JavaScript update after voting uses the same data.
				$classes[] = 'wprm-recipe-rating-details-' . $format;
				$data = ' data-format="' . esc_attr( $format ) . '"';
				$data .= ' data-vote="' . esc_attr( _n( 'vote', 'votes', 1, 'wp-recipe-maker' ) ) . '"';
				$data .= ' data-votes="' . esc_attr( _n( 'vote', 'votes', 2, 'wp-recipe-maker' ) ) . '"';

				$output .= '<div class="' . esc_attr( implode( ' ', $classes ) ) . '"' . $data . '>' . WPRM_Rating::get_compact_formatted_rating( $rating, $decimals, $format ) . '</div>';
			}
		} elseif ( 'average' === $atts['display'] ) {
			$classes = array(
				'wprm-recipe-rating-average',
				'wprm-block-text-' . $atts['text_style'],
			);

			// Add custom class if set.
			if ( $atts['class'] ) { $classes[] = esc_attr( $atts['class'] ); }

			$output .= '<div class="' . esc_attr( implode( ' ', $classes ) ) . '">' . $formatted_average . '</div>';
		} elseif ( 'count' === $atts['display'] ) {
			$classes = array(
				'wprm-recipe-rating-count',
				'wprm-block-text-' . $atts['text_style'],
			);

			// Add custom class if set.
			if ( $atts['class'] ) { $classes[] = esc_attr( $atts['class'] ); }

			$output .= '<div class="' . esc_attr( implode( ' ', $classes ) ) . '">' . $rating['count'] . '</div>';
		}

		$output .= '</div>';

		return apply_filters( parent::get_hook(), $output, $atts, $recipe );
	}

	/**
	 * Get the stars output for a rating.
	 *
	 * @since    3.2.0
	 * @param    array 	 $rating   	Rating to display.
	 * @param    mixed	 $atts		Options passed along with the shortcode.
	 * @param    mixed 	 $recipe   	Recipe to display the rating for.
	 */
	private static function get_stars( $rating, $atts, $recipe ) {
		$output = '';
		$rating_value = $rating['average'];

		// UID for these stars.
		$id = 'wprm-recipe-rating-' . self::$uid;
		self::$uid++;

		// Backwards compatibility.
		$voteable = (bool) $atts['voteable'];
		$icon = esc_attr( $atts['icon'] );
		$color = esc_attr( $atts['icon_color'] );

		// Only output when there is an actual rating or users can rate.
		if ( $rating_value ) {
			// Gradients for partially filled stars, only when this rating has one.
			$output .= self::get_stars_style( $id, $atts, $rating_value );

			// Get classes.
			$classes = array(
				'wprm-recipe-rating',
				'wprm-recipe-rating-recipe-' . $recipe->id(),
			);

			if ( 'stars-details' === $atts['display'] ) {
				$classes[] = 'wprm-recipe-rating-' . $atts['style'];
			}

			// Output stars.
			$output .= '<div id="' . esc_attr( $id ) . '" class="' . esc_attr( implode( ' ', $classes ) ) . '">';
			for ( $i = 1; $i <= 5; $i++ ) {
				// Get star class.
				if ( $i <= $rating_value ) {
					$class = 'wprm-rating-star-full';
				} else {
					$difference = $rating_value - $i + 1;
					if ( 0 < $difference && $difference <= 0.33 ) {
						$class = 'wprm-rating-star-33';
					} elseif ( 0 < $difference && $difference <= 0.5 ) {
						$class = 'wprm-rating-star-50';
					} elseif( 0 < $difference && $difference <= 0.66 ) {
						$class = 'wprm-rating-star-66';
					} elseif( 0 < $difference && $difference <= 1 ) {
						$class = 'wprm-rating-star-full';
					} else {
						$class = 'wprm-rating-star-empty';
					}
				}

				// Style.
				$style = self::get_star_style( $i, $atts );

				$output .= '<span class="wprm-rating-star wprm-rating-star-' . $i . ' ' . esc_attr( $class ) . '" data-rating="' . esc_attr( $i ) . '" data-color="' . esc_attr( $color ) . '"' . $style . '>';
				$output .= apply_filters( 'wprm_recipe_rating_star_icon', WPRM_Icon::get( $icon, $color) );
				$output .= '</span>';
			}	
		}

		return apply_filters( 'wprm_recipe_rating_shortcode_stars', $output, $recipe, $rating, $voteable, $icon, $color, $atts );
	}

	/**
	 * Get the partial star gradients for a stars container.
	 *
	 * Full stars get their color from the shared rating-stars.scss rule and the --wprm-star-color property
	 * get_star_style() sets on every star. Only stars that are partially filled need a gradient of their own.
	 *
	 * @since    8.7.0
	 * @param    mixed 	 $id  	        ID for the stars container.
	 * @param    mixed	 $atts	        Options passed along with the shortcode.
	 * @param    mixed	 $rating_value  Rating the stars show. Null when it can still change on the page (user ratings).
	 */
	public static function get_stars_style( $id, $atts, $rating_value = null ) {
		if ( null !== $rating_value && ! self::has_partial_star( $rating_value ) ) {
			return '';
		}

		$color = esc_attr( $atts['icon_color'] );
		$stop = function( $offset, $opacity ) use ( $color ) {
			return '<stop offset="' . $offset . '%" style="stop-color:' . $color . ';stop-opacity:' . $opacity . '" />';
		};
		$rtl = is_rtl();
		$gradient = function( $name, $filled ) use ( $id, $stop, $rtl ) {
			// The filled part starts on the left, or on the right for right-to-left languages.
			$stops = $rtl
				? $stop( 0, 0 ) . $stop( 100 - $filled, 0 ) . $stop( 100 - $filled, 1 ) . $stop( 100, 1 )
				: $stop( 0, 1 ) . $stop( $filled, 1 ) . $stop( $filled, 0 ) . $stop( 100, 0 );

			return '<linearGradient id="' . $id . '-' . $name . '">' . $stops . '</linearGradient>';
		};

		// The gradient has to be referenced by id, so these three rules stay with the stars.
		$output = '<style>';
		foreach ( array( '33', '50', '66' ) as $name ) {
			$output .= '#' . $id . ' .wprm-rating-star.wprm-rating-star-' . $name . ' svg * { fill: url(#' . $id . '-' . $name . '); }';
		}
		$output .= '</style>';

		$output .= '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="display:block;width:0px;height:0px"><defs>';
		$output .= $gradient( '33', 33 );
		$output .= $gradient( '50', 50 );
		$output .= $gradient( '66', 66 );
		$output .= '</defs></svg>';

		return $output;
	}

	/**
	 * Whether a rating shows a partially filled star, using the same thresholds as get_stars().
	 *
	 * @since    20.0.0
	 * @param    mixed $rating_value Average rating.
	 */
	public static function has_partial_star( $rating_value ) {
		$rating_value = floatval( $rating_value );

		for ( $i = 1; $i <= 5; $i++ ) {
			$difference = $rating_value - $i + 1;

			if ( $i > $rating_value && 0 < $difference && $difference <= 0.66 ) {
				return true;
			}
		}

		return false;
	}

	/**
	 * Get the star icon style attribute.
	 *
	 * @since    8.7.0
	 * @param    int 	 $i   	Star number we're displaying.
	 * @param    mixed	 $atts	Options passed along with the shortcode.
	 */
	public static function get_star_style( $i, $atts ) {
		$style = '';

		$style .= ' style="';
		$style .= 'font-size: ' . esc_attr( $atts['icon_size' ] ) . ';';

		// Color for the shared full star rule in rating-stars.scss.
		$color = isset( $atts['icon_color'] ) ? trim( $atts['icon_color'] ) : '';
		if ( '' !== $color ) {
			$style .= '--wprm-star-color: ' . esc_attr( $color ) . ';';
		}

		if ( '0px' !== $atts['icon_padding'] ) {
			$style .= 'padding: ' . esc_attr( $atts['icon_padding'] ) . ';';
			switch ( $i ) {
				case 1:
					$style .= 'padding-left: 0;';
					break;
				case 5:
					$style .= 'padding-right: 0;';
					break;
			}
		}

		$style .= '"';

		return $style;
	}
}

WPRM_SC_Rating::init();