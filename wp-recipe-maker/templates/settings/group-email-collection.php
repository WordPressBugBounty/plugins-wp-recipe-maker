<?php
/**
 * Template for the email collection settings.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/templates/settings
 */

// Reader-facing text is stored as plain text; it is part of the consent evidence.
$email_collection_text = function( $id, $max, $multiline = false ) {
	return function( $value ) use ( $id, $max, $multiline ) {
		$value = WPRM_Email_Collection::normalize_text( $value, $max, $multiline );
		do_action( 'wpml_register_single_string', 'wp-recipe-maker', 'Setting - ' . $id, $value );
		return $value;
	};
};

$email_collection_color = function( $default ) {
	return function( $value ) use ( $default ) {
		return WPRM_Email_Collection::sanitize_color( $value, $default );
	};
};

$email_collection_font_options = array();
foreach ( WPRM_Email_Collection::get_font_options() as $email_collection_font_key => $email_collection_font ) {
	$email_collection_font_options[ $email_collection_font_key ] = $email_collection_font['label'];
}

$email_collection_colors = WPRM_Email_Collection::color_defaults();

$email_collection_editor_url = function_exists( 'admin_url' ) ? admin_url( 'admin.php?page=' . WPRM_Email_Collection::EDITOR_PAGE ) : '';

// Every place has its own on/off toggle, shown on the regular settings page, and its own
// wording (WPRM_Email_Collection::places()), edited in the signup form editor. The first
// place keeps the setting IDs from before there were several places.
$email_collection_place_toggles = array();
$email_collection_place_labels = array();
$email_collection_label_fields = array(
	'heading' => array(
		'name' => __( 'Heading', 'wp-recipe-maker' ),
		'type' => 'text',
		'max' => 120,
	),
	'description' => array(
		'name' => __( 'Description', 'wp-recipe-maker' ),
		'type' => 'textarea',
		'max' => 600,
		'multiline' => true,
	),
	'submit_label' => array(
		'name' => __( 'Signup Button', 'wp-recipe-maker' ),
		'description' => __( 'Should explicitly mention the newsletter or subscribing, not just "Continue".', 'wp-recipe-maker' ),
		'type' => 'text',
		'max' => 60,
		'required_text' => true,
	),
	'skip_label' => array(
		'name' => __( 'Continue Without Signing Up Button', 'wp-recipe-maker' ),
		'description' => __( 'Lets readers go ahead right away.', 'wp-recipe-maker' ),
		'type' => 'text',
		'max' => 60,
		'required_text' => true,
	),
	'checkbox_label' => array(
		'name' => __( 'Newsletter Checkbox', 'wp-recipe-maker' ),
		'description' => __( 'Never ticked in advance. Readers who tick it also sign up for your newsletter.', 'wp-recipe-maker' ),
		'type' => 'text',
		'max' => 120,
		'required_text' => true,
	),
	'confirmation' => array(
		'name' => __( 'Confirmation', 'wp-recipe-maker' ),
		'description' => __( 'Shown in the dialog after the email was sent.', 'wp-recipe-maker' ),
		'type' => 'text',
		'max' => 200,
		'required_text' => true,
	),
);
// A place the reader starts names what the button does: sending the recipe.
$email_collection_request_fields = array(
	'submit_label' => array(
		'name' => __( 'Send Button', 'wp-recipe-maker' ),
		'description' => __( 'Sends the recipe to the address entered.', 'wp-recipe-maker' ),
	),
);
foreach ( WPRM_Email_Collection::places() as $email_collection_place_id => $email_collection_place ) {
	$email_collection_place_toggles[] = array(
		'id' => 'email_collection_' . $email_collection_place['setting'],
		'name' => $email_collection_place['label'],
		'description' => $email_collection_place['description'],
		'type' => 'toggle',
		'default' => $email_collection_place['default'],
		'required' => $email_collection_place['required'],
		'place' => $email_collection_place_id,
	);

	foreach ( $email_collection_place['labels'] as $email_collection_copy_key => $email_collection_setting_key ) {
		$email_collection_field = $email_collection_label_fields[ $email_collection_copy_key ];
		if ( WPRM_Email_Collection::KIND_REQUEST === $email_collection_place['kind'] && isset( $email_collection_request_fields[ $email_collection_copy_key ] ) ) {
			$email_collection_field = array_merge( $email_collection_field, $email_collection_request_fields[ $email_collection_copy_key ] );
		}
		$email_collection_id = 'email_collection_' . $email_collection_setting_key;

		$email_collection_label = array(
			'id' => $email_collection_id,
			'name' => $email_collection_field['name'],
			'type' => $email_collection_field['type'],
			'max' => $email_collection_field['max'],
			'default' => $email_collection_place['default_labels'][ $email_collection_copy_key ],
			'sanitize' => $email_collection_text( $email_collection_id, $email_collection_field['max'], ! empty( $email_collection_field['multiline'] ) ),
			'place' => $email_collection_place_id,
			// The shared field this one replaces for its place, if any (like the heading).
			'copy' => $email_collection_copy_key,
		);
		if ( isset( $email_collection_field['description'] ) ) {
			$email_collection_label['description'] = $email_collection_field['description'];
		}
		if ( ! empty( $email_collection_field['required_text'] ) ) {
			$email_collection_label['required_text'] = true;
		}
		$email_collection_place_labels[] = $email_collection_label;
	}
}

// Shown on the regular settings page: turning the prompt on, where to ask, and a way into the form editor.
$email_collection = array(
	'id' => 'emailCollection',
	'icon' => 'at',
	'name' => __( 'Email Collection', 'wp-recipe-maker' ),
	// Every setting here only does something with Premium: the Settings page lists the group under
	// "With an upgrade" on Free. The collected emails themselves stay on the Manage page.
	'required' => 'premium',
	'description' => __( 'Optionally invite readers to sign up for your newsletter before they print a recipe, download a recipe PDF or print from Recipe Collections. Readers can always skip it and continue right away. Signup requests are stored on this website and listed on the WP Recipe Maker > Manage page. Nothing is sent to an email provider, and a saved request is not a confirmed subscription.', 'wp-recipe-maker' ),
	'subGroups' => array(
		array(
			'name' => __( 'Signup Prompt', 'wp-recipe-maker' ),
			'required' => 'premium',
			'settings' => array(
				array(
					'id' => 'email_collection_enabled',
					'name' => __( 'Enable Newsletter Signup Prompt', 'wp-recipe-maker' ),
					'description' => __( 'Show an optional newsletter signup prompt in the places switched on under Where to Ask (by default before printing a recipe). Requires a privacy policy link and printing to be enabled.', 'wp-recipe-maker' ),
					'type' => 'toggle',
					'default' => false,
				),
				array(
					'name' => __( 'Signup Form', 'wp-recipe-maker' ),
					'description' => __( 'Change the wording, privacy links and style, with a live preview. You can set it up before enabling the prompt.', 'wp-recipe-maker' ),
					'type' => 'button',
					'button' => __( 'Edit signup form', 'wp-recipe-maker' ),
					'link' => $email_collection_editor_url,
				),
			),
		),
		array(
			'name' => __( 'Where to Ask', 'wp-recipe-maker' ),
			'description' => __( 'Choose where readers are invited to sign up. A place whose feature is not available on this website never shows the form.', 'wp-recipe-maker' ),
			'dependency' => array(
				'id' => 'email_collection_enabled',
				'value' => true,
			),
			'settings' => $email_collection_place_toggles,
		),
		array(
			'name' => __( 'Recipe Email', 'wp-recipe-maker' ),
			'description' => __( 'The email readers get when they ask for a recipe with the "Email Me" button. Use %recipe_name% and %site_name% as placeholders.', 'wp-recipe-maker' ),
			'dependency' => array(
				array(
					'id' => 'email_collection_enabled',
					'value' => true,
				),
				array(
					'id' => 'email_collection_place_email_recipe',
					'value' => true,
				),
			),
			'settings' => array(
				array(
					'id' => 'email_collection_recipe_email_subject',
					'name' => __( 'Email Subject', 'wp-recipe-maker' ),
					'type' => 'text',
					'default' => __( '%recipe_name% from %site_name%', 'wp-recipe-maker' ),
					'sanitize' => $email_collection_text( 'email_collection_recipe_email_subject', 200 ),
				),
				array(
					'id' => 'email_collection_recipe_email_intro',
					'name' => __( 'Intro Line', 'wp-recipe-maker' ),
					'description' => __( 'Keep it about the recipe the reader asked for: no offers or other promotion.', 'wp-recipe-maker' ),
					'type' => 'text',
					'default' => __( 'Here is the recipe you asked for.', 'wp-recipe-maker' ),
					'sanitize' => $email_collection_text( 'email_collection_recipe_email_intro', 300 ),
				),
				array(
					'id' => 'email_collection_recipe_email_content',
					'name' => __( 'Email Contains', 'wp-recipe-maker' ),
					'type' => 'dropdown',
					'options' => array(
						'full' => __( 'The full recipe', 'wp-recipe-maker' ),
						'summary' => __( 'A summary with a link to the recipe', 'wp-recipe-maker' ),
					),
					'default' => 'full',
				),
			),
		),
	),
);

/*
 * Edited on the separate signup form page (WPRM_Email_Collection_Editor), not on
 * the regular settings page. Kept in the settings structure so defaults,
 * sanitization, translations and settings transfer keep working unchanged.
 */
$email_collection_form = array(
	'id' => 'emailCollectionForm',
	'hidden' => true,
	'name' => __( 'Signup Form', 'wp-recipe-maker' ),
	'subGroups' => array(
		array(
			'name' => __( 'Newsletter Copy', 'wp-recipe-maker' ),
			'description' => __( 'Plain text only. Make the main button clearly ask for a newsletter signup. Changing the copy keeps the evidence of what earlier readers saw.', 'wp-recipe-maker' ),
			// The wording of every place comes last: the editor shows one place's at a time.
			'settings' => array_merge( array(
				array(
					'id' => 'email_collection_heading',
					'name' => __( 'Heading', 'wp-recipe-maker' ),
					'type' => 'text',
					'max' => 120,
					'default' => __( 'Get new recipes by email', 'wp-recipe-maker' ),
					'sanitize' => $email_collection_text( 'email_collection_heading', 120 ),
				),
				array(
					'id' => 'email_collection_description',
					'name' => __( 'Newsletter Description', 'wp-recipe-maker' ),
					'description' => __( 'Describe your newsletter: what readers will receive and how often.', 'wp-recipe-maker' ),
					'type' => 'textarea',
					'max' => 600,
					'default' => __( 'Sign up for our newsletter to receive new recipes and cooking tips.', 'wp-recipe-maker' ),
					'sanitize' => $email_collection_text( 'email_collection_description', 600, true ),
				),
				array(
					'id' => 'email_collection_email_label',
					'name' => __( 'Email Field Label', 'wp-recipe-maker' ),
					'type' => 'text',
					'max' => 80,
					'required_text' => true,
					'default' => __( 'Email address', 'wp-recipe-maker' ),
					'sanitize' => $email_collection_text( 'email_collection_email_label', 80 ),
				),
				array(
					'id' => 'email_collection_email_placeholder',
					'name' => __( 'Email Field Placeholder', 'wp-recipe-maker' ),
					'description' => __( 'Optional example shown inside the empty field.', 'wp-recipe-maker' ),
					'type' => 'text',
					'max' => 80,
					'default' => '',
					'sanitize' => $email_collection_text( 'email_collection_email_placeholder', 80 ),
				),
			), $email_collection_place_labels ),
		),
		array(
			'name' => __( 'Privacy & Contact', 'wp-recipe-maker' ),
			'description' => __( 'Readers see a privacy policy link and a link to contact you about their signup below the form. Explain in your privacy policy how readers can unsubscribe or ask you to delete their address, before you send a first newsletter.', 'wp-recipe-maker' ),
			'settings' => array(
				array(
					'id' => 'email_collection_privacy_url',
					'name' => __( 'Privacy Policy URL', 'wp-recipe-maker' ),
					'description' => __( 'Leave empty to use the privacy policy page set in Settings > Privacy. The prompt is only shown when a privacy policy link is available.', 'wp-recipe-maker' ),
					'type' => 'text',
					'input' => 'url',
					'max' => 2048,
					'default' => '',
					'sanitize' => function( $value ) {
						return WPRM_Email_Collection::sanitize_http_url( $value );
					},
				),
				array(
					'id' => 'email_collection_privacy_label',
					'name' => __( 'Privacy Policy Link Text', 'wp-recipe-maker' ),
					'type' => 'text',
					'max' => 80,
					'required_text' => true,
					'default' => __( 'Privacy policy', 'wp-recipe-maker' ),
					'sanitize' => $email_collection_text( 'email_collection_privacy_label', 80 ),
				),
				array(
					'id' => 'email_collection_withdrawal_contact',
					'name' => __( 'Contact for Signups', 'wp-recipe-maker' ),
					'description' => __( 'Email address or URL where readers can ask about their signup, unsubscribe or ask for deletion. Shown publicly as a link below the form.', 'wp-recipe-maker' ),
					'type' => 'text',
					'input' => 'contact',
					'max' => 2048,
					'default' => '',
					'sanitize' => function( $value ) {
						$value = trim( (string) $value );
						if ( strlen( $value ) <= WPRM_Email_Collection::EMAIL_MAX_LENGTH && is_email( $value ) ) {
							return $value;
						}
						return WPRM_Email_Collection::sanitize_http_url( $value );
					},
				),
				array(
					'id' => 'email_collection_contact_label',
					'name' => __( 'Contact Link Text', 'wp-recipe-maker' ),
					'type' => 'text',
					'max' => 80,
					'required_text' => true,
					'default' => __( 'Contact us about your signup', 'wp-recipe-maker' ),
					'sanitize' => $email_collection_text( 'email_collection_contact_label', 80 ),
				),
				array(
					'id' => 'email_collection_privacy_notice',
					'name' => __( 'Short Notice (optional)', 'wp-recipe-maker' ),
					'description' => __( 'Optional sentence shown above the links, for example how often you send emails. Leave empty when your privacy policy already covers it.', 'wp-recipe-maker' ),
					'type' => 'textarea',
					'max' => 600,
					'default' => '',
					'sanitize' => $email_collection_text( 'email_collection_privacy_notice', 600, true ),
				),
			),
		),
		array(
			'name' => __( 'Appearance', 'wp-recipe-maker' ),
			'description' => __( 'Styles set spacing, borders and corners. Colors and fonts can be changed independently. Bundled fonts are served from this website.', 'wp-recipe-maker' ),
			'settings' => array(
				array(
					'id' => 'email_collection_preset',
					'name' => __( 'Style', 'wp-recipe-maker' ),
					'type' => 'dropdown',
					'options' => array(
						'minimal' => __( 'Minimal', 'wp-recipe-maker' ),
						'soft' => __( 'Soft', 'wp-recipe-maker' ),
						'editorial' => __( 'Editorial', 'wp-recipe-maker' ),
					),
					'default' => 'minimal',
				),
				array(
					'id' => 'email_collection_spacing',
					'name' => __( 'Spacing', 'wp-recipe-maker' ),
					'type' => 'dropdown',
					'options' => array(
						'preset' => __( 'Use style default', 'wp-recipe-maker' ),
						'compact' => __( 'Compact', 'wp-recipe-maker' ),
						'comfortable' => __( 'Comfortable', 'wp-recipe-maker' ),
					),
					'default' => 'preset',
				),
				array(
					'id' => 'email_collection_corners',
					'name' => __( 'Corners', 'wp-recipe-maker' ),
					'type' => 'dropdown',
					'options' => array(
						'preset' => __( 'Use style default', 'wp-recipe-maker' ),
						'square' => __( 'Square', 'wp-recipe-maker' ),
						'rounded' => __( 'Rounded', 'wp-recipe-maker' ),
						'pill' => __( 'Pill', 'wp-recipe-maker' ),
					),
					'default' => 'preset',
				),
				array(
					'id' => 'email_collection_color_accent',
					'name' => __( 'Button Color', 'wp-recipe-maker' ),
					'type' => 'color',
					'default' => $email_collection_colors['accent'],
					'sanitize' => $email_collection_color( $email_collection_colors['accent'] ),
				),
				array(
					'id' => 'email_collection_color_button_text',
					'name' => __( 'Button Text Color', 'wp-recipe-maker' ),
					'description' => __( 'Aim for a contrast ratio of at least 4.5:1 with the button color.', 'wp-recipe-maker' ),
					'type' => 'color',
					'default' => $email_collection_colors['button_text'],
					'sanitize' => $email_collection_color( $email_collection_colors['button_text'] ),
				),
				array(
					'id' => 'email_collection_color_background',
					'name' => __( 'Background Color', 'wp-recipe-maker' ),
					'type' => 'color',
					'default' => $email_collection_colors['background'],
					'sanitize' => $email_collection_color( $email_collection_colors['background'] ),
				),
				array(
					'id' => 'email_collection_color_text',
					'name' => __( 'Text Color', 'wp-recipe-maker' ),
					'description' => __( 'Aim for a contrast ratio of at least 4.5:1 with the background color.', 'wp-recipe-maker' ),
					'type' => 'color',
					'default' => $email_collection_colors['text'],
					'sanitize' => $email_collection_color( $email_collection_colors['text'] ),
				),
				array(
					'id' => 'email_collection_color_border',
					'name' => __( 'Border Color', 'wp-recipe-maker' ),
					'type' => 'color',
					'default' => $email_collection_colors['border'],
					'sanitize' => $email_collection_color( $email_collection_colors['border'] ),
				),
				array(
					'id' => 'email_collection_font_heading',
					'name' => __( 'Heading Font', 'wp-recipe-maker' ),
					'type' => 'dropdown',
					'options' => $email_collection_font_options,
					'default' => 'inherit',
				),
				array(
					'id' => 'email_collection_font_body',
					'name' => __( 'Body Font', 'wp-recipe-maker' ),
					'type' => 'dropdown',
					'options' => $email_collection_font_options,
					'default' => 'inherit',
				),
			),
		),
	),
);

// Data settings apply to records already collected, even with the prompt disabled or Premium inactive.
// Edited on WP Recipe Maker > Manage > Collected Emails, not on the regular settings page. Kept in the
// settings structure so defaults, sanitization and settings transfer keep working unchanged.
$collected_emails = array(
	'id' => 'collectedEmails',
	'hidden' => true,
	'icon' => 'at',
	'name' => __( 'Collected Emails', 'wp-recipe-maker' ),
	'description' => __( 'How long this website keeps collected signup requests, and what happens to them when you delete the plugin. Applies to records already collected, also when the signup prompt is disabled or Premium is not active. Downloading records does not change their retention.', 'wp-recipe-maker' ),
	'settings' => array(
		array(
			'id' => 'email_collection_retention',
			'name' => __( 'Keep Signup Requests For', 'wp-recipe-maker' ),
			'description' => __( 'Requests older than this (counted from the latest request) are excluded from downloads and deleted automatically. Records you excluded from exports are kept until you delete them. The 90-day default is a suggestion, not legal advice.', 'wp-recipe-maker' ),
			'type' => 'dropdown',
			'options' => array(
				'30' => __( '30 days', 'wp-recipe-maker' ),
				'60' => __( '60 days', 'wp-recipe-maker' ),
				'90' => __( '90 days', 'wp-recipe-maker' ),
				'180' => __( '180 days', 'wp-recipe-maker' ),
				'365' => __( '1 year', 'wp-recipe-maker' ),
				'730' => __( '2 years', 'wp-recipe-maker' ),
				'never' => __( 'Until I delete them', 'wp-recipe-maker' ),
			),
			'default' => '90',
		),
		array(
			'id' => 'email_collection_remove_data_on_uninstall',
			'name' => __( 'Delete Collected Emails on Uninstall', 'wp-recipe-maker' ),
			'description' => __( 'When enabled, deleting the WP Recipe Maker plugin also deletes all collected signup requests and consent records on this site. Deactivating the plugin never deletes them. Other WP Recipe Maker data is not affected.', 'wp-recipe-maker' ),
			'type' => 'toggle',
			'default' => false,
		),
	),
);
