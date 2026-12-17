<?php
/**
 * Handle the recipe time shortcode.
 *
 * @link       https://bootstrapped.ventures
 * @since      3.2.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/shortcodes/recipe
 */

/**
 * Handle the recipe time shortcode.
 *
 * @since      3.2.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/shortcodes/recipe
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_SC_Time extends WPRM_Template_Shortcode {
	public static $shortcode = 'wprm-recipe-time';

	public static function init() {
		$atts = array(
			'id' => array(
				'default' => '0',
			),
			'type' => array(
				'default' => '',
				'type' => 'dropdown',
				'options' => 'recipe_times',
			),
			'shorthand' => array(
				'default' => '0',
				'type' => 'toggle',
			),
		);

		$atts = array_merge( $atts, WPRM_Shortcode_Helper::get_label_container_atts() );
		self::$attributes = $atts;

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
		if ( ! $recipe ) {
			return apply_filters( parent::get_hook(), '', $atts, $recipe );
		}

		// Several custom times each get their own output, see custom_times_output().
		if ( 'custom' === $atts['type'] && self::has_several_custom_times( $recipe ) ) {
			return self::custom_times_output( $recipe, $atts );
		}

		$output = '';
		switch ( $atts['type'] ) {
			case 'prep':
				$output = self::get_time( 'prep_time', $recipe->prep_time(), $recipe->prep_time_zero(), $atts );
				break;
			case 'cook':
				$output = self::get_time( 'cook_time', $recipe->cook_time(), $recipe->cook_time_zero(), $atts );
				break;
			case 'total':
				$output = self::get_time( 'total_time', $recipe->total_time(), false, $atts );
				break;
			case 'custom':
				// Zero or one custom time: the output is the same as before there could be more.
				$atts['label'] = $recipe->custom_time_label();
				$output = self::get_time( 'custom_time', $recipe->custom_time(), $recipe->custom_time_zero(), $atts );
				break;
		}

		// Only continue if there actually is a time set.
		if ( ! $output ) {
			return apply_filters( parent::get_hook(), '', $atts, $recipe );
		}

		$output = WPRM_Shortcode_Helper::get_label_container( $atts, array( 'time', $atts['type']. '-time' ), $output );

		return apply_filters( parent::get_hook(), $output, $atts, $recipe );
	}

	/**
	 * Output for each custom time of the recipe, as the meta container shows them one by one.
	 *
	 * With zero or one custom time this is the shortcode's output, so its filter runs once, as
	 * it did before there could be more. With several, the filter runs once for each of them,
	 * with its label.
	 *
	 * @since	20.0.0
	 * @param	array $atts Options passed along with the shortcode, as for the shortcode itself.
	 * @return	array Output keyed by the index of the custom time. Custom times without output are left out.
	 */
	public static function custom_time_items( $atts ) {
		$atts['type'] = 'custom';
		$recipe = WPRM_Template_Shortcodes::get_recipe( isset( $atts['id'] ) ? $atts['id'] : '0' );

		if ( ! $recipe || ! self::has_several_custom_times( $recipe ) ) {
			$output = self::shortcode( $atts );
			return $output ? array( $output ) : array();
		}

		$atts = parent::get_attributes( $atts );
		$items = array();

		foreach ( $recipe->custom_times() as $index => $time ) {
			$time_atts = $atts;
			$time_atts['label'] = $time['label'];
			$output = apply_filters( parent::get_hook(), self::custom_time_container( $time, $index, $time_atts ), $time_atts, $recipe );

			if ( $output ) {
				$items[ $index ] = $output;
			}
		}

		return $items;
	}

	/**
	 * Whether a recipe has several custom times. Recipe objects from code that doesn't know
	 * about the list have only the single custom time getters.
	 *
	 * @since	20.0.0
	 * @param	mixed $recipe Recipe.
	 * @return	bool
	 */
	private static function has_several_custom_times( $recipe ) {
		return method_exists( $recipe, 'custom_times' ) && 1 < count( $recipe->custom_times() );
	}

	/**
	 * Output for a recipe with several custom times, each in its own label container. Without
	 * label containers a comma separates the times, which would run together otherwise.
	 *
	 * @since	20.0.0
	 * @param	mixed $recipe Recipe to output the custom times for.
	 * @param	array $atts   Shortcode attributes.
	 * @return	string
	 */
	private static function custom_times_output( $recipe, $atts ) {
		$containers = array();
		foreach ( $recipe->custom_times() as $index => $time ) {
			$time_atts = $atts;
			$time_atts['label'] = $time['label'];
			$container = self::custom_time_container( $time, $index, $time_atts );

			if ( $container ) {
				$containers[] = $container;
			}
		}

		$separator = (bool) $atts['label_container'] ? '' : ', ';

		// Filters get the label of the first custom time, as they did when there was only one.
		$times = $recipe->custom_times();
		$atts['label'] = $times[0]['label'];

		return apply_filters( parent::get_hook(), implode( $separator, $containers ), $atts, $recipe );
	}

	/**
	 * Label container for one custom time, empty without a time to show.
	 *
	 * @since	20.0.0
	 * @param	array $time  Custom time with a label, time and zero.
	 * @param	int   $index Position of the custom time in the list.
	 * @param	array $atts  Shortcode attributes, with the custom time's label.
	 * @return	string
	 */
	private static function custom_time_container( $time, $index, $atts ) {
		$output = self::get_time( 'custom_time', $time['time'], $time['zero'], $atts );

		if ( ! $output ) {
			return '';
		}

		// Later custom times get a class with their position, so they can be told apart.
		$fields = 0 === $index ? array( 'time', 'custom-time' ) : array( 'time', 'custom-time', 'custom-time-' . ( $index + 1 ) );
		return WPRM_Shortcode_Helper::get_label_container( $atts, $fields, $output );
	}

	/**
	 * Get output for formatted time.
	 *
	 * @since    3.2.0
	 * @param	 mixed  	$type 		Type of time we're displaying.
	 * @param	 int    	$time 		Total minutes of time to display.
	 * @param	 boolean    $show_zero 	Whether or not to show when value is zero.
	 * @param    mixed 		$atts 		Shortcode attributes.
	 */
	private static function get_time( $type, $time, $show_zero, $atts ) {
		// Feed readers can display both labels when the screen-reader CSS is unavailable.
		$is_feed = is_feed();
		$shorthand = ! $is_feed && (bool) $atts['shorthand'];
		$unit_aria = $is_feed ? '' : ' aria-hidden="true"';

		$time = intval( $time );
		$days = WPRM_Settings::get( 'recipe_times_use_days' ) ? floor( $time / (24 * 60) ) : 0;
		$hours = floor( ( $time - $days * 24 * 60 ) / 60 );
		$minutes = ( $time - $days * 24 * 60 ) % 60;

		$output = '';

		if ( $days > 0 ) {
			$output .= '<span class="wprm-recipe-details wprm-recipe-details-days wprm-recipe-' . $type . ' wprm-recipe-' . $type . '-days">';
			$output .= $days;
			if ( ! $is_feed ) {
				$output .= '<span class="sr-only screen-reader-text wprm-screen-reader-text" data-nosnippet> ';
				$output .= $days != 1 ? __( 'days', 'wp-recipe-maker' ) : __( 'day', 'wp-recipe-maker' );
				$output .= '</span>';
			}
			$output .= '</span> <span class="wprm-recipe-details-unit wprm-recipe-details-unit-days wprm-recipe-' . $type . '-unit wprm-recipe-' . $type . 'unit-days"' . $unit_aria . '>';

			if ( $shorthand ) {
				$output .= $days != 1 ? __( 'd', 'wp-recipe-maker' ) : __( 'd', 'wp-recipe-maker' );
			} else {
				$output .= $days != 1 ? __( 'days', 'wp-recipe-maker' ) : __( 'day', 'wp-recipe-maker' );
			}

			$output .= '</span>';
		}

		if ( $hours > 0 ) {
			if ( $days > 0 ) {
				$output .= ' ';
			}
			$output .= '<span class="wprm-recipe-details wprm-recipe-details-hours wprm-recipe-' . $type . ' wprm-recipe-' . $type . '-hours">';
			$output .= $hours;
			if ( ! $is_feed ) {
				$output .= '<span class="sr-only screen-reader-text wprm-screen-reader-text" data-nosnippet> ';
				$output .= $hours != 1 ? __( 'hours', 'wp-recipe-maker' ) : __( 'hour', 'wp-recipe-maker' );
				$output .= '</span>';
			}
			$output .= '</span> <span class="wprm-recipe-details-unit wprm-recipe-details-unit-hours wprm-recipe-' . $type . '-unit wprm-recipe-' . $type . 'unit-hours"' . $unit_aria . '>';

			if ( $shorthand ) {
				$output .= $hours != 1 ? __( 'hrs', 'wp-recipe-maker' ) : __( 'hr', 'wp-recipe-maker' );
			} else {
				$output .= $hours != 1 ? __( 'hours', 'wp-recipe-maker' ) : __( 'hour', 'wp-recipe-maker' );
			}

			$output .= '</span>';
		}

		if ( $minutes > 0 || ( 0 === $time && $show_zero ) ) {
			if ( $days > 0 || $hours > 0 ) {
				$output .= ' ';
			}
			$output .= '<span class="wprm-recipe-details wprm-recipe-details-minutes wprm-recipe-' . $type . ' wprm-recipe-' . $type . '-minutes">';
			$output .= $minutes;
			if ( ! $is_feed ) {
				$output .= '<span class="sr-only screen-reader-text wprm-screen-reader-text" data-nosnippet> ';
				$output .= $minutes != 1 ? __( 'minutes', 'wp-recipe-maker' ) : __( 'minute', 'wp-recipe-maker' );
				$output .= '</span>';
			}
			$output .= '</span> <span class="wprm-recipe-details-unit wprm-recipe-details-minutes wprm-recipe-' . $type . '-unit wprm-recipe-' . $type . 'unit-minutes"' . $unit_aria . '>';

			if ( $shorthand ) {
				$output .= $minutes != 1 ? __( 'mins', 'wp-recipe-maker' ) : __( 'min', 'wp-recipe-maker' );
			} else {
				$output .= $minutes != 1 ? __( 'minutes', 'wp-recipe-maker' ) : __( 'minute', 'wp-recipe-maker' );
			}

			$output .= '</span>';
		}

		if ( $output ) {
			// Output.
			$classes = array(
				'wprm-recipe-time',
				'wprm-block-text-' . $atts['text_style'],
			);

			// Add custom class if set.
			if ( $atts['class'] ) { $classes[] = esc_attr( $atts['class'] ); }

			$output = '<span class="' . esc_attr( implode( ' ', $classes ) ) . '">' . $output . '</span>';
		}

		return $output;
	}
}

WPRM_SC_Time::init();
