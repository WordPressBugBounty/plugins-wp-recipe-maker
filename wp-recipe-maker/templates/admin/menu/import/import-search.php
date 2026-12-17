<?php
/**
 * Search post content in batches.
 *
 * @package WP_Recipe_Maker
 */

$uid = isset( $_GET['from'] ) ? sanitize_title( wp_unslash( $_GET['from'] ) ) : '';
$page = isset( $_GET['p'] ) ? max( 0, intval( $_GET['p'] ) ) : 0;
$importer = self::get_importer( $uid );
?>
<div class="wrap wprm-import">
	<a href="<?php echo esc_url( admin_url( 'admin.php?page=wprm_import_overview' ) ); ?>"><?php esc_html_e( 'Back to import recipes', 'wp-recipe-maker' ); ?></a>
	<h1><?php esc_html_e( 'Search posts and pages', 'wp-recipe-maker' ); ?></h1>
	<?php if ( ! $importer || ! $importer->requires_search() ) : ?>
		<p class="wprm-import-error" role="alert"><?php esc_html_e( 'Choose a source that supports searching posts and pages.', 'wp-recipe-maker' ); ?></p>
	<?php else :
		$result = $importer->search_recipes( $page );
		$count = intval( $result['recipes'] );
		?>
		<section class="wprm-import-panel wprm-import-status" role="status">
			<h2><?php echo esc_html( $importer->get_name() ); ?></h2>
			<p><?php
				// translators: %d: number of recipes found.
				printf( esc_html( _n( '%d recipe found', '%d recipes found', $count, 'wp-recipe-maker' ) ), $count );
			?></p>
			<?php if ( ! $result['finished'] ) :
				$next = add_query_arg( array( 'from' => $uid, 'p' => $page + 1 ), admin_url( 'admin.php?page=wprm_import_search' ) );
				?>
				<p><?php esc_html_e( 'Keep this page open while the search continues.', 'wp-recipe-maker' ); ?></p>
				<noscript><a href="<?php echo esc_url( $next ); ?>"><?php esc_html_e( 'Continue searching', 'wp-recipe-maker' ); ?></a></noscript>
				<script>window.location.replace(<?php echo wp_json_encode( $next ); ?>);</script>
			<?php elseif ( $count ) : ?>
				<p><?php esc_html_e( 'Search complete. Review the matches and choose which recipes to convert. Nothing has been converted yet.', 'wp-recipe-maker' ); ?></p>
				<a class="button button-primary" href="<?php echo esc_url( add_query_arg( array( 'from' => $uid, 'p' => 0 ), admin_url( 'admin.php?page=wprm_import' ) ) ); ?>"><?php esc_html_e( 'Review and select recipes', 'wp-recipe-maker' ); ?></a>
			<?php else : ?>
				<p><?php esc_html_e( 'Search complete. Check which plugin or shortcode you used and try another source.', 'wp-recipe-maker' ); ?></p>
			<?php endif; ?>
		</section>
	<?php endif; ?>
</div>
