<?php
/**
 * Responsible for handling the health check tool.
 *
 * @link       https://bootstrapped.ventures
 * @since      8.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin
 */

/**
 * Responsible for handling the health check tool.
 *
 * @since      8.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Tools_Health_Check {

	/**
	 * Register actions and filters.
	 *
	 * @since	8.0.0
	 */
	public static function init() {
		add_action( 'admin_menu', array( __CLASS__, 'add_submenu_page' ), 20 );
		add_action( 'wp_ajax_wprm_health_check', array( __CLASS__, 'ajax_health_check' ) );
	}

	/**
	 * Add the tools submenu to the WPRM menu.
	 *
	 * @since	8.0.0
	 */
	public static function add_submenu_page() {
		add_submenu_page( '', __( 'Health Check', 'wp-recipe-maker' ), __( 'Health Check', 'wp-recipe-maker' ), WPRM_Settings::get( 'features_tools_access' ), 'wprm_health_check', array( __CLASS__, 'health_check' ) );
	}

	/**
	 * Get the template for the health check page.
	 *
	 * @since    8.0.0
	 */
	public static function health_check() {
		// Post types to search during health check, filterable.
		$post_types = apply_filters( 'wprm_health_check_post_types', array( 'post', 'page', WPRM_POST_TYPE ) );

		$args = array(
			'post_type' => $post_types,
			'post_status' => array( 'publish', 'future', 'draft', 'private' ),
			'posts_per_page' => -1,
			'fields' => 'ids',
		);

		$posts = get_posts( $args );

		// Starting health check.
		WPRM_Health_Check::start();

		// Only when debugging.
		if ( WPRM_Tools_Manager::$debugging ) {
			$result = self::run_health_check( $posts ); // Input var okay.
			WPRM_Debug::log( $result );
			die();
		}

		// Handle via AJAX.
		wp_localize_script( 'wprm-admin', 'wprm_tools', array(
			'action' => 'health_check',
			'posts' => $posts,
			'args' => array(),
		));

		require_once( WPRM_DIR . 'templates/admin/menu/tools/health-check.php' );
	}

	/**
	 * Run health check through AJAX.
	 *
	 * @since	8.0.0
	 */
	public static function ajax_health_check() {
		if ( check_ajax_referer( 'wprm', 'security', false ) ) {
			if ( current_user_can( WPRM_Settings::get( 'features_tools_access' ) ) ) {
				$posts = isset( $_POST['posts'] ) ? json_decode( wp_unslash( $_POST['posts'] ) ) : array(); // Input var okay.

				$posts_left = array();
				$posts_processed = array();

				if ( count( $posts ) > 0 ) {
					$posts_left = $posts;
					$posts_processed = array_map( 'intval', array_splice( $posts_left, 0, 10 ) );

					$result = self::run_health_check( $posts_processed );

					if ( is_wp_error( $result ) ) {
						wp_send_json_error( array(
							'message' => $result->get_error_message(),
							// Without a run, trying these posts again can't complete it.
							'restart' => ! WPRM_Health_Check::is_running(),
						) );
					}
				}
				
				// Indicate health check was finished.
				if ( ! $posts_left ) {
					$stopped = WPRM_Health_Check::stop();

					if ( is_wp_error( $stopped ) ) {
						$error_data = $stopped->get_error_data();

						wp_send_json_error( array(
							'message' => $stopped->get_error_message(),
							'restart' => is_array( $error_data ) && ! empty( $error_data['restart'] ),
							// Every post was checked and kept: trying again only needs to save the results.
							'posts_left' => array(),
						) );
					}
				}

				wp_send_json_success( array(
					'posts_processed' => $posts_processed,
					'posts_left' => $posts_left,
				) );
			}
		}

		wp_die();
	}

	/**
	 * Run health check on posts.
	 *
	 * @since	8.0.0
	 * @param	array $posts IDs of posts to run the health check on.
	 */
	public static function run_health_check( $posts ) {
		foreach ( $posts as $post_id ) {
			WPRM_Health_Check::check( $post_id );
		}

		// One small part per request. Not kept: stop here instead of losing these posts.
		if ( ! WPRM_Health_Check::flush() ) {
			if ( WPRM_Health_Check::is_running() ) {
				return new WP_Error( 'wprm_health_check_part_failed', __( 'The health check could not keep the results of some posts.', 'wp-recipe-maker' ) );
			}

			return new WP_Error( 'wprm_health_check_incomplete', __( 'The health check could not keep the results of all posts. Please run it again.', 'wp-recipe-maker' ) );
		}

		return true;
	}
}

WPRM_Tools_Health_Check::init();
