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

$metadata = array(
	'id' => 'metadata',
	'icon' => 'code',
	'name' => __( 'Recipe Metadata', 'wp-recipe-maker' ),
	'subGroups' => array(
		array(
			'name' => __( 'General', 'wp-recipe-maker' ),
			'settings' => array(
				array(
					'id' => 'yoast_seo_integration',
					'name' => __( 'Integrate with Yoast SEO', 'wp-recipe-maker' ),
					'description' => __( 'Integrate with Yoast SEO Schema (version 11+) when enabled.', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'default' => true,
				),
				array(
					'id' => 'rank_math_integration',
					'name' => __( 'Integrate with Rank Math', 'wp-recipe-maker' ),
					'description' => __( 'Integrate with the Rank Math Schema Graph when enabled.', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'default' => true,
				),
			),
		),
		array(
			'name' => __( 'Recipe fields', 'wp-recipe-maker' ),
			'settings' => array(
				array(
					'id' => 'metadata_include_ingredient_notes',
					'name' => __( 'Include Ingredient Notes', 'wp-recipe-maker' ),
					'description' => __( 'Include the ingredient notes field in the recipeIngredient metadata.', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'default' => true,
				),
				array(
					'id' => 'metadata_suitablefordiet',
					'name' => __( 'Use SuitableForDiet Metadata', 'wp-recipe-maker' ),
					'description' => __( 'Allow setting of Suitable Diets for recipes.', 'wp-recipe-maker' ),
					'documentation' => 'https://schema.org/suitableForDiet',
					'type' => 'toggle',
					'default' => false,
				),
				array(
					'id' => 'metadata_keywords_in_template',
					'name' => __( 'Show keywords in template', 'wp-recipe-maker' ),
					'description' => __( 'Show keywords in the recipe template as well as the metadata.', 'wp-recipe-maker' ),
					'documentation' => 'https://developers.google.com/search/docs/data-types/recipe',
					'type' => 'toggle',
					'default' => true,
				),
			),
		),
		array(
			'name' => __( 'Review Metadata', 'wp-recipe-maker' ),
			'description' => __( 'Reviews are written comments from actual visitors that are specifically reviewing the recipe.', 'wp-recipe-maker' ),
			'documentation' => 'https://developers.google.com/search/docs/appearance/structured-data/review-snippet#guidelines',
			'settings' => array(
				array(
					'id' => 'metadata_review_include',
					'name' => __( 'Include Review Metadata', 'wp-recipe-maker' ),
					'description' => __( 'Include review metadata as part of the recipe metadata.', 'wp-recipe-maker' ),
					'type' => 'dropdown',
					'options' => array(
						'always' => __( 'Always include, for any recipe that has comments with ratings', 'wp-recipe-maker' ),
						'featured_only' => __( 'Only output review metadata with comments that have been specifically set as "Featured Review"', 'wp-recipe-maker' ),
						'never' => __( 'Never include review metadata', 'wp-recipe-maker' ),
					),
					'default' => 'always',
				),
				array(
					'id' => 'metadata_review_append_featured',
					'name' => __( 'Append Featured Reviews', 'wp-recipe-maker' ),
					'description' => __( 'Featured Reviews will always be included, optionally appended by regular comments with a rating', 'wp-recipe-maker' ),
					'type' => 'dropdown',
					'options' => array(
						'no' => __( 'No, if there is at least 1 "Featured Review" for this recipe, do not include other comments', 'wp-recipe-maker' ),
						'yes_5' => __( 'Yes, if there are less than 5 "Featured Reviews", append with other comments', 'wp-recipe-maker' ),
						'yes_10' => __( 'Yes, if there are less than 10 "Featured Reviews", append with other comments', 'wp-recipe-maker' ),
					),
					'default' => 'no',
					'dependency' => array(
						'id' => 'metadata_review_include',
						'value' => 'always',
					),
				),
			),
		),
		array(
			'name' => __( 'Guided Recipes', 'wp-recipe-maker' ),
			'settings' => array(
				array(
					'id' => 'metadata_restrict_ingredient_length',
					'name' => __( 'Restrict Ingredient Length', 'wp-recipe-maker' ),
					'description' => __( 'Try to prevent "Invalid string length" warning for ingredients by not including ingredient notes if they get too long.', 'wp-recipe-maker' ),
					'documentation' => 'https://help.bootstrapped.ventures/article/263-metadata-for-guided-recipes',
					'type' => 'toggle',
					'default' => true,
				),
				array(
					'id' => 'metadata_instruction_name',
					'name' => __( 'Instruction Name Field', 'wp-recipe-maker' ),
					'description' => __( 'How to handle the name field that Google wants for every instruction step.', 'wp-recipe-maker' ),
					'documentation' => 'https://help.bootstrapped.ventures/article/263-metadata-for-guided-recipes',
					'type' => 'dropdown',
					'options' => array(
						'ignore' => __( 'Hide and ignore name field (this will get you warnings in Google Search Console)', 'wp-recipe-maker' ),
						'reuse' => __( 'Use regular instruction text if name is not set', 'wp-recipe-maker' ),
						'strict' => __( 'Only use in metadata when explicitely set in recipe', 'wp-recipe-maker' ),
					),
					'default' => 'reuse',
				),
			),
		),
		array(
			'name' => __( 'Archive Pages', 'wp-recipe-maker' ),
			'settings' => array(
				array(
					'id' => 'itemlist_metadata_archive_pages',
					'name' => __( 'Automatic ItemList Metadata', 'wp-recipe-maker' ),
					'description' => __( 'Automatically output ItemList metadata on archive pages.', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'default' => false,
				),
				array(
					'id' => 'itemlist_metadata_archive_pages_post_types',
					'name' => __( 'Post Type Behaviour', 'wp-recipe-maker' ),
					'description' => __( 'Handle archive pages for all post types or just the recipe post type.', 'wp-recipe-maker' ),
					'type' => 'dropdown',
					'options' => array(
						'wprm' => __( 'Only include metadata for the WPRM recipe post type (prevents searching the content)', 'wp-recipe-maker' ),
						'all' => __( 'Search all post types for recipes inside of the post content to include in the metadata', 'wp-recipe-maker' ),
					),
					'default' => 'all',
					'dependency' => array(
						'id' => 'itemlist_metadata_archive_pages',
						'value' => true,
					),
				),
			),
		),
		array(
			'name' => __( 'Video Metadata', 'wp-recipe-maker' ),
			'settings' => array(
				array(
					'id' => 'metadata_youtube_service',
					'name' => __( 'YouTube video details', 'wp-recipe-maker' ),
					'description' => __( 'Choose how this site retrieves video details for search engines. By enabling either service you agree to the YouTube Terms of Service and the video metadata privacy policy. The free service sends the video ID and plugin version to Bootstrapped Ventures, which also sees your server IP. A personal key sends requests directly to Google using your own quota. Details refresh after edits and on visits after a week. Saved YouTube details expire after 29 days. Playback works with this setting off.', 'wp-recipe-maker' ),
					'documentation' => WPRM_URL . 'youtube-metadata-privacy.html',
					'documentation_text' => __( 'YouTube terms and video metadata privacy policy', 'wp-recipe-maker' ),
					'type' => 'dropdown',
					'options' => array(
						'off' => __( 'Off', 'wp-recipe-maker' ),
						'personal' => __( 'Use my personal YouTube API key', 'wp-recipe-maker' ),
						'proxy' => __( 'Use the free Bootstrapped Ventures service', 'wp-recipe-maker' ),
					),
					'default' => 'off',
				),
				array(
					'id' => 'metadata_youtube_api_key',
					'name' => __( 'Personal YouTube Data API key', 'wp-recipe-maker' ),
					'description' => __( 'Select the personal key option above to use your own Google quota. Without a key, personal lookups stay off. Your key is never sent to Bootstrapped Ventures.', 'wp-recipe-maker' ),
					'documentation' => 'https://help.bootstrapped.ventures/article/260-setting-your-own-youtube-data-api-key',
					'type' => 'text',
					'default' => '',
				),
				array(
					'id' => 'metadata_video_creator_type',
					'name' => __( 'Video Creator Type', 'wp-recipe-maker' ),
					'description' => __( 'Type to use for the video creator when it comes from the video provider, like a YouTube channel or the site name returned by Mediavine.', 'wp-recipe-maker' ),
					'type' => 'dropdown',
					'options' => array(
						'Organization' => __( 'Organization', 'wp-recipe-maker' ),
						'Person' => __( 'Person', 'wp-recipe-maker' ),
					),
					'default' => 'Organization',
				),
				array(
					'id' => 'metadata_video_creator_fallback',
					'name' => __( 'Video Creator Fallback', 'wp-recipe-maker' ),
					'description' => __( 'When the video provider does not return a creator, optionally use the recipe author instead.', 'wp-recipe-maker' ),
					'type' => 'dropdown',
					'options' => array(
						'uploads' => __( 'Use recipe author for videos uploaded to the Media Library only', 'wp-recipe-maker' ),
						'all' => __( 'Use recipe author for all videos', 'wp-recipe-maker' ),
						'never' => __( 'Never use the recipe author', 'wp-recipe-maker' ),
					),
					'default' => 'uploads',
				),
			),
		),
		array(
			'name' => __( 'Advanced', 'wp-recipe-maker' ),
			'settings' => array(
				array(
					'id' => 'metadata_location',
					'name' => __( 'Output Recipe Metadata', 'wp-recipe-maker' ),
					'description' => __( 'Use "Next to recipe in HTML body element" when your recipe is not part of the post content but placed elsewhere using custom code.', 'wp-recipe-maker' ),
					'type' => 'dropdown',
					'options' => array(
						'head' => __( 'In HTML head element', 'wp-recipe-maker' ),
						'recipe' => __( 'Next to recipe in HTML body element', 'wp-recipe-maker' ),
					),
					'default' => 'head',
				),
				array(
					'id' => 'metadata_only_show_for_first_recipe',
					'name' => __( 'Only show metadata for first recipe', 'wp-recipe-maker' ),
					'description' => __( 'When enabled, only the metadata for the very first food recipe on the page will get added.', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'default' => false,
				),
				array(
					'id' => 'metadata_force_mediavine_video_output',
					'name' => __( 'Force Mediavine video metadata', 'wp-recipe-maker' ),
					'description' => __( 'When enabled, the Mediavine video metadata will get output as well as the recipe video metadata. This is their recommendation but results in duplicate video metadata.', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'default' => true,
				),
			),
		),
	),
);
