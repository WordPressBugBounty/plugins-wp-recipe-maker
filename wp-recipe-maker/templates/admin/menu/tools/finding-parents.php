<?php
/**
 * Template for finding parents page.
 *
 * @link       https://bootstrapped.ventures
 * @since      2.1.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/templates/admin/menu/tools
 */

$tool_title = __( 'Find parent posts', 'wp-recipe-maker' );
$tool_description = __( 'Relink recipes to the posts and pages that contain them. This can change post content by converting imported recipe embeds.', 'wp-recipe-maker' );
$total = count( $posts );
// translators: %d: number of items in this run.
$scope = sprintf( _n( '%d post', '%d posts', $total, 'wp-recipe-maker' ), $total );
$start_label = __( 'Find parent posts', 'wp-recipe-maker' );
$scan_settings = array( 'parent_post_autolock' => (bool) WPRM_Settings::get( 'parent_post_autolock' ) );
$scan_page = 'wprm_finding_parents';
$save_label = __( 'Save setting and find parent posts', 'wp-recipe-maker' );
$tool_options = static function ( $editable, $by_code ) use ( $scan_settings ) {
	$locked = $scan_settings['parent_post_autolock'];
	$on = __( 'Each recipe keeps its current parent until you remove the recipe from that post or delete the post. For recipes without a parent, the first matching post becomes the parent.', 'wp-recipe-maker' );
	$off = __( 'If a recipe appears in several posts, its parent can change. Published posts take priority over scheduled posts, then private posts, then drafts. For posts with the same status, the last one scanned becomes the parent.', 'wp-recipe-maker' );
	?>
	<div class="wprm-tools-parent-lock">
		<?php if ( isset( $editable['parent_post_autolock'] ) ) : ?>
			<label>
				<input type="checkbox" id="wprm-parent-lock" <?php checked( $locked ); ?>
					aria-describedby="wprm-parent-lock-effect" data-setting="parent_post_autolock" />
				<strong><?php esc_html_e( 'Automatically Lock First Parent Post', 'wp-recipe-maker' ); ?></strong>
			</label>
		<?php else : ?>
			<strong><?php echo esc_html( $locked ? __( 'Automatic parent locking is on.', 'wp-recipe-maker' ) : __( 'Automatic parent locking is off.', 'wp-recipe-maker' ) ); ?></strong>
			<?php if ( isset( $by_code['parent_post_autolock'] ) ) { esc_html_e( 'Set by code', 'wp-recipe-maker' ); } ?>
		<?php endif; ?>
		<p id="wprm-parent-lock-effect" aria-live="polite" data-on="<?php echo esc_attr( $on ); ?>" data-off="<?php echo esc_attr( $off ); ?>"><?php echo esc_html( $locked ? $on : $off ); ?></p>
	</div>
	<?php
};
include __DIR__ . '/task.php';
