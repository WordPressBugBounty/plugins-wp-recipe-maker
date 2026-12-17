<?php
/**
 * What Home shows: the start, the checklist, the one suggestion and the latest recipes.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/onboarding
 */

/**
 * Home (mockups c1c, c5c). Everything here is worked out from the site and the person's state on
 * each request; nothing about the site is stored as a flag.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/onboarding
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Onboarding_Home {

	/**
	 * Recipes shown under "Your recipes".
	 *
	 * @since 20.0.0
	 */
	const RECIPES = 5;

	/**
	 * The short Home for a writer: someone who may create recipes without the "Access to Home
	 * Page" setting. Their own recipes with what they still miss, the way to write one in this
	 * site's editor and the guide for authors. Nothing about the site's set-up, plan, licence,
	 * settings, news or other people's recipes and posts.
	 *
	 * @since 20.0.0
	 * @return array
	 */
	public static function get_writer_data() {
		$user = wp_get_current_user();
		$manage = current_user_can( WPRM_Settings::get( 'features_manage_access' ) );
		return array(
			'writer' => true,
			'site' => array(
				'name' => get_bloginfo( 'name' ),
				'host' => wp_parse_url( home_url(), PHP_URL_HOST ),
			),
			'user' => array(
				'name' => $user->display_name,
				'can' => array(
					'createRecipes' => WPRM_Onboarding::can( 'create_recipes' ),
					'createPosts' => WPRM_Onboarding::can( 'create_posts' ),
					'manage' => $manage,
					'help' => WPRM_Onboarding::can_open_help(),
				),
			),
			'editor' => WPRM_Onboarding::get_editor(),
			'recipes' => self::get_recipes( self::RECIPES, true ),
			'recipeCount' => self::count_own_recipes(),
			'urls' => array(
				'manage' => $manage ? admin_url( 'admin.php?page=wprm_manage' ) : '',
				'help' => admin_url( 'admin.php?page=wprm_faq' ),
				'authorsGuide' => WPRM_Onboarding::authors_guide_url(),
				'docs' => 'https://help.bootstrapped.ventures/wp-recipe-maker/',
				'docsCreating' => 'https://help.bootstrapped.ventures/wp-recipe-maker/getting-started/creating-a-recipe/',
			),
		);
	}

	/**
	 * How many recipes this person wrote (any status but trash).
	 *
	 * @since 20.0.0
	 * @return int
	 */
	public static function count_own_recipes() {
		global $wpdb;
		return (int) $wpdb->get_var( $wpdb->prepare(
			"SELECT COUNT(*) FROM {$wpdb->posts} WHERE post_type = %s AND post_author = %d AND post_status NOT IN ('trash','auto-draft','inherit')",
			WPRM_POST_TYPE,
			get_current_user_id()
		) );
	}

	/**
	 * This person's own recipes that are in no post: the newest and how many.
	 *
	 * @since 20.0.0
	 * @return array|false { recipe: { id, name }, count }, or false when there is none.
	 */
	public static function own_not_in_post() {
		global $wpdb;
		$rows = $wpdb->get_results( $wpdb->prepare(
			"SELECT r.ID AS id, r.post_title AS name
			FROM {$wpdb->posts} r
			LEFT JOIN {$wpdb->postmeta} m ON m.post_id = r.ID AND m.meta_key = 'wprm_parent_post_id'
			LEFT JOIN {$wpdb->posts} p ON p.ID = CAST( m.meta_value AS UNSIGNED ) AND p.post_status NOT IN ( 'trash', 'auto-draft', 'inherit' )
			WHERE r.post_type = %s AND r.post_author = %d AND r.post_status NOT IN ( 'trash', 'auto-draft', 'inherit' ) AND p.ID IS NULL
			ORDER BY r.post_date DESC, r.ID DESC",
			WPRM_POST_TYPE,
			get_current_user_id()
		), ARRAY_A );
		$rows = array_values( array_filter( $rows, function( $row ) {
			return current_user_can( 'edit_post', (int) $row['id'] );
		} ) );
		if ( ! $rows ) {
			return false;
		}
		return array(
			'recipe' => array(
				'id' => (int) $rows[0]['id'],
				'name' => $rows[0]['name'],
			),
			'count' => count( $rows ),
		);
	}

	/**
	 * Everything the Home page needs on load.
	 *
	 * @since 20.0.0
	 * @return array
	 */
	public static function get_data() {
		$user = wp_get_current_user();
		$state = WPRM_Onboarding::get_user_state();
		$shows_start = WPRM_Onboarding::shows_start();

		$data = array(
			'site' => array(
				'name' => get_bloginfo( 'name' ),
				'url' => home_url( '/' ),
				'host' => wp_parse_url( home_url(), PHP_URL_HOST ),
				'isNew' => WPRM_Onboarding::is_new_site(),
				'recipeCount' => WPRM_Onboarding::count_recipes(),
				'plans' => array(
					'premium' => WPRM_Addons::is_active( 'premium' ),
					'pro' => WPRM_Addons::is_active( 'pro' ),
					'elite' => WPRM_Addons::is_active( 'elite' ),
				),
			),
			'user' => array(
				'name' => $user->display_name,
				'email' => $user->user_email,
				'state' => (object) $state,
				'can' => array(
					'createRecipes' => WPRM_Onboarding::can( 'create_recipes' ),
					'createPosts' => WPRM_Onboarding::can( 'create_posts' ),
					'changeLook' => WPRM_Onboarding::can( 'change_look' ),
					'manage' => current_user_can( WPRM_Settings::get( 'features_manage_access' ) ),
					// Links to other pages only show when the person can open them.
					'help' => current_user_can( WPRM_Settings::get( 'features_faq_access' ) ),
					'import' => WPRM_Onboarding_Import::can_import(),
					'tools' => current_user_can( WPRM_Settings::get( 'features_tools_access' ) ),
				),
			),
			'editor' => WPRM_Onboarding::get_editor(),
			'showsStart' => $shows_start,
			'exampleUrl' => WPRM_Onboarding_Example::get_url(),
			'example' => WPRM_Onboarding_Example::get_editor_recipe(),
			// "Try another template" in the example: every template the site can use, by name.
			'exampleTemplates' => array_map( function( $template ) {
				return array(
					'slug' => $template['slug'],
					'name' => $template['name'],
				);
			}, WPRM_Onboarding_Look::get_templates( false ) ),
			'arrivals' => self::get_arrivals( $shows_start ),
			'whatsNew' => self::shows_whats_new(),
			'checklist' => $shows_start ? null : self::get_checklist(),
			'kitchen' => ! $shows_start && current_user_can( 'manage_options' ) ? self::kitchen() : null,
			'next' => $shows_start ? null : self::get_next( false ),
			'improve' => $shows_start ? null : self::get_next( true ),
			'recipes' => $shows_start ? array() : self::get_recipes(),
			// "What WP Recipe Maker can do" comes when its tab opens (GET onboarding/features).
			'urls' => array(
				'manage' => admin_url( 'admin.php?page=wprm_manage' ),
				'templateEditor' => admin_url( 'admin.php?page=wprm_template_editor' ),
				'settings' => admin_url( 'admin.php?page=wprm_settings' ),
				'help' => admin_url( 'admin.php?page=wprm_faq' ),
				'authorsGuide' => WPRM_Onboarding::authors_guide_url(),
				'import' => admin_url( 'admin.php?page=wprm_import_overview' ),
				// The welcome card's "Create a recipe post" (Arrivals.js), for an author given the full Home.
				'newPost' => admin_url( 'post-new.php' ),
				// The documentation searches in the page itself: it takes no search term in its address.
				'docs' => 'https://help.bootstrapped.ventures/wp-recipe-maker/',
				'docsCreating' => 'https://help.bootstrapped.ventures/wp-recipe-maker/getting-started/creating-a-recipe/',
				'docsParentPost' => 'https://help.bootstrapped.ventures/wp-recipe-maker/getting-started/recipes-and-their-parent-post/',
				'demo' => 'https://demo.wprecipemaker.com',
				'videos' => 'https://bootstrapped.ventures/wp-recipe-maker/videos/',
				'emailCourse' => 'https://www.getdrip.com/forms/917801565/submissions',
				'privacy' => 'https://www.iubenda.com/privacy-policy/82708778',
			),
			'emailCourse' => array(
				'formId' => '917801565',
				'website' => get_site_url(),
			),
		);

		// The feedback request, worked out again with every refresh, like the list it waits for.
		self::load_admin_classes();
		$data['feedback'] = WPRM_Dashboard::show_feedback_request();

		return $data;
	}

	/**
	 * Cards at the top of Home for how this person arrives (mockup s-arrivals), one of each at
	 * most, until put away:
	 *
	 * - import: another plugin's recipes are on the site (for people who may import);
	 * - licence: a paid plan is installed and its licence is not active (manage_options);
	 * - author: a second author on a site that is already set up (has recipes, not a new start),
	 *   who has no recipe of their own yet and does not choose the look.
	 *
	 * Only for people Home's access setting lets in: this is Home's data.
	 *
	 * @since 20.0.0
	 * @param bool $shows_start Whether the start shows.
	 * @return array List of { type, ... }.
	 */
	public static function get_arrivals( $shows_start ) {
		$state = WPRM_Onboarding::get_user_state();
		$dismissed = isset( $state['dismissed'] ) ? $state['dismissed'] : array();
		$arrivals = array();

		if ( ! isset( $dismissed['import'] ) && WPRM_Onboarding_Import::can_import() ) {
			$sources = WPRM_Onboarding_Import::get_sources();
			if ( $sources ) {
				$arrivals[] = array(
					'type' => 'import',
					'uid' => $sources[0]['uid'],
					'name' => $sources[0]['name'],
					'count' => $sources[0]['count'],
				);
			}
		}

		$licence = self::inactive_licence_product();
		if ( ! isset( $dismissed['licence'] ) && $licence && current_user_can( 'manage_options' ) ) {
			$arrivals[] = array_merge( array( 'type' => 'licence' ), $licence );
		}

		if ( ! isset( $dismissed['author'] ) && ! $shows_start && WPRM_Onboarding::can( 'create_recipes' ) && ! WPRM_Onboarding::can( 'change_look' ) && self::get_site_facts()['recipes'] && ! self::has_own_recipe() ) {
			$arrivals[] = array(
				'type' => 'author',
				'editor' => WPRM_Onboarding::get_editor(),
			);
		}

		return $arrivals;
	}

	/**
	 * Whether this person has a recipe of their own (any status but trash).
	 *
	 * @since 20.0.0
	 * @return bool
	 */
	private static function has_own_recipe() {
		global $wpdb;
		return (bool) $wpdb->get_var( $wpdb->prepare(
			"SELECT ID FROM {$wpdb->posts} WHERE post_type = %s AND post_author = %d AND post_status NOT IN ('trash','auto-draft') LIMIT 1",
			WPRM_POST_TYPE,
			get_current_user_id()
		) );
	}

	/**
	 * The paid plan whose licence is not active, for the licence card: its id for the licence
	 * route and its name.
	 *
	 * @since 20.0.0
	 * @return array|false { productId, plan, settingsUrl, canActivate }.
	 */
	public static function inactive_licence_product() {
		if ( ! class_exists( 'WPRMP_License' ) || ! method_exists( 'WPRMP_License', 'get_products' ) ) {
			return false;
		}
		foreach ( WPRMP_License::get_products() as $id => $product ) {
			if ( in_array( WPRMP_License::get_license_status( $id ), array( 'valid', 'expired' ), true ) ) {
				continue;
			}
			$plans = array(
				'premium' => __( 'WP Recipe Maker Premium', 'wp-recipe-maker' ),
				'pro' => __( 'Pro Bundle', 'wp-recipe-maker' ),
				'elite' => __( 'Elite Bundle', 'wp-recipe-maker' ),
			);
			return array(
				'productId' => $id,
				'canActivate' => class_exists( 'WPRMP_Api_License' ),
				'plan' => isset( $plans[ $id ] ) ? $plans[ $id ] : ( isset( $product['name'] ) ? $product['name'] : $id ),
				'settingsUrl' => admin_url( 'admin.php?page=wprm_settings#license-key' ),
			);
		}
		return false;
	}

	/**
	 * The what's-new strip of a release with new features (WPRM_Whats_New::home_strip(), mockup
	 * m5), false when there is none for this person. A major release has the splash instead.
	 *
	 * @since 20.0.0
	 * @return array|false
	 */
	public static function shows_whats_new() {
		return WPRM_Whats_New::home_strip();
	}

	/**
	 * The admin classes Home's data uses, also in a REST request (where only the public ones load).
	 *
	 * @since 20.0.0
	 */
	public static function load_admin_classes() {
		if ( ! class_exists( 'WPRM_Feedback' ) ) {
			require_once WPRM_DIR . 'includes/admin/class-wprm-feedback.php';
		}
		if ( ! class_exists( 'WPRM_Dashboard' ) ) {
			require_once WPRM_DIR . 'includes/admin/class-wprm-dashboard.php';
		}
	}

	/*
	 * ---------------------------------------------------------------------------------------
	 * Getting started.
	 * ---------------------------------------------------------------------------------------
	 */

	/**
	 * The "Getting started" list, or null when it is not shown: only on sites that started on
	 * 20.0.0 or later, for people who may create recipes and saw the start (or own the site),
	 * until it is complete or hidden.
	 *
	 * @since 20.0.0
	 * @return array|null { steps: list of { id, done, ... }, done, total }.
	 */
	public static function get_checklist() {
		if ( ! WPRM_Onboarding::is_new_site() || ! WPRM_Onboarding::can( 'create_recipes' ) ) {
			return null;
		}
		$state = WPRM_Onboarding::get_user_state();
		if ( isset( $state['checklistHidden'] ) ) {
			return null;
		}
		// It follows the start: for the people who saw it, and for the site's owner. A second author
		// on a site that is already set up gets no list of what the site did long ago.
		$saw_start = isset( $state['started'] ) || isset( $state['skipped'] ) || isset( $state['later'] ) || isset( $state['finished'] );
		if ( ! $saw_start && ! current_user_can( 'manage_options' ) ) {
			return null;
		}

		$facts = self::get_facts();
		$can_change_look = WPRM_Onboarding::can( 'change_look' );

		$steps = array();
		$steps[] = array(
			'id' => 'recipe',
			'done' => $facts['recipe'],
		);
		$steps[] = array(
			'id' => 'post',
			'done' => $facts['anyInPost'],
			'recipe' => $facts['notInPost'] ? $facts['notInPost'] : null,
		);
		if ( $can_change_look ) {
			$steps[] = array(
				'id' => 'look',
				'done' => $facts['lookChosen'],
				'post' => $facts['inPost'] ? $facts['inPost'] : null,
			);
		}
		$steps[] = array(
			'id' => 'publish',
			'done' => $facts['anyPublished'],
			'post' => $facts['draft'] ? $facts['draft'] : null,
		);
		$steps[] = array(
			'id' => 'google',
			'done' => isset( $state['googleChecked'] ),
			'testUrl' => $facts['published'] ? $facts['published']['testUrl'] : '',
		);
		if ( $can_change_look ) {
			$steps[] = array(
				'id' => 'buttons',
				'done' => (bool) WPRM_Settings::get( 'recipe_snippets_automatically_add_modern' ),
			);
		}

		$done = count( array_filter( wp_list_pluck( $steps, 'done' ) ) );
		if ( $done === count( $steps ) ) {
			return null;
		}

		return array(
			'steps' => $steps,
			'done' => $done,
			'total' => count( $steps ),
		);
	}

	/**
	 * Transient with the site-wide facts (get_site_facts()).
	 *
	 * @since 20.0.0
	 */
	const SITE_FACTS = 'wprm_onboarding_site_facts';

	/**
	 * Recipes looked at, at most, to find one this person can act on.
	 *
	 * @since 20.0.0
	 */
	const CANDIDATES = 50;

	/**
	 * What this request already worked out: each fact once per request and site (memo_key()).
	 *
	 * @since 20.0.0
	 * @var array
	 */
	private static $memo = array();

	/**
	 * Key in the memo: per site, so a request that switches to another site of a network
	 * does not get this site's facts.
	 *
	 * @since 20.0.0
	 * @param string $key What is remembered.
	 * @return string
	 */
	private static function memo_key( $key ) {
		return get_current_blog_id() . ':' . $key;
	}

	/**
	 * Register actions and filters.
	 *
	 * @since 20.0.0
	 */
	public static function init() {
		// Whatever changes a recipe, a post or where a recipe is: the site facts are worked out again.
		add_action( 'save_post', array( __CLASS__, 'forget_site_facts' ) );
		add_action( 'deleted_post', array( __CLASS__, 'forget_site_facts' ) );
		add_action( 'transition_post_status', array( __CLASS__, 'forget_site_facts' ) );
		foreach ( array( 'added_post_meta', 'updated_post_meta', 'deleted_post_meta' ) as $hook ) {
			add_action( $hook, array( __CLASS__, 'forget_on_parent_change' ), 10, 3 );
		}
		add_action( 'update_option_wprm_settings', array( __CLASS__, 'forget_site_facts' ) );
		add_action( 'update_option_' . WPRM_Template_Site_Styles::OPTION, array( __CLASS__, 'forget_site_facts' ) );
	}

	/**
	 * Forget the site facts, when the post a recipe is in changes.
	 *
	 * @since 20.0.0
	 * @param mixed  $meta_ids  Meta ids.
	 * @param int    $object_id Post.
	 * @param string $meta_key  Meta key.
	 */
	public static function forget_on_parent_change( $meta_ids, $object_id, $meta_key ) {
		if ( 'wprm_parent_post_id' === $meta_key ) {
			self::forget_site_facts();
		}
	}

	/**
	 * Forget what Home remembers about the site: the facts and the feature searches.
	 *
	 * @since 20.0.0
	 */
	public static function forget_site_facts() {
		self::$memo = array();
		delete_transient( self::SITE_FACTS );
		delete_transient( WPRM_Onboarding_Features::CONTENT_CACHE );
	}

	/**
	 * What the whole site has, exactly, whoever asks: counted over every recipe. Remembered until a
	 * post, a recipe or where it is changes (init()), and at most an hour.
	 *
	 * @since 20.0.0
	 * @return array { recipes, inPost, notInPost, published: counts }.
	 */
	public static function get_site_facts() {
		if ( isset( self::$memo[ self::memo_key( 'site' ) ] ) ) {
			return self::$memo[ self::memo_key( 'site' ) ];
		}

		$facts = get_transient( self::SITE_FACTS );
		if ( ! is_array( $facts ) || ! isset( $facts['recipes'], $facts['inPost'], $facts['notInPost'], $facts['published'] ) ) {
			global $wpdb;
			// One row per recipe (a recipe with two parent rows counts once), then the counts.
			$row = $wpdb->get_row( $wpdb->prepare(
				"SELECT COUNT(*) AS recipes, COALESCE( SUM( x.in_post ), 0 ) AS in_post, COALESCE( SUM( x.published ), 0 ) AS published
				FROM (
					SELECT r.ID, MAX( p.ID IS NOT NULL ) AS in_post, MAX( p.post_status = 'publish' ) AS published
					FROM {$wpdb->posts} r
					LEFT JOIN {$wpdb->postmeta} m ON m.post_id = r.ID AND m.meta_key = 'wprm_parent_post_id'
					LEFT JOIN {$wpdb->posts} p ON p.ID = CAST( m.meta_value AS UNSIGNED ) AND p.post_status NOT IN ( 'trash', 'auto-draft', 'inherit' )
					WHERE r.post_type = %s AND r.post_status NOT IN ( 'trash', 'auto-draft', 'inherit' )
					GROUP BY r.ID
				) x",
				WPRM_POST_TYPE
			), ARRAY_A );

			$facts = array(
				'recipes' => $row ? (int) $row['recipes'] : 0,
				'inPost' => $row ? (int) $row['in_post'] : 0,
				'published' => $row ? (int) $row['published'] : 0,
			);
			$facts['notInPost'] = $facts['recipes'] - $facts['inPost'];
			set_transient( self::SITE_FACTS, $facts, HOUR_IN_SECONDS );
		}

		self::$memo[ self::memo_key( 'site' ) ] = $facts;
		return $facts;
	}

	/**
	 * What the site has, for the list and the suggestion: the site-wide facts, and the recipes
	 * and posts this person can act on.
	 *
	 * @since 20.0.0
	 * @return array
	 */
	public static function get_facts() {
		$key = self::memo_key( 'facts_' . get_current_user_id() );
		if ( isset( self::$memo[ $key ] ) ) {
			return self::$memo[ $key ];
		}

		$site = self::get_site_facts();
		$facts = array(
			// Site-wide, exact.
			'recipe' => $site['recipes'] > 0,
			'anyInPost' => $site['inPost'] > 0,
			'anyPublished' => $site['published'] > 0,
			'lookChosen' => self::look_chosen(),
			// What this person can act on.
			'notInPost' => false,
			'notInPostCount' => 0,
			'inPost' => false,
			'draft' => false,
			'published' => false,
		);

		if ( $site['notInPost'] ) {
			$facts['notInPostCount'] = self::count_editable_not_in_post();
			foreach ( self::candidates( 'none', true ) as $row ) {
				$facts['notInPost'] = array(
					'id' => (int) $row['recipe_id'],
					'name' => $row['recipe_name'],
				);
				break;
			}
		}
		if ( $site['inPost'] ) {
			foreach ( self::candidates( 'any', false ) as $row ) {
				$post = self::project_post( $row );
				if ( $post ) {
					$facts['inPost'] = $post;
					break;
				}
			}
			// A post that is not published yet, which this person can open: draft, pending,
			// scheduled or private, named as such.
			foreach ( self::candidates( 'unpublished', false ) as $row ) {
				$post = self::project_post( $row );
				if ( $post && $post['editUrl'] ) {
					$facts['draft'] = $post;
					break;
				}
			}
		}
		if ( $site['published'] ) {
			foreach ( self::candidates( 'published', false ) as $row ) {
				$post = self::project_post( $row );
				if ( $post ) {
					$post['url'] = get_permalink( $post['id'] );
					$post['testUrl'] = 'https://search.google.com/test/rich-results?url=' . rawurlencode( $post['url'] );
					$facts['published'] = $post;
					break;
				}
			}
		}

		self::$memo[ $key ] = $facts;
		return $facts;
	}

	/**
	 * Newest recipes with the post they are in, for finding one this person can act on.
	 *
	 * @since 20.0.0
	 * @param string $parent   'none' (not in a post), 'any', 'published' or 'unpublished'.
	 * @param bool   $editable Only recipes this person can edit.
	 * @return array List of { recipe_id, recipe_name, post_id, post_title, post_status }.
	 */
	private static function candidates( $parent, $editable ) {
		global $wpdb;

		$where = '';
		if ( 'none' === $parent ) {
			$where = 'AND p.ID IS NULL';
		} elseif ( 'any' === $parent ) {
			$where = 'AND p.ID IS NOT NULL';
		} elseif ( 'published' === $parent ) {
			$where = "AND p.post_status = 'publish'";
		} elseif ( 'unpublished' === $parent ) {
			$where = "AND p.ID IS NOT NULL AND p.post_status <> 'publish'";
		}
		// Someone who cannot edit other people's posts can only act on their own recipes.
		$author = $editable && ! current_user_can( 'edit_others_posts' ) ? $wpdb->prepare( 'AND r.post_author = %d', get_current_user_id() ) : '';

		$rows = $wpdb->get_results( $wpdb->prepare(
			"SELECT r.ID AS recipe_id, r.post_title AS recipe_name, p.ID AS post_id, p.post_title AS post_title, p.post_status AS post_status
			FROM {$wpdb->posts} r
			LEFT JOIN {$wpdb->postmeta} m ON m.post_id = r.ID AND m.meta_key = 'wprm_parent_post_id'
			LEFT JOIN {$wpdb->posts} p ON p.ID = CAST( m.meta_value AS UNSIGNED ) AND p.post_status NOT IN ( 'trash', 'auto-draft', 'inherit' )
			WHERE r.post_type = %s AND r.post_status NOT IN ( 'trash', 'auto-draft', 'inherit' ) {$where} {$author}
			ORDER BY r.post_date DESC, r.ID DESC
			LIMIT %d",
			WPRM_POST_TYPE,
			self::CANDIDATES
		), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Fixed clauses and a prepared one.

		$result = array();
		foreach ( $rows as $row ) {
			$recipe_id = (int) $row['recipe_id'];
			if ( ! current_user_can( $editable ? 'edit_post' : 'read_post', $recipe_id ) ) {
				continue;
			}
			$result[] = $row;
		}
		return $result;
	}

	/**
	 * How many recipes this person can edit are not in a post: exact for someone who can edit every
	 * recipe or only their own, which is how WordPress' roles work.
	 *
	 * @since 20.0.0
	 * @return int
	 */
	private static function count_editable_not_in_post() {
		global $wpdb;
		if ( ! current_user_can( 'edit_posts' ) ) {
			return 0;
		}
		$author = current_user_can( 'edit_others_posts' ) ? '' : $wpdb->prepare( 'AND r.post_author = %d', get_current_user_id() );
		return (int) $wpdb->get_var( $wpdb->prepare(
			"SELECT COUNT( DISTINCT r.ID )
			FROM {$wpdb->posts} r
			LEFT JOIN {$wpdb->postmeta} m ON m.post_id = r.ID AND m.meta_key = 'wprm_parent_post_id'
			LEFT JOIN {$wpdb->posts} p ON p.ID = CAST( m.meta_value AS UNSIGNED ) AND p.post_status NOT IN ( 'trash', 'auto-draft', 'inherit' )
			WHERE r.post_type = %s AND r.post_status NOT IN ( 'trash', 'auto-draft', 'inherit' ) AND p.ID IS NULL {$author}",
			WPRM_POST_TYPE
		) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Prepared clause.
	}

	/**
	 * A recipe's post as Home shows it, or false when this person may not read the post: then
	 * nothing about it is sent, not even its id or status.
	 *
	 * @since 20.0.0
	 * @param array $row Row of candidates().
	 * @return array|false { id, recipeId, title, status, editUrl }.
	 */
	private static function project_post( $row ) {
		$post_id = (int) $row['post_id'];
		if ( ! $post_id || ! current_user_can( 'read_post', $post_id ) ) {
			return false;
		}
		return array(
			'id' => $post_id,
			'recipeId' => (int) $row['recipe_id'],
			'title' => html_entity_decode( $row['post_title'], ENT_QUOTES, 'UTF-8' ),
			'status' => $row['post_status'],
			'editUrl' => current_user_can( 'edit_post', $post_id ) ? get_edit_post_link( $post_id, 'raw' ) : '',
		);
	}

	/**
	 * Whether someone chose the look: "Use this look" was clicked (also without a change), the
	 * recipe card template is stored as a choice, or a site style is set (what the Template
	 * Editor writes).
	 *
	 * @since 20.0.0
	 * @return bool
	 */
	public static function look_chosen() {
		if ( WPRM_Onboarding_Look::was_chosen() ) {
			return true;
		}
		$stored = get_option( 'wprm_settings', array() );
		if ( is_array( $stored ) && array_key_exists( 'default_recipe_template_modern', $stored ) ) {
			return true;
		}
		return (bool) WPRM_Template_Site_Styles::get();
	}

	/*
	 * ---------------------------------------------------------------------------------------
	 * Worth doing next.
	 * ---------------------------------------------------------------------------------------
	 */

	/**
	 * The one suggestion worth doing next, by a fixed priority, skipping the ones this person put
	 * off. Add-ons add candidates with the filter wprm_onboarding_suggestions.
	 *
	 * @since 20.0.0
	 * @param bool|null $batch Select a batch, a regular suggestion or either.
	 * @return array|null { id, ... }.
	 */
	public static function get_next( $batch = null ) {
		$state = WPRM_Onboarding::get_user_state();
		$snoozed = isset( $state['snoozed'] ) ? $state['snoozed'] : array();
		$now = time();

		foreach ( self::get_suggestions() as $suggestion ) {
			$is_batch = ! empty( $suggestion['ids'] ) && 0 === strpos( $suggestion['id'], 'checks-' );
			if ( null !== $batch && $batch !== $is_batch ) {
				continue;
			}
			if ( isset( $snoozed[ $suggestion['id'] ] ) && $snoozed[ $suggestion['id'] ] > $now ) {
				continue;
			}
			return $suggestion;
		}
		return null;
	}

	/**
	 * Every suggestion that applies now, in priority order.
	 *
	 * @since 20.0.0
	 * @return array
	 */
	public static function get_suggestions() {
		$key = self::memo_key( 'suggestions_' . get_current_user_id() );
		if ( isset( self::$memo[ $key ] ) ) {
			return self::$memo[ $key ];
		}

		$suggestions = array();
		$facts = self::get_facts();

		// 1. A recipe readers and Google cannot see.
		if ( $facts['notInPost'] && WPRM_Onboarding::can( 'create_posts' ) ) {
			$suggestions[] = array(
				'id' => 'not-in-post',
				'priority' => 10,
				'recipe' => $facts['notInPost'],
				'count' => $facts['notInPostCount'],
			);
		}

		// 2. A published recipe without something Google requires.
		$can_manage = current_user_can( WPRM_Settings::get( 'features_manage_access' ) );
		$checks = $can_manage ? WPRM_Recipe_Checks::suggestion() : null;
		$missing = ! $can_manage && WPRM_Modal_Checks::get()['google'] ? self::published_recipe_missing_required() : false;
		if ( $checks ) {
			$suggestions[] = $checks;
		} elseif ( $missing ) {
			$suggestions[] = array(
				'id' => 'google-required',
				'priority' => 20,
				'recipe' => $missing,
			);
		}

		// Only the people who can see the full Site check on Help get its suggestion.
		if ( current_user_can( 'manage_options' ) && WPRM_Onboarding::has_full_help() ) {
			$health = self::health_suggestion();
			if ( $health ) {
				$suggestions[] = $health;
			}
		}

		// 3. Licence of a paid plan not active. While the licence card is at the top of Home, it
		// is not said twice.
		$licence = self::inactive_licence();
		$state = WPRM_Onboarding::get_user_state();
		$licence_card = self::inactive_licence_product() && ! isset( $state['dismissed']['licence'] );
		if ( $licence && current_user_can( 'manage_options' ) && ! $licence_card ) {
			$suggestions[] = array(
				'id' => 'licence',
				'priority' => 40,
				'product' => $licence,
				'url' => admin_url( 'admin.php?page=wprm_settings#license-key' ),
			);
		}

		// 4. Nobody chose the look yet, while there is a recipe in a post.
		if ( WPRM_Onboarding::is_new_site() && $facts['anyInPost'] && $facts['inPost'] && ! $facts['lookChosen'] && WPRM_Onboarding::can( 'change_look' ) ) {
			$suggestions[] = array(
				'id' => 'look',
				'priority' => 50,
				'post' => $facts['inPost'],
			);
		}

		/**
		 * Filter the suggestions of "Worth doing next" (stage 2 adds another recipe plugin still active).
		 *
		 * @since 20.0.0
		 * @param array $suggestions List of { id, priority, ... }.
		 * @param array $facts       What the site has (get_facts()).
		 */
		$suggestions = apply_filters( 'wprm_onboarding_suggestions', $suggestions, $facts );
		usort( $suggestions, function( $a, $b ) {
			return intval( $a['priority'] ) - intval( $b['priority'] );
		} );
		self::$memo[ $key ] = $suggestions;
		return $suggestions;
	}

	/**
	 * Use the last completed run. The report's urgency measures its age, not its findings.
	 *
	 * @since 20.0.0
	 * @return array|null
	 */
	private static function health_suggestion() {
		$report = get_option( 'wprm_health_check' );
		$finding = WPRM_Onboarding_Help::health_finding( $report );
		if ( ! $finding ) {
			return null;
		}

		$titles = array(
			'compatibility' => __( 'A plugin conflict may affect recipe saving', 'wp-recipe-maker' ),
			'missing_thumbnails' => __( 'Some recipe thumbnails were missing', 'wp-recipe-maker' ),
			'seo_types' => __( 'Some recipes were missing required Google details', 'wp-recipe-maker' ),
		);

		return array(
			'id' => 'health-check',
			'priority' => 'compatibility' === $finding ? 4 : 8,
			'title' => $titles[ $finding ],
			/* translators: %s: date of the most recent Health Check. */
			'text' => sprintf( __( 'Health Check found this on %s. Review the results or run the check again.', 'wp-recipe-maker' ), wp_date( get_option( 'date_format' ), (int) $report['date'] ) ),
			'button' => __( 'Review Health Check', 'wp-recipe-maker' ),
			'url' => admin_url( 'admin.php?page=wprm_faq#wprm-health-check' ),
		);
	}

	/**
	 * The newest published recipe without a field Google requires.
	 *
	 * @since 20.0.0
	 * @return array|false { id, name, missing: list of field names }.
	 */
	public static function published_recipe_missing_required() {
		if ( ! self::get_site_facts()['published'] ) {
			return false;
		}
		// Only recipes in a published post, which this person can edit, the newest 20 of them.
		$checked = 0;
		foreach ( self::candidates( 'published', true ) as $row ) {
			if ( ++$checked > 20 ) {
				break;
			}
			$recipe = WPRM_Recipe_Manager::get_recipe( (int) $row['recipe_id'] );
			if ( ! $recipe ) {
				continue;
			}
			$issues = self::google_issues( $recipe );
			if ( $issues['required'] ) {
				return array(
					'id' => $recipe->id(),
					'name' => $recipe->name(),
					'missing' => $issues['required'],
				);
			}
		}
		return false;
	}

	/**
	 * The paid plan whose licence is not active, if any.
	 *
	 * @since 20.0.0
	 * @return string|false Product name.
	 */
	public static function inactive_licence() {
		if ( ! class_exists( 'WPRMP_License' ) || ! method_exists( 'WPRMP_License', 'get_products' ) ) {
			return false;
		}
		foreach ( WPRMP_License::get_products() as $id => $product ) {
			if ( 'valid' !== WPRMP_License::get_license_status( $id ) ) {
				return isset( $product['name'] ) ? $product['name'] : $id;
			}
		}
		return false;
	}

	/*
	 * ---------------------------------------------------------------------------------------
	 * Your recipes.
	 * ---------------------------------------------------------------------------------------
	 */

	/** Only expose connection status. Opening Home never contacts Kitchen. */
	private static function kitchen() {
		$origin = WPRM_Kitchen_Client::get_origin();
		if ( is_wp_error( $origin ) || ! $origin ) {
			return null;
		}
		return array(
			'url' => $origin,
			'connected' => '' !== WPRM_Api_App_Kitchen::get_connection_id(),
			'manage' => admin_url( 'admin.php?page=wprm_kitchen' ),
		);
	}

	/**
	 * Select by the containing post's status and publication date before limiting.
	 * A recipe saved in a draft post usually has its own status of publish.
	 */
	private static function recipe_ids_for_view( $view, $author, $limit ) {
		global $wpdb;
		$owner = $author ? $wpdb->prepare( ' AND r.post_author = %d', $author ) : '';
		if ( 'drafts' === $view ) {
			$condition = "p.post_status IN ('draft','pending') OR (COALESCE(m.meta_value, 0) = 0 AND r.post_status IN ('draft','pending'))";
			$order = 'r.post_modified';
		} else {
			$condition = "p.post_status = 'publish'";
			if ( 'public' === WPRM_Settings::get( 'post_type_structure' ) ) {
				$condition .= ' OR COALESCE(m.meta_value, 0) = 0';
			}
			$condition = "r.post_status = 'publish' AND ($condition)";
			$order = 'COALESCE(p.post_date, r.post_date)';
		}
		return $wpdb->get_col( $wpdb->prepare(
			"SELECT r.ID FROM {$wpdb->posts} r
			LEFT JOIN {$wpdb->postmeta} m ON m.post_id = r.ID AND m.meta_key = 'wprm_parent_post_id'
			LEFT JOIN {$wpdb->posts} p ON p.ID = CAST(m.meta_value AS UNSIGNED)
			WHERE r.post_type = %s AND r.post_status IN ('publish','draft','pending','future','private')
			$owner AND ($condition) ORDER BY $order DESC, r.ID DESC LIMIT %d",
			WPRM_POST_TYPE, $limit
		) );
	}

	/**
	 * The latest recipes with the post they are in and what Google is missing.
	 *
	 * @since 20.0.0
	 * @param int  $limit    Number of recipes.
	 * @param bool $own_only Only this person's own recipes (the short Home for writers), also for
	 *                       someone who may edit other people's.
	 * @param string $view   edited, drafts or published.
	 * @return array List of { id, name, image, viewUrl, postId, postTitle, postStatus, postEditUrl, required, recommended }.
	 */
	public static function get_recipes( $limit = self::RECIPES, $own_only = false, $view = 'edited' ) {
		$recipes = array();
		$args = array(
			'post_type' => WPRM_POST_TYPE,
			'post_status' => array( 'publish', 'draft', 'pending', 'future', 'private' ),
			'orderby' => array(
				'modified' => 'DESC',
				'ID' => 'DESC',
			),
			// A few more than shown, for the ones this person may not read.
			'posts_per_page' => $limit * 4,
			'suppress_filters' => true,
			'lang' => '',
			'no_found_rows' => true,
		);
		// Someone who cannot edit other people's posts sees their own recipes here.
		if ( $own_only || ! current_user_can( 'edit_others_posts' ) ) {
			$args['author'] = get_current_user_id();
		}
		if ( 'edited' !== $view ) {
			$args['post__in'] = self::recipe_ids_for_view( $view, $args['author'] ?? 0, $args['posts_per_page'] );
			if ( ! $args['post__in'] ) {
				return array();
			}
			$args['orderby'] = 'post__in';
		}
		$query = new WP_Query( $args );

		foreach ( $query->posts as $post ) {
			if ( count( $recipes ) >= $limit ) {
				break;
			}
			if ( ! current_user_can( 'read_post', $post->ID ) ) {
				continue;
			}
			$recipe = WPRM_Recipe_Manager::get_recipe( $post );
			if ( ! $recipe ) {
				continue;
			}
			$parent_id = (int) $recipe->parent_post_id();
			$parent = $parent_id ? get_post( $parent_id ) : null;
			if ( $parent && in_array( $parent->post_status, array( 'trash', 'auto-draft', 'inherit' ), true ) ) {
				$parent = null;
			}
			$can_read_parent = $parent && current_user_can( 'read_post', $parent->ID );

			if ( 'edited' !== $view && $parent_id && ! $can_read_parent ) {
				continue;
			}
			// With parent priority, even get_permalink( $post ) redirects to the parent.
			$view_url = '';
			$own_link = ! $parent_id || 'recipe' === WPRM_Settings::get( 'post_type_permalink_priority' );
			if ( $own_link && 'public' === WPRM_Settings::get( 'post_type_structure' ) && is_post_publicly_viewable( $post ) ) {
				$view_url = get_permalink( $post );
			} elseif ( $can_read_parent && is_post_publicly_viewable( $parent ) ) {
				$view_url = get_permalink( $parent );
			}

			if ( 'published' === $view && ! $view_url ) {
				continue;
			}
			$issues = self::google_issues( $recipe );
			$recipes[] = array(
				'id' => $recipe->id(),
				'name' => $recipe->name(),
				'image' => $recipe->image_url( 'thumbnail' ),
				'viewUrl' => esc_url_raw( $view_url ),
				'type' => $recipe->type(),
				// A post this person may not read is only "in a post": no id, title or status.
				'inPost' => (bool) $parent,
				'postId' => $can_read_parent ? $parent->ID : 0,
				'postTitle' => $can_read_parent ? html_entity_decode( get_the_title( $parent ), ENT_QUOTES, 'UTF-8' ) : '',
				'postStatus' => $can_read_parent ? $parent->post_status : '',
				'postEditUrl' => $can_read_parent && current_user_can( 'edit_post', $parent->ID ) ? get_edit_post_link( $parent->ID, 'raw' ) : '',
				'canEdit' => current_user_can( 'edit_post', $recipe->id() ),
				'required' => $issues['required'],
				'recommended' => $issues['recommended'],
			);
		}
		return $recipes;
	}

	/**
	 * What Google requires and recommends that the recipe does not have (the editor's checks).
	 *
	 * @since 20.0.0
	 * @param WPRM_Recipe|WPRM_Recipe_Shell $recipe Recipe.
	 * @return array { required: list of names, recommended: list of names }.
	 */
	public static function google_issues( $recipe ) {
		$result = array(
			'required' => array(),
			'recommended' => array(),
		);
		if ( 'other' === $recipe->type() ) {
			return $result;
		}
		// What is missing, in words for a sentence. Checks that are not about a field (the post,
		// ratings) are shown elsewhere on Home.
		$names = array(
			'name' => __( 'name', 'wp-recipe-maker' ),
			'image' => __( 'photo', 'wp-recipe-maker' ),
			'image_size' => __( 'a larger photo', 'wp-recipe-maker' ),
			'summary' => __( 'summary', 'wp-recipe-maker' ),
			'servings' => __( 'servings', 'wp-recipe-maker' ),
			'times' => __( 'times', 'wp-recipe-maker' ),
			'ingredients' => __( 'ingredients', 'wp-recipe-maker' ),
			'instructions' => __( 'instructions', 'wp-recipe-maker' ),
			'course' => __( 'course', 'wp-recipe-maker' ),
			'cuisine' => __( 'cuisine', 'wp-recipe-maker' ),
			'keyword' => __( 'keywords', 'wp-recipe-maker' ),
			'calories' => __( 'calories', 'wp-recipe-maker' ),
			'cost' => __( 'estimated cost', 'wp-recipe-maker' ),
			'equipment' => __( 'equipment', 'wp-recipe-maker' ),
			'video_name' => __( 'video name', 'wp-recipe-maker' ),
			'video_image' => __( 'video image', 'wp-recipe-maker' ),
			'video_upload_date' => __( 'video upload date', 'wp-recipe-maker' ),
			'video_description' => __( 'video description', 'wp-recipe-maker' ),
		);
		$check = WPRM_SEO_Checker::check_recipe( $recipe, array( 'context' => 'editor' ) );
		foreach ( isset( $check['issues'] ) ? $check['issues'] : array() as $issue ) {
			$level = isset( $issue['level'] ) ? $issue['level'] : '';
			$id = isset( $issue['id'] ) ? $issue['id'] : '';
			if ( ! isset( $names[ $id ] ) ) {
				continue;
			}
			$name = $names[ $id ];
			if ( 'required' === $level ) {
				$result['required'][] = $name;
			} elseif ( 'recommended' === $level ) {
				$result['recommended'][] = $name;
			}
		}
		return $result;
	}

	/*
	 * ---------------------------------------------------------------------------------------
	 * The closing screen.
	 * ---------------------------------------------------------------------------------------
	 */

	/**
	 * What the closing screen shows about a recipe and its post (mockup c4c).
	 *
	 * @since 20.0.0
	 * @param int $recipe_id Recipe.
	 * @return array|WP_Error
	 */
	public static function get_done( $recipe_id ) {
		$recipe = WPRM_Recipe_Manager::get_recipe( $recipe_id );
		if ( ! $recipe || ! current_user_can( 'read_post', $recipe->id() ) ) {
			return new WP_Error( 'wprm_onboarding_recipe', __( 'This recipe cannot be found.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
		}
		$parent_id = (int) $recipe->parent_post_id();
		$parent = $parent_id ? get_post( $parent_id ) : null;
		$issues = self::google_issues( $recipe );
		$nutrition = $recipe->nutrition();
		$calories = isset( $nutrition['calories'] ) && $nutrition['calories'] ? $nutrition['calories'] : '';
		$total = (int) $recipe->total_time();
		if ( ! $total ) {
			$total = (int) $recipe->prep_time() + (int) $recipe->cook_time() + (int) $recipe->custom_time();
		}

		$post = null;
		if ( $parent && current_user_can( 'edit_post', $parent->ID ) ) {
			$post = array(
				'id' => $parent->ID,
				'title' => get_the_title( $parent ),
				'status' => $parent->post_status,
				'editUrl' => get_edit_post_link( $parent->ID, 'raw' ),
				'viewUrl' => 'publish' === $parent->post_status ? get_permalink( $parent ) : get_preview_post_link( $parent ),
				'slug' => $parent->post_name ? $parent->post_name : sanitize_title( get_the_title( $parent ) ),
			);
		}

		return array(
			'recipe' => array(
				'id' => $recipe->id(),
				'name' => $recipe->name(),
				'summary' => wp_strip_all_tags( $recipe->summary() ),
				'image' => $recipe->image_url( 'medium' ),
				'totalTime' => $total,
				'calories' => $calories,
				'type' => $recipe->type(),
				'editUrl' => admin_url( 'admin.php?page=wprm_manage' ),
			),
			'post' => $post,
			'required' => $issues['required'],
			'recommended' => $issues['recommended'],
			'ratings' => WPRM_SEO_Checker::ratings_enabled(),
		);
	}
}

WPRM_Onboarding_Home::init();
