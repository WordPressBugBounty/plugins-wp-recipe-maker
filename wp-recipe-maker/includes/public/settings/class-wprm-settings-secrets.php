<?php
/**
 * Which settings hold keys, passwords and connections.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/settings
 */

/**
 * Which settings hold keys, passwords and connections. The Settings page masks them, Review
 * and History only say "Replaced", an export leaves them out and an import never takes them
 * from a file (docs/plans/archive/20.0.0-settings-page.md, sections 3.4 and 3.9).
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/settings
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Settings_Secrets {

	/**
	 * Setting ids that are keys, passwords, tokens or connections.
	 *
	 * @since    20.0.0
	 * @return   array
	 */
	public static function get_ids() {
		$ids = array(
			'license_premium',
			'license_pro',
			'license_elite',
			'jupiter_access_token',
			'integration_smartwithfood_token',
			'microlink_api_key',
			'amazon_credential_id',
			'amazon_credential_secret',
			'amazon_access_key',
			'amazon_secret_key',
			'translate_api_key',
			'recipe_submission_recaptcha_secret_key',
			'metadata_youtube_api_key',
			'embed_api_secret_key',
			'kitchen_connection',
		);

		// License keys of every bundle, also ones added later.
		foreach ( array_keys( WPRM_Settings::get_details() ) as $id ) {
			if ( 0 === strpos( $id, 'license_' ) && 'license_allow_tracking' !== $id ) {
				$ids[] = $id;
			}
		}

		$ids = apply_filters( 'wprm_settings_secret_ids', $ids );

		return array_values( array_unique( array_filter( (array) $ids, 'is_string' ) ) );
	}

	/**
	 * Whether a setting is a key, password or connection.
	 *
	 * @since    20.0.0
	 * @param    string $id Setting id.
	 * @return   bool
	 */
	public static function is_secret( $id ) {
		return in_array( $id, self::get_ids(), true );
	}

	/**
	 * Setting ids an import never takes from a file: keys, the license and connections, and
	 * what the Tools page export leaves out (filter wprm_settings_export_exclusions).
	 *
	 * @since    20.0.0
	 * @return   array
	 */
	public static function get_never_imported_ids() {
		$excluded = apply_filters( 'wprm_settings_export_exclusions', array( 'license_premium', 'license_pro', 'license_elite' ) );

		return array_values( array_unique( array_merge( self::get_ids(), (array) $excluded ) ) );
	}
}
