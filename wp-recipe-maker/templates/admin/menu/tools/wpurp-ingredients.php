<?php
/**
 * Template for importing ingredients from WP Ultimate Recipe.
 *
 * @link       https://bootstrapped.ventures
 * @since      5.6.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/templates/admin/menu/tools
 */

$labels = array(
	'link' => __( 'Import ingredient links', 'wp-recipe-maker' ),
	'group' => __( 'Import shopping list groups', 'wp-recipe-maker' ),
	'plural' => __( 'Import ingredient plurals', 'wp-recipe-maker' ),
	'nutrition' => __( 'Import nutrition facts', 'wp-recipe-maker' ),
);
$tool_title = $labels[ $field ];
$tool_description = __( 'Copy this field from WP Ultimate Recipe. This can create ingredients and overwrite existing values.', 'wp-recipe-maker' );
$total = count( $ingredients );
// translators: %d: number of items in this run.
$scope = sprintf( _n( '%d ingredient', '%d ingredients', $total, 'wp-recipe-maker' ), $total );
$start_label = __( 'Import from WP Ultimate Recipe', 'wp-recipe-maker' );
include __DIR__ . '/task.php';
