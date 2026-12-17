<?php
/**
 * Template for the plugin settings structure.
 *
 * @link       https://bootstrapped.ventures
 * @since      4.3.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/templates/settings
 */

$recipe_roundup = array(
	'id' => 'recipeRoundup',
	'icon' => 'list',
	'name' => __( 'Recipe Roundup', 'wp-recipe-maker' ),
	'description' => __( "Use this feature for your recipe roundup posts and we'll automatically output ItemList metadata allowing you to show up as a carousel in Google.", 'wp-recipe-maker' ),
	'documentation' => 'https://help.bootstrapped.ventures/article/182-itemlist-metadata-for-recipe-roundup-posts',
	'subGroups' => array(
		array(
			'name' => __( 'Template', 'wp-recipe-maker' ),
			'settings' => array(
				array(
					'id' => 'recipe_roundup_template',
					'name' => __( 'Food Recipe Roundup Template', 'wp-recipe-maker' ),
					'description' => __( 'Default roundup template to use for the food recipes on your website.', 'wp-recipe-maker' ),
					'type' => 'dropdownTemplateModern',
					'priority' => 'roundup',
					'default' => 'roundup-clean',
				),
				array(
					'id' => 'howto_recipe_roundup_template',
					'name' => __( 'How-to Instructions Roundup Template', 'wp-recipe-maker' ),
					'description' => __( 'Default roundup template to use for the how-to instructions on your website.', 'wp-recipe-maker' ),
					'type' => 'dropdownTemplateModern',
					'priority' => 'roundup',
					'default' => 'roundup-clean',
					'dependency' => WPRM_Settings::get_recipe_type_template_dependency( 'howto' ),
				),
				array(
					'id' => 'other_recipe_roundup_template',
					'name' => __( 'Other Recipe Roundup Template', 'wp-recipe-maker' ),
					'description' => __( 'Default roundup template to use for the "other (no metadata)" recipes on your website.', 'wp-recipe-maker' ),
					'type' => 'dropdownTemplateModern',
					'priority' => 'roundup',
					'default' => 'roundup-clean',
					'dependency' => WPRM_Settings::get_recipe_type_template_dependency( 'other' ),
				),
				array(
					'name' => __( 'Template Editor', 'wp-recipe-maker' ),
					'documentation' => 'https://help.bootstrapped.ventures/article/53-template-editor',
					'type' => 'button',
					'button' => __( 'Open the Template Editor', 'wp-recipe-maker' ),
					'link' => admin_url( 'admin.php?page=wprm_template_editor' ),
				),
			),
		),
		array(
			'name' => __( 'External Links', 'wp-recipe-maker' ),
			'settings' => array(
				array(
					'id' => 'recipe_roundup_default_nofollow',
					'name' => __( 'Nofollow Default', 'wp-recipe-maker' ),
					'description' => __( 'Default value to use for the nofollow attribute when creating a new roundup item.', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'default' => false,
				),
				array(
					'id' => 'recipe_roundup_default_newtab',
					'name' => __( 'Open in New Tab Default', 'wp-recipe-maker' ),
					'description' => __( 'Default value to use for the open in new tab attribute when creating a new roundup item.', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'default' => true,
				),
				array(
					'id' => 'recipe_roundup_external_noopener',
					'name' => __( 'Use noopener for external links', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'default' => true,
				),
			),
		),
		array(
			'name' => __( 'Advanced', 'wp-recipe-maker' ),
			'settings' => array(
				array(
					'id' => 'recipe_roundup_published_only',
					'name' => __( 'Only show published posts', 'wp-recipe-maker' ),
					'description' => __( 'The roundup item will only show up if it has the "Published" status.', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'default' => false,
				),
				array(
					'id' => 'recipe_roundup_no_metadata_when_recipe',
					'name' => __( 'No metadata when there is recipe metadata', 'wp-recipe-maker' ),
					'description' => __( 'Do not output the ItemList metadata when there is already recipe metadata on the same page.', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'default' => false,
				),
				array(
					'id' => 'recipe_roundup_multiple_itemlist_metadata',
					'name' => __( 'Multiple ItemList Metadata Outputs', 'wp-recipe-maker' ),
					'description' => __( 'Control what should happen when multiple roundup ItemList metadata outputs could appear on the same singular page.', 'wp-recipe-maker' ),
					'type' => 'dropdown',
					'options' => array(
						'combine_first' => __( 'Combine items in first Roundup List', 'wp-recipe-maker' ),
						'first_only' => __( 'Only output ItemList metadata for the first list', 'wp-recipe-maker' ),
						'multiple' => __( 'Output multiple ItemList metadata blocks (not recommended)', 'wp-recipe-maker' ),
					),
					'default' => 'combine_first',
				),
				array(
					'id' => 'recipe_roundup_internal_new_tab',
					'name' => __( 'Open internal links in a new tab', 'wp-recipe-maker' ),
					'description' => __( 'Force recipe links to your own site to open in a new tab as well.', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'default' => false,
				),
			),
		),
		array(
			'name' => __( 'External Recipe Details', 'wp-recipe-maker' ),
			'description' => __( 'Automatic first loads details directly from the website, without using an API quota. If no details are found, the URL is sent to Microlink. Self-hosted results can differ from Microlink, including when you already have an API key. Details are cached for 24 hours; use Refresh to fetch again.', 'wp-recipe-maker' ),
			'settings' => array(
				array(
					'id' => 'recipe_roundup_metadata_provider',
					'name' => __( 'Load Details Using', 'wp-recipe-maker' ),
					'type' => 'dropdown',
					'options' => array(
						'auto' => __( 'Automatic (self-hosted, then Microlink)', 'wp-recipe-maker' ),
						'php' => __( 'Self-hosted only (no external API)', 'wp-recipe-maker' ),
						'microlink' => __( 'Microlink', 'wp-recipe-maker' ),
					),
					'default' => 'auto',
				),
				array(
					'id' => 'microlink_api_key',
					'dependency' => array( 'id' => 'recipe_roundup_metadata_provider', 'value' => 'php', 'type' => 'inverse' ),
					'name' => __( 'Microlink API Key', 'wp-recipe-maker' ),
					'description' => __( 'Optionally add your own Microlink API key. Without a key, the limited free quota may be shared with other sites on your webhost. The key stays on your server.', 'wp-recipe-maker' ),
					'documentation' => 'https://microlink.io#pricing',
					'type' => 'text',
					'default' => '',
				),
			),
		),
	),
);
