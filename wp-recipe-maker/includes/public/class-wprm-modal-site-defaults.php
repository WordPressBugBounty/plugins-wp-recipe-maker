<?php
/**
 * Site-wide starting choices for the recipe modal.
 *
 * @since 20.0.0
 * @package WP_Recipe_Maker
 */
class WPRM_Modal_Site_Defaults {
	const OPTION = 'wprm_modal_site_defaults';
	const RESET_ACTION = 'wprm_modal_reset_site_defaults';

	/** Register the Settings reset action. */
	public static function init() {
		add_action( 'admin_post_' . self::RESET_ACTION, array( __CLASS__, 'handle_reset' ) );
	}

	/**
	 * The stored default. Sites that ran a 20.0.0 development build can have one that was
	 * worked out from their recipes: every site starts with everything on now, so that one
	 * is dropped.
	 *
	 * @return array|null Null when unset.
	 */
	private static function stored() {
		$stored = get_option( self::OPTION, null );

		if ( is_array( $stored ) && isset( $stored['source'] ) && 'migration' === $stored['source'] ) {
			delete_option( self::OPTION );
			return null;
		}

		return $stored;
	}

	/** @return bool Whether a site default is set, including an explicitly empty default. */
	public static function exists() {
		return null !== self::stored();
	}

	/** @return array Sanitized site defaults; empty maps, modified 0 and source null when unset. */
	public static function get() {
		$stored = self::stored();
		$maps = self::sanitize( $stored );
		$maps['modified'] = is_array( $stored ) && isset( $stored['modified'] ) ? max( 0, intval( $stored['modified'] ) ) : 0;
		$maps['source'] = null === $stored ? null : 'user';
		return $maps;
	}

	/**
	 * Reuse preferences map limits, ids, enums and booleans; ignore all other keys.
	 *
	 * @param mixed $defaults Untrusted defaults.
	 * @return array
	 */
	public static function sanitize( $defaults ) {
		$preferences = WPRM_Modal_Preferences::sanitize( $defaults );
		return array_intersect_key( $preferences, array_flip( array( 'sections', 'tools', 'fields' ) ) );
	}

	/**
	 * Store defaults with server-owned provenance and timestamp.
	 *
	 * @param mixed $defaults Defaults to sanitize.
	 * @return array|WP_Error Stored defaults, or an error if storing failed.
	 */
	public static function save( $defaults ) {
		$sanitized = self::sanitize( $defaults );
		$sanitized['modified'] = time();
		$sanitized['source'] = 'user';
		update_option( self::OPTION, $sanitized, false );
		if ( $sanitized !== self::get() ) {
			return new WP_Error( 'wprm_modal_site_defaults_not_saved', __( 'The recipe modal site default could not be saved.', 'wp-recipe-maker' ), array( 'status' => 500 ) );
		}
		return $sanitized;
	}

	/** @return array|WP_Error Empty defaults. */
	public static function clear() {
		delete_option( self::OPTION );
		if ( self::exists() ) {
			return new WP_Error( 'wprm_modal_site_defaults_not_cleared', __( 'The recipe modal site default could not be reset.', 'wp-recipe-maker' ), array( 'status' => 500 ) );
		}
		return self::get();
	}

	/**
	 * Validate a Settings reset before making any change. REST uses its own nonce and capability check.
	 *
	 * @param string $nonce Nonce for RESET_ACTION.
	 * @return array|WP_Error
	 */
	public static function reset_with_nonce( $nonce ) {
		if ( ! current_user_can( 'manage_options' ) || ! is_string( $nonce ) || ! wp_verify_nonce( $nonce, self::RESET_ACTION ) ) {
			return new WP_Error( 'wprm_modal_site_defaults_forbidden', __( 'You are not allowed to reset the recipe modal site default.', 'wp-recipe-maker' ), array( 'status' => 403 ) );
		}
		return self::clear();
	}

	/** Handle a protected Settings reset, then reload the Recipe Modal settings. */
	public static function handle_reset() {
		$result = self::reset_with_nonce( isset( $_GET['_wpnonce'] ) && is_string( $_GET['_wpnonce'] ) ? sanitize_text_field( wp_unslash( $_GET['_wpnonce'] ) ) : '' );
		if ( is_wp_error( $result ) ) {
			wp_die( esc_html( $result->get_error_message() ), '', array( 'response' => $result->get_error_data()['status'] ) );
		}
		wp_safe_redirect( WPRM_Settings_Page::get_url( 'recipe_modal_site_defaults' ) );
		exit;
	}

	/** @return array Existing settings information/button shape; no new settings field type. */
	public static function setting() {
		$defaults = self::get();
		$description = __( 'No site default is set. The recipe modal uses its built-in starting choices.', 'wp-recipe-maker' );
		if ( self::exists() ) {
			$description = __( 'A site default is set, saved by an administrator in Editor preferences.', 'wp-recipe-maker' );
		}
		$setting = array(
			'id' => 'recipe_modal_site_defaults',
			'type' => 'information',
			'name' => __( 'Recipe Modal Site Default', 'wp-recipe-maker' ),
			'description' => $description,
		);
		if ( self::exists() && current_user_can( 'manage_options' ) ) {
			$setting['type'] = 'button';
			$setting['button'] = __( 'Reset site default', 'wp-recipe-maker' );
			// This URL is JSON data for the existing button's window.location, not an HTML href.
			$setting['link'] = add_query_arg( '_wpnonce', wp_create_nonce( self::RESET_ACTION ), admin_url( 'admin-post.php?action=' . self::RESET_ACTION ) );
		}
		return $setting;
	}
}
WPRM_Modal_Site_Defaults::init();
