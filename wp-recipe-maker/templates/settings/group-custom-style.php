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

$custom_style = array(
	'id' => 'customStyle',
	'icon' => 'brush',
	'name' => __( 'Custom Style', 'wp-recipe-maker' ),
	'settings' => array(
		array(
			'id' => 'features_custom_style',
			'name' => __( 'Use Custom Styling', 'wp-recipe-maker' ),
			'description' => __( "Disable if you don't want to output inline CSS.", 'wp-recipe-maker' ) . ' ' . __( 'If you do so, styling changes will have to be made elsewhere and not from this settings page.', 'wp-recipe-maker' ),
			'type' => 'toggle',
			'default' => true,
		),
	),
	'subGroups' => array(
		array(
			'name' => __( 'CSS Code', 'wp-recipe-maker' ),
			'settings' => array(
				array(
					'id' => 'recipe_css',
					'name' => __( 'Recipe CSS', 'wp-recipe-maker' ),
					'description' => __( 'This custom styling will be output on your website.', 'wp-recipe-maker' ),
					'type' => 'code',
					'code' => 'css',
					'default' => '',
					'dependency' => array(
						'id' => 'features_custom_style',
						'value' => true,
					),
				),
					array(
						'id' => 'print_css',
						'name' => __( 'Recipe Print CSS', 'wp-recipe-maker' ),
						'description' => __( 'This custom styling will be output on the recipe print page.', 'wp-recipe-maker' ),
						'type' => 'code',
						'code' => 'css',
						'default' => '',
						'dependency' => array(
							'id' => 'print_access',
							'value' => 'disabled',
							'type' => 'inverse',
						),
					),
					array(
						'id' => 'pdf_download_css',
						'name' => __( 'PDF Download CSS', 'wp-recipe-maker' ),
						'description' => __( 'This custom styling will be output on the recipe PDF download page.', 'wp-recipe-maker' ),
						'type' => 'code',
						'code' => 'css',
						'default' => '',
						'dependency' => array(
							'id' => 'print_access',
							'value' => 'disabled',
							'type' => 'inverse',
						),
					),
				),
			),
		array(
			'name' => __( 'Tooltips', 'wp-recipe-maker' ),
			'settings' => array(
				array(
					'id' => 'tooltip_background_color',
					'name' => __( 'Background Color', 'wp-recipe-maker' ),
					'type' => 'color',
					'default' => '#333333',
				),
				array(
					'id' => 'tooltip_text_color',
					'name' => __( 'Text Color', 'wp-recipe-maker' ),
					'type' => 'color',
					'default' => '#FFFFFF',
				),
				array(
					'id' => 'tooltip_link_color',
					'name' => __( 'Link Color', 'wp-recipe-maker' ),
					'type' => 'color',
					'default' => '#FFFFFF',
				),
				array(
					'id' => 'tooltip_dropdown_styling',
					'name' => __( 'Style dropdown in tooltip', 'wp-recipe-maker' ),
					'description' => __( 'Enable to apply custom styling on any dropdowns that appear in our tooltips.', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'default' => false,
				),
				array(
					'id' => 'tooltip_dropdown_background_color',
					'name' => __( 'Dropdown Background Color', 'wp-recipe-maker' ),
					'type' => 'color',
					'default' => '#333333',
					'dependency' => array(
						'id' => 'tooltip_dropdown_styling',
						'value' => true,
					),
				),
				array(
					'id' => 'tooltip_dropdown_border_color',
					'name' => __( 'Dropdown Border Color', 'wp-recipe-maker' ),
					'type' => 'color',
					'default' => '#333333',
					'dependency' => array(
						'id' => 'tooltip_dropdown_styling',
						'value' => true,
					),
				),
				array(
					'id' => 'tooltip_dropdown_text_color',
					'name' => __( 'Dropdown Text Color', 'wp-recipe-maker' ),
					'type' => 'color',
					'default' => '#FFFFFF',
					'dependency' => array(
						'id' => 'tooltip_dropdown_styling',
						'value' => true,
					),
				),
				array(
					'id' => 'tooltip_dropdown_font_size',
					'name' => __( 'Dropdown Font Size', 'wp-recipe-maker' ),
					'type' => 'number',
					'suffix' => 'px',
					'default' => '16',
					'dependency' => array(
						'id' => 'tooltip_dropdown_styling',
						'value' => true,
					),
				),
			),
			'dependency' => array(
				'id' => 'features_custom_style',
				'value' => true,
			),
		),
		array(
			'name' => __( 'Popup Modal', 'wp-recipe-maker' ),
			'description' => __( 'Some plugin features will make a modal pop up for users to interact with. With these settings you can change how that modal will appear to match the styling of your site.', 'wp-recipe-maker' ),
			'settings' => array(
				array(
					'id' => 'modal_font_size',
					'name' => __( 'Font Size', 'wp-recipe-maker' ),
					'type' => 'number',
					'suffix' => 'px',
					'default' => '16',
				),
				array(
					'id' => 'modal_background_color',
					'name' => __( 'Background Color', 'wp-recipe-maker' ),
					'type' => 'color',
					'default' => '#ffffff',
				),
				array(
					'id' => 'modal_title_color',
					'name' => __( 'Title Text Color', 'wp-recipe-maker' ),
					'type' => 'color',
					'default' => '#000000',
				),
				array(
					'id' => 'modal_content_color',
					'name' => __( 'Content Text Color', 'wp-recipe-maker' ),
					'type' => 'color',
					'default' => '#444444',
				),
				array(
					'id' => 'modal_button_background_color',
					'name' => __( 'Button Background Color', 'wp-recipe-maker' ),
					'type' => 'color',
					'default' => '#444444',
				),
				array(
					'id' => 'modal_button_text_color',
					'name' => __( 'Button Text Color', 'wp-recipe-maker' ),
					'type' => 'color',
					'default' => '#ffffff',
				),
				array(
					'id' => 'modal_accent_color',
					'name' => __( 'Accent Color', 'wp-recipe-maker' ),
					'type' => 'color',
					'default' => '#747B2D',
				),
			),
			'dependency' => array(
				'id' => 'features_custom_style',
				'value' => true,
			),
		),
		array(
			'name' => __( 'Kitchen Timers', 'wp-recipe-maker' ),
			'description' => __( 'Timers that visitors start from the recipe or Cook Mode. They use the Popup Modal colors unless you pick their own here.', 'wp-recipe-maker' ),
			'required' => 'premium',
			'settings' => array(
				array(
					'id' => 'timer_show_clock_icon',
					'name' => __( 'Show clock icon next to timer links', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'default' => true,
				),
				array(
					'id' => 'timer_position',
					'name' => __( 'Position', 'wp-recipe-maker' ),
					'description' => __( 'Corner of the screen for the timers on larger screens. On phones they sit at the bottom of the screen.', 'wp-recipe-maker' ),
					'type' => 'dropdown',
					'options' => array(
						'right' => __( 'Bottom right', 'wp-recipe-maker' ),
						'left' => __( 'Bottom left', 'wp-recipe-maker' ),
					),
					'default' => 'right',
				),
				array(
					'id' => 'timer_offset',
					'name' => __( 'Space Below', 'wp-recipe-maker' ),
					'description' => __( 'Raise the timers above a sticky bar of your site, like an ad or cookie bar.', 'wp-recipe-maker' ),
					'type' => 'number',
					'suffix' => 'px',
					'default' => '16',
				),
				array(
					'id' => 'timer_own_colors',
					'name' => __( 'Own Timer Colors', 'wp-recipe-maker' ),
					'description' => __( 'Off: the timers use the Popup Modal background, text and accent colors.', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'default' => false,
					'dependency' => array(
						'id' => 'features_custom_style',
						'value' => true,
					),
				),
				array(
					'id' => 'timer_background_color',
					'name' => __( 'Background Color', 'wp-recipe-maker' ),
					'type' => 'color',
					'default' => '#ffffff',
					'dependency' => array(
						array(
							'id' => 'features_custom_style',
							'value' => true,
						),
						array(
							'id' => 'timer_own_colors',
							'value' => true,
						),
					),
				),
				array(
					'id' => 'timer_text_color',
					'name' => __( 'Text Color', 'wp-recipe-maker' ),
					'type' => 'color',
					'default' => '#444444',
					'dependency' => array(
						array(
							'id' => 'features_custom_style',
							'value' => true,
						),
						array(
							'id' => 'timer_own_colors',
							'value' => true,
						),
					),
				),
				array(
					'id' => 'timer_accent_color',
					'name' => __( 'Accent Color', 'wp-recipe-maker' ),
					'type' => 'color',
					'default' => '#747B2D',
					'dependency' => array(
						array(
							'id' => 'features_custom_style',
							'value' => true,
						),
						array(
							'id' => 'timer_own_colors',
							'value' => true,
						),
					),
				),
				array(
					'id' => 'timer_ready_color',
					'name' => __( 'Ready Color', 'wp-recipe-maker' ),
					'description' => __( 'Shows when a timer is done, with white text on it.', 'wp-recipe-maker' ),
					'type' => 'color',
					'default' => '#B93A0F',
					'dependency' => array(
						'id' => 'features_custom_style',
						'value' => true,
					),
				),
			),
		),
	),
);
