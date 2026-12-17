<?php
/**
 * One description of what WP Recipe Maker can do, for the second tab of Home.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/onboarding
 */

/**
 * The feature registry (mockup c5c2).
 *
 * A feature is { id, group, name, description, plan, state, action }:
 * - group: google, cook, return, earn, faster (get_groups());
 * - plan: free, premium, pro or elite: the plan that includes it;
 * - state: a callback returning 'on', 'off', 'not_used' or 'in_use' on a site whose plan has it;
 * - action: { label, url } for a site whose plan has it, or a callback returning that.
 * A site without the plan gets the plan's name as a grey label and "See it on the demo".
 *
 * Add-ons add rows with the filter wprm_onboarding_features. Only what exists on this branch is
 * listed.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/onboarding
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Onboarding_Features {

	/**
	 * Transient with what the content searches found.
	 *
	 * @since 20.0.0
	 */
	const CONTENT_CACHE = 'wprm_onboarding_content_uses';


	/**
	 * The groups, in order: what people want from the plugin.
	 *
	 * @since 20.0.0
	 * @return array Group id => name.
	 */
	public static function get_groups() {
		return array(
			'google' => __( 'Be found on Google', 'wp-recipe-maker' ),
			'cook' => __( 'Make recipes easy to cook', 'wp-recipe-maker' ),
			'return' => __( 'Get readers to come back', 'wp-recipe-maker' ),
			'earn' => __( 'Earn from your recipes', 'wp-recipe-maker' ),
			'faster' => __( 'Work faster', 'wp-recipe-maker' ),
		);
	}

	/**
	 * The registry.
	 *
	 * @since 20.0.0
	 * @return array List of features.
	 */
	public static function get() {
		$settings = function( $group ) {
			return admin_url( 'admin.php?page=wprm_settings#' . $group );
		};
		$setting_on = function( $id ) {
			return function() use ( $id ) {
				return WPRM_Settings::get( $id ) ? 'on' : 'off';
			};
		};

		$features = array(
			array(
				'id' => 'metadata',
				'group' => 'google',
				'name' => __( 'Recipe details for Google', 'wp-recipe-maker' ),
				'description' => __( 'Added to every post with a recipe, without setup.', 'wp-recipe-maker' ),
				'plan' => 'free',
				'state' => function() {
					return 'on';
				},
				'action' => array(
					'label' => __( 'How it works', 'wp-recipe-maker' ),
					'url' => 'https://help.bootstrapped.ventures/wp-recipe-maker/seo-metadata/recipe-metadata-for-seo/',
				),
			),
			array(
				'id' => 'roundup',
				'group' => 'google',
				'name' => __( 'Roundup posts', 'wp-recipe-maker' ),
				'description' => __( '"10 easy dinners": a list Google can show as a carousel.', 'wp-recipe-maker' ),
				'plan' => 'free',
				'state' => function() {
					return self::content_uses( array( 'wprm-recipe-roundup-item', 'wp-recipe-maker/recipe-roundup-item' ) ) ? 'in_use' : 'not_used';
				},
				'action' => array(
					'label' => __( 'How it works', 'wp-recipe-maker' ),
					'url' => 'https://help.bootstrapped.ventures/wp-recipe-maker/seo-metadata/itemlist-metadata-for-recipe-roundup-posts/',
				),
			),
			array(
				'id' => 'video',
				'group' => 'google',
				'name' => __( 'Recipe video', 'wp-recipe-maker' ),
				'description' => __( 'Upload or embed a video, with its details for Google.', 'wp-recipe-maker' ),
				'plan' => 'free',
				'state' => function() {
					return self::recipes_have_meta( array( 'wprm_video_id', 'wprm_video_embed' ) ) ? 'in_use' : 'not_used';
				},
				'action' => array(
					'label' => __( 'How it works', 'wp-recipe-maker' ),
					'url' => 'https://help.bootstrapped.ventures/wp-recipe-maker/other-features/editing-recipes/recipe-video/',
				),
			),
			array(
				'id' => 'snippets',
				'group' => 'cook',
				'name' => __( 'Jump to Recipe · Print Recipe', 'wp-recipe-maker' ),
				'description' => __( 'Buttons at the top of each recipe post.', 'wp-recipe-maker' ),
				'plan' => 'free',
				'state' => $setting_on( 'recipe_snippets_automatically_add_modern' ),
				'action' => array(
					'label' => __( 'Change', 'wp-recipe-maker' ),
					'url' => $settings( 'recipe-snippets' ),
				),
				'capability' => 'manage_options',
			),
			array(
				'id' => 'adjustable-servings',
				'group' => 'cook',
				'name' => __( 'Adjustable servings', 'wp-recipe-maker' ),
				'description' => __( 'Readers scale the ingredients.', 'wp-recipe-maker' ),
				'plan' => 'premium',
				'state' => $setting_on( 'features_adjustable_servings' ),
				'action' => array(
					'label' => __( 'Change', 'wp-recipe-maker' ),
					'url' => $settings( 'adjustable-servings' ),
				),
				'capability' => 'manage_options',
			),
			array(
				'id' => 'cook-mode',
				'group' => 'cook',
				'name' => __( 'Cook mode', 'wp-recipe-maker' ),
				'description' => __( 'Keeps the phone screen on while cooking.', 'wp-recipe-maker' ),
				'plan' => 'premium',
				'state' => function() {
					return self::templates_use( 'wprm-recipe-cook-mode' ) ? 'on' : 'off';
				},
				'action' => array(
					'label' => __( 'Add it to the template', 'wp-recipe-maker' ),
					'url' => admin_url( 'admin.php?page=wprm_template_editor#explorer' ),
				),
				'capability' => 'manage_options',
			),
			array(
				'id' => 'unit-conversion',
				'group' => 'cook',
				'name' => __( 'US and metric units', 'wp-recipe-maker' ),
				'description' => __( 'Readers switch between cups and grams.', 'wp-recipe-maker' ),
				'plan' => 'pro',
				'state' => $setting_on( 'unit_conversion_enabled' ),
				'action' => array(
					'label' => __( 'Change', 'wp-recipe-maker' ),
					'url' => $settings( 'unit-conversion' ),
				),
				'capability' => 'manage_options',
			),
			array(
				'id' => 'nutrition-label',
				'group' => 'cook',
				'name' => __( 'Nutrition label', 'wp-recipe-maker' ),
				'description' => __( 'Shows the nutrition facts you add on the recipe card.', 'wp-recipe-maker' ),
				'plan' => 'premium',
				'state' => function() {
					return self::recipes_have_meta( array( 'wprm_nutrition_calories' ) ) ? 'in_use' : 'not_used';
				},
				'action' => array(
					'label' => __( 'How it works', 'wp-recipe-maker' ),
					'url' => 'https://help.bootstrapped.ventures/article/22-nutrition-label',
				),
			),
			array(
				'id' => 'nutrition-calculation',
				'group' => 'cook',
				'name' => __( 'Nutrition calculation', 'wp-recipe-maker' ),
				'description' => __( 'Works out the nutrition facts from the ingredients.', 'wp-recipe-maker' ),
				'plan' => 'pro',
				// The calculation is stored with each recipe it was used for.
				'state' => function() {
					return self::recipes_have_meta( array( 'wprmp_nutrition_calculation' ) ) ? 'in_use' : 'not_used';
				},
				'action' => array(
					'label' => __( 'How it works', 'wp-recipe-maker' ),
					'url' => 'https://help.bootstrapped.ventures/article/21-nutrition-facts-calculation',
				),
			),
			array(
				'id' => 'ratings',
				'group' => 'return',
				'name' => __( 'Ratings', 'wp-recipe-maker' ),
				'description' => __( 'Stars in the comments, shown on the card and in Google.', 'wp-recipe-maker' ),
				'plan' => 'free',
				'state' => function() {
					return WPRM_Settings::get( 'features_comment_ratings' ) || WPRM_Settings::get( 'features_user_ratings' ) ? 'on' : 'off';
				},
				'action' => array(
					'label' => __( 'Change', 'wp-recipe-maker' ),
					'url' => $settings( 'star-ratings' ),
				),
				'capability' => 'manage_options',
			),
			array(
				'id' => 'analytics',
				'group' => 'return',
				'name' => __( 'Recipe Analytics', 'wp-recipe-maker' ),
				'description' => __( 'See which recipes readers print and which links they click. Activity is stored on your site.', 'wp-recipe-maker' ),
				'plan' => 'free',
				'state' => $setting_on( 'analytics_enabled' ),
				'action' => array(
					'label' => __( 'Open settings', 'wp-recipe-maker' ),
					'url' => $settings( 'analytics_enabled' ),
				),
				'capability' => 'manage_options',
			),
			array(
				'id' => 'collections',
				'group' => 'return',
				'name' => __( 'Recipe collections', 'wp-recipe-maker' ),
				'description' => __( 'Readers save recipes and make shopping lists.', 'wp-recipe-maker' ),
				'plan' => 'elite',
				'state' => function() {
					return self::content_uses( array( 'wprm-recipe-collections', 'wp-recipe-maker/recipe-collections' ) ) ? 'in_use' : 'not_used';
				},
				'action' => array(
					'label' => __( 'How it works', 'wp-recipe-maker' ),
					'url' => 'https://help.bootstrapped.ventures/wp-recipe-maker/recipe-collections/recipe-collections/',
				),
			),
			array(
				'id' => 'links',
				'group' => 'earn',
				'name' => __( 'Ingredient and equipment links', 'wp-recipe-maker' ),
				'description' => __( 'Set a link once, it is used in every recipe.', 'wp-recipe-maker' ),
				'plan' => 'premium',
				'state' => function() {
					return WPRM_Settings::get( 'ingredient_links_enabled' ) || WPRM_Settings::get( 'equipment_links_enabled' ) ? 'on' : 'off';
				},
				'action' => array(
					'label' => __( 'How it works', 'wp-recipe-maker' ),
					'url' => 'https://help.bootstrapped.ventures/wp-recipe-maker/other-features/links-sharing/ingredient-links/',
				),
			),
			array(
				'id' => 'instacart',
				'group' => 'earn',
				'name' => __( 'Shop with Instacart', 'wp-recipe-maker' ),
				'description' => __( 'A button that fills a shopping basket.', 'wp-recipe-maker' ),
				'plan' => 'free',
				'state' => function() {
					return self::templates_use( 'wprm-recipe-shop-instacart' ) ? 'on' : 'off';
				},
				'action' => array(
					'label' => __( 'Set up', 'wp-recipe-maker' ),
					'url' => $settings( 'integrations' ),
				),
				'capability' => 'manage_options',
			),
			array(
				'id' => 'paste',
				'group' => 'faster',
				'name' => __( 'Paste a whole recipe', 'wp-recipe-maker' ),
				'description' => __( 'Sorted into fields for you.', 'wp-recipe-maker' ),
				'plan' => 'free',
				'state' => function() {
					return WPRM_Onboarding::count_recipes() ? 'in_use' : 'not_used';
				},
				'action' => array(
					'label' => __( 'Show me', 'wp-recipe-maker' ),
					'url' => admin_url( 'admin.php?page=wprecipemaker#/start/paste' ),
				),
			),
			array(
				'id' => 'import',
				'group' => 'faster',
				'name' => __( 'Import from another plugin', 'wp-recipe-maker' ),
				'description' => __( 'Tasty Recipes, Create, WP Delicious and many more.', 'wp-recipe-maker' ),
				'plan' => 'free',
				'state' => function() {
					return self::recipes_have_meta( array( 'wprm_import_source' ) ) ? 'in_use' : 'not_used';
				},
				'action' => array(
					'label' => __( 'Open the importer', 'wp-recipe-maker' ),
					'url' => admin_url( 'admin.php?page=wprm_import_overview' ),
				),
				'capability' => 'manage_options',
			),
			array(
				'id' => 'ai-assistant',
				'group' => 'faster',
				'name' => __( 'AI Assistant', 'wp-recipe-maker' ),
				'description' => __( 'Suggestions for your recipes and templates.', 'wp-recipe-maker' ),
				// The tools work in the Elite Bundle (WPRMP_AI_Assistant), during the beta.
				'plan' => 'elite',
				// Nothing records using it: on a site without recipes it is not used yet.
				'state' => function() {
					if ( ! WPRM_Settings::get( 'ai_assistant_enabled' ) ) {
						return 'off';
					}
					return WPRM_Onboarding::count_recipes() ? 'on' : 'not_used';
				},
				'action' => array(
					'label' => __( 'Open', 'wp-recipe-maker' ),
					'url' => admin_url( 'admin.php?page=wprm_ai_assistant' ),
				),
				'capability' => 'manage_options',
			),
		);

		/**
		 * Filter the features shown on Home, "What WP Recipe Maker can do".
		 *
		 * @since 20.0.0
		 * @param array $features List of { id, group, name, description, plan, state (callable), action, capability }.
		 */
		return apply_filters( 'wprm_onboarding_features', $features );
	}

	/**
	 * The features as Home shows them: the state worked out, the action fitting the plan.
	 *
	 * @since 20.0.0
	 * @return array { groups: id => name, features: list }.
	 */
	public static function get_for_display() {
		$plans = array( 'free', 'premium', 'pro', 'elite' );
		$names = array(
			'premium' => __( 'Premium', 'wp-recipe-maker' ),
			'pro' => __( 'Pro', 'wp-recipe-maker' ),
			'elite' => __( 'Elite', 'wp-recipe-maker' ),
		);
		$groups = self::get_groups();
		$display = array();

		foreach ( self::get() as $feature ) {
			if ( ! is_array( $feature ) || empty( $feature['id'] ) || empty( $feature['name'] ) ) {
				continue;
			}
			$group = isset( $feature['group'] ) && isset( $groups[ $feature['group'] ] ) ? $feature['group'] : 'faster';
			$plan = isset( $feature['plan'] ) && in_array( $feature['plan'], $plans, true ) ? $feature['plan'] : 'free';
			$has_plan = 'free' === $plan || WPRM_Addons::is_active( $plan );

			$state = 'plan';
			$action = null;
			if ( $has_plan ) {
				$state = isset( $feature['state'] ) && is_callable( $feature['state'] ) ? call_user_func( $feature['state'] ) : ( isset( $feature['state'] ) ? $feature['state'] : 'on' );
				$state = in_array( $state, array( 'on', 'off', 'not_used', 'in_use' ), true ) ? $state : 'on';
				$action = isset( $feature['action'] ) && is_callable( $feature['action'] ) ? call_user_func( $feature['action'] ) : ( isset( $feature['action'] ) ? $feature['action'] : null );
				// An action that needs a capability the person does not have becomes the documentation's.
				if ( ! empty( $feature['capability'] ) && ! current_user_can( $feature['capability'] ) ) {
					$action = null;
				}
			} else {
				$action = array(
					'label' => __( 'See it on the demo', 'wp-recipe-maker' ),
					'url' => 'https://demo.wprecipemaker.com',
					'external' => true,
				);
			}

			$display[] = array(
				'id' => sanitize_key( $feature['id'] ),
				'group' => $group,
				'name' => wp_strip_all_tags( $feature['name'] ),
				'description' => isset( $feature['description'] ) ? wp_strip_all_tags( $feature['description'] ) : '',
				'plan' => $plan,
				'planName' => 'free' === $plan ? '' : $names[ $plan ],
				'hasPlan' => $has_plan,
				'state' => $state,
				'action' => is_array( $action ) && ! empty( $action['url'] ) ? array(
					'label' => wp_strip_all_tags( $action['label'] ),
					'url' => esc_url_raw( $action['url'] ),
					'external' => ! empty( $action['external'] ) || 0 !== strpos( $action['url'], admin_url() ),
				) : null,
			);
		}

		// The installed plan, and whether it includes every feature listed.
		$plan_name = '';
		$plan_names = array(
			'elite' => __( 'Elite Bundle', 'wp-recipe-maker' ),
			'pro' => __( 'Pro Bundle', 'wp-recipe-maker' ),
			'premium' => __( 'WP Recipe Maker Premium', 'wp-recipe-maker' ),
		);
		foreach ( $plan_names as $plan => $name ) {
			if ( WPRM_Addons::is_active( $plan ) ) {
				$plan_name = $name;
				break;
			}
		}

		return array(
			'groups' => $groups,
			'features' => $display,
			'plan' => array(
				'name' => $plan_name,
				'complete' => ! in_array( false, wp_list_pluck( $display, 'hasPlan' ), true ),
				// "Everything here is included" only with an active licence. Without one, the
				// people who can activate it get the way to do so.
				'licensed' => ! WPRM_Onboarding_Home::inactive_licence(),
				'activateUrl' => current_user_can( 'manage_options' ) ? admin_url( 'admin.php?page=wprm_settings#license-key' ) : '',
			),
		);
	}

	/**
	 * Whether any post or page content holds one of these shortcodes or blocks.
	 *
	 * @since 20.0.0
	 * @param array $needles Shortcode or block names.
	 * @return bool
	 */
	private static function content_uses( $needles ) {
		global $wpdb;

		// A search through all post content: remembered until a post is saved or deleted
		// (WPRM_Onboarding_Home::forget_site_facts()), and at most a day.
		$found = get_transient( self::CONTENT_CACHE );
		$found = is_array( $found ) ? $found : array();
		$key = implode( '|', $needles );
		if ( array_key_exists( $key, $found ) ) {
			return (bool) $found[ $key ];
		}

		$like = array();
		foreach ( $needles as $needle ) {
			$like[] = $wpdb->prepare( 'post_content LIKE %s', '%' . $wpdb->esc_like( $needle ) . '%' );
		}
		$found[ $key ] = (bool) $wpdb->get_var( "SELECT ID FROM {$wpdb->posts} WHERE post_status = 'publish' AND post_type NOT IN ( 'revision', 'attachment' ) AND ( " . implode( ' OR ', $like ) . ' ) LIMIT 1' ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Prepared above.
		set_transient( self::CONTENT_CACHE, $found, DAY_IN_SECONDS );
		return $found[ $key ];
	}

	/**
	 * Whether any recipe has one of these meta keys with a value.
	 *
	 * @since 20.0.0
	 * @param array $keys Meta keys.
	 * @return bool
	 */
	private static function recipes_have_meta( $keys ) {
		global $wpdb;
		$placeholders = implode( ', ', array_fill( 0, count( $keys ), '%s' ) );
		$found = $wpdb->get_var( $wpdb->prepare(
			"SELECT m.post_id FROM {$wpdb->postmeta} m INNER JOIN {$wpdb->posts} p ON p.ID = m.post_id WHERE p.post_type = %s AND p.post_status NOT IN ( 'trash', 'auto-draft' ) AND m.meta_key IN ( $placeholders ) AND m.meta_value NOT IN ( '', '0' ) LIMIT 1", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Placeholders.
			array_merge( array( WPRM_POST_TYPE ), $keys )
		) );
		return (bool) $found;
	}

	/**
	 * Whether the recipe card template in use holds a shortcode.
	 *
	 * @since 20.0.0
	 * @param string $shortcode Shortcode name.
	 * @return bool
	 */
	private static function templates_use( $shortcode ) {
		$template = WPRM_Template_Manager::get_template_by_type( 'single' );
		return $template && isset( $template['html'] ) && false !== strpos( $template['html'], '[' . $shortcode );
	}
}
