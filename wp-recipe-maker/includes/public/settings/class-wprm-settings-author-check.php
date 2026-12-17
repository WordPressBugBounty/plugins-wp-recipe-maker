<?php
/**
 * "Check a recipe": where a recipe gets the author its card shows.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/settings
 */

/**
 * Answers the support question "why does this recipe still show Jane?" on the Settings page
 * (B3): the byline of one recipe as the author shortcode outputs it, and where the name comes
 * from, with the saved settings and with the unsaved author settings of the page. The unsaved
 * values are used for this admin request only, the way WPRM_Settings_Proof does it; nothing is
 * written.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/settings
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Settings_Author_Check {

	/**
	 * Settings that decide the byline: the author defaults of Recipe Editing and the author links.
	 */
	const IDS = array(
		'recipe_author_display_default',
		'recipe_author_same_name',
		'recipe_author_same_link',
		'recipe_author_same_link_new_tab',
		'recipe_author_same_image_user_id',
		'custom_author_link_new_tab',
		'post_author_link',
		'post_author_link_use',
		'post_author_link_new_tab',
	);

	/**
	 * Settings to use for this request instead of the stored ones.
	 *
	 * @var array
	 */
	private static $override = array();

	/**
	 * Register actions and filters.
	 *
	 * @since    20.0.0
	 */
	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'api_register_data' ) );
		add_filter( 'wprm_settings_page_data', array( __CLASS__, 'page_data' ) );
	}

	/**
	 * Tell the page which settings the check takes unsaved values of.
	 *
	 * @since    20.0.0
	 * @param    array $data Page data.
	 * @return   array
	 */
	public static function page_data( $data ) {
		$data['author_check_ids'] = self::IDS;
		return $data;
	}

	/**
	 * Register the REST route.
	 *
	 * @since    20.0.0
	 */
	public static function api_register_data() {
		if ( ! function_exists( 'register_rest_route' ) ) {
			return;
		}

		register_rest_route( 'wp-recipe-maker/v1', '/settings-page/author-check', array(
			'callback' => array( __CLASS__, 'api_check' ),
			'methods' => 'POST',
			'permission_callback' => array( 'WPRM_Api_Settings_Page', 'api_required_permissions' ),
			'args' => array(
				'recipe' => array(
					'type' => 'integer',
					'minimum' => 0,
					'default' => 0,
				),
				'changes' => array(
					'type' => 'object',
					'default' => array(),
					'validate_callback' => array( __CLASS__, 'validate_changes' ),
				),
			),
		) );
	}

	/**
	 * The unsaved settings of a request: an object of author settings with plain values.
	 *
	 * @since    20.0.0
	 * @param    mixed           $changes Value of the changes argument.
	 * @param    WP_REST_Request $request Current request.
	 * @param    string          $param   Argument name.
	 * @return   true|WP_Error
	 */
	public static function validate_changes( $changes, $request, $param ) {
		$valid = rest_validate_value_from_schema( $changes, array( 'type' => 'object' ), $param );
		if ( is_wp_error( $valid ) ) {
			return $valid;
		}

		foreach ( (array) $changes as $id => $value ) {
			if ( ! in_array( (string) $id, self::IDS, true ) ) {
				/* translators: %s: setting id. */
				return new WP_Error( 'rest_invalid_param', sprintf( __( '%s is not an author setting.', 'wp-recipe-maker' ), $id ), array( 'status' => 400 ) );
			}
			if ( null !== $value && ! is_scalar( $value ) ) {
				/* translators: %s: setting id. */
				return new WP_Error( 'rest_invalid_param', sprintf( __( 'The value of %s must be text, a number or true/false.', 'wp-recipe-maker' ), $id ), array( 'status' => 400 ) );
			}
		}
		return true;
	}

	/**
	 * The check for one recipe: saved, and with the unsaved author settings when there are any.
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_check( $request ) {
		$changes = $request->get_param( 'changes' );
		$result = self::check( absint( $request->get_param( 'recipe' ) ), is_array( $changes ) ? $changes : array() );

		if ( is_wp_error( $result ) ) {
			return $result;
		}

		$response = rest_ensure_response( $result );
		$response->header( 'Cache-Control', 'no-store, private' );
		return $response;
	}

	/**
	 * The recently changed published recipe the check starts with.
	 *
	 * @since    20.0.0
	 * @return   int Recipe id, or 0.
	 */
	public static function get_default_recipe() {
		$ids = get_posts( array(
			'post_type' => WPRM_POST_TYPE,
			'post_status' => 'publish',
			'posts_per_page' => 10,
			'orderby' => 'modified',
			'order' => 'DESC',
			'no_found_rows' => true,
			'fields' => 'ids',
		) );

		foreach ( $ids as $id ) {
			if ( current_user_can( 'edit_post', $id ) ) {
				return (int) $id;
			}
		}
		return 0;
	}

	/**
	 * Check a recipe.
	 *
	 * @since    20.0.0
	 * @param    int   $recipe_id Recipe id, or 0 for the recently changed published recipe.
	 * @param    array $changes   Unsaved settings, id => value. Only the author settings are used.
	 * @return   array|WP_Error { recipe, saved, edits }
	 */
	public static function check( $recipe_id, $changes = array() ) {
		$recipe_id = $recipe_id ? absint( $recipe_id ) : self::get_default_recipe();
		$recipe = $recipe_id ? WPRM_Recipe_Manager::get_recipe( $recipe_id ) : false;

		if ( ! $recipe ) {
			return new WP_Error( 'wprm_settings_author_check_recipe', __( 'This recipe could not be found.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
		}
		if ( ! current_user_can( 'edit_post', $recipe_id ) ) {
			return new WP_Error( 'wprm_settings_author_check_access', __( 'You cannot see this recipe.', 'wp-recipe-maker' ), array( 'status' => 403 ) );
		}

		$changes = array_intersect_key( is_array( $changes ) ? $changes : array(), array_flip( self::IDS ) );
		$changes = array_diff_key( $changes, array_flip( WPRM_Settings_Secrets::get_ids() ) );
		$changes = array_filter( $changes, function ( $value ) {
			return is_scalar( $value );
		} );
		// Only what this edition can save, as a save would (a higher edition's setting keeps its value).
		$split = WPRM_Settings_Save::split_allowed( $changes );
		$changes = $split['allowed'];

		$saved = self::byline( $recipe_id );
		$edits = null;
		if ( $changes ) {
			// Sanitized like a save, without registering WPML strings.
			self::$override = WPRM_Settings_Save::sanitize_quietly( $changes );
			add_filter( 'wprm_settings', array( __CLASS__, 'filter_settings' ), PHP_INT_MAX );
			self::reload_settings();
			try {
				$edits = self::byline( $recipe_id );
			} finally {
				remove_filter( 'wprm_settings', array( __CLASS__, 'filter_settings' ), PHP_INT_MAX );
				self::$override = array();
				self::reload_settings();
			}
		}

		return array(
			'recipe' => array(
				'id' => $recipe_id,
				'name' => wp_strip_all_tags( get_the_title( $recipe_id ) ),
				'edit_url' => add_query_arg( array(
					'page' => 'wprm_manage',
					'action' => 'edit',
					'recipe_id' => $recipe_id,
				), admin_url( 'admin.php' ) ),
			),
			'saved' => $saved,
			'edits' => $edits,
		);
	}

	/**
	 * Use the override on top of the stored settings.
	 *
	 * @since    20.0.0
	 * @param    array $settings Stored settings.
	 * @return   array
	 */
	public static function filter_settings( $settings ) {
		return array_merge( is_array( $settings ) ? $settings : array(), self::$override );
	}

	/**
	 * Forget the settings WPRM_Settings loaded, so the next read applies the filter again.
	 *
	 * @since    20.0.0
	 */
	private static function reload_settings() {
		if ( method_exists( 'WPRM_Settings', 'reset_cache' ) ) {
			WPRM_Settings::reset_cache();
			return;
		}

		$property = new ReflectionProperty( 'WPRM_Settings', 'settings' );
		$property->setAccessible( true );
		$property->setValue( null, array() );
	}

	/**
	 * The byline of a recipe with the settings as they are now: the author shortcode's own
	 * output (with the picture it can show), and where the name comes from.
	 *
	 * @since    20.0.0
	 * @param    int $recipe_id Recipe id.
	 * @return   array { shown, html, name, link, new_tab, image, source, text, change }
	 */
	private static function byline( $recipe_id ) {
		// A fresh recipe object: the settings may have changed since the last one.
		$recipe = new WPRM_Recipe( get_post( $recipe_id ) );

		$html = class_exists( 'WPRM_SC_Author' ) ? WPRM_SC_Author::shortcode( array(
			'id' => $recipe_id,
			'author_image' => '1',
		) ) : '';
		$html = wp_kses( (string) $html, array(
			'span' => array( 'class' => true ),
			'a' => array( 'href' => true, 'target' => true, 'rel' => true ),
			'img' => array( 'src' => true, 'alt' => true, 'class' => true, 'width' => true, 'height' => true ),
		) );

		$link = '';
		if ( preg_match( '/<a\s[^>]*href="([^"]*)"/i', $html, $match ) ) {
			$link = esc_url_raw( html_entity_decode( $match[1], ENT_QUOTES, 'UTF-8' ) );
		}

		$name = trim( wp_strip_all_tags( (string) $recipe->author() ) );
		$explained = self::source( $recipe, $name );

		return array(
			'shown' => '' !== $name,
			'html' => $html,
			'name' => $name,
			'link' => $link,
			'new_tab' => (bool) preg_match( '/target="_blank"/i', $html ),
			'image' => false !== stripos( $html, '<img' ),
			'source' => $explained['source'],
			'text' => $explained['text'],
			'change' => $explained['change'],
		);
	}

	/**
	 * Where the name comes from, from the recipe class's own answers.
	 *
	 * @since    20.0.0
	 * @param    WPRM_Recipe $recipe Recipe.
	 * @param    string      $name   The name it shows.
	 * @return   array { source, text, change: recipe|setting }
	 */
	private static function source( $recipe, $name ) {
		$site_default = WPRM_Settings::get( 'recipe_author_display_default' );
		$own = $recipe->author_display( true );
		$display = $recipe->author_display();
		$from_default = 'same' === $site_default || 'default' === $own;
		$change = $from_default ? 'setting' : 'recipe';

		switch ( $display ) {
			case 'same':
				if ( '' === $name ) {
					return array(
						'source' => 'same',
						'text' => __( 'No author shown: the site default is the same author for every recipe, but its Author Name is empty.', 'wp-recipe-maker' ),
						'change' => 'setting',
					);
				}
				return array(
					'source' => 'same',
					/* translators: %s: author name. */
					'text' => sprintf( __( 'From the site default: the same author for every recipe (%s).', 'wp-recipe-maker' ), $name ),
					'change' => 'setting',
				);
			case 'post_author':
				// WPRM_Recipe::post_author_name(): the recipe's own WordPress author, whoever
				// wrote the post the recipe is in.
				if ( '' === $name ) {
					$text = __( 'No author shown: the recipe uses the name of its WordPress author, and that user has no name.', 'wp-recipe-maker' );
				} else {
					/* translators: %s: author name. */
					$text = sprintf( __( 'From the recipe\'s WordPress author (%s).', 'wp-recipe-maker' ), $name );
				}
				if ( $from_default ) {
					$text .= ' ' . __( 'The recipe follows the site default, the name of the post author.', 'wp-recipe-maker' );
				}
				return array(
					'source' => 'post',
					'text' => $text,
					'change' => $change,
				);
			case 'custom':
				if ( '' === $name ) {
					return array(
						'source' => 'recipe',
						'text' => __( 'No author shown: this recipe is set to a custom author, but has no name for it.', 'wp-recipe-maker' ),
						'change' => 'recipe',
					);
				}
				return array(
					'source' => 'recipe',
					'text' => __( 'From the recipe itself: custom author.', 'wp-recipe-maker' ),
					'change' => 'recipe',
				);
		}

		return array(
			'source' => 'none',
			'text' => $from_default
				? __( 'No author shown: the site default is to hide it on the recipe card.', 'wp-recipe-maker' )
				: __( 'No author shown: this recipe is set to hide it.', 'wp-recipe-maker' ),
			'change' => $change,
		);
	}
}

WPRM_Settings_Author_Check::init();
