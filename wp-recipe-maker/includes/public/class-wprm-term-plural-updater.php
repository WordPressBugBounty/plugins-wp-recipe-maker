<?php
/**
 * Suggest and apply singular/plural text changes after the plural of a term changes.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Suggest and apply singular/plural text changes after the plural of a term changes.
 *
 * Deliberately strict. Only entries linked to the term whose text is exactly one of its known
 * forms and whose amount is a clear number or range can change, and only their unit or name text.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Term_Plural_Updater {

	/**
	 * Term types that have a plural form.
	 *
	 * @since 20.0.0
	 */
	public static function get_types() {
		return array( 'ingredient', 'ingredient_unit' );
	}

	/**
	 * Get the ingredient field holding the text for a term type.
	 *
	 * @since	20.0.0
	 * @param	string $type Term type.
	 */
	public static function get_text_field( $type ) {
		return 'ingredient_unit' === $type ? 'unit' : 'name';
	}

	/**
	 * Get the singular/plural text changes for the ingredients of one recipe.
	 *
	 * @since	20.0.0
	 * @param	array  $ingredients      Recipe ingredient groups.
	 * @param	string $type             Term type, ingredient or ingredient_unit.
	 * @param	int    $term_id          Term ID.
	 * @param	string $singular         Singular form, the term name.
	 * @param	string $plural           Plural form of the term.
	 * @param	array  $previous_plurals Plural forms the term used before.
	 * @return	array Changes, listed skipped entries and counts for every outcome.
	 */
	public static function get_suggestions( $ingredients, $type, $term_id, $singular, $plural, $previous_plurals = array() ) {
		$result = array(
			'changes' => array(),
			'skipped' => array(),
			'counts' => self::empty_counts(),
		);

		// Clearing a plural never suggests anything.
		if ( '' === trim( (string) $plural ) ) {
			return $result;
		}

		foreach ( self::get_entries( $ingredients, $type, $term_id ) as $entry ) {
			$evaluated = self::evaluate( $entry['values'], $type, $singular, $plural, $previous_plurals );
			$outcome = $evaluated['outcome'];
			$result['counts'][ $outcome ]++;

			// Entries that are fine or can't be changed by design are only counted.
			if ( in_array( $outcome, array( 'already_correct', 'has_unit' ), true ) ) {
				continue;
			}

			$item = array(
				'group' => $entry['group'],
				'index' => $entry['index'],
				'uid' => $entry['uid'],
				'location' => $entry['location'],
				'system' => $entry['system'],
				'field' => self::get_text_field( $type ),
				'amount' => $evaluated['amount'],
				'current' => $evaluated['current'],
				'label' => $entry['label'],
			);

			if ( 'change' === $outcome ) {
				$item['suggested'] = $evaluated['suggested'];
				$result['changes'][] = $item;
			} else {
				$item['reason'] = $outcome;
				$result['skipped'][] = $item;
			}
		}

		return $result;
	}

	/**
	 * Apply previewed changes to the ingredients of one recipe.
	 *
	 * Every change is checked again against the stored ingredients. It's only applied when the
	 * entry is still linked to the term, its amount and text are exactly what the preview saw
	 * and the policy still suggests exactly the same text. The suggested text sent along is
	 * never written itself.
	 *
	 * @since	20.0.0
	 * @param	array  $ingredients      Recipe ingredient groups as currently stored.
	 * @param	string $type             Term type, ingredient or ingredient_unit.
	 * @param	int    $term_id          Term ID.
	 * @param	string $singular         Singular form, the term name.
	 * @param	string $plural           Plural form of the term.
	 * @param	array  $previous_plurals Plural forms the term used before.
	 * @param	array  $changes          Changes from the preview.
	 * @return	array Updated ingredients, applied changes and skipped changes with a reason.
	 */
	public static function apply_changes( $ingredients, $type, $term_id, $singular, $plural, $previous_plurals, $changes ) {
		$result = array(
			'ingredients' => $ingredients,
			'updated' => array(),
			'skipped' => array(),
		);

		if ( '' === trim( (string) $plural ) ) {
			foreach ( (array) $changes as $change ) {
				$result['skipped'][] = self::skipped_change( $change, 'changed_since_preview' );
			}
			return $result;
		}

		$field = self::get_text_field( $type );
		$term_id = intval( $term_id );

		foreach ( (array) $changes as $change ) {
			if ( ! is_array( $change ) || ! isset( $change['group'], $change['index'], $change['current'], $change['suggested'] ) ) {
				continue;
			}

			$group = intval( $change['group'] );
			$index = intval( $change['index'] );
			$location = isset( $change['location'] ) && 'converted' === $change['location'] ? 'converted' : 'main';
			$system = isset( $change['system'] ) ? $change['system'] : null;

			// Ingredient names are only changed for the original amounts.
			if ( 'converted' === $location && 'ingredient_unit' !== $type ) {
				$result['skipped'][] = self::skipped_change( $change, 'moved' );
				continue;
			}

			if ( ! isset( $result['ingredients'][ $group ]['ingredients'][ $index ] ) || ! is_array( $result['ingredients'][ $group ]['ingredients'][ $index ] ) ) {
				$result['skipped'][] = self::skipped_change( $change, 'moved' );
				continue;
			}

			$ingredient = $result['ingredients'][ $group ]['ingredients'][ $index ];

			// Ingredients can be reordered between preview and apply. The uid follows the ingredient.
			$change_uid = isset( $change['uid'] ) && null !== $change['uid'] && '' !== $change['uid'] ? intval( $change['uid'] ) : null;
			$stored_uid = isset( $ingredient['uid'] ) ? intval( $ingredient['uid'] ) : null;
			if ( $change_uid !== $stored_uid ) {
				$result['skipped'][] = self::skipped_change( $change, 'moved' );
				continue;
			}

			if ( 'converted' === $location ) {
				if ( null === $system || ! isset( $ingredient['converted'][ $system ] ) || ! is_array( $ingredient['converted'][ $system ] ) ) {
					$result['skipped'][] = self::skipped_change( $change, 'moved' );
					continue;
				}
				$values = $ingredient['converted'][ $system ];
			} else {
				$values = $ingredient;
			}

			if ( ! self::is_linked( $values, $type, $term_id ) ) {
				$result['skipped'][] = self::skipped_change( $change, 'changed_since_preview' );
				continue;
			}

			$evaluated = self::evaluate( $values, $type, $singular, $plural, $previous_plurals );
			$stored_amount = isset( $values['amount'] ) && is_scalar( $values['amount'] ) ? (string) $values['amount'] : '';
			$stored_text = isset( $values[ $field ] ) && is_scalar( $values[ $field ] ) ? (string) $values[ $field ] : '';
			$previewed_amount = isset( $change['amount'] ) && is_scalar( $change['amount'] ) ? (string) $change['amount'] : '';

			if ( 'change' === $evaluated['outcome']
				&& $stored_amount === $previewed_amount
				&& $stored_text === (string) $change['current']
				&& $evaluated['suggested'] === (string) $change['suggested'] ) {
				$values[ $field ] = $evaluated['suggested'];

				if ( 'converted' === $location ) {
					$result['ingredients'][ $group ]['ingredients'][ $index ]['converted'][ $system ] = $values;
				} else {
					$result['ingredients'][ $group ]['ingredients'][ $index ] = $values;
				}

				$result['updated'][] = $change;
			} elseif ( $stored_text === (string) $change['suggested'] ) {
				// Already done, for example by an earlier attempt of the same batch.
				$result['skipped'][] = self::skipped_change( $change, 'already_updated' );
			} else {
				$result['skipped'][] = self::skipped_change( $change, 'changed_since_preview' );
			}
		}

		return $result;
	}

	/**
	 * Counts for every possible preview outcome.
	 *
	 * @since 20.0.0
	 */
	public static function empty_counts() {
		return array(
			'change' => 0,
			'already_correct' => 0,
			'unclear_amount' => 0,
			'custom_text' => 0,
			'has_unit' => 0,
		);
	}

	/**
	 * Get all ingredient entries linked to a term, including converted unit systems.
	 *
	 * @since	20.0.0
	 * @param	array  $ingredients Recipe ingredient groups.
	 * @param	string $type        Term type.
	 * @param	int    $term_id     Term ID.
	 */
	private static function get_entries( $ingredients, $type, $term_id ) {
		$entries = array();
		$term_id = intval( $term_id );

		foreach ( (array) $ingredients as $group_index => $ingredient_group ) {
			if ( ! is_array( $ingredient_group ) || ! isset( $ingredient_group['ingredients'] ) || ! is_array( $ingredient_group['ingredients'] ) ) {
				continue;
			}

			foreach ( $ingredient_group['ingredients'] as $index => $ingredient ) {
				if ( ! is_array( $ingredient ) ) {
					continue;
				}

				$base = array(
					'group' => $group_index,
					'index' => $index,
					'uid' => isset( $ingredient['uid'] ) ? intval( $ingredient['uid'] ) : null,
					'label' => self::get_label( $ingredient ),
				);

				if ( self::is_linked( $ingredient, $type, $term_id ) ) {
					$entries[] = array_merge( $base, array(
						'location' => 'main',
						'system' => null,
						'values' => $ingredient,
					) );
				}

				// Converted amounts have their own unit, but share the ingredient name.
				if ( 'ingredient_unit' === $type && isset( $ingredient['converted'] ) && is_array( $ingredient['converted'] ) ) {
					foreach ( $ingredient['converted'] as $system => $conversion ) {
						if ( is_array( $conversion ) && self::is_linked( $conversion, $type, $term_id ) ) {
							$entries[] = array_merge( $base, array(
								'location' => 'converted',
								'system' => $system,
								'values' => $conversion,
							) );
						}
					}
				}
			}
		}

		return $entries;
	}

	/**
	 * Check if ingredient values are linked to a term.
	 *
	 * @since	20.0.0
	 * @param	array  $values  Ingredient or converted ingredient values.
	 * @param	string $type    Term type.
	 * @param	int    $term_id Term ID.
	 */
	private static function is_linked( $values, $type, $term_id ) {
		$key = 'ingredient_unit' === $type ? 'unit_id' : 'id';
		return is_array( $values ) && isset( $values[ $key ] ) && 0 < intval( $term_id ) && intval( $values[ $key ] ) === intval( $term_id );
	}

	/**
	 * Decide what should happen with one linked entry.
	 *
	 * @since	20.0.0
	 * @param	array  $values           Ingredient or converted ingredient values.
	 * @param	string $type             Term type.
	 * @param	string $singular         Singular form.
	 * @param	string $plural           Plural form.
	 * @param	array  $previous_plurals Plural forms used before.
	 */
	private static function evaluate( $values, $type, $singular, $plural, $previous_plurals ) {
		$field = self::get_text_field( $type );
		$amount = isset( $values['amount'] ) && is_scalar( $values['amount'] ) ? (string) $values['amount'] : '';
		$current = isset( $values[ $field ] ) && is_scalar( $values[ $field ] ) ? (string) $values[ $field ] : '';

		$evaluated = array(
			'outcome' => 'custom_text',
			'amount' => $amount,
			'current' => $current,
			'suggested' => '',
		);

		// Same as merging: ingredient names only use the plural when there is no unit.
		if ( 'ingredient' === $type && isset( $values['unit'] ) && is_scalar( $values['unit'] ) && '' !== trim( (string) $values['unit'] ) ) {
			$evaluated['outcome'] = 'has_unit';
			return $evaluated;
		}

		// Custom spellings, abbreviations and compound text are never touched.
		$known_forms = array_merge( array( $singular, $plural ), (array) $previous_plurals );
		$is_known_form = false;
		foreach ( $known_forms as $form ) {
			if ( WPRM_Recipe_Parser::matches_form( $current, $form ) ) {
				$is_known_form = true;
				break;
			}
		}

		if ( ! $is_known_form ) {
			return $evaluated;
		}

		$quantity = WPRM_Recipe_Parser::get_form_quantity( $amount );
		if ( false === $quantity ) {
			$evaluated['outcome'] = 'unclear_amount';
			return $evaluated;
		}

		// Same rule as adjustable servings on the frontend.
		$target = $quantity <= 1 ? (string) $singular : (string) $plural;

		if ( WPRM_Recipe_Parser::matches_form( $current, $target ) ) {
			$evaluated['outcome'] = 'already_correct';
			return $evaluated;
		}

		$evaluated['outcome'] = 'change';
		$evaluated['suggested'] = $target;

		return $evaluated;
	}

	/**
	 * Get a short plain text description of an ingredient to show in the preview.
	 *
	 * @since	20.0.0
	 * @param	array $ingredient Ingredient values.
	 */
	private static function get_label( $ingredient ) {
		$parts = array();

		foreach ( array( 'amount', 'unit', 'name' ) as $field ) {
			if ( isset( $ingredient[ $field ] ) && is_scalar( $ingredient[ $field ] ) ) {
				$part = trim( html_entity_decode( strip_tags( (string) $ingredient[ $field ] ), ENT_QUOTES, 'UTF-8' ) );

				if ( '' !== $part ) {
					$parts[] = $part;
				}
			}
		}

		return implode( ' ', $parts );
	}

	/**
	 * Mark a change as skipped.
	 *
	 * @since	20.0.0
	 * @param	array  $change Change from the preview.
	 * @param	string $reason Why it was skipped.
	 */
	private static function skipped_change( $change, $reason ) {
		$change = is_array( $change ) ? $change : array();
		$change['reason'] = $reason;
		return $change;
	}
}
