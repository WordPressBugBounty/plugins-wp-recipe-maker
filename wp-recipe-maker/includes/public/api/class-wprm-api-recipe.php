<?php
/**
 * Open up recipes in the WordPress REST API.
 *
 * @link       https://bootstrapped.ventures
 * @since      1.4.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Open up recipes in the WordPress REST API.
 *
 * @since      1.4.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Api_Recipe{

	/**
	 * Recipes this request locked while the REST API updates them.
	 *
	 * @since 20.0.0
	 * @var   array
	 */
	private static $locked_recipe_ids = array();

	/**
	 * Recipes this request saved without being able to store some of their fields.
	 *
	 * @since 20.0.0
	 * @var   array
	 */
	private static $save_errors = array();

	/**
	 * Terms that could not be saved, with the request and recipe they belong to.
	 *
	 * @since 20.0.0
	 * @var   array
	 */
	private static $save_warnings = array();

	/**
	 * Register actions and filters.
	 *
	 * @since    1.4.0
	 */
	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'api_register_recipe_data' ) );
		add_filter( 'rest_pre_insert_' . WPRM_POST_TYPE, array( __CLASS__, 'api_validate_recipe' ), 9, 2 );
		add_filter( 'rest_pre_insert_' . WPRM_POST_TYPE, array( __CLASS__, 'api_lock_recipe' ), 10, 2 );
		add_action( 'rest_insert_' . WPRM_POST_TYPE, array( __CLASS__, 'api_insert_update_recipe' ), 10, 3 );
		add_action( 'rest_after_insert_' . WPRM_POST_TYPE, array( __CLASS__, 'api_unlock_recipe' ), 10, 3 );
		add_filter( 'rest_prepare_' . WPRM_POST_TYPE, array( __CLASS__, 'api_add_save_errors' ), 10, 2 );
		add_filter( 'rest_prepare_' . WPRM_POST_TYPE, array( __CLASS__, 'api_protect_content' ), 10, 3 );

		// Make sure this gets added.
		add_filter( 'wprm_recipe_post_type_arguments', array( __CLASS__, 'recipe_post_type_arguments' ), 99 );
	}

	/**
	 * Register recipe data for the REST API.
	 *
	 * @since    1.4.0
	 */
	public static function api_register_recipe_data() {
		if ( function_exists( 'register_rest_field' ) ) { // Prevent issue with Jetpack.
			register_rest_field( WPRM_POST_TYPE, 'recipe', array(
				'get_callback'    => array( __CLASS__, 'api_get_recipe_data' ),
				'update_callback' => null,
				'schema'          => null,
			));

			// Register wprm_parent_post_id as a separate field for lighter API calls
			register_rest_field( WPRM_POST_TYPE, 'wprm_parent_post_id', array(
				'get_callback'    => array( __CLASS__, 'api_get_parent_post_id' ),
				'update_callback' => null,
				'schema'          => null,
			));

			// Terms that could not be saved, so the recipe modal can show them.
			register_rest_field( WPRM_POST_TYPE, 'wprm_save_warnings', array(
				'get_callback'    => array( __CLASS__, 'api_get_save_warnings' ),
				'update_callback' => null,
				'schema'          => null,
			));
		}
	}

	/**
	 * Handle recipe calls to the REST API.
	 *
	 * @since 1.4.0
	 * @param array           $object Details of current post.
	 * @param mixed           $field_name Name of field.
	 * @param WP_REST_Request $request Current request.
	 */
	public static function api_get_recipe_data( $object, $field_name, $request ) {
		// Make sure we're getting the most recent data by invalidating first.
		WPRM_Recipe_Manager::invalidate_recipe( $object['id'] );
		$recipe = WPRM_Recipe_Manager::get_recipe( $object['id'] );

		if ( ! $recipe ) {
			return array();
		}

		// Core does not know about recipe membership rules or the parent's password, so apply the complete public-read policy here.
		$password = $request instanceof WP_REST_Request ? $request['password'] : null;
		if ( ! WPRM_Recipe_Manager::recipe_allows_public_read( $recipe->id(), $password, $recipe ) ) {
			return array();
		}

		$data = $recipe->get_data( 'api' );

		// Only editors need the password, also in the default view context the recipe modal uses.
		if ( ! current_user_can( 'edit_post', $recipe->id() ) ) {
			unset( $data['post_password'] );
		} else {
			// Fields the editor must warn about and leave out of saves, so their stored value isn't replaced.
			$meta_issues = $recipe->meta_issues();
			if ( $meta_issues ) {
				$data['meta_issues'] = $meta_issues;
			}
		}

		return $data;
	}

	/**
	 * Hide the recipe summary in the core content field when public access is restricted.
	 * Core only checks the recipe's own password and does not know about membership rules.
	 *
	 * @since 10.9.2
	 * @param WP_REST_Response $response Response to filter.
	 * @param WP_Post          $post     Recipe post.
	 * @param WP_REST_Request  $request  Current request.
	 */
	public static function api_protect_content( $response, $post, $request ) {
		if ( ! $response instanceof WP_REST_Response ) {
			return $response;
		}

		$data = $response->get_data();
		$fields = array_intersect( array( 'content', 'excerpt' ), array_keys( $data ) );

		if ( $fields ) {
			$password = $request instanceof WP_REST_Request ? $request['password'] : null;

			if ( ! WPRM_Recipe_Manager::recipe_allows_public_read( $post->ID, $password ) ) {
				foreach ( $fields as $field ) {
					$data[ $field ] = array(
						'rendered' => '',
						'protected' => true,
					);
				}
				$response->set_data( $data );
			}
		}

		return $response;
	}

	/**
	 * Handle wprm_parent_post_id calls to the REST API.
	 *
	 * @since 1.4.0
	 * @param array           $object Details of current post.
	 * @param mixed           $field_name Name of field.
	 * @param WP_REST_Request $request Current request.
	 */
	public static function api_get_parent_post_id( $object, $field_name, $request ) {
		return get_post_meta( $object['id'], 'wprm_parent_post_id', true );
	}

	/**
	 * Handle save warnings calls to the REST API.
	 *
	 * @since 20.0.0
	 * @param array           $object Details of current post.
	 * @param mixed           $field_name Name of field.
	 * @param WP_REST_Request $request Current request.
	 */
	public static function api_get_save_warnings( $object, $field_name, $request ) {
		// Only the response of the request that saved the recipe, so warnings never show up for another save.
		foreach ( array_reverse( self::$save_warnings ) as $saved ) {
			if ( $request === $saved['request'] && intval( $object['id'] ) === $saved['recipe_id'] ) {
				return $saved['warnings'];
			}
		}

		return array();
	}

	/**
	 * Validate and normalize recipe input before core writes the post or we acquire a save lock.
	 * The rest_insert action is too late to reject a request without partial writes.
	 *
	 * @since 20.0.0
	 * @param stdClass|WP_Error $prepared_post Post about to be saved.
	 * @param WP_REST_Request   $request       Request object.
	 * @return stdClass|WP_Error
	 */
	public static function api_validate_recipe( $prepared_post, $request ) {
		if ( is_wp_error( $prepared_post ) ) {
			return $prepared_post;
		}

		$params = $request->get_params();
		if ( ! array_key_exists( 'recipe', $params ) ) {
			return $prepared_post;
		}

		$recipe = $params['recipe'];
		if ( is_string( $recipe ) ) {
			// Some connectors encode the whole object as a string. Decode only JSON
			// objects, keeping nested objects associative for the existing sanitizer.
			$json = ltrim( $recipe, " \t\n\r" );
			$recipe = json_decode( $json, true );
			if ( JSON_ERROR_NONE !== json_last_error() || '{' !== substr( $json, 0, 1 ) ) {
				$recipe = null;
			}
		}

		// Empty arrays are also how WordPress represents an empty JSON object.
		// Keep empty field sets, but reject lists (including mixed numeric keys).
		$valid = is_array( $recipe );
		if ( $valid ) {
			foreach ( array_keys( $recipe ) as $key ) {
				if ( ! is_string( $key ) ) {
					$valid = false;
					break;
				}
			}
		}

		if ( ! $valid ) {
			return new WP_Error( 'wprm_invalid_recipe', __( 'The recipe parameter must be an object of recipe fields or a JSON-encoded object.', 'wp-recipe-maker' ), array( 'status' => 400, 'param' => 'recipe' ) );
		}

		// A custom_times value that isn't a list of entries would otherwise be ignored silently, or
		// clear the list: decoded JSON turns {} into an empty list and {"0":…} into a list of one.
		// JSON is checked as sent, with its objects.
		$json_times = self::get_json_custom_times( $params['recipe'], $request );
		if ( null !== $json_times ) {
			$valid_times = WPRM_Recipe_Sanitizer::is_custom_times_json( $json_times );
		} else {
			$valid_times = ! isset( $recipe['custom_times'] ) || WPRM_Recipe_Sanitizer::is_custom_times_list( $recipe['custom_times'] );
		}

		if ( ! $valid_times ) {
			return new WP_Error( 'wprm_invalid_custom_times', __( 'custom_times must be a list of custom times, each an object with a label, time or zero.', 'wp-recipe-maker' ), array( 'status' => 400, 'param' => 'recipe' ) );
		}

		// The recipe fields can publish the recipe or give it to another user, past the checks
		// WordPress makes on the post's own status and author parameters.
		$allowed = WPRM_Recipe_Saver::check_status_and_author( empty( $prepared_post->ID ) ? 0 : intval( $prepared_post->ID ), $recipe );
		if ( is_wp_error( $allowed ) ) {
			return $allowed;
		}

		$request->set_param( 'recipe', $recipe );
		return $prepared_post;
	}

	/**
	 * Get custom_times as sent in JSON, with JSON objects kept as objects, so an empty object
	 * isn't taken for an empty list. That's the recipe parameter as a JSON-encoded string, or
	 * the recipe object in a JSON request body.
	 *
	 * @since 20.0.0
	 * @param mixed           $recipe  The recipe parameter as WordPress parsed it.
	 * @param WP_REST_Request $request Request object.
	 * @return mixed custom_times as sent, null when the request has none in JSON.
	 */
	private static function get_json_custom_times( $recipe, $request ) {
		$sent = null;

		if ( is_string( $recipe ) ) {
			$sent = json_decode( $recipe );
		} elseif ( $request->is_json_content_type() ) {
			$body = json_decode( $request->get_body() );
			$sent = is_object( $body ) && isset( $body->recipe ) ? $body->recipe : null;
		}

		return is_object( $sent ) && isset( $sent->custom_times ) ? $sent->custom_times : null;
	}

	/**
	 * Hold the recipe's save lock while the REST API updates it, so status and field
	 * changes can't overlap with another save of the same recipe.
	 *
	 * @since 20.0.0
	 * @param stdClass|WP_Error $prepared_post Post about to be saved.
	 * @param WP_REST_Request   $request       Request object.
	 */
	public static function api_lock_recipe( $prepared_post, $request ) {
		if ( is_wp_error( $prepared_post ) || empty( $prepared_post->ID ) ) {
			return $prepared_post;
		}

		$locked = WPRM_Recipe_Saver::lock_recipe( $prepared_post->ID );
		if ( is_wp_error( $locked ) ) {
			return $locked;
		}

		// lock_recipe() clears the caches after waiting for another writer. Compare
		// before WordPress updates the post or sanitizing creates recipe terms.
		if ( $request->has_param( 'expected_version' ) ) {
			$expected = $request->get_param( 'expected_version' );
			$recipe = WPRM_Recipe_Manager::get_recipe( $prepared_post->ID );
			if ( ! is_string( $expected ) || ! $recipe || $expected !== WPRM_Ability_Recipe_Projection::version( $recipe ) ) {
				WPRM_Recipe_Saver::unlock_recipe( $prepared_post->ID );
				return new WP_Error( 'wprm_recipe_conflict', __( 'This recipe was changed somewhere else after you opened it.', 'wp-recipe-maker' ), array( 'status' => 409 ) );
			}
		}

		// Released after saving, or at shutdown when saving fails halfway.
		self::$locked_recipe_ids[] = intval( $prepared_post->ID );

		return $prepared_post;
	}

	/**
	 * Release the save lock after the REST API updated a recipe.
	 *
	 * @since 20.0.0
	 * @param WP_Post         $post     Inserted or updated post object.
	 * @param WP_REST_Request $request  Request object.
	 * @param bool            $creating True when creating a post, false when updating.
	 */
	public static function api_unlock_recipe( $post, $request, $creating ) {
		$index = array_search( intval( $post->ID ), self::$locked_recipe_ids, true );

		if ( false !== $index ) {
			unset( self::$locked_recipe_ids[ $index ] );
			WPRM_Recipe_Saver::unlock_recipe( $post->ID );
		}
	}

	/**
	 * Handle recipe calls to the REST API.
	 *
	 * @since 1.27.0
	 * @param WP_Post         $post     Inserted or updated post object.
	 * @param WP_REST_Request $request  Request object.
	 * @param bool            $creating True when creating a post, false when updating.
	 */
	public static function api_insert_update_recipe( $post, $request, $creating ) {
		// Terms that can't be saved are reported in the response of this request.
		WPRM_Term_Charset::start_collecting();

		try {
			self::insert_update_recipe( $post, $request, $creating );
		} finally {
			self::$save_warnings[] = array(
				'request' => $request,
				'recipe_id' => intval( $post->ID ),
				'warnings' => WPRM_Term_Charset::stop_collecting(),
			);
		}
	}

	/**
	 * Save the recipe fields of a REST API request.
	 *
	 * @since 20.0.0
	 * @param WP_Post         $post     Inserted or updated post object.
	 * @param WP_REST_Request $request  Request object.
	 * @param bool            $creating True when creating a post, false when updating.
	 */
	private static function insert_update_recipe( $post, $request, $creating ) {
		$params = $request->get_params();
		$recipe_data = isset( $params['recipe'] ) ? $params['recipe'] : array();

		// Ingredient, unit and equipment terms are resolved while sanitizing. Make
		// sure multilingual plugins perform those lookups in the recipe language,
		// rather than the language inherited by this REST request.
		$recipe_language = isset( $recipe_data['language'] ) && $recipe_data['language'] ? sanitize_key( $recipe_data['language'] ) : false;
		$previous_language = false;

		if ( $recipe_language ) {
			$previous_language = WPRM_Compatibility::switch_language_context( $recipe_language );
			WPRM_Compatibility::set_new_term_language_context( $recipe_language );
		}

		try {
			$recipe = WPRM_Recipe_Sanitizer::sanitize( $recipe_data, ! $creating, true );
		} finally {
			if ( $recipe_language ) {
				WPRM_Compatibility::clear_new_term_language_context();
				WPRM_Compatibility::restore_language_context( $previous_language );
			}
		}
		$recipe_id = $post->ID;

		// Allow recipe image to be passed as URL when no real media ID has been set yet.
		require_once( WPRM_DIR . 'includes/admin/class-wprm-import-helper.php' );
		if ( isset( $recipe_data['image_url'] ) && $recipe_data['image_url'] && ( ! isset( $recipe['image_id'] ) || ! $recipe['image_id'] ) ) {
			$attachment_id = WPRM_Import_Helper::get_or_upload_attachment( $recipe_id, $recipe_data['image_url'] );
			if ( $attachment_id ) {
				$recipe['image_id'] = $attachment_id;
			}
		}
		if ( isset( $recipe_data['pin_image_url'] ) && $recipe_data['pin_image_url'] && ! isset( $recipe['pin_image_id'] ) ) {
			$attachment_id = WPRM_Import_Helper::get_or_upload_attachment( $recipe_id, $recipe_data['pin_image_url'] );
			if ( $attachment_id ) {
				$recipe['pin_image_id'] = $attachment_id;
			}
		}

		// Save recipe data. The save lock is already held for updates, see api_lock_recipe().
		$ignore_edit_log = $creating;
		$saved = WPRM_Recipe_Saver::update_recipe( $recipe_id, $recipe, $ignore_edit_log );

		// The recipe exists, so keep the normal response and report the fields that weren't saved in it.
		if ( is_wp_error( $saved ) ) {
			self::$save_errors[ intval( $recipe_id ) ] = $saved;
		}

		if ( $creating ) {
			WPRM_Changelog::log( 'recipe_created', $recipe_id );
		}
	}

	/**
	 * Add the recipe fields that could not be saved to the REST API response.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Response $response Response object.
	 * @param WP_Post          $post     Post object.
	 */
	public static function api_add_save_errors( $response, $post ) {
		$recipe_id = intval( $post->ID );

		if ( isset( self::$save_errors[ $recipe_id ] ) && $response instanceof WP_REST_Response ) {
			$error = self::$save_errors[ $recipe_id ];
			$error_data = $error->get_error_data();
			unset( self::$save_errors[ $recipe_id ] );

			$data = $response->get_data();
			$data['recipe_save_errors'] = array(
				'code' => $error->get_error_code(),
				'message' => $error->get_error_message(),
				'fields' => is_array( $error_data ) && isset( $error_data['fields'] ) ? $error_data['fields'] : array(),
			);
			$response->set_data( $data );
		}

		return $response;
	}

	/**
	 * Add REST API options to the recipe post type arguments.
	 *
	 * @since    1.4.0
	 * @param	 	 array $args Post type arguments.
	 */
	public static function recipe_post_type_arguments( $args ) {
		$args['show_in_rest'] = true;
		$args['rest_base'] = WPRM_POST_TYPE;
		$args['rest_controller_class'] = 'WP_REST_Posts_Controller';

		return $args;
	}
}

WPRM_Api_Recipe::init();
