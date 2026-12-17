<?php
/**
 * Review a source before converting recipes.
 *
 * @package WP_Recipe_Maker
 */

$uid = isset( $_GET['from'] ) ? sanitize_title( wp_unslash( $_GET['from'] ) ) : '';
$page = isset( $_GET['p'] ) ? max( 0, intval( $_GET['p'] ) ) : 0;
$importer = self::get_importer( $uid );
$error = isset( $_GET['error'] ) ? sanitize_text_field( wp_unslash( $_GET['error'] ) ) : '';
?>
<div class="wrap wprm-import">
	<a href="<?php echo esc_url( admin_url( 'admin.php?page=wprm_import_overview' ) ); ?>"><?php esc_html_e( 'Back to import recipes', 'wp-recipe-maker' ); ?></a>
	<?php if ( ! $importer ) : ?>
		<p class="wprm-import-error" role="alert"><?php esc_html_e( 'This import source is unavailable. Choose another source.', 'wp-recipe-maker' ); ?></p>
	<?php else :
		$base = add_query_arg( 'from', $uid, admin_url( 'admin.php?page=wprm_import' ) );
		$has_search = method_exists( $importer, 'get_recipes_search' );
		$search = $has_search && isset( $_GET['s'] ) ? sanitize_text_field( wp_unslash( $_GET['s'] ) ) : '';
		$recipes = '' !== $search ? $importer->get_recipes_search( $search ) : $importer->get_recipes( $page );
		$has_links = array_filter( array_column( $recipes, 'url' ) );
		$total = '' !== $search ? count( $recipes ) : intval( $importer->get_recipe_count() );
		$settings = apply_filters( 'wprm_import_settings_' . $uid, $importer->get_settings_html() );
		?>
		<div class="wprm-import-heading">
			<h1><?php
				// translators: %s: source plugin name.
				printf( esc_html__( 'Import from %s', 'wp-recipe-maker' ), esc_html( $importer->get_name() ) );
			?></h1>
			<?php if ( $total && $importer->can_describe() && WPRM_Onboarding::can_use_home() ) : ?>
				<a class="button" href="<?php echo esc_url( admin_url( 'admin.php?page=wprecipemaker#/import/' . $uid ) ); ?>"><?php esc_html_e( 'Compare one recipe', 'wp-recipe-maker' ); ?></a>
			<?php endif; ?>
		</div>
		<?php if ( $error ) : ?>
			<p class="wprm-import-error" role="alert"><?php echo esc_html( $error ); ?></p>
		<?php endif; ?>
		<?php if ( $has_search ) : ?>
			<form class="wprm-import-actions" role="search" action="<?php echo esc_url( admin_url( 'admin.php' ) ); ?>">
				<input type="hidden" name="page" value="wprm_import">
				<input type="hidden" name="from" value="<?php echo esc_attr( $uid ); ?>">
				<input type="search" name="s" aria-label="<?php esc_attr_e( 'Search recipes', 'wp-recipe-maker' ); ?>" placeholder="<?php esc_attr_e( 'Search recipes', 'wp-recipe-maker' ); ?>" value="<?php echo esc_attr( $search ); ?>">
				<button class="button"><?php esc_html_e( 'Search', 'wp-recipe-maker' ); ?></button>
				<?php if ( '' !== $search ) : ?>
					<a href="<?php echo esc_url( $base ); ?>"><?php esc_html_e( 'Clear search', 'wp-recipe-maker' ); ?></a>
				<?php endif; ?>
			</form>
		<?php endif; ?>
		<?php if ( $recipes ) : ?>
			<form class="wprm-import-selection wprm-import-bulk" method="post" action="<?php echo esc_url( admin_url( 'admin.php?page=wprm_importing' ) ); ?>">
				<input type="hidden" name="action" value="wprm_import_recipes">
				<input type="hidden" name="importer" value="<?php echo esc_attr( $uid ); ?>">
				<?php wp_nonce_field( 'wprm_import_recipes', 'wprm_import_recipes', false ); ?>
				<div class="wprm-import-panel wprm-import-options">
					<?php require WPRM_DIR . 'templates/admin/menu/import/import-warning.php'; ?>
					<?php if ( $settings ) : ?>
						<details class="wprm-import-settings" open>
							<summary><?php esc_html_e( 'Import settings', 'wp-recipe-maker' ); ?></summary>
							<?php echo $settings; // Importer-provided form controls. ?>
						</details>
					<?php endif; ?>
				</div>
				<div class="wprm-import-panel">
					<table class="wprm-import-recipes">
						<thead><tr>
							<th><input type="checkbox" class="wprm-import-all" aria-label="<?php esc_attr_e( 'Select all recipes on this page', 'wp-recipe-maker' ); ?>"></th>
							<th><?php
								// translators: %d: number of recipes on this page.
								printf( esc_html( _n( '%d recipe on this page', '%d recipes on this page', count( $recipes ), 'wp-recipe-maker' ) ), count( $recipes ) );
							?>
								<?php if ( ! $has_links ) : ?>
									<span class="wprm-import-muted"><?php esc_html_e( 'No post links available', 'wp-recipe-maker' ); ?></span>
								<?php endif; ?>
							</th>
						</tr></thead>
						<tbody>
							<?php foreach ( $recipes as $id => $recipe ) :
								$name = $recipe['name'] ? $recipe['name'] : __( 'Untitled recipe', 'wp-recipe-maker' );
								?>
								<tr>
									<td><input type="checkbox" name="recipes[]" value="<?php echo esc_attr( $id ); ?>" aria-label="<?php echo esc_attr( $name ); ?>"></td>
									<td>
										<?php if ( $recipe['url'] ) : ?>
											<a href="<?php echo esc_url( $recipe['url'] ); ?>" target="_blank" rel="noopener"><?php echo esc_html( $name ); ?></a>
										<?php else : ?>
											<?php echo esc_html( $name ); ?>
											<?php if ( $has_links ) : ?>
												<span class="wprm-import-muted"><?php esc_html_e( 'No post link available', 'wp-recipe-maker' ); ?></span>
											<?php endif; ?>
										<?php endif; ?>
									</td>
								</tr>
							<?php endforeach; ?>
						</tbody>
					</table>
					<?php $submit_label = __( 'Convert selected recipes', 'wp-recipe-maker' ); ?>
					<?php require WPRM_DIR . 'templates/admin/menu/import/selection-bar.php'; ?>
				</div>
			</form>
		<?php else : ?>
			<p class="wprm-import-panel wprm-import-row"><?php esc_html_e( 'No recipes found.', 'wp-recipe-maker' ); ?></p>
		<?php endif; ?>
		<?php if ( '' === $search && ( $page || $total > count( $recipes ) ) ) : ?>
			<nav class="wprm-import-actions">
				<?php if ( $page ) : ?>
					<a href="<?php echo esc_url( $base ); ?>"><?php esc_html_e( 'First page', 'wp-recipe-maker' ); ?></a>
					<a href="<?php echo esc_url( add_query_arg( 'p', $page - 1, $base ) ); ?>"><?php esc_html_e( 'Previous page', 'wp-recipe-maker' ); ?></a>
				<?php endif; ?>
				<?php if ( $recipes && $total > count( $recipes ) && ( ! $page || $importer->get_recipes( $page + 1 ) ) ) : ?>
					<a href="<?php echo esc_url( add_query_arg( 'p', $page + 1, $base ) ); ?>"><?php esc_html_e( 'Next page', 'wp-recipe-maker' ); ?></a>
				<?php endif; ?>
				<?php esc_html_e( 'Only the current page can be selected.', 'wp-recipe-maker' ); ?>
			</nav>
		<?php endif; ?>
	<?php endif; ?>
</div>
