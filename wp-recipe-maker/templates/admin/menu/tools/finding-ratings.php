<?php
/**
 * Template for finding ratings page.
 *
 * @link       https://bootstrapped.ventures
 * @since      2.2.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/templates/admin/menu/tools
 */

$tool_title = __( 'Find recipe ratings', 'wp-recipe-maker' );
$tool_description = __( 'Import missing recipe ratings and rebuild the rating cache.', 'wp-recipe-maker' );
$total = count( $posts );
// translators: %d: number of items in this run.
$scope = sprintf( _n( '%d recipe', '%d recipes', $total, 'wp-recipe-maker' ), $total );
$start_label = __( 'Find recipe ratings', 'wp-recipe-maker' );
$scan_page = 'wprm_finding_ratings';
$save_label = __( 'Save settings and find recipe ratings', 'wp-recipe-maker' );
$public_recipes = $scan_settings['public_recipe_pages'];
$tool_settings = array(
	'features_comment_ratings' => array( __( 'Comment Ratings', 'wp-recipe-maker' ), $scan_settings['features_comment_ratings'] ),
	'features_user_ratings' => array( __( 'User Ratings', 'wp-recipe-maker' ), $scan_settings['features_user_ratings'] ),
	// Offer comments only for existing public pages. Never change recipe visibility here.
	( $public_recipes ? 'post_type_comments' : 'post_type_structure' ) => array(
		__( 'Comments on recipe pages', 'wp-recipe-maker' ),
		$public_recipes ? $scan_settings['post_type_comments'] : __( 'No public recipe pages', 'wp-recipe-maker' ),
	),
);
$rating_effects = array(
	'both' => __( 'The new averages include approved comment ratings and votes left directly on recipe cards.', 'wp-recipe-maker' ),
	'users' => __( 'Visitors can vote on recipe cards. With User Ratings on, existing approved comment ratings still count toward the average.', 'wp-recipe-maker' ),
	'comments' => __( 'Only approved comment ratings count toward the new averages. Votes left directly on recipe cards are kept but do not count.', 'wp-recipe-maker' ),
	'none' => __( 'Both rating methods are off. Rebuilding the cache will set rating counts and averages to zero. Saved votes are kept.', 'wp-recipe-maker' ),
	'pages' => __( 'The scan checks comments on parent posts and public recipe pages.', 'wp-recipe-maker' ),
	'parents' => __( 'The scan checks comments on parent posts only.', 'wp-recipe-maker' ),
);
$method = $scan_settings['features_user_ratings']
	? ( $scan_settings['features_comment_ratings'] ? 'both' : 'users' )
	: ( $scan_settings['features_comment_ratings'] ? 'comments' : 'none' );
$settings_effect = $rating_effects[ $method ] . ' ' . $rating_effects[ $scan_settings['post_type_comments'] ? 'pages' : 'parents' ];
include __DIR__ . '/task.php';
