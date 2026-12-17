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

$recipe_template_type_settings = array();

if ( WPRM_Settings::show_recipe_type_template_toggle() ) {
	$recipe_template_type_settings[] = array(
		'id' => 'recipe_template_show_types',
		'name' => __( 'Show unused non-food template settings', 'wp-recipe-maker' ),
		'description' => __( 'Enable to choose templates for how-to instructions and other recipes before you have created those recipe types. Once a recipe type exists, its template settings show automatically.', 'wp-recipe-maker' ),
		'type' => 'toggle',
		'default' => false,
	);
}

$recipe_template_type_settings[] = array(
	'id' => 'recipe_template_show_advanced',
	'name' => __( 'Show advanced options', 'wp-recipe-maker' ),
	'description' => __( 'Enable to change the templates for archive, AMP or RSS feed pages.', 'wp-recipe-maker' ),
	'type' => 'toggle',
	'default' => false,
);

$recipe_template = array(
	'id' => 'recipeTemplate',
	'icon' => 'doc',
	'name' => __( 'Recipe Template', 'wp-recipe-maker' ),
	'dependency' => array(
		'id' => 'recipe_template_mode',
		'value' => 'modern',
	),
	'subGroups' => array(
		array(
			'settings' => $recipe_template_type_settings,
		),
		array(
			'name' => __( 'Default Recipe Template', 'wp-recipe-maker' ),
			'description' => __( 'Fully customize these templates in the Template Editor.', 'wp-recipe-maker' ),
			'settings' => array(
				array(
					'id' => 'default_recipe_template_modern',
					'name' => __( 'Food Recipe Template', 'wp-recipe-maker' ),
					'description' => __( 'Default template to use for the food recipes on your website.', 'wp-recipe-maker' ),
					'type' => 'dropdownTemplateModern',
					'default' => 'meadow',
					// Ends the dropdown with a row that leads to more designs in WPRM Kitchen.
					'kitchen_designs' => true,
				),
				array(
					'id' => 'default_howto_recipe_template_modern',
					'name' => __( 'How-to Instructions Template', 'wp-recipe-maker' ),
					'description' => __( 'Default template to use for the how-to instructions on your website.', 'wp-recipe-maker' ),
					'type' => 'dropdownTemplateModern',
					'default' => 'compact-howto',
					// Ends the dropdown with a row that leads to more designs in WPRM Kitchen.
					'kitchen_designs' => true,
					'dependency' => WPRM_Settings::get_recipe_type_template_dependency( 'howto' ),
				),
				array(
					'id' => 'default_other_recipe_template_modern',
					'name' => __( 'Other Recipe Template', 'wp-recipe-maker' ),
					'description' => __( 'Default template to use for the "other (no metadata)" recipes on your website.', 'wp-recipe-maker' ),
					'type' => 'dropdownTemplateModern',
					'default' => 'meadow',
					// Ends the dropdown with a row that leads to more designs in WPRM Kitchen.
					'kitchen_designs' => true,
					'dependency' => WPRM_Settings::get_recipe_type_template_dependency( 'other' ),
				),
			),
		),
		array(
			'name' => __( 'Template Fonts', 'wp-recipe-maker' ),
			'settings' => array(
				array(
					'id' => 'template_builtin_fonts',
					'name' => __( 'Load fonts of built-in templates', 'wp-recipe-maker' ),
					'description' => __( 'Built-in templates like Meadow are designed with their own fonts. Enable to have WP Recipe Maker load those fonts for your visitors. When disabled, visitors only see them if your site already loads the same fonts (through your theme, for example).', 'wp-recipe-maker' ),
					'type' => 'toggle',
					// Replaced by the site's own default (WPRM_Template_Fonts::set_setting_default()): on for a
					// new install, off for an existing site and until decided. Resetting the settings turns it on.
					'default' => false,
					'sanitize' => array( 'WPRM_Template_Fonts', 'sanitize_setting' ),
				),
			),
		),
		array(
			'name' => __( 'Advanced Template Options', 'wp-recipe-maker' ),
			'description' => __( 'Use these settings to change how the recipe looks in other parts of your website:', 'wp-recipe-maker' ),
			'dependency' => array(
				'id' => 'recipe_template_show_advanced',
				'value' => true,
			),
			'settings' => array(
				array(
					'id' => 'default_recipe_archive_template',
					'name' => __( 'Archive Template', 'wp-recipe-maker' ),
					'description' => __( 'Default template to use in archives (like home and category pages).', 'wp-recipe-maker' ),
					'type' => 'dropdownTemplateModern',
					'options' => array(
						'default_recipe_template' => __( 'Use same as Default Recipe Template', 'wp-recipe-maker' ),
					),
					'default' => 'default_recipe_template',
				),
				array(
					'id' => 'default_recipe_amp_template',
					'name' => __( 'AMP Template', 'wp-recipe-maker' ),
					'description' => __( 'Default template to use for AMP pages.', 'wp-recipe-maker' ),
					'type' => 'dropdownTemplateModern',
					'options' => array(
						'default_recipe_template' => __( 'Use same as Default Recipe Template', 'wp-recipe-maker' ),
					),
					'default' => 'basic',
				),
				array(
					'id' => 'default_recipe_feed_template',
					'name' => __( 'RSS Feed Template', 'wp-recipe-maker' ),
					'description' => __( 'Default template to use for RSS feeds.', 'wp-recipe-maker' ),
					'type' => 'dropdownTemplateModern',
					'options' => array(
						'default_recipe_template' => __( 'Use same as Default Recipe Template', 'wp-recipe-maker' ),
					),
					'default' => 'basic',
				),
			),
		),
	),
);

if ( ! $premium_active ) {
	$recipe_template['description'] = __( 'Get access to more recipe templates with WP Recipe Maker Premium.', 'wp-recipe-maker' );
	$recipe_template['documentation'] = 'https://help.bootstrapped.ventures/article/53-template-editor';
}
