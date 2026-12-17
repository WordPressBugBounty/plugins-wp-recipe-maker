<?php
/**
 * Template for recipe interactions report.
 *
 * @link       https://bootstrapped.ventures
 * @since      9.5.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/templates/admin/menu/reports
 */
?>

<div class="wrap wprm-reports">
	<hr class="wp-header-end">
	<a class="wprm-report-back" href="<?php echo esc_url( admin_url( 'admin.php?page=wprm_reports' ) ); ?>">&larr; <?php esc_html_e( 'Reports', 'wp-recipe-maker' ); ?></a>
	<div class="wprm-report-heading">
		<h1><?php esc_html_e( 'Recipe interactions', 'wp-recipe-maker' ); ?></h1>
		<?php if ( $report_finished ) : ?>
			<a class="button button-compact" href="<?php echo esc_url( admin_url( 'admin.php?page=wprm_report_recipe_interactions' ) ); ?>"><?php esc_html_e( 'Regenerate report', 'wp-recipe-maker' ); ?></a>
		<?php endif; ?>
	</div>
	<?php if ( ! $report_finished ) : ?>
		<div class="wprm-report-panel wprm-report-content" role="status">
			<?php
			// translators: %d is the number of recipes to process.
			printf( esc_html( _n( 'Checking %d recipe…', 'Checking %d recipes…', count( $posts ), 'wp-recipe-maker' ) ), count( $posts ) );
			$progress_bar_type = 'reports';
			include WPRM_DIR . 'templates/admin/progress-bar.php';
			?>
		</div>
	<?php elseif ( false === $rows ) : ?>
		<p class="wprm-report-panel wprm-report-content"><?php esc_html_e( 'These results are incomplete or have been replaced. Regenerate the report to see current data.', 'wp-recipe-maker' ); ?></p>
	<?php else : ?>
		<div id="wprm-reports-recipe-interactions"><?php esc_html_e( 'Loading…', 'wp-recipe-maker' ); ?></div>
	<?php endif; ?>
</div>
