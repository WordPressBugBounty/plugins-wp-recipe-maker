<?php
/**
 * REST routes of the Settings page.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/api
 */

/**
 * REST routes of the Settings page (docs/plans/archive/20.0.0-settings-page.md, section 6.1.2).
 *
 * Every route needs manage_options, like the existing /setting route. Requests from the page
 * carry the REST nonce, so a logged-in browser without it is treated as logged out.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/api
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Api_Settings_Page {

	/**
	 * Register actions and filters.
	 *
	 * @since    20.0.0
	 */
	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'api_register_data' ) );
	}

	/**
	 * Register the routes.
	 *
	 * @since    20.0.0
	 */
	public static function api_register_data() {
		if ( ! function_exists( 'register_rest_route' ) ) {
			return;
		}

		register_rest_route( 'wp-recipe-maker/v1', '/settings-page/save', array(
			'callback' => array( __CLASS__, 'api_save' ),
			'methods' => 'POST',
			'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
		) );
		register_rest_route( 'wp-recipe-maker/v1', '/settings-page/settings', array(
			'callback' => array( __CLASS__, 'api_settings' ),
			'methods' => 'GET',
			'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
		) );
		register_rest_route( 'wp-recipe-maker/v1', '/settings-page/preferences', array(
			'callback' => array( __CLASS__, 'api_preferences' ),
			'methods' => 'POST',
			'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
		) );
		register_rest_route( 'wp-recipe-maker/v1', '/settings-page/starting-point-locks', array(
			'callback' => array( __CLASS__, 'api_starting_point_locks' ),
			'methods' => 'GET',
			'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
		) );
		register_rest_route( 'wp-recipe-maker/v1', '/settings-page/history', array(
			'callback' => array( __CLASS__, 'api_history' ),
			'methods' => 'GET',
			'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
		) );
		register_rest_route( 'wp-recipe-maker/v1', '/settings-page/import-preview', array(
			'callback' => array( __CLASS__, 'api_import_preview' ),
			'methods' => 'POST',
			'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
		) );
		register_rest_route( 'wp-recipe-maker/v1', '/settings-page/proof', array(
			'callback' => array( __CLASS__, 'api_proof' ),
			'methods' => 'POST',
			'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
		) );
		register_rest_route( 'wp-recipe-maker/v1', '/settings-page/recipes', array(
			'callback' => array( __CLASS__, 'api_recipes' ),
			'methods' => 'GET',
			'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
		) );
		register_rest_route( 'wp-recipe-maker/v1', '/settings-page/refresh-permalinks', array(
			'callback' => array( __CLASS__, 'api_refresh_permalinks' ),
			'methods' => 'POST',
			'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
		) );
		register_rest_route( 'wp-recipe-maker/v1', '/settings-page/checks-dismissed', array(
			'callback' => array( __CLASS__, 'api_checks_dismissed' ),
			'methods' => 'POST',
			'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
			'args' => array(
				'id' => array(
					'type' => 'string',
					'required' => true,
					'sanitize_callback' => 'sanitize_key',
				),
				'dismissed' => array(
					'type' => 'boolean',
					'required' => true,
				),
			),
		) );
	}

	/**
	 * Only administrators that can change the settings.
	 *
	 * @since    20.0.0
	 */
	public static function api_required_permissions() {
		return current_user_can( WPRM_Settings_Page::CAPABILITY );
	}

	/**
	 * Save the changed settings.
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_save( $request ) {
		$changes = $request->get_param( 'changes' );
		$base = $request->get_param( 'base' );
		$resolve = $request->get_param( 'resolve' );
		$source = sanitize_key( (string) $request->get_param( 'source' ) );
		$label = sanitize_text_field( (string) $request->get_param( 'label' ) );

		if ( ! is_array( $changes ) ) {
			return new WP_Error( 'wprm_settings_changes', __( 'Nothing to save.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
		}

		$result = WPRM_Settings_Save::save( $changes, $base, $resolve, $source, $label );

		if ( is_wp_error( $result ) ) {
			return $result;
		}

		return self::save_response( $result );
	}

	/**
	 * The answer to a save: what was written, refused and skipped, the settings as stored now,
	 * the History entry of the save and the last entries for Overview.
	 *
	 * @since    20.0.0
	 * @param    array $result From WPRM_Settings_Save::save().
	 */
	private static function save_response( $result ) {
		$result['history'] = WPRM_Settings_History::get_entries( 5 );
		$result['facts'] = WPRM_Settings_Page::get_facts();
		$response = rest_ensure_response( $result );
		$response->header( 'Cache-Control', 'no-store, private' );
		return $response;
	}

	/**
	 * The settings as stored now, for the page after a save it does not know the outcome of.
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_settings( $request ) {
		$response = rest_ensure_response( array(
			'settings' => WPRM_Settings_Save::get_page_settings(),
			'history' => WPRM_Settings_History::get_entries( 5 ),
			'facts' => WPRM_Settings_Page::get_facts(),
		) );
		$response->header( 'Cache-Control', 'no-store, private' );
		return $response;
	}

	/**
	 * Store the current user's view preferences of the page.
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_preferences( $request ) {
		$preferences = WPRM_Settings_Page::save_preferences( $request->get_param( 'preferences' ) );
		return rest_ensure_response( array( 'preferences' => $preferences ) );
	}

	/**
	 * What the starting points must not change on this site, asked when a box shows.
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_starting_point_locks( $request ) {
		$response = rest_ensure_response( array( 'locks' => (object) WPRM_Settings_Page::get_starting_point_locks() ) );
		$response->header( 'Cache-Control', 'no-store, private' );
		return $response;
	}

	/**
	 * Get the saved History.
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_history( $request ) {
		return rest_ensure_response( array(
			'entries' => WPRM_Settings_History::get_entries(),
		) );
	}

	/**
	 * What importing a settings file would change.
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_import_preview( $request ) {
		$settings = $request->get_param( 'settings' );

		if ( ! is_array( $settings ) ) {
			return new WP_Error( 'wprm_settings_import_format', __( 'This is not a WP Recipe Maker settings file.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
		}

		return rest_ensure_response( WPRM_Settings_Save::import_preview( $settings ) );
	}

	/**
	 * The print page of a recipe with unsaved settings.
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_proof( $request ) {
		$recipe_id = absint( $request->get_param( 'recipe' ) );
		$changes = $request->get_param( 'changes' );

		$html = WPRM_Settings_Proof::render( $recipe_id, is_array( $changes ) ? $changes : array() );

		if ( is_wp_error( $html ) ) {
			return $html;
		}

		$response = rest_ensure_response( array( 'html' => $html ) );
		$response->header( 'Cache-Control', 'no-store, private' );
		return $response;
	}

	/**
	 * Recipes to pick for the print proof.
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_recipes( $request ) {
		$search = sanitize_text_field( (string) $request->get_param( 'search' ) );
		return rest_ensure_response( array(
			'recipes' => self::get_recipes( $search ),
		) );
	}

	/**
	 * Build the rewrite rules again after a save changed a setting they depend on (the saved
	 * notice's "Refresh permalinks now"). Runs only when the admin presses the button.
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_refresh_permalinks( $request ) {
		if ( ! WPRM_Settings_Follow_Up::refresh_permalinks() ) {
			return new WP_Error( 'wprm_permalinks_not_refreshed', __( 'The permalinks could not be refreshed.', 'wp-recipe-maker' ), array( 'status' => 500 ) );
		}

		$response = rest_ensure_response( array( 'refreshed' => true ) );
		$response->header( 'Cache-Control', 'no-store, private' );
		return $response;
	}

	/**
	 * Dismiss a "Worth a look" check on this site, or bring it back.
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_checks_dismissed( $request ) {
		// The checks run once for this request: to know the id, and for the answer.
		$items = WPRM_Settings_Checks::get_facts()['items'];
		$result = WPRM_Settings_Checks::set_dismissed( $request->get_param( 'id' ), (bool) $request->get_param( 'dismissed' ), $items );
		if ( 'unknown' === $result ) {
			return new WP_Error( 'wprm_unknown_check', __( 'This check is not known.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
		}
		if ( 'ok' !== $result ) {
			return new WP_Error( 'wprm_check_not_saved', __( 'This could not be saved.', 'wp-recipe-maker' ), array( 'status' => 500 ) );
		}

		$response = rest_ensure_response( array( 'checks' => WPRM_Settings_Checks::get_facts( $items ) ) );
		$response->header( 'Cache-Control', 'no-store, private' );
		return $response;
	}

	/**
	 * Recent recipes, or the ones matching a search.
	 *
	 * @since    20.0.0
	 * @param    string $search Words to look for in the name.
	 * @param    int    $limit  Number of recipes.
	 * @return   array [ { id, name, print_url } ]
	 */
	public static function get_recipes( $search = '', $limit = 20 ) {
		$args = array(
			'post_type' => WPRM_POST_TYPE,
			'post_status' => array( 'publish', 'future', 'draft', 'private' ),
			'posts_per_page' => $limit,
			'orderby' => 'date',
			'order' => 'DESC',
			'no_found_rows' => true,
			'fields' => 'ids',
		);
		if ( '' !== $search ) {
			$args['s'] = $search;
		}

		$recipes = array();
		foreach ( get_posts( $args ) as $id ) {
			if ( ! current_user_can( 'edit_post', $id ) ) {
				continue;
			}
			$recipe = WPRM_Recipe_Manager::get_recipe( $id );
			$recipes[] = array(
				'id' => (int) $id,
				'name' => wp_strip_all_tags( get_the_title( $id ) ),
				'print_url' => $recipe ? esc_url_raw( $recipe->print_url() ) : '',
			);
		}
		return $recipes;
	}
}

WPRM_Api_Settings_Page::init();
