<?php
/**
 * Template for health check page.
 *
 * @link       https://bootstrapped.ventures
 * @since      8.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/templates/admin/menu/tools
 */

$tool_title = __( 'Health Check', 'wp-recipe-maker' );
$tool_description = __( 'Check recipes, posts and pages for problems. This can take a few minutes.', 'wp-recipe-maker' );
$total = count( $posts );
// translators: %d: number of items in this run.
$scope = sprintf( _n( '%d post', '%d posts', $total, 'wp-recipe-maker' ), $total );
if ( current_user_can( 'manage_options' ) && WPRM_Onboarding::has_full_help() ) {
	$next_page = 'wprm_faq#wprm-help-check-title';
	$next_label = __( 'View results in Help', 'wp-recipe-maker' );
	$result = __( 'Your results are saved under Site check in Help.', 'wp-recipe-maker' );
} else {
	$next_page = 'wprm_tools';
	$next_label = __( 'Back to Tools', 'wp-recipe-maker' );
	$result = __( 'Check complete. An administrator with access to Help can review the results.', 'wp-recipe-maker' );
}
include __DIR__ . '/task.php';
