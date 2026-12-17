<?php
/**
 * Common batch screen. A start label requires confirmation before the first request.
 *
 * @package WP_Recipe_Maker
 */

$next_page = isset( $next_page ) ? $next_page : 'wprm_manage';
$next_label = isset( $next_label ) ? $next_label : __( 'Manage recipes', 'wp-recipe-maker' );
if ( 0 === strpos( $next_page, 'wprm_manage' ) && ! current_user_can( WPRM_Settings::get( 'features_manage_access' ) ) ) {
	$next_page = 'wprm_tools';
	$next_label = __( 'Back to Tools', 'wp-recipe-maker' );
}
$result = isset( $result ) ? $result : __( 'Processing complete.', 'wp-recipe-maker' );
?>
<div class="wrap wprm-tools wprm-tools-task">
	<a class="wprm-tools-back" href="<?php echo esc_url( admin_url( 'admin.php?page=wprm_tools' ) ); ?>"><span aria-hidden="true">←</span> <?php esc_html_e( 'Tools', 'wp-recipe-maker' ); ?></a>
	<h1><?php echo esc_html( $tool_title ); ?></h1>
	<hr class="wp-header-end" />
	<section class="wprm-tools-body" data-state="ready">
		<div class="wprm-tools-header">
			<h2 id="wprm-tools-state" tabindex="-1" aria-live="polite" aria-atomic="true"
				data-running="<?php esc_attr_e( 'In progress', 'wp-recipe-maker' ); ?>"
				data-stopped="<?php esc_attr_e( 'Stopped', 'wp-recipe-maker' ); ?>"
				data-complete="<?php esc_attr_e( 'Completed', 'wp-recipe-maker' ); ?>"
				data-warning="<?php esc_attr_e( 'Review results', 'wp-recipe-maker' ); ?>">
				<?php esc_html_e( 'Before you start', 'wp-recipe-maker' ); ?>
			</h2>
			<span class="wprm-tools-scope"><?php echo esc_html( $scope ); ?></span>
		</div>
		<p class="wprm-tools-description"><?php echo esc_html( $tool_description ); ?></p>
		<?php if ( isset( $start_label ) && $total ) : ?>
			<?php if ( isset( $tool_settings ) || isset( $tool_options ) ) : ?>
				<?php include __DIR__ . '/settings.php'; ?>
			<?php endif; ?>
			<div class="wprm-tools-actions">
				<button type="button" class="button button-primary button-compact" id="wprm-tools-start"><?php echo esc_html( $start_label ); ?></button>
				<a href="<?php echo esc_url( admin_url( 'admin.php?page=wprm_tools' ) ); ?>"><?php esc_html_e( 'Cancel', 'wp-recipe-maker' ); ?></a>
			</div>
		<?php endif; ?>
		<div class="wprm-tools-progress" role="progressbar" aria-label="<?php echo esc_attr( $tool_title ); ?>">
			<?php
			$progress_bar_type = 'tools';
			include WPRM_DIR . 'templates/admin/progress-bar.php';
			?>
		</div>
		<p class="wprm-tools-working"><?php esc_html_e( 'Keep this page open until processing finishes.', 'wp-recipe-maker' ); ?></p>
		<div role="status" aria-atomic="true">
			<div id="wprm-tools-finished">
				<p id="wprm-tools-result"><?php echo esc_html( $total ? $result : __( 'No items to process.', 'wp-recipe-maker' ) ); ?></p>
				<a class="button button-primary button-compact" href="<?php echo esc_url( admin_url( 'admin.php?page=' . $next_page ) ); ?>"><?php echo esc_html( $next_label ); ?></a>
				<?php if ( isset( $parent_repair ) ) : ?>
					<a id="wprm-tools-repair" hidden href="<?php echo esc_url( admin_url( 'admin.php?page=wprm_finding_parents' ) ); ?>"><?php esc_html_e( 'Find parent posts', 'wp-recipe-maker' ); ?></a>
				<?php endif; ?>
			</div>
		</div>
		<noscript><?php esc_html_e( 'Enable JavaScript to run this tool.', 'wp-recipe-maker' ); ?></noscript>
	</section>
	<?php if ( empty( $video ) ) : ?>
		<div id="wprm-tools-report"></div>
	<?php endif; ?>
</div>
