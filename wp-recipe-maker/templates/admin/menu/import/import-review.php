<section class="wprm-import-panel" id="wprm-import-review">
	<header>
		<h2><?php esc_html_e( 'Review imported recipes', 'wp-recipe-maker' ); ?></h2>
		<p><?php esc_html_e( 'Check each recipe in its post, especially ingredient amounts, units and names. Mark it as checked to remove it from this list.', 'wp-recipe-maker' ); ?></p>
		<?php if ( class_exists( 'WPRM_Recipe_Checks' ) && current_user_can( WPRM_Settings::get( 'features_manage_access' ) ) ) : ?>
			<p><a href="<?php echo esc_url( admin_url( 'admin.php?page=wprm_manage#/recipe-checks' ) ); ?>"><?php esc_html_e( 'Review published recipes for missing photos, ingredients and instructions.', 'wp-recipe-maker' ); ?></a></p>
		<?php endif; ?>
		<?php if ( current_user_can( WPRM_Settings::get( 'features_tools_access' ) ) ) : ?>
			<p><?php esc_html_e( 'Missing posts or ratings?', 'wp-recipe-maker' ); ?> <a href="<?php echo esc_url( admin_url( 'admin.php?page=wprm_tools' ) ); ?>"><?php esc_html_e( 'Run Find Parents first, then Find Ratings.', 'wp-recipe-maker' ); ?></a></p>
		<?php endif; ?>
	</header>
	<?php foreach ( $imported_recipes as $uid => $source ) : ?>
	<form class="wprm-import-selection" method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
		<input type="hidden" name="action" value="wprm_check_imported_recipes">
		<input type="hidden" name="importer" value="<?php echo esc_attr( $uid ); ?>">
		<?php wp_nonce_field( 'wprm_check_imported_recipes', 'wprm_check_imported_recipes', false ); ?>
		<table class="wprm-import-recipes">
			<thead>
				<tr>
					<th><input type="checkbox" class="wprm-import-all" aria-label="<?php esc_attr_e( 'Select all recipes in this list', 'wp-recipe-maker' ); ?>"></th>
					<th><?php echo esc_html( $source['name'] ); ?></th>
					<th><?php esc_html_e( 'Parent post', 'wp-recipe-maker' ); ?></th>
				</tr>
			</thead>
			<tbody>
				<?php foreach ( $source['recipes'] as $post ) :
					$recipe = WPRM_Recipe_Manager::get_recipe( $post );
					if ( ! $recipe ) {
						continue;
					}
					$parent_id = $recipe->parent_post_id();
					?>
					<tr>
						<td><input type="checkbox" name="recipes[]" value="<?php echo esc_attr( $recipe->id() ); ?>" aria-label="<?php echo esc_attr( wp_strip_all_tags( $recipe->name() ) ); ?>"></td>
						<td><button type="button" class="button-link wprm-import-recipes-actions-edit" data-id="<?php echo esc_attr( $recipe->id() ); ?>"><span class="screen-reader-text"><?php esc_html_e( 'Edit recipe', 'wp-recipe-maker' ); ?> </span><?php echo esc_html( $recipe->name() ); ?></button></td>
						<td>
							<?php if ( $parent_id ) : ?>
								<a href="<?php echo esc_url( get_permalink( $parent_id ) ); ?>" target="_blank" rel="noopener"><?php echo esc_html( get_the_title( $parent_id ) ); ?></a>
								<?php if ( get_edit_post_link( $parent_id ) ) : ?>
									<a href="<?php echo esc_url( get_edit_post_link( $parent_id ) ); ?>" target="_blank" rel="noopener"><?php esc_html_e( 'Edit post', 'wp-recipe-maker' ); ?></a>
								<?php endif; ?>
							<?php else : ?>
								<?php esc_html_e( 'No parent post found', 'wp-recipe-maker' ); ?>
							<?php endif; ?>
						</td>
					</tr>
				<?php endforeach; ?>
			</tbody>
		</table>
		<?php $submit_label = __( 'Mark as checked', 'wp-recipe-maker' ); ?>
		<?php require WPRM_DIR . 'templates/admin/menu/import/selection-bar.php'; ?>
	</form>
	<?php endforeach; ?>
</section>
