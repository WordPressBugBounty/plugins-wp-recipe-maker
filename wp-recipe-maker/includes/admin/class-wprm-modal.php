<?php
/**
 * Handle the recipe modal.
 *
 * @link       https://bootstrapped.ventures
 * @since      5.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin/modal
 */

/**
 * Handle the recipe modal.
 *
 * @since      5.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin/modal
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Modal {
	private static $context = 'admin';

	/**
	 * Register actions and filters.
	 *
	 * @since    5.0.0
	 */
	public static function init() {
		add_action( 'admin_footer', array( __CLASS__, 'add_modal_content' ) );

		add_action( 'admin_enqueue_scripts', array( __CLASS__, 'enqueue' ) );
	}

	/**
	 * Load the modal on the frontend.
	 *
	 * @since    8.10.0
	 */
	public static function load_public() {
		// Previews only display a recipe. The original page query may still contain
		// editable recipes when the admin bar or another integration calls this.
		if ( WPRM_Preview::is_preview() ) {
			return;
		}

		// Change context of modal.
		self::$context = 'public';

		// Make sure regular admin assets are loaded.
		add_filter( 'wprm_should_load_admin_assets', '__return_true' );
		add_action( 'wp_enqueue_scripts', array( 'WPRM_Assets', 'enqueue_admin' ), 1 );

		// Make sure any Premium admin assets are loaded.
		if ( WPRM_Addons::is_active( 'premium' ) ) {
			add_action( 'wp_enqueue_scripts', array( 'WPRMP_Assets', 'enqueue_admin' ) );
		}

		// Add action hooks for frontend.
		add_action( 'wp_footer', array( __CLASS__, 'add_modal_content' ) );
		add_action( 'wp_enqueue_scripts', array( __CLASS__, 'enqueue' ) );
	}

	/**
	 * Check if modal assets should get loaded.
	 *
	 * @since    6.7.0
	 */
	public static function should_load_modal_assets() {
		if ( 'public' === self::$context ) {
			return true;
		}

		if ( ! WPRM_Assets::should_load_admin_assets() ) {
			return false;
		} else {
			if ( ! function_exists( 'get_current_screen' ) ) {
				return true;
			}

			$screen = get_current_screen();

			if ( ! $screen ) {
				return true;
			}

			if ( 'toplevel_page_et_bloom_options' === $screen->id
				|| 'et_theme_builder' === substr( $screen->id, -16 )
				|| 'bulletproof-security' === substr( $screen->id, 0, 20 )
				|| 'hustle' === $screen->parent_base
				|| 'admin_page_newsletter' === substr( $screen->id, 0, 21 )
				|| 'bookly-menu' === $screen->parent_base
				|| 'WishListMember' === $screen->parent_base ) {
				return false;
			}

			// Visual composer.
			if ( isset( $_GET['vcv-action'] ) && 'frontend' === $_GET['vcv-action'] ) {
				return false;
			}

			// Flatsome UX Builder.
			if ( isset( $_GET['app'] ) && 'uxbuilder' === $_GET['app'] ) {
				return false;
			}
		}

		return true;
	}

	/**
	 * Add modal template to edit screen.
	 *
	 * @since    5.0.0
	 */
	public static function add_modal_content() {
		if ( ! self::should_load_modal_assets() ) {
			return;
		}

		echo '<div id="wprm-admin-modal"></div>';
		echo '<div id="wprm-admin-modal-notes-placeholder" style="display: none">';

		$settings = array();
		if ( ! empty( $GLOBALS['wprm_divi5_context'] ) ) {
			$settings = array(
				'media_buttons' => false,
				'tinymce' => array(
					'toolbar1' => 'bold,italic,bullist,numlist,link',
					'toolbar2' => '',
					'toolbar3' => '',
					'plugins' => 'paste,lists,link,charmap,hr,anchor,image,code',
				),
				'quicktags' => false,
			);
		}

		wp_editor( '', 'wprm-admin-modal-notes-editor', $settings );
		echo '</div>';
	}


	/**
	 * Enqueue stylesheets and scripts.
	 *
	 * @since    5.0.0
	 */
	public static function enqueue() {
		if ( ! self::should_load_modal_assets() ) {
			return;
		}

		// Load WordPress JS requirements.
		wp_enqueue_media();
		// WordPress < 4.8 compatibility.
		if ( function_exists( 'wp_enqueue_editor' ) ) {
			wp_enqueue_editor();
		}
		
		wp_enqueue_style( 'wprm-admin-modal', WPRM_URL . 'dist/admin-modal.css', array(), WPRM_VERSION, 'all' );
		wp_enqueue_script( 'wprm-admin-modal', WPRM_URL . 'dist/admin-modal.js', array( 'wprm-shared' ), WPRM_VERSION, true );

		// Starting recipe for modal.
		$empty_recipe = new WPRM_Recipe_Shell(array(
			'equipment' => array(
				array(
					'uid' => 0,
					'name' => '',
				),
			),
			'ingredients_flat' => array(
				array(
					'uid' => 0,
					'type' => 'ingredient',
					'amount' => '',
					'unit' => '',
					'name' => '',
					'notes' => '',
				),
			),
			'instructions_flat' => array(
				array(
					'uid' => 0,
					'type' => 'instruction',
					'text' => '',
					'image' => 0,
					'image_url' => '',
				),
			),
		));
		$empty_list = new WPRM_List_Shell();

		$localize_data = apply_filters( 'wprm_admin_modal_localize', array(
			'recipe_registry_version' => 1,
			'idea' => array(
				'name'              => '',
				'summary'           => '',
				'type'              => 'recipe',
				'status'            => 'idea',
				'source'            => 'manual',
				'notes'             => '',
				'ai_prompt_summary' => '',
				'ai_generated_at'   => '',
			),
			'list' => $empty_list->get_data(),
			'recipe' => $empty_recipe->get_data(),
			'editor_uid' => 0,
			'user_id' => get_current_user_id(),
			// A duplicate keeps the status and owner of the recipe it copies only for a user who
			// may publish recipes and edit those of others (WPRM_Recipe_Saver::check_status_and_author()).
			'can_publish_and_edit_others' => self::can_publish_and_edit_others(),
			'can_create_recipes' => WPRM_Onboarding::can( 'create_recipes' ),
			'can_view_revisions' => current_user_can( WPRM_Settings::get( 'features_manage_access' ) ),
			'site_name' => wp_specialchars_decode( get_bloginfo( 'name' ), ENT_QUOTES ),
			'preferences' => WPRM_Modal_Preferences::get( get_current_user_id() ),
			'site_defaults' => WPRM_Modal_Site_Defaults::get(),
			'can_manage_site_defaults' => current_user_can( 'manage_options' ),
			'youtube_setup' => WPRM_YouTube::editor_options(),
			// What Checks look at on this site, chosen by administrators.
			'site_checks' => WPRM_Modal_Checks::get(),
			'options' => array(
				'post_status' => self::get_post_status_options(),
				'post_author' => self::get_post_author_options(),
				'author' => self::get_author_options(),
				'equipment_link_nofollow' => self::get_equipment_link_nofollow_options(),
				'ingredient_link_nofollow' => self::get_ingredient_link_nofollow_options(),
				'term_link_nofollow' => self::get_term_link_nofollow_options(),
			),
			'settings' => array(
				'import_equipment_notes_identifier' => WPRM_Settings::get( 'import_equipment_notes_identifier' ),
				'import_equipment_notes_remove_identifier' => WPRM_Settings::get( 'import_equipment_notes_remove_identifier' ),
				'import_instructions_split' => WPRM_Settings::get( 'import_instructions_split' ),
				// What the ingredient parser splits a line with, for the entry line to find the name in it.
				'import_units' => array_values( array_map( 'strval', (array) WPRM_Settings::get( 'import_units' ) ) ),
				'import_range_keyword' => (string) WPRM_Settings::get( 'import_range_keyword' ),
				'import_notes_identifier' => WPRM_Settings::get( 'import_notes_identifier' ),
			),
			'multilingual' => WPRM_Compatibility::multilingual(),
			'categories' => self::get_categories(),
			'custom_fields' => false,
			'nutrition' => WPRM_Nutrition::get_fields(),
			'date' => self::get_date_settings(),
			'unit_conversion' => false,
			'notices' => WPRM_Notices::get_notices(),
			'images' => array(
				'video' => includes_url( 'images/media/video.png' ),
			),
			'icons' => WPRM_Icon::get_all(),
			// How a tip with default options looks with the site's default templates.
			'tip_defaults' => WPRM_Tip::get_template_defaults(),
			// The same for a tip in the recipe's notes, from the templates' Notes block.
			'tip_defaults_notes' => WPRM_Tip::get_template_defaults( 'wprm-recipe-notes' ),
		) );

		wp_localize_script( 'wprm-shared', 'wprm_admin_modal', $localize_data );
	}

	/**
	 * How the site writes a date, for dates the editor shows itself (assets/js/shared/dates.js).
	 *
	 * @since 20.0.0
	 * @return array format, timezone (the site's time zone: a name like Europe/Brussels, or an offset
	 *               like +02:00), offset (seconds from UTC now, for a browser that can't use the
	 *               name), months, monthsShort, weekdays and weekdaysShort (Sunday first) in the
	 *               site's language.
	 */
	public static function get_date_settings() {
		global $wp_locale;

		$settings = array(
			'format' => get_option( 'date_format' ),
			'timezone' => wp_timezone_string(),
			'offset' => wp_timezone()->getOffset( new DateTime( 'now' ) ),
			'months' => array(),
			'monthsShort' => array(),
			'weekdays' => array(),
			'weekdaysShort' => array(),
		);

		if ( $wp_locale ) {
			for ( $month = 1; $month <= 12; $month++ ) {
				$name = $wp_locale->get_month( $month );
				$settings['months'][] = $name;
				$settings['monthsShort'][] = $wp_locale->get_month_abbrev( $name );
			}

			for ( $day = 0; $day <= 6; $day++ ) {
				$name = $wp_locale->get_weekday( $day );
				$settings['weekdays'][] = $name;
				$settings['weekdaysShort'][] = $wp_locale->get_weekday_abbrev( $name );
			}
		}

		return $settings;
	}

	/**
	 * Get all category options.
	 * Returns taxonomy metadata with top 50 most frequently used terms for quick access.
	 * Additional terms are loaded on-demand via API to prevent performance issues.
	 *
	 * @since    5.0.0
	 */
	public static function get_categories() {
		$categories = array();
		$wprm_taxonomies = WPRM_Taxonomies::get_taxonomies();
		$preload_limit = 50;

		foreach ( $wprm_taxonomies as $wprm_taxonomy => $options ) {
			$wprm_key = substr( $wprm_taxonomy, 5 );
			$total_terms = wp_count_terms( array(
				'taxonomy' => $wprm_taxonomy,
				'lang' => '',
				'hide_empty' => false,
			) );

			if ( is_wp_error( $total_terms ) ) {
				$total_terms = 0;
			}

			// Load top 50 most frequently used terms for quick access.
			// Additional terms are loaded on-demand via API to prevent performance issues.
			$terms = get_terms( array(
				'taxonomy' => $wprm_taxonomy,
				'lang' => '',
				'hide_empty' => false,
				'number' => $preload_limit, // Limit to 50 most popular terms.
				'orderby' => 'count',
				'order' => 'DESC',
				'count' => true,
			) );

			if ( is_wp_error( $terms ) ) {
				$terms = array();
			}

			$categories[ $wprm_key ] = array(
				'label' => $options['name'],
				'terms' => WPRM_Api_Modal::category_editor_terms( $terms ),
				'total_terms' => intval( $total_terms ),
				'all_terms_loaded' => intval( $total_terms ) <= $preload_limit,
				'creatable' => true,
				// Renaming a term changes it for every recipe: only for who may edit the taxonomy's terms.
				'can_rename' => self::can_rename_terms( $wprm_taxonomy ),
			);

			// Add optional help text.
			switch( $wprm_key ) {
				case 'course':
					$categories[ $wprm_key ]['help'] = __( 'Used in the recipe metadata. The type of meal or course for this recipe. Examples: dinner, entree, snack', 'wp-recipe-maker' );
					break;
				case 'cuisine':
					$categories[ $wprm_key ]['help'] = __( 'Used in the recipe metadata. The region associated with your recipe. Examples: French, Mediterranean, American', 'wp-recipe-maker' );
					break;
				case 'suitablefordiet':
					$categories[ $wprm_key ]['help'] = __( 'Used in the recipe metadata. This is a restricted list of diets whose label can be changed on the Manage > Recipe Fields page.', 'wp-recipe-maker' );
					$categories[ $wprm_key ]['creatable'] = false;
					$categories[ $wprm_key ]['can_rename'] = false;
					break;
				case 'keyword':
					$categories[ $wprm_key ]['help'] = __( 'Used in the recipe metadata. Should describe the recipe, but not fit in "Courses" or "Cuisines". Examples: summer, quick, nutmeg crust', 'wp-recipe-maker' );
					break;
			}
		}

		return $categories;
	}

	/**
	 * Whether the current user may rename the terms of a recipe taxonomy.
	 *
	 * @since    20.0.0
	 * @param    string $taxonomy Taxonomy name.
	 * @return   bool
	 */
	private static function can_rename_terms( $taxonomy ) {
		$taxonomy_object = get_taxonomy( $taxonomy );

		return $taxonomy_object && current_user_can( $taxonomy_object->cap->edit_terms );
	}

	/**
	 * Whether the current user may publish recipes and edit those of other users.
	 *
	 * @since    20.0.0
	 */
	private static function can_publish_and_edit_others() {
		$post_type = get_post_type_object( WPRM_POST_TYPE );
		return $post_type && current_user_can( $post_type->cap->publish_posts ) && current_user_can( $post_type->cap->edit_others_posts );
	}

	/**
	 * Get all post status options.
	 *
	 * @since    7.1.0
	 */
	public static function get_post_status_options() {
		$post_statuses = get_post_statuses();

		$options = array();
		foreach ( $post_statuses as $value => $label ) {
			$options[] = array(
				'value' => $value,
				'label' => $label,
			);
		}

		$options[] = array(
			'value' => 'future',
			'label' => __( 'Scheduled', 'wp-recipe-maker' ),
		);

		return $options;
	}

	/**
	 * Get all post author options.
	 *
	 * @since    8.0.0
	 */
	public static function get_post_author_options() {
		$options = array();

		// Only needed when the recipe post type is public or manually setting post author.
		if ( 'public' === WPRM_Settings::get( 'post_type_structure' ) || 'manual' === WPRM_Settings::get( 'recipe_use_author' ) ) {
			$args = array();

			// Prevent deprecation warning.
			if ( version_compare( $GLOBALS['wp_version'], '5.9', '<' ) ) {
				$args['who'] = 'authors';
			} else {
				$args['capability'] = array( 'edit_posts' );
			}

			$authors = get_users( $args );

			foreach ( $authors as $author ) {
				$label = $author->ID;

				if ( $author->data->display_name ) {
					$label .= ' - ' . $author->data->display_name;
				}

				$options[] = array(
					'value' => $author->ID,
					'label' => $label,
				);
			}
		}

		return $options;
	}

	/**
	 * Get all author options.
	 *
	 * @since    5.0.0
	 */
	public static function get_author_options() {
		$labels = array(
			'disabled' => __( 'Hide on recipe card', 'wp-recipe-maker' ),
			'post_author' => __( 'Name of post author', 'wp-recipe-maker' ),
			'custom' => __( 'Custom author name', 'wp-recipe-maker' ),
			'same' => __( 'Same author for every recipe', 'wp-recipe-maker' ),
		);

		$default = WPRM_Settings::get( 'recipe_author_display_default' );

		$options = array(
			array(
				'value' => 'default',
				'label' => __( 'Use Default', 'wp-recipe-maker' ) . ' (' . $labels[ $default ] . ')',
				'actual' => $default,
			),
		);

		foreach ( $labels as $value => $label ) {
			$options[] = array(
				'value' => $value,
				'label' => $label,
				'actual' => $value,
			);
		}

		return $options;
	}

	/**
	 * Get all equipment link nofollow options.
	 *
	 * @since    5.0.0
	 */
	public static function get_equipment_link_nofollow_options() {
		$labels = array(
			'follow' => __( "Don't Use Nofollow", 'wp-recipe-maker' ),
			'nofollow' => __( 'Use Nofollow', 'wp-recipe-maker' ),
			'sponsored' => __( 'Use Sponsored', 'wp-recipe-maker' ),
		);

		$default = WPRM_Settings::get( 'equipment_links_nofollow' );

		$options = array(
			array(
				'value' => 'default',
				'label' => __( 'Use Default', 'wp-recipe-maker' ) . ' (' . $labels[ $default ] . ')',
				'actual' => $default,
			),
		);

		foreach ( $labels as $value => $label ) {
			$options[] = array(
				'value' => $value,
				'label' => $label,
				'actual' => $value,
			);
		}

		return $options;
	}

	/**
	 * Get all ingredient link nofollow options.
	 *
	 * @since    5.0.0
	 */
	public static function get_ingredient_link_nofollow_options() {
		$labels = array(
			'follow' => __( "Don't Use Nofollow", 'wp-recipe-maker' ),
			'nofollow' => __( 'Use Nofollow', 'wp-recipe-maker' ),
			'sponsored' => __( 'Use Sponsored', 'wp-recipe-maker' ),
		);

		$default = WPRM_Settings::get( 'ingredient_links_nofollow' );

		$options = array(
			array(
				'value' => 'default',
				'label' => __( 'Use Default', 'wp-recipe-maker' ) . ' (' . $labels[ $default ] . ')',
				'actual' => $default,
			),
		);

		foreach ( $labels as $value => $label ) {
			$options[] = array(
				'value' => $value,
				'label' => $label,
				'actual' => $value,
			);
		}

		return $options;
	}

	/**
	 * Get all term link nofollow options.
	 *
	 * @since    5.0.0
	 */
	public static function get_term_link_nofollow_options() {
		$labels = array(
			'follow' => __( "Don't Use Nofollow", 'wp-recipe-maker' ),
			'nofollow' => __( 'Use Nofollow', 'wp-recipe-maker' ),
			'sponsored' => __( 'Use Sponsored', 'wp-recipe-maker' ),
		);

		$default = WPRM_Settings::get( 'term_links_nofollow' );

		$options = array(
			array(
				'value' => 'default',
				'label' => __( 'Use Default', 'wp-recipe-maker' ) . ' (' . $labels[ $default ] . ')',
				'actual' => $default,
			),
		);

		foreach ( $labels as $value => $label ) {
			$options[] = array(
				'value' => $value,
				'label' => $label,
				'actual' => $value,
			);
		}

		return $options;
	}
}

WPRM_Modal::init();
