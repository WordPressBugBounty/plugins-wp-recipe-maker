<?php
/**
 * What the Settings page offers after a save: refreshing the permalinks, and a reminder to
 * clear the page cache.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/settings
 */

/**
 * What the Settings page offers after a save (the saved notice): which settings change the
 * rewrite rules, the refresh itself, and the page cache plugin that is active, if any. Nothing
 * here runs by itself on a save: the admin presses the button.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/settings
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Settings_Follow_Up {

	/**
	 * Register actions and filters.
	 *
	 * @since    20.0.0
	 */
	public static function init() {
		add_filter( 'wprm_settings_page_data', array( __CLASS__, 'page_data' ) );
	}

	/**
	 * Add what the saved notice needs to the page data.
	 *
	 * @since    20.0.0
	 * @param    array $data Page data.
	 * @return   array
	 */
	public static function page_data( $data ) {
		$data['follow_up'] = array(
			'rewrite_ids' => self::get_rewrite_ids(),
			'cache_plugin' => self::get_cache_plugin(),
		);

		// Who and where, for the copy of unsaved changes the page keeps in the browser (per site and user).
		$data['site']['user'] = get_current_user_id();
		$data['site']['blog'] = get_current_blog_id();

		// The two tools a save can call for, when this admin may use the Tools pages.
		if ( current_user_can( WPRM_Settings::get( 'features_tools_access' ) ) ) {
			$data['urls']['refresh_video_metadata'] = admin_url( 'admin.php?page=wprm_refresh_video_metadata' );
			$data['urls']['find_parents'] = admin_url( 'admin.php?page=wprm_finding_parents' );
		}
		return $data;
	}

	/**
	 * The settings whose saved value changes the site's rewrite rules, so a new value only works
	 * after the rules are built again. Found in the code that registers WPRM's rewrites:
	 *
	 * - WPRM_Post_Type::register_post_type(): post_type_structure (a public post type has
	 *   rewrite rules), post_type_slug (their slug) and post_type_has_archive (the archive's rule).
	 * - WPRM_Taxonomies::get_taxonomies_to_register(): metadata_suitablefordiet registers or drops
	 *   the Diets taxonomy, which only has rewrite rules when its archive pages are on.
	 *
	 * Not in the list: print_slug (WPRM_Print::print_page() matches the address itself on init,
	 * without a rewrite rule, so a new print slug works right away), the recipe collections and
	 * nutrition ingredient types (registered without rewrites) and the taxonomies' own slugs and
	 * archives (edited on Manage, which refreshes the rules itself).
	 *
	 * @since    20.0.0
	 * @return   array Setting ids.
	 */
	public static function get_rewrite_ids() {
		$ids = array( 'post_type_structure', 'post_type_slug', 'post_type_has_archive' );

		$custom = get_option( 'wprm_custom_taxonomies', array() );
		if ( is_array( $custom ) && ! empty( $custom['wprm_suitablefordiet']['archive'] ) ) {
			$ids[] = 'metadata_suitablefordiet';
		}

		return apply_filters( 'wprm_settings_rewrite_ids', $ids );
	}

	/**
	 * Build the rewrite rules again, as visiting Settings > Permalinks does. This request
	 * registered WPRM's post type and taxonomies on init with the settings as saved now, so the
	 * rules follow the new values. The .htaccess file is not touched (WordPress's own rules in it
	 * do not depend on these settings).
	 *
	 * @since    20.0.0
	 * @return   bool Whether the rules are there (or not needed, with plain permalinks).
	 */
	public static function refresh_permalinks() {
		flush_rewrite_rules( false );

		if ( ! get_option( 'permalink_structure' ) ) {
			return true;
		}

		$rules = get_option( 'rewrite_rules' );
		return is_array( $rules ) && ! empty( $rules );
	}

	/**
	 * The page cache plugin that is active, by its own constant, function or class.
	 * Autoptimize is not a page cache and is left out.
	 *
	 * @since    20.0.0
	 * @return   string Its name, or an empty string.
	 */
	public static function get_cache_plugin() {
		$plugins = array(
			'WP Rocket' => defined( 'WP_ROCKET_VERSION' ) || function_exists( 'rocket_clean_domain' ),
			'LiteSpeed Cache' => defined( 'LSCWP_V' ) || class_exists( 'LiteSpeed\Core' ),
			'W3 Total Cache' => defined( 'W3TC' ) || function_exists( 'w3tc_flush_all' ),
			'WP Super Cache' => function_exists( 'wp_cache_clear_cache' ) || defined( 'WPCACHEHOME' ),
			'Speed Optimizer' => defined( 'SiteGround_Optimizer\VERSION' ) || function_exists( 'sg_cachepress_purge_cache' ),
			'WP Fastest Cache' => class_exists( 'WpFastestCache' ) || defined( 'WPFC_WP_PLUGIN_DIR' ),
			'Cache Enabler' => class_exists( 'Cache_Enabler' ) || defined( 'CACHE_ENABLER_VERSION' ),
			'WP-Optimize' => self::wp_optimize_page_cache(),
		);

		$name = '';
		foreach ( $plugins as $plugin => $active ) {
			if ( $active ) {
				$name = $plugin;
				break;
			}
		}

		return (string) apply_filters( 'wprm_settings_cache_plugin', $name );
	}

	/**
	 * Whether WP-Optimize's page cache is on. WP-Optimize also does database clean-ups and image
	 * compression without caching pages, so being active is not enough.
	 *
	 * @since    20.0.0
	 * @return   bool
	 */
	private static function wp_optimize_page_cache() {
		if ( ! function_exists( 'WP_Optimize' ) ) {
			return false;
		}
		$optimize = WP_Optimize();
		if ( ! is_object( $optimize ) || ! method_exists( $optimize, 'get_page_cache' ) ) {
			return false;
		}
		$cache = $optimize->get_page_cache();
		return is_object( $cache ) && method_exists( $cache, 'is_enabled' ) && $cache->is_enabled();
	}
}

WPRM_Settings_Follow_Up::init();
