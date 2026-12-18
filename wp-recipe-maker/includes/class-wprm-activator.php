<?php
/**
 * Fired during plugin activation.
 *
 * @link       https://bootstrapped.ventures
 * @since      1.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes
 */

/**
 * Fired during plugin activation.
 *
 * This class defines all code necessary to run during the plugin's activation.
 *
 * @since      1.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Activator {

	/**
	 * Execute this on activation of the plugin.
	 *
	 * @since    1.0.0
	 * @param    bool $network_wide Whether the plugin is activated for the whole network.
	 */
	public static function activate( $network_wide = false ) {
		// A site without any WP Recipe Maker data is a new site: recorded before anything is
		// written (docs/plans/archive/20.0.0-onboarding.md, 2.1). The default terms below are no data.
		if ( class_exists( 'WPRM_Onboarding' ) ) {
			WPRM_Onboarding::activated( (bool) $network_wide );
		}

		// Set up recipe taxonomies.
		WPRM_Post_Type::register_post_type();
		WPRM_Taxonomies::register_taxonomies();
		WPRM_Taxonomies::insert_default_taxonomy_terms();
	}
}
