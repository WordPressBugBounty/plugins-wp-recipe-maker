<?php
/**
 * Show Addons page in the backend menu.
 *
 * @link       https://bootstrapped.ventures
 * @since      1.5.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin
 */

/**
 * Show Addons page in the backend menu.
 *
 * @since      1.5.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Admin_Menu_Addons {

	/**
	 * Register actions and filters.
	 *
	 * @since    1.5.0
	 */
	public static function init() {
		add_action( 'admin_menu', array( __CLASS__, 'add_submenu_page' ), 99 );
	}

	/**
	 * Add the upgrade submenu to the WPRM menu.
	 *
	 * @since    1.5.0
	 */
	public static function add_submenu_page() {
		add_submenu_page( 'wprecipemaker', __( 'Upgrade WPRM', 'wp-recipe-maker' ), __( 'Upgrade WPRM', 'wp-recipe-maker' ), 'manage_options', 'wprm_addons', array( __CLASS__, 'page_template' ) );
	}

	/**
	 * Get the template for this submenu.
	 *
	 * @since    1.5.0
	 */
	public static function page_template() {
		$plans = array(
			'free' => __( 'Free', 'wp-recipe-maker' ),
			'premium' => __( 'Premium', 'wp-recipe-maker' ),
			'pro' => __( 'Pro', 'wp-recipe-maker' ),
			'elite' => __( 'Elite', 'wp-recipe-maker' ),
		);
		$current = 'free';
		$upgrades = array();
		$included = array();
		$features = self::features();

		foreach ( array_keys( $plans ) as $plan ) {
			$rows = wp_list_filter( $features, array( 'plan' => $plan ) );
			if ( 'free' === $plan || WPRM_Addons::is_active( $plan ) ) {
				$current = $plan;
				$included = array_merge( wp_list_pluck( $rows, 'name' ), $included );
			} else {
				$upgrades[ $plan ] = $rows;
			}
		}

		require_once( WPRM_DIR . 'templates/admin/menu/addons.php' );
	}

	/**
	 * Use Home's descriptions without running its per-site usage queries. Add a few
	 * bundle highlights that don't have a setup or usage state on Home.
	 *
	 * @since 20.0.0
	 * @return array Features indexed by ID.
	 */
	private static function features() {
		$features = array();
		foreach ( WPRM_Onboarding_Features::get() as $feature ) {
			if ( is_array( $feature ) && ! empty( $feature['id'] ) && ! empty( $feature['name'] ) ) {
				$features[ $feature['id'] ] = $feature;
			}
		}

		// Home describes these as ratings in comments. The included list only shows names.
		if ( isset( $features['ratings'] ) ) {
			$features['ratings']['name'] = __( 'Comment ratings', 'wp-recipe-maker' );
		}

		return $features + array(
			'user-ratings' => array(
				'plan' => 'premium',
				'name' => __( 'User ratings', 'wp-recipe-maker' ),
				'description' => __( 'Readers can rate a recipe directly on the card.', 'wp-recipe-maker' ),
			),
			'kitchen-timer' => array(
				'plan' => 'premium',
				'name' => __( 'Kitchen timer', 'wp-recipe-maker' ),
				'description' => __( 'Readers can start a timer from a recipe step.', 'wp-recipe-maker' ),
			),
			'custom-recipe-fields' => array(
				'plan' => 'pro',
				'name' => __( 'Custom recipe fields', 'wp-recipe-maker' ),
				'description' => __( 'Add your own details, like a wine pairing.', 'wp-recipe-maker' ),
			),
			'saved-recipe-collection' => array(
				'plan' => 'elite',
				'name' => __( 'Meal plans', 'wp-recipe-maker' ),
				'description' => __( 'Publish a weekly menu that readers can save.', 'wp-recipe-maker' ),
			),
			'recipe-submission' => array(
				'plan' => 'elite',
				'name' => __( 'Recipe submissions', 'wp-recipe-maker' ),
				'description' => __( 'Collect recipes through a form on your site.', 'wp-recipe-maker' ),
			),
			'ecommerce-products' => array(
				'plan' => 'elite',
				'name' => __( 'WooCommerce products', 'wp-recipe-maker' ),
				'description' => __( 'Link ingredients and equipment to your own shop.', 'wp-recipe-maker' ),
			),
		);
	}
}

WPRM_Admin_Menu_Addons::init();
