<?php
/**
 * Template for anonymize ratings page.
 *
 * @link       https://bootstrapped.ventures
 * @since      8.4.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/templates/admin/menu/tools
 */

$tool_title = __( 'Anonymize ratings', 'wp-recipe-maker' );
$tool_description = __( 'Permanently remove stored IP addresses from ratings. This cannot be undone.', 'wp-recipe-maker' );
$total = count( $ratings );
// translators: %d: number of items in this run.
$scope = sprintf( _n( '%d rating', '%d ratings', $total, 'wp-recipe-maker' ), $total );
$start_label = __( 'Remove IP addresses', 'wp-recipe-maker' );
include __DIR__ . '/task.php';
