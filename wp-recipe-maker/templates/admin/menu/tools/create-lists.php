<?php
/**
 * Template for import MV Create lists page.
 *
 * @link       https://bootstrapped.ventures
 * @since      9.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/templates/admin/menu/tools
 */

$tool_title = __( 'Convert Create lists', 'wp-recipe-maker' );
$tool_description = __( 'Import recipes first. This replaces previously imported roundups. You still need to replace the Create lists inside your posts.', 'wp-recipe-maker' );
$total = count( $mv_lists );
// translators: %d: number of items in this run.
$scope = sprintf( _n( '%d Create list', '%d Create lists', $total, 'wp-recipe-maker' ), $total );
$start_label = __( 'Convert lists', 'wp-recipe-maker' );
$next_page = 'wprm_manage#lists';
$next_label = __( 'View lists', 'wp-recipe-maker' );
include __DIR__ . '/task.php';
