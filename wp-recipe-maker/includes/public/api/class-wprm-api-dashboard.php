<?php
/**
 * Open up dashboard in the WordPress REST API.
 *
 * @link       https://bootstrapped.ventures
 * @since      7.4.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Open up dashboard in the WordPress REST API.
 *
 * @since      7.4.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Api_Dashboard {

	/**
	 * Register actions and filters.
	 *
	 * @since    7.4.0
	 */
	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'api_register_data' ) );
	}

	/**
	 * Register data for the REST API.
	 *
	 * @since    7.4.0
	 */
	public static function api_register_data() {
		if ( function_exists( 'register_rest_field' ) ) { // Prevent issue with Jetpack.
			register_rest_route( 'wp-recipe-maker/v1', '/dashboard/recipes/(?P<view>drafts|published)', array(
				'callback' => function( $request ) {
					return rest_ensure_response( WPRM_Onboarding_Home::get_recipes(
						WPRM_Onboarding_Home::RECIPES, ! WPRM_Onboarding::can_use_home(), $request->get_url_params()['view']
					) );
				},
				'methods' => 'GET',
				'permission_callback' => array( 'WPRM_Onboarding', 'can_open_home' ),
			) );
			register_rest_route( 'wp-recipe-maker/v1', '/dashboard/activity', array(
				'callback' => array( __CLASS__, 'reader_activity' ),
				'methods' => 'POST',
				'permission_callback' => function() {
					return WPRM_Onboarding::can_use_home() && current_user_can( WPRM_Settings::get( 'features_manage_access' ) );
				},
			) );
			register_rest_route( 'wp-recipe-maker/v1', '/dashboard/analytics', array(
				'callback' => array( __CLASS__, 'api_get_analytics' ),
				'methods' => 'GET',
				'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
			));
		}
	}

	/**
	 * Required permissions for the API.
	 *
	 * @since 7.4.0
	 */
	public static function api_required_permissions() {
		return current_user_can( WPRM_Settings::get( 'features_dashboard_access' ) );
	}

	/** A visit to Overview is independent of opening the Ratings table in Manage. */
	public static function reader_activity() {
		global $wpdb;
		$data = array();
		if ( WPRM_Addons::is_active( 'elite' ) && class_exists( 'WPRMPRS_Api_Manage' )
			&& WPRM_Api_Manage_Preferences::can_open_table( 'recipe-submission' )
			&& current_user_can( 'edit_others_posts' ) && current_user_can( 'publish_posts' ) ) {
			$data['pending'] = (int) wp_count_posts( WPRM_POST_TYPE, 'readable' )->pending;
		}
		if ( ! WPRM_Manage_Seen::can_see( 'rating' ) ) {
			return rest_ensure_response( $data );
		}

		$table = WPRM_Rating_Database::get_table_name();
		$user = get_current_user_id();
		$key = $wpdb->get_blog_prefix() . 'wprm_home_last_rating';
		$after = get_user_meta( $user, $key, true );
		$newest = (int) $wpdb->get_var( "SELECT MAX(id) FROM $table" );
		if ( $wpdb->last_error ) {
			return rest_ensure_response( $data );
		}
		$data['first'] = '' === $after || (int) $after > $newest;
		$since = $data['first']
			? $wpdb->prepare( 'r.date >= %s', current_datetime()->modify( '-6 days' )->format( 'Y-m-d 00:00:00' ) )
			: $wpdb->prepare( 'r.id > %d', $after );
		$public = "FROM $table r
			JOIN {$wpdb->posts} p ON p.ID = IF(r.comment_id > 0, r.post_id, r.recipe_id)
			LEFT JOIN {$wpdb->comments} c ON c.comment_ID = r.comment_id AND c.comment_post_ID = p.ID
			WHERE r.approved = 1 AND r.rating BETWEEN 1 AND 5 AND p.post_status = 'publish' AND p.post_password = ''
			AND (r.comment_id = 0 OR c.comment_approved = '1') AND r.id <= $newest";
		$counts = $wpdb->get_row( "SELECT COUNT(*) AS ratings, SUM(r.has_comment = 1 AND r.comment_id > 0) AS reviews $public AND $since" );
		if ( $counts ) {
			$data['ratings'] = (int) $counts->ratings;
			$data['reviews'] = (int) $counts->reviews;
			if ( (string) $newest !== $after ) {
				update_user_meta( $user, $key, $newest );
			}
		}

		// The latest positive review is dated separately from the new counts.
		$review = $wpdb->get_row( "SELECT r.post_id, r.recipe_id, r.comment_id, r.rating, c.comment_content, c.comment_date
			$public AND r.rating >= 4 AND r.has_comment = 1 AND c.comment_ID IS NOT NULL
			ORDER BY r.date DESC, r.id DESC LIMIT 1" );
		if ( $review && is_post_publicly_viewable( $review->post_id ) && current_user_can( 'read_post', $review->post_id ) ) {
			$ids = WPRM_Recipe_Manager::get_recipe_ids_from_post( $review->post_id, false, true );
			$id = $review->recipe_id ?: ( 1 === count( $ids ) ? reset( $ids ) : 0 );
			$recipe = $id && 'publish' === get_post_status( $id ) && current_user_can( 'read_post', $id ) && ! get_post_field( 'post_password', $id )
				? WPRM_Recipe_Manager::get_recipe( $id ) : null;
			$text = wp_trim_words( wp_strip_all_tags( strip_shortcodes( $review->comment_content ) ), 32, '…' );
			if ( $text ) {
				$data['review'] = array(
					'text' => $text,
					'rating' => (int) $review->rating,
					'date' => mysql2date( get_option( 'date_format' ), $review->comment_date ),
					'name' => $recipe ? $recipe->name() : get_the_title( $review->post_id ),
					'image' => $recipe ? $recipe->image_url( 'thumbnail' ) : get_the_post_thumbnail_url( $review->post_id, 'thumbnail' ),
					'url' => get_comment_link( (int) $review->comment_id ),
				);
			}
		}
		return rest_ensure_response( $data );
	}

	/**
	 * Handle get analytics call to the REST API.
	 *
	 * @since 7.4.0
	 * @param WP_REST_Request $request Current request.
	 */
	public static function api_get_analytics( $request ) {
		$data = WPRM_Analytics::get_dashboard_chart_data();

		return rest_ensure_response( array(
			'data' => $data
		) );
	}
}

WPRM_Api_Dashboard::init();
