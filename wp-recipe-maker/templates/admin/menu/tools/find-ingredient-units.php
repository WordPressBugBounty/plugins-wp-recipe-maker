<?php
/**
 * Template for find ingredient units page.
 *
 * @link       https://bootstrapped.ventures
 * @since      7.6.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/templates/admin/menu/tools
 */

$tool_title = __( 'Find ingredient units', 'wp-recipe-maker' );
$tool_description = __( 'Resave recipe ingredients to update the ingredient units in Manage.', 'wp-recipe-maker' );
$total = count( $posts );
// translators: %d: number of items in this run.
$scope = sprintf( _n( '%d recipe', '%d recipes', $total, 'wp-recipe-maker' ), $total );
$start_label = __( 'Find ingredient units', 'wp-recipe-maker' );
$next_page = 'wprm_manage#ingredientUnit';
$next_label = __( 'View ingredient units', 'wp-recipe-maker' );
include __DIR__ . '/task.php';
