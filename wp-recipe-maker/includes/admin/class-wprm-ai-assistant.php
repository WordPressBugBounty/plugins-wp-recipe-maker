<?php
/**
 * Handle the AI Assistant page.
 *
 * @link       https://bootstrapped.ventures
 * @since      10.4.1
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin
 */

/**
 * Handle the AI Assistant page.
 *
 * @since      10.4.1
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_AI_Assistant {
	/**
	 * Register actions and filters.
	 *
	 * @since    10.4.1
	 */
	public static function init() {
		add_action( 'admin_menu', array( __CLASS__, 'add_submenu_page' ) );
	}

	/**
	 * Add the AI Assistant submenu to the WPRM menu.
	 *
	 * @since    10.4.1
	 */
	public static function add_submenu_page() {
		if ( ! self::is_enabled() ) {
			return;
		}

		add_submenu_page(
			'wprecipemaker',
			__( 'AI Assistant', 'wp-recipe-maker' ),
			self::get_submenu_title(),
			WPRM_Settings::get( 'features_ai_assistant_access' ),
			'wprm_ai_assistant',
			array( __CLASS__, 'page_template' )
		);
	}

	/**
	 * Check whether the AI Assistant is enabled.
	 *
	 * @since    10.5.1
	 *
	 * @return	boolean
	 */
	public static function is_enabled() {
		return (bool) WPRM_Settings::get( 'ai_assistant_enabled' );
	}

	/**
	 * Get formatted submenu title.
	 *
	 * @since    10.4.1
	 *
	 * @return	string
	 */
	public static function get_submenu_title() {
		return '<span class="wprm-admin-submenu-label"><span class="wprm-admin-submenu-icon wprm-admin-submenu-icon-ai-assistant" aria-hidden="true"></span><span>' . esc_html__( 'AI Assistant', 'wp-recipe-maker' ) . '</span></span>';
	}

	/**
	 * Get AI tools to show on the AI page.
	 *
	 * @since    10.4.1
	 *
	 * @return	array
	 */
	public static function get_tools() {
		$documentation_url = 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/ai-assistant/';
		$locked_tooltip = __( 'This tool requires the Elite Bundle during beta. Click to learn more.', 'wp-recipe-maker' );

		$tools = array(
			'import_with_ai' => array(
				'name' => __( 'Import with AI', 'wp-recipe-maker' ),
				'description' => __( 'Paste a recipe and check the extracted ingredients, instructions and times before saving.', 'wp-recipe-maker' ),
				'documentation_url' => 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/import-from-text-with-ai/',
				'button' => array(
					'label' => __( 'Import with AI', 'wp-recipe-maker' ),
					'url' => $documentation_url,
					'tooltip' => $locked_tooltip,
					'class' => 'button button-compact wprm-ai-assistant-tool-button',
					'locked' => true,
				),
			),
			'suggest_tags' => array(
				'name' => __( 'Suggest tags', 'wp-recipe-maker' ),
				'description' => __( 'Open a recipe in Manage and ask AI to suggest tags from its contents.', 'wp-recipe-maker' ),
				'documentation_url' => 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/suggest-tags/',
				'button' => array(
					'label' => __( 'Suggest tags', 'wp-recipe-maker' ),
					'url' => $documentation_url,
					'tooltip' => $locked_tooltip,
					'class' => 'button button-compact wprm-ai-assistant-tool-button',
					'locked' => true,
				),
			),
			'generate_ideas' => array(
				'name' => __( 'Generate ideas', 'wp-recipe-maker' ),
				'description' => __( 'Use your existing recipes to find ideas for new recipes and roundups.', 'wp-recipe-maker' ),
				'documentation_url' => 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/generate-ideas-with-ai/',
				'button' => array(
					'label' => __( 'Generate ideas', 'wp-recipe-maker' ),
					'url' => $documentation_url,
					'tooltip' => $locked_tooltip,
					'class' => 'button button-compact wprm-ai-assistant-tool-button',
					'locked' => true,
				),
			),
			'template_editor' => array(
				'name' => __( 'Template editor', 'wp-recipe-maker' ),
				'description' => __( 'Describe a change to your recipe card and preview it in the template editor.', 'wp-recipe-maker' ),
				'documentation_url' => 'https://help.bootstrapped.ventures/wp-recipe-maker/ai-assistent/template-editor-ai-assistant/',
				'button' => array(
					'label' => __( 'Open Template Editor', 'wp-recipe-maker' ),
					'url' => $documentation_url,
					'tooltip' => $locked_tooltip,
					'class' => 'button button-compact wprm-ai-assistant-tool-button',
					'locked' => true,
				),
			),
			'nutrition_review' => array(
				'name' => __( 'Nutrition review', 'wp-recipe-maker' ),
				'description' => __( 'Check ingredient matches and compare nutrition facts calculated by Spoonacular.', 'wp-recipe-maker' ),
				'documentation_url' => 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/ai-nutrition-review/',
				'button' => array(
					'label' => __( 'Nutrition review', 'wp-recipe-maker' ),
					'url' => $documentation_url,
					'tooltip' => $locked_tooltip,
					'class' => 'button button-compact wprm-ai-assistant-tool-button',
					'locked' => true,
				),
			),
			'unit_conversion_review' => array(
				'name' => __( 'Unit conversion review', 'wp-recipe-maker' ),
				'description' => __( 'Check conversions for a second unit system before applying them to your recipes.', 'wp-recipe-maker' ),
				'documentation_url' => 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/ai-unit-conversion-review/',
				'button' => array(
					'label' => __( 'Unit conversion review', 'wp-recipe-maker' ),
					'url' => $documentation_url,
					'tooltip' => $locked_tooltip,
					'class' => 'button button-compact wprm-ai-assistant-tool-button',
					'locked' => true,
				),
			),
		);

		// The Template Editor has its own capability, independent of Assistant access.
		if ( ! current_user_can( 'manage_options' ) ) {
			unset( $tools['template_editor'] );
		}

		return apply_filters( 'wprm_ai_assistant_tools', $tools );
	}

	/**
	 * Get the current tool from the query parameter.
	 *
	 * @since    10.5.0
	 *
	 * @return	string|false
	 */
	public static function get_current_tool() {
		return isset( $_GET['tool'] ) ? sanitize_key( $_GET['tool'] ) : false;
	}

	/**
	 * Get the template for this submenu.
	 *
	 * @since    10.4.1
	 */
	public static function page_template() {
		if ( ! self::is_enabled() ) {
			wp_die( esc_html__( 'The AI Assistant is disabled.', 'wp-recipe-maker' ) );
		}

		$tool = self::get_current_tool();

		if ( $tool ) {
			require_once( WPRM_DIR . 'templates/admin/menu/ai-assistant-tool.php' );
		} else {
			$tools = self::get_tools();
			require_once( WPRM_DIR . 'templates/admin/menu/ai-assistant.php' );
		}
	}
}

WPRM_AI_Assistant::init();
