<?php
/**
 * Template for sync recipe language page.
 *
 * @link       https://bootstrapped.ventures
 * @since      10.1.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/templates/admin/menu/tools
 */

$tool_title = __( 'Sync recipe language', 'wp-recipe-maker' );
$tool_description = __( 'Change each recipe’s language to match its parent post.', 'wp-recipe-maker' );
$total = count( $posts );
// translators: %d: number of items in this run.
$scope = sprintf( _n( '%d recipe', '%d recipes', $total, 'wp-recipe-maker' ), $total );
$start_label = __( 'Sync recipe language', 'wp-recipe-maker' );
include __DIR__ . '/task.php';
