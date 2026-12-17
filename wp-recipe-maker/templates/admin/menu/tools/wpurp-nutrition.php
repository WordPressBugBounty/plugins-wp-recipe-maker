<?php
/**
 * Template for importing ingredient nutrition from WP Ultimate Recipe.
 *
 * @link       https://bootstrapped.ventures
 * @since      5.6.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/templates/admin/menu/tools
 */

$tool_title = __( 'Import nutrition facts', 'wp-recipe-maker' );
$tool_description = __( 'Copy nutrition facts from WP Ultimate Recipe into custom nutrition ingredients. Existing values can be overwritten.', 'wp-recipe-maker' );
$total = count( $ingredients );
// translators: %d: number of items in this run.
$scope = sprintf( _n( '%d ingredient', '%d ingredients', $total, 'wp-recipe-maker' ), $total );
$start_label = __( 'Import nutrition facts', 'wp-recipe-maker' );
include __DIR__ . '/task.php';
