<?php
/**
 * Template for the plugin settings structure.
 *
 * @link       https://bootstrapped.ventures
 * @since      3.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/templates/settings
 */

$permissions = array(
	'id' => 'permissions',
	'icon' => 'lock',
	'name' => __( 'Permissions', 'wp-recipe-maker' ),
	'subGroups' => array(
		array(
			'name' => __( 'Frontend Access', 'wp-recipe-maker' ),
			'settings' => array(
				array(
					'id' => 'print_published_recipes_only',
					'name' => __( 'Prevent printing of non-published recipes', 'wp-recipe-maker' ),
					'description' => __( 'Redirect visitors to the homepage when trying to print a recipe that has not been published yet. When disabled, visitors with print access can use direct print links for draft, pending and scheduled recipes, even if the parent post is unpublished. Private, password-protected and membership-restricted content remains protected.', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'default' => false,
					'dependency' => array(
						'id' => 'print_access',
						'value' => 'disabled',
						'type' => 'inverse',
					),
				),
				array(
					'id' => 'print_recipes_in_parent_content_only',
					'name' => __( 'Prevent printing of restricted recipes', 'wp-recipe-maker' ),
					'description' => __( 'Checks if a recipe is in the post content of its parent post. Can be used in combination with membership plugins.', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'default' => false,
					'dependency' => array(
						'id' => 'print_access',
						'value' => 'disabled',
						'type' => 'inverse',
					),
				),
				array(
					'id' => 'api_allow_published_only',
					'name' => __( 'Only allow Published Recipes in API', 'wp-recipe-maker' ),
					'description' => __( 'Only allow published recipes to be returned by the API. When disabled, some data on all your recipes can be accessed by anyone via the API.', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'default' => true,
				),
			),
		),
		array(
			'name' => __( 'Embed API', 'wp-recipe-maker' ),
			'description' => __( 'Control access to the recipe embedding API. When enabled, recipes can be embedded on external sites using the API endpoint.', 'wp-recipe-maker' ),
			'documentation' => 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/recipe-embed-api/',
			'required' => 'premium',
			'settings' => array(
				array(
					'id' => 'embed_api_enabled',
					'name' => __( 'Enable Embed API', 'wp-recipe-maker' ),
					'description' => __( 'Allow recipes to be embedded on external sites via the REST API.', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'default' => false,
				),
				array(
					'id' => 'embed_api_auth_method',
					'name' => __( 'Authentication Method', 'wp-recipe-maker' ),
					'description' => __( 'Choose how external sites authenticate with the embed API.', 'wp-recipe-maker' ),
					'type' => 'dropdown',
					'default' => 'none',
					'options' => array(
						'none' => __( 'No Authentication', 'wp-recipe-maker' ),
						'signature' => __( 'HMAC Signature (Recommended)', 'wp-recipe-maker' ),
						'passkey' => __( 'Simple Passkey (Less Secure)', 'wp-recipe-maker' ),
					),
					'dependency' => array(
						'id' => 'embed_api_enabled',
						'value' => true,
					),
				),
				array(
					'id' => 'embed_api_secret_key',
					'name' => __( 'Embed API Secret Key', 'wp-recipe-maker' ),
					'description' => __( 'Secret key used to generate secure signatures for API access. Generate a strong, random key (32+ characters).', 'wp-recipe-maker' ),
					'type' => 'text',
					'default' => '',
					'sanitize' => function( $value ) {
						return sanitize_text_field( $value );
					},
					'dependency' => array(
						array(
							'id' => 'embed_api_enabled',
							'value' => true,
						),
						array(
							'id' => 'embed_api_auth_method',
							'value' => 'none',
							'type' => 'inverse',
						),
					),
				),
				array(
					'id' => 'embed_api_include_metadata',
					'name' => __( 'Include Recipe Metadata', 'wp-recipe-maker' ),
					'description' => __( 'Include recipe JSON-LD metadata in the embed API response.', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'default' => true,
					'dependency' => array(
						'id' => 'embed_api_enabled',
						'value' => true,
					),
				),
			),
		),
		array(
			'name' => __( 'Backend Access', 'wp-recipe-maker' ),
			'description' => __( 'Accepts one value only. Set the minimum capability required to access specific features. For example, set to edit_others_posts to provide access to editors and administrators.', 'wp-recipe-maker' ),
			'documentation' => 'https://wordpress.org/documentation/article/roles-and-capabilities/',
			'settings' => array(
				array(
					'id' => 'features_dashboard_access',
					'name' => __( 'Access to Home Page', 'wp-recipe-maker' ),
					'description' => __( 'Who gets all of Home. On a site that started with version 20.0.0 or later, others who can create recipes and publish posts get a short Home with their own recipes and the guide for authors.', 'wp-recipe-maker' ),
					'type' => 'text',
					'default' => 'manage_options',
					'sanitize' => function( $value ) {
						return preg_replace( '/[,\s]/', '', $value );
					},
				),
				array(
					'id' => 'features_manage_access',
					'name' => __( 'Access to Manage Page', 'wp-recipe-maker' ),
					'type' => 'text',
					'default' => 'manage_options',
					'sanitize' => function( $value ) {
						return preg_replace( '/[,\s]/', '', $value );
					},
				),
				array(
					'id' => 'features_ai_assistant_access',
					'name' => __( 'Access to AI Assistant Page', 'wp-recipe-maker' ),
					'type' => 'text',
					'default' => 'manage_options',
					'sanitize' => function( $value ) {
						return preg_replace( '/[,\s]/', '', $value );
					},
				),
				array(
					'id' => 'features_tools_access',
					'name' => __( 'Access to Tools Page', 'wp-recipe-maker' ),
					'type' => 'text',
					'default' => 'manage_options',
					'sanitize' => function( $value ) {
						return preg_replace( '/[,\s]/', '', $value );
					},
				),
				array(
					'id' => 'features_reports_access',
					'name' => __( 'Access to Reports Page', 'wp-recipe-maker' ),
					'type' => 'text',
					'default' => 'manage_options',
					'sanitize' => function( $value ) {
						return preg_replace( '/[,\s]/', '', $value );
					},
				),
				array(
					'id' => 'features_import_access',
					'name' => __( 'Access to Import Page', 'wp-recipe-maker' ),
					'type' => 'text',
					'default' => 'manage_options',
					'sanitize' => function( $value ) {
						return preg_replace( '/[,\s]/', '', $value );
					},
				),
				array(
					'id' => 'features_faq_access',
					'name' => __( 'Access to Help Page', 'wp-recipe-maker' ),
					'description' => __( 'Who gets all of Help, with the site check and support. On a site that started with version 20.0.0 or later, others who can create recipes and publish posts get the answers, the guide for authors and the documentation.', 'wp-recipe-maker' ),
					'type' => 'text',
					'default' => 'manage_options',
					'sanitize' => function( $value ) {
						return preg_replace( '/[,\s]/', '', $value );
					},
				),
				array(
					'id' => 'manage_page_show_uneditable',
					'name' => __( 'Show recipes that cannot be edited', 'wp-recipe-maker' ),
					'description' => __( 'Show all recipes on the Manage page, even if a user will not be able to edit them.', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'default' => true,
				),
				array(
					'id' => 'admin_bar_menu_item',
					'name' => __( 'Show Admin Bar Menu Item', 'wp-recipe-maker' ),
					'description' => __( 'Show WP Recipe Maker in Admin Bar on frontend for easy editing and shortcuts.', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'default' => true,
				),
			),
		),
		array(
			'name' => __( 'AI Agents & MCP', 'wp-recipe-maker' ),
			'description' => __( 'WP Recipe Maker registers abilities with the WordPress Abilities API (WordPress 6.9 or later). With the MCP Adapter plugin, AI agents like Claude or ChatGPT can use them to find and read your recipes, and optionally create and edit drafts, acting as the WordPress user they log in as. Agents only ever see recipes that user can edit.', 'wp-recipe-maker' ),
			'documentation' => 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/ai-agents-mcp/',
			'settings' => array(
				array(
					'id' => 'abilities_exposure',
					'name' => __( 'Abilities for AI Agents', 'wp-recipe-maker' ),
					'description' => __( 'By default, agents can only read recipes. You can also allow them to create and edit drafts. Check where you use shared drafts first. If you reuse a draft in a published post, edits may appear there even with live editing off.', 'wp-recipe-maker' ),
					'type' => 'dropdown',
					'default' => 'read',
					'options' => array(
						'none' => __( 'None', 'wp-recipe-maker' ),
						'read' => __( 'Read recipes', 'wp-recipe-maker' ),
						'read_write' => __( 'Read recipes and create or edit drafts', 'wp-recipe-maker' ),
					),
				),
				array(
					'id' => 'abilities_edit_live',
					'name' => __( 'Let Agents Edit Published Recipes', 'wp-recipe-maker' ),
					'description' => __( 'Also let agents change recipes that are published, scheduled or private, and drafts used in a published post. Changes show on your site right away. Every change first stores the recipe as it was in a revision, so it can be undone, and this only works when WordPress keeps at least 2 revisions. Agents can restore an earlier revision, including its images. They can\'t directly set the status or author of a recipe, or delete it.', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'default' => false,
					'dependency' => array(
						'id' => 'abilities_exposure',
						'value' => 'read_write',
					),
				),
				array(
					'id' => 'features_abilities_access',
					'name' => __( 'Access to Abilities', 'wp-recipe-maker' ),
					'description' => __( 'Minimum capability a user needs to use any WP Recipe Maker ability, independent of the Manage page access. Users still only get the recipes they can edit. The default, edit_others_posts, gives access to editors and administrators. Use publish_posts to include authors.', 'wp-recipe-maker' ),
					'type' => 'text',
					'default' => 'edit_others_posts',
					'sanitize' => function( $value ) {
						return preg_replace( '/[,\s]/', '', $value );
					},
					'dependency' => array(
						'id' => 'abilities_exposure',
						'value' => 'none',
						'type' => 'inverse',
					),
				),
			),
		),
	),
);
