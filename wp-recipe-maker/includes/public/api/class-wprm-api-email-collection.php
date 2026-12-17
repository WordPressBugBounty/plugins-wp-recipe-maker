<?php
/**
 * Public REST endpoints for the email signup prompt.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/api
 */

/**
 * Public REST endpoints for the email signup prompt.
 *
 * GET  wp-recipe-maker/v1/email-collection/form    Form wording, appearance and eligibility.
 * POST wp-recipe-maker/v1/email-collection/signup  Save a signup request.
 * POST wp-recipe-maker/v1/email-collection/email-recipe  Email a recipe to the reader ("Email me this recipe").
 *
 * Responses never reveal whether an address was already present or
 * suppressed. Only the email-recipe route sends an email, to the address
 * entered, with the recipe; nothing else is transmitted off-site.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/api
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Api_Email_Collection {

	const MAX_BODY_BYTES = 4096;

	/**
	 * Register actions and filters.
	 *
	 * @since    20.0.0
	 */
	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'api_register_data' ) );
	}

	/**
	 * Register data for the REST API.
	 *
	 * @since    20.0.0
	 */
	public static function api_register_data() {
		if ( function_exists( 'register_rest_field' ) ) {
			register_rest_route( 'wp-recipe-maker/v1', '/email-collection/form', array(
				'callback' => array( __CLASS__, 'api_get_form' ),
				'methods' => 'GET',
				'permission_callback' => '__return_true',
			) );
			register_rest_route( 'wp-recipe-maker/v1', '/email-collection/signup', array(
				'callback' => array( __CLASS__, 'api_signup' ),
				'methods' => 'POST',
				'permission_callback' => '__return_true',
			) );
			register_rest_route( 'wp-recipe-maker/v1', '/email-collection/email-recipe', array(
				'callback' => array( __CLASS__, 'api_email_recipe' ),
				'methods' => 'POST',
				'permission_callback' => '__return_true',
			) );
		}
	}

	/**
	 * Mark a response as private and uncacheable.
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Response $response Response.
	 */
	private static function no_store( $response ) {
		$response->header( 'Cache-Control', 'no-store, no-cache, must-revalidate, private' );
		$response->header( 'X-Robots-Tag', 'noindex' );
		return $response;
	}

	/**
	 * Convert a feature error to an uncacheable response.
	 *
	 * @since    20.0.0
	 * @param    WP_Error $error Error.
	 */
	private static function error_response( $error ) {
		$response = rest_convert_error_to_response( $error );
		$data = $error->get_error_data();

		if ( is_array( $data ) && isset( $data['retry_after'] ) ) {
			$response->header( 'Retry-After', (string) intval( $data['retry_after'] ) );
		}

		return self::no_store( $response );
	}

	/**
	 * Read an optional positive integer parameter.
	 *
	 * @since    20.0.0
	 * @param    mixed $value Value.
	 * @return   int|false Integer, 0 when empty, or false when invalid.
	 */
	private static function integer_param( $value ) {
		if ( null === $value || '' === $value ) {
			return 0;
		}
		if ( is_int( $value ) && $value >= 0 ) {
			return $value;
		}
		if ( is_string( $value ) && ctype_digit( $value ) && strlen( $value ) <= 19 ) {
			return intval( $value );
		}
		return false;
	}

	/**
	 * Get the current form of a place and, optionally, whether the request would be eligible.
	 *
	 * Query: placement (optional, default before_print), recipe_id (optional),
	 * post_id (optional). For a place that names a recipe, eligible is null
	 * without recipe_id. For a place without a recipe (Recipe Collections),
	 * eligible is decided by the page alone.
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_get_form( $request ) {
		$recipe_id = self::integer_param( $request->get_param( 'recipe_id' ) );
		$post_id = self::integer_param( $request->get_param( 'post_id' ) );
		$placement = $request->get_param( 'placement' );
		$placement = null === $placement || '' === $placement ? WPRM_Email_Collection::PLACEMENT : $placement;
		$place = WPRM_Email_Collection::get_place( $placement );

		if ( false === $recipe_id || false === $post_id || ! $place ) {
			return self::error_response( WPRM_Email_Collection::error( 'invalid_request' ) );
		}

		// Describes the wording only. The page that showed the form issued its revision;
		// this request may run in another translation context and must not retire it.
		$form = WPRM_Email_Collection::get_public_form( $placement, false );
		$eligible = $form ? null : false;

		if ( $form && ! $place['recipe'] ) {
			$eligible = ! is_wp_error( WPRM_Email_Collection::resolve_page_source( $recipe_id, $post_id ) );
		} elseif ( $form && $recipe_id ) {
			$eligible = ! is_wp_error( WPRM_Email_Collection::resolve_source( $recipe_id, $post_id ) );
		}

		return self::no_store( rest_ensure_response( array(
			'enabled' => (bool) $form,
			'eligible' => $eligible,
			'form' => $form ? $form : null,
		) ) );
	}

	/**
	 * Save a signup request.
	 *
	 * JSON or form body: email, revision, recipe_id, post_id (optional),
	 * placement, submission_id (optional), website (honeypot, must be empty).
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_signup( $request ) {
		if ( strlen( (string) $request->get_body() ) > self::MAX_BODY_BYTES ) {
			return self::error_response( WPRM_Email_Collection::error( 'invalid_request' ) );
		}

		$input = self::parse_signup_body( $request );
		if ( is_wp_error( $input ) ) {
			return self::error_response( $input );
		}

		$result = WPRM_Email_Collection::submit_signup( $input );

		if ( is_wp_error( $result ) ) {
			if ( 'wprm_email_collection_revision_expired' === $result->get_error_code() ) {
				// The reader must see the current wording before trying again. Its stored row
				// is checked, so the form sent back is never the revision just refused.
				$form = WPRM_Email_Collection::get_public_form( $input['placement'], true, true );
				$result->add_data( array(
					'status' => 409,
					'form' => $form ? $form : null,
				) );
			}

			return self::error_response( $result );
		}

		return self::no_store( rest_ensure_response( array( 'status' => 'received' ) ) );
	}

	/**
	 * Email a recipe to the address the reader entered, and optionally save a signup request.
	 *
	 * JSON or form body: email, revision (needed with subscribe), recipe_id,
	 * post_id (optional), subscribe (boolean), submission_id (optional),
	 * website (honeypot, must be empty). The answer is the same whether the
	 * recipe was sent, the address is excluded or the honeypot was filled.
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_email_recipe( $request ) {
		if ( strlen( (string) $request->get_body() ) > self::MAX_BODY_BYTES ) {
			return self::error_response( WPRM_Email_Collection::error( 'invalid_request' ) );
		}

		$input = self::parse_email_recipe_body( $request );
		if ( is_wp_error( $input ) ) {
			return self::error_response( $input );
		}

		$result = WPRM_Email_Collection_Recipe_Email::submit( $input );

		if ( is_wp_error( $result ) ) {
			if ( 'wprm_email_collection_revision_expired' === $result->get_error_code() ) {
				// Like a signup: the reader sees the current wording before trying again.
				$form = WPRM_Email_Collection::get_public_form( WPRM_Email_Collection_Recipe_Email::PLACEMENT, true, true );
				$result->add_data( array(
					'status' => 409,
					'form' => $form ? $form : null,
				) );
			}

			return self::error_response( $result );
		}

		return self::no_store( rest_ensure_response( array( 'status' => 'sent' ) ) );
	}

	/**
	 * Validate the shape of an email-recipe body. Unknown fields are rejected.
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 * @return   array|WP_Error Input, or error.
	 */
	public static function parse_email_recipe_body( $request ) {
		$params = $request->get_json_params();
		if ( ! is_array( $params ) ) {
			$params = $request->get_body_params();
		}
		if ( ! is_array( $params ) || ! $params ) {
			return WPRM_Email_Collection::error( 'invalid_request' );
		}

		$allowed = array( 'email', 'revision', 'recipe_id', 'post_id', 'subscribe', 'submission_id', 'website' );
		if ( array_diff( array_keys( $params ), $allowed ) ) {
			return WPRM_Email_Collection::error( 'invalid_request' );
		}

		$input = array();
		foreach ( array( 'email' => 320, 'revision' => 64, 'submission_id' => 64, 'website' => 200 ) as $key => $max ) {
			$value = array_key_exists( $key, $params ) ? $params[ $key ] : '';
			if ( ! is_string( $value ) || strlen( $value ) > $max ) {
				return WPRM_Email_Collection::error( 'invalid_request' );
			}
			$input[ $key ] = $value;
		}

		// A boolean; form bodies send "1" or "0".
		$subscribe = array_key_exists( 'subscribe', $params ) ? $params['subscribe'] : false;
		if ( ! is_bool( $subscribe ) && ! in_array( $subscribe, array( '0', '1' ), true ) ) {
			return WPRM_Email_Collection::error( 'invalid_request' );
		}
		$input['subscribe'] = true === $subscribe || '1' === $subscribe;

		$recipe_id = self::integer_param( isset( $params['recipe_id'] ) ? $params['recipe_id'] : null );
		$post_id = self::integer_param( isset( $params['post_id'] ) ? $params['post_id'] : null );
		if ( false === $recipe_id || false === $post_id || 0 === $recipe_id ) {
			return WPRM_Email_Collection::error( 'invalid_request' );
		}

		$input['recipe_id'] = $recipe_id;
		$input['post_id'] = $post_id;

		return $input;
	}

	/**
	 * Validate the shape of a signup body. Unknown fields are rejected.
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 * @return   array|WP_Error Input, or error.
	 */
	public static function parse_signup_body( $request ) {
		$params = $request->get_json_params();
		if ( ! is_array( $params ) ) {
			$params = $request->get_body_params();
		}
		if ( ! is_array( $params ) || ! $params ) {
			return WPRM_Email_Collection::error( 'invalid_request' );
		}

		$allowed = array( 'email', 'revision', 'recipe_id', 'post_id', 'placement', 'submission_id', 'website' );
		if ( array_diff( array_keys( $params ), $allowed ) ) {
			return WPRM_Email_Collection::error( 'invalid_request' );
		}

		$strings = array(
			'email' => 320,
			'revision' => 64,
			'placement' => 32,
			'submission_id' => 64,
			'website' => 200,
		);
		$input = array();
		foreach ( $strings as $key => $max ) {
			$value = array_key_exists( $key, $params ) ? $params[ $key ] : '';
			if ( ! is_string( $value ) || strlen( $value ) > $max ) {
				return WPRM_Email_Collection::error( 'invalid_request' );
			}
			$input[ $key ] = $value;
		}

		// A recipe is required by places that name one (checked with the place);
		// a Recipe Collections print sends none.
		$recipe_id = self::integer_param( isset( $params['recipe_id'] ) ? $params['recipe_id'] : null );
		$post_id = self::integer_param( isset( $params['post_id'] ) ? $params['post_id'] : null );
		if ( false === $recipe_id || false === $post_id ) {
			return WPRM_Email_Collection::error( 'invalid_request' );
		}

		$input['recipe_id'] = $recipe_id;
		$input['post_id'] = $post_id;

		return $input;
	}
}

WPRM_Api_Email_Collection::init();
