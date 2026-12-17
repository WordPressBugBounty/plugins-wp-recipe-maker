<?php
/**
 * Handle integration with Instacart.
 *
 * @link       https://bootstrapped.ventures
 * @since      9.8.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Handle integration with Instacart.
 *
 * @since      9.8.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Instacart {
	/**
	 * Version for cached Instacart recipe payloads.
	 *
	 * @since    10.8.1
	 * @access   private
	 * @var      int RECIPE_CACHE_VERSION Version for cached recipe payloads. 4 only trusts links generated from stored recipes.
	 */
	const RECIPE_CACHE_VERSION = 4;

	/**
	 * Limit stored links across both unit systems, including custom pan sizes.
	 *
	 * @since 20.0.0
	 */
	const RECIPE_CACHE_LIMIT = 50;

	/**
	 * Version for cached Instacart shopping list payloads.
	 *
	 * @since    10.9.0
	 * @access   private
	 * @var      int SHOPPING_LIST_CACHE_VERSION Version for cached shopping list payloads.
	 */
	const SHOPPING_LIST_CACHE_VERSION = 2;

	/**
	 * Register actions and filters.
	 *
	 * @since	9.8.0
	 */
	public static function init() {
		add_filter( 'wprm_recipe_ingredients_shortcode', array( __CLASS__, 'instacart_after_ingredients' ), 9 );
	}

	/**
	 * Add Instacart button after the ingredients.
	 *
	 * @since	9.8.0
	 * @param	mixed $output Current ingredients output.
	 */
	public static function instacart_after_ingredients( $output ) {
		if ( WPRM_Settings::get( 'integration_instacart_agree' ) && WPRM_Settings::get( 'integration_instacart' ) ) {
			$output = $output . do_shortcode( '[wprm-spacer][wprm-recipe-shop-instacart]' );
		}

		return $output;
	}

	/**
	 * Get the Instacart link for a recipe.
	 *
	 * @since	9.8.0
	 * @param	array $data Recipe data.
	 * @return	string|WP_Error Instacart URL or error on validation failure.
	 */
	public static function get_link_for_recipe( $data ) {
		// The automatic placement setting is optional for buttons added in the Template Editor.
		if ( ! WPRM_Settings::get( 'integration_instacart_agree' ) ) {
			return new WP_Error( 'wprm_instacart_inactive', __( 'The Instacart integration is not active on this site.', 'wp-recipe-maker' ), array( 'status' => 403 ) );
		}

		$recipe_id = $data['recipeId'] ?? null;
		if ( ! ( is_int( $recipe_id ) || is_string( $recipe_id ) ) || 0 >= filter_var( $recipe_id, FILTER_VALIDATE_INT ) ) {
			return new WP_Error( 'invalid_recipe', __( 'The specified recipe does not exist.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
		}

		$combination = $data['servingsSystemCombination'] ?? '';
		if ( ! is_string( $combination ) || strlen( $combination ) > 32 || ! preg_match( '/^((?:0|[1-9][0-9]*)(?:\.[0-9]+)?)-([12])$/D', $combination, $parts ) ) {
			return new WP_Error( 'invalid_combination', __( 'Invalid servings and system combination.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
		}

		// Check access before returning even a cached link. A shared recipe may have a different public host.
		$recipe_id = (int) $recipe_id;
		$recipe = WPRM_Recipe_Manager::get_recipe_with_public_context( $recipe_id, $data['public_render_context'] ?? array(), $public_post_id );
		if ( ! $recipe || 'publish' !== $recipe->post_status() ) {
			return new WP_Error( 'invalid_recipe', __( 'The specified recipe does not exist.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
		}
		// A filter granting access to the recipe alone must not skip its restricted parent.
		$parent_id = $public_post_id ? 0 : (int) $recipe->parent_post_id();
		if ( $parent_id && ( ! WPRM_Recipe_Manager::current_user_can_see_parent_post( $parent_id ) || ! WPRM_Access::can_access( $parent_id ) ) ) {
			return new WP_Error( 'invalid_recipe', __( 'The specified recipe does not exist.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
		}

		$requested_servings = (float) $parts[1];
		$system = (int) $parts[2];
		$original_servings = WPRM_Recipe_Parser::parse_quantity( $recipe->servings() );
		$original_servings = is_numeric( $original_servings ) && 0 < $original_servings ? $original_servings : 1;
		if ( $requested_servings <= 0 || $requested_servings > max( 100, $original_servings * 4 ) ) {
			return new WP_Error( 'invalid_combination', __( 'Invalid servings and system combination.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
		}

		// Share 1.50 with 1.5, but never with the whole serving count sent to Instacart.
		$servings_key = false === strpos( $parts[1], '.' ) ? $parts[1] : rtrim( rtrim( $parts[1], '0' ), '.' );
		$combination = $servings_key . '-' . $system;
		$existing_combinations = get_post_meta( $recipe_id, 'wprm_instacart_combinations', true );
		$existing_combinations = is_array( $existing_combinations ) ? $existing_combinations : array();
		$result = $existing_combinations[ $combination ] ?? array();
		$cutoff = strtotime( '-1 month' );
		if ( self::RECIPE_CACHE_VERSION === ( $result['version'] ?? 0 ) && $cutoff < ( $result['timestamp'] ?? 0 ) ) {
			$link = self::get_link_from_response( $result['response'] ?? false );
			if ( $link ) {
				return $link;
			}
		}

		// Older pages still post recipe fields. Rebuild the entire filter input from trusted data.
		$frontend = $recipe->get_data_frontend();
		$data = array(
			'recipeId' => $recipe_id,
			'servingsSystemCombination' => $combination,
			'title' => $frontend['name'],
			'image_url' => $frontend['image_url'],
			'ingredients' => array(),
		);
		$multiplier = $requested_servings / $original_servings;
		foreach ( $frontend['ingredients'] as $ingredient ) {
			$data['ingredients'][] = self::get_recipe_ingredient( $ingredient, $system, $frontend['originalSystem'], $multiplier );
		}

		$api_data = array(
			'title' => sanitize_text_field( $data['title'] ),
			'image_url' => esc_url( $data['image_url'] ),
			// Instacart expects a whole number here. The ingredients use the exact multiplier.
			'servings' => max( 1, (int) round( $requested_servings ) ),
			'ingredients' => array(),
		);

		foreach ( $data['ingredients'] as $ingredient ) {
			$name = trim( strip_tags( html_entity_decode( self::do_shortcode_safe( $ingredient['name'] ) ) ) );
			$quantity = is_string( $ingredient['quantity'] ) ? WPRM_Recipe_Parser::parse_quantity( $ingredient['quantity'] ) : $ingredient['quantity'];

			// Default to 1 if no usable quantity.
			if ( ! is_numeric( $quantity ) || ! is_finite( (float) $quantity ) || 0 >= $quantity ) {
				$quantity = 1;
			}

			if ( $name && $quantity ) {
				$unit = trim( strip_tags( html_entity_decode( self::do_shortcode_safe( $ingredient['unit'] ) ) ) );
				$item = array(
					'name' => $name,
					'measurements' => array(
						'quantity' => $quantity,
						'unit' => $unit ? $unit : 'each',
					),
				);

				$api_data['ingredients'][] = self::filter_recipe_ingredient_payload( $item, $ingredient, $data, $recipe_id );
			}
		}

		$api_data = self::filter_recipe_payload( $api_data, $data, $recipe_id );

		// Call Instacart API.
		$instacart_response = self::call_instacart_api( 'recipe', $api_data );

		$link = self::get_link_from_response( $instacart_response );
		if ( $link ) {
			// Keep the newest successful combinations in insertion order, without writes on hits.
			$existing_combinations = array_filter( $existing_combinations, static function( $entry ) use ( $cutoff ) {
				return self::RECIPE_CACHE_VERSION === ( $entry['version'] ?? 0 ) && $cutoff < ( $entry['timestamp'] ?? 0 );
			} );
			unset( $existing_combinations[ $combination ] );
			$existing_combinations[ $combination ] = array(
				'version' => self::RECIPE_CACHE_VERSION,
				'response' => $instacart_response,
				'timestamp' => time(),
			);
			update_post_meta( $recipe_id, 'wprm_instacart_combinations', array_slice( $existing_combinations, -self::RECIPE_CACHE_LIMIT, null, true ) );
		}

		return $link;
	}

	/**
	 * Match the recipe card's selected measurements, falling back per ingredient.
	 *
	 * @since 20.0.0
	 */
	private static function get_recipe_ingredient( $ingredient, $system, $original_system, $multiplier ) {
		$systems = $ingredient['unit_systems'] ?? array();
		$selected = $systems[ 'unit-system-' . $system ] ?? null;
		$values = $selected ?? $systems[ 'unit-system-' . $original_system ] ?? $ingredient;
		$name = $ingredient['name'] ?? '';
		$unit = $values['unitParsed'] ?? $values['unit'] ?? '';
		$amount = $values['amount'] ?? '';
		// Free sends the authored amount to the filter when no adjustment was made.
		if ( ! $systems && 1 == $multiplier ) {
			return array( 'name' => $name, 'quantity' => $amount, 'unit' => $unit );
		}

		// Premium's getCurrentIngredients uses the first number in "2 × 400 g".
		// A range uses its low end for shopping and its high end for the plural.
		$range = WPRM_Recipe_Parser::get_unit_form_range( $amount );
		if ( $range ) {
			list( $low, $high ) = $range;
		} else {
			if ( $systems && preg_match( '~[.,]?[\d¼-¾⅐-⅞](?:[.,\d¼-¾⅐-⅞/⁄\s]*[\d¼-¾⅐-⅞])?~u', $amount, $matches ) ) {
				$amount = $matches[0];
			}
			$low = WPRM_Recipe_Parser::parse_quantity( $amount );
			$high = $low;
		}
		$quantity = $low * $multiplier;

		if ( $systems && ( 1 != $multiplier || $system !== $original_system ) ) {
			$singular = $high > 0 && $high * $multiplier <= 1;
			if ( ( 1 != $multiplier || ! $selected ) && ! empty( $values['unit_singular'] ) && ! empty( $values['unit_plural'] ) ) {
				$unit = $singular ? $values['unit_singular'] : $values['unit_plural'];
			}

			$forms = isset( $values['name_singular'], $values['name_plural'] ) ? $values : $ingredient;
			if ( ! empty( $forms['name_singular'] ) && ! empty( $forms['name_plural'] ) ) {
				$keep_singular = ! empty( $values['unit_connector'] ) && empty( $values['unit_connector_pluralizes_ingredient'] );
				$alias = $singular || $keep_singular ? $forms['name_singular'] : $forms['name_plural'];
				if ( false === stripos( $alias, '[adjustable]' ) && preg_match( '/^\s*((?:\[adjustable\][\s\S]*?\[\/adjustable\]\s*)+)/i', $name, $matches ) ) {
					$alias = $matches[1] . $alias;
				}
				$name = $alias;
			}
		}

		return array(
			'name' => $name,
			'quantity' => $quantity,
			'unit' => $unit,
		);
	}

	/**
	 * Get the Instacart link for a shopping list.
	 *
	 * @since	9.8.0
	 * @param	array $data Shopping list data.
	 */
	public static function get_link_for_list( $data ) {
		// Check for existing link first.
		if ( isset( $data['meta'] ) && isset( $data['meta']['instacart'] ) ) {
			$cache_version = isset( $data['meta']['instacart']['version'] ) ? intval( $data['meta']['instacart']['version'] ) : 1;
			$response = isset( $data['meta']['instacart']['response'] ) ? $data['meta']['instacart']['response'] : false;
			$timestamp = isset( $data['meta']['instacart']['timestamp'] ) ? intval( $data['meta']['instacart']['timestamp'] ) : 0;

			// Use cached result if it has the current payload format and is less than a month old.
			if ( self::SHOPPING_LIST_CACHE_VERSION === $cache_version && strtotime( '-1 month' ) < $timestamp ) {
				$link = self::get_link_from_response( $response );

				if ( $link ) {
					return $link;
				}
			}
		}

		// No cached result, get a new one through the Instacart API.
		$title = isset( $data['collection'] ) && isset( $data['collection']['name'] ) && $data['collection']['name'] ? $data['collection']['name'] : 'Shopping List';

		$api_data = array(
			'title' => sanitize_text_field( $title ),
			'line_items' => array(),
		);

		$groups = isset( $data['groups'] ) && is_array( $data['groups'] ) ? $data['groups'] : array();

		foreach ( $groups as $group ) {
			$ingredients = isset( $group['ingredients'] ) && is_array( $group['ingredients'] ) ? $group['ingredients'] : array();

			foreach ( $ingredients as $ingredient ) {
				$name = trim( strip_tags( html_entity_decode( self::do_shortcode_safe( $ingredient['name'] ) ) ) );

				// Exclude checked ingredients.
				if ( isset( $ingredient['checked'] ) && $ingredient['checked'] ) {
					continue;
				}

				if ( ! $name ) {
					continue;
				}

				$variations = isset( $ingredient['variations'] ) && is_array( $ingredient['variations'] ) ? array_values( $ingredient['variations'] ) : array();
				$measurements = array();
				$variation_labels = array();

				foreach ( $variations as $variation ) {
					$variation_data = self::get_shopping_list_variation_data( $variation );

					if ( $variation_data['label'] ) {
						$variation_labels[] = $variation_data['label'];
					}

					if ( $variation_data['measurement'] ) {
						$unit_key = strtolower( $variation_data['measurement']['unit'] );

						// Recipe Collections variations are additive. Only combine identical units.
						if ( isset( $measurements[ $unit_key ] ) ) {
							$measurements[ $unit_key ]['quantity'] += $variation_data['measurement']['quantity'];
						} else {
							$measurements[ $unit_key ] = $variation_data['measurement'];
						}
					}
				}

				$line_item = array(
					'name' => $name,
				);

				if ( 1 === count( $measurements ) ) {
					$line_item['line_item_measurements'] = array_values( $measurements );
				}

				if ( 1 < count( $variation_labels ) || ( ! $measurements && $variation_labels ) ) {
					// Multiple units are additive requirements, not equivalent measurements.
					$line_item['display_text'] = $name . ' (' . implode( ' + ', $variation_labels ) . ')';
				}

				$first_variation = $variations ? $variations[0] : array();
				$api_data['line_items'][] = self::filter_shopping_list_item_payload( $line_item, $first_variation, $ingredient, $group, $data );
			}
		}

		$api_data = self::filter_shopping_list_payload( $api_data, $data );

		// Call Instacart API and get link.
		$instacart_response = self::call_instacart_api( 'shopping_list', $api_data );
		$link = self::get_link_from_response( $instacart_response );

		// Found link, store in meta for future use.
		if ( $link ) {
			$meta = array(
				'instacart' => array(
					'version' => self::SHOPPING_LIST_CACHE_VERSION,
					'response' => $instacart_response,
					'timestamp' => time(),
				),
			);
			WPRMPRC_Shopping_List::save_meta( $data['uid'], $meta );
		}

		return $link;
	}

	/**
	 * Get the valid Instacart measurement and display label for a shopping list variation.
	 *
	 * @since	10.9.0
	 * @param	array $variation Shopping list variation data.
	 * @return	array
	 */
	private static function get_shopping_list_variation_data( $variation ) {
		$variation_amount = isset( $variation['amount'] ) ? $variation['amount'] : '';
		$variation_unit = isset( $variation['unit'] ) ? $variation['unit'] : '';
		$display = isset( $variation['display'] ) ? trim( $variation['display'] ) : '';
		$label = '';

		if ( $display ) {
			$label = trim( strip_tags( html_entity_decode( self::do_shortcode_safe( $display ) ) ) );
			$parsed = WPRM_Recipe_Parser::parse_ingredient( $display, true );
			$variation_amount = isset( $parsed['amount'] ) ? $parsed['amount'] : '';

			// All the rest is the unit.
			$variation_unit = trim(
				( isset( $parsed['unit'] ) ? $parsed['unit'] : '' )
				. ( isset( $parsed['name'] ) ? $parsed['name'] : '' )
				. ( isset( $parsed['notes'] ) ? $parsed['notes'] : '' )
			);
		}

		$unit = trim( strip_tags( html_entity_decode( self::do_shortcode_safe( $variation_unit ) ) ) );
		$quantity = WPRM_Recipe_Parser::parse_quantity( $variation_amount );
		$quantity = is_numeric( $quantity ) ? (float) $quantity : false;

		if ( ! $label ) {
			$label = trim( strip_tags( html_entity_decode( self::do_shortcode_safe( trim( $variation_amount . ' ' . $variation_unit ) ) ) ) );
		}

		$measurement = false;
		if ( false !== $quantity && is_finite( $quantity ) && 0 < $quantity ) {
			$measurement = array(
				'quantity' => $quantity,
				'unit' => $unit ? $unit : 'each',
			);
		}

		return array(
			'measurement' => $measurement,
			'label' => $label,
		);
	}

	/**
	 * Call the Instacart API.
	 *
	 * @since	9.8.0
	 * @param	string $type Type of call.
	 * @param	array $data Data to send.
	 */
	public static function call_instacart_api( $type, $data ) {
		$data['link_type'] = $type;
		$data['landing_page_configuration'] = array(
			'partner_linkback_url' => WPRM_Compatibility::get_home_url(),
			'enable_pantry_items' => true,
		);

		return WPRM_Proxy::call( 'instacart', $data, array(
			'X-Instacart-Type' => $type,
		) );
	}

	/**
	 * Get the correct link to use from the API response.
	 *
	 * @since	9.8.0
	 * @param	mixed $response Instcart API response.
	 */
	public static function get_link_from_response( $response ) {
		$link = false;
		$response = is_object( $response ) ? (array) $response : $response;

		if ( $response && isset( $response['products_link_url'] ) ) {
			$link = $response['products_link_url'];

			$affiliate_id = WPRM_Settings::get( 'integration_instacart_affiliate_id' );
			if ( $affiliate_id ) {
				$link = add_query_arg( array(
					'utm_campaign' => 'instacart-idp',
					'utm_medium' => 'affiliate',
					'utm_source' => 'instacart_idp',
					'utm_term' => 'partnertype-mediapartner',
					'utm_content' => 'campaignid-20313_partnerid-' . $affiliate_id,
				), $link );
			}
		}

		return $link;
	}

	/**
	 * Filter a single Instacart recipe ingredient payload item.
	 *
	 * Add per-item Instacart filters through code, for example:
	 * array(
	 * 	'filters' => array(
	 * 		'brand_filters' => array(
	 * 			array(
	 * 				'type' => 'include',
	 * 				'brand' => 'Instacart',
	 * 			),
	 * 		),
	 * 		'health_filters' => array(
	 * 			array(
	 * 				'type' => 'include',
	 * 				'health_attribute' => 'GLUTEN_FREE',
	 * 			),
	 * 		),
	 * 	),
	 * )
	 *
	 * brand_filters values are case-sensitive. health_filters should use
	 * Instacart's documented health attribute constants.
	 *
	 * @since	10.1.1
	 * @param	array $item Instacart ingredient payload item.
	 * @param	array $ingredient Original recipe ingredient data.
	 * @param	array $data Recipe data rebuilt from the stored recipe.
	 * @param	int   $recipe_id Recipe post ID.
	 * @return	array
	 */
	public static function filter_recipe_ingredient_payload( $item, $ingredient, $data, $recipe_id ) {
		return self::apply_array_filter( 'wprm_instacart_recipe_ingredient', $item, $ingredient, $data, $recipe_id );
	}

	/**
	 * Filter the Instacart recipe payload before sending it to the proxy.
	 *
	 * Use this hook to add or adjust filters across multiple ingredients.
	 *
	 * @since	10.1.1
	 * @param	array $api_data Instacart recipe payload.
	 * @param	array $data Recipe data rebuilt from the stored recipe.
	 * @param	int   $recipe_id Recipe post ID.
	 * @return	array
	 */
	public static function filter_recipe_payload( $api_data, $data, $recipe_id ) {
		return self::apply_array_filter( 'wprm_instacart_recipe_payload', $api_data, $data, $recipe_id );
	}

	/**
	 * Filter a single Instacart shopping list line item payload item.
	 *
	 * Add per-item Instacart filters through code, for example:
	 * array(
	 * 	'filters' => array(
	 * 		'brand_filters' => array(
	 * 			array(
	 * 				'type' => 'exclude',
	 * 				'brand' => 'Example Brand',
	 * 			),
	 * 		),
	 * 		'health_filters' => array(
	 * 			array(
	 * 				'type' => 'include',
	 * 				'health_attribute' => 'VEGAN',
	 * 			),
	 * 		),
	 * 	),
	 * )
	 *
	 * brand_filters values are case-sensitive. health_filters should use
	 * Instacart's documented health attribute constants.
	 *
	 * @since	10.1.1
	 * @param	array $line_item Instacart shopping list line item payload item.
	 * @param	array $variation First original shopping list variation data. All variations remain available in $ingredient.
	 * @param	array $ingredient Original shopping list ingredient data.
	 * @param	array $group Original shopping list group data.
	 * @param	array $data Original shopping list data.
	 * @return	array
	 */
	public static function filter_shopping_list_item_payload( $line_item, $variation, $ingredient, $group, $data ) {
		return self::apply_array_filter( 'wprm_instacart_shopping_list_item', $line_item, $variation, $ingredient, $group, $data );
	}

	/**
	 * Filter the Instacart shopping list payload before sending it to the proxy.
	 *
	 * Use this hook to add or adjust filters across multiple line items.
	 *
	 * @since	10.1.1
	 * @param	array $api_data Instacart shopping list payload.
	 * @param	array $data Original shopping list data.
	 * @return	array
	 */
	public static function filter_shopping_list_payload( $api_data, $data ) {
		return self::apply_array_filter( 'wprm_instacart_shopping_list_payload', $api_data, $data );
	}

	/**
	 * Apply a filter and only accept array results.
	 *
	 * @since	10.1.1
	 * @return	array
	 */
	public static function apply_array_filter() {
		$args = func_get_args();
		$hook = array_shift( $args );
		$default = isset( $args[0] ) && is_array( $args[0] ) ? $args[0] : array();
		$filtered = apply_filters_ref_array( $hook, $args );

		return is_array( $filtered ) ? $filtered : $default;
	}

	/**
	 * Execute safe shortcodes only.
	 *
	 * @since	10.1.0
	 */
	public static function do_shortcode_safe( $content ) {
		// No more executing of shortcodes for security reasons, only strip.
		global $shortcode_tags;

		if ( empty( $shortcode_tags ) || ! is_array( $shortcode_tags ) ) {
			return $content;
		}

		$pattern = get_shortcode_regex();

		return preg_replace_callback( "/$pattern/s", function( $matches ) {
			// $matches[5] is the content between opening/closing tags
			return isset( $matches[5] ) ? $matches[5] : '';
		}, $content );
	}
}

WPRM_Instacart::init();
