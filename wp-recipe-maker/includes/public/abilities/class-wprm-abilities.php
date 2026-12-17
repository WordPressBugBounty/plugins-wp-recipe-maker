<?php
/**
 * Register WP Recipe Maker functionality with the WordPress Abilities API.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/abilities
 */

/**
 * Register WP Recipe Maker functionality with the WordPress Abilities API.
 *
 * Abilities are always registered on WordPress 6.9+. The exposure setting only
 * controls whether REST and MCP clients can discover and run them; every ability
 * still has its own permission checks.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/abilities
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Abilities {
	/**
	 * Namespace used for all WPRM ability names.
	 *
	 * @since    20.0.0
	 */
	const NAMESPACE_PREFIX = 'wp-recipe-maker/';

	/**
	 * Register actions and filters.
	 *
	 * @since    20.0.0
	 */
	public static function init() {
		if ( ! function_exists( 'wp_register_ability' ) || ! function_exists( 'wp_register_ability_category' ) ) {
			return; // WordPress < 6.9.
		}

		add_action( 'wp_abilities_api_categories_init', array( __CLASS__, 'register_categories' ) );
		add_action( 'wp_abilities_api_init', array( __CLASS__, 'register_abilities' ) );
	}

	/**
	 * Register the ability categories. Abilities in an unregistered category silently fail to register.
	 *
	 * @since    20.0.0
	 */
	public static function register_categories() {
		wp_register_ability_category( 'wprm-recipes', array(
			'label' => __( 'WP Recipe Maker Recipes', 'wp-recipe-maker' ),
			'description' => __( 'Find, read and draft recipes managed by WP Recipe Maker.', 'wp-recipe-maker' ),
		) );
		wp_register_ability_category( 'wprm-taxonomies', array(
			'label' => __( 'WP Recipe Maker Taxonomies', 'wp-recipe-maker' ),
			'description' => __( 'Recipe tags like courses, cuisines and keywords used by WP Recipe Maker.', 'wp-recipe-maker' ),
		) );
	}

	/**
	 * Register the abilities.
	 *
	 * @since    20.0.0
	 */
	public static function register_abilities() {
		WPRM_Abilities_Recipes::register();
		WPRM_Abilities_Taxonomies::register();
	}

	/**
	 * Names of all abilities registered by WP Recipe Maker.
	 *
	 * @since    20.0.0
	 */
	public static function get_ability_names() {
		return array(
			self::NAMESPACE_PREFIX . 'list-recipes',
			self::NAMESPACE_PREFIX . 'get-recipe',
			self::NAMESPACE_PREFIX . 'list-taxonomies',
			self::NAMESPACE_PREFIX . 'create-recipe',
			self::NAMESPACE_PREFIX . 'update-recipe',
			self::NAMESPACE_PREFIX . 'update-recipe-rows',
			self::NAMESPACE_PREFIX . 'restore-recipe-revision',
			self::NAMESPACE_PREFIX . 'create-post-for-recipe',
		);
	}

	/**
	 * Get the ability meta, keeping the exposure logic in one place.
	 *
	 * @since    20.0.0
	 * @param    string $ability     Ability name.
	 * @param    string $kind        Either read or write.
	 * @param    array  $annotations Behavior annotations for the ability.
	 */
	public static function meta( $ability, $kind, $annotations ) {
		$public = self::is_public( $ability, $kind );

		return array(
			'public' => $public, // WordPress 7.1+ and the MCP Adapter.
			'show_in_rest' => $public, // WordPress 6.9 and 7.0.
			'annotations' => $annotations,
		);
	}

	/**
	 * Check if an ability should be discoverable by REST and MCP clients.
	 *
	 * @since    20.0.0
	 * @param    string $ability Ability name.
	 * @param    string $kind    Either read or write.
	 */
	public static function is_public( $ability, $kind ) {
		$exposure = WPRM_Settings::get( 'abilities_exposure' );

		switch ( $exposure ) {
			case 'read_write':
				$public = true;
				break;
			case 'read':
				$public = 'read' === $kind;
				break;
			default:
				$public = false;
		}

		return (bool) apply_filters( 'wprm_ability_is_public', $public, $ability, $kind );
	}

	/**
	 * Check if abilities can change a recipe that is visible on the site.
	 *
	 * @since    20.0.0
	 * @param    int    $recipe_id Recipe ID.
	 * @param    string $ability   Ability name.
	 */
	public static function can_edit_live( $recipe_id, $ability ) {
		if ( 'read_write' !== WPRM_Settings::get( 'abilities_exposure' ) || ! WPRM_Settings::get( 'abilities_edit_live' ) ) {
			return false;
		}

		return (bool) apply_filters( 'wprm_ability_can_edit_live', true, $recipe_id, $ability );
	}

	/**
	 * Check if the current user can use WPRM abilities at all. Each ability adds
	 * its own operation-specific checks on top of this.
	 *
	 * @since    20.0.0
	 */
	public static function current_user_has_access() {
		$capability = WPRM_Settings::get( 'features_abilities_access' );

		if ( ! is_string( $capability ) || '' === $capability || ! is_user_logged_in() ) {
			return false;
		}

		return current_user_can( $capability );
	}

	/**
	 * Validate input against the input schema and coerce it to the declared types.
	 * REST GET requests pass every value as a string, PHP and MCP callers pass typed values.
	 *
	 * @since    20.0.0
	 * @param    mixed $input  Raw ability input.
	 * @param    array $schema Input schema.
	 */
	public static function prepare_input( $input, $schema ) {
		if ( null === $input || '' === $input ) {
			$input = array();
		}
		if ( is_object( $input ) ) {
			$input = json_decode( wp_json_encode( $input ), true );
		}

		$valid = rest_validate_value_from_schema( $input, $schema, 'input' );
		if ( is_wp_error( $valid ) ) {
			return self::error( 'wprm_ability_invalid_input', $valid->get_error_message(), 400 );
		}

		$input = rest_sanitize_value_from_schema( $input, $schema, 'input' );
		if ( is_wp_error( $input ) ) {
			return self::error( 'wprm_ability_invalid_input', $input->get_error_message(), 400 );
		}

		// Fill in the defaults for omitted top-level properties.
		if ( isset( $schema['properties'] ) && is_array( $schema['properties'] ) ) {
			foreach ( $schema['properties'] as $property => $property_schema ) {
				if ( ! array_key_exists( $property, $input ) && array_key_exists( 'default', $property_schema ) ) {
					$input[ $property ] = $property_schema['default'];
				}
			}
		}

		return $input;
	}

	/**
	 * Create an ability error.
	 *
	 * @since    20.0.0
	 * @param    string $code    Error code.
	 * @param    string $message Readable error message.
	 * @param    int    $status  HTTP status for REST clients.
	 */
	public static function error( $code, $message, $status = 400 ) {
		return new WP_Error( $code, $message, array( 'status' => $status ) );
	}
}

WPRM_Abilities::init();
