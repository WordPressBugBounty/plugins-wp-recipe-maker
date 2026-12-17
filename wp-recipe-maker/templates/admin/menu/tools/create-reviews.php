<?php
/**
 * Template for import MV Create reviews page.
 *
 * @link       https://bootstrapped.ventures
 * @since      7.5.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/templates/admin/menu/tools
 */

$tool_title = __( 'Convert Create reviews', 'wp-recipe-maker' );
$tool_description = __( 'Import recipes first. This creates rated comments on the recipes’ parent posts and replaces previously imported comments and ratings.', 'wp-recipe-maker' );
$total = count( $posts );
// translators: %d: number of items in this run.
$scope = sprintf( _n( '%d recipe', '%d recipes', $total, 'wp-recipe-maker' ), $total );
$start_label = __( 'Convert reviews', 'wp-recipe-maker' );
include __DIR__ . '/task.php';
