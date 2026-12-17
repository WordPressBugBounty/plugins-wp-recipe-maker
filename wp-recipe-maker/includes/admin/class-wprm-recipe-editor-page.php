<?php
/**
 * The recipe editor on a page of its own, for editing from the front end.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin
 */

/**
 * The recipe editor on a page of its own, for editing from the front end.
 *
 * The admin bar (WPRM_Admin_Bar::get_edit_recipe_url) shows this page in an iframe over the
 * front end (assets/js/editor-frame.js), so the editor gets wp-admin's styles and scripts
 * instead of the theme's. Without that script, or where the page can't be framed, the admin
 * bar link opens it like any other page, and closing the editor goes back to where it was
 * opened from.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Recipe_Editor_Page {

	/**
	 * Slug of the page.
	 *
	 * @since 20.0.0
	 */
	const PAGE = 'wprm_recipe_editor';

	/**
	 * The recipe and return URL of this request, once checked.
	 *
	 * @since 20.0.0
	 * @var   array|false
	 */
	private static $request = false;

	/**
	 * Register actions and filters.
	 *
	 * @since 20.0.0
	 */
	public static function init() {
		add_action( 'admin_menu', array( __CLASS__, 'add_page' ) );
	}

	/**
	 * Register the page, without a menu item.
	 *
	 * @since 20.0.0
	 */
	public static function add_page() {
		// Who may edit which recipe is checked when the page loads.
		$hook = add_submenu_page( '', __( 'Edit Recipe', 'wp-recipe-maker' ), '', 'read', self::PAGE, '__return_null' );

		if ( $hook ) {
			// Before wp-admin prints its header, menu and notices: the page prints all of it itself.
			add_action( 'load-' . $hook, array( __CLASS__, 'render' ) );
		}
	}

	/**
	 * Print the page and stop.
	 *
	 * @since 20.0.0
	 */
	public static function render() {
		// phpcs:disable WordPress.Security.NonceVerification.Recommended -- Only opens the editor; saving checks its own nonce.
		$recipe_id = isset( $_GET['recipe_id'] ) && is_scalar( $_GET['recipe_id'] ) ? absint( $_GET['recipe_id'] ) : 0;
		$return_url = isset( $_GET['return'] ) && is_string( $_GET['return'] ) ? esc_url_raw( wp_unslash( $_GET['return'] ) ) : '';
		// phpcs:enable WordPress.Security.NonceVerification.Recommended

		if ( ! $recipe_id || WPRM_POST_TYPE !== get_post_type( $recipe_id ) || ! current_user_can( 'edit_post', $recipe_id ) ) {
			wp_die( esc_html__( 'Sorry, you are not allowed to edit this recipe.', 'wp-recipe-maker' ), '', array( 'response' => 403 ) );
		}

		// Only back to this site.
		$return_url = $return_url ? wp_validate_redirect( $return_url, '' ) : '';
		if ( ! $return_url ) {
			$recipe = WPRM_Recipe_Manager::get_recipe( $recipe_id );
			$return_url = $recipe && $recipe->parent_url() ? $recipe->parent_url() : admin_url();
		}

		self::$request = array(
			'recipe_id' => $recipe_id,
			'return_url' => $return_url,
		);

		add_filter( 'wprm_admin_modal_localize', array( __CLASS__, 'localize' ) );
		add_filter( 'admin_body_class', array( __CLASS__, 'body_class' ) );
		add_action( 'admin_head', array( __CLASS__, 'head' ) );

		// The modal goes in the page itself: iframe_footer() hides what admin_footer prints.
		remove_action( 'admin_footer', array( 'WPRM_Modal', 'add_modal_content' ) );

		iframe_header( __( 'Edit Recipe', 'wp-recipe-maker' ) );
		WPRM_Modal::add_modal_content();
		iframe_footer();
		exit;
	}

	/**
	 * What the editor needs to open the recipe and to close (assets/js/admin-modal/frame.js).
	 *
	 * @since 20.0.0
	 * @param array $data Data for wprm_admin_modal.
	 * @return array
	 */
	public static function localize( $data ) {
		if ( self::$request ) {
			$data['frame'] = self::$request;
		}

		return $data;
	}

	/**
	 * Body class of the page.
	 *
	 * @since 20.0.0
	 * @param string $classes Admin body classes.
	 * @return string
	 */
	public static function body_class( $classes ) {
		return $classes . ' wprm-recipe-editor-page';
	}

	/**
	 * Styles and settings in the head of the page.
	 *
	 * @since 20.0.0
	 */
	public static function head() {
		?>
<script>
if ( window.top !== window ) { document.documentElement.className += ' wprm-recipe-editor-framed'; }
</script>
<style>
/* In a frame, the page it opened over shows through the editor's overlay. */
html.wprm-recipe-editor-framed,
html.wprm-recipe-editor-framed body.wprm-recipe-editor-page {
	background: transparent;
	color-scheme: normal;
}
body.wprm-recipe-editor-page {
	height: auto;
	min-height: 100%;
}
</style>
		<?php
	}
}

WPRM_Recipe_Editor_Page::init();
