<?php
/**
 * REST routes of the Template Editor (20.0.0).
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/template-editor
 */

/**
 * All routes live under wp-recipe-maker/v1/template-editor/ and need manage_options, the
 * capability that opens the Template Editor today. Cookie requests also need the REST nonce
 * (X-WP-Nonce), as for every WordPress REST route; without it the person counts as logged out.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/template-editor
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Api_Template_Editor {

	/**
	 * Namespace.
	 *
	 * @since 20.0.0
	 */
	const NAMESPACE = 'wp-recipe-maker/v1';

	/**
	 * Slug pattern in routes.
	 *
	 * @since 20.0.0
	 */
	const SLUG = '(?P<slug>[a-z0-9_-]+)';

	/**
	 * Id pattern in routes.
	 *
	 * @since 20.0.0
	 */
	const ID = '(?P<id>[a-f0-9-]{36})';

	/**
	 * Register hooks.
	 *
	 * @since 20.0.0
	 */
	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'register' ) );
	}

	/**
	 * Whether the person may use the Template Editor.
	 *
	 * @since 20.0.0
	 * @return bool Whether they may.
	 */
	public static function permission() {
		return current_user_can( 'manage_options' );
	}

	/**
	 * Register routes.
	 *
	 * @since 20.0.0
	 */
	public static function register() {
		$routes = array(
			array( '/template-editor/overview', 'GET', 'overview' ),
			array( '/template-editor/places', 'GET', 'places' ),
			array( '/template-editor/places', 'POST', 'update_places' ),
			array( '/template-editor/places/review', 'POST', 'review_places' ),
			array( '/template-editor/recipes', 'GET', 'recipes' ),
			array( '/template-editor/recipes', 'POST', 'choose_recipe' ),
			array( '/template-editor/render', 'POST', 'render' ),
			array( '/template-editor/thumbnails', 'POST', 'thumbnails' ),
			array( '/template-editor/kitchen-designs', 'GET', 'kitchen_designs' ),
			array( '/template-editor/kitchen-designs/install', 'POST', 'install_kitchen_design' ),
			array( '/template-editor/panels', 'POST', 'save_panels' ),
			array( '/template-editor/templates', 'POST', 'create' ),
			array( '/template-editor/templates/' . self::SLUG, 'GET', 'open' ),
			array( '/template-editor/templates/' . self::SLUG, 'DELETE', 'delete' ),
			array( '/template-editor/templates/' . self::SLUG . '/duplicate', 'POST', 'duplicate' ),
			array( '/template-editor/templates/' . self::SLUG . '/draft', 'POST', 'save_draft' ),
			array( '/template-editor/templates/' . self::SLUG . '/draft', 'DELETE', 'discard_draft' ),
			array( '/template-editor/templates/' . self::SLUG . '/draft/rebase', 'POST', 'rebase_draft' ),
			array( '/template-editor/templates/' . self::SLUG . '/presence', 'POST', 'presence' ),
			array( '/template-editor/templates/' . self::SLUG . '/review', 'POST', 'review' ),
			array( '/template-editor/templates/' . self::SLUG . '/publish', 'POST', 'publish' ),
			array( '/template-editor/templates/' . self::SLUG . '/versions', 'GET', 'versions' ),
			array( '/template-editor/templates/' . self::SLUG . '/versions/' . self::ID . '/restore', 'POST', 'restore' ),
			array( '/template-editor/templates/' . self::SLUG . '/real-post', 'GET', 'real_post' ),
			array( '/template-editor/templates/' . self::SLUG . '/urls', 'GET', 'urls' ),
			array( '/template-editor/versions/' . self::ID, 'GET', 'version' ),
			array( '/template-editor/publications/' . self::ID . '/undo', 'POST', 'undo' ),
		);
		foreach ( $routes as $route ) {
			register_rest_route( self::NAMESPACE, $route[0], array(
				'methods' => $route[1],
				'callback' => array( __CLASS__, $route[2] ),
				'permission_callback' => array( __CLASS__, 'permission' ),
			) );
		}
	}

	/**
	 * Integer parameter or null.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @param string          $key     Parameter.
	 * @return int|null Value.
	 */
	private static function int_param( $request, $key ) {
		$value = $request->get_param( $key );
		return null === $value || '' === $value ? null : intval( $value );
	}

	/**
	 * Recipe id parameter: an id or 'demo'.
	 *
	 * @since 20.0.0
	 * @param mixed $value Value.
	 * @return int|string Recipe id.
	 */
	private static function recipe_param( $value ) {
		return 'demo' === $value ? 'demo' : intval( $value );
	}

	/**
	 * Draft generation and revision the editor names.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @param string          $key     Parameter holding the revision.
	 * @return array { generation, revision }.
	 */
	private static function expect_param( $request, $key = 'revision' ) {
		return array(
			'generation' => (string) $request->get_param( 'generation' ),
			'revision' => self::int_param( $request, $key ),
		);
	}

	/**
	 * Array parameter or null.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @param string          $key     Parameter.
	 * @return array|null Value.
	 */
	private static function array_param( $request, $key ) {
		$value = $request->get_param( $key );
		return is_array( $value ) ? $value : null;
	}

	/**
	 * Wrap a result.
	 *
	 * @since 20.0.0
	 * @param mixed $result Result or WP_Error.
	 * @return WP_REST_Response|WP_Error Response.
	 */
	private static function respond( $result ) {
		return is_wp_error( $result ) ? $result : rest_ensure_response( $result );
	}

	/**
	 * Everything the first screen needs.
	 *
	 * @since 20.0.0
	 * @return WP_REST_Response Response.
	 */
	public static function overview() {
		$templates = WPRM_Template_Manager::get_templates();
		$list = array();
		foreach ( $templates['modern'] as $template ) {
			$list[] = array(
				'slug' => $template['slug'],
				'name' => $template['name'],
				'type' => $template['type'],
				'location' => $template['location'],
				'premium' => (bool) $template['premium'],
				'available' => ! $template['premium'] || WPRM_Template_Blocks::has_plan( 'premium' ),
				'custom' => (bool) $template['custom'],
				'kitchen' => isset( $template['kitchen'] ) ? $template['kitchen'] : false,
				'basedOn' => isset( $template['basedOn'] ) ? $template['basedOn'] : false,
				'needsOwnVersion' => WPRM_Template_Drafts::needs_own_version( $template ),
				// Made with a slug that breaks its CSS (an old bug): the Library says to duplicate it.
				'brokenSlug' => ! empty( $template['brokenSlug'] ),
				// Changes with every save, so a picture of the template drawn earlier is drawn again.
				'revision' => isset( $template['revision'] ) ? intval( $template['revision'] ) : 0,
			);
		}
		$legacy = array();
		foreach ( $templates['legacy'] as $template ) {
			$legacy[] = array(
				'slug' => $template['slug'],
				'name' => $template['name'],
			);
		}

		$blocks = WPRM_Template_Blocks::get_for_editor();
		global $shortcode_tags;
		return rest_ensure_response( array(
			// Every registered shortcode, for the template parser: only these run (wordpress.js).
			'shortcodes' => array_keys( (array) $shortcode_tags ),
			'templates' => $list,
			'legacyTemplates' => $legacy,
			'templateMode' => WPRM_Settings::get( 'recipe_template_mode' ),
			'drafts' => (object) WPRM_Template_Drafts::get_all(),
			'places' => WPRM_Template_Places::get(),
			'siteStyles' => array(
				'values' => (object) WPRM_Template_Site_Styles::get(),
				'roles' => $blocks['siteStyles']['roles'],
			),
			'publications' => array_slice( WPRM_Template_Publisher::get_publications(), 0, 5 ),
			'recipes' => WPRM_Template_Canvas::get_example_recipes(),
			'blocks' => $blocks,
		) );
	}

	/**
	 * Where templates are used.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response Response.
	 */
	public static function places( $request ) {
		$result = array( 'places' => WPRM_Template_Places::get() );
		if ( $request->get_param( 'posts' ) ) {
			$posts = WPRM_Template_Places::get_posts_with_own_template();
			$result['posts'] = $posts['posts'];
			// There may be more posts than the list shows.
			$result['postsPartial'] = $posts['partial'];
		}
		if ( $request->get_param( 'followers' ) ) {
			$result['siteStyleFollowers'] = (object) WPRM_Template_Site_Styles::get_followers();
			$result['siteStyleUse'] = (object) WPRM_Template_Site_Styles::get_use();
		}
		// What else chooses one template itself (for Delete): posts and saved roundup lists.
		$slug = WPRM_Template_Manager::slugify( (string) $request->get_param( 'template' ) );
		if ( '' !== $slug ) {
			$posts = WPRM_Template_Places::get_posts_with_own_template( 20, array( 'slug' => $slug ) );
			$lists = array_values( array_filter( WPRM_Template_Places::get_lists_with_template( $slug ), function( $list ) {
				return current_user_can( 'edit_post', $list['id'] ) || current_user_can( 'read_post', $list['id'] );
			} ) );
			$result['references'] = array(
				'posts' => array_map( array( __CLASS__, 'reference_link' ), $posts['posts'] ),
				'postsPartial' => $posts['partial'],
				'lists' => array_map( array( __CLASS__, 'reference_link' ), $lists ),
			);
		}
		return rest_ensure_response( $result );
	}

	/**
	 * A post or saved roundup list that chooses a template, with a link to edit it when allowed.
	 *
	 * @since 20.0.0
	 * @param array $reference { id, title, ... }.
	 * @return array The same, with title filled in and editUrl ('' when it cannot be edited).
	 */
	public static function reference_link( $reference ) {
		$reference['title'] = '' !== (string) $reference['title'] ? $reference['title'] : sprintf(
			/* translators: %d: post id. */
			__( 'Untitled (#%d)', 'wp-recipe-maker' ),
			$reference['id']
		);
		$reference['editUrl'] = current_user_can( 'edit_post', $reference['id'] ) ? (string) get_edit_post_link( $reference['id'], 'raw' ) : '';
		return $reference;
	}

	/**
	 * Publish changes to where templates are used and to the site styles, without changing a
	 * template (from "Where templates are used" or the site styles panel). Journaled, so it can be
	 * undone like any publication.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error Response.
	 */
	public static function update_places( $request ) {
		$key = self::review_key_param( $request );
		if ( is_wp_error( $key ) ) {
			return $key;
		}
		return self::respond( WPRM_Template_Publisher::publish_settings(
			$request->get_param( 'places' ),
			$request->get_param( 'siteStyles' ),
			$request->get_param( 'description' ),
			array(
				'places' => self::array_param( $request, 'expectedPlaces' ),
				'siteStyles' => self::array_param( $request, 'expectedSiteStyles' ),
				'reviewKey' => $key,
			)
		) );
	}

	/**
	 * The reviewKey a publication must send: what the person saw in the review.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return string|WP_Error Key, or an error when it is missing.
	 */
	private static function review_key_param( $request ) {
		$key = $request->get_param( 'reviewKey' );
		if ( ! is_string( $key ) || ! preg_match( '/^[a-f0-9]{64}$/', $key ) ) {
			return new WP_Error( 'wprm_template_invalid', __( 'Look at the review before publishing.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
		}
		return $key;
	}

	/**
	 * What publishing place and site style changes would do (the review before update_places).
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error Response.
	 */
	public static function review_places( $request ) {
		return self::respond( WPRM_Template_Publisher::review_settings(
			self::array_param( $request, 'places' ),
			self::array_param( $request, 'siteStyles' )
		) );
	}

	/**
	 * Recipes to show templates with.
	 *
	 * @since 20.0.0
	 * @return WP_REST_Response Response.
	 */
	public static function recipes() {
		return rest_ensure_response( WPRM_Template_Canvas::get_example_recipes() );
	}

	/**
	 * Remember the recipe to show templates with.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error Response.
	 */
	public static function choose_recipe( $request ) {
		if ( ! WPRM_Template_Canvas::choose_recipe( self::recipe_param( $request->get_param( 'recipeId' ) ), sanitize_key( (string) $request->get_param( 'recipeType' ) ) ) ) {
			return new WP_Error( 'wprm_template_recipe_missing', __( 'This recipe cannot be shown.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
		}
		return rest_ensure_response( WPRM_Template_Canvas::get_example_recipes() );
	}

	/**
	 * Remember which editor side panels this person folded away (outline, properties).
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request with { left: bool, right: bool }.
	 * @return WP_REST_Response Response with what is remembered now.
	 */
	public static function save_panels( $request ) {
		$panels = self::panels();
		foreach ( array( 'left', 'right' ) as $side ) {
			if ( null !== $request->get_param( $side ) ) {
				$panels[ $side ] = rest_sanitize_boolean( $request->get_param( $side ) );
			}
		}
		update_user_meta( get_current_user_id(), 'wprm_template_editor_panels', $panels );
		return rest_ensure_response( $panels );
	}

	/**
	 * Which editor side panels the current person folded away.
	 *
	 * @since 20.0.0
	 * @return array { left: bool, right: bool } (true = folded).
	 */
	public static function panels() {
		$stored = get_user_meta( get_current_user_id(), 'wprm_template_editor_panels', true );
		$stored = is_array( $stored ) ? $stored : array();
		return array(
			'left' => ! empty( $stored['left'] ),
			'right' => ! empty( $stored['right'] ),
		);
	}

	/**
	 * Render a template or draft content with a recipe.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error Response.
	 */
	public static function render( $request ) {
		$content = $request->get_param( 'content' );
		$site_styles = $request->get_param( 'siteStyles' );
		if ( null !== $site_styles && ! is_array( $site_styles ) ) {
			return new WP_Error( 'wprm_template_invalid', __( 'The site styles are not valid.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
		}
		return self::respond( WPRM_Template_Canvas::render(
			(string) $request->get_param( 'slug' ),
			is_array( $content ) ? $content : null,
			self::recipe_param( $request->get_param( 'recipeId' ) ),
			sanitize_key( (string) $request->get_param( 'place' ) ),
			is_array( $site_styles ) ? $site_styles : null
		) );
	}

	/**
	 * Several published templates rendered with one recipe in one request, for the small pictures
	 * of the gallery, the first screen and the Library (one WordPress start for a few pictures
	 * instead of one each). A template that cannot be rendered gets its error message instead.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request with slugs (at most 8), recipeId and place.
	 * @return WP_REST_Response|WP_Error { slug: { html, css } or { error } }.
	 */
	public static function thumbnails( $request ) {
		$slugs = $request->get_param( 'slugs' );
		if ( ! is_array( $slugs ) || ! $slugs || count( $slugs ) > 8 ) {
			return new WP_Error( 'wprm_template_invalid', __( 'Ask for one to eight templates.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
		}
		$recipe_id = self::recipe_param( $request->get_param( 'recipeId' ) );
		$place = sanitize_key( (string) $request->get_param( 'place' ) );
		$result = array();
		foreach ( $slugs as $slug ) {
			// A WPRM Kitchen design keeps its reference ("kitchen:<templateId>").
			$slug = 0 === strpos( (string) $slug, 'kitchen:' ) ? (string) $slug : WPRM_Template_Manager::slugify( (string) $slug );
			$rendered = WPRM_Template_Canvas::render( $slug, null, $recipe_id, $place ? $place : 'recipe', null );
			$result[ $slug ] = is_wp_error( $rendered ) ? array( 'error' => $rendered->get_error_message() ) : $rendered;
		}
		return rest_ensure_response( (object) $result );
	}

	/**
	 * The WPRM Kitchen designs for the Templates page: Kitchen's catalog (a copy of it, fetched again when it is
	 * old), or the designs that ship with the plugin when Kitchen has never answered.
	 *
	 * @since 20.0.0
	 * @return WP_REST_Response Response { designs, source }.
	 */
	public static function kitchen_designs() {
		if ( ! class_exists( 'WPRM_Kitchen_Designs' ) ) {
			require_once WPRM_DIR . 'includes/admin/class-wprm-kitchen-designs.php';
		}
		return rest_ensure_response( WPRM_Kitchen_Designs::get_editor_designs( true ) );
	}

	/**
	 * Add a design of the cached Kitchen catalog to the site ("Add to my site"): only its Kitchen
	 * template ID is taken from the request (WPRM_Kitchen_Designs::install()).
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request { templateId }.
	 * @return WP_REST_Response|WP_Error Response { slug, name, templateId, added }.
	 */
	public static function install_kitchen_design( $request ) {
		if ( ! class_exists( 'WPRM_Kitchen_Designs' ) ) {
			require_once WPRM_DIR . 'includes/admin/class-wprm-kitchen-designs.php';
		}
		$result = WPRM_Kitchen_Designs::install( $request->get_param( 'templateId' ) );
		return is_wp_error( $result ) ? $result : rest_ensure_response( $result );
	}

	/**
	 * A template, its draft and the canvas address.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error Response.
	 */
	public static function open( $request ) {
		$result = WPRM_Template_Drafts::open( $request['slug'] );
		if ( is_wp_error( $result ) ) {
			return $result;
		}
		$recipes = WPRM_Template_Canvas::get_example_recipes();
		// The canvas shows the published template unless the editor asks for another source
		// (source=draft, version or none in the address).
		$result['canvasUrl'] = WPRM_Template_Canvas::get_canvas_url( $result['template']['slug'], $recipes['chosen'], self::place_for_type( $result['template']['type'] ) );
		$result['printUrl'] = WPRM_Template_Canvas::get_print_url( $result['template']['slug'], $recipes['chosen'] );
		$result['places'] = WPRM_Template_Places::get_places_showing( $result['template']['slug'] );
		$shown = $result['draft'] ? $result['draft'] : $result['template'];
		$result['siteStyleRoles'] = (object) WPRM_Template_Site_Styles::get_template_followed_roles( (string) $shown['css'], isset( $shown['html'] ) ? (string) $shown['html'] : '' );
		return rest_ensure_response( $result );
	}

	/**
	 * Make a blank template.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error Response.
	 */
	public static function create( $request ) {
		$content = $request->get_param( 'content' );
		return self::respond( WPRM_Template_Publisher::create( $request->get_param( 'name' ), (string) $request->get_param( 'type' ), null === $content ? null : ( is_array( $content ) ? $content : false ), (string) $request->get_param( 'request' ) ) );
	}

	/**
	 * Copy a template, used nowhere.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error Response.
	 */
	public static function duplicate( $request ) {
		$draft = $request->get_param( 'draft' );
		return self::respond( WPRM_Template_Publisher::duplicate( $request['slug'], $request->get_param( 'name' ), null === $draft ? null : ( is_array( $draft ) ? $draft : false ), $request->get_param( 'session' ) ) );
	}

	/**
	 * Delete a template and give the places that use it another one.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error Response.
	 */
	public static function delete( $request ) {
		return self::respond( WPRM_Template_Publisher::delete( $request['slug'], array(
			'localTemplateId' => (string) $request->get_param( 'localTemplateId' ),
			'revision' => self::int_param( $request, 'revision' ),
			'replacements' => self::array_param( $request, 'replacements' ),
			'expectedPlaces' => self::array_param( $request, 'expectedPlaces' ),
		) ) );
	}

	/**
	 * Kind of place a template type is made for.
	 *
	 * @since 20.0.0
	 * @param string $type Template type.
	 * @return string Kind of place.
	 */
	private static function place_for_type( $type ) {
		return in_array( $type, array( 'snippet', 'roundup', 'favorites' ), true ) ? $type : 'recipe';
	}

	/**
	 * Save a draft.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error Response.
	 */
	public static function save_draft( $request ) {
		$content = $request->get_param( 'content' );
		$expect = self::expect_param( $request );
		$expect['base'] = $request->get_param( 'base' );
		return self::respond( WPRM_Template_Drafts::save(
			$request['slug'],
			is_array( $content ) ? $content : array(),
			$expect,
			$request->get_param( 'session' )
		) );
	}

	/**
	 * Keep the draft on top of the template as it is now.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error Response.
	 */
	public static function rebase_draft( $request ) {
		return self::respond( WPRM_Template_Drafts::rebase( $request['slug'], self::expect_param( $request ), $request->get_param( 'base' ) ) );
	}

	/**
	 * What publishing the draft would do.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error Response.
	 */
	public static function review( $request ) {
		$review = WPRM_Template_Publisher::review( $request['slug'], array(
			'places' => self::array_param( $request, 'places' ),
			'separateCopy' => (bool) $request->get_param( 'separateCopy' ),
		) );
		if ( is_array( $review ) ) {
			// How many recipes each kind of recipe has, so the review can say what a place reaches.
			// Not part of the review key: a new recipe does not make a review out of date.
			$review['recipeCounts'] = (object) WPRM_Template_Places::recipe_counts();
		}
		return self::respond( $review );
	}

	/**
	 * Throw a draft away.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error Response.
	 */
	public static function discard_draft( $request ) {
		return self::respond( WPRM_Template_Drafts::discard( $request['slug'], self::expect_param( $request ) ) );
	}

	/**
	 * Heartbeat of an editor session.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response Response.
	 */
	public static function presence( $request ) {
		return rest_ensure_response( array(
			'others' => WPRM_Template_Drafts::heartbeat( $request['slug'], $request->get_param( 'session' ), (bool) $request->get_param( 'leaving' ) ),
		) );
	}

	/**
	 * Publish a draft.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error Response.
	 */
	public static function publish( $request ) {
		$key = self::review_key_param( $request );
		if ( is_wp_error( $key ) ) {
			return $key;
		}
		return self::respond( WPRM_Template_Publisher::publish( $request['slug'], array(
			'reviewKey' => $key,
			'generation' => (string) $request->get_param( 'generation' ),
			'draftRevision' => self::int_param( $request, 'draftRevision' ),
			'templateRevision' => self::int_param( $request, 'templateRevision' ),
			'places' => self::array_param( $request, 'places' ),
			'expectedPlaces' => self::array_param( $request, 'expectedPlaces' ),
			'expectedSiteStyles' => self::array_param( $request, 'expectedSiteStyles' ),
			'separateCopy' => (bool) $request->get_param( 'separateCopy' ),
			'name' => sanitize_text_field( (string) $request->get_param( 'name' ) ),
			'description' => $request->get_param( 'description' ),
		) ) );
	}

	/**
	 * Saved versions of a template.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response Response.
	 */
	public static function versions( $request ) {
		return rest_ensure_response( array(
			'versions' => WPRM_Template_Publisher::get_versions( $request['slug'] ),
			'limit' => WPRM_Template_Publisher::get_versions_limit(),
		) );
	}

	/**
	 * One saved version with its content.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error Response.
	 */
	public static function version( $request ) {
		$version = WPRM_Template_Publisher::get_version( $request['id'] );
		if ( ! $version ) {
			return new WP_Error( 'wprm_template_version_missing', __( 'This saved version is no longer kept.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
		}
		return rest_ensure_response( $version );
	}

	/**
	 * Restore a saved version into the draft.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error Response.
	 */
	public static function restore( $request ) {
		return self::respond( WPRM_Template_Publisher::restore( $request['slug'], $request['id'], self::expect_param( $request, 'draftRevision' ), $request->get_param( 'session' ) ) );
	}

	/**
	 * Undo a publication.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error Response.
	 */
	public static function undo( $request ) {
		return self::respond( WPRM_Template_Publisher::undo( $request['id'] ) );
	}

	/**
	 * Addresses of the canvas and the print page for a recipe, place and source (published, draft,
	 * version or none).
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error Response.
	 */
	public static function urls( $request ) {
		$template = WPRM_Template_Drafts::get_template( $request['slug'] );
		if ( ! $template ) {
			return new WP_Error( 'wprm_template_missing', __( 'This template no longer exists.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
		}
		$recipe = $request->get_param( 'recipeId' );
		$recipe = null === $recipe ? WPRM_Template_Canvas::get_example_recipes()['chosen'] : self::recipe_param( $recipe );
		$source = sanitize_key( (string) $request->get_param( 'source' ) );
		$source = in_array( $source, array( 'published', 'draft', 'version', 'none' ), true ) ? $source : 'published';
		$version = sanitize_text_field( (string) $request->get_param( 'version' ) );
		$place = sanitize_key( (string) $request->get_param( 'place' ) );
		return rest_ensure_response( array(
			'canvasUrl' => WPRM_Template_Canvas::get_canvas_url( $template['slug'], $recipe, $place ? $place : self::place_for_type( $template['type'] ), $source, $version ),
			'printUrl' => 'recipe' === $template['type'] ? WPRM_Template_Canvas::get_print_url( $template['slug'], $recipe, 'none' === $source ? 'published' : $source, $version ) : false,
		) );
	}

	/**
	 * A post to check the draft in.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response Response.
	 */
	public static function real_post( $request ) {
		$post = self::int_param( $request, 'post' );
		$place = sanitize_key( (string) $request->get_param( 'place' ) );
		$recipe_type = sanitize_key( (string) $request->get_param( 'recipeType' ) );
		return rest_ensure_response( WPRM_Template_Canvas::get_real_post( WPRM_Template_Manager::slugify( $request['slug'] ), $place ? $place : 'recipe', $post ? $post : null, $recipe_type ? $recipe_type : 'food' ) );
	}
}

WPRM_Api_Template_Editor::init();
