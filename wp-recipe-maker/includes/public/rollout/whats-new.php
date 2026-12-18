<?php
/**
 * What changed, one entry per release that has something to tell (docs/plans/archive/20.0.0-rollout.md,
 * part 1). A patch release has no entry and shows nothing.
 *
 * Each entry:
 * - version: "20.0", "20.1" (major.minor; the entry counts for every patch of it).
 * - date:    release date, Y-m-d.
 * - kind:    'major' (splash on the first plugin page after the update) or 'minor' (strip on Home).
 * - title, lines (up to three), url (the blog post; empty hides "Read the post").
 * - major only: screens, each with id, label, before and after (file names in
 *   assets/images/whats-new/<version>/, so a new screenshot is a file swap), their alt texts and
 *   up to three highlights: something new the screen can do (title + one sentence), not a list
 *   of what moved.
 * - major only, optional: editor, the line on top of the recipe editor when it is opened outside
 *   the plugin's pages (title + text).
 *
 * The highlights were written from what is built on the branches that ship in 20.0.0 (recipe
 * editor, t3/manage-page, t3/settings-page, t3/template-editor) and must be checked against the
 * release.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/rollout
 */

return array(
	// The last row of Help › What's new: the release before the first entry, and where its changes are.
	'earlier' => array(
		'version' => '10.9',
		'date' => '2026-10-14',
	),
	'entries' => array(
		array(
			'version' => '20.0',
			'date' => '2026-12-15',
			'kind' => 'major',
			'title' => __( 'A new look for the whole plugin', 'wp-recipe-maker' ),
			'lines' => array(
				__( 'New recipe editor, Manage page, Settings and Template Editor', 'wp-recipe-maker' ),
				__( 'Nutrition calculation in one window', 'wp-recipe-maker' ),
				__( 'Checks you choose yourself', 'wp-recipe-maker' ),
			),
			'url' => WPRM_Whats_New::POST_URL_20,
			// The splash (mockup m1): its heading, one sentence and what stays the same.
			'splash' => array(
				'title' => __( 'WP Recipe Maker has a new look', 'wp-recipe-maker' ),
				'text' => __( 'The screens you work in were rebuilt. It may take a few days to get used to.', 'wp-recipe-maker' ),
				// Local previews for this release, independent of the site's cached Kitchen catalog.
				'templates' => array(
					array( 'Birch', 'birch.jpg', false, __( 'Two columns with a square photo beside the title.', 'wp-recipe-maker' ) ),
					array( 'Pebble', 'pebble.jpg', false, __( 'A wide photo above a centered title and rounded time boxes.', 'wp-recipe-maker' ) ),
					array( 'Dune', 'dune.jpg', false, __( 'A shaded sidebar for the photo and ingredients.', 'wp-recipe-maker' ) ),
					array( 'Blueprint', 'blueprint.webp', true, __( 'A tilted photo on blue graph paper with outlined sections.', 'wp-recipe-maker' ) ),
					array( 'Iris', 'iris.webp', true, __( 'Serif headings, purple buttons and striped ingredient rows.', 'wp-recipe-maker' ) ),
					array( 'Poppy', 'poppy.webp', true, __( 'Red headings, circular timers and a black action bar.', 'wp-recipe-maker' ) ),
				),
				'kept' => array(
					__( 'Your recipes are untouched', 'wp-recipe-maker' ),
					__( 'Your templates and settings are kept', 'wp-recipe-maker' ),
				),
			),
			'editor' => array(
				'title' => __( 'The recipe editor has a new layout.', 'wp-recipe-maker' ),
				'text' => __( 'Everything you used is still here.', 'wp-recipe-maker' ),
			),
			'screens' => array(
				array(
					'id' => 'editor',
					'label' => __( 'Recipe editor', 'wp-recipe-maker' ),
					'before' => 'editor-before.webp',
					'after' => 'editor-after.webp',
					'beforeAlt' => __( 'The recipe editor before 20.0.0: section links across the top, Save at the bottom of the window.', 'wp-recipe-maker' ),
					'afterAlt' => __( 'The recipe editor in 20.0.0: a list of sections on the left and a live preview of the recipe card on the right.', 'wp-recipe-maker' ),
					'highlights' => array(
						array(
							'title' => __( 'Get a live preview while editing', 'wp-recipe-maker' ),
							'text' => __( 'Open Preview and the recipe card updates while you edit, at desktop or phone width.', 'wp-recipe-maker' ),
						),
						array(
							'title' => __( 'Checks show what is still missing', 'wp-recipe-maker' ),
							'text' => __( 'See what Google still needs for this recipe and jump straight to the field.', 'wp-recipe-maker' ),
						),
						array(
							'title' => __( 'Paste a whole recipe', 'wp-recipe-maker' ),
							'text' => __( 'Paste a recipe you already wrote and it is sorted into ingredients and steps.', 'wp-recipe-maker' ),
						),
					),
				),
				array(
					'id' => 'manage',
					'label' => __( 'Manage', 'wp-recipe-maker' ),
					'before' => 'manage-before.webp',
					'after' => 'manage-after.webp',
					'beforeAlt' => __( 'The Manage page before 20.0.0: a row of column buttons above the table and a filter row under the headers.', 'wp-recipe-maker' ),
					'afterAlt' => __( 'The Manage page in 20.0.0: tables in tabs, a search box with filters, and a menu on every row.', 'wp-recipe-maker' ),
					'highlights' => array(
						array(
							'title' => __( 'Create and save your own views', 'wp-recipe-maker' ),
							'text' => __( 'Keep a set of filters, columns and sorting as a tab you can come back to.', 'wp-recipe-maker' ),
						),
						array(
							'title' => __( 'Search and filter on anything', 'wp-recipe-maker' ),
							'text' => __( 'One search box for names, ingredients and posts, and a filter for any field.', 'wp-recipe-maker' ),
						),
						array(
							'title' => __( 'Fix recipes one by one', 'wp-recipe-maker' ),
							'text' => __( 'The Checks column shows what each recipe still misses. "Edit one by one" walks you through them.', 'wp-recipe-maker' ),
						),
					),
				),
				array(
					'id' => 'settings',
					'label' => __( 'Settings', 'wp-recipe-maker' ),
					'before' => 'settings-before.webp',
					'after' => 'settings-after.webp',
					'beforeAlt' => __( 'The settings before 20.0.0: one long list of groups next to a column of cards.', 'wp-recipe-maker' ),
					'afterAlt' => __( 'The settings in 20.0.0: chapters under six headings on the left and an overview of what needs attention.', 'wp-recipe-maker' ),
					'highlights' => array(
						array(
							'title' => __( 'Find any setting by searching', 'wp-recipe-maker' ),
							'text' => __( 'Type a few words, or press /, and change the setting right in the results.', 'wp-recipe-maker' ),
						),
						array(
							'title' => __( 'Review your changes before saving', 'wp-recipe-maker' ),
							'text' => __( 'Every change is listed as old and new, and each one can be undone.', 'wp-recipe-maker' ),
						),
						array(
							'title' => __( 'A history of every save', 'wp-recipe-maker' ),
							'text' => __( 'See who changed what and when, and put earlier values back.', 'wp-recipe-maker' ),
						),
					),
				),
				array(
					'id' => 'templates',
					'label' => __( 'Template Editor', 'wp-recipe-maker' ),
					'before' => 'templates-before.webp',
					'after' => 'templates-after.webp',
					'beforeAlt' => __( 'The Template Editor before 20.0.0: a list of templates with buttons to edit their HTML and CSS.', 'wp-recipe-maker' ),
					'afterAlt' => __( 'The Template Editor in 20.0.0: the places a template is used on the left and a preview of a real recipe.', 'wp-recipe-maker' ),
					'highlights' => array(
						array(
							'title' => __( 'Preview with your own recipes', 'wp-recipe-maker' ),
							'text' => __( 'Pick any of your recipes and see the design at desktop or phone width.', 'wp-recipe-maker' ),
						),
						array(
							'title' => __( 'Try changes without risk', 'wp-recipe-maker' ),
							'text' => __( 'Your edits are a draft. Visitors keep the card they have until you publish.', 'wp-recipe-maker' ),
						),
						array(
							'title' => __( 'Return to an earlier version', 'wp-recipe-maker' ),
							'text' => __( 'Published versions are kept, so you can restore the design you had before.', 'wp-recipe-maker' ),
						),
					),
				),
			),
		),
	),
);
