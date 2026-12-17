<?php
/**
 * Handle the recipe preview.
 *
 * @link       https://bootstrapped.ventures
 * @since      9.6.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Handle the recipe preview.
 *
 * @since      9.6.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Preview {

	private static $previewing_id = false;

	/**
	 * Register actions and filters.
	 *
	 * @since	9.6.0
	 */
	public static function init() {
		add_action( 'init', array( __CLASS__, 'check_for_preview' ) );
		add_action( 'template_redirect', array( __CLASS__, 'template_redirect' ), 1 );
	}

	/**
	 * Check if we're in preview mode.
	 *
	 * @since	9.6.0
	 */
	public static function is_preview() {
		return false !== self::$previewing_id;
	}

	/**
	 * Check if we're trying to preview a recipe.
	 *
	 * @since	9.6.0
	 */
	public static function check_for_preview() {
		$request_uri = isset( $_SERVER['REQUEST_URI'] ) ? wp_unslash( $_SERVER['REQUEST_URI'] ) : '';
		$query = array();
		parse_str( (string) wp_parse_url( $request_uri, PHP_URL_QUERY ), $query );
		$preview_id = isset( $query['wprm-recipe-preview'] ) && is_string( $query['wprm-recipe-preview'] ) ? $query['wprm-recipe-preview'] : false;
		if ( false === $preview_id && preg_match( '~/(?:wprm-recipe-preview)/([^/?#]+)/?~', (string) wp_parse_url( $request_uri, PHP_URL_PATH ), $matches ) ) {
			$preview_id = rawurldecode( $matches[1] );
		}
		if ( false !== $preview_id ) {
			self::prevent_preview_caching();
			if ( isset( $_SERVER['REQUEST_METHOD'] ) && 'POST' === $_SERVER['REQUEST_METHOD'] && isset( $_POST['wprm_preview_recipe'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Missing
				self::store_posted_preview( $preview_id );
			}
			if ( ! self::get_stored_preview( $preview_id ) ) {
				wp_die( esc_html__( 'This preview is not available.', 'wp-recipe-maker' ), '', array( 'response' => 403 ) );
			}
			self::$previewing_id = $preview_id;
		}

	}

	/**
	 * Store a recipe posted to the preview page by the editor, so one request both stores and
	 * renders a refresh. It passes the same checks as the REST endpoint that stores a preview,
	 * and the stored preview must be the one the URL asks for.
	 *
	 * @since	20.0.0
	 * @param	string $preview_id Preview ID from the URL.
	 */
	private static function store_posted_preview( $preview_id ) {
		$forbidden = array( 'response' => 403 );
		$nonce = isset( $_POST['wprm_preview_nonce'] ) ? sanitize_text_field( wp_unslash( $_POST['wprm_preview_nonce'] ) ) : '';
		if ( ! wp_verify_nonce( $nonce, 'wp_rest' ) || ! current_user_can( 'edit_posts' ) ) {
			wp_die( esc_html__( 'This preview is not available.', 'wp-recipe-maker' ), '', $forbidden );
		}

		$json = is_string( $_POST['wprm_preview_recipe'] ) ? json_decode( wp_unslash( $_POST['wprm_preview_recipe'] ), true ) : false; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized,WordPress.Security.NonceVerification.Missing -- Checked above, sanitized when the preview renders.
		$recipe_id = is_array( $json ) && isset( $json['id'] ) ? intval( $json['id'] ) : 0;
		if ( ! is_array( $json ) || ! $json || ( $recipe_id && ! current_user_can( 'edit_post', $recipe_id ) ) ) {
			wp_die( esc_html__( 'This preview is not available.', 'wp-recipe-maker' ), '', $forbidden );
		}

		// Only the preview the URL asks for is stored: same recipe, user and editor session.
		$session = isset( $_POST['wprm_preview_session'] ) ? sanitize_text_field( wp_unslash( $_POST['wprm_preview_session'] ) ) : '';
		$expected_id = ( ! empty( $json['id'] ) ? absint( $json['id'] ) : 'new' ) . '_' . get_current_user_id() . '_' . $session;
		$generation = isset( $_GET['wprm-preview-generation'] ) && is_scalar( $_GET['wprm-preview-generation'] ) ? intval( $_GET['wprm-preview-generation'] ) : -1; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		if ( '' === $session || 0 > $generation || ! hash_equals( $expected_id, $preview_id ) ) {
			wp_die( esc_html__( 'This preview is not available.', 'wp-recipe-maker' ), '', $forbidden );
		}

		// Refused for an invalid session, or when a newer refresh was stored already.
		if ( ! self::set_recipe_for_preview_and_get_url( $json, $session, $generation ) ) {
			wp_die( esc_html__( 'This preview is not available.', 'wp-recipe-maker' ), '', $forbidden );
		}
	}

	/**
	 * Maybe set up a fake post and redirect the template.
	 *
	 * @since	9.6.0
	 */
	public static function template_redirect() {
		if ( ! self::is_preview() ) {
			return;
		}

		global $wp, $wp_query;

		self::prevent_preview_caching();

		// A preview has no shortlink, and looking one up for the stand-in post warns.
		remove_action( 'wp_head', 'wp_shortlink_wp_head', 10 );
		remove_action( 'template_redirect', 'wp_shortlink_header', 11 );

		$post_id = self::get_fake_post_id(); // Negative ID to avoid collisions with real posts.

		// Create fake post.
		$post = new stdClass();
		$post->ID = $post_id;
		$post->post_author = get_current_user_id();
		$post->post_date = current_time( 'mysql' );
		$post->post_date_gmt = current_time( 'mysql', 1 );
		$post->post_title = 'WP Recipe Maker';
		$post->post_status = 'publish';
		$post->comment_status = 'closed';
		$post->ping_status = 'closed';
		$post->post_name = 'wprm-recipe-preview-' . self::$previewing_id;
		$post->post_type = 'post';
		$post->filter = 'raw'; // important!

		// Set up post content.
		$post_content = '';
		$post_content .= '<p>';
		$post_content .= 0 === strpos( self::$previewing_id, 'new_' ) ? __( 'Previewing a new recipe', 'wp-recipe-maker' ) : __( 'Previewing recipe ID:', 'wp-recipe-maker' ) . ' ' . absint( self::$previewing_id );
		$post_content .= '</p>';
		$post_content .= '<p>[wprm-recipe preview="' . esc_attr( self::$previewing_id ) . '"]</p>';

		$post->post_content = $post_content;

		// Convert to WP_Post object
		$wp_post = new WP_Post( $post );

		// Add the fake post to the cache for this request, overwriting any stale object cache entry.
		wp_cache_set( $post_id, $wp_post, 'posts' );

		// Update the main query
		$wp_query->post = $wp_post;
		$wp_query->posts = array( $wp_post );
		$wp_query->queried_object = $wp_post;
		$wp_query->queried_object_id = $post_id;
		$wp_query->found_posts = 1;
		$wp_query->post_count = 1;
		$wp_query->max_num_pages = 1; 
		$wp_query->is_page = true;
		$wp_query->is_singular = true; 
		$wp_query->is_single = false; 
		$wp_query->is_attachment = false;
		$wp_query->is_archive = false; 
		$wp_query->is_category = false;
		$wp_query->is_tag = false; 
		$wp_query->is_tax = false;
		$wp_query->is_author = false;
		$wp_query->is_date = false;
		$wp_query->is_year = false;
		$wp_query->is_month = false;
		$wp_query->is_day = false;
		$wp_query->is_time = false;
		$wp_query->is_search = false;
		$wp_query->is_feed = false;
		$wp_query->is_comment_feed = false;
		$wp_query->is_trackback = false;
		$wp_query->is_home = false;
		$wp_query->is_embed = false;
		$wp_query->is_404 = false; 
		$wp_query->is_paged = false;
		$wp_query->is_admin = false; 
		$wp_query->is_preview = false; 
		$wp_query->is_robots = false; 
		$wp_query->is_posts_page = false;
		$wp_query->is_post_type_archive = false;

		$GLOBALS['wp_query'] = $wp_query;
  		$wp->register_globals();

		if ( isset( $_GET['card_only'] ) && '1' === $_GET['card_only'] ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended
			show_admin_bar( false );
			remove_action( 'wp_head', '_admin_bar_bump_cb' );
			// Render first so the recipe can enqueue its public assets before wp_head().
			ob_start();
			$card = do_shortcode( '[wprm-recipe preview="' . esc_attr( self::$previewing_id ) . '"]' );
			$card = ob_get_clean() . $card;
			header( 'Content-Type: text/html; charset=' . get_bloginfo( 'charset' ) );
			echo '<!doctype html><html '; language_attributes(); echo '><head><meta name="viewport" content="width=device-width, initial-scale=1">';
			wp_head();
			echo '</head><body class="wprm-preview-card-only"><main style="max-width:900px;margin:0 auto;padding:16px;box-sizing:border-box">' . $card . '</main>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
			wp_footer();
			echo '</body></html>';
			exit;
		}

	}

	/**
	 * Get a deterministic fake post ID for the current preview.
	 *
	 * @since	9.6.0
	 */
	private static function get_fake_post_id() {
		return -4273189 - hexdec( substr( md5( self::$previewing_id ), 0, 7 ) );

	}

	/**
	 * Prevent cache plugins from storing recipe preview pages.
	 *
	 * @since	9.6.0
	 */
	private static function prevent_preview_caching() {
		if ( ! defined( 'DONOTCACHEPAGE' ) ) {
			define( 'DONOTCACHEPAGE', true );
		}

		nocache_headers();
	}

	/**
	 * Get the preview recipe.
	 *
	 * @since	9.6.0
	 * @param	int $preview_id ID of the preview recipe.
	 */
	public static function get_preview_recipe( $preview_id ) {
		$recipe = false;
		$stored_preview = self::get_stored_preview( $preview_id );
		if ( ! $stored_preview ) { return false; }
		self::prevent_preview_caching();
		$json = $stored_preview['recipe'];
		$stored_allow_unfiltered_html = ! empty( $stored_preview['allow_unfiltered_html'] );
		$expected_signature = self::get_preview_signature( $json, $stored_allow_unfiltered_html, $stored_preview['owner'], $stored_preview['session'] );
		$allow_unfiltered_html = isset( $stored_preview['signature'] ) && is_string( $stored_preview['signature'] ) && hash_equals( $expected_signature, $stored_preview['signature'] ) && $stored_allow_unfiltered_html;

		if ( $json ) {
			$sanitized_recipe = WPRM_Recipe_Sanitizer::sanitize_with_html_permissions( $json, $allow_unfiltered_html );

			// Fix technical fields.
			$sanitized_recipe['id'] = 'preview';
			$sanitized_recipe['parent_url'] = '#';
			$sanitized_recipe['image_url'] = isset( $json['image_url'] ) ? $json['image_url'] : '';
			$sanitized_recipe['pin_image_url'] = isset( $json['pin_image_url'] ) ? $json['pin_image_url'] : '';
			$sanitized_recipe['ingredients_flat'] = self::flatten_sanitized_groups( $sanitized_recipe, 'ingredients', 'ingredient' );
			$sanitized_recipe['instructions_flat'] = self::flatten_sanitized_groups( $sanitized_recipe, 'instructions', 'instruction' );

			// Fix tags.
			$sanitized_recipe['tags'] = array();
			if ( isset( $json['tags'] ) ) {
				foreach ( $json['tags'] as $taxonomy => $terms ) {
					$sanitized_recipe['tags'][ $taxonomy ] = array();

					foreach ( $terms as $term ) {
						if ( is_array( $term ) || is_object( $term ) ) {
							$term = (array) $term;
							$term = isset( $term['name'] ) ? $term['name'] : '';
						}

						$term = sanitize_text_field( $term );
						if ( '' !== $term ) {
							$sanitized_recipe['tags'][ $taxonomy ][] = $term;
						}
					}
				}
			}

			// Set some additional fields.
			if ( isset( $json['rating'] ) ) { $sanitized_recipe['rating'] = $json['rating']; }
			$sanitized_recipe['permalink'] = add_query_arg( 'wprm-recipe-preview', $preview_id, home_url( '/' ) );

			$recipe = new WPRM_Recipe_Shell( $sanitized_recipe );
			WPRM_Template_Shortcodes::set_current_recipe_shell( $recipe );

			// Set frontend data.
			$recipe_data = array(
				'recipe-preview' => $recipe->get_data_frontend(),
			);
			echo '<script>window.wprm_recipes = ' . wp_json_encode( $recipe_data ) . '</script>';

			// Prevent other frontend data.
			add_filter( 'wprm_recipes_on_page', '__return_false', 999 );
		}

		return $recipe;
	}

	/**
	 * Set a recipe for previewing.
	 *
	 * @since	9.6.0
	 */
	public static function set_recipe_for_preview_and_get_url( $recipe, $session = '', $generation = 0 ) {
		$recipe_id = ! empty( $recipe['id'] ) ? absint( $recipe['id'] ) : 'new';
		$owner = get_current_user_id();
		if ( ! $owner || ( 'new' === $recipe_id ? ! current_user_can( 'edit_posts' ) : ! current_user_can( 'edit_post', $recipe_id ) ) ) { return false; }
		if ( '' === $session ) { $session = wp_generate_uuid4(); }
		if ( ! is_string( $session ) || ! preg_match( '/^[a-zA-Z0-9-]{16,64}$/D', $session ) ) { return false; }
		$preview_id = $recipe_id . '_' . $owner . '_' . $session;
		$key = 'wprm_recipe_preview_' . $preview_id;
		$generation = max( 0, intval( $generation ) );
		$current = get_transient( $key );
		if ( is_array( $current ) && isset( $current['generation'] ) && $current['generation'] > $generation ) { return false; }
		$allow_unfiltered_html = current_user_can( 'unfiltered_html' );
		$stored_preview = array(
			'wprm_preview_version' => 3,
			'owner' => $owner,
			'session' => $session,
			'generation' => $generation,
			'recipe' => $recipe,
			'allow_unfiltered_html' => $allow_unfiltered_html,
			'signature' => self::get_preview_signature( $recipe, $allow_unfiltered_html, $owner, $session ),
		);
		set_transient( $key, $stored_preview, HOUR_IN_SECONDS );
		// add_query_arg also preserves language/compatibility arguments on the home URL.
		return add_query_arg( array( 'wprm-recipe-preview' => $preview_id, 'wprm-preview-generation' => $generation ), WPRM_Compatibility::get_home_url() );
	}

	/** Every reader, including the preview shortcode, checks owner, session and current access. */
	private static function get_stored_preview( $preview_id ) {
		if ( ! is_string( $preview_id ) || ! preg_match( '/^(new|[1-9][0-9]*)_([1-9][0-9]*)_([a-zA-Z0-9-]{16,64})$/D', $preview_id, $parts ) ) { return false; }
		if ( get_current_user_id() !== intval( $parts[2] ) ) { return false; }
		if ( 'new' === $parts[1] ? ! current_user_can( 'edit_posts' ) : ! current_user_can( 'edit_post', intval( $parts[1] ) ) ) { return false; }
		$stored = get_transient( 'wprm_recipe_preview_' . $preview_id );
		if ( ! is_array( $stored ) || ! isset( $stored['wprm_preview_version'], $stored['recipe'], $stored['owner'], $stored['session'] ) || 3 !== $stored['wprm_preview_version'] || ! is_array( $stored['recipe'] ) ) { return false; }
		if ( intval( $stored['owner'] ) !== get_current_user_id() || $stored['session'] !== $parts[3] ) { return false; }
		$recipe_id = ! empty( $stored['recipe']['id'] ) ? (string) absint( $stored['recipe']['id'] ) : 'new';
		if ( $recipe_id !== $parts[1] ) { return false; }
		if ( isset( $_GET['wprm-preview-generation'] ) && ( ! is_scalar( $_GET['wprm-preview-generation'] ) || intval( $_GET['wprm-preview-generation'] ) !== $stored['generation'] ) ) { return false; } // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		return $stored;
	}

	/**
	 * Sign the preview payload and captured HTML capability.
	 *
	 * This distinguishes preview metadata created by the plugin from a legacy
	 * recipe payload containing attacker-controlled keys with the same names.
	 *
	 * @since 10.8.2
	 * @param array   $recipe Recipe data.
	 * @param boolean $allow_unfiltered_html Whether unfiltered HTML is allowed.
	 * @return string Preview payload signature.
	 */
	private static function get_preview_signature( $recipe, $allow_unfiltered_html, $owner, $session ) {
		$data = maybe_serialize( $recipe ) . '|' . ( $allow_unfiltered_html ? '1' : '0' ) . '|' . $owner . '|' . $session;
		return hash_hmac( 'sha256', $data, wp_salt( 'auth' ) );
	}

	/**
	 * Flatten sanitized recipe groups without restoring the submitted raw fields.
	 *
	 * @since 10.8.2
	 * @param array  $recipe Sanitized recipe data.
	 * @param string $group_key Group and item collection key.
	 * @param string $item_type Default item type.
	 * @return array Flattened sanitized items.
	 */
	private static function flatten_sanitized_groups( $recipe, $group_key, $item_type ) {
		$groups = isset( $recipe[ $group_key ] ) && is_array( $recipe[ $group_key ] ) ? $recipe[ $group_key ] : array();
		$flat = array();

		foreach ( $groups as $group_index => $group ) {
			$items = isset( $group[ $group_key ] ) && is_array( $group[ $group_key ] ) ? $group[ $group_key ] : array();

			if ( 0 !== $group_index || ! empty( $group['name'] ) ) {
				unset( $group[ $group_key ] );
				$group['type'] = 'group';
				$flat[] = $group;
			}

			foreach ( $items as $item ) {
				if ( 'instruction' !== $item_type || ! isset( $item['type'] ) || 'tip' !== $item['type'] ) {
					$item['type'] = $item_type;
				}
				$flat[] = $item;
			}
		}

		return $flat;
	}
}

WPRM_Preview::init();
