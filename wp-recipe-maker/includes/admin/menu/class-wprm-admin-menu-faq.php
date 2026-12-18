<?php
/**
 * Show a FAQ in the backend menu.
 *
 * @link       https://bootstrapped.ventures
 * @since      1.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin
 */

/**
 * Show a FAQ in the backend menu.
 *
 * @since      1.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Admin_Menu_Faq {

	/**
	 * Hidden address of the guide for the authors on this site (admin.php?page=wprm_authors_guide),
	 * for anyone who may create recipes. It leads to the guide inside Help (#/authors) for people
	 * who can open Help; for others (a Contributor, or any writer on a site that had WP Recipe
	 * Maker before 20.0.0) it shows the guide on its own, as before Help had it.
	 *
	 * @since 20.0.0
	 */
	const AUTHORS_PAGE = 'wprm_authors_guide';

	/**
	 * Hook name of the authors guide page.
	 *
	 * @since 20.0.0
	 * @var string
	 */
	private static $authors_hook = '';

	/**
	 * Register actions and filters.
	 *
	 * @since    1.0.0
	 */
	public static function init() {
		add_action( 'admin_head-wp-recipe-maker_page_wprm_faq', array( __CLASS__, 'add_support_widget' ) );
		add_action( 'admin_menu', array( __CLASS__, 'add_submenu_page' ), 22 );

		// The onboarding wizard and its redirect to this page are gone in 20.0.0: new sites start on Home.
		add_action( 'admin_enqueue_scripts', array( __CLASS__, 'enqueue' ) );
	}

	/**
	 * Add our support widget to the page.
	 *
	 * @since    1.0.0
	 */
	public static function add_support_widget() {
		// Support is for the people who use all of Help, not the short Help for writers.
		if ( WPRM_Onboarding::has_full_help() ) {
			require_once( WPRM_DIR . 'templates/admin/menu/support-widget.php' );
		}
	}

	/**
	 * Add the Help submenu ("FAQ & Support" before 20.0.0, same slug) to the WPRM menu.
	 *
	 * @since    1.0.0
	 */
	public static function add_submenu_page() {
		// Writers (WPRM_Onboarding::is_writer()) without the access setting get Help's short form.
		add_submenu_page( 'wprecipemaker', __( 'Help', 'wp-recipe-maker' ), __( 'Help', 'wp-recipe-maker' ), WPRM_Onboarding::menu_capability( 'features_faq_access' ), 'wprm_faq', array( __CLASS__, 'page_template' ) );
		self::$authors_hook = (string) add_submenu_page( '', __( 'Writing recipes on this site', 'wp-recipe-maker' ), '', self::authors_guide_capability(), self::AUTHORS_PAGE, array( __CLASS__, 'page_template' ) );
		if ( self::$authors_hook ) {
			add_action( 'load-' . self::$authors_hook, array( __CLASS__, 'redirect_authors_guide' ) );
		}
	}

	/**
	 * The guide's own address leads to the guide inside Help, for people who can open Help.
	 * Others stay on this page, which shows the guide on its own.
	 *
	 * @since 20.0.0
	 */
	public static function redirect_authors_guide() {
		if ( WPRM_Onboarding::can_open_help() ) {
			wp_safe_redirect( self::authors_guide_url() );
			exit;
		}
	}

	/**
	 * Where the guide for authors is: inside Help, for people who can open Help.
	 *
	 * @since 20.0.0
	 * @return string
	 */
	public static function authors_guide_url() {
		return WPRM_Onboarding::authors_guide_url();
	}

	/**
	 * The capability that opens the authors guide: creating recipes.
	 *
	 * @since 20.0.0
	 * @return string
	 */
	public static function authors_guide_capability() {
		return WPRM_Onboarding::writer_capability();
	}

	/**
	 * Get the template for this submenu.
	 *
	 * @since    1.0.0
	 */
	public static function page_template() {
		echo '<div class="wrap wprm-wrap"><div id="wprm-admin-faq">' . esc_html__( 'Loading...', 'wp-recipe-maker' ) . '</div></div>';
	}

	/**
	 * Enqueue stylesheets and scripts.
	 *
	 * @since    5.8.0
	 */
	public static function enqueue() {
		$screen = get_current_screen();

		// Only load on the Help page and the authors guide's own page (for people without Help).
		$authors = '' !== self::$authors_hook && self::$authors_hook === $screen->id;
		if ( 'wp-recipe-maker_page_wprm_faq' === $screen->id || $authors ) {
			wp_enqueue_style( 'wprm-admin-faq', WPRM_URL . 'dist/admin-faq.css', array(), WPRM_VERSION, 'all' );
			wp_enqueue_script( 'wprm-admin-faq', WPRM_URL . 'dist/admin-faq.js', array( 'wprm-admin', 'wprm-admin-modal' ), WPRM_VERSION, true );

			$current_user = wp_get_current_user();
			wp_localize_script( 'wprm-admin-faq', 'wprm_faq', array(
				'user' => array(
					'email' => $current_user->user_email,
					'website' => get_site_url(),
				),
			) );

			// What you want to do, answered for this site; the site check with the Health Check
			// for manage_options (docs/plans/archive/20.0.0-onboarding.md, stage 2 D).
			$help = WPRM_Onboarding_Help::get_data();
			if ( $authors ) {
				$help['view'] = 'authors';
			}
			wp_localize_script( 'wprm-admin-faq', 'wprm_help', $help );
		}
	}
}

WPRM_Admin_Menu_Faq::init();
