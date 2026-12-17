<?php
/**
 * Responsible for parsing recipe (parts) into our recipe format.
 *
 * @link       https://bootstrapped.ventures
 * @since      1.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Responsible for parsing recipe (parts) into our recipe format.
 *
 * @since      1.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Recipe_Parser {

	private static $fraction_symbols_map = array(
		'00BC' => '1/4', '00BD' => '1/2', '00BE' => '3/4', '2150' => '1/7',
		'2151' => '1/9', '2152' => '1/10', '2153' => '1/3', '2154' => '2/3',
		'2155' => '1/5', '2156' => '2/5', '2157' => '3/5', '2158' => '4/5',
		'2159' => '1/6', '215A' => '5/6', '215B' => '1/8', '215C' => '3/8',
		'215D' => '5/8', '215E' => '7/8'
	);

	/**
	 * Replace fractions with their symbol, if available.
	 *
	 * @since	7.2.0
	 * @param	mixed $text Text to find fractions in.
	 */
	public static function replace_any_fractions_with_symbol( $text ) {
		$text = ' ' . $text . ' ';

		foreach ( self::$fraction_symbols_map as $symbol => $fraction ) {
			$text = str_replace( ' ' . $fraction . ' ', ' ' . json_decode( '"\u' . $symbol . '"' ) . ' ', $text );
		}

		// We added 1 space in front and at the end, remove again.
		$text = substr( $text, 1, strlen( $text ) - 2 );

		return $text;
	}

	/**
	 * Parse text to ingredient fields.
	 *
	 * @since    1.0.0
	 * @param	mixed $raw Text to parse into an ingredient.
	 */
	public static function parse_ingredient( $raw, $ignore_missing_name = false ) {
		// Replace non-breaking spaces with regular ones and trim.
		$raw = trim( preg_replace( '/\xc2\xa0/', ' ', $raw ) );

		// Backup raw.
		$raw_original = $raw;

		// Amount.
		$amount = '';

		// Use regular / instead of unicode one.
		$raw = str_replace( '⁄', '/', $raw );

		$unicode_regex = '';
		foreach ( self::$fraction_symbols_map as $unicode => $normal ) {
			$unicode_regex .= '\x{' . $unicode . '}';
		}

		// Keep the separator as typed, but only take it when another number follows.
		// Quick Entry's getAmountEnd() uses the same boundaries for suggestions.
		$digits = '\d' . $unicode_regex;
		$number = '(?:[.,]\d|[' . $digits . '])(?:\s*[' . $digits . '.,\/])*';
		$amount_regex = '/^\s*(' . $number . '(?:' . self::range_separator_pattern() . $number . ')?)\s*/iu';

		if ( preg_match( $amount_regex, $raw, $match ) ) {
			$amount = $match[1];
			$raw = substr( $raw, strlen( $match[0] ) );
		}

		// Units.
		$unit = '';

		$possible_units = WPRM_Settings::get( 'import_units' );

		// Can't use array_map because of parameter.
		foreach ( $possible_units as $index => $value ) {
			$possible_units[ $index ] = preg_quote( $value, '/' );
			$possible_units[ $index ] .= '\.?'; // With or without dot to cover abbreviations.
		}

		$pattern = '/^(\b' . implode( '\s|\b', $possible_units ) . '\s)/ui';
		preg_match( $pattern, $raw, $match );
		if ( isset( $match[0] ) ) {
			$unit = trim( $match[0] );
			$raw = trim( preg_replace( $pattern, '', $raw, 1 ) );
		}

		// Notes 2.0.
		$notes = '';
		$notes_start = array();

		// Check for comma.
		if ( in_array( WPRM_Settings::get( 'import_notes_identifier' ), array( 'comma', 'both' ), true ) ) {
			if ( strpos( $raw, ',' ) ) {
				$notes_start[] = strpos( $raw, ',' );
			}
		}

		// Check for ().
		if ( in_array( WPRM_Settings::get( 'import_notes_identifier' ), array( 'parentheses', 'both' ), true ) ) {
			preg_match( '/\((.*?)\)/i', $raw, $match );
			if ( ! empty( $match ) ) {
				$notes_start[] = strpos( $raw, '(' );
			}
		}

		// Take out notes.
		if ( ! empty( $notes_start ) ) {
			$start = min( array_map( 'intval', $notes_start ) );

			$notes = trim( substr( $raw, $start ) );
			$raw = trim( substr( $raw, 0, $start ) );

			if ( WPRM_Settings::get( 'import_notes_remove_identifier' ) ) {
				$type = substr( $notes, 0, 1 );
				$notes = substr( $notes, 1 );

				if ( '(' === $type ) {
					$notes = preg_replace( '/\)/', '', $notes, 1);
				}
			}

			// Make sure the name is not empty.
			if ( ! $raw ) {
				$raw = $notes;
				$notes = '';
			}
		}

		// Name.
		$name = trim( $raw );

		// Make sure name is always filled in.
		if ( ! $name && ! $ignore_missing_name ) {
			$amount = '';
			$unit = '';
			$name = $raw_original;
			$notes = '';
		}

		return array(
			'amount' => trim( $amount ),
			'unit' => trim( $unit ),
			'name' => trim( $name ),
			'notes' => trim( $notes ),
		);
	}

	/**
	 * Get an array of possible ingredient units.
	 *
	 * @since    1.0.0
	 */
	public static function parse_ingredient_units() {
		$units = array(
			// Weight.
			__( 'kilograms', 'wp-recipe-maker' ),
			__( 'kilogram', 'wp-recipe-maker' ),
			__( 'kg', 'wp-recipe-maker' ),
			__( 'grams', 'wp-recipe-maker' ),
			__( 'gram', 'wp-recipe-maker' ),
			__( 'gr', 'wp-recipe-maker' ),
			__( 'g', 'wp-recipe-maker' ),
			__( 'milligrams', 'wp-recipe-maker' ),
			__( 'milligram', 'wp-recipe-maker' ),
			__( 'mg', 'wp-recipe-maker' ),
			__( 'pounds', 'wp-recipe-maker' ),
			__( 'pound', 'wp-recipe-maker' ),
			__( 'lbs', 'wp-recipe-maker' ),
			__( 'lb', 'wp-recipe-maker' ),
			__( 'ounces', 'wp-recipe-maker' ),
			__( 'ounce', 'wp-recipe-maker' ),
			__( 'oz', 'wp-recipe-maker' ),
			// Volume.
			__( 'liters', 'wp-recipe-maker' ),
			__( 'liter', 'wp-recipe-maker' ),
			__( 'l', 'wp-recipe-maker' ),
			__( 'deciliters', 'wp-recipe-maker' ),
			__( 'deciliter', 'wp-recipe-maker' ),
			__( 'dl', 'wp-recipe-maker' ),
			__( 'centiliters', 'wp-recipe-maker' ),
			__( 'centiliter', 'wp-recipe-maker' ),
			__( 'cl', 'wp-recipe-maker' ),
			__( 'milliliters', 'wp-recipe-maker' ),
			__( 'milliliter', 'wp-recipe-maker' ),
			__( 'ml', 'wp-recipe-maker' ),
			__( 'gallons', 'wp-recipe-maker' ),
			__( 'gallon', 'wp-recipe-maker' ),
			__( 'gal', 'wp-recipe-maker' ),
			__( 'quarts', 'wp-recipe-maker' ),
			__( 'quart', 'wp-recipe-maker' ),
			__( 'qt', 'wp-recipe-maker' ),
			__( 'pints', 'wp-recipe-maker' ),
			__( 'pint', 'wp-recipe-maker' ),
			__( 'pt', 'wp-recipe-maker' ),
			__( 'cups', 'wp-recipe-maker' ),
			__( 'cup', 'wp-recipe-maker' ),
			__( 'cu', 'wp-recipe-maker' ),
			__( 'c', 'wp-recipe-maker' ),
			__( 'fluid ounces', 'wp-recipe-maker' ),
			__( 'fluid ounce', 'wp-recipe-maker' ),
			__( 'fl ounces', 'wp-recipe-maker' ),
			__( 'fl ounce', 'wp-recipe-maker' ),
			__( 'floz', 'wp-recipe-maker' ),
			__( 'tablespoons', 'wp-recipe-maker' ),
			__( 'tablespoon', 'wp-recipe-maker' ),
			__( 'tbsps', 'wp-recipe-maker' ),
			__( 'tbsp', 'wp-recipe-maker' ),
			__( 'tbls', 'wp-recipe-maker' ),
			__( 'tbs', 'wp-recipe-maker' ),
			__( 'tb', 'wp-recipe-maker' ),
			__( 'T', 'wp-recipe-maker' ),
			__( 'teaspoons', 'wp-recipe-maker' ),
			__( 'teaspoon', 'wp-recipe-maker' ),
			__( 'tsps', 'wp-recipe-maker' ),
			__( 'tsp', 'wp-recipe-maker' ),
			__( 'ts', 'wp-recipe-maker' ),
			__( 't', 'wp-recipe-maker' ),
			// Length.
			__( 'meters', 'wp-recipe-maker' ),
			__( 'meter', 'wp-recipe-maker' ),
			__( 'm', 'wp-recipe-maker' ),
			__( 'centimeters', 'wp-recipe-maker' ),
			__( 'centimeter', 'wp-recipe-maker' ),
			__( 'cm', 'wp-recipe-maker' ),
			__( 'millimeters', 'wp-recipe-maker' ),
			__( 'millimeter', 'wp-recipe-maker' ),
			__( 'mm', 'wp-recipe-maker' ),
			__( 'yards', 'wp-recipe-maker' ),
			__( 'yard', 'wp-recipe-maker' ),
			__( 'yd', 'wp-recipe-maker' ),
			__( 'feet', 'wp-recipe-maker' ),
			__( 'foot', 'wp-recipe-maker' ),
			__( 'ft', 'wp-recipe-maker' ),
			__( 'inches', 'wp-recipe-maker' ),
			__( 'inch', 'wp-recipe-maker' ),
			__( 'in', 'wp-recipe-maker' ),
			// General.
			__( 'cloves', 'wp-recipe-maker' ),
			__( 'clove', 'wp-recipe-maker' ),
			__( 'leaves', 'wp-recipe-maker' ),
			__( 'leave', 'wp-recipe-maker' ),
			__( 'slices', 'wp-recipe-maker' ),
			__( 'slice', 'wp-recipe-maker' ),
			__( 'pieces', 'wp-recipe-maker' ),
			__( 'piece', 'wp-recipe-maker' ),
			__( 'pinches', 'wp-recipe-maker' ),
			__( 'pinch', 'wp-recipe-maker' ),
		);

		$units = apply_filters( 'wprm_parse_ingredient_units', $units );

		return array_map( 'sanitize_text_field', $units );
	}

	/**
	 * Get the singular and plural forms for a standard ingredient unit.
	 *
	 * This is used before a unit has necessarily been saved as a taxonomy term,
	 * such as while editing a new recipe.
	 *
	 * @since	10.8.4
	 * @param	mixed $unit Unit to get the forms for.
	 */
	public static function get_ingredient_unit_forms( $unit ) {
		$forms = array(
			// Weight.
			array( 'singular' => __( 'kilogram', 'wp-recipe-maker' ), 'plural' => __( 'kilograms', 'wp-recipe-maker' ) ),
			array( 'singular' => __( 'gram', 'wp-recipe-maker' ), 'plural' => __( 'grams', 'wp-recipe-maker' ) ),
			array( 'singular' => __( 'milligram', 'wp-recipe-maker' ), 'plural' => __( 'milligrams', 'wp-recipe-maker' ) ),
			array( 'singular' => __( 'pound', 'wp-recipe-maker' ), 'plural' => __( 'pounds', 'wp-recipe-maker' ) ),
			array( 'singular' => __( 'lb', 'wp-recipe-maker' ), 'plural' => __( 'lbs', 'wp-recipe-maker' ) ),
			array( 'singular' => __( 'ounce', 'wp-recipe-maker' ), 'plural' => __( 'ounces', 'wp-recipe-maker' ) ),
			// Volume.
			array( 'singular' => __( 'liter', 'wp-recipe-maker' ), 'plural' => __( 'liters', 'wp-recipe-maker' ) ),
			array( 'singular' => __( 'deciliter', 'wp-recipe-maker' ), 'plural' => __( 'deciliters', 'wp-recipe-maker' ) ),
			array( 'singular' => __( 'centiliter', 'wp-recipe-maker' ), 'plural' => __( 'centiliters', 'wp-recipe-maker' ) ),
			array( 'singular' => __( 'milliliter', 'wp-recipe-maker' ), 'plural' => __( 'milliliters', 'wp-recipe-maker' ) ),
			array( 'singular' => __( 'gallon', 'wp-recipe-maker' ), 'plural' => __( 'gallons', 'wp-recipe-maker' ) ),
			array( 'singular' => __( 'quart', 'wp-recipe-maker' ), 'plural' => __( 'quarts', 'wp-recipe-maker' ) ),
			array( 'singular' => __( 'pint', 'wp-recipe-maker' ), 'plural' => __( 'pints', 'wp-recipe-maker' ) ),
			array( 'singular' => __( 'cup', 'wp-recipe-maker' ), 'plural' => __( 'cups', 'wp-recipe-maker' ) ),
			array( 'singular' => __( 'fluid ounce', 'wp-recipe-maker' ), 'plural' => __( 'fluid ounces', 'wp-recipe-maker' ) ),
			array( 'singular' => __( 'fl ounce', 'wp-recipe-maker' ), 'plural' => __( 'fl ounces', 'wp-recipe-maker' ) ),
			array( 'singular' => __( 'tablespoon', 'wp-recipe-maker' ), 'plural' => __( 'tablespoons', 'wp-recipe-maker' ) ),
			array( 'singular' => __( 'tbsp', 'wp-recipe-maker' ), 'plural' => __( 'tbsps', 'wp-recipe-maker' ) ),
			array( 'singular' => __( 'tb', 'wp-recipe-maker' ), 'plural' => __( 'tbs', 'wp-recipe-maker' ) ),
			array( 'singular' => __( 'teaspoon', 'wp-recipe-maker' ), 'plural' => __( 'teaspoons', 'wp-recipe-maker' ) ),
			array( 'singular' => __( 'tsp', 'wp-recipe-maker' ), 'plural' => __( 'tsps', 'wp-recipe-maker' ) ),
			// Length.
			array( 'singular' => __( 'meter', 'wp-recipe-maker' ), 'plural' => __( 'meters', 'wp-recipe-maker' ) ),
			array( 'singular' => __( 'centimeter', 'wp-recipe-maker' ), 'plural' => __( 'centimeters', 'wp-recipe-maker' ) ),
			array( 'singular' => __( 'millimeter', 'wp-recipe-maker' ), 'plural' => __( 'millimeters', 'wp-recipe-maker' ) ),
			array( 'singular' => __( 'yard', 'wp-recipe-maker' ), 'plural' => __( 'yards', 'wp-recipe-maker' ) ),
			array( 'singular' => __( 'foot', 'wp-recipe-maker' ), 'plural' => __( 'feet', 'wp-recipe-maker' ) ),
			array( 'singular' => __( 'inch', 'wp-recipe-maker' ), 'plural' => __( 'inches', 'wp-recipe-maker' ) ),
			// General.
			array( 'singular' => __( 'clove', 'wp-recipe-maker' ), 'plural' => __( 'cloves', 'wp-recipe-maker' ) ),
			array( 'singular' => __( 'slice', 'wp-recipe-maker' ), 'plural' => __( 'slices', 'wp-recipe-maker' ) ),
			array( 'singular' => __( 'piece', 'wp-recipe-maker' ), 'plural' => __( 'pieces', 'wp-recipe-maker' ) ),
			array( 'singular' => __( 'pinch', 'wp-recipe-maker' ), 'plural' => __( 'pinches', 'wp-recipe-maker' ) ),
		);

		$forms = apply_filters( 'wprm_ingredient_unit_forms', $forms );
		$unit = sanitize_text_field( $unit );

		if ( ! $unit ) {
			return false;
		}

		$normalize = function( $value ) {
			$value = sanitize_text_field( $value );
			return function_exists( 'mb_strtolower' ) ? mb_strtolower( $value, 'UTF-8' ) : strtolower( $value );
		};
		$normalized_unit = $normalize( $unit );

		foreach ( $forms as $form ) {
			if ( ! is_array( $form ) ) {
				continue;
			}

			$singular = isset( $form['singular'] ) ? sanitize_text_field( $form['singular'] ) : '';
			$plural = isset( $form['plural'] ) ? sanitize_text_field( $form['plural'] ) : '';

			if ( $singular && $plural && in_array( $normalized_unit, array( $normalize( $singular ), $normalize( $plural ) ), true ) ) {
				return array(
					'singular' => $singular,
					'plural' => $plural,
				);
			}
		}

		return false;
	}

	/**
	 * Get explicitly configured unit forms without inferring standard forms.
	 *
	 * @since	10.8.6
	 * @param	mixed $unit    Unit displayed for the ingredient.
	 * @param	int   $unit_id Ingredient unit term ID, if available.
	 */
	public static function get_ingredient_unit_forms_for_term( $unit, $unit_id = 0 ) {
		$term = $unit_id ? get_term( $unit_id, 'wprm_ingredient_unit' ) : false;
		$term = $term && ! is_wp_error( $term ) ? $term : false;

		if ( $term ) {
			$plural = get_term_meta( $unit_id, 'wprm_ingredient_unit_plural', true );
			if ( $plural ) {
				return array(
					'singular' => $term->name,
					'plural' => $plural,
				);
			}
		}

		return false;
	}

	/**
	 * Normalize a stored amount before deciding on singular or plural forms.
	 *
	 * @since	10.9.2
	 * @param	mixed $amount Stored ingredient amount.
	 * @return	string|false Normalized amount or false when it is not text.
	 */
	private static function normalize_form_amount( $amount ) {
		if ( ! is_scalar( $amount ) ) {
			return false;
		}

		$amount = (string) $amount;

		// Strip HTML and shortcode tags, but keep enclosed content like [adjustable]2[/adjustable].
		$amount = strip_tags( $amount );
		$amount = preg_replace( '/\[\/?[a-z0-9_-]+[^\]]*\]/i', '', $amount );
		$amount = html_entity_decode( $amount, ENT_QUOTES | ENT_HTML5, 'UTF-8' );
		$amount = preg_replace( '/[\s\x{00A0}\x{2009}\x{202F}]+/u', ' ', $amount );

		// Fraction symbols, optionally attached to a whole number like 1¼.
		foreach ( self::$fraction_symbols_map as $unicode => $normal ) {
			$amount = preg_replace( '/\x{' . $unicode . '}/u', ' ' . $normal, $amount );
		}
		$amount = preg_replace( '/\s*\x{2044}\s*/u', '/', $amount ); // Fraction slash.
		$amount = preg_replace( '/\s*\/\s*/', '/', $amount );
		$amount = trim( preg_replace( '/\s+/', ' ', $amount ) );

		// A servings change can produce either "2,365.5" or "2,365 1/2".
		// Strip grouping only from a complete number in the configured locale.
		if ( false !== strpbrk( $amount, '.,' ) ) {
			$comma = class_exists( 'WPRM_Settings' ) && 'comma' === WPRM_Settings::get( 'decimal_separator' );
			$grouped = $comma ? '~^[1-9]\d{0,2}(?:\.\d{3})+(?:,\d+| \d+/\d+)?$~' : '~^[1-9]\d{0,2}(?:,\d{3})+(?:\.\d+| \d+/\d+)?$~';
			if ( preg_match( $grouped, $amount ) ) {
				$amount = str_replace( $comma ? '.' : ',', '', $amount );
			}
		}

		return $amount;
	}

	/**
	 * Read a normalized fraction or mixed number, including a zero numerator.
	 *
	 * @since 20.0.0
	 * @param string $amount Normalized amount.
	 * @return float|false
	 */
	private static function parse_fraction( $amount ) {
		if ( ! preg_match( '/^(?:(\d+) )?(\d+)\/(\d+)$/', $amount, $match ) || 0.0 === floatval( $match[3] ) ) {
			return false;
		}

		return floatval( $match[1] ) + floatval( $match[2] ) / floatval( $match[3] );
	}

	/**
	 * Get the quantity used to pick a singular or plural unit form for a stored amount.
	 *
	 * Deliberately stricter than parse_quantity(): only a single positive number is accepted
	 * (integer, decimal, fraction, mixed number or fraction symbol). Ranges, empty amounts,
	 * zero, text and anything else ambiguous return false.
	 *
	 * @since	10.9.2
	 * @param	mixed $amount Stored ingredient amount.
	 * @return	float|false Positive quantity or false when the amount is not a single number.
	 */
	public static function get_unit_form_quantity( $amount ) {
		$amount = self::normalize_form_amount( $amount );

		if ( false === $amount || '' === $amount ) {
			return false;
		}

		$quantity = false;

		if ( false !== strpos( $amount, '/' ) ) {
			$quantity = self::parse_fraction( $amount );
		} elseif ( preg_match( '/^(\d*)([.,])(\d+)$/', $amount, $match ) ) {
			// Single separator: decimal, or thousands when it is not the configured decimal symbol.
			$decimal_symbol = class_exists( 'WPRM_Settings' ) && 'comma' === WPRM_Settings::get( 'decimal_separator' ) ? ',' : '.';
			$is_thousands = $decimal_symbol !== $match[2] && 3 === strlen( $match[3] ) && 0 !== intval( $match[1] );

			$quantity = $is_thousands ? floatval( $match[1] . $match[3] ) : floatval( $match[1] . '.' . $match[3] );
		} elseif ( preg_match( '/^\d+$/', $amount ) ) {
			$quantity = floatval( $amount );
		}

		return false !== $quantity && 0 < $quantity ? $quantity : false;
	}

	/**
	 * Get the words that separate the two ends of a range, besides dashes.
	 *
	 * Should match getRangeKeywords() in the JS quantities helper.
	 *
	 * @since	10.9.2
	 */
	public static function get_range_keywords() {
		$keywords = array( 'to' );

		$range_keyword = class_exists( 'WPRM_Settings' ) ? WPRM_Settings::get( 'import_range_keyword' ) : '';
		$range_keyword = is_scalar( $range_keyword ) ? trim( preg_replace( '/\s+/u', ' ', (string) $range_keyword ) ) : '';
		if ( '' !== $range_keyword ) {
			$keywords[] = $range_keyword;
		}

		return array_values( array_unique( $keywords ) );
	}

	/**
	 * Match a dash or a whole range keyword between two quantities.
	 *
	 * @since 20.0.0
	 * @return string
	 */
	private static function range_separator_pattern() {
		$keywords = array_map( function( $keyword ) {
			return str_replace( ' ', '\s+', preg_quote( $keyword, '/' ) );
		}, self::get_range_keywords() );

		return '(?:\s*[-\x{2013}\x{2014}]\s*|\s+(?:' . implode( '|', $keywords ) . ')\s+)';
	}

	/**
	 * Get both ends of a range amount like "1-2", "1 to 2" or "½–1".
	 *
	 * Both ends must be single positive numbers (see get_unit_form_quantity) and the range must
	 * go up. Anything else, like "1-1/2" or "2-3 heaping", is not considered a range.
	 *
	 * @since	10.9.2
	 * @param	mixed $amount Stored ingredient amount.
	 * @return	array|false Array with the low and high end or false when the amount is not a range.
	 */
	public static function get_unit_form_range( $amount ) {
		$amount = self::normalize_form_amount( $amount );

		if ( false === $amount || '' === $amount ) {
			return false;
		}

		$pattern = '/^(.+?)' . self::range_separator_pattern() . '(.+)$/iu';

		if ( ! preg_match( $pattern, $amount, $match ) ) {
			return false;
		}

		$low = self::get_unit_form_quantity( $match[1] );
		$high = self::get_unit_form_quantity( $match[2] );

		if ( false === $low || false === $high || $high <= $low ) {
			return false;
		}

		return array( $low, $high );
	}

	/**
	 * Get the quantity that decides between the singular and plural form of an amount.
	 *
	 * A single positive number is used as is. A range uses its high end, so "½-1 cup" but
	 * "1-2 cups". Anything else is ambiguous.
	 *
	 * @since	20.0.0
	 * @param	mixed $amount Stored ingredient amount.
	 * @return	float|false Quantity or false when the amount is ambiguous.
	 */
	public static function get_form_quantity( $amount ) {
		$quantity = self::get_unit_form_quantity( $amount );

		if ( false === $quantity ) {
			$range = self::get_unit_form_range( $amount );
			$quantity = $range ? $range[1] : false;
		}

		return $quantity;
	}

	/**
	 * Check if stored unit or ingredient text is a specific form, ignoring case and surrounding whitespace.
	 *
	 * Case-insensitive match that also works for non-ASCII text without mbstring.
	 *
	 * @since	20.0.0
	 * @param	string $text Stored unit or ingredient text.
	 * @param	string $form Singular or plural form to compare with.
	 */
	public static function matches_form( $text, $form ) {
		$text = trim( (string) $text );
		$form = trim( (string) $form );

		return '' !== $text && '' !== $form && 1 === preg_match( '/^' . preg_quote( $form, '/' ) . '$/iu', $text );
	}

	/**
	 * Get the singular or plural form to store for an amount when a unit or ingredient term is renamed or merged.
	 *
	 * Without a configured plural the term name is used as is. A single number uses singular
	 * up to 1. A range uses its high end, so "½-1 cup" but "1-2 cups". When the amount is
	 * ambiguous otherwise, the grammatical number the recipe already used is kept.
	 *
	 * @since	10.9.2
	 * @param	mixed  $amount           Stored ingredient amount.
	 * @param	string $current          Unit or ingredient name currently stored for the ingredient.
	 * @param	string $singular         Singular form, the term name.
	 * @param	string $plural           Explicitly configured plural form, if any.
	 * @param	array  $previous_plurals Plural forms the current text could be using.
	 */
	public static function get_form_for_amount( $amount, $current, $singular, $plural, $previous_plurals = array() ) {
		if ( ! $plural ) {
			return $singular;
		}

		$quantity = self::get_form_quantity( $amount );

		if ( false !== $quantity ) {
			// Same rule as adjustable servings on the frontend.
			return $quantity <= 1 ? $singular : $plural;
		}

		foreach ( array_merge( (array) $previous_plurals, array( $plural ) ) as $previous_plural ) {
			if ( self::matches_form( $current, $previous_plural ) ) {
				return $plural;
			}
		}

		return $singular;
	}

	/**
	 * Point ingredients from one unit term to another and update their unit text.
	 *
	 * Used when merging or renaming unit terms. Only unit_id and unit are changed, for the
	 * original amounts and all converted unit systems. Everything else is left untouched.
	 *
	 * @since	10.9.2
	 * @param	array  $ingredients      Recipe ingredient groups.
	 * @param	int    $old_unit_id      Unit term ID to replace.
	 * @param	int    $new_unit_id      Unit term ID to use.
	 * @param	string $singular         Singular form, the new unit term name.
	 * @param	string $plural           Explicitly configured plural form of the new unit, if any.
	 * @param	array  $previous_plurals Plural forms the current unit text could be using.
	 */
	public static function replace_ingredient_unit_term( $ingredients, $old_unit_id, $new_unit_id, $singular, $plural, $previous_plurals = array() ) {
		$old_unit_id = intval( $old_unit_id );
		$new_unit_id = intval( $new_unit_id );

		$update_unit = function( $values ) use ( $old_unit_id, $new_unit_id, $singular, $plural, $previous_plurals ) {
			if ( is_array( $values ) && isset( $values['unit_id'] ) && intval( $values['unit_id'] ) === $old_unit_id ) {
				$amount = isset( $values['amount'] ) ? $values['amount'] : '';
				$current_unit = isset( $values['unit'] ) ? $values['unit'] : '';

				$values['unit_id'] = $new_unit_id;
				$values['unit'] = self::get_form_for_amount( $amount, $current_unit, $singular, $plural, $previous_plurals );
			}

			return $values;
		};

		// Rebuild as lists, like a recipe save does, so the result is always stored as a JSON array.
		$new_ingredients = array();
		foreach ( (array) $ingredients as $ingredient_group ) {
			if ( is_array( $ingredient_group ) && isset( $ingredient_group['ingredients'] ) && is_array( $ingredient_group['ingredients'] ) ) {
				$new_group_ingredients = array();

				foreach ( $ingredient_group['ingredients'] as $ingredient ) {
					$ingredient = $update_unit( $ingredient );

					if ( is_array( $ingredient ) && isset( $ingredient['converted'] ) && is_array( $ingredient['converted'] ) ) {
						foreach ( $ingredient['converted'] as $system => $conversion ) {
							$ingredient['converted'][ $system ] = $update_unit( $conversion );
						}
					}

					$new_group_ingredients[] = $ingredient;
				}

				$ingredient_group['ingredients'] = $new_group_ingredients;
			}

			$new_ingredients[] = $ingredient_group;
		}

		return $new_ingredients;
	}

	/**
	 * Get both ends of an ingredient amount.
	 *
	 * A strict range like "½ to 1" or "1-2" returns its low and high end (see get_unit_form_range).
	 * Anything else returns the parse_quantity() result for both ends.
	 *
	 * @since	20.0.0
	 * @param	mixed $raw Ingredient amount.
	 * @return	array Array with the low and high end.
	 */
	public static function parse_quantity_range( $raw ) {
		$range = self::get_unit_form_range( $raw );

		if ( $range ) {
			return $range;
		}

		$quantity = self::parse_quantity( $raw );
		return array( $quantity, $quantity );
	}

	/**
	 * Get the servings unit form to display for a number of servings.
	 *
	 * Same rule as ingredients: singular up to 1, plural above 1. Without an explicit plural
	 * (or without a servings unit at all) the servings unit is used as is.
	 *
	 * @since	20.0.0
	 * @param	mixed  $servings Number of servings.
	 * @param	string $singular Servings unit.
	 * @param	string $plural   Optional plural servings unit.
	 */
	public static function get_servings_unit_form( $servings, $singular, $plural ) {
		if ( ! $singular || ! $plural ) {
			return $singular;
		}

		$quantity = self::parse_quantity( $servings );

		return is_numeric( $quantity ) && 1 < $quantity ? $plural : $singular;
	}

	/**
	 * Parse ingredient amount.
	 *
	 * @since	6.3.0
	 * @param	mixed $raw Text to parse into an ingredient amount.
	 */
	public static function parse_quantity( $raw ) {
		// Should mimic the JS parseQuantity function.

		// Read "1 / 2" and mixed numbers with tabs or thin spaces before splitting on spaces.
		if ( is_string( $raw ) && preg_match( '~[/⁄]|&frasl;~u', $raw ) ) {
			$fraction = self::parse_fraction( self::normalize_form_amount( $raw ) );
			if ( false !== $fraction ) {
				return $fraction;
			}
		}

		// A strict range uses its low end. Parsing it as one number below would add both ends together,
		// so "½ to 1" became -0.5 and "⅓ to ½" 0.83. Typed ranges like "1-2" already resulted in their low end.
		if ( ! is_int( $raw ) && ! is_float( $raw ) ) {
			$range = self::get_unit_form_range( $raw );

			if ( $range ) {
				return $range[0];
			}
		}

		// Make sure to start out with string.
		$raw = '' . $raw;

		// Strip HTML and shortcodes.
		$raw = wp_strip_all_tags( strip_shortcodes( $raw ) );

		// Ignore thousands seperators to make sure it's not interpreted as decimal separator.
		if ( 'comma' === WPRM_Settings::get( 'decimal_separator' ) ) {
			// Find . and see if it's used as a thousands separator (more than 3 numbers after it).
			$thousandsPos = strpos( $raw, '.' );
			if ( -1 !== $thousandsPos && strlen( $raw ) - $thousandsPos > 3 ) {
				// Make sure number before supposed thousands separator is not 0.
				$before = substr( $raw, 0, $thousandsPos );
				if ( 0 !== intval( $before ) ) {
					$raw = str_replace( '.', '', $raw );
				}
			}
		} else {
			$thousandsPos = strpos( $raw, ',' );
			if ( -1 !== $thousandsPos && strlen( $raw ) - $thousandsPos > 3 ) {
				// Make sure number before supposed thousands separator is not 0.
				$before = substr( $raw, 0, $thousandsPos );
				if ( 0 !== intval( $before ) ) {
					$raw = str_replace( ',', '', $raw );
				}
			}
		}

		// Use . for decimals.
		$raw = str_replace( ',', '.', $raw );

		// Replace range keywords by dash.
		foreach ( self::get_range_keywords() as $range_keyword ) {
			$raw = str_replace( ' ' . $range_keyword . ' ', '-', $raw );
		}
		$raw = str_replace( '–', '-', $raw );
		$raw = str_replace( '—', '-', $raw );
		$raw = str_replace( ' - ', '-', $raw );

		// Replace fraction symbols.
		foreach ( self::$fraction_symbols_map as $unicode => $normal ) {
			$raw = preg_replace( '/\x{' . $unicode . '}/ u', ' ' . $normal . ' ', $raw );
		}

		// Remove any leftover characters we're not expecting.
		$raw = preg_replace( '/[^\d\s\.\/-]/', '', $raw );

		// Split by spaces.
		$raw = trim( $raw );
		$parts = explode( ' ', $raw );

		$quantity = 0.0;

		// Loop over parts and add values.
		foreach ( $parts as $part ) {
			$part = trim( $part );

			if ( '' !== $part ) {
				$division_parts = explode( '/', $part, 2 );
				$part_quantity = floatval( $division_parts[0] );

				if ( isset( $division_parts[1] ) ) {
					$divisor = floatval( $division_parts[1] );

					if ( $divisor ) {
						$part_quantity /= $divisor;
					}
				}

				if ( is_float( $part_quantity ) ) {
					$quantity += $part_quantity;
				}
			}
		}

		return $quantity;
	}

	/**
	 * Format a percentage of an ingredient, scaling both ends of a range before rounding.
	 *
	 * @since 20.0.0
	 * @param string $amount Original amount.
	 * @param float  $percentage Share of the ingredient for this instruction.
	 * @param int    $decimals Number of decimal places.
	 * @param bool   $allow_fractions Whether fractions are allowed.
	 */
	public static function format_split_quantity( $amount, $percentage, $decimals, $allow_fractions ) {
		$values = self::get_unit_form_range( $amount );
		if ( ! $values ) {
			$values = array( self::parse_quantity( $amount ) );
		}
		if ( $values[0] <= 0 || $percentage <= 0 ) {
			return '';
		}

		$low = ( $values[0] * $percentage ) / 100;
		$start = self::format_quantity( $low, $decimals, $allow_fractions, true );
		if ( ! isset( $values[1] ) ) {
			return $start;
		}

		// Match formatQuantityRange() in JS. Use exact sixteenths for a collapsed
		// fraction pair when possible, otherwise increase decimal precision.
		$high = ( $values[1] * $percentage ) / 100;
		$end = self::format_quantity( $high, $decimals, $allow_fractions, true );
		if ( $start === $end && $allow_fractions && WPRM_Settings::get( 'fractions_enabled' ) && floor( $low * 16 ) == $low * 16 && floor( $high * 16 ) == $high * 16 ) {
			$start = self::format_quantity( $low, $decimals, true, true, 16 );
			$end = self::format_quantity( $high, $decimals, true, true, 16 );
		}
		for ( $precision = 3; $start === $end && $precision <= 10; $precision++ ) {
			$start = self::format_quantity( $low, $precision, false, true );
			$end = self::format_quantity( $high, $precision, false, true );
		}
		return $start . '–' . $end;
	}

	/**
	 * Format ingredient amount.
	 *
	 * @since	6.3.0
	 * @param	mixed $raw Ingredient amount to format.
	 * @param	int   $decimals Maximum number of decimals to show.
	 * @param	bool  $allow_fractions Whether to display fractions if enabled.
	 * @param	bool  $trim_trailing_zeroes Whether to remove trailing zeroes.
	 * @param	int|null $max_denominator Optional denominator override for a range.
	 */
	public static function format_quantity( $raw, $decimals = 2, $allow_fractions = false, $trim_trailing_zeroes = false, $max_denominator = null ) {
		$formatted = '';

		if ( $raw ) {
			$display_as_fraction = false;

			// Check if fractions are enabled.
			if ( $allow_fractions && WPRM_Settings::get( 'fractions_enabled' ) ) {
				$max_denominator = $max_denominator ?? intval( WPRM_Settings::get( 'fractions_max_denominator' ) );
				$max_denominator = 1 < $max_denominator ? $max_denominator : 8;

				$fraction_parts = self::frac( $raw, $max_denominator, WPRM_Settings::get( 'fractions_use_mixed' ) );

				if ( $fraction_parts && 3 === count( $fraction_parts ) && is_numeric( $fraction_parts[0] ) && is_numeric( $fraction_parts[1] ) && is_numeric( $fraction_parts[2] ) ) {
					$formatted_fraction = '';

					if ( 0 < $fraction_parts[0] ) {
						$formatted_fraction .= number_format( $fraction_parts[0], 0 ) . ' ';

						if ( 'comma' === WPRM_Settings::get( 'decimal_separator' ) ) {
							$formatted_fraction = str_replace( ',', '.', $formatted_fraction );
						}
					}

					if ( 0 < $fraction_parts[1] ) {
						if ( 0 < $fraction_parts[2] ) {
							$formatted_fraction .= 1 === $fraction_parts[2] ? $fraction_parts[1] : $fraction_parts[1] . '/' . $fraction_parts[2];
						}
					} else {
						// End result should not be 0.
						if ( 0 === $fraction_parts[0] ) {
							$denominators = self::fraction_denominators( $max_denominator );
							$formatted_fraction .= '1/' . end( $denominators );
						}
					}
				}

				if ( $formatted_fraction ) {
					if ( WPRM_Settings::get( 'fractions_use_symbols' ) ) {
						$formatted_fraction = self::replace_any_fractions_with_symbol( $formatted_fraction );
					}

					$formatted = trim( $formatted_fraction );
					$display_as_fraction = true;
				}
			}

			// Not using fractions, round to x decimals.
			if ( ! $display_as_fraction ) {
				$decimals = max( 0, intval( $decimals ) );
				if ( $raw > 0 && $raw < 0.001 ) {
					$decimals = max( $decimals, 6 );
				}

				$formatted = number_format( $raw, $decimals );
				// Retry at higher precision instead of appending a second decimal number.
				while ( 0.0 === floatval( $formatted ) && $decimals < 10 ) {
					$decimals = $decimals < 3 ? $decimals + 1 : ( $decimals < 6 ? 6 : 10 );
					$formatted = number_format( $raw, $decimals );
				}

				// No unnecessary trailing zeroes.
				$test_formatted = str_replace( ',', '', $formatted ); // Strip thousands.
				if ( 0 < intval( $test_formatted ) && intval( $test_formatted ) == floatval( $test_formatted ) ) {
					$formatted = number_format( $raw, 0 );
				}

				// Optionally use comma as decimal separator (point is default).
				if ( 'comma' === WPRM_Settings::get( 'decimal_separator' ) ) {
					$formatted = str_replace( '.', '|', $formatted );
					$formatted = str_replace( ',', '.', $formatted );
					$formatted = str_replace( '|', ',', $formatted );
				}
			}
		}

		if ( $formatted && $trim_trailing_zeroes ) {
			$decimal_symbol = 'comma' === WPRM_Settings::get( 'decimal_separator' ) ? ',' : '.';
			if ( false !== strpos( $formatted, $decimal_symbol ) ) {
				$formatted = rtrim( rtrim( $formatted, '0' ), $decimal_symbol );
			}
		}

		return $formatted;
	}

	/**
	 * The denominators fractions are shown in: halves, thirds, quarters, sixths and eighths, and
	 * with a higher Max Denominator twelfths, sixteenths and so on (2, 4, 8, ... and 3, 6, 12, ...).
	 * Nobody measures in fifths, sevenths or ninths, so an amount goes to the nearest of these instead.
	 *
	 * Should match fractionDenominators() in assets/js/shared/quantities.js.
	 *
	 * @since	20.0.0
	 * @param	int $max_denominator Maximum denominator.
	 * @return	int[] Denominators from small to large.
	 */
	private static function fraction_denominators( $max_denominator ) {
		$max_denominator = max( 1, intval( $max_denominator ) );
		$denominators = array();

		for ( $power = 1; $power <= $max_denominator; $power *= 2 ) {
			if ( 1 < $power ) {
				$denominators[] = $power;
			}
			if ( 3 * $power <= $max_denominator ) {
				$denominators[] = 3 * $power;
			}
		}

		sort( $denominators, SORT_NUMERIC );

		return $denominators;
	}

	/**
	 * Convert a decimal quantity to the nearest fraction with one of the denominators of
	 * fraction_denominators().
	 *
	 * Should match toFraction() in assets/js/shared/quantities.js.
	 *
	 * @since	7.2.0
	 * @param	float $x     Quantity to convert.
	 * @param	int   $D     Maximum denominator.
	 * @param	bool  $mixed Whether to return a mixed fraction.
	 */
	private static function frac( $x, $D, $mixed ) {
		$x = floatval( $x );

		$whole = floor( $x );
		$f = $x - $whole;
		$n = 0;
		$d = 1;

		if ( 0.0 < $f ) {
			// The nearest whole number first, then every denominator from small to large. An exact tie
			// goes to the larger amount, and the same amount keeps the smaller denominator (1/2, not 2/4).
			$n = intval( floor( $f + 0.5 ) );
			$error = abs( $f - $n );

			foreach ( self::fraction_denominators( $D ) as $denominator ) {
				$numerator = intval( floor( $f * $denominator + 0.5 ) );
				$numerator_error = abs( $f - $numerator / $denominator );

				if ( $numerator_error < $error || ( $numerator_error === $error && $numerator / $denominator > $n / $d ) ) {
					$n = $numerator;
					$d = $denominator;
					$error = $numerator_error;
				}
			}

			if ( $n === $d ) {
				$whole += 1;
				$n = 0;
				$d = 1;
			}
		}

		if ( ! $mixed ) {
			return array( 0, intval( $whole * $d + $n ), intval( $d ) );
		}

		return array( intval( $whole ), intval( $n ), intval( $d ) );
	}
}
