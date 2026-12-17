<?php
/**
 * Tooltip dropdowns: the border now uses Dropdown Border Color.
 *
 * Until 20.0.0 the border was drawn in the Dropdown Background Color and the border setting did
 * nothing. Copy the background colour to the border setting once, so an existing site keeps the
 * look it had and the setting shows the colour that is on the site.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin/migrations
 */

$background_color = WPRM_Settings::get( 'tooltip_dropdown_background_color' );
$migrated = true;

if ( WPRM_Settings::get( 'tooltip_dropdown_border_color' ) !== $background_color ) {
	WPRM_Settings::update_settings( array(
		'tooltip_dropdown_border_color' => $background_color,
	) );

	// Not saved (another save was busy): try again on the next admin page.
	$migrated = ! WPRM_Settings::get_last_update_error();
}

if ( $migrated ) {
	WPRM_Migrations::set_migrated_to( 'tooltip_dropdown_border_color' );
}
