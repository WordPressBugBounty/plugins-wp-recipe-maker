<?php
/**
 * The Help page: what you want to do, answered for this site.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/onboarding
 */

/**
 * Data of the Help page (mockups s-help and s-check, docs/plans/archive/20.0.0-onboarding.md, stage 2 D),
 * at the old "FAQ & Support" address (admin.php?page=wprm_faq).
 *
 * - The answers follow the editor this site uses and what the person may do.
 * - "Checked on your site just now" runs when the page opens, for manage_options only. The
 *   Health Check's last results are part of it.
 * - Site details for support (versions, theme, plugins) are only gathered for manage_options.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/onboarding
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Onboarding_Help {

	/**
	 * Other recipe plugins that add their own recipe details for Google when active.
	 *
	 * @since 20.0.0
	 */
	const OTHER_PLUGINS = array(
		'tasty-recipes/tasty-recipes.php' => 'Tasty Recipes',
		'mediavine-create/mediavine-create.php' => 'Create by Mediavine',
		'delicious-recipes/delicious-recipes.php' => 'WP Delicious',
		'recipe-card-blocks-by-wpzoom/wpzoom-recipe-card.php' => 'Recipe Card Blocks by WPZOOM',
		'cooked/cooked.php' => 'Cooked',
		'zip-recipes/zip-recipes.php' => 'Zip Recipes',
		'easyrecipe/easyrecipe.php' => 'EasyRecipe',
		'simmer/simmer.php' => 'Simmer',
		'cookbook/cookbook.php' => 'Cookbook',
		'recipe-card/recipe-card.php' => 'Recipe Card',
	);

	/**
	 * Everything the Help page shows.
	 *
	 * @since 20.0.0
	 * @return array
	 */
	public static function get_data() {
		// The short Help for writers (who may create recipes without the "Access to Help Page"
		// setting): the answers, the guide and the documentation. No site check, site details,
		// support, plugin list, plan or licence, and only their own recipes.
		$full = WPRM_Onboarding::has_full_help();
		$owner = $full && current_user_can( 'manage_options' );
		$home = WPRM_Onboarding::can_use_home();
		$import = $full && WPRM_Onboarding_Import::can_import();

		$data = array(
			'full' => $full,
			'site' => array(
				'name' => get_bloginfo( 'name' ),
				'url' => home_url( '/' ),
				'isNew' => WPRM_Onboarding::is_new_site(),
				// Readers can change the servings (a Premium feature that can be turned off).
				'adjustableServings' => WPRM_Addons::is_active( 'premium' ) && (bool) WPRM_Settings::get( 'features_adjustable_servings' ),
			),
			'editor' => WPRM_Onboarding::get_editor(),
			'can' => array(
				'home' => $home,
				// The recipe editor and "Where does this recipe go?" on this page (their routes are for
				// anyone who may create recipes).
				'createRecipes' => WPRM_Onboarding::can( 'create_recipes' ),
				'createPosts' => WPRM_Onboarding::can( 'create_posts' ),
				'changeLook' => WPRM_Onboarding::can( 'change_look' ),
				'import' => $import,
				'manage' => current_user_can( WPRM_Settings::get( 'features_manage_access' ) ),
				'owner' => $owner,
				'help' => $full,
				'tools' => current_user_can( WPRM_Settings::get( 'features_tools_access' ) ),
				'settings' => current_user_can( 'manage_options' ),
				// The guide for authors (inside Help, or on its own page), for anyone who may create recipes.
				'authorsGuide' => WPRM_Onboarding::can( 'create_recipes' ),
			),
			'sources' => $import ? WPRM_Onboarding_Import::get_sources() : array(),
			'notInPost' => array(),
			// Help › What's new (WPRM_Whats_New, mockup m6).
			'whatsNew' => WPRM_Whats_New::help_data(),
			'check' => null,
			'siteDetails' => null,
			'urls' => array(
				'home' => admin_url( 'admin.php?page=wprecipemaker' ),
				'manage' => admin_url( 'admin.php?page=wprm_manage' ),
				'import' => admin_url( 'admin.php?page=wprm_import_overview' ),
				'templateEditor' => admin_url( 'admin.php?page=wprm_template_editor' ),
				'settings' => admin_url( 'admin.php?page=wprm_settings' ),
				'tools' => admin_url( 'admin.php?page=wprm_tools' ),
				'healthCheck' => admin_url( 'admin.php?page=wprm_health_check' ),
				'newPost' => admin_url( 'post-new.php' ),
				'help' => admin_url( 'admin.php?page=wprm_faq' ),
				'authorsGuide' => WPRM_Onboarding::authors_guide_url(),
				// The guide's own address, for the owner to send: it works for everyone who may
				// create recipes, also without Help.
				'authorsGuidePage' => admin_url( 'admin.php?page=wprm_authors_guide' ),
			),
		);

		// Recipes of this person that are in no post: "Find a recipe that does not show". A writer
		// only hears about their own.
		if ( ! $full && WPRM_Onboarding::can( 'create_recipes' ) ) {
			$own = WPRM_Onboarding_Home::own_not_in_post();
			if ( $own ) {
				$data['notInPost'] = $own;
			}
		} elseif ( WPRM_Onboarding::can( 'create_recipes' ) ) {
			$facts = WPRM_Onboarding_Home::get_facts();
			if ( $facts['notInPost'] ) {
				$data['notInPost'] = array(
					'recipe' => $facts['notInPost'],
					'count' => $facts['notInPostCount'],
				);
			}
		}

		if ( $owner ) {
			$data['check'] = self::get_check();
			$data['siteDetails'] = self::get_site_details();
		}

		return $data;
	}

	/**
	 * The most important finding for Home and Help. Urgency only measures the report's age.
	 *
	 * @since 20.0.0
	 * @param array|false $report Last completed Health Check.
	 * @return string Key of the item to review, or an empty string.
	 */
	public static function health_finding( $report ) {
		if ( empty( $report['date'] ) || empty( $report['items'] ) ) {
			return '';
		}
		$items = $report['items'];
		if ( ! empty( $items['compatibility'] ) ) {
			return 'compatibility';
		}
		if ( ! empty( $items['missing_thumbnails'] ) ) {
			return 'missing_thumbnails';
		}
		if ( ! empty( $items['seo_types']['bad'] ) && WPRM_Modal_Checks::get()['google'] ) {
			return 'seo_types';
		}
		return '';
	}

	/**
	 * "Checked on your site just now": each row is { id, state: ok|look, title, text, action }.
	 * Worked out when the page opens. The Health Check's last results come along as they are.
	 *
	 * @since 20.0.0
	 * @return array { rows, health }.
	 */
	public static function get_check( $fresh = false ) {
		$started = microtime( true );
		if ( $fresh ) {
			// "Check again": work everything out again instead of using what was kept.
			WPRM_Onboarding_Home::forget_site_facts();
			WPRM_Onboarding_Import::forget_sources();
		}
		$rows = array();
		$facts = WPRM_Onboarding_Home::get_facts();
		$site = WPRM_Onboarding_Home::get_site_facts();

		// Recipes in no post.
		if ( $site['notInPost'] ) {
			$recipe = $facts['notInPost'];
			$rows[] = array(
				'id' => 'not-in-post',
				'state' => 'look',
				/* translators: %d: number of recipes. */
				'title' => sprintf( _n( '%d recipe is not in a post', '%d recipes are not in a post', $site['notInPost'], 'wp-recipe-maker' ), $site['notInPost'] ),
				/* translators: %s: recipe name. */
				'text' => $recipe
					/* translators: %s: recipe name. */
					? sprintf( __( 'Counted by each recipe’s main post. “%s” has none: unless it was put in a post another way, readers and Google do not see it.', 'wp-recipe-maker' ), $recipe['name'] )
					: __( 'Counted by each recipe’s main post. Readers and Google only see a recipe in a post.', 'wp-recipe-maker' ),
				'recipe' => $recipe ? $recipe : null,
			);
		} elseif ( $site['recipes'] ) {
			$rows[] = array(
				'id' => 'not-in-post',
				'state' => 'ok',
				'title' => __( 'Every recipe is in a post', 'wp-recipe-maker' ),
				'text' => '',
			);
		}

		// What Google requires, on published recipes.
		$check_google = WPRM_Modal_Checks::get()['google'];
		$google = $check_google ? WPRM_Onboarding_Home::published_recipe_missing_required() : null;
		if ( $google ) {
			$rows[] = array(
				'id' => 'google',
				'state' => 'look',
				/* translators: %s: recipe name. */
				'title' => sprintf( __( '“%s” is missing details Google requires', 'wp-recipe-maker' ), $google['name'] ),
				/* translators: %s: list of field names. */
				'text' => sprintf( __( 'Missing: %s.', 'wp-recipe-maker' ), implode( ', ', $google['missing'] ) ),
				'recipe' => $google,
			);
		} elseif ( $check_google && $site['published'] ) {
			$rows[] = array(
				'id' => 'google',
				'state' => 'ok',
				'title' => __( 'Recipe details for Google are being added', 'wp-recipe-maker' ),
				'text' => __( 'Checked on the newest published recipes.', 'wp-recipe-maker' ),
			);
		}

		// Another recipe plugin, active.
		if ( ! function_exists( 'is_plugin_active' ) ) {
			require_once ABSPATH . 'wp-admin/includes/plugin.php';
		}
		$active = array();
		foreach ( self::OTHER_PLUGINS as $file => $name ) {
			if ( is_plugin_active( $file ) ) {
				$active[] = $name;
			}
		}
		$rows[] = $active ? array(
			'id' => 'other-plugin',
			'state' => 'look',
			/* translators: %s: plugin names. */
			'title' => sprintf( __( 'Also active: %s', 'wp-recipe-maker' ), implode( ', ', $active ) ),
			'text' => __( 'Another recipe plugin can add its own recipe details for Google next to WP Recipe Maker’s. Once its recipes are converted, it can be deactivated.', 'wp-recipe-maker' ),
		) : array(
			'id' => 'other-plugin',
			'state' => 'ok',
			'title' => __( 'None of the recipe plugins we know of is active', 'wp-recipe-maker' ),
			'text' => __( 'So no other plugin we know of adds its own recipe details for Google.', 'wp-recipe-maker' ),
		);

		// An SEO plugin WP Recipe Maker works together with (WPRM_Metadata).
		if ( WPRM_Metadata::use_yoast_seo_integration() ) {
			$rows[] = array(
				'id' => 'seo',
				'state' => 'ok',
				'title' => __( 'Yoast SEO found', 'wp-recipe-maker' ),
				'text' => __( 'WP Recipe Maker adds its recipe details to what Yoast already tells Google. Nothing to set up.', 'wp-recipe-maker' ),
			);
		} elseif ( WPRM_Metadata::use_rank_math_integration() ) {
			$rows[] = array(
				'id' => 'seo',
				'state' => 'ok',
				'title' => __( 'Rank Math found', 'wp-recipe-maker' ),
				'text' => __( 'WP Recipe Maker adds its recipe details to what Rank Math already tells Google. Nothing to set up.', 'wp-recipe-maker' ),
			);
		}

		// Star ratings in comments need comments that are open (WPRM_Comment_Rating adds them to the comment form).
		if ( WPRM_Settings::get( 'features_comment_ratings' ) ) {
			$rows[] = 'open' === get_option( 'default_comment_status' ) ? array(
				'id' => 'comments',
				'state' => 'ok',
				'title' => __( 'Comments are open by default for new posts', 'wp-recipe-maker' ),
				'text' => __( 'Readers can leave a star rating with their comment in posts where comments are open.', 'wp-recipe-maker' ),
			) : array(
				'id' => 'comments',
				'state' => 'look',
				'title' => __( 'Comments are closed by default for new posts', 'wp-recipe-maker' ),
				'text' => __( 'Star ratings in comments are on, but readers can only rate in posts where comments are open.', 'wp-recipe-maker' ),
				'link' => array(
					'label' => __( 'Discussion settings', 'wp-recipe-maker' ),
					'url' => admin_url( 'options-discussion.php' ),
				),
			);
		}

		// A page cache: saving a recipe clears the cache of its post (WPRM_Cache), a template does not.
		$caches = self::cache_plugins();
		if ( $caches ) {
			$rows[] = array(
				'id' => 'cache',
				'state' => 'ok',
				/* translators: %s: names of caching plugins. */
				'title' => sprintf( __( '%s found', 'wp-recipe-maker' ), implode( ', ', $caches ) ),
				'text' => __( 'Saving a recipe tries to clear the cache of its main post. After changing a template, clear the cache yourself.', 'wp-recipe-maker' ),
			);
		}

		// Another plugin's recipes, not converted.
		foreach ( WPRM_Onboarding_Import::get_sources() as $source ) {
			$rows[] = array(
				'id' => 'import-' . $source['uid'],
				'state' => 'look',
				/* translators: 1: number of recipes, 2: plugin name. */
				'title' => sprintf( _n( '%1$d recipe from %2$s is not converted', '%1$d recipes from %2$s are not converted', $source['count'], 'wp-recipe-maker' ), $source['count'], $source['name'] ),
				// Said for the case at hand: the plugin above is active or not.
				'text' => in_array( $source['name'], $active, true ) || ! in_array( $source['name'], self::OTHER_PLUGINS, true )
					? __( 'They keep working only as long as that plugin does.', 'wp-recipe-maker' )
					: __( 'That plugin is not active, so these recipes may not show as recipe cards in their posts. Converting them brings them back.', 'wp-recipe-maker' ),
				'source' => $source,
			);
		}

		// The licence of a paid plan.
		$licence = WPRM_Onboarding_Home::inactive_licence();
		if ( $licence ) {
			$rows[] = array(
				'id' => 'licence',
				'state' => 'look',
				/* translators: %s: product name. */
				'title' => sprintf( __( 'The licence of %s is not active', 'wp-recipe-maker' ), $licence ),
				'text' => __( 'Activate it to get support and the updates of your plan: new features, fixes and security updates.', 'wp-recipe-maker' ),
			);
		} elseif ( class_exists( 'WPRMP_License' ) ) {
			$rows[] = array(
				'id' => 'licence',
				'state' => 'ok',
				'title' => __( 'Your licence is active', 'wp-recipe-maker' ),
				'text' => '',
			);
		}

		if ( ! class_exists( 'WPRM_Health_Check' ) ) {
			require_once WPRM_DIR . 'includes/admin/class-wprm-health-check.php';
		}

		$health = WPRM_Health_Check::get_data();
		$health['finding'] = self::health_finding( $health );
		return array(
			'rows' => $rows,
			'health' => $health,
			'checkedAt' => time(),
			'took' => round( microtime( true ) - $started, 2 ),
		);
	}

	/**
	 * The page caches whose post cache WPRM_Cache::clear() can clear when a recipe is saved, by
	 * the same check clear() uses.
	 *
	 * @since 20.0.0
	 * @return string[] Names.
	 */
	private static function cache_plugins() {
		return array_keys( array_filter( WPRM_Cache::post_cache_purgers() ) );
	}

	/**
	 * Site details for a support request: versions, theme, active plugins. Only sent with the
	 * request when the person leaves "Include my site details" ticked.
	 *
	 * @since 20.0.0
	 * @return array Label => value.
	 */
	public static function get_site_details() {
		if ( ! function_exists( 'get_plugins' ) ) {
			require_once ABSPATH . 'wp-admin/includes/plugin.php';
		}
		$plugins = array();
		$all = get_plugins();
		foreach ( (array) get_option( 'active_plugins', array() ) as $file ) {
			if ( isset( $all[ $file ] ) ) {
				$plugins[] = $all[ $file ]['Name'] . ' ' . $all[ $file ]['Version'];
			}
		}
		$theme = wp_get_theme();

		return array(
			'Site' => home_url( '/' ),
			'WP Recipe Maker' => WPRM_VERSION,
			'WP Recipe Maker Premium' => defined( 'WPRMP_VERSION' ) ? WPRMP_VERSION . ( defined( 'WPRMP_BUNDLE' ) ? ' (' . WPRMP_BUNDLE . ')' : '' ) : '-',
			'WordPress' => get_bloginfo( 'version' ),
			'PHP' => PHP_VERSION,
			'Theme' => $theme->get( 'Name' ) . ' ' . $theme->get( 'Version' ),
			'Editor' => WPRM_Recipe_Manager::user_uses_block_editor() ? 'Block editor' : 'Classic editor',
			'Plugins' => implode( ', ', $plugins ),
		);
	}
}
