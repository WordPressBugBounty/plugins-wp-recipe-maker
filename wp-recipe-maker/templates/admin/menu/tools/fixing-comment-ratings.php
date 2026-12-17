<?php
/**
 * Template for fixing comment ratings page.
 *
 * @link       https://bootstrapped.ventures
 * @since      5.9.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/templates/admin/menu/tools
 */

$tool_title = __( 'Fix comment ratings', 'wp-recipe-maker' );
$tool_description = __( 'Permanently delete ratings whose comments no longer exist. Afterwards, run Find recipe ratings to rebuild the rating cache.', 'wp-recipe-maker' );
$total = count( $ratings );
// translators: %d: number of items in this run.
$scope = sprintf( _n( '%d comment rating', '%d comment ratings', $total, 'wp-recipe-maker' ), $total );
$start_label = __( 'Remove orphaned ratings', 'wp-recipe-maker' );
$next_page = 'wprm_finding_ratings';
$next_label = __( 'Find recipe ratings', 'wp-recipe-maker' );
include __DIR__ . '/task.php';
