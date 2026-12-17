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

$recipe_defaults = array(
	'id' => 'recipeDefaults',
	'icon' => 'edit',
	'name' => __( 'Recipe Editing', 'wp-recipe-maker' ),
	'subGroups' => array(
		array(
			'name' => __( 'Defaults', 'wp-recipe-maker' ),
			'description' => __( 'These settings change the default value when you start creating a new recipe.', 'wp-recipe-maker' ),
			'settings' => array(
				array(
					'id' => 'recipe_name_from_post_title',
					'name' => __( 'Use Post Title for Recipe Name', 'wp-recipe-maker' ),
					'description' => __( 'When creating a new recipe inside a post, use its title as the default name value.', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'default' => false,
				),
				array(
					'id' => 'recipe_image_use_featured',
					'name' => __( 'Use image from parent post', 'wp-recipe-maker' ),
					'description' => __( 'Use featured image of parent post if no recipe image is set.', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'default' => false,
				),
				array(
					'id' => 'default_temperature_unit',
					'name' => __( 'Default Temperature Unit', 'wp-recipe-maker' ),
					'description' => __( 'The default unit to use when adding a temperature', 'wp-recipe-maker' ),
					'type' => 'dropdown',
					'options' => array(
						'F' => __( 'Fahrenheit', 'wp-recipe-maker' ) . ' - °F',
						'C' => __( 'Celcius', 'wp-recipe-maker' ) . ' - °C',
					),
					'default' => 'F',
				),
				array(
					'id' => 'recipe_author_display_default',
					'name' => __( 'Default Author', 'wp-recipe-maker' ),
					'description' => __( 'Default value for the Recipe Author field when creating a new recipe.', 'wp-recipe-maker' ),
					'type' => 'dropdown',
					'options' => array(
						'disabled' => __( 'Hide on recipe card', 'wp-recipe-maker' ),
						'post_author' => __( 'Name of post author', 'wp-recipe-maker' ),
						'custom' => __( 'Custom author per recipe', 'wp-recipe-maker' ),
						'same' => __( 'Same author for every recipe', 'wp-recipe-maker' ),
					),
					'default' => 'disabled',
				),
				array(
					'name' => __( 'Author in Recipe Metadata', 'wp-recipe-maker' ),
					'description' => __( "Hides the byline on the recipe card. When WP Recipe Maker generates structured data, it uses the recipe post author's WordPress display name. You can change that name under Users → Profile → Display name publicly as.", 'wp-recipe-maker' ),
					'documentation' => 'https://help.bootstrapped.ventures/wp-recipe-maker/other-features/links-sharing/author-links/#author-urls-in-recipe-metadata',
					'documentation_text' => __( 'Learn more about the author in recipe metadata', 'wp-recipe-maker' ),
					'dependency' => array(
						'id' => 'recipe_author_display_default',
						'value' => 'disabled',
					),
				),
				array(
					'id' => 'recipe_author_custom_default',
					'name' => __( 'Default Custom Author Name', 'wp-recipe-maker' ),
					'type' => 'text',
					'dependency' => array(
						'id' => 'recipe_author_display_default',
						'value' => 'custom',
					),
					'default' => '',
				),
				array(
					'id' => 'recipe_author_same_name',
					'name' => __( 'Author Name', 'wp-recipe-maker' ),
					'type' => 'text',
					'dependency' => array(
						'id' => 'recipe_author_display_default',
						'value' => 'same',
					),
					'default' => '',
				),
				array(
					'id' => 'recipe_author_same_link',
					'name' => __( 'Author Link', 'wp-recipe-maker' ),
					'description' => __( 'Leave blank to not use a link.', 'wp-recipe-maker' ),
					'type' => 'text',
					'required' => 'premium',
					'dependency' => array(
						'id' => 'recipe_author_display_default',
						'value' => 'same',
					),
					'default' => '',
				),
				array(
					'id' => 'recipe_author_same_link_new_tab',
					'name' => __( 'Open Author Link in New Tab', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'required' => 'premium',
					'dependency' => array(
						'id' => 'recipe_author_display_default',
						'value' => 'same',
					),
					'default' => false,
				),
				array(
					'id' => 'recipe_author_same_image_user_id',
					'name' => __( 'Author Image', 'wp-recipe-maker' ),
					'description' => __( 'Use profile image of a specific author on your site by specifying the user ID or username. Leave blank for no image.', 'wp-recipe-maker' ),
					'type' => 'text',
					'required' => 'premium',
					'dependency' => array(
						'id' => 'recipe_author_display_default',
						'value' => 'same',
					),
					'default' => '',
				),
				array(
					'id' => 'recipe_author_same_bio',
					'name' => __( 'Author Bio', 'wp-recipe-maker' ),
					'description' => __( 'Bio text to display for the same author across all recipes.', 'wp-recipe-maker' ),
					'type' => 'textarea',
					'dependency' => array(
						'id' => 'recipe_author_display_default',
						'value' => 'same',
					),
					'default' => '',
				),
			),
		),
		array(
			'name' => __( 'Other', 'wp-recipe-maker' ),
			'settings' => array(
				array(
					'id' => 'recipe_use_author',
					'name' => __( 'Recipe Author', 'wp-recipe-maker' ),
					'description' => __( 'Post Author to use for the recipe.', 'wp-recipe-maker' ),
					'type' => 'dropdown',
					'options' => array(
						'parent' => __( 'Take over author of parent post', 'wp-recipe-maker' ),
						'manual' => __( 'Manually set author while editing recipe', 'wp-recipe-maker' ),
					),
					'default' => 'parent',
				),
				array(
					'id' => 'recipe_times_use_days',
					'name' => __( 'Use Days for Recipe Times', 'wp-recipe-maker' ),
					'description' => __( 'Input and display days for the recipe times. When disabled, only hours and minutes will be used.', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'default' => true,
				),
				array(
					'id' => 'automatic_amount_fraction_symbols',
					'name' => __( 'Automatic Amount Fraction Symbols', 'wp-recipe-maker' ),
					'description' => __( 'When using fractions in the ingredient amount field, automatically replace with their symbol if available. Recommended for accessibility.', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'default' => false,
				),
			),
		),
		array(
			'name' => __( 'Recipe Modal', 'wp-recipe-maker' ),
			'settings' => array(
				WPRM_Modal_Site_Defaults::setting(),
				array(
					'id' => 'recipe_modal_undo_redo_history',
					'name' => __( 'Undo/Redo History', 'wp-recipe-maker' ),
					'description' => __( 'Store recipe edit history and show Undo/Redo buttons in the recipe modal. Disable this if history tracking causes performance issues on your device.', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'default' => true,
				),
				array(
					'id' => 'recipe_modal_notes_editor',
					'name' => __( 'Notes Editor', 'wp-recipe-maker' ),
					'description' => __( 'The recipe notes are written in the same editor as the rest of the recipe. Choose the WordPress editor if you rely on buttons other plugins add to it. Notes are kept as they are either way. Custom fields of the type "Notes Editor" follow this setting.', 'wp-recipe-maker' ),
					'type' => 'dropdown',
					'options' => array(
						'wprm' => __( 'WP Recipe Maker editor', 'wp-recipe-maker' ),
						'wordpress' => __( 'WordPress editor', 'wp-recipe-maker' ),
					),
					'default' => 'wprm',
				),
				array(
					'id' => 'recipe_modal_ingredient_unit_connectors',
					'name' => __( 'Ingredient Unit Connectors', 'wp-recipe-maker' ),
					'description' => __( 'Show a small connector control between the unit and ingredient name fields. In Auto mode this is enabled for site languages that commonly use ingredient connectors. This is where the recipe editor starts: each user can switch it on or off in Editor preferences, and an ingredient whose unit already has a connector always shows it.', 'wp-recipe-maker' ),
					'type' => 'dropdown',
					'options' => array(
						'auto' => __( 'Auto (based on site language)', 'wp-recipe-maker' ),
						'show' => __( 'Show', 'wp-recipe-maker' ),
						'hide' => __( 'Hide', 'wp-recipe-maker' ),
					),
					'default' => 'auto',
				),
			),
		),
		array(
			'name' => __( 'Ingredient Unit Connector Display', 'wp-recipe-maker' ),
			'description' => __( 'Choose where connectors between ingredient units and names are displayed.', 'wp-recipe-maker' ),
			'settings' => array(
				array(
					'id' => 'ingredient_unit_connectors_in_ingredient_lists',
					'name' => __( 'Show in Ingredient Lists', 'wp-recipe-maker' ),
					'description' => __( 'Show connectors in recipe and print ingredient lists, and in the Cook Mode overview.', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'default' => true,
				),
				array(
					'id' => 'ingredient_unit_connectors_in_inline_ingredients',
					'name' => __( 'Show in Inline Ingredients', 'wp-recipe-maker' ),
					'description' => __( 'Show connectors for ingredients embedded directly in instruction text.', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'default' => true,
				),
				array(
					'id' => 'ingredient_unit_connectors_in_associated_ingredients',
					'name' => __( 'Show in Associated Ingredients', 'wp-recipe-maker' ),
					'description' => __( 'Show connectors for ingredients associated with instruction steps, including in Cook Mode.', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'default' => true,
				),
			),
		),
	),
);
