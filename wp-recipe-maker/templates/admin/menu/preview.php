<?php
/**
 * Template for the preview page.
 *
 * @link       https://bootstrapped.ventures
 * @since      9.2.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/templates/admin/menu
 */

$post_url      = get_permalink( $preview_post_id );
$edit_post_url = get_edit_post_link( $preview_post_id, 'raw' );
$manage_url    = admin_url( 'admin.php?page=wprm_manage' );
$can_manage    = current_user_can( WPRM_Settings::get( 'features_manage_access' ) );
$recipe_ids    = WPRM_Recipe_Manager::get_recipe_ids_from_post( $preview_post_id );
$recipe_id     = $recipe_ids ? (int) reset( $recipe_ids ) : 0;
$has_recipe    = $recipe_id && WPRM_POST_TYPE === get_post_type( $recipe_id ) && current_user_can( 'read_post', $recipe_id );

$edit_recipe_url = '';

if ( $can_manage && $has_recipe && current_user_can( 'edit_post', $recipe_id ) ) {
	$edit_recipe_url = add_query_arg(
		array(
			'action'    => 'edit',
			'recipe_id' => $recipe_id,
		),
		$manage_url
	);
}
?>

<div class="wrap wprm-preview">
	<h1><?php esc_html_e( 'WP Recipe Maker preview', 'wp-recipe-maker' ); ?></h1>
	<hr class="wp-header-end">

	<div class="wprm-preview-panels">
		<div class="wprm-preview-panel">
			<div class="wprm-preview-example">
				<?php
				if ( $has_recipe ) {
					echo get_the_post_thumbnail( $recipe_id, 'thumbnail', array( 'alt' => '' ) );
				}
				?>
				<div>
					<h2><?php echo $has_recipe ? esc_html( get_the_title( $recipe_id ) ) : esc_html__( 'Example post', 'wp-recipe-maker' ); ?></h2>
					<?php if ( $edit_recipe_url ) : ?>
						<p><?php esc_html_e( 'See this recipe in a WordPress post, then try changing an ingredient.', 'wp-recipe-maker' ); ?></p>
					<?php elseif ( ! $post_url ) : ?>
						<p><?php esc_html_e( 'The example post is no longer available.', 'wp-recipe-maker' ); ?></p>
					<?php endif; ?>
				</div>
				<div class="wprm-preview-actions">
					<?php if ( $post_url ) : ?>
						<a class="button button-primary" href="<?php echo esc_url( $post_url ); ?>"><?php esc_html_e( 'View example post', 'wp-recipe-maker' ); ?></a>
					<?php endif; ?>
					<?php if ( $edit_recipe_url ) : ?>
						<a href="<?php echo esc_url( $edit_recipe_url ); ?>"><?php esc_html_e( 'Edit recipe', 'wp-recipe-maker' ); ?></a>
					<?php endif; ?>
					<?php if ( $edit_post_url ) : ?>
						<a href="<?php echo esc_url( $edit_post_url ); ?>"><?php esc_html_e( 'Edit post', 'wp-recipe-maker' ); ?></a>
					<?php endif; ?>
				</div>
			</div>
			<?php if ( $can_manage ) : ?>
				<div class="wprm-preview-manage">
					<div>
						<h2><?php esc_html_e( 'All recipes', 'wp-recipe-maker' ); ?></h2>
						<p><?php esc_html_e( 'Find, edit and create recipes in one place.', 'wp-recipe-maker' ); ?></p>
					</div>
					<a class="button" href="<?php echo esc_url( $manage_url ); ?>"><?php esc_html_e( 'Open Manage', 'wp-recipe-maker' ); ?></a>
				</div>
			<?php endif; ?>
		</div>

		<div class="wprm-preview-panel wprm-preview-more">
			<h2><?php esc_html_e( 'Explore more', 'wp-recipe-maker' ); ?></h2>
			<ul>
				<li>
					<a class="wprm-icon-link" href="https://demo.wprecipemaker.com"><?php esc_html_e( 'Visit the demo site', 'wp-recipe-maker' ); ?> <span class="dashicons dashicons-external" aria-hidden="true"></span></a>
					<p><?php esc_html_e( 'See more recipe templates and try different features.', 'wp-recipe-maker' ); ?></p>
				</li>
				<li>
					<a class="wprm-icon-link" href="https://bootstrapped.ventures/wp-recipe-maker/"><?php esc_html_e( 'WP Recipe Maker homepage', 'wp-recipe-maker' ); ?> <span class="dashicons dashicons-external" aria-hidden="true"></span></a>
					<p><?php esc_html_e( 'Compare plans and get the plugin for your own site.', 'wp-recipe-maker' ); ?></p>
				</li>
			</ul>
		</div>
	</div>
</div>
