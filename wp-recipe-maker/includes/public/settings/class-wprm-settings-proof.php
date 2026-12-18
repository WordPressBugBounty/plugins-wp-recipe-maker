<?php
/**
 * The print page proof of the Settings page.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/settings
 */

/**
 * Renders the print page of a recipe with unsaved settings (docs/plans/archive/20.0.0-settings-page.md,
 * section 3.10), for the REST request of one administrator only. The page is returned as HTML
 * and shown from an iframe's srcdoc: it never gets a public address that a page cache could
 * keep, and nothing is written.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/settings
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Settings_Proof {

	/**
	 * Settings to use for this request instead of the stored ones.
	 *
	 * @var array
	 */
	private static $override = array();

	/**
	 * Use the override on top of the stored settings.
	 *
	 * @since    20.0.0
	 * @param    array $settings Stored settings.
	 * @return   array
	 */
	public static function filter_settings( $settings ) {
		return array_merge( is_array( $settings ) ? $settings : array(), self::$override );
	}

	/**
	 * Forget the settings WPRM_Settings loaded, so the next read applies the filter again.
	 *
	 * @since    20.0.0
	 */
	private static function reload_settings() {
		if ( method_exists( 'WPRM_Settings', 'reset_cache' ) ) {
			WPRM_Settings::reset_cache();
			return;
		}

		$property = new ReflectionProperty( 'WPRM_Settings', 'settings' );
		$property->setAccessible( true );
		$property->setValue( null, array() );
	}

	/**
	 * Groups whose settings shape the print page.
	 */
	const GROUPS = array( 'recipePrint', 'pdfDownload' );

	/**
	 * Settings from other groups that shape the print page.
	 */
	const EXTRA_IDS = array( 'features_custom_style', 'print_css', 'pdf_download_css' );

	/**
	 * Setting ids the proof takes unsaved values of: the Print Version and PDF Download settings
	 * and the print CSS of Custom Style. Anything else a request sends is ignored.
	 *
	 * @since    20.0.0
	 * @return   array
	 */
	public static function get_allowed_ids() {
		$ids = self::EXTRA_IDS;

		foreach ( WPRM_Settings::get_structure() as $group ) {
			if ( ! isset( $group['id'] ) || ! in_array( $group['id'], self::GROUPS, true ) ) {
				continue;
			}
			$settings = isset( $group['settings'] ) ? $group['settings'] : array();
			foreach ( isset( $group['subGroups'] ) ? $group['subGroups'] : array() as $sub_group ) {
				if ( isset( $sub_group['settings'] ) ) {
					$settings = array_merge( $settings, $sub_group['settings'] );
				}
			}
			foreach ( $settings as $setting ) {
				if ( ! empty( $setting['id'] ) ) {
					$ids[] = $setting['id'];
				}
			}
		}

		return array_values( array_unique( $ids ) );
	}

	/**
	 * Render the print page of a recipe.
	 *
	 * @since    20.0.0
	 * @param    int   $recipe_id Recipe id.
	 * @param    array $changes   Unsaved settings, id => value.
	 * @return   string|WP_Error HTML of the whole page.
	 */
	public static function render( $recipe_id, $changes = array() ) {
		$recipe_id = absint( $recipe_id );
		$recipe = $recipe_id ? WPRM_Recipe_Manager::get_recipe( $recipe_id ) : false;

		if ( ! $recipe ) {
			return new WP_Error( 'wprm_settings_proof_recipe', __( 'This recipe could not be found.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
		}

		if ( ! current_user_can( 'edit_post', $recipe_id ) ) {
			return new WP_Error( 'wprm_settings_proof_access', __( 'You cannot see this recipe.', 'wp-recipe-maker' ), array( 'status' => 403 ) );
		}

		// Only what printing reads, never a key.
		$changes = is_array( $changes ) ? array_intersect_key( $changes, array_flip( self::get_allowed_ids() ) ) : array();
		$changes = array_diff_key( $changes, array_flip( WPRM_Settings_Secrets::get_ids() ) );

		// Sanitized like a save, without registering WPML strings.
		self::$override = WPRM_Settings_Save::sanitize_quietly( $changes );

		add_filter( 'wprm_settings', array( __CLASS__, 'filter_settings' ), PHP_INT_MAX );
		self::reload_settings();

		try {
			if ( class_exists( 'WPRM_Context' ) ) {
				WPRM_Context::set( 'print' );
			}

			ob_start();
			$output = apply_filters( 'wprm_print_output', array(
				'type' => false,
				'assets' => array(),
				'recipe_ids' => array(),
			), array( 'recipe', (string) $recipe_id ) );
			ob_end_clean();

			if ( ! $output || empty( $output['type'] ) ) {
				return new WP_Error( 'wprm_settings_proof_output', __( 'The print page could not be made for this recipe.', 'wp-recipe-maker' ), array( 'status' => 500 ) );
			}

			$print_file = apply_filters( 'wprm_print_output_template_file', apply_filters( 'wprm_print_file', WPRM_DIR . 'templates/public/print.php' ), $output, array( 'recipe', (string) $recipe_id ) );

			ob_start();
			require $print_file;
			$html = ob_get_clean();
		} finally {
			remove_filter( 'wprm_settings', array( __CLASS__, 'filter_settings' ), PHP_INT_MAX );
			self::$override = array();
			self::reload_settings();
		}

		// Links inside the proof must not navigate the frame away.
		$html = str_replace( '<head>', '<head><base target="_blank">', $html );

		return $html;
	}
}
