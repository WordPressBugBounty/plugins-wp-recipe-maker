<?php
/**
 * Local analytics and reports.
 *
 * @package WP_Recipe_Maker
 */

$enabled = WPRM_Settings::get( 'analytics_enabled' );
$settings_url = WPRM_Settings_Page::get_user_url( 'analytics_enabled' );
if ( $enabled ) {
	$week = WPRM_Analytics::get_chart_data( 7, 1, current_datetime() );
	wp_localize_script( 'wprm-admin', 'wprm_report_week', $week['per_day'] );
}
?>
<div class="wrap wprm-reports">
	<hr class="wp-header-end">
	<div class="wprm-report-heading">
		<h1><?php esc_html_e( 'Reports', 'wp-recipe-maker' ); ?></h1>
		<?php if ( $settings_url ) : ?>
			<a href="<?php echo esc_url( $settings_url ); ?>"><?php esc_html_e( 'Analytics settings', 'wp-recipe-maker' ); ?></a>
		<?php endif; ?>
	</div>
	<section class="wprm-report-panel">
		<div class="wprm-report-bar">
			<h2><?php esc_html_e( 'Local analytics', 'wp-recipe-maker' ); ?></h2>
			<?php if ( current_user_can( WPRM_Settings::get( 'features_manage_access' ) ) ) : ?>
				<a href="<?php echo esc_url( admin_url( 'admin.php?page=wprm_manage#/analytics' ) ); ?>"><?php esc_html_e( 'View action log', 'wp-recipe-maker' ); ?></a>
			<?php endif; ?>
		</div>
		<?php if ( ! $enabled ) : ?>
			<p class="wprm-report-content"><?php esc_html_e( 'Local analytics is off. You can still report on saved data, but new actions are not recorded.', 'wp-recipe-maker' ); ?></p>
		<?php elseif ( $week['total'] ) : ?>
			<div id="wprm-report-week"></div>
		<?php else : ?>
			<p class="wprm-report-content"><?php esc_html_e( 'No actions recorded in the last 7 days. New actions appear here after visitors interact with recipes and allow tracking.', 'wp-recipe-maker' ); ?></p>
		<?php endif; ?>
	</section>
	<div class="wprm-report-options">
		<section class="wprm-report-panel wprm-report-content">
			<h2><?php esc_html_e( 'Recipe interactions', 'wp-recipe-maker' ); ?></h2>
			<p><?php esc_html_e( 'Compare interactions, prints and visitors for each recipe over 7, 31 or 365 days. Only actions still stored on this site are included.', 'wp-recipe-maker' ); ?></p>
			<a href="<?php echo esc_url( admin_url( 'admin.php?page=wprm_report_recipe_interactions' ) ); ?>" class="button button-primary button-compact" id="report_recipe_interactions"><?php esc_html_e( 'Generate interactions report', 'wp-recipe-maker' ); ?></a>
		</section>
		<?php do_action( 'wprm_reports' ); ?>
	</div>
</div>
