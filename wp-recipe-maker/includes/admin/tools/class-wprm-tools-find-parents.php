<?php
/**
 * Responsible for handling the find parents tool.
 *
 * @link       https://bootstrapped.ventures
 * @since      5.6.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin
 */

/**
 * Responsible for handling the find parents tool.
 *
 * @since      5.6.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Tools_Find_Parents {

	/**
	 * Register actions and filters.
	 *
	 * @since	5.6.0
	 */
	public static function init() {
		add_action( 'admin_menu', array( __CLASS__, 'add_submenu_page' ), 20 );
		add_action( 'wp_ajax_wprm_finding_parents', array( __CLASS__, 'ajax_finding_parents' ) );
	}

	/**
	 * Add the tools submenu to the WPRM menu.
	 *
	 * @since	5.6.0
	 */
	public static function add_submenu_page() {
		add_submenu_page( '', __( 'Finding Parents', 'wp-recipe-maker' ), __( 'Finding Parents', 'wp-recipe-maker' ), WPRM_Settings::get( 'features_tools_access' ), 'wprm_finding_parents', array( __CLASS__, 'finding_parents' ) );
	}

	/**
	 * Get the template for the finding parents page.
	 *
	 * @since    2.1.0
	 */
	public static function finding_parents() {
		$post_types = apply_filters( 'wprm_find_parents_post_types', array( 'post', 'page' ) );

		$args = array(
			'post_type' => $post_types,
			'post_status' => array( 'publish', 'future', 'draft', 'private' ),
			'posts_per_page' => -1,
			'fields' => 'ids',
		);

		$posts = get_posts( $args );

		// Only when debugging.
		if ( WPRM_Tools_Manager::$debugging ) {
			$result = self::find_parents( $posts ); // Input var okay.
			WPRM_Debug::log( $result );
			die();
		}

		// Handle via AJAX.
		wp_localize_script( 'wprm-admin', 'wprm_tools', array(
			'action' => 'finding_parents',
			'posts' => $posts,
			'args' => array(),
		));

		require_once( WPRM_DIR . 'templates/admin/menu/tools/finding-parents.php' );
	}

	/**
	 * Find parents through AJAX.
	 *
	 * @since    2.1.0
	 */
	public static function ajax_finding_parents() {
		if ( check_ajax_referer( 'wprm', 'security', false ) ) {
			if ( current_user_can( WPRM_Settings::get( 'features_tools_access' ) ) ) {
				// Settings handles the save. Stop if the effective value changed between batches.
				$locked = WPRM_Settings::get( 'parent_post_autolock' ) ? '1' : '0';
				if ( isset( $_POST['parent_post_autolock'] ) && $locked !== $_POST['parent_post_autolock'] ) {
					wp_send_json_error( array(
						'message' => __( 'The parent locking setting has changed. Reload this page to review it before starting a new scan.', 'wp-recipe-maker' ),
						'restart' => true,
					) );
				}

				$posts = isset( $_POST['posts'] ) ? json_decode( wp_unslash( $_POST['posts'] ) ) : array(); // Input var okay.

				$posts_left = array();
				$posts_processed = array();
				$result = array();

				if ( count( $posts ) > 0 ) {
					$posts_left = $posts;
					$posts_processed = array_map( 'intval', array_splice( $posts_left, 0, 10 ) );

					$result = self::find_parents( $posts_processed );

					if ( is_wp_error( $result ) ) {
						wp_send_json_error( array(
							'redirect' => add_query_arg( array( 'sub' => 'advanced' ), admin_url( 'admin.php?page=wprm_tools' ) ),
						) );
					}
				}

				wp_send_json_success( array(
					'posts_processed' => $posts_processed,
					'posts_left' => $posts_left,
					'report' => isset( $result['report'] ) ? $result['report'] : false,
				) );
			}
		}

		wp_die();
	}

	/**
	 * Find recipes in posts to link parents.
	 *
	 * @since	2.1.0
	 * @param	array $posts IDs of posts to search.
	 * @return array Report of posts whose imported embeds could not be converted.
	 */
	public static function find_parents( $posts ) {
		$entries = array();

		foreach ( $posts as $post_id ) {
			$post = get_post( $post_id );
			if ( ! $post ) {
				$entries[] = self::conversion_warning( $post_id, 'post_missing', __( 'The post no longer exists.', 'wp-recipe-maker' ) );
				continue;
			}

			// Revision plugin copies hold unpublished changes and must not become a parent post.
			if ( WPRM_Recipe_Saver::is_revision_copy( $post ) ) {
				continue;
			}

			$content = WPRM_Shortcode::replace_imported_shortcodes( $post->post_content );

			if ( $content !== $post->post_content ) {
				// The post IDs come from the request, only save a post the current user may edit.
				if ( ! current_user_can( 'edit_post', $post_id ) ) {
					$entries[] = self::conversion_warning( $post_id, 'skipped_forbidden', __( 'The current user cannot edit this post, so its imported recipe embeds were not converted.', 'wp-recipe-maker' ) );
					continue;
				}

				$update_content = array(
					'ID' => $post_id,
					'post_content' => wp_slash( $content ),
				);
				$updated = wp_update_post( $update_content, true );

				if ( is_wp_error( $updated ) || ! $updated ) {
					$entries[] = self::conversion_warning( $post_id, 'update_failed', __( 'WordPress could not save the converted recipe embeds. Resolve the save error and rerun Find Parent Posts.', 'wp-recipe-maker' ) );
					continue;
				}

				// Read raw stored content: editor filters can make an unsaved conversion look successful.
				$saved_post = get_post( $post_id );
				if ( ! $saved_post || WPRM_Shortcode::replace_imported_shortcodes( $saved_post->post_content ) !== $saved_post->post_content ) {
					$entries[] = self::conversion_warning( $post_id, 'conversion_not_saved', __( 'Imported recipe embeds remain after saving. A plugin or save filter may have prevented the conversion. Check for plugin conflicts on staging, then rerun Find Parent Posts.', 'wp-recipe-maker' ) );
				}
			} else {
				$recipe_ids = WPRM_Recipe_Manager::get_recipe_ids_from_post( $post_id );
				$relinked_recipe_ids = array();

				foreach ( $recipe_ids as $recipe_id ) {
					$recipe = WPRM_Recipe_Manager::get_recipe( $recipe_id );

					if ( $recipe ) {
						$current_parent_post_id = $recipe->parent_post_id();
						// Respect locked parents and don't let a less visible post take over.
						if ( $current_parent_post_id !== $post_id && $post_id !== $recipe_id && WPRM_Recipe_Saver::post_can_sync_recipe( $recipe_id, $post ) ) {
							update_post_meta( $recipe_id, 'wprm_parent_post_id', $post_id );
							$relinked_recipe_ids[] = $recipe_id;
						}
					}
				}

				// Fix recipes that have this post as a parent post when they aren't actually inside anymore.
				$args = array(
					'post_type' => WPRM_POST_TYPE,
					'post_status' => 'any',
					'posts_per_page' => -1,
					'meta_query' => array(
						array(
							'key'     => 'wprm_parent_post_id',
							'compare' => '=',
							'value' => $post_id,
						),
					),
					'fields' => 'ids',
				);

				$query = new WP_Query( $args );
				
				if ( $query->have_posts() ) {
					$ids = $query->posts;

					foreach ( $ids as $id ) {
						if ( ! in_array( $id, $recipe_ids ) ) {
							delete_post_meta( $id, 'wprm_parent_post_id' );
							$relinked_recipe_ids[] = $id;
						}
					}
				}

				// The stored SEO result names the parent post, it changed for these recipes.
				WPRM_Seo_Checker::update_seo_for_recipes( $relinked_recipe_ids );
			}
		}

		return array(
			'report' => array(
				'toggle' => __( 'Posts Requiring Attention', 'wp-recipe-maker' ),
				'title' => __( 'Find Parent Posts Warnings', 'wp-recipe-maker' ),
				'summary' => __( 'Some posts could not be processed completely. Review the posts below, resolve the save blocker, and rerun Find Parent Posts.', 'wp-recipe-maker' ),
				'columns' => array(
					array( 'key' => 'post_id', 'label' => __( 'Post ID', 'wp-recipe-maker' ) ),
					array( 'key' => 'post', 'label' => __( 'Post', 'wp-recipe-maker' ) ),
					array( 'key' => 'details', 'label' => __( 'Details', 'wp-recipe-maker' ) ),
				),
				'entries' => $entries,
				'json_label' => __( 'Full Report JSON', 'wp-recipe-maker' ),
			),
		);
	}

	/**
	 * Identify a post requiring attention without exposing its content in the report.
	 *
	 * @param int    $post_id Post ID.
	 * @param string $result Machine-readable result.
	 * @param string $details Explanation for the administrator.
	 * @return array Report entry.
	 */
	private static function conversion_warning( $post_id, $result, $details ) {
		if ( in_array( $result, array( 'update_failed', 'conversion_not_saved' ), true ) && is_plugin_active( 'tasty-pins/tasty-pins.php' ) ) {
			$details .= ' ' . __( 'Tasty Pins is active. A known Tasty Pins issue may be preventing the conversion. Try temporarily deactivating Tasty Pins on staging, then rerun Find Parent Posts.', 'wp-recipe-maker' );
		}

		// The post IDs come from the request, only name a post the current user may read.
		return array(
			'post_id' => intval( $post_id ),
			'post' => WPRM_Recipe_Manager::current_user_can_read_post( $post_id ) ? get_the_title( $post_id ) : '',
			'result' => $result,
			'details' => $details,
		);
	}
}

WPRM_Tools_Find_Parents::init();
