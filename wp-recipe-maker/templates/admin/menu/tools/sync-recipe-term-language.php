<?php
/**
 * Template for sync recipe term language page.
 *
 * @link       https://bootstrapped.ventures
 * @since      10.4.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/templates/admin/menu/tools
 */

$tool_title = __( 'Sync recipe term language', 'wp-recipe-maker' );
$tool_description = __( 'Replace taxonomy terms with linked translations in the recipe language. Terms without a translation stay as they are.', 'wp-recipe-maker' );
$total = count( $posts );
// translators: %d: number of items in this run.
$scope = sprintf( _n( '%d recipe', '%d recipes', $total, 'wp-recipe-maker' ), $total );
$start_label = __( 'Sync recipe terms', 'wp-recipe-maker' );
include __DIR__ . '/task.php';
