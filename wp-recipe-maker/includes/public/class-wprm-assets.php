<?php
/**
 * Responsible for loading the WPRM assets.
 *
 * @link       https://bootstrapped.ventures
 * @since      1.22.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Responsible for loading the WPRM assets.
 *
 * @since      1.22.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Assets {

	/**
	 * Data to pass along to JS.
	 *
	 * @since    8.1.0
	 * @access   private
	 * @var      array $js_data Data to pass along to JS.
	 */
	private static $js_data = array();

	/**
	 * Whether the wprm_public data was added to the public script.
	 *
	 * @since    20.0.0
	 * @access   private
	 * @var      boolean $public_localized Whether the public script data was added.
	 */
	private static $public_localized = false;

	/**
	 * Post ID of the main query when the public script was registered, for the wprm_public data.
	 *
	 * @since    20.0.0
	 * @access   private
	 * @var      mixed $public_post_id Post ID, or false.
	 */
	private static $public_post_id = false;

	/**
	 * Register actions and filters.
	 *
	 * @since    1.22.0
	 */
	public static function init() {
		add_action( 'wp_enqueue_scripts', array( __CLASS__, 'enqueue' ), 1 );
		add_action( 'wp_enqueue_scripts', array( __CLASS__, 'maybe_load_for_blocks' ), 99 );
		add_action( 'admin_enqueue_scripts', array( __CLASS__, 'enqueue_admin' ), 1 );
		add_action( 'amp_post_template_css', array( __CLASS__, 'amp_style' ) );
		add_action( 'enqueue_block_editor_assets', array( __CLASS__, 'block_editor_assets' ) );
		add_action( 'enqueue_block_assets', array( __CLASS__, 'block_assets' ) );

		add_action( 'wp_head', array( __CLASS__, 'custom_css' ) );
		add_action( 'wp_footer', array( __CLASS__, 'footer_assets' ) );
		add_action( 'wp_footer', array( __CLASS__, 'output_js_data' ) );

		// The public script data is only built for pages that load the script. Something that enqueues it
		// without load() (as a dependency, for example) still gets it before the scripts print.
		add_action( 'wp_print_scripts', array( __CLASS__, 'maybe_localize_public' ) );
		add_action( 'wp_print_footer_scripts', array( __CLASS__, 'maybe_localize_public' ), 1 );
	}

	/**
	 * Enqueue stylesheets and scripts.
	 *
	 * @since    1.22.0
	 */
	public static function enqueue() {
		$template_mode = WPRM_Settings::get( 'recipe_template_mode' );

		wp_register_style( 'wprm-public', WPRM_URL . 'dist/public-' . $template_mode . '.css', array(), WPRM_VERSION, 'all' );

		// Register Instacart font CSS to load conditionally when integration is enabled.
		if ( WPRM_Settings::get( 'integration_instacart_agree' ) ) {
			wp_register_style( 'wprm-instacart-font', WPRM_URL . 'dist/instacart-font.css', array(), WPRM_VERSION, 'all' );
		}

		// Admin bar menu styles only matter for logged-in users who see the admin bar.
		if ( is_admin_bar_showing() ) {
			wp_enqueue_style( 'wprm-public-admin-bar', WPRM_URL . 'dist/public-admin-bar.css', array(), WPRM_VERSION, 'all' );
		}

		// Only include scripts when not AMP page.
		if ( ! function_exists( 'is_amp_endpoint' ) || ! is_amp_endpoint() ) {
			// Always load the modern JS file. Legacy JS is basically the same thing, just different CSS.
			wp_register_script( 'wprm-public', self::public_js_url(), array(), WPRM_VERSION, self::public_js_args() );
			self::$public_post_id = get_the_ID();
		}
		
		if ( false === WPRM_Settings::get( 'only_load_assets_when_needed' ) ) {
			self::load();
		}
	}

	/**
	 * Load public assets early when a WPRM block is present in the main query.
	 *
	 * Dynamic blocks render after styles have usually been printed in the page
	 * head. Detecting their saved block markup here keeps conditional loading
	 * enabled while ensuring the stylesheets are available in time.
	 *
	 * @since	10.8.1
	 */
	public static function maybe_load_for_blocks() {
		if ( false === WPRM_Settings::get( 'only_load_assets_when_needed' ) ) {
			return;
		}

		global $wp_query;

		$posts = isset( $wp_query->posts ) && is_array( $wp_query->posts ) ? $wp_query->posts : array();

		// Some custom queries do not expose the queried post through the posts array.
		if ( ! $posts && function_exists( 'get_queried_object' ) ) {
			$queried_object = get_queried_object();

			if ( is_object( $queried_object ) && isset( $queried_object->post_content ) ) {
				$posts[] = $queried_object;
			}
		}

		foreach ( $posts as $post ) {
			$content = is_object( $post ) && isset( $post->post_content ) && is_string( $post->post_content ) ? $post->post_content : '';

			if ( $content && preg_match( '/<!--\s+wp:wp-recipe-maker\//', $content ) ) {
				self::load();
				return;
			}
		}
	}

	/**
	 * Whether to use the split public JavaScript bundle.
	 *
	 * @since	10.7.0
	 */
	public static function use_split_public_js() {
		// Premium public bundles before 10.7.0 depend on the non-split core public bundle.
		if ( defined( 'WPRMP_VERSION' ) && version_compare( WPRMP_VERSION, '10.7.0', '<' ) ) {
			return false;
		}

		// The split bundle loads Tippy on demand. Older Premium bundles use it right away and need the combined one.
		if ( defined( 'WPRMP_VERSION' ) && ! ( is_callable( array( 'WPRMP_Assets', 'supports_async_tippy' ) ) && WPRMP_Assets::supports_async_tippy() ) ) {
			return false;
		}

		return (bool) WPRM_Settings::get( 'assets_use_split_js' );
	}

	/**
	 * Get the public JavaScript filename to enqueue.
	 *
	 * @since	10.7.0
	 */
	public static function public_js_filename() {
		return self::use_split_public_js() ? 'public-modern-split' : 'public-modern';
	}

	/**
	 * Get the public JavaScript URL to enqueue.
	 *
	 * @since	10.7.0
	 */
	public static function public_js_url() {
		return WPRM_URL . 'dist/' . self::public_js_filename() . '.js';
	}

	/**
	 * Loading arguments for the public JavaScript.
	 *
	 * Deferred, so it never blocks the page. WordPress loads it normally instead when a script that needs it is not
	 * deferred, or when something adds an inline script after it. Premium before 10.9.0 expects it to run right away.
	 *
	 * @since	20.0.0
	 */
	public static function public_js_args() {
		$args = array( 'in_footer' => true );

		if ( ! defined( 'WPRMP_VERSION' ) || version_compare( WPRMP_VERSION, '10.9.0', '>=' ) ) {
			$args['strategy'] = 'defer';
		}

		return $args;
	}

	/**
	 * Actually load assets.
	 *
	 * @since	5.5.0
	 */
	public static function load() {
		wp_enqueue_style( 'wprm-public' );

		// Load Instacart font if integration is enabled.
		if ( WPRM_Settings::get( 'integration_instacart_agree' ) ) {
			wp_enqueue_style( 'wprm-instacart-font' );
		}

		if ( ! function_exists( 'is_amp_endpoint' ) || ! is_amp_endpoint() ) {
			wp_enqueue_script( 'wprm-public' );
			self::maybe_localize_public();
		}

		do_action( 'wprm_load_assets' );
	}

	/**
	 * Enqueue the video preview (facade) stylesheet.
	 *
	 * @since    20.0.0
	 */
	public static function enqueue_video_facade_style() {
		if ( ! wp_style_is( 'wprm-public-video-facade', 'registered' ) ) {
			wp_register_style( 'wprm-public-video-facade', WPRM_URL . 'dist/public-video-facade.css', array(), WPRM_VERSION, 'all' );
		}
		wp_enqueue_style( 'wprm-public-video-facade' );
	}

	/**
	 * Return an inline <style> tag for the video preview (facade) stylesheet once per page
	 * when rendering after wp_head() (classic themes), so the preview paints at its final size
	 * without waiting for a footer stylesheet.
	 *
	 * @since    20.0.0
	 * @return   string
	 */
	public static function get_video_facade_inline_style() {
		if ( wp_style_is( 'wprm-public-video-facade', 'done' ) || wp_style_is( 'wprm-public-video-facade', 'enqueued' ) ) {
			return '';
		}

		$path = WPRM_DIR . 'dist/public-video-facade.css';
		$css = file_exists( $path ) ? file_get_contents( $path ) : false;
		if ( false === $css || '' === trim( $css ) ) {
			self::enqueue_video_facade_style();
			return '';
		}

		if ( ! wp_style_is( 'wprm-public-video-facade', 'registered' ) ) {
			wp_register_style( 'wprm-public-video-facade', WPRM_URL . 'dist/public-video-facade.css', array(), WPRM_VERSION, 'all' );
		}

		$styles = wp_styles();
		if ( ! in_array( 'wprm-public-video-facade', $styles->done, true ) ) {
			$styles->done[] = 'wprm-public-video-facade';
		}

		return '<style id="wprm-public-video-facade-css">' . str_ireplace( '</style', '', $css ) . '</style>';
	}

	/**
	 * Add the wprm_public data to the public script once it is registered and enqueued.
	 *
	 * @since    20.0.0
	 */
	public static function maybe_localize_public() {
		if ( self::$public_localized || ! wp_script_is( 'wprm-public', 'registered' ) || ! wp_script_is( 'wprm-public', 'enqueued' ) ) {
			return;
		}

		self::$public_localized = true;

		$data = self::localize_public();
		// Same post as when the data was built on registration, not the post being looped over now.
		$data['post_id'] = self::$public_post_id;

		wp_localize_script( 'wprm-public', 'wprm_public', $data );
	}

	/**
	 * Array for public JS file.
	 *
	 * @since    4.1.0
	 */
	public static function localize_public() {
		return array(
			'user' => get_current_user_id(),
			'assets_url' => WPRM_URL . 'dist/',
			'legacy_runtime' => WPRM_JS_Runtime::legacy_config(),
			'endpoints' => array(
				'analytics' => rtrim( get_rest_url( null, 'wp-recipe-maker/v1/analytics' ), '/' ),
				'integrations' => rtrim( get_rest_url( null, 'wp-recipe-maker/v1/integrations' ), '/' ),
				'manage' => rtrim( get_rest_url( null, 'wp-recipe-maker/v1/manage' ), '/' ),
				'utilities' => rtrim( get_rest_url( null, 'wp-recipe-maker/v1/utilities' ), '/' ),
			),
				'settings' => array(
					'jump_output_hash' => WPRM_Settings::get( 'jump_output_hash' ),
					'features_comment_ratings' => WPRM_Settings::get( 'features_comment_ratings' ),
					'template_color_comment_rating' => WPRM_Settings::get( 'template_color_comment_rating' ),
					'instruction_media_toggle_default' => WPRM_Settings::get( 'instruction_media_toggle_default' ),
					'video_force_ratio' => WPRM_Settings::get( 'video_force_ratio' ),
					'performance_video_facade' => WPRM_Settings::get( 'performance_video_facade' ),
					'pinterest_pinit_lazy' => 'pinitjs_lazy' === WPRM_Settings::get( 'pinterest_pin_method' ),
					'analytics_enabled' => WPRM_Settings::get( 'analytics_enabled' ),
					'google_analytics_enabled' => WPRM_Settings::get( 'google_analytics_enabled' ),
					'analytics_cookie_lifetime' => WPRM_Analytics::get_cookie_lifetime(),
					// Site-level only: visitor consent is read live in the browser so cached HTML stays the same for everyone.
					'analytics_consent_api' => WPRM_Analytics::consent_api_active(),
					'analytics_consent_cookie_prefix' => WPRM_Analytics::get_consent_cookie_prefix(),
					'print_access' => WPRM_Print::access(),
					'print_access_allowed' => WPRM_Print::has_access(),
					'print_new_tab' => WPRM_Settings::get( 'print_new_tab' ),
					'print_recipe_identifier' => WPRM_Settings::get( 'print_recipe_identifier' ),
					'pdf_download_enabled' => WPRM_Settings::get( 'pdf_download_enabled' ),
					'ingredient_unit_connector_elision' => WPRM_Ingredient_Display::get_connector_elision_settings(),
					'decimal_separator' => WPRM_Settings::get( 'decimal_separator' ),
					'range_keyword' => trim( WPRM_Settings::get( 'import_range_keyword' ) ),
				),
			'email_collection' => WPRM_Email_Collection::public_localize(),
			'post_id' => get_the_ID(),
			'home_url' => WPRM_Compatibility::get_home_url(),
			'print_slug' => WPRM_Print::slug(),
			'permalinks' => get_option( 'permalink_structure' ),
			'ajax_url' => admin_url( 'admin-ajax.php' ),
			'nonce' => wp_create_nonce( 'wprm' ),
			'api_nonce' => wp_create_nonce( 'wp_rest' ),
			'translations' => self::get_translations( 'public' ),
			'version' => self::get_version(),
		);
	}

	/**
	 * Check if admin assets should get loaded.
	 *
	 * @since    6.7.0
	 */
	public static function should_load_admin_assets() {
		if ( WPRM_Settings::get( 'load_admin_assets_everywhere' ) ) {
			return true;
		}

		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : false;
		if ( $screen && ( 'toplevel_page_wprecipemaker' === $screen->id || 'wp-recipe-maker' === substr( $screen->id, 0, 15 ) ) ) {
			return true;
		}

		if ( $screen && ( method_exists( $screen, 'is_block_editor' ) && $screen->is_block_editor() ) || ( function_exists( 'is_gutenberg_page' ) && is_gutenberg_page() ) ) {
			return true;
		}

		if ( $screen && false !== strpos( $screen->id, 'wprm' ) ) {
			return true;
		}

		if ( $screen && 'plugins' === $screen->id ) {
			return true;
		}

		global $pagenow;
		if ( 'post.php' === $pagenow || 'post-new.php' === $pagenow || 'comment.php' === $pagenow || 'edit-comments.php' === $pagenow ) {
			return true;
		}

		return apply_filters( 'wprm_should_load_admin_assets', false );
	}

	/**
	 * What the failed-request notice shows and puts in its support report. The plugin versions are
	 * for everyone who gets the admin scripts; the WordPress and PHP versions only for administrators,
	 * since the admin scripts also load for other roles, on the front end through the admin bar.
	 *
	 * @since    20.0.0
	 */
	public static function request_failure_data() {
		$data = array(
			'login_url' => esc_url_raw( wp_login_url() ),
			'version' => WPRM_VERSION,
			'premium_version' => defined( 'WPRMP_VERSION' ) && WPRM_Addons::is_active( 'premium' ) ? WPRMP_VERSION : false,
		);

		if ( current_user_can( 'manage_options' ) ) {
			$data['wp_version'] = get_bloginfo( 'version' );
			$data['php_version'] = PHP_VERSION;
		}

		return $data;
	}

	/**
	 * Where the archive pages of a recipe taxonomy start, for the example in the taxonomy window:
	 * the home URL and the front of the permalink structure (like blog/ for /blog/%postname%/),
	 * which WordPress puts in front of a taxonomy registered without with_front => false
	 * (WPRM_Taxonomies::register_taxonomies()). Empty without pretty permalinks.
	 *
	 * @since    20.0.0
	 */
	public static function taxonomy_archive_base() {
		global $wp_rewrite;

		if ( ! $wp_rewrite || ! $wp_rewrite->using_permalinks() ) {
			return '';
		}

		return home_url( '/' . ltrim( (string) $wp_rewrite->front, '/' ) );
	}

	/**
	 * Enqueue stylesheets and scripts.
	 *
	 * @since    2.0.0
	 */
	public static function enqueue_admin() {
		if ( ! self::should_load_admin_assets() ) {
			return;
		}

		wp_enqueue_style( 'wp-color-picker' );
		wp_enqueue_style( 'wprm-admin', WPRM_URL . 'dist/admin.css', array(), WPRM_VERSION, 'all' );

		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : false;
		if ( $screen && in_array( $screen->id, array( 'wp-recipe-maker_page_wprm_settings', 'wp-recipe-maker_page_wprm_kitchen', 'admin_page_wprm_email_collection_form' ), true ) ) {
			wp_enqueue_style( 'wprm-admin-settings', WPRM_URL . 'dist/admin-settings.css', array(), WPRM_VERSION, 'all' );
			wp_enqueue_script( 'wprm-admin-settings', WPRM_URL . 'dist/admin-settings.js', array( 'wprm-admin' ), WPRM_VERSION, true );
		}

		if ( $screen && 'wp-recipe-maker_page_wprm_template_editor' === $screen->id ) {
			wp_enqueue_media();
			wp_enqueue_style( 'wprm-admin-template', WPRM_URL . 'dist/admin-template.css', array(), WPRM_VERSION, 'all' );
			wp_enqueue_script( 'wprm-admin-template', WPRM_URL . 'dist/admin-template.js', array( 'wprm-admin' ), WPRM_VERSION, true );
		}

		// Load shared JS first.
		wp_enqueue_script( 'wprm-shared', WPRM_URL . 'dist/shared.js', array(), WPRM_VERSION, true );

		// Add Premium JS to dependencies when active.
		$dependencies = array( 'wprm-shared', 'jquery' );
		if ( WPRM_Addons::is_active( 'premium' ) ) {
			$dependencies[] = 'wprmp-admin';
		}
		wp_enqueue_script( 'wprm-admin', WPRM_URL . 'dist/admin.js', $dependencies, WPRM_VERSION, true );

		$wprm_admin = array(
			'wprm_url' => WPRM_URL,
			'legacy_runtime' => WPRM_JS_Runtime::legacy_config(),
			'home_url' => WPRM_Compatibility::get_home_url(),
			'print_slug' => WPRM_Print::slug(),
			'permalinks' => get_option( 'permalink_structure' ),
			'taxonomy_archive_base' => self::taxonomy_archive_base(),
			'ajax_url' => admin_url( 'admin-ajax.php' ),
			'manage_url' => admin_url( 'admin.php?page=wprm_manage' ),
			'nonce' => wp_create_nonce( 'wprm' ),
			'api_nonce' => wp_create_nonce( 'wp_rest' ),
			'endpoints' => array(
				'idea' => rtrim( get_rest_url( null, 'wp/v2/' . WPRM_IDEA_POST_TYPE ), '/' ),
				'idea_import' => rtrim( get_rest_url( null, 'wp-recipe-maker/v1/idea/import' ), '/' ),
				'recipe' => rtrim( get_rest_url( null, 'wp/v2/' . WPRM_POST_TYPE ), '/' ),
				'list' => rtrim( get_rest_url( null, 'wp/v2/' . WPRM_LIST_POST_TYPE ), '/' ),
				'taxonomy' => rtrim( get_rest_url( null, 'wp/v2/wprm_' ), '/' ),
				'manage' => rtrim( get_rest_url( null, 'wp-recipe-maker/v1/manage' ), '/' ),
				'modal' => rtrim( get_rest_url( null, 'wp-recipe-maker/v1/modal' ), '/' ),
				'notices' => rtrim( get_rest_url( null, 'wp-recipe-maker/v1/notice' ), '/' ),
				'analytics' => rtrim( get_rest_url( null, 'wp-recipe-maker/v1/analytics' ), '/' ),
				'app' => rtrim( get_rest_url( null, 'wp-recipe-maker/v1/app' ), '/' ),
				'integrations' => rtrim( get_rest_url( null, 'wp-recipe-maker/v1/integrations' ), '/' ),
				'custom_taxonomies' => rtrim( get_rest_url( null, 'wp-recipe-maker/v1/custom-taxonomies' ), '/' ),
				'rating' => rtrim( get_rest_url( null, 'wp-recipe-maker/v1/rating' ), '/' ),
				'setting' => rtrim( get_rest_url( null, 'wp-recipe-maker/v1/setting' ), '/' ),
				'template_editor' => rtrim( get_rest_url( null, 'wp-recipe-maker/v1/template-editor' ), '/' ),
				'search' => rtrim( get_rest_url( null, 'wp/v2/search' ), '/' ),
				'utilities' => rtrim( get_rest_url( null, 'wp-recipe-maker/v1/utilities' ), '/' ),
				'dashboard' => rtrim( get_rest_url( null, 'wp-recipe-maker/v1/dashboard' ), '/' ),
				'onboarding' => rtrim( get_rest_url( null, 'wp-recipe-maker/v1/onboarding' ), '/' ),
				'rollout' => rtrim( get_rest_url( null, 'wp-recipe-maker/v1/rollout' ), '/' ),
			),
			// For "Where does this recipe go?", which the recipe editor opens on any page.
			'onboarding' => array(
				'editor' => WPRM_Onboarding::get_editor(),
				'canCreatePosts' => WPRM_Onboarding::can( 'create_posts' ),
				'siteName' => get_bloginfo( 'name' ),
				'docsBuilders' => 'https://help.bootstrapped.ventures/wp-recipe-maker/getting-started/creating-a-recipe/',
				// Without a recipe this person can use, "Create your first recipe" and "Paste recipe text"
				// in the recipe block and the Classic editor's menu (mockup s-block).
				'hasRecipes' => WPRM_Onboarding::has_usable_recipes(),
				'canUseHome' => WPRM_Onboarding::can_use_home(),
				'homeUrl' => admin_url( 'admin.php?page=wprecipemaker' ),
				'importUrl' => current_user_can( WPRM_Settings::get( 'features_import_access' ) ) ? admin_url( 'admin.php?page=wprm_import_overview' ) : '',
			),
			'eol' => PHP_EOL,
			'latest_recipes' => WPRM_Recipe_Manager::get_latest_recipes( 20, 'id' ),
			'latest_posts' => WPRM_Recipe_Manager::get_latest_posts( 20, 'id' ),
			'latest_lists' => WPRM_List_Manager::get_latest_lists( 20, 'id' ),
			'recipe_templates' => WPRM_Template_Manager::get_templates(),
			'addons' => array(
				'premium' => WPRM_Addons::is_active( 'premium' ),
				'pro' => WPRM_Addons::is_active( 'pro' ),
				'elite' => WPRM_Addons::is_active( 'elite' ),
			),
			'settings' => array(
				'ai_assistant_enabled' => WPRM_Settings::get( 'ai_assistant_enabled' ),
				'nutrition_default_serving_unit' => WPRM_Settings::get( 'nutrition_default_serving_unit' ),
				'metadata_instruction_name' => WPRM_Settings::get( 'metadata_instruction_name' ),
				'pinterest_use_for_image' => WPRM_Settings::get( 'pinterest_use_for_image' ),
				'features_comment_ratings' => WPRM_Settings::get( 'features_comment_ratings' ),
				'recipe_name_from_post_title' => WPRM_Settings::get( 'recipe_name_from_post_title' ),
				'recipe_use_author' => WPRM_Settings::get( 'recipe_use_author' ),
				'recipe_times_use_days' => WPRM_Settings::get( 'recipe_times_use_days' ),
				'recipe_modal_undo_redo_history' => WPRM_Settings::get( 'recipe_modal_undo_redo_history' ),
				'recipe_modal_notes_editor' => WPRM_Settings::get( 'recipe_modal_notes_editor' ),
				'recipe_modal_ingredient_unit_connectors' => WPRM_Settings::get( 'recipe_modal_ingredient_unit_connectors' ),
				'recipe_modal_ingredient_unit_connectors_auto_enabled' => WPRM_Ingredient_Display::locale_uses_ingredient_connectors(),
				'ingredient_unit_connector_elision' => WPRM_Ingredient_Display::get_connector_elision_settings(),
				'print_access' => WPRM_Print::access(),
				'print_access_allowed' => WPRM_Print::has_access(),
				'default_print_template_admin' => WPRM_Settings::get( 'default_print_template_admin' ),
				'post_type_structure' => WPRM_Settings::get( 'post_type_structure' ),
				'recipe_roundup_metadata_provider' => WPRM_Url_Metadata::mode(),
				'recipe_roundup_metadata_providers' => WPRM_Url_Metadata::providers(),
				'recipe_roundup_default_nofollow' => WPRM_Settings::get( 'recipe_roundup_default_nofollow' ),
				'recipe_roundup_default_newtab' => WPRM_Settings::get( 'recipe_roundup_default_newtab' ),
				'adjustable_servings_round_to_decimals' => WPRM_Settings::get( 'adjustable_servings_round_to_decimals' ),
				'fractions_enabled' => WPRM_Settings::get( 'fractions_enabled' ),
				'fractions_use_mixed' => WPRM_Settings::get( 'fractions_use_mixed' ),
				'fractions_use_symbols' => WPRM_Settings::get( 'fractions_use_symbols' ),
				'fractions_max_denominator' => WPRM_Settings::get( 'fractions_max_denominator' ),
				'servings_display_fractions' => WPRM_Settings::get( 'servings_display_fractions' ),
				'decimal_separator' => WPRM_Settings::get( 'decimal_separator' ),
				'range_keyword' => trim( WPRM_Settings::get( 'import_range_keyword' ) ),
			),
			'manage' => array(
				'tooltip' => array(
					'recipes' => apply_filters( 'wprm_manage_datatable_tooltip', '<div class="tooltip-header">&nbsp;</div><a href="#" class="wprm-manage-recipes-actions-edit">Edit Recipe</a><a href="#" class="wprm-manage-recipes-actions-delete">Delete Recipe</a>', 'recipes' ),
					'ingredients' => apply_filters( 'wprm_manage_datatable_tooltip', '<div class="tooltip-header">&nbsp;</div><a href="#" class="wprm-manage-ingredients-actions-rename">Rename Ingredient</a><a href="#" class="wprm-manage-ingredients-actions-link">Edit Ingredient Link</a><a href="#" class="wprm-manage-ingredients-actions-merge">Merge into Another Ingredient</a><a href="#" class="wprm-manage-ingredients-actions-delete">Delete Ingredient</a>', 'ingredients' ),
					'taxonomies' => apply_filters( 'wprm_manage_datatable_tooltip', '<div class="tooltip-header">&nbsp;</div><a href="#" class="wprm-manage-taxonomies-actions-rename">Rename Term</a><a href="#" class="wprm-manage-taxonomies-actions-merge">Merge into Another Term</a><a href="#" class="wprm-manage-taxonomies-actions-delete">Delete Term</a>', 'taxonomies' ),
				),
			),
			'request_failure' => self::request_failure_data(),
			// Link schemes WordPress keeps, so a roundup link refuses what the front end would drop.
			'link_protocols' => wp_allowed_protocols(),
			'translations' => self::get_translations( 'admin' ),
			'text' => array(
				'shortcode_remove' => __( 'Are you sure you want to remove this recipe?', 'wp-recipe-maker' ),
				'shortcode_remove_title' => __( 'Remove this recipe from the post?', 'wp-recipe-maker' ),
				'shortcode_remove_message' => __( 'It is only taken out of this post. The recipe itself is kept.', 'wp-recipe-maker' ),
				'shortcode_remove_confirm' => __( 'Remove recipe', 'wp-recipe-maker' ),
				'nutrition_label_servings' => __( 'Amount per Serving', 'wp-recipe-maker' ),
				'nutrition_label_100g' => __( 'Amount per 100g', 'wp-recipe-maker' ),
			),
		);

		$wprm_admin = apply_filters( 'wprm_localize_admin', $wprm_admin );

		// Shared loads first, so localize then.
		wp_localize_script( 'wprm-shared', 'wprm_admin', $wprm_admin );
	}

	/**
	 * Enqueue Gutenberg block editor assets (scripts and editor-only styles).
	 *
	 * @since    2.4.0
	 */
	public static function block_editor_assets() {
		wp_enqueue_script( 'wprm-blocks', WPRM_URL . 'dist/blocks.js', array( 'wp-i18n', 'wp-element', 'wp-blocks', 'wp-components', 'wp-editor' ), WPRM_VERSION );
		wp_set_script_translations( 'wprm-blocks', 'wp-recipe-maker', WPRM_DIR . 'languages' );
		wp_enqueue_style( 'wprm-blocks', WPRM_URL . 'dist/blocks.css', array(), WPRM_VERSION, 'all' );
	}

	/**
	 * Enqueue Gutenberg block assets for the editor preview.
	 * This hook also runs on the frontend, so keep frontend loading conditional.
	 *
	 * @since    2.4.0
	 */
	public static function block_assets() {
		if ( ! is_admin() ) {
			return;
		}

		// Public CSS needed for block previews in the editor.
		$public_css = WPRM_URL . 'dist/public-' . WPRM_Settings::get( 'recipe_template_mode' ) . '.css';
		wp_enqueue_style( 'wprm-public', $public_css, array(), WPRM_VERSION, 'all' );
	}

	/**
	 * Get JS translations.
	 *
	 * @since    5.9.0
	 */
	public static function get_translations( $type ) {
		$translations = array();

		switch ( $type ) {
			case 'public':
				$translations['Close'] = __( 'Close', 'wp-recipe-maker' );
				$translations['More information'] = __( 'More information', 'wp-recipe-maker' );
				// Visitor windows and notices (assets/js/public/dialog.js).
				$translations['Cancel'] = __( 'Cancel', 'wp-recipe-maker' );
				$translations['OK'] = __( 'OK', 'wp-recipe-maker' );
				$translations['Something went wrong. Please try again later.'] = __( 'Something went wrong. Please try again later.', 'wp-recipe-maker' );
				break;
			case 'admin':
				include( WPRM_DIR . 'templates/admin/translations.php' );
				break;
			default:
				return $translations;
		}

		include( WPRM_DIR . 'templates/email-collection-translations.php' );
		return apply_filters( 'wprm_translations_' . $type, $translations );
	}

	/**
	 * Get plugin version.
	 *
	 * @since	9.6.0
	 */
	public static function get_version() {
		$version = array(
			'free' => WPRM_VERSION,
		);

		if ( WPRM_Addons::is_active( 'elite' ) ) {
			$version['elite'] = WPRMP_VERSION;
		} elseif ( WPRM_Addons::is_active( 'pro' ) ) {
			$version['pro'] = WPRMP_VERSION;
		} elseif ( WPRM_Addons::is_active( 'premium' ) ) {
			$version['premium'] = WPRMP_VERSION;
		}

		return $version;
	}

	/**
	 * Enqueue template style on AMP pages.
	 *
	 * @since    2.1.0
	 */
	public static function amp_style() {
		// Get AMP specific CSS.
		ob_start();
		include( WPRM_DIR . 'dist/amp.css' );
		$css = ob_get_contents();
		ob_end_clean();

		// Get custom recipe styling.
		$css .= ' ' . self::get_custom_css( 'recipe' );

		// Get rid of !important flags.
		$css = str_ireplace( ' !important', '', $css );
		$css = str_ireplace( '!important', '', $css );

		echo $css;
	}

	/**
	 * Add data to pass along to JS.
	 *
	 * @since	8.1.0
	 * @param	mixed $variable	Variable to use in JS.
	 * @param	mixed $data		Data to pass along.
	 */
	public static function add_js_data( $variable, $data ) {
		$variable = sanitize_key( $variable );
		self::$js_data[ $variable ] = $data;
	}

	/**
	 * Output data to pass along to JS.
	 *
	 * @since	8.1.0
	 */
	public static function output_js_data() {
		$js = '';

		foreach ( self::$js_data as $variable => $data ) {
			if ( $data ) {
				wp_add_inline_script( 'wprm-public', 'var ' . $variable . ' = ' . wp_json_encode( $data ) . ';', 'before' );
			}
		}
	}

	/**
	 * Assets to output in the footer.
	 *
	 * @since    8.0.0
	 */
	public static function footer_assets() {
		if ( apply_filters( 'wprm_load_pinit', false ) ) {
			if ( 'pinitjs' === WPRM_Settings::get( 'pinterest_pin_method' ) ) {
				// Source: https://developers.pinterest.com/docs/add-ons/getting-started/
				echo "<script type=\"text/javascript\">(function (d) {var f = d.getElementsByTagName('SCRIPT')[0],p = d.createElement('SCRIPT');p.type = 'text/javascript';p.async = true;p.src = '//assets.pinterest.com/js/pinit.js';f.parentNode.insertBefore(p, f);})(document);</script>";
			}
		}
	}

	/**
	 * Output custom CSS from the options.
	 *
	 * @since    1.10.0
	 * @param	 mixed $type Type of recipe to output the custom CSS for.
	 */
	public static function custom_css( $type = 'recipe' ) {
		if ( WPRM_Settings::get( 'features_custom_style' ) ) {

			$css = self::get_custom_css( $type );

			if ( $css ) {
				echo '<style type="text/css">' . $css . '</style>';
			}
		}

		// Custom CSS for glossary terms.
		if ( WPRM_Settings::get( 'glossary_terms_styling' ) ) {
			$css = '';

			$css .= '.wprm-glossary-term {';

			// Text Color.
			$css .= 'color: ' . esc_attr( WPRM_Settings::get( 'glossary_terms_text_color' ) ) . ';';

			// Underline.
			switch( WPRM_Settings::get( 'glossary_terms_underline' ) ) {
				case 'regular':
					$css .= 'text-decoration: underline;';
					break;
				case 'dotted':
				case 'dashed':
					$css .= 'border-bottom: 1px ' . esc_attr( WPRM_Settings::get( 'glossary_terms_underline' ) ) . ' ' . esc_attr( WPRM_Settings::get( 'glossary_terms_text_color' ) ) .';';
					break;
			}

			// Cursor.
			if ( 'none' !== WPRM_Settings::get( 'glossary_terms_hover_cursor' ) ) {
				$css .= 'cursor: ' . esc_attr( WPRM_Settings::get( 'glossary_terms_hover_cursor' ) ) . ';';
			}
		
			$css .= '}';

			echo '<style type="text/css">' . $css . '</style>';
		}
	}

	/**
	 * Get custom CSS from the options.
	 *
	 * @since    2.1.0
	 * @param	 mixed $type Type of recipe to get the custom CSS for.
	 */
	public static function get_custom_css( $type = 'recipe' ) {
		if ( ! WPRM_Settings::get( 'features_custom_style' ) ) {
			return '';
		}

		$output = '';
		$selector = 'print' === $type ? ' html body.wprm-print' : ' html body .wprm-recipe-container';

		// Layout styling for legacy templates.
		if ( 'legacy' === WPRM_Settings::get( 'recipe_template_mode' ) ) {
			// Recipe Snippets appearance.
			if ( WPRM_Settings::get( 'recipe_snippets_automatically_add' ) ) {
				$output .= ' .wprm-automatic-recipe-snippets a.wprm-jump-to-recipe-shortcode, .wprm-automatic-recipe-snippets a.wprm-jump-to-video-shortcode, .wprm-automatic-recipe-snippets a.wprm-print-recipe-shortcode {';
				$output .= ' background-color: ' . WPRM_Settings::get( 'recipe_snippets_background_color' ) . ';';
				$output .= ' color: ' . WPRM_Settings::get( 'recipe_snippets_text_color' ) . ' !important;';
				$output .= '}';
			}

			// Template Appearance.
			if ( WPRM_Settings::get( 'template_font_size' ) ) {
				$output .= $selector . ' .wprm-recipe { font-size: ' . WPRM_Settings::get( 'template_font_size' ) . 'px; }';
			}
			if ( WPRM_Settings::get( 'template_font_regular' ) ) {
				$output .= $selector . ' .wprm-recipe { font-family: ' . WPRM_Settings::get( 'template_font_regular' ) . '; }';
				$output .= $selector . ' .wprm-recipe p { font-family: ' . WPRM_Settings::get( 'template_font_regular' ) . '; }';
				$output .= $selector . ' .wprm-recipe li { font-family: ' . WPRM_Settings::get( 'template_font_regular' ) . '; }';
			}
			if ( WPRM_Settings::get( 'template_font_header' ) ) {
				$output .= $selector . ' .wprm-recipe .wprm-recipe-name { font-family: ' . WPRM_Settings::get( 'template_font_header' ) . '; }';
				$output .= $selector . ' .wprm-recipe .wprm-recipe-header { font-family: ' . WPRM_Settings::get( 'template_font_header' ) . '; }';
			}

			$output .= $selector . ' { color: ' . WPRM_Settings::get( 'template_color_text' ) . '; }';
			$output .= $selector . ' a.wprm-recipe-print { color: ' . WPRM_Settings::get( 'template_color_text' ) . '; }';
			$output .= $selector . ' a.wprm-recipe-print:hover { color: ' . WPRM_Settings::get( 'template_color_text' ) . '; }';
			$output .= $selector . ' .wprm-recipe { background-color: ' . WPRM_Settings::get( 'template_color_background' ) . '; }';
			$output .= $selector . ' .wprm-recipe { border-color: ' . WPRM_Settings::get( 'template_color_border' ) . '; }';
			$output .= $selector . ' .wprm-recipe-tastefully-simple .wprm-recipe-time-container { border-color: ' . WPRM_Settings::get( 'template_color_border' ) . '; }';
			$output .= $selector . ' .wprm-recipe .wprm-color-border { border-color: ' . WPRM_Settings::get( 'template_color_border' ) . '; }';
			$output .= $selector . ' a { color: ' . WPRM_Settings::get( 'template_color_link' ) . '; }';
			$output .= $selector . ' .wprm-recipe-tastefully-simple .wprm-recipe-name { color: ' . WPRM_Settings::get( 'template_color_header' ) . '; }';
			$output .= $selector . ' .wprm-recipe-tastefully-simple .wprm-recipe-header { color: ' . WPRM_Settings::get( 'template_color_header' ) . '; }';
			$output .= $selector . ' h1 { color: ' . WPRM_Settings::get( 'template_color_header' ) . '; }';
			$output .= $selector . ' h2 { color: ' . WPRM_Settings::get( 'template_color_header' ) . '; }';
			$output .= $selector . ' h3 { color: ' . WPRM_Settings::get( 'template_color_header' ) . '; }';
			$output .= $selector . ' h4 { color: ' . WPRM_Settings::get( 'template_color_header' ) . '; }';
			$output .= $selector . ' h5 { color: ' . WPRM_Settings::get( 'template_color_header' ) . '; }';
			$output .= $selector . ' h6 { color: ' . WPRM_Settings::get( 'template_color_header' ) . '; }';
			$output .= $selector . ' svg path { fill: ' . WPRM_Settings::get( 'template_color_icon' ) . '; }';
			$output .= $selector . ' svg rect { fill: ' . WPRM_Settings::get( 'template_color_icon' ) . '; }';
			$output .= $selector . ' svg polygon { stroke: ' . WPRM_Settings::get( 'template_color_icon' ) . '; }';
			$output .= $selector . ' .wprm-rating-star-full svg polygon { fill: ' . WPRM_Settings::get( 'template_color_icon' ) . '; }';
			$output .= $selector . ' .wprm-recipe .wprm-color-accent { background-color: ' . WPRM_Settings::get( 'template_color_accent' ) . '; }';
			$output .= $selector . ' .wprm-recipe .wprm-color-accent { color: ' . WPRM_Settings::get( 'template_color_accent_text' ) . '; }';
			$output .= $selector . ' .wprm-recipe .wprm-color-accent a.wprm-recipe-print { color: ' . WPRM_Settings::get( 'template_color_accent_text' ) . '; }';
			$output .= $selector . ' .wprm-recipe .wprm-color-accent a.wprm-recipe-print:hover { color: ' . WPRM_Settings::get( 'template_color_accent_text' ) . '; }';
			$output .= $selector . ' .wprm-recipe-colorful .wprm-recipe-header { background-color: ' . WPRM_Settings::get( 'template_color_accent' ) . '; }';
			$output .= $selector . ' .wprm-recipe-colorful .wprm-recipe-header { color: ' . WPRM_Settings::get( 'template_color_accent_text' ) . '; }';
			$output .= $selector . ' .wprm-recipe-colorful .wprm-recipe-meta > div { background-color: ' . WPRM_Settings::get( 'template_color_accent2' ) . '; }';
			$output .= $selector . ' .wprm-recipe-colorful .wprm-recipe-meta > div { color: ' . WPRM_Settings::get( 'template_color_accent2_text' ) . '; }';
			$output .= $selector . ' .wprm-recipe-colorful .wprm-recipe-meta > div a.wprm-recipe-print { color: ' . WPRM_Settings::get( 'template_color_accent2_text' ) . '; }';
			$output .= $selector . ' .wprm-recipe-colorful .wprm-recipe-meta > div a.wprm-recipe-print:hover { color: ' . WPRM_Settings::get( 'template_color_accent2_text' ) . '; }';

			// Rating stars outside recipe box.
			$output .= ' .wprm-rating-star svg polygon { stroke: ' . WPRM_Settings::get( 'template_color_icon' ) . '; }';
			$output .= ' .wprm-rating-star.wprm-rating-star-full svg polygon { fill: ' . WPRM_Settings::get( 'template_color_icon' ) . '; }';

			// Instruction image alignment.
			$output .= $selector . ' .wprm-recipe-instruction-image { text-align: ' . WPRM_Settings::get( 'template_instruction_image_alignment' ) . '; }';

			// List style.
			if ( 'checkbox' === WPRM_Settings::get( 'template_ingredient_list_style' ) ) {
				$output .= $selector . ' li.wprm-recipe-ingredient { list-style-type: none; }';
			} else {
				$output .= $selector . ' li.wprm-recipe-ingredient { list-style-type: ' . WPRM_Settings::get( 'template_ingredient_list_style' ) . '; }';
			}
			if ( 'checkbox' === WPRM_Settings::get( 'template_instruction_list_style' ) ) {
				$output .= $selector . ' li.wprm-recipe-instruction { list-style-type: none; }';
			} else {
				$output .= $selector . ' li.wprm-recipe-instruction { list-style-type: ' . WPRM_Settings::get( 'template_instruction_list_style' ) . '; }';
			}
		}

		// Tooltips.
		$output .= ' .tippy-box[data-theme~="wprm"] { background-color: ' . WPRM_Settings::get( 'tooltip_background_color' ) . '; color: ' . WPRM_Settings::get( 'tooltip_text_color' ) . '; }';
		$output .= ' .tippy-box[data-theme~="wprm"][data-placement^="top"] > .tippy-arrow::before { border-top-color: ' . WPRM_Settings::get( 'tooltip_background_color' ) . '; }';
		$output .= ' .tippy-box[data-theme~="wprm"][data-placement^="bottom"] > .tippy-arrow::before { border-bottom-color: ' . WPRM_Settings::get( 'tooltip_background_color' ) . '; }';
		$output .= ' .tippy-box[data-theme~="wprm"][data-placement^="left"] > .tippy-arrow::before { border-left-color: ' . WPRM_Settings::get( 'tooltip_background_color' ) . '; }';
		$output .= ' .tippy-box[data-theme~="wprm"][data-placement^="right"] > .tippy-arrow::before { border-right-color: ' . WPRM_Settings::get( 'tooltip_background_color' ) . '; }';
		$output .= ' .tippy-box[data-theme~="wprm"] a { color: ' . WPRM_Settings::get( 'tooltip_link_color' ) . '; }';

		if ( WPRM_Settings::get( 'tooltip_dropdown_styling' ) ) {
			// Until 20.0.0 the border used the background colour. An updated site keeps that until its
			// migration has copied the colour to the border setting (on the first admin page).
			$dropdown_border_color = WPRM_Settings::get( WPRM_Migrations::is_migrated_to( 'tooltip_dropdown_border_color' ) ? 'tooltip_dropdown_border_color' : 'tooltip_dropdown_background_color' );
			$output .= ' .tippy-box[data-theme~="wprm"] select { font-size: ' . intval( WPRM_Settings::get( 'tooltip_dropdown_font_size' ) ) . 'px; background-color: ' . WPRM_Settings::get( 'tooltip_dropdown_background_color' ) . '; border: 1px solid ' . $dropdown_border_color . '; color: ' . WPRM_Settings::get( 'tooltip_dropdown_text_color' ) . '; }';
		}

		// Comment ratings.
		$output .= ' .wprm-comment-rating svg { width: ' . WPRM_Settings::get( 'comment_rating_star_size' ) . 'px !important; height: ' . WPRM_Settings::get( 'comment_rating_star_size' ) . 'px !important; }';
		$output .= ' img.wprm-comment-rating { width: ' . ( 5 * WPRM_Settings::get( 'comment_rating_star_size' ) ) . 'px !important; height: ' . WPRM_Settings::get( 'comment_rating_star_size' ) . 'px !important; }';
		$output .= ' body { --comment-rating-star-color: ' . WPRM_Settings::get( 'template_color_comment_rating' ) . '; }';

		// Modal styling.
		$output .= ' body { --wprm-popup-font-size: ' . intval( WPRM_Settings::get( 'modal_font_size' ) ) . 'px; }';
		$output .= ' body { --wprm-popup-background: ' . WPRM_Settings::get( 'modal_background_color' ) . '; }';
		$output .= ' body { --wprm-popup-title: ' . WPRM_Settings::get( 'modal_title_color' ) . '; }';
		$output .= ' body { --wprm-popup-content: ' . WPRM_Settings::get( 'modal_content_color' ) . '; }';
		$output .= ' body { --wprm-popup-button-background: ' . WPRM_Settings::get( 'modal_button_background_color' ) . '; }';
		$output .= ' body { --wprm-popup-button-text: ' . WPRM_Settings::get( 'modal_button_text_color' ) . '; }';
		$output .= ' body { --wprm-popup-accent: ' . WPRM_Settings::get( 'modal_accent_color' ) . '; }';

		// Kitchen timers: the popup colors unless they have their own (timer.scss falls back to those).
		$timer_ready = WPRM_Settings::get( 'timer_ready_color' );
		$timer_accent = WPRM_Settings::get( 'modal_accent_color' );
		if ( WPRM_Settings::get( 'timer_own_colors' ) ) {
			$timer_accent = WPRM_Settings::get( 'timer_accent_color' );
			$output .= ' body { --wprm-timer-background: ' . WPRM_Settings::get( 'timer_background_color' ) . '; --wprm-timer-text: ' . WPRM_Settings::get( 'timer_text_color' ) . '; --wprm-timer-accent: ' . $timer_accent . '; }';
		}
		$output .= ' body { --wprm-timer-ready: ' . $timer_ready . '; --wprm-timer-ready-text: ' . WPRM_Tip::get_contrast_color( $timer_ready ) . '; --wprm-timer-accent-text: ' . WPRM_Tip::get_contrast_color( $timer_accent ) . '; }';

		// Allow add-ons to hook in.
		$output = apply_filters( 'wprm_custom_css', $output, $type, $selector );

		// Custom recipe CSS.
		if ( 'print' !== $type ) {
			$output .= WPRM_Settings::get( 'recipe_css' );
		}

		return $output;
	}
}

WPRM_Assets::init();
