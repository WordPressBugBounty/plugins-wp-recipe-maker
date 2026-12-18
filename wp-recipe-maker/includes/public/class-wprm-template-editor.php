<?php
/**
 * Responsible for the recipe template editor.
 *
 * @link       https://bootstrapped.ventures
 * @since      4.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Responsible for the recipe template editor.
 *
 * @since      4.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Template_Editor {
	/**
	 * Register actions and filters.
	 *
	 * @since	4.0.0
	 */
	public static function init() {
		add_action( 'admin_menu', array( __CLASS__, 'add_submenu_page' ), 20 );
	}

	/**
	 * Add the template editor submenu to the WPRM menu.
	 *
	 * @since	4.0.0
	 */
	public static function add_submenu_page() {
		$hook = add_submenu_page( 'wprecipemaker', __( 'WPRM Template Editor', 'wp-recipe-maker' ), __( 'Template Editor', 'wp-recipe-maker' ), 'manage_options', 'wprm_template_editor', array( __CLASS__, 'template_editor_page_template' ) );

		if ( $hook ) {
			add_action( 'admin_head-' . $hook, array( __CLASS__, 'keep_history_state' ) );
		}
	}

	/**
	 * Keep the history entry's state for the Template Editor app. WordPress's canonical address
	 * script (wp_admin_canonical_url, on admin_head) replaces it with null on every page load, so a
	 * reload would lose the screens the app's Back returns to. This runs just before it.
	 *
	 * @since	20.0.0
	 */
	public static function keep_history_state() {
		wp_print_inline_script_tag( 'window.wprmTemplateEditorHistoryState = window.history.state;' );
	}

	/**
	 * Get the template for the template editor page.
	 *
	 * @since	4.0.0
	 */
	public static function template_editor_page_template() {
		self::localize_admin_template();
		echo '<div id="wprm-template" class="wrap">Loading...</div>';
	}

	/**
	 * Localize JS for the template editor page.
	 *
	 * @since	5.8.0
	 */
	public static function localize_admin_template() {
		// What the page needs of each template: the onboarding lists them, and Kitchen finds the
		// designs this site has installed and whether one changed since. The Template Editor reads
		// the templates themselves through its routes.
		$templates = array();
		foreach ( WPRM_Template_Manager::get_templates()['modern'] as $template ) {
			$listed = array(
				'slug' => $template['slug'],
				'name' => $template['name'],
				'type' => isset( $template['type'] ) ? $template['type'] : 'recipe',
				'premium' => ! empty( $template['premium'] ),
				'location' => isset( $template['location'] ) ? $template['location'] : '',
			);
			if ( ! empty( $template['kitchen'] ) ) {
				$listed['kitchen'] = $template['kitchen'];
				if ( ! empty( $template['kitchen']['version_id'] ) ) {
					$listed['kitchenChecksum'] = WPRM_Template_Package::checksum( $template );
					$listed['kitchenAlgorithm'] = WPRM_Template_Package::ALGORITHM;
				}
			}
			$templates[ $template['slug'] ] = $listed;
		}

		wp_localize_script( 'wprm-admin-template', 'wprm_admin_template', array(
			'templates' => $templates,
			'kitchen' => WPRM_Kitchen_Designs::get_kitchen(),
			// The editor uses the local connection state. Only administrators can connect a site.
			'personalized_templates' => current_user_can( 'manage_options' ) && apply_filters( 'wprm_kitchen_personalized_templates', true ) ? array(
				'notice_key' => 'wprm-kitchen-designs-20-' . get_current_blog_id() . '-' . get_current_user_id(),
				'premium' => WPRM_Addons::is_active( 'premium' ),
			) : false,
			// The copy of Kitchen's catalog when there is one, else the shipped designs; never asks Kitchen.
			'kitchen_designs' => WPRM_Kitchen_Designs::get_editor_designs( false )['designs'],
			'fonts' => array(
				'families' => WPRM_Template_Fonts::get_font_families(),
				'settings_url' => admin_url( 'admin.php?page=wprm_settings#' . WPRM_Template_Fonts::SETTING ),
				'builtin_enabled' => WPRM_Template_Fonts::builtin_fonts_enabled(),
			),
			'shortcodes' => self::named_shortcodes(),
			'nutrition_layout_url' => current_user_can( 'manage_options' ) && WPRM_Addons::is_active( 'premium' ) && 'modern' === WPRM_Settings::get( 'nutrition_label_style' )
				? admin_url( 'admin.php?page=wprmp_nutrition_label_layout' ) : '',
			'icons' => WPRM_Icon::get_all(),
			'thumbnail_sizes' => get_intermediate_image_sizes(),
			// The width of a post's content column in the theme, in pixels (0 when the theme sets none).
			'content_width' => WPRM_Template_Canvas::get_content_width_px(),
			// Side panels this person folded away in the editor.
			'panels' => WPRM_Api_Template_Editor::panels(),
			// Texts of the new editor, by their English text.
			'translations' => include WPRM_DIR . 'includes/public/template-editor/template-editor-strings.php',
			// Texts with a count, in every plural form of the language.
			'plurals' => self::plural_translations(),
			'ai_template_editor' => apply_filters( 'wprm_template_editor_ai', array(
				'enabled' => false,
			) ),
		) );
	}

	/**
	 * The shortcodes with a translated name for every setting. Settings without a name of their
	 * own are named after their id ("text_style" is "Text Style"); those names are listed for
	 * translation in template-attribute-strings.php, which a check keeps complete.
	 *
	 * @since 20.0.0
	 * @return array Shortcodes.
	 */
	public static function named_shortcodes() {
		$names = include WPRM_DIR . 'includes/public/template-editor/template-attribute-strings.php';
		$shortcodes = WPRM_Template_Shortcodes::get_shortcodes();
		foreach ( $shortcodes as $shortcode => $attributes ) {
			if ( ! is_array( $attributes ) ) {
				continue;
			}
			foreach ( $attributes as $id => $options ) {
				if ( ! is_array( $options ) || empty( $options['type'] ) || ! empty( $options['name'] ) || 'header' === $options['type'] ) {
					continue;
				}
				$english = self::attribute_name( $id );
				if ( isset( $names[ $english ] ) ) {
					$shortcodes[ $shortcode ][ $id ]['name'] = $names[ $english ];
				}
			}
		}
		return $shortcodes;
	}

	/**
	 * English name of a setting without a name of its own, as the editor writes it.
	 *
	 * @since 20.0.0
	 * @param string $id Attribute id.
	 * @return string Name.
	 */
	public static function attribute_name( $id ) {
		return preg_replace_callback( '/\b[a-z]/', function( $letter ) {
			return strtoupper( $letter[0] );
		}, strtolower( str_replace( '_', ' ', $id ) ) );
	}

	/**
	 * Texts of the editor with a count, grouped by the translations WordPress returns for each
	 * count. The editor picks with the table, so no plural formula has to run in the browser.
	 *
	 * @since 20.0.0
	 * @return array { index: row for counts 0 to 199 (larger counts: 100 + count % 100), forms: English singular => texts by row }.
	 */
	public static function plural_translations() {
		$nooped = include WPRM_DIR . 'includes/public/template-editor/template-editor-plurals.php';
		$index = array();
		$forms = array();
		$rows = array();
		for ( $count = 0; $count < 200; $count++ ) {
			// Compare the entire row. French uses the same form for 0 and 1, but a missing
			// translation still falls back to two different English forms.
			$row = array();
			foreach ( $nooped as $noop ) {
				$row[ $noop['singular'] ] = translate_nooped_plural( $noop, $count, 'wp-recipe-maker' );
			}

			$form = array_search( $row, $rows, true );
			if ( false === $form ) {
				$form = count( $rows );
				$rows[] = $row;
				foreach ( $row as $singular => $text ) {
					$forms[ $singular ][] = $text;
				}
			}
			$index[] = $form;
		}
		return array(
			'index' => $index,
			'forms' => (object) $forms,
		);
	}
}

WPRM_Template_Editor::init();
