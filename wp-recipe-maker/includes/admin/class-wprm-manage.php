<?php
/**
 * Handle the recipe manage page.
 *
 * @link       https://bootstrapped.ventures
 * @since      5.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin/modal
 */

/**
 * Handle the recipe manage page.
 *
 * @since      5.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin/modal
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Manage {

	/**
	 * Register actions and filters.
	 *
	 * @since    5.0.0
	 */
	public static function init() {
		add_action( 'admin_menu', array( __CLASS__, 'add_manage_page' ) );

		add_action( 'admin_enqueue_scripts', array( __CLASS__, 'enqueue' ) );
	}

	/**
	 * Add the manage submenu to the WPRM menu.
	 *
	 * @since	5.0.0
	 */
	public static function add_manage_page() {
		add_submenu_page( 'wprecipemaker', __( 'Manage', 'wp-recipe-maker' ), __( 'Manage', 'wp-recipe-maker' ), WPRM_Settings::get( 'features_manage_access' ), 'wprm_manage', array( __CLASS__, 'page_template' ) );
	}

	/**
	 * Get the template for this submenu.
	 *
	 * @since    1.9.0
	 */
	public static function page_template() {
		// Shown until the app takes over: an empty navigation bar where the real one comes, so
		// the page doesn't jump, and a spinner where the table comes.
		echo '<div class="wrap"><div id="wprm-admin-manage">';
		echo '<div class="wprm-admin-manage-loading" role="status">';
		echo '<div class="wprm-admin-manage-loading-nav"></div>';
		echo '<div class="wprm-admin-manage-loading-content"><span class="spinner is-active"></span>' . esc_html__( 'Loading...', 'wp-recipe-maker' ) . '</div>';
		echo '</div>';
		echo '</div></div>';
	}

	/**
	 * Keep what the Manage page stored with this entry of the browser's history (where a page
	 * with a fixed filter was opened from, for its "Back to ..."). WordPress' canonical URL script
	 * (wp_admin_canonical_url(), admin_head at 10) replaces the entry's state with null on every
	 * load, so after a reload or a Back from another page it would be gone. This runs before it;
	 * the page puts it back (table/sessionState.js).
	 *
	 * @since    20.0.0
	 */
	public static function keep_history_state() {
		echo "<script>try{window.wprmManageHistoryState=window.history.state&&window.history.state.wprmManage?window.history.state.wprmManage:null;}catch(e){}</script>\n";
	}

	/**
	 * Enqueue stylesheets and scripts.
	 *
	 * @since    5.0.0
	 */
	public static function enqueue() {
		$screen = get_current_screen();

		// Only load on manage page.
		if ( 'wp-recipe-maker_page_wprm_manage' === $screen->id ) {
			add_action( 'admin_head', array( __CLASS__, 'keep_history_state' ), 0 );

			wp_enqueue_style( 'wprm-admin-manage', WPRM_URL . 'dist/admin-manage.css', array(), WPRM_VERSION, 'all' );

			wp_enqueue_script( 'wprm-admin-manage', WPRM_URL . 'dist/admin-manage.js', array( 'wprm-admin', 'wprm-admin-modal' ), WPRM_VERSION, true );

			$args = array();

			// Prevent deprecation warning.
			if ( version_compare( $GLOBALS['wp_version'], '5.9', '<' ) ) {
				$args['who'] = 'authors';
			} else {
				$args['capability'] = array( 'edit_posts' );
			}

			// Get Authors.
			$authors = get_users( $args );

			$post_statuses = get_post_statuses();
			$post_statuses['future'] = __( 'Scheduled', 'wp-recipe-maker' );

			$revisions = defined( 'WP_POST_REVISIONS' ) && ! ! WP_POST_REVISIONS;
			$count_posts = wp_count_posts( WPRM_POST_TYPE );
			$recipe_type = get_post_type_object( WPRM_POST_TYPE );

			$nav_counts = WPRM_Manage_Seen::nav_counts();

			$localize_data = apply_filters( 'wprm_admin_manage_localize', array(
				'taxonomies' => WPRM_Taxonomies::get_taxonomies(),
				'authors' => $authors,
				'post_statuses' => $post_statuses,
				'trash' => $count_posts->trash,
				// What came in since this user last opened a table (Ratings, Collected Emails),
				// and from when each count runs: 'visit', 'update' or 'start'.
				'nav_counts' => (object) $nav_counts['counts'],
				'nav_since' => (object) $nav_counts['since'],
				// 0 when the site has no trash: trashing a recipe then deletes it (wp_trash_post()).
				'trash_days' => defined( 'EMPTY_TRASH_DAYS' ) ? intval( EMPTY_TRASH_DAYS ) : 30,
				'revisions' => $revisions,
				'multilingual' => WPRM_Compatibility::multilingual(),
				// Bulk edit only offers to publish recipes or give them to someone else to who may
				// (the server checks every recipe again, WPRM_Recipe_Saver::check_status_and_author()).
				'can' => array(
					'publish' => $recipe_type && current_user_can( $recipe_type->cap->publish_posts ),
					'edit_others' => $recipe_type && current_user_can( $recipe_type->cap->edit_others_posts ),
				),
				// Pinned tables, column layouts and views of this user, and the views shared on this site.
				'preferences' => WPRM_Api_Manage_Preferences::get_response(),
				// Which ratings count in a recipe's score, for the words of its rating.
				'ratings' => array(
					'user' => WPRM_Addons::is_active( 'premium' ) && WPRM_Settings::get( 'features_user_ratings' ),
				),
				'paid_info_url' => 'https://bootstrapped.ventures/wp-recipe-maker/get-the-plugin/',
				// What the page remembers in the browser tab is kept per site and per user, so
				// another account signed in in the same tab starts fresh.
				'place' => array(
					'site' => get_current_blog_id() . '-' . substr( md5( home_url() ), 0, 8 ),
					'user' => get_current_user_id(),
				),
			) );
			wp_localize_script( 'wprm-admin-manage', 'wprm_admin_manage', $localize_data );
		}
	}
}

WPRM_Manage::init();
