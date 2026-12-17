<?php
/**
 * Progress and results for a plugin conversion.
 *
 * @package WP_Recipe_Maker
 */
?>
<div class="wrap wprm-import">
	<h1><?php echo esc_html( $importer->get_name() ); ?></h1>
	<section class="wprm-import-panel wprm-import-status" role="status">
		<h2 id="wprm-import-state"><?php esc_html_e( 'Converting recipes', 'wp-recipe-maker' ); ?></h2>
		<p id="wprm-import-note"><?php esc_html_e( 'Keep this page open until conversion finishes.', 'wp-recipe-maker' ); ?></p>
		<?php
		$progress_bar_type = 'import';
		include WPRM_DIR . 'templates/admin/progress-bar.php';
		?>
		<p id="wprm-import-summary"></p>
		<div id="wprm-import-skipped"></div>
		<div class="wprm-import-actions" style="display: none">
			<a href="<?php echo esc_url( admin_url( 'admin.php?page=wprm_import_overview' ) ); ?>" class="button button-primary" id="wprm-import-finished"><?php esc_html_e( 'Review imported recipes', 'wp-recipe-maker' ); ?></a>
			<a href="<?php echo esc_url( add_query_arg( 'from', $importer_uid, admin_url( 'admin.php?page=wprm_import' ) ) ); ?>"><?php esc_html_e( 'Check remaining recipes', 'wp-recipe-maker' ); ?></a>
		</div>
	</section>
</div>
