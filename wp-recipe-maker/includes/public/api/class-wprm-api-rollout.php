<?php
/**
 * REST routes of what's new and of going back to 10.9.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/api
 */

/**
 * Routes under wp-recipe-maker/v1/rollout/ (docs/plans/archive/20.0.0-rollout.md). WordPress checks the
 * REST nonce of a logged-in request; each route checks its capability.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/api
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Api_Rollout {

	/**
	 * Register actions and filters.
	 *
	 * @since 20.0.0
	 */
	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'register' ) );
	}

	/**
	 * Register the routes.
	 *
	 * @since 20.0.0
	 */
	public static function register() {
		$namespace = 'wp-recipe-maker/v1';

		// The editor line or the Home strip was closed or followed: for the person themselves.
		register_rest_route( $namespace, '/rollout/seen', array(
			'methods' => 'POST',
			'callback' => array( __CLASS__, 'seen' ),
			'permission_callback' => function() {
				return is_user_logged_in();
			},
			'args' => array(
				'id' => array(
					'type' => 'string',
					'required' => true,
				),
			),
		) );

		register_rest_route( $namespace, '/rollout/go-back', array(
			array(
				'methods' => 'GET',
				'callback' => array( __CLASS__, 'go_back_plan' ),
				'permission_callback' => array( __CLASS__, 'can_update_plugins' ),
			),
			array(
				'methods' => 'POST',
				'callback' => array( __CLASS__, 'go_back' ),
				'permission_callback' => array( __CLASS__, 'can_update_plugins' ),
				'args' => array(
					'reason' => array(
						'type' => 'string',
						'default' => '',
					),
					'text' => array(
						'type' => 'string',
						'default' => '',
					),
					// "You may contact me about this": without it, an address is never passed on.
					'contact' => array(
						'type' => 'boolean',
						'default' => false,
					),
					'email' => array(
						'type' => 'string',
						'default' => '',
					),
				),
			),
		) );
	}

	/**
	 * Only people who may update plugins.
	 *
	 * @since 20.0.0
	 * @return bool
	 */
	public static function can_update_plugins() {
		return current_user_can( 'update_plugins' );
	}

	/**
	 * Record what the person saw.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function seen( $request ) {
		$state = WPRM_Whats_New::mark_seen( (string) $request->get_param( 'id' ) );
		if ( is_wp_error( $state ) ) {
			return $state;
		}
		return rest_ensure_response( array( 'seen' => isset( $state['seen'] ) ? $state['seen'] : array() ) );
	}

	/**
	 * What going back would do.
	 *
	 * @since 20.0.0
	 * @return WP_REST_Response
	 */
	public static function go_back_plan() {
		$plan = WPRM_Go_Back::plan();
		$plan['reasons'] = array();
		foreach ( WPRM_Go_Back::reasons() as $key => $label ) {
			$plan['reasons'][] = array( 'key' => $key, 'label' => $label );
		}
		return rest_ensure_response( $plan );
	}

	/**
	 * Go back. After Free's files are replaced the answer is sent and the request stops: the
	 * plugin's own code is no longer the code on disk. What went wrong is an answer too, with
	 * done false, so the window can show the message and the site's state.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function go_back( $request ) {
		$email = true === rest_sanitize_boolean( $request->get_param( 'contact' ) ) ? (string) $request->get_param( 'email' ) : '';
		$result = WPRM_Go_Back::run( (string) $request->get_param( 'reason' ), (string) $request->get_param( 'text' ), $email );
		if ( is_wp_error( $result ) ) {
			// The window says what went wrong and what state the site is in: an answer, not a failed request.
			$data = $result->get_error_data();
			return rest_ensure_response( array(
				'done' => false,
				'error' => array(
					'code' => $result->get_error_code(),
					'message' => $result->get_error_message(),
					'actions' => is_array( $data ) && isset( $data['actions'] ) ? $data['actions'] : array(),
				),
			) );
		}
		if ( apply_filters( 'wprm_go_back_stop_after_answer', true ) ) {
			wp_send_json( $result, 200 );
		}
		return rest_ensure_response( $result );
	}
}

WPRM_Api_Rollout::init();
