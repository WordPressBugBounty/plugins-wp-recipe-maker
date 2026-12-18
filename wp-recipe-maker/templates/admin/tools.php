<?php
/**
 * Tools available on this site.
 *
 * @package WP_Recipe_Maker
 */

$admin = current_user_can( 'manage_options' );
$intro = WPRM_Onboarding::can_use_home() && WPRM_Onboarding::can( 'create_recipes' );
$amazon = class_exists( 'WPRMP_Amazon_Api_Creators' ) || class_exists( 'WPRMP_Amazon_Api' );
$ultimate = class_exists( 'WPUltimateRecipe' );
global $wpdb;
$table = $wpdb->prefix . 'mv_creations';
$create = $table === $wpdb->get_var( $wpdb->prepare( 'SHOW TABLES LIKE %s', $table ) );

// Each link opens the tool with its scope and, for changes, a separate start button.
$tool = static function ( $page, $title, $description, $action ) {
	?>
	<div class="wprm-tools-panel">
		<div>
			<h3><?php echo esc_html( $title ); ?></h3>
			<p><?php echo esc_html( $description ); ?></p>
		</div>
		<a class="button button-compact" href="<?php echo esc_url( admin_url( 'admin.php?page=wprm_' . $page ) ); ?>" aria-label="<?php echo esc_attr( $action . ' — ' . $title ); ?>"><?php echo esc_html( $action ); ?></a>
	</div>
	<?php
};
?>
<div class="wrap wprm-tools wprm-tools-page">
	<div class="wprm-tools-header">
		<h1><?php esc_html_e( 'Tools', 'wp-recipe-maker' ); ?></h1>
		<label class="wprm-tools-search" hidden>
			<span class="dashicons dashicons-search" aria-hidden="true"></span>
			<span class="screen-reader-text"><?php esc_html_e( 'Search tools', 'wp-recipe-maker' ); ?></span>
			<input type="search" placeholder="<?php esc_attr_e( 'Search tools', 'wp-recipe-maker' ); ?>" />
		</label>
	</div>
	<hr class="wp-header-end" />
	<div id="wprm-tools-notices"></div>
	<div role="status" id="wprm-tools-matches" data-count="<?php esc_attr_e( 'Matching tools: %count%', 'wp-recipe-maker' ); ?>" data-empty="<?php esc_attr_e( 'No tools found. Try a different search.', 'wp-recipe-maker' ); ?>"></div>
	<div class="wprm-tools-columns">
		<div>
			<section>
				<h2><span class="dashicons dashicons-heart" aria-hidden="true"></span><?php esc_html_e( 'Troubleshooting', 'wp-recipe-maker' ); ?></h2>
				<div class="wprm-tools-panel">
					<div>
						<h3><?php esc_html_e( 'Health Check', 'wp-recipe-maker' ); ?></h3>
						<p><?php esc_html_e( 'Check recipes, posts and pages for problems. This can take a few minutes.', 'wp-recipe-maker' ); ?></p>
					</div>
					<a class="button button-primary button-compact" href="<?php echo esc_url( admin_url( 'admin.php?page=wprm_health_check' ) ); ?>"><?php esc_html_e( 'Run Health Check', 'wp-recipe-maker' ); ?></a>
				</div>
				<?php if ( $admin ) : ?>
					<div class="wprm-tools-panel">
						<div>
							<h3><?php esc_html_e( 'Debug information', 'wp-recipe-maker' ); ?></h3>
							<p><?php esc_html_e( 'Download site details for support. Review the JSON file before sharing it.', 'wp-recipe-maker' ); ?></p>
						</div>
						<button type="button" class="button button-compact" id="tools_download_debug_info"><?php esc_html_e( 'Download JSON', 'wp-recipe-maker' ); ?></button>
					</div>
				<?php endif; ?>
			</section>
			<section>
				<h2><span class="dashicons dashicons-admin-tools" aria-hidden="true"></span><?php esc_html_e( 'Recipe maintenance', 'wp-recipe-maker' ); ?></h2>
				<?php
				$parents = __( 'Link recipes to the posts and pages that contain them. Convert imported recipe embeds.', 'wp-recipe-maker' );
				if ( WPRM_Settings::get( 'parent_post_autolock' ) ) {
					$parents .= ' ' . __( 'Automatic locking keeps existing parent assignments.', 'wp-recipe-maker' );
				}
				$tool( 'finding_parents', __( 'Find parent posts', 'wp-recipe-maker' ), $parents, __( 'Find parents', 'wp-recipe-maker' ) );
				$tool( 'sync_parent_status', __( 'Sync parent status', 'wp-recipe-maker' ), __( 'Match each recipe’s publication status to its parent post. Skip recipes without a valid parent.', 'wp-recipe-maker' ), __( 'Sync status', 'wp-recipe-maker' ) );
				$tool( 'finding_ratings', __( 'Find recipe ratings', 'wp-recipe-maker' ), __( 'Recover missing ratings and rebuild the rating cache for all recipes.', 'wp-recipe-maker' ), __( 'Find ratings', 'wp-recipe-maker' ) );
				$tool( 'fixing_comment_ratings', __( 'Fix comment ratings', 'wp-recipe-maker' ), __( 'Remove ratings left behind by deleted comments.', 'wp-recipe-maker' ), __( 'Fix ratings', 'wp-recipe-maker' ) );
				$tool( 'refresh_video_metadata', __( 'Refresh video metadata', 'wp-recipe-maker' ), __( 'Schedule background updates for recipe videos and check their progress.', 'wp-recipe-maker' ), __( 'Schedule refresh', 'wp-recipe-maker' ) );
				$tool( 'find_ingredient_units', __( 'Find ingredient units', 'wp-recipe-maker' ), __( 'Resave recipe ingredients to update the units listed in Manage.', 'wp-recipe-maker' ), __( 'Find units', 'wp-recipe-maker' ) );
				if ( WPRM_Compatibility::multilingual() ) {
					if ( 'private' === WPRM_Settings::get( 'post_type_structure' ) ) {
						$tool( 'sync_recipe_language', __( 'Sync recipe language', 'wp-recipe-maker' ), __( 'Match each recipe’s language to its parent post.', 'wp-recipe-maker' ), __( 'Sync language', 'wp-recipe-maker' ) );
					}
					$tool( 'sync_recipe_term_language', __( 'Sync recipe term language', 'wp-recipe-maker' ), __( 'Replace terms with linked translations in the recipe language where available.', 'wp-recipe-maker' ), __( 'Sync terms', 'wp-recipe-maker' ) );
				}
				?>
			</section>
		</div>
		<div>
			<?php if ( $admin ) : ?>
				<section>
					<h2><span class="dashicons dashicons-migrate" aria-hidden="true"></span><?php esc_html_e( 'Transfers', 'wp-recipe-maker' ); ?></h2>
					<div class="wprm-tools-panel">
						<div>
							<h3><?php esc_html_e( 'Export or import settings', 'wp-recipe-maker' ); ?></h3>
							<p><?php esc_html_e( 'Back up your settings or preview changes before importing.', 'wp-recipe-maker' ); ?></p>
						</div>
						<a class="button button-compact" href="<?php echo esc_url( WPRM_Settings_Page::get_url( 'settings-tools/export' ) ); ?>"><?php esc_html_e( 'Open Settings Tools', 'wp-recipe-maker' ); ?></a>
					</div>
					<div class="wprm-tools-panel">
						<div>
							<h3><?php esc_html_e( 'Export templates', 'wp-recipe-maker' ); ?></h3>
							<p><?php esc_html_e( 'Download all custom recipe templates in one JSON file.', 'wp-recipe-maker' ); ?></p>
						</div>
						<button type="button" class="button button-compact" id="tools_export_templates"><?php esc_html_e( 'Export templates', 'wp-recipe-maker' ); ?></button>
					</div>
					<div class="wprm-tools-panel">
						<form id="wprm-import-templates-form" enctype="multipart/form-data">
							<h3><?php esc_html_e( 'Import templates', 'wp-recipe-maker' ); ?></h3>
							<label class="screen-reader-text" for="wprm-templates-file"><?php esc_html_e( 'Template export file', 'wp-recipe-maker' ); ?></label>
							<p id="wprm-templates-hint"><?php esc_html_e( 'Choose a JSON export. Templates with matching slugs are skipped.', 'wp-recipe-maker' ); ?></p>
							<div class="wprm-tools-actions">
								<input id="wprm-templates-file" type="file" name="wprm_templates_file" accept=".json,application/json" aria-describedby="wprm-templates-hint" required />
								<button type="submit" class="button button-compact"><?php esc_html_e( 'Import templates', 'wp-recipe-maker' ); ?></button>
							</div>
							<div id="wprm-import-templates-result" role="status" aria-atomic="true"></div>
						</form>
					</div>
				</section>
			<?php endif; ?>
			<?php if ( $amazon || $ultimate || $create ) : ?>
				<section>
					<h2><span class="dashicons dashicons-update" aria-hidden="true"></span><?php esc_html_e( 'Migrations', 'wp-recipe-maker' ); ?></h2>
					<?php if ( $amazon ) : ?>
						<div class="wprm-tools-panel">
							<div>
								<h3><?php esc_html_e( 'Amazon equipment links', 'wp-recipe-maker' ); ?></h3>
								<?php if ( ! WPRM_Settings::get( 'amazon_partner_tag' ) ) : ?>
									<p><?php echo WPRM_Settings_Page::link_sentence( __( 'Set your %setting% in the Amazon Products settings to enable these tools.', 'wp-recipe-maker' ), __( 'Amazon Store ID', 'wp-recipe-maker' ), 'amazon_partner_tag' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></p>
								<?php else : ?>
									<?php
									if ( method_exists( 'WPRMP_Amazon_Api_Creators', 'has_api_credentials' ) ) {
										$credentials = WPRMP_Amazon_Api_Creators::has_api_credentials();
									} elseif ( method_exists( 'WPRMP_Amazon_Api_Factory', 'has_api_credentials' ) ) {
										$credentials = WPRMP_Amazon_Api_Factory::has_api_credentials();
									} else {
										$credentials = class_exists( 'WPRMP_Amazon_Api' ) && WPRMP_Amazon_Api::validate_api_credentials();
									}
									?>
									<p><?php esc_html_e( 'Convert affiliate HTML to links or products, or convert regular links to products. Short links are unsupported.', 'wp-recipe-maker' ); ?></p>
									<?php if ( ! $credentials ) : ?>
										<p><?php echo WPRM_Settings_Page::link_sentence( __( 'Set your %setting% to convert to products.', 'wp-recipe-maker' ), __( 'Amazon API credentials', 'wp-recipe-maker' ), 'amazon_credential_id' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></p>
									<?php endif; ?>
									<div class="wprm-tools-actions">
										<a class="button button-compact" href="<?php echo esc_url( admin_url( 'admin.php?page=wprm_amazon_html_links' ) ); ?>"><?php esc_html_e( 'HTML to links', 'wp-recipe-maker' ); ?></a>
										<?php if ( $credentials ) : ?>
											<a class="button button-compact" href="<?php echo esc_url( admin_url( 'admin.php?page=wprm_amazon_html_products' ) ); ?>"><?php esc_html_e( 'HTML to products', 'wp-recipe-maker' ); ?></a>
											<a class="button button-compact" href="<?php echo esc_url( admin_url( 'admin.php?page=wprm_amazon_links_to_products' ) ); ?>"><?php esc_html_e( 'Links to products', 'wp-recipe-maker' ); ?></a>
										<?php endif; ?>
									</div>
								<?php endif; ?>
							</div>
						</div>
					<?php endif; ?>
					<?php
					if ( $ultimate ) {
						$tool( 'wpurp_ingredients&field=link', __( 'WP Ultimate Recipe ingredient links', 'wp-recipe-maker' ), __( 'Import ingredient links and their follow settings.', 'wp-recipe-maker' ), __( 'Import links', 'wp-recipe-maker' ) );
						$tool( 'wpurp_ingredients&field=plural', __( 'WP Ultimate Recipe ingredient plurals', 'wp-recipe-maker' ), __( 'Import plural names for ingredients.', 'wp-recipe-maker' ), __( 'Import plurals', 'wp-recipe-maker' ) );
						$tool( 'wpurp_ingredients&field=group', __( 'WP Ultimate Recipe shopping list groups', 'wp-recipe-maker' ), __( 'Import ingredient groups for Recipe Collections.', 'wp-recipe-maker' ), __( 'Import groups', 'wp-recipe-maker' ) );
						if ( taxonomy_exists( 'wprm_nutrition_ingredient' ) ) {
							$tool( 'wpurp_nutrition', __( 'WP Ultimate Recipe nutrition facts', 'wp-recipe-maker' ), __( 'Import ingredients with nutrition facts as custom nutrition ingredients.', 'wp-recipe-maker' ), __( 'Import nutrition', 'wp-recipe-maker' ) );
						}
					}
					if ( $create ) {
						$tool( 'create_reviews', __( 'Mediavine Create reviews', 'wp-recipe-maker' ), __( 'After importing recipes, convert reviews to rated comments on their parent posts.', 'wp-recipe-maker' ), __( 'Convert reviews', 'wp-recipe-maker' ) );
						$tool( 'create_lists', __( 'Mediavine Create lists', 'wp-recipe-maker' ), __( 'After importing recipes, recreate lists as roundups. Replace the lists in your posts manually.', 'wp-recipe-maker' ), __( 'Convert lists', 'wp-recipe-maker' ) );
					}
					?>
				</section>
			<?php endif; ?>
			<?php if ( $admin || $intro ) : ?>
				<section>
					<h2><span class="dashicons dashicons-backup" aria-hidden="true"></span><?php esc_html_e( 'Advanced and recovery', 'wp-recipe-maker' ); ?></h2>
					<?php if ( $intro ) : ?>
						<div class="wprm-tools-panel">
							<div>
								<h3><?php esc_html_e( 'Guided setup', 'wp-recipe-maker' ); ?></h3>
								<p><?php esc_html_e( 'Revisit the introduction on Home. Nothing changes until you save.', 'wp-recipe-maker' ); ?></p>
							</div>
							<a class="button button-compact" href="<?php echo esc_url( admin_url( 'admin.php?page=wprecipemaker#/welcome' ) ); ?>"><?php esc_html_e( 'Show the introduction', 'wp-recipe-maker' ); ?></a>
						</div>
					<?php endif; ?>
					<?php if ( $admin ) : ?>
						<div class="wprm-tools-panel">
							<div>
								<h3><?php esc_html_e( 'Reset settings', 'wp-recipe-maker' ); ?></h3>
								<p><?php esc_html_e( 'If Settings won’t open, restore all WP Recipe Maker defaults here. You can’t undo this.', 'wp-recipe-maker' ); ?></p>
							</div>
							<button type="button" class="button button-compact" id="tools_reset_settings"><?php esc_html_e( 'Reset settings', 'wp-recipe-maker' ); ?></button>
						</div>
					<?php endif; ?>
				</section>
			<?php endif; ?>
		</div>
	</div>
</div>
