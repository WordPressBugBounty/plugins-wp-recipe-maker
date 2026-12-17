<?php
/**
 * Pickers for settings that store a page address, a user or a category.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/settings
 */

/**
 * Some settings ask for the full URL of a page, a user id or a category name in a plain text
 * box. The Settings page shows a picker for them that stores exactly the same value as before
 * (a page's permalink, the user id, the category name). This class says which settings those
 * are, resolves their saved values with the page data, and answers the picker's searches.
 *
 * Only looks, never writes.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/settings
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Settings_Pickers {

	/**
	 * Number of choices one search returns.
	 */
	const LIMIT = 20;

	/**
	 * Register actions and filters.
	 *
	 * @since    20.0.0
	 */
	public static function init() {
		add_filter( 'wprm_settings_page_data', array( __CLASS__, 'page_data' ) );
		add_action( 'rest_api_init', array( __CLASS__, 'api_register_data' ) );
	}

	/**
	 * Settings that get a picker, by id: page, user or category.
	 *
	 * @since    20.0.0
	 * @return   array id => kind
	 */
	public static function get_kinds() {
		$kinds = array(
			// The full URL of a page on this site.
			'favorite_recipes_link' => 'page',
			'recipe_collections_link' => 'page',
			'quick_access_shopping_list_link' => 'page',
			'recipe_submission_after_redirect' => 'page',
			'email_collection_privacy_url' => 'page',
			// A user id (or, as before, a username).
			'recipe_author_same_image_user_id' => 'user',
			// A category name, made when it does not exist yet.
			'recipe_submission_approve_create_post_category' => 'category',
		);

		return apply_filters( 'wprm_settings_page_pickers', $kinds );
	}

	/**
	 * Whether a setting stores the address of a page (a page picker).
	 *
	 * @since    20.0.0
	 * @param    string $id Setting id.
	 * @return   bool
	 */
	public static function stores_url( $id ) {
		$kinds = self::get_kinds();
		return isset( $kinds[ $id ] ) && 'page' === $kinds[ $id ];
	}

	/**
	 * Sanitize a page address for saving. A valid URL is kept exactly as it is, percent-encoded
	 * parts included: sanitize_text_field() removes those, so a permalink with a Japanese or Greek
	 * slug lost part of its path. Square brackets (a filter like ?tag[]=dessert) are part of a
	 * valid URL too: esc_url_raw() only writes them as %5B and %5D. Anything else (text, a URL with
	 * spaces or tags, javascript:) is sanitized as a text setting, so what plain addresses store
	 * does not change.
	 *
	 * @since    20.0.0
	 * @param    mixed $value Value to save.
	 * @return   string
	 */
	public static function sanitize_url( $value ) {
		if ( ! is_string( $value ) ) {
			return sanitize_text_field( $value );
		}

		$url = trim( $value );
		// Only a value with percent-encoded parts is handled here; without them both give the same.
		if ( '' === $url || false === strpos( $url, '%' ) || wp_check_invalid_utf8( $url ) !== $url ) {
			return sanitize_text_field( $value );
		}

		// esc_url_raw() leaves a clean URL as it is, apart from two things that do not change where
		// it leads: square brackets outside the host are percent-encoded, and a relative address
		// without a leading slash gets http:// in front. Both sides are compared with their
		// brackets encoded, so only those differences pass.
		$brackets = array( '[', ']' );
		$encoded = array( '%5B', '%5D' );
		$escaped = str_replace( $brackets, $encoded, esc_url_raw( $url ) );
		$compare = str_replace( $brackets, $encoded, $url );
		if ( $escaped === $compare || ( false === strpos( $url, ':' ) && 'http://' . $compare === $escaped ) ) {
			return $url;
		}

		return sanitize_text_field( $value );
	}

	/**
	 * Add the pickers and the matches of the saved values to the Settings page data.
	 *
	 * @since    20.0.0
	 * @param    array $data Page data.
	 * @return   array
	 */
	public static function page_data( $data ) {
		$kinds = self::get_kinds();
		$known = array(
			'page' => array(),
			'user' => array(),
			'category' => array(),
		);

		foreach ( $kinds as $id => $kind ) {
			$value = WPRM_Settings::get( $id );
			if ( ! is_scalar( $value ) || '' === trim( (string) $value ) || ! isset( $known[ $kind ] ) ) {
				continue;
			}
			$value = (string) $value;
			$known[ $kind ][ $value ] = self::resolve( $kind, $value );
		}

		$data['pickers'] = array(
			'kinds' => $kinds,
			'known' => $known,
		);

		return $data;
	}

	/**
	 * Register the picker's REST route.
	 *
	 * @since    20.0.0
	 */
	public static function api_register_data() {
		if ( ! function_exists( 'register_rest_route' ) ) {
			return;
		}

		register_rest_route( 'wp-recipe-maker/v1', '/settings-page/picker', array(
			'callback' => array( __CLASS__, 'api_picker' ),
			'methods' => 'GET',
			'permission_callback' => array( 'WPRM_Api_Settings_Page', 'api_required_permissions' ),
			'args' => array(
				'kind' => array(
					'required' => true,
					'type' => 'string',
					'enum' => array( 'page', 'user', 'category' ),
				),
				'search' => array(
					'type' => 'string',
				),
				'value' => array(
					'type' => 'string',
				),
			),
		) );
	}

	/**
	 * Choices that match a search, or the match of one value (with `value`).
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_picker( $request ) {
		$kind = (string) $request->get_param( 'kind' );

		if ( null !== $request->get_param( 'value' ) ) {
			$value = (string) $request->get_param( 'value' );
			$response = rest_ensure_response( array(
				'value' => $value,
				'match' => self::resolve( $kind, $value ),
			) );
		} else {
			$search = sanitize_text_field( (string) $request->get_param( 'search' ) );
			$response = rest_ensure_response( array(
				'options' => self::search( $kind, $search ),
			) );
		}

		$response->header( 'Cache-Control', 'no-store, private' );
		return $response;
	}

	/**
	 * What a stored value points to on this site.
	 *
	 * @since    20.0.0
	 * @param    string $kind  page, user or category.
	 * @param    string $value Stored value.
	 * @return   array|false { value, label, sub, url } or false when it matches nothing.
	 */
	public static function resolve( $kind, $value ) {
		$value = trim( (string) $value );
		if ( '' === $value ) {
			return false;
		}

		switch ( $kind ) {
			case 'page':
				return self::resolve_page( $value );
			case 'user':
				return self::resolve_user( $value );
			case 'category':
				return self::resolve_category( $value );
		}

		return false;
	}

	/**
	 * A URL that is exactly the address of a published page (or post) of this site. A URL with
	 * a query string, an outside URL or an old address matches nothing.
	 *
	 * @since    20.0.0
	 * @param    string $value URL.
	 * @return   array|false
	 */
	private static function resolve_page( $value ) {
		$post_id = url_to_postid( $value );
		$post = $post_id ? get_post( $post_id ) : false;

		if ( ! $post || 'publish' !== $post->post_status || ! is_post_type_viewable( $post->post_type ) ) {
			return false;
		}

		$permalink = get_permalink( $post );
		if ( ! $permalink || untrailingslashit( $permalink ) !== untrailingslashit( $value ) ) {
			return false;
		}

		return self::page_choice( $post );
	}

	/**
	 * A user by id or, as the setting allows, by username. Only members of this site: on
	 * Multisite get_user_by() finds accounts of the whole network, and an account of another site
	 * shows as a custom value.
	 *
	 * @since    20.0.0
	 * @param    string $value User id or username.
	 * @return   array|false
	 */
	private static function resolve_user( $value ) {
		// Numbers are ids, as the author shortcode reads them.
		$user = is_numeric( $value ) ? get_user_by( 'id', intval( $value ) ) : get_user_by( 'login', $value );

		return $user && self::is_member( $user ) ? self::user_choice( $user ) : false;
	}

	/**
	 * Whether a user is a member of the current site (always on a single site).
	 *
	 * @since    20.0.0
	 * @param    WP_User $user User.
	 * @return   bool
	 */
	private static function is_member( $user ) {
		return is_user_member_of_blog( $user->ID, get_current_blog_id() );
	}

	/**
	 * A category by name (or slug or id), as the recipe submission does when it makes the post.
	 *
	 * @since    20.0.0
	 * @param    string $value Category name.
	 * @return   array|false
	 */
	private static function resolve_category( $value ) {
		$name = class_exists( 'WPRM_Recipe_Sanitizer' ) ? WPRM_Recipe_Sanitizer::sanitize_html( $value ) : $value;
		$term = $name ? term_exists( wp_slash( $name ), 'category' ) : false;

		if ( ! $term ) {
			return false;
		}

		$term = get_term( is_array( $term ) ? (int) $term['term_id'] : (int) $term, 'category' );
		return $term && ! is_wp_error( $term ) ? self::category_choice( $term, $name ) : false;
	}

	/**
	 * Choices for a search: published pages by title, users by name or username, categories by name.
	 * Without words, the most recently changed pages, users and categories by name.
	 *
	 * @since    20.0.0
	 * @param    string $kind   page, user or category.
	 * @param    string $search Words.
	 * @return   array [ { value, label, sub, url } ]
	 */
	public static function search( $kind, $search = '' ) {
		$choices = array();

		if ( 'page' === $kind ) {
			$args = array(
				'post_type' => 'page',
				'post_status' => 'publish',
				'posts_per_page' => self::LIMIT,
				'orderby' => '' === $search ? 'modified' : 'relevance',
				'order' => 'DESC',
				'no_found_rows' => true,
			);
			if ( '' !== $search ) {
				$args['s'] = $search;
			}
			foreach ( get_posts( $args ) as $post ) {
				$choices[] = self::page_choice( $post );
			}
		} elseif ( 'user' === $kind ) {
			// Members of this site only (the default of get_users(), said out loud).
			$args = array(
				'blog_id' => get_current_blog_id(),
				'number' => self::LIMIT,
				'orderby' => 'display_name',
				'order' => 'ASC',
			);
			if ( '' !== $search ) {
				$args['search'] = '*' . $search . '*';
				$args['search_columns'] = array( 'user_login', 'user_nicename', 'display_name' );
			}
			foreach ( get_users( $args ) as $user ) {
				if ( self::is_member( $user ) ) {
					$choices[] = self::user_choice( $user );
				}
			}
		} elseif ( 'category' === $kind ) {
			$args = array(
				'taxonomy' => 'category',
				'hide_empty' => false,
				'number' => self::LIMIT,
				'orderby' => 'name',
			);
			if ( '' !== $search ) {
				$args['search'] = $search;
			}
			$terms = get_terms( $args );
			// The stored value is the name: a name several categories share is one choice, the
			// category the submission uses for it.
			$names = array();
			foreach ( is_wp_error( $terms ) ? array() : $terms as $term ) {
				$name = html_entity_decode( $term->name, ENT_QUOTES, 'UTF-8' );
				if ( isset( $names[ $name ] ) ) {
					continue;
				}
				$names[ $name ] = true;
				$choice = self::resolve_category( $name );
				$choices[] = $choice && $name === $choice['value'] ? $choice : self::category_choice( $term, $name );
			}
		}

		return array_values( array_filter( $choices ) );
	}

	/**
	 * A page as a choice: its permalink is the value, as a pasted URL was.
	 *
	 * @since    20.0.0
	 * @param    WP_Post $post Page.
	 * @return   array|false
	 */
	private static function page_choice( $post ) {
		$url = get_permalink( $post );
		if ( ! $url ) {
			return false;
		}
		$title = wp_strip_all_tags( get_the_title( $post ) );

		return array(
			'value' => esc_url_raw( $url ),
			'label' => '' === trim( $title ) ? sprintf( '#%d', $post->ID ) : $title,
			'sub' => esc_url_raw( $url ),
			'url' => esc_url_raw( $url ),
		);
	}

	/**
	 * A user as a choice: the id is the value; display name with username.
	 *
	 * @since    20.0.0
	 * @param    WP_User $user User.
	 * @return   array
	 */
	private static function user_choice( $user ) {
		return array(
			'value' => (string) $user->ID,
			'label' => wp_strip_all_tags( $user->display_name ),
			'sub' => $user->user_login,
			'url' => '',
		);
	}

	/**
	 * A category as a choice: its name is the value, as typed before. When other categories have
	 * the same name, a note says which one a submission goes into: the one term_exists() finds,
	 * as WPRM_Recipe_Sanitizer::get_term_id_by_name() does (the category whose slug is the name,
	 * else the oldest with that name).
	 *
	 * @since    20.0.0
	 * @param    WP_Term $term Category.
	 * @param    string  $name The name as looked up.
	 * @return   array
	 */
	private static function category_choice( $term, $name = '' ) {
		$label = html_entity_decode( $term->name, ENT_QUOTES, 'UTF-8' );
		$name = '' === $name ? $label : $name;

		$note = '';
		$same = get_terms( array(
			'taxonomy' => 'category',
			'hide_empty' => false,
			'name' => $name,
			'fields' => 'ids',
			'number' => 2,
		) );
		if ( is_array( $same ) && 1 < count( $same ) ) {
			$parent = $term->parent ? get_term( $term->parent, 'category' ) : false;
			$note = $parent && ! is_wp_error( $parent )
				/* translators: %s: name of the parent category. */
				? sprintf( __( 'Several categories have this name. New posts go into the one under %s.', 'wp-recipe-maker' ), html_entity_decode( $parent->name, ENT_QUOTES, 'UTF-8' ) )
				: __( 'Several categories have this name. New posts go into the top-level one.', 'wp-recipe-maker' );
		}

		return array(
			'value' => $label,
			'label' => $label,
			'sub' => '',
			'url' => '',
			'note' => $note,
		);
	}
}

WPRM_Settings_Pickers::init();
