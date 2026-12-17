<?php
/**
 * Separate administrator page to edit the newsletter signup form.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin
 */

/**
 * Separate administrator page to edit the newsletter signup form.
 *
 * Like the Nutrition Label Layout page, this is a hidden page linked to from
 * the regular settings. It edits the same WPRM_Settings keys, saved through the
 * regular settings endpoint, so validation, translations and settings transfer
 * are unchanged.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Email_Collection_Editor {

	/**
	 * Register actions and filters.
	 *
	 * @since    20.0.0
	 */
	public static function init() {
		add_action( 'admin_menu', array( __CLASS__, 'add_submenu_page' ) );
		add_filter( 'submenu_file', array( __CLASS__, 'highlight_settings_menu' ) );
	}

	/**
	 * Add the hidden editor page.
	 *
	 * @since    20.0.0
	 */
	public static function add_submenu_page() {
		add_submenu_page( '', __( 'Newsletter Signup Form', 'wp-recipe-maker' ), __( 'Newsletter Signup Form', 'wp-recipe-maker' ), WPRM_Email_Collection::CAPABILITY, WPRM_Email_Collection::EDITOR_PAGE, array( __CLASS__, 'page_template' ) );
	}

	/**
	 * Keep the WP Recipe Maker > Settings menu item highlighted on the editor page.
	 *
	 * @since    20.0.0
	 * @param    string $submenu_file Current submenu file.
	 */
	public static function highlight_settings_menu( $submenu_file ) {
		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : false;

		if ( $screen && WPRM_Email_Collection::editor_screen_id() === $screen->id ) {
			global $parent_file;
			$parent_file = 'wprecipemaker'; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
			return 'wprm_settings';
		}

		return $submenu_file;
	}

	/**
	 * Output the editor page.
	 *
	 * @since    20.0.0
	 */
	public static function page_template() {
		if ( ! WPRM_Email_Collection::can_manage() ) {
			wp_die( esc_html__( 'Sorry, you are not allowed to access this page.', 'wp-recipe-maker' ) );
		}

		wp_localize_script( 'wprm-admin', 'wprm_email_collection_editor', self::get_data() );

		echo '<div id="wprm-email-collection-editor" class="wrap">' . esc_html__( 'Loading...', 'wp-recipe-maker' ) . '</div>';
	}

	/**
	 * Fields, saved values and defaults for the editor.
	 *
	 * Values are the stored (untranslated) settings, so saving never writes a
	 * translation back into the original wording.
	 *
	 * @since    20.0.0
	 */
	public static function get_data() {
		$structure = WPRM_Settings::get_structure();
		$group = isset( $structure['emailCollectionForm'] ) ? $structure['emailCollectionForm'] : array( 'subGroups' => array() );
		$stored = WPRM_Settings::get_settings_with_defaults();

		$sections = array();
		$settings = array();
		$defaults = array();

		foreach ( $group['subGroups'] as $sub_group ) {
			$fields = array();

			foreach ( $sub_group['settings'] as $setting ) {
				if ( ! isset( $setting['id'] ) ) {
					continue;
				}

				// Closures cannot be passed along, and are not needed in the browser.
				unset( $setting['sanitize'] );
				$fields[] = $setting;

				$settings[ $setting['id'] ] = isset( $stored[ $setting['id'] ] ) ? $stored[ $setting['id'] ] : '';
				$defaults[ $setting['id'] ] = isset( $setting['default'] ) ? $setting['default'] : '';
			}

			$sections[] = array(
				'name' => isset( $sub_group['name'] ) ? $sub_group['name'] : '',
				'description' => isset( $sub_group['description'] ) ? $sub_group['description'] : '',
				'fields' => $fields,
			);
		}

		return array(
			'sections' => $sections,
			'settings' => $settings,
			'defaults' => $defaults,
		);
	}
}

WPRM_Email_Collection_Editor::init();
