<?php
/**
 * Template for sync parent status page.
 *
 * @link       https://bootstrapped.ventures
 * @since      10.8.4
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/templates/admin/menu/tools
 */

$tool_title = __( 'Sync parent status', 'wp-recipe-maker' );
$tool_description = __( 'Only recipe statuses are changed. This can publish or unpublish recipes. Recipes without a valid parent that contains the recipe are skipped.', 'wp-recipe-maker' );
$total = count( $posts );
// translators: %d: number of items in this run.
$scope = sprintf( _n( '%d recipe', '%d recipes', $total, 'wp-recipe-maker' ), $total );
$start_label = __( 'Sync parent status', 'wp-recipe-maker' );
$parent_repair = true;
include __DIR__ . '/task.php';
