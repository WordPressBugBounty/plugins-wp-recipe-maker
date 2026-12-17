<?php
/**
 * The canvas the Template Editor draws on, rendering of drafts and the private real-post preview.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/template-editor
 */

/**
 * Three ways to see a template that is not published:
 *
 * 1. The canvas: a front-end page the plugin controls (?wprm_template_canvas=<slug>), shown in an
 *    iframe in the editor. It loads the active theme's styles (stylesheets from the theme folders,
 *    global styles, the theme's font faces, the content width) and WP Recipe Maker's public assets,
 *    and nothing else: no theme header or sidebar, no other plugin's scripts or styles.
 * 2. render(): the HTML and CSS of a template rendered by PHP with a recipe, for the canvas to swap
 *    in while editing (REST route template-editor/render).
 * 3. The real-post preview: any post with ?wprm_template_preview=<slug>&_wpnonce=..., shown to the
 *    logged-in editor with the draft in place of the published template. Visitors never get it: the
 *    parameter does nothing without the capability and a valid nonce, and the page is not cached.
 *
 *    With ?wprm_template_measure=<nonce> as well, the page also reports the card's width to the
 *    editor ("Check in a real post"): the editor loads it in a frame sandboxed to scripts only, so
 *    the post runs with an opaque origin and cannot reach the editor. The only thing it can do is
 *    post that number to it.
 *
 * All three need the capability that opens the Template Editor (manage_options).
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/template-editor
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Template_Canvas {

	/**
	 * Capability needed to see drafts.
	 *
	 * @since 20.0.0
	 */
	const CAPABILITY = 'manage_options';

	/**
	 * Core style handles the canvas keeps: block styles, global styles and fonts.
	 *
	 * @since 20.0.0
	 */
	const CORE_STYLES = array( 'wp-block-library', 'wp-block-library-theme', 'classic-theme-styles', 'global-styles', 'core-block-supports', 'wp-fonts-local', 'core-block-supports-duotone', 'wp-img-auto-sizes-contain' );

	/**
	 * Styles of other plugins that template blocks need (Hubbub's save and action buttons, Grocers
	 * List's form), kept on the canvas. Other plugins' and framework plugins' styles are left out, so
	 * the canvas can differ from a live post there.
	 *
	 * @since 20.0.0
	 */
	const INTEGRATION_STYLES = array( 'dpsp-frontend-style-pro', 'social-pug-action-button-style', 'grocerslist-form-style' );

	/**
	 * User meta key (without the site prefix) of the recipe the editor shows templates with.
	 *
	 * @since 20.0.0
	 */
	const RECIPE_META = 'wprm_template_editor_recipe';

	/**
	 * Kinds of places that show on a post's own page, where "Check in a real post" can show them.
	 *
	 * @since 20.0.0
	 */
	const POST_PLACES = array( 'recipe', 'snippet', 'roundup', 'favorites' );

	/**
	 * Shortcodes and blocks that show each kind of place on a post.
	 *
	 * @since 20.0.0
	 */
	const PLACE_MARKUP = array(
		'recipe' => array( 'wprm-recipe', 'wp-recipe-maker/recipe' ),
		'snippet' => array( 'wprm-recipe-snippet', 'wp-recipe-maker/recipe-snippet' ),
		'roundup' => array( 'wprm-recipe-roundup-item', 'wp-recipe-maker/recipe-roundup-item' ),
		'favorites' => array( 'wprm-favorite-recipes' ),
	);

	/**
	 * Draft shown by the real-post preview on this request.
	 *
	 * @since 20.0.0
	 * @var   array|false
	 */
	private static $previewing = false;

	/**
	 * How many renders for the editor are running (render() can be nested through shortcodes).
	 *
	 * @since 20.0.0
	 * @var   int
	 */
	private static $rendering = 0;

	/**
	 * Whether a template is being rendered for the editor (canvas and render route). Shortcodes
	 * then show the placeholders they show in the Template Editor, so empty blocks stay visible
	 * and selectable. Not true for "Check in a real post", which shows the page as visitors get it.
	 *
	 * @since 20.0.0
	 * @return bool Whether it is.
	 */
	public static function is_rendering() {
		return 0 < self::$rendering;
	}

	/**
	 * Register hooks.
	 *
	 * @since 20.0.0
	 */
	public static function init() {
		add_action( 'template_redirect', array( __CLASS__, 'maybe_canvas' ), 0 );
		add_action( 'wp', array( __CLASS__, 'maybe_preview' ), 0 );
		// Before WPRM_Print::print_page() (init, 10).
		add_action( 'init', array( __CLASS__, 'maybe_print_preview' ), 1 );
	}

	/**
	 * Whether the current person may see drafts.
	 *
	 * @since 20.0.0
	 * @return bool Whether they may.
	 */
	public static function can_preview() {
		return is_user_logged_in() && current_user_can( self::CAPABILITY );
	}

	/**
	 * URL of the canvas page.
	 *
	 * @since 20.0.0
	 * @param string     $slug      Template slug.
	 * @param int|string $recipe_id Recipe id or 'demo'.
	 * @param string     $place     Kind of place (recipe, snippet, roundup, ...).
	 * @param string     $source    What the canvas shows first: published (default), draft,
	 *                              version (with $version) or none (an empty canvas the editor fills
	 *                              through the render route, for proposals that are not saved).
	 * @param string     $version   Saved version id for source=version.
	 * @return string URL.
	 */
	public static function get_canvas_url( $slug, $recipe_id = 'demo', $place = 'recipe', $source = 'published', $version = '' ) {
		$args = array(
			'wprm_template_canvas' => rawurlencode( $slug ),
			'recipe' => rawurlencode( (string) $recipe_id ),
			'place' => rawurlencode( $place ),
			'source' => rawurlencode( $source ),
			'_wpnonce' => wp_create_nonce( 'wprm_template_canvas' ),
		);
		if ( $version ) {
			$args['version'] = rawurlencode( $version );
		}
		return add_query_arg( $args, home_url( '/' ) );
	}

	/**
	 * What a canvas or print preview shows: the published template, its draft, a saved version, or
	 * nothing. A draft is only shown when asked for.
	 *
	 * @since 20.0.0
	 * @param array  $template Template.
	 * @param string $source   published, draft, version or none.
	 * @param string $version  Saved version id for source=version.
	 * @return array|WP_Error { content: array|null (null = the published template), siteStyles:
	 *                        array|null, empty: bool }.
	 */
	public static function get_source( $template, $source, $version = '' ) {
		switch ( $source ) {
			case 'draft':
				$draft = WPRM_Template_Drafts::get_for( $template );
				return array(
					'content' => $draft ? $draft : null,
					'siteStyles' => self::site_styles_with_draft( $draft ),
					'empty' => false,
				);
			case 'version':
				$content = WPRM_Template_Publisher::get_version_content( $version, $template );
				if ( ! $content ) {
					return new WP_Error( 'wprm_template_version_missing', __( 'This saved version is no longer kept.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
				}
				return array(
					'content' => $content,
					'siteStyles' => null,
					'empty' => false,
				);
			case 'none':
				return array(
					'content' => null,
					'siteStyles' => null,
					'empty' => true,
				);
			default:
				return array(
					'content' => null,
					'siteStyles' => null,
					'empty' => false,
				);
		}
	}

	/**
	 * URL of the real print page of a recipe, showing a template (published, draft or saved
	 * version) to the editor only. Print uses the site's print page renderer, its stylesheet and
	 * controls, as visitors get it.
	 *
	 * @since 20.0.0
	 * @param string     $slug      Template slug.
	 * @param int|string $recipe_id Recipe id (the demo recipe has no print page).
	 * @param string     $source    published, draft or version.
	 * @param string     $version   Saved version id for source=version.
	 * @return string|false URL, or false when the recipe has no print page.
	 */
	public static function get_print_url( $slug, $recipe_id, $source = 'published', $version = '' ) {
		$recipe = 'demo' === $recipe_id ? false : self::get_recipe( $recipe_id );
		if ( ! $recipe || ! method_exists( $recipe, 'print_url' ) ) {
			return false;
		}
		$url = $recipe->print_url( $slug );
		if ( ! $url ) {
			return false;
		}
		$args = array(
			'wprm_template_print' => $slug,
			'source' => $source,
			'_wpnonce' => wp_create_nonce( 'wprm_template_print' ),
		);
		if ( $version ) {
			$args['version'] = $version;
		}
		// Appended as is: add_query_arg() would encode the slash in "?wprm_print=<recipe>/<template>"
		// on sites without pretty permalinks, and the print page would no longer read it.
		return $url . ( false === strpos( $url, '?' ) ? '?' : '&' ) . http_build_query( $args, '', '&', PHP_QUERY_RFC3986 );
	}

	/**
	 * On the print page with the print preview parameters: print with the asked-for template
	 * content, for the editor only.
	 *
	 * @since 20.0.0
	 */
	public static function maybe_print_preview() {
		if ( ! isset( $_GET['wprm_template_print'] ) || is_admin() ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended
			return;
		}
		$nonce = isset( $_GET['_wpnonce'] ) ? sanitize_text_field( wp_unslash( $_GET['_wpnonce'] ) ) : '';
		if ( ! self::can_preview() || ! wp_verify_nonce( $nonce, 'wprm_template_print' ) ) {
			return;
		}
		$slug = WPRM_Template_Manager::slugify( sanitize_text_field( wp_unslash( $_GET['wprm_template_print'] ) ) );
		$template = WPRM_Template_Drafts::get_template( $slug );
		if ( ! $template || 'modern' !== $template['mode'] ) {
			return;
		}
		$source = isset( $_GET['source'] ) ? sanitize_key( wp_unslash( $_GET['source'] ) ) : 'published';
		$version = isset( $_GET['version'] ) ? sanitize_text_field( wp_unslash( $_GET['version'] ) ) : '';
		$shown = self::get_source( $template, $source, $version );
		if ( is_wp_error( $shown ) ) {
			return;
		}
		if ( null !== $shown['content'] ) {
			WPRM_Template_Manager::set_preview_template( $slug, self::draft_as_template( $template, $shown['content'] ) );
		}
		if ( null !== $shown['siteStyles'] ) {
			WPRM_Template_Site_Styles::set_override( $shown['siteStyles'] );
		}
		if ( ! defined( 'DONOTCACHEPAGE' ) ) {
			define( 'DONOTCACHEPAGE', true );
		}
		// The print page sits in the editor's frame.
		add_action( 'send_headers', 'send_frame_options_header' );
	}

	/**
	 * URL of the real-post preview.
	 *
	 * @since 20.0.0
	 * @param string $slug    Template slug.
	 * @param int    $post_id Post id.
	 * @return string|false URL or false.
	 */
	public static function get_preview_url( $slug, $post_id, $place_id = '' ) {
		$permalink = get_permalink( $post_id );
		if ( ! $permalink ) {
			return false;
		}
		$args = array(
			'wprm_template_preview' => rawurlencode( $slug ),
			'_wpnonce' => wp_create_nonce( 'wprm_template_preview' ),
		);
		if ( $place_id ) {
			$args['wprm_template_place'] = rawurlencode( $place_id );
		}
		return add_query_arg( $args, $permalink );
	}

	/**
	 * Site style values with a draft's pending changes.
	 *
	 * @since 20.0.0
	 * @param array|false $draft Draft.
	 * @return array|null Values, or null when the draft changes none.
	 */
	public static function site_styles_with_draft( $draft ) {
		if ( ! $draft || empty( $draft['siteStyles'] ) ) {
			return null;
		}
		$values = WPRM_Template_Site_Styles::get();
		foreach ( $draft['siteStyles'] as $role => $value ) {
			if ( '' === $value ) {
				unset( $values[ $role ] );
			} else {
				$values[ $role ] = $value;
			}
		}
		return $values;
	}

	/**
	 * Settings with a draft's pending place changes ("@template" is the draft's template).
	 *
	 * @since 20.0.0
	 * @param array|false $draft    Draft.
	 * @param array       $template Template the draft is for.
	 * @return array Setting id => value (empty when the draft changes no place).
	 */
	public static function pending_place_settings( $draft, $template ) {
		if ( ! $draft || empty( $draft['places'] ) ) {
			return array();
		}
		$settings = WPRM_Template_Places::validate_changes( $draft['places'], $template );
		if ( is_wp_error( $settings ) ) {
			return array();
		}
		foreach ( $settings as $setting => $value ) {
			if ( WPRM_Template_Publisher::THIS_TEMPLATE === $value ) {
				$settings[ $setting ] = $template['slug'];
			}
		}
		return $settings;
	}

	/**
	 * The template a draft would publish, for rendering in its place.
	 *
	 * @since 20.0.0
	 * @param array $template Published template (from WPRM_Template_Drafts::get_template()).
	 * @param array $content  Draft content: name, html, css, fonts.
	 * @return array Template.
	 */
	public static function draft_as_template( $template, $content ) {
		// A built-in template loads the bundled fonts its CSS uses; keep doing that for its draft,
		// also when the draft's list holds only the font changed last.
		$fonts = WPRM_Template_Fonts::complete_font_list( $template, isset( $content['fonts'] ) ? $content['fonts'] : array(), $content['css'] );
		return array_merge( $template, array(
			'mode' => 'modern',
			'location' => 'database',
			'name' => isset( $content['name'] ) && '' !== $content['name'] ? $content['name'] : $template['name'],
			'html' => $content['html'],
			'css' => $content['css'],
			'fonts' => $fonts,
		) );
	}

	/**
	 * Manager template type for a kind of place.
	 *
	 * @since 20.0.0
	 * @param string $place Kind of place.
	 * @return string Template type for WPRM_Template_Manager::get_template().
	 */
	private static function manager_type( $place ) {
		$kinds = WPRM_Template_Places::get_kinds();
		return isset( $kinds[ $place ] ) && $kinds[ $place ]['managerType'] ? $kinds[ $place ]['managerType'] : 'single';
	}

	/**
	 * Render a template (or draft content for it) with a recipe.
	 *
	 * @since 20.0.0
	 * @param string     $slug        Template slug.
	 * @param array|null $content     Draft content to render instead of the stored template, or null.
	 * @param int|string $recipe_id   Recipe id or 'demo'.
	 * @param string     $place       Kind of place. Snippets show above post text, a roundup item
	 *                                shows twice with text around it, a favorites card in a favorites
	 *                                list, as on the front end.
	 * @param array|null $site_styles Site style changes (role => value, '' to unset), applied on top
	 *                                of the stored values, or null for the stored values.
	 * @return array|WP_Error { html, css }.
	 */
	public static function render( $slug, $content, $recipe_id, $place = 'recipe', $site_styles = null ) {
		// A WPRM Kitchen design ("kitchen:<templateId>"): drawn from the copy of Kitchen's catalog, like a draft is,
		// and never changed, saved or used here.
		$design = null;
		if ( 0 === strpos( (string) $slug, 'kitchen:' ) ) {
			if ( null !== $content ) {
				return new WP_Error( 'wprm_template_invalid', __( 'A WPRM Kitchen design cannot be changed here.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
			}
			$design = self::kitchen_design( $slug );
			if ( is_wp_error( $design ) ) {
				return $design;
			}
			$slug = $design['slug'];
		}
		$template = $design ? $design : WPRM_Template_Drafts::get_template( $slug );
		if ( ! $template || 'modern' !== $template['mode'] ) {
			return new WP_Error( 'wprm_template_missing', __( 'This template no longer exists.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
		}
		$recipe = self::get_recipe( $recipe_id );
		if ( ! $recipe ) {
			return new WP_Error( 'wprm_template_recipe_missing', __( 'This recipe cannot be shown.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
		}

		if ( null !== $content ) {
			$content = WPRM_Template_Drafts::sanitize_content( array_intersect_key( $content, array_flip( array( 'name', 'html', 'css', 'fonts' ) ) ) );
			if ( is_wp_error( $content ) ) {
				return $content;
			}
			$content = array_merge( array( 'name' => '', 'html' => '', 'css' => '' ), $content );
		}
		$values = null;
		if ( null !== $site_styles ) {
			$changes = WPRM_Template_Site_Styles::validate_changes( $site_styles );
			if ( is_wp_error( $changes ) ) {
				return $changes;
			}
			// Changes on top of the stored values, the way publishing writes them.
			$values = WPRM_Template_Site_Styles::get();
			foreach ( $changes as $role => $value ) {
				if ( '' === $value ) {
					unset( $values[ $role ] );
				} else {
					$values[ $role ] = $value;
				}
			}
		}
		return self::render_with_values( $slug, $content, $recipe_id, $place, $values, $design );
	}

	/**
	 * A WPRM Kitchen design to draw, from the copy of Kitchen's catalog.
	 *
	 * @since 20.0.0
	 * @param string $reference "kitchen:<templateId>".
	 * @return array|WP_Error Template, or an error.
	 */
	private static function kitchen_design( $reference ) {
		if ( ! class_exists( 'WPRM_Kitchen_Designs' ) ) {
			// Loaded in wp-admin only; the editor's routes run in REST requests.
			require_once WPRM_DIR . 'includes/admin/class-wprm-kitchen-designs.php';
		}
		return WPRM_Kitchen_Designs::get_preview_template( $reference );
	}

	/**
	 * Render a template (or content for it) with a recipe and complete site style values.
	 *
	 * @since 20.0.0
	 * @param string     $slug      Template slug.
	 * @param array|null $content   Sanitised content, or null for the stored template.
	 * @param int|string $recipe_id Recipe id or 'demo'.
	 * @param string     $place     Kind of place.
	 * @param array|null $values    Site style values to use instead of the stored ones, or null.
	 * @param array|null $design    A WPRM Kitchen design to draw (never saved), or null.
	 * @return array|WP_Error { html, css }.
	 */
	private static function render_with_values( $slug, $content, $recipe_id, $place, $values, $design = null ) {
		$template = $design ? $design : WPRM_Template_Drafts::get_template( $slug );
		if ( ! $template || 'modern' !== $template['mode'] ) {
			return new WP_Error( 'wprm_template_missing', __( 'This template no longer exists.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
		}
		$recipe = self::get_recipe( $recipe_id );
		if ( ! $recipe ) {
			return new WP_Error( 'wprm_template_recipe_missing', __( 'This recipe cannot be shown.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
		}
		$site_styles = $values;
		if ( $design ) {
			// For this render only, under the design's own slug (its CSS is written for it).
			WPRM_Template_Manager::set_preview_template( $template['slug'], $template );
		} elseif ( null !== $content ) {
			$content = array_merge( array( 'name' => '', 'html' => '', 'css' => '' ), $content );
			$template = self::draft_as_template( $template, $content );
			WPRM_Template_Manager::set_preview_template( $template['slug'], $template );
		}
		if ( null !== $site_styles ) {
			WPRM_Template_Site_Styles::set_override( $site_styles );
		}

		self::$rendering++;
		try {
			$html = self::render_place( $template, $recipe, $place );
			$css = WPRM_Template_Manager::get_template_css( $template );
		} finally {
			self::$rendering--;
			WPRM_Template_Manager::clear_preview_templates();
			WPRM_Template_Manager::reset_cache();
			WPRM_Template_Site_Styles::set_override( null );
		}

		return array(
			'html' => $html,
			'css' => $css,
		);
	}

	/**
	 * A template rendered in its place, the way the front end shows it there.
	 *
	 * @since 20.0.0
	 * @param array       $template Template (the draft when rendering one).
	 * @param WPRM_Recipe $recipe   Recipe.
	 * @param string      $place    Kind of place.
	 * @return string HTML.
	 */
	private static function render_place( $template, $recipe, $place ) {
		$type = self::manager_type( $place );
		$slug = $template['slug'];
		$paragraph = function( $text, $class = '' ) {
			return '<p class="wprm-template-canvas-context' . ( $class ? ' ' . esc_attr( $class ) : '' ) . '">' . esc_html( $text ) . '</p>';
		};
		$second = self::get_second_recipe( $recipe );

		switch ( $place ) {
			case 'snippet':
				// The buttons sit above the post's text, with a recipe card further down to jump to.
				$html = WPRM_Template_Manager::get_template( $recipe, $type, $slug );
				$html .= $paragraph( __( 'This is where your post starts. Top-of-post buttons appear above the text, so visitors can jump to the recipe or print it straight away.', 'wp-recipe-maker' ) );
				$html .= $paragraph( __( 'A few more paragraphs of your post would follow here, with photos and tips, before the recipe card.', 'wp-recipe-maker' ) );
				$html .= '<div id="wprm-recipe-container-' . esc_attr( $recipe->id() ) . '" class="wprm-template-canvas-recipe-box">';
				$html .= $paragraph( __( 'The recipe card of this post.', 'wp-recipe-maker' ) );
				$html .= '<p id="wprm-recipe-video-container-' . esc_attr( $recipe->id() ) . '" class="wprm-template-canvas-context">' . esc_html__( 'Its video.', 'wp-recipe-maker' ) . '</p>';
				$html .= '</div>';
				return $html;
			case 'roundup':
				// Two items, as in a roundup post.
				$html = '';
				foreach ( array( $recipe, $second ) as $index => $item ) {
					$html .= '<h2 class="wprm-template-canvas-context">' . esc_html( 0 === $index ? __( 'The first recipe of your roundup', 'wp-recipe-maker' ) : __( 'The second recipe', 'wp-recipe-maker' ) ) . '</h2>';
					$html .= $paragraph( 0 === $index ? __( 'A roundup post has a few words about each recipe, followed by the roundup item.', 'wp-recipe-maker' ) : __( 'Every recipe in the roundup uses the same template.', 'wp-recipe-maker' ) );
					if ( is_numeric( $item->id() ) && $item->id() > 0 ) {
						$html .= do_shortcode( '[wprm-recipe-roundup-item id="' . intval( $item->id() ) . '" template="' . esc_attr( $slug ) . '"]' );
					} else {
						$html .= str_replace( 'class="wprm-recipe wprm-recipe-template-', 'class="wprm-recipe wprm-recipe-roundup-item wprm-recipe-template-', WPRM_Template_Manager::get_template( $item, $type, $slug ) );
					}
				}
				return $html;
			case 'favorites':
				// Cards in a favorites list.
				$html = $paragraph( __( 'Visitors see their saved recipes as a list of these cards.', 'wp-recipe-maker' ) );
				$html .= '<div class="wprm-favorite-recipes-list">';
				foreach ( array( $recipe, $second ) as $item ) {
					$html .= '<div id="wprm-recipe-container-' . esc_attr( $item->id() ) . '" class="wprm-recipe-container wprm-favorite-recipes-item" data-recipe-id="' . esc_attr( $item->id() ) . '" data-servings="' . esc_attr( $item->servings() ) . '">';
					$html .= WPRM_Template_Manager::get_template( $item, $type, $slug );
					$html .= '</div>';
				}
				$html .= '</div>';
				return $html;
			default:
				return WPRM_Template_Manager::get_template( $recipe, $type, $slug );
		}
	}

	/**
	 * Another recipe to show next to the chosen one (roundup and favorites previews).
	 *
	 * @since 20.0.0
	 * @param WPRM_Recipe $recipe The chosen recipe.
	 * @return WPRM_Recipe Another recipe, or the same one when the site has no other.
	 */
	private static function get_second_recipe( $recipe ) {
		$examples = self::get_example_recipes();
		foreach ( array( 'usual', 'long', 'noPhoto' ) as $key ) {
			$id = $examples[ $key ];
			if ( $id && 'demo' !== $id && intval( $id ) !== intval( $recipe->id() ) ) {
				$other = self::get_recipe( $id );
				if ( $other ) {
					return $other;
				}
			}
		}
		return $recipe;
	}

	/**
	 * A recipe the editor may show.
	 *
	 * @since 20.0.0
	 * @param int|string $recipe_id Recipe id or 'demo'.
	 * @return WPRM_Recipe|false Recipe.
	 */
	private static function get_recipe( $recipe_id ) {
		if ( 'demo' === $recipe_id ) {
			return WPRM_Recipe_Manager::get_recipe( 'demo' );
		}
		$recipe_id = intval( $recipe_id );
		if ( ! $recipe_id || WPRM_POST_TYPE !== get_post_type( $recipe_id ) || ! current_user_can( 'read_post', $recipe_id ) ) {
			return false;
		}
		return WPRM_Recipe_Manager::get_recipe( $recipe_id );
	}

	/**
	 * Recipe types a place can be for.
	 *
	 * @since 20.0.0
	 * @var array
	 */
	const RECIPE_TYPES = array( 'food', 'howto', 'other' );

	/**
	 * Recipes to show a template with, for each recipe type: the one chosen before for places of
	 * that type, a usual one (the latest published recipe of that type, one with a photo when
	 * there is one), one with a long name and one without a photo. The top level holds the food
	 * recipe ones.
	 *
	 * Until a person chooses a recipe, the one picked in Settings > Template Editor > Default
	 * Preview Recipe is shown for places of its type. That setting's own default (the demo
	 * recipe) means nothing was picked: the usual recipe is shown.
	 *
	 * @since 20.0.0
	 * @return array { chosen, usual, long, noPhoto, byType: { type: { chosen, usual, long, noPhoto } }, names (id => title), hasRecipes }.
	 */
	public static function get_example_recipes() {
		$choices = self::chosen_recipes();
		$site_choice = self::site_recipe();
		// With a photo first: most templates show one. A site whose recipes have no photos yet
		// still shows its own recipes, not the demo.
		$any_photo = self::latest_recipe( '', true );
		$any = $any_photo ? $any_photo : self::latest_recipe( '', false );
		$by_type = array();
		foreach ( self::RECIPE_TYPES as $type ) {
			// A type without recipes of its own shows the latest recipe of any type.
			$usual = self::latest_recipe( $type, true );
			$usual = $usual ? $usual : self::latest_recipe( $type, false );
			$usual = $usual ? $usual : ( $any ? $any : 'demo' );
			$long = self::latest_recipe( $type, false, 'long' );
			$no_photo = self::latest_recipe( $type, false, 'noPhoto' );
			$chosen = isset( $choices[ $type ] ) ? $choices[ $type ] : false;
			if ( ! $chosen && $site_choice && $type === self::recipe_type( $site_choice ) ) {
				$chosen = $site_choice;
			}
			$by_type[ $type ] = array(
				'chosen' => $chosen && ( 'demo' === $chosen || self::get_recipe( $chosen ) ) ? $chosen : $usual,
				'usual' => $usual,
				'long' => $long ? $long : $usual,
				'noPhoto' => $no_photo ? $no_photo : false,
			);
		}

		$recipes = $by_type['food'];
		$recipes['byType'] = $by_type;

		// Names to show in "Shown with".
		$names = array( 'demo' => __( 'Demo recipe', 'wp-recipe-maker' ) );
		foreach ( $by_type as $examples ) {
			foreach ( $examples as $recipe_id ) {
				if ( $recipe_id && 'demo' !== $recipe_id && ! isset( $names[ $recipe_id ] ) ) {
					$names[ $recipe_id ] = get_the_title( $recipe_id );
				}
			}
		}
		$recipes['names'] = (object) $names;
		$recipes['hasRecipes'] = (bool) $any;
		return $recipes;
	}

	/**
	 * The recipe picked in Settings > Template Editor > Default Preview Recipe, when it is a
	 * published recipe of this site.
	 *
	 * @since 20.0.0
	 * @return int|false Recipe id.
	 */
	private static function site_recipe() {
		$value = WPRM_Settings::get( 'template_editor_preview_recipe' );
		$recipe_id = intval( is_array( $value ) && isset( $value['id'] ) ? $value['id'] : $value );
		return $recipe_id && WPRM_POST_TYPE === get_post_type( $recipe_id ) && 'publish' === get_post_status( $recipe_id ) ? $recipe_id : false;
	}

	/**
	 * The latest published recipe of a type.
	 *
	 * @since 20.0.0
	 * @param string $type Recipe type, or '' for any.
	 * @param bool   $photo Only recipes with a photo.
	 * @param string $kind 'latest', 'long' (the longest name) or 'noPhoto' (the latest without a photo).
	 * @return int|false Recipe id.
	 */
	private static function latest_recipe( $type, $photo, $kind = 'latest' ) {
		global $wpdb;
		$joins = '';
		$where = $wpdb->prepare( 'p.post_type = %s AND p.post_status = %s', WPRM_POST_TYPE, 'publish' );
		if ( $type ) {
			// Recipes without a type are food recipes.
			$joins .= " LEFT JOIN {$wpdb->postmeta} t ON t.post_id = p.ID AND t.meta_key = 'wprm_type'";
			$where .= 'food' === $type ? " AND ( t.meta_value IS NULL OR t.meta_value = '' OR t.meta_value = 'food' )" : $wpdb->prepare( ' AND t.meta_value = %s', $type );
		}
		if ( $photo || 'noPhoto' === $kind ) {
			$joins .= " LEFT JOIN {$wpdb->postmeta} m ON m.post_id = p.ID AND m.meta_key = '_thumbnail_id'";
			$where .= 'noPhoto' === $kind ? " AND ( m.meta_value IS NULL OR m.meta_value = '' OR m.meta_value = '0' )" : " AND m.meta_value IS NOT NULL AND m.meta_value <> '' AND m.meta_value <> '0'";
		}
		$order = 'long' === $kind ? 'CHAR_LENGTH(p.post_title) DESC' : 'p.post_date DESC';
		// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Joins and conditions are fixed or prepared above.
		$id = $wpdb->get_var( "SELECT p.ID FROM {$wpdb->posts} p{$joins} WHERE {$where} ORDER BY {$order} LIMIT 1" );
		return $id ? intval( $id ) : false;
	}

	/**
	 * The recipes this person chose to show templates with, by recipe type.
	 *
	 * @since 20.0.0
	 * @return array Recipe type => recipe id or 'demo'.
	 */
	private static function chosen_recipes() {
		$stored = get_user_meta( get_current_user_id(), self::recipe_meta_key(), true );
		if ( is_array( $stored ) ) {
			return array_intersect_key( $stored, array_flip( self::RECIPE_TYPES ) );
		}
		// A single choice from before: it counts for the type of its recipe.
		if ( $stored ) {
			return array( 'demo' === $stored ? 'food' : self::recipe_type( $stored ) => $stored );
		}
		return array();
	}

	/**
	 * Type of a recipe.
	 *
	 * @since 20.0.0
	 * @param int $recipe_id Recipe id.
	 * @return string Recipe type.
	 */
	public static function recipe_type( $recipe_id ) {
		$type = get_post_meta( intval( $recipe_id ), 'wprm_type', true );
		return in_array( $type, self::RECIPE_TYPES, true ) ? $type : 'food';
	}

	/**
	 * Remember the recipe someone chose to show templates with, for places of one recipe type.
	 *
	 * @since 20.0.0
	 * @param int|string $recipe_id Recipe id or 'demo'.
	 * @param string     $type Recipe type of the places it was chosen for; the recipe's own type when empty.
	 * @return bool Whether it was a recipe that can be shown.
	 */
	public static function choose_recipe( $recipe_id, $type = '' ) {
		if ( ! self::get_recipe( $recipe_id ) ) {
			return false;
		}
		if ( ! in_array( $type, self::RECIPE_TYPES, true ) ) {
			$type = 'demo' === $recipe_id ? 'food' : self::recipe_type( $recipe_id );
		}
		$choices = self::chosen_recipes();
		$choices[ $type ] = 'demo' === $recipe_id ? 'demo' : intval( $recipe_id );
		update_user_meta( get_current_user_id(), self::recipe_meta_key(), $choices );
		return true;
	}

	/**
	 * User meta key of the chosen recipe, for this site: recipe ids of one site of a network mean
	 * nothing on another.
	 *
	 * @since 20.0.0
	 * @return string Meta key.
	 */
	public static function recipe_meta_key() {
		global $wpdb;
		return $wpdb->get_blog_prefix() . self::RECIPE_META;
	}

	/**
	 * Width of the theme's content column, in CSS.
	 *
	 * @since 20.0.0
	 * @return string|false Width or false.
	 */
	public static function get_content_width() {
		if ( function_exists( 'wp_is_block_theme' ) && wp_is_block_theme() && function_exists( 'wp_get_global_settings' ) ) {
			$size = wp_get_global_settings( array( 'layout', 'contentSize' ) );
			if ( is_string( $size ) && '' !== $size ) {
				return $size;
			}
		}
		return ! empty( $GLOBALS['content_width'] ) ? intval( $GLOBALS['content_width'] ) . 'px' : false;
	}

	/**
	 * Width of the theme's content column in pixels, when the theme says it in pixels.
	 *
	 * @since 20.0.0
	 * @return int Width, or 0 when the theme sets none (or not in pixels).
	 */
	public static function get_content_width_px() {
		$width = self::get_content_width();
		if ( is_string( $width ) && preg_match( '/^\s*(\d+(?:\.\d+)?)px\s*$/', $width, $match ) ) {
			return (int) round( floatval( $match[1] ) );
		}
		return 0;
	}

	/**
	 * Output the canvas page when asked for, and stop.
	 *
	 * @since 20.0.0
	 */
	public static function maybe_canvas() {
		if ( ! isset( $_GET['wprm_template_canvas'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended
			return;
		}
		$nonce = isset( $_GET['_wpnonce'] ) ? sanitize_text_field( wp_unslash( $_GET['_wpnonce'] ) ) : '';
		if ( ! self::can_preview() || ! wp_verify_nonce( $nonce, 'wprm_template_canvas' ) ) {
			wp_die( esc_html__( 'Only people who may edit templates can see this page.', 'wp-recipe-maker' ), 403 );
		}

		$slug = WPRM_Template_Manager::slugify( sanitize_text_field( wp_unslash( $_GET['wprm_template_canvas'] ) ) );
		$recipe_id = isset( $_GET['recipe'] ) ? sanitize_key( wp_unslash( $_GET['recipe'] ) ) : 'demo';
		$place = isset( $_GET['place'] ) ? sanitize_key( wp_unslash( $_GET['place'] ) ) : 'recipe';

		// What the editor asked for: the published template unless it asks for the draft, a saved
		// version, or an empty canvas to fill itself.
		$template = WPRM_Template_Drafts::get_template( $slug );
		$source = isset( $_GET['source'] ) ? sanitize_key( wp_unslash( $_GET['source'] ) ) : 'published';
		$version = isset( $_GET['version'] ) ? sanitize_text_field( wp_unslash( $_GET['version'] ) ) : '';
		$shown = $template ? self::get_source( $template, $source, $version ) : new WP_Error( 'wprm_template_missing', __( 'This template no longer exists.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
		if ( is_wp_error( $shown ) ) {
			$rendered = $shown;
		} elseif ( $shown['empty'] ) {
			$rendered = array(
				'html' => '',
				'css' => '',
			);
		} else {
			$rendered = self::render_with_values( $slug, $shown['content'], $recipe_id, $place, $shown['siteStyles'] );
		}

		nocache_headers();
		header( 'X-Robots-Tag: noindex, nofollow' );
		if ( ! defined( 'DONOTCACHEPAGE' ) ) {
			define( 'DONOTCACHEPAGE', true );
		}
		send_frame_options_header();
		show_admin_bar( false );
		self::limit_assets();

		// The demo recipe is no recipe on the site, so the card's scripts cannot ask for its data:
		// given here, as the unsaved recipe preview does, so its servings and units can be tried.
		// After the rendering above: getting the demo recipe makes it the current recipe.
		$demo_recipe = WPRM_Recipe_Manager::get_recipe( 'demo' );
		$demo_data = $demo_recipe ? $demo_recipe->get_data_frontend() : false;

		$content_width = self::get_content_width();
		$is_block_theme = function_exists( 'wp_is_block_theme' ) && wp_is_block_theme();
		require WPRM_DIR . 'templates/admin/template-editor-canvas.php';
		exit;
	}

	/**
	 * Keep only theme, core and WP Recipe Maker assets, and only the head output they need.
	 *
	 * @since 20.0.0
	 */
	public static function limit_assets() {
		// Other plugins print into the head and footer; only keep what renders styles and fonts.
		remove_all_actions( 'wp_head' );
		remove_all_actions( 'wp_footer' );
		add_action( 'wp_head', 'wp_enqueue_scripts', 1 );
		add_action( 'wp_head', 'wp_print_styles', 8 );
		add_action( 'wp_head', 'wp_print_head_scripts', 9 );
		if ( function_exists( 'wp_print_font_faces' ) ) {
			add_action( 'wp_head', 'wp_print_font_faces', 50 );
		}
		add_action( 'wp_head', 'wp_custom_css_cb', 101 );
		// The script that gives the card its width classes (wprm-max-600 and the like), as on the
		// front end: without it, columns that stack in a narrow card stay side by side and overflow.
		if ( class_exists( 'WPRM_Template_Conditions' ) ) {
			add_action( 'wp_head', array( 'WPRM_Template_Conditions', 'size_conditions_js' ), 5 );
		}
		add_action( 'wp_footer', 'wp_print_footer_scripts', 20 );
		if ( function_exists( 'wp_enqueue_stored_styles' ) ) {
			add_action( 'wp_footer', 'wp_enqueue_stored_styles', 1 );
		}

		// WP Recipe Maker's own assets, whatever the page.
		add_action( 'wp_enqueue_scripts', array( 'WPRM_Assets', 'load' ), 1000 );
		add_action( 'wp_enqueue_scripts', array( __CLASS__, 'use_modern_public_css' ), 1001 );
		add_action( 'wp_enqueue_scripts', array( __CLASS__, 'enqueue_integration_styles' ), 1001 );
		add_action( 'wp_enqueue_scripts', array( __CLASS__, 'dequeue_foreign_assets' ), PHP_INT_MAX );
		add_action( 'wp_print_styles', array( __CLASS__, 'dequeue_foreign_assets' ), 0 );
		add_action( 'wp_print_footer_scripts', array( __CLASS__, 'dequeue_foreign_assets' ), 0 );
	}

	/**
	 * Whether an asset is the theme's, core's or WP Recipe Maker's.
	 *
	 * @since 20.0.0
	 * @param string          $handle Handle.
	 * @param _WP_Dependency  $asset  Asset.
	 * @param bool            $style  Whether it is a style.
	 * @return bool Whether to keep it.
	 */
	private static function keep_asset( $handle, $asset, $style ) {
		if ( 0 === strpos( $handle, 'wprm' ) ) {
			return true;
		}
		if ( ! $style ) {
			// No scripts besides WP Recipe Maker's and what they depend on (checked by the caller).
			return false;
		}
		if ( in_array( $handle, self::CORE_STYLES, true ) || 0 === strpos( $handle, 'wp-block-' ) || in_array( $handle, self::get_integration_styles(), true ) ) {
			return true;
		}
		$src = is_string( $asset->src ) ? $asset->src : '';
		foreach ( array( get_template_directory_uri(), get_stylesheet_directory_uri() ) as $theme_uri ) {
			if ( $src && 0 === strpos( set_url_scheme( $src ), set_url_scheme( $theme_uri ) ) ) {
				return true;
			}
		}
		// Inline-only styles a theme adds (no src) for its own handles.
		return ! $src && false !== strpos( $handle, get_stylesheet() );
	}

	/**
	 * Style handles of other plugins the canvas keeps.
	 *
	 * @since 20.0.0
	 * @return array Handles.
	 */
	public static function get_integration_styles() {
		return array_values( array_filter( (array) apply_filters( 'wprm_template_canvas_style_handles', self::INTEGRATION_STYLES ), 'is_string' ) );
	}

	/**
	 * The canvas shows the templates of the Template Editor, which are modern templates, so it
	 * needs the modern public CSS also on a site that shows legacy templates to its readers.
	 *
	 * @since 20.0.0
	 */
	public static function use_modern_public_css() {
		$styles = wp_styles();
		if ( isset( $styles->registered['wprm-public'] ) ) {
			$styles->registered['wprm-public']->src = WPRM_URL . 'dist/public-modern.css';
		}
	}

	/**
	 * Load the integration styles that are registered (the old Template Editor does the same).
	 *
	 * @since 20.0.0
	 */
	public static function enqueue_integration_styles() {
		foreach ( self::get_integration_styles() as $handle ) {
			if ( isset( wp_styles()->registered[ $handle ] ) ) {
				wp_enqueue_style( $handle );
			}
		}
	}

	/**
	 * Dequeue everything that is not the theme's, core's or WP Recipe Maker's.
	 *
	 * @since 20.0.0
	 */
	public static function dequeue_foreign_assets() {
		foreach ( array( true, false ) as $style ) {
			$registry = $style ? wp_styles() : wp_scripts();
			$keep = array();
			foreach ( $registry->queue as $handle ) {
				$asset = isset( $registry->registered[ $handle ] ) ? $registry->registered[ $handle ] : null;
				if ( $asset && self::keep_asset( $handle, $asset, $style ) ) {
					$keep[] = $handle;
				}
			}
			// Dependencies of what is kept load anyway; everything else goes.
			$registry->queue = $keep;
		}
	}

	/**
	 * On a real post with the preview parameter: show the draft in place of the published template,
	 * to its editor only.
	 *
	 * @since 20.0.0
	 */
	public static function maybe_preview() {
		if ( ! isset( $_GET['wprm_template_preview'] ) || is_admin() ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended
			return;
		}
		$nonce = isset( $_GET['_wpnonce'] ) ? sanitize_text_field( wp_unslash( $_GET['_wpnonce'] ) ) : '';
		if ( ! self::can_preview() || ! wp_verify_nonce( $nonce, 'wprm_template_preview' ) ) {
			// Visitors and expired links get the page as everyone sees it.
			return;
		}
		$slug = WPRM_Template_Manager::slugify( sanitize_text_field( wp_unslash( $_GET['wprm_template_preview'] ) ) );
		$place_id = isset( $_GET['wprm_template_place'] ) ? sanitize_text_field( wp_unslash( $_GET['wprm_template_place'] ) ) : '';
		$template = WPRM_Template_Drafts::get_template( $slug );
		if ( ! $template ) {
			return;
		}
		$draft = WPRM_Template_Drafts::get_for( $template );

		nocache_headers();
		if ( ! defined( 'DONOTCACHEPAGE' ) ) {
			define( 'DONOTCACHEPAGE', true );
		}
		add_filter( 'wp_robots', 'wp_robots_no_robots' );

		$check = self::check_post( $template, $draft, $place_id, get_queried_object_id() );
		if ( $draft ) {
			WPRM_Template_Manager::set_preview_template( $slug, self::draft_as_template( $template, $draft ) );

			// "Used for" changes in the draft.
			$settings = self::pending_place_settings( $draft, $template );
			if ( $settings ) {
				add_filter( 'wprm_settings', function( $values ) use ( $settings ) {
					return array_merge( $values, $settings );
				} );
				WPRM_Settings::reset_cache();
			}
			$site_styles = self::site_styles_with_draft( $draft );
			if ( null !== $site_styles ) {
				WPRM_Template_Site_Styles::set_override( $site_styles );
			}
		}

		self::$previewing = array(
			'slug' => $slug,
			'name' => $template['name'],
			'hasDraft' => (bool) $draft,
			// Only claim to show the draft when this page shows the template in that place.
			'showsTemplate' => $check['showsTemplate'],
			'verdict' => $check['verdict'],
			'reason' => $check['reason'],
		);
		add_action( 'wp_footer', array( __CLASS__, 'preview_notice' ), 1000 );
		add_action( 'admin_bar_menu', array( __CLASS__, 'preview_admin_bar' ), 1000 );

		$measure = isset( $_GET['wprm_template_measure'] ) ? sanitize_text_field( wp_unslash( $_GET['wprm_template_measure'] ) ) : '';
		if ( $measure && wp_verify_nonce( $measure, 'wprm_template_measure_' . $slug ) ) {
			add_action( 'wp_footer', array( __CLASS__, 'measure_reporter' ), 1001 );
		}
	}

	/**
	 * On a real-post preview opened to be measured: a small script that posts the card's width and
	 * the window's width to the editor that opened it, once the page is parsed and its stylesheets
	 * are in (0 when the page has no card). It sends numbers only, to the admin's origin only.
	 *
	 * @since 20.0.0
	 */
	public static function measure_reporter() {
		if ( ! self::$previewing ) {
			return;
		}
		$admin = wp_parse_url( admin_url() );
		$origin = $admin['scheme'] . '://' . $admin['host'] . ( isset( $admin['port'] ) ? ':' . $admin['port'] : '' );
		$selector = '.wprm-recipe-template-' . self::$previewing['slug'];
		?>
<script>
( function() {
	var selector = <?php echo wp_json_encode( $selector ); ?>, origin = <?php echo wp_json_encode( $origin ); ?>, tries = 0;
	function measure() {
		var waiting = Array.prototype.some.call( document.querySelectorAll( 'link[rel="stylesheet"]' ), function( link ) { return ! link.sheet; } );
		if ( waiting && tries++ < 75 ) {
			return setTimeout( measure, 200 );
		}
		var card = document.querySelector( selector ) || document.querySelector( '.wprm-recipe' );
		var width = card ? Math.round( card.getBoundingClientRect().width ) : 0;
		try {
			window.parent.postMessage( { type: 'wprm-template-measure', width: width, window: window.innerWidth }, origin );
		} catch ( error ) {}
	}
	if ( 'loading' === document.readyState ) {
		document.addEventListener( 'DOMContentLoaded', measure );
	} else {
		measure();
	}
} )();
</script>
		<?php
	}

	/**
	 * Whether this request shows a draft (real-post preview).
	 *
	 * @since 20.0.0
	 * @return array|false Preview details.
	 */
	public static function get_previewing() {
		return self::$previewing;
	}

	/**
	 * Notice at the bottom of a real-post preview.
	 *
	 * @since 20.0.0
	 */
	public static function preview_notice() {
		if ( ! self::$previewing ) {
			return;
		}
		if ( 'unverified' === self::$previewing['verdict'] ) {
			$message = 'page-builder' === self::$previewing['reason']
				/* translators: %s: template name. */
				? sprintf( __( 'This page is built with a page builder, so it could not be checked whether it shows "%s" here. If it does, you see your draft; visitors still see the published template.', 'wp-recipe-maker' ), self::$previewing['name'] )
				/* translators: %s: template name. */
				: sprintf( __( 'This page adds "%s" automatically, so it could not be checked from its content. If it shows here, you see your draft; visitors still see the published template.', 'wp-recipe-maker' ), self::$previewing['name'] );
		} elseif ( ! self::$previewing['showsTemplate'] ) {
			$message = 'place-not-on-post' === self::$previewing['reason']
				/* translators: %s: template name. */
				? sprintf( __( '"%s" is not shown on a post\'s page in this place. This is the page as visitors see it.', 'wp-recipe-maker' ), self::$previewing['name'] )
				/* translators: %s: template name. */
				: sprintf( __( 'This page does not show "%s" in this place, so your draft is not visible here. This is the page as visitors see it.', 'wp-recipe-maker' ), self::$previewing['name'] );
		} elseif ( self::$previewing['hasDraft'] ) {
			/* translators: %s: template name. */
			$message = sprintf( __( 'You are looking at your draft of "%s". Only you see this; visitors still see the published template.', 'wp-recipe-maker' ), self::$previewing['name'] );
		} else {
			/* translators: %s: template name. */
			$message = sprintf( __( '"%s" has no draft: this is the published template, as visitors see it.', 'wp-recipe-maker' ), self::$previewing['name'] );
		}
		echo '<div class="wprm-template-preview-notice" role="status" style="position:fixed;left:16px;right:16px;bottom:16px;z-index:100000;padding:12px 16px;border-radius:8px;background:#1e1e1e;color:#fff;font:14px/1.4 -apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.25);">' . esc_html( $message ) . '</div>';
	}

	/**
	 * Admin bar item on a real-post preview.
	 *
	 * @since 20.0.0
	 * @param WP_Admin_Bar $admin_bar Admin bar.
	 */
	public static function preview_admin_bar( $admin_bar ) {
		if ( ! self::$previewing ) {
			return;
		}
		$admin_bar->add_node( array(
			'id' => 'wprm-template-preview',
			'title' => esc_html__( 'Template draft preview', 'wp-recipe-maker' ),
			'href' => admin_url( 'admin.php?page=wprm_template_editor' ),
		) );
	}

	/**
	 * Whether a post shows a template in a place, with the draft's pending place changes. Reads the
	 * recipe cards, top-of-post buttons, roundup items, saved roundup lists and favorites lists in
	 * the post's content, and for each one works out the template it renders: its own choice, the
	 * list's choice, or the place's template for the recipe's type.
	 *
	 * The answer is one of:
	 * - shown: at least one of them renders the template;
	 * - not-shown: none does (reason: place-not-on-post, other-recipe-type,
	 *   place-shows-other-template or post-chooses-other-template);
	 * - unverified: the post may show it, but that cannot be read from its content (reason:
	 *   automatic-insertion for automatic top-of-post buttons and recipe pages, page-builder for
	 *   posts built with a page builder).
	 *
	 * @since 20.0.0
	 * @param array       $template Template.
	 * @param array|false $draft    Its draft.
	 * @param string      $place_id Place id (kind:recipeType), '' when unknown.
	 * @param int         $post_id  Post id.
	 * @return array { verdict, showsTemplate (verdict is shown), reason, placeTemplate }.
	 */
	public static function check_post( $template, $draft, $place_id, $post_id ) {
		$parts = explode( ':', (string) $place_id );
		$kind = $parts[0] ? $parts[0] : 'recipe';
		$recipe_type = isset( $parts[1] ) && in_array( $parts[1], WPRM_Template_Places::RECIPE_TYPES, true ) ? $parts[1] : 'food';
		$answer = function( $verdict, $reason, $place_template ) {
			return array(
				'verdict' => $verdict,
				'showsTemplate' => 'shown' === $verdict,
				'reason' => $reason,
				'placeTemplate' => $place_template,
			);
		};
		if ( ! in_array( $kind, self::POST_PLACES, true ) ) {
			return $answer( 'not-shown', 'place-not-on-post', false );
		}

		// The template each recipe type gets in this kind of place, with the draft's pending choices.
		$pending = self::pending_place_settings( $draft, $template );
		$places = $pending ? WPRM_Template_Places::get( array_merge( WPRM_Settings::get_settings_with_defaults(), $pending ) ) : WPRM_Template_Places::get();
		$by_type = array();
		foreach ( $places as $place ) {
			if ( $kind === $place['kind'] ) {
				$by_type[ $place['recipeType'] ] = $place['template'];
			}
		}
		$place_template = isset( $by_type[ $recipe_type ] ) ? $by_type[ $recipe_type ] : false;
		$type_of = function( $recipe_id ) {
			$recipe = $recipe_id && is_numeric( $recipe_id ) ? WPRM_Recipe_Manager::get_recipe( intval( $recipe_id ) ) : false;
			$type = $recipe ? $recipe->type() : 'food';
			return in_array( $type, WPRM_Template_Places::RECIPE_TYPES, true ) ? $type : 'food';
		};

		$post = $post_id ? get_post( $post_id ) : null;
		$content = $post ? $post->post_content : '';
		$choices = $post ? WPRM_Template_Places::find_template_choices( $content ) : array();

		// Every card of this kind on the post: { template it renders, type it is for }.
		$cards = array();
		foreach ( $choices as $choice ) {
			if ( in_array( $choice['name'], self::PLACE_MARKUP[ $kind ], true ) ) {
				$type = 'favorites' === $kind ? $recipe_type : $type_of( $choice['id'] );
				$cards[] = array(
					'own' => $choice['template'],
					'type' => $type,
					'template' => $choice['template'] ? $choice['template'] : ( isset( $by_type[ $type ] ) ? $by_type[ $type ] : false ),
				);
			}
			if ( 'roundup' === $kind && in_array( $choice['name'], array( 'wprm-list', 'wp-recipe-maker/list' ), true ) && $choice['id'] ) {
				$list = WPRM_List_Manager::get_list( intval( $choice['id'] ) );
				if ( ! $list ) {
					continue;
				}
				$list_template = $list->template();
				foreach ( $list->items() as $item ) {
					if ( ! is_array( $item ) || ! isset( $item['type'], $item['data'] ) || 'roundup' !== $item['type'] ) {
						continue;
					}
					$data = WPRM_List_Shortcode::roundup_item_attributes( $item['data'], $list_template );
					$own = isset( $data['template'] ) && is_string( $data['template'] ) && '' !== $data['template'] ? WPRM_Template_Manager::slugify( $data['template'] ) : null;
					$type = isset( $data['type'] ) && 'internal' === $data['type'] && isset( $data['id'] ) ? $type_of( $data['id'] ) : 'food';
					$cards[] = array(
						'own' => $own,
						'type' => $type,
						'template' => $own ? $own : ( isset( $by_type[ $type ] ) ? $by_type[ $type ] : false ),
					);
				}
			}
		}

		$shown = array_filter( $cards, function( $card ) use ( $template ) {
			return $template['slug'] === $card['template'];
		} );
		$builder = $post_id && self::get_page_builder( $post_id );
		if ( $shown ) {
			// Shown; also say when other cards on the post choose another template.
			$others = array_filter( $cards, function( $card ) use ( $template ) {
				return $card['own'] && $template['slug'] !== $card['own'];
			} );
			return $answer( $builder ? 'unverified' : 'shown', $builder ? 'page-builder' : ( $others ? 'post-chooses-other-template' : '' ), $place_template );
		}

		// Cards added without being in the content: automatic top-of-post buttons and recipe pages.
		$automatic = false;
		if ( $post && 'snippet' === $kind && ! $cards && 'modern' === WPRM_Settings::get( 'recipe_template_mode' ) && WPRM_Settings::get( 'recipe_snippets_automatically_add_modern' ) && $place_template === $template['slug'] ) {
			$automatic = (bool) WPRM_Template_Places::find_template_choices( $content );
		}
		if ( $post && 'recipe' === $kind && WPRM_POST_TYPE === $post->post_type && $place_template === $template['slug'] ) {
			$automatic = true;
		}
		if ( $automatic ) {
			return $answer( 'unverified', 'automatic-insertion', $place_template );
		}
		if ( $builder && $place_template === $template['slug'] ) {
			return $answer( 'unverified', 'page-builder', $place_template );
		}

		if ( ! $cards ) {
			return $answer( 'not-shown', 'place-not-on-post', $place_template );
		}
		if ( ! array_filter( $cards, function( $card ) use ( $recipe_type ) {
			return $recipe_type === $card['type'];
		} ) ) {
			// The cards on this post are for another recipe type, which shows another template.
			return $answer( 'not-shown', 'other-recipe-type', $place_template );
		}
		if ( ! array_filter( $cards, function( $card ) {
			return null === $card['own'];
		} ) ) {
			return $answer( 'not-shown', 'post-chooses-other-template', $place_template );
		}
		return $answer( 'not-shown', 'place-shows-other-template', $place_template );
	}

	/**
	 * The page builder a post is built with, if one of the known ones.
	 *
	 * @since 20.0.0
	 * @param int $post_id Post id.
	 * @return string|false Builder.
	 */
	private static function get_page_builder( $post_id ) {
		$builders = array(
			'elementor' => 'builder' === get_post_meta( $post_id, '_elementor_edit_mode', true ),
			'divi' => 'on' === get_post_meta( $post_id, '_et_pb_use_builder', true ),
			'beaver-builder' => (bool) get_post_meta( $post_id, '_fl_builder_enabled', true ),
			'oxygen' => (bool) get_post_meta( $post_id, 'ct_builder_shortcodes', true ),
		);
		foreach ( $builders as $builder => $uses ) {
			if ( $uses ) {
				return $builder;
			}
		}
		return false;
	}

	/**
	 * A post to check a template in, and why the check may not be faithful there.
	 *
	 * @since 20.0.0
	 * @param string   $slug        Template slug.
	 * @param string   $place       Kind of place.
	 * @param int|null $post_id     Post chosen by the person, or null to find one.
	 * @param string   $recipe_type Recipe type the place is for (food, howto or other).
	 * @return array { url, measureUrl, permalink, postId, title, showsTemplate, placeTemplate, warnings } (url false when
	 *               there is no post to show). showsTemplate is false, with a warning, when the
	 *               post does not show the template in that place: then the preview shows the page
	 *               as visitors see it and says so.
	 */
	public static function get_real_post( $slug, $place = 'recipe', $post_id = null, $recipe_type = 'food' ) {
		$warnings = array();
		$place = $place ? $place : 'recipe';
		$recipe_type = in_array( $recipe_type, WPRM_Template_Places::RECIPE_TYPES, true ) ? $recipe_type : 'food';
		$template = WPRM_Template_Drafts::get_template( $slug );
		if ( ! $post_id && in_array( $place, self::POST_PLACES, true ) ) {
			$post_id = self::find_post_for_place( $place, $recipe_type );
		}
		if ( ! $template || ! $post_id || ! current_user_can( 'read_post', $post_id ) ) {
			return array(
				'url' => false,
				'measureUrl' => false,
				'permalink' => '',
				'postId' => false,
				'title' => '',
				'showsTemplate' => false,
				'verdict' => 'not-shown',
				'reason' => in_array( $place, self::POST_PLACES, true ) ? 'no-post' : 'place-not-on-post',
				'placeTemplate' => false,
				'warnings' => array( in_array( $place, self::POST_PLACES, true ) ? 'no-post' : 'place-not-on-post' ),
			);
		}
		$check = self::check_post( $template, WPRM_Template_Drafts::get_for( $template ), $place . ':' . $recipe_type, $post_id );
		if ( $check['reason'] && 'page-builder' !== $check['reason'] ) {
			$warnings[] = $check['reason'];
		}
		// Page builders render their own markup and may cache it, so the preview can differ.
		$builder = self::get_page_builder( $post_id );
		if ( $builder ) {
			$warnings[] = 'page-builder-' . $builder;
		}
		if ( 'publish' !== get_post_status( $post_id ) ) {
			$warnings[] = 'not-published';
		}
		$url = self::get_preview_url( $template['slug'], $post_id, $place . ':' . $recipe_type );
		// Measured in a frame without the site's origin: only a published post of a public type
		// opens there as it does for readers.
		$post_type = get_post_type( $post_id );
		$measurable = $url && 'publish' === get_post_status( $post_id ) && $post_type && is_post_type_viewable( $post_type );
		return array(
			'url' => $url,
			'measureUrl' => $measurable ? add_query_arg( 'wprm_template_measure', wp_create_nonce( 'wprm_template_measure_' . $template['slug'] ), $url ) : false,
			// The post's ordinary address, as readers open it: "View recipe post" after publishing.
			'permalink' => 'publish' === get_post_status( $post_id ) ? (string) get_permalink( $post_id ) : '',
			'postId' => intval( $post_id ),
			'title' => get_the_title( $post_id ),
			'showsTemplate' => $check['showsTemplate'],
			'verdict' => $check['verdict'],
			'reason' => $check['reason'],
			'placeTemplate' => $check['placeTemplate'],
			'warnings' => $warnings,
		);
	}

	/**
	 * A recent published post that shows a template in this kind of place.
	 *
	 * Roundup, snippet and favorites places look for their shortcode or block in the post content.
	 * Other places use the parent post of a recipe, preferring a recipe of the given type, so the
	 * food recipe card is not checked on a how-to.
	 *
	 * @since 20.0.0
	 * @param string $place       Kind of place.
	 * @param string $recipe_type Recipe type to prefer: food, howto or other.
	 * @return int|false Post id.
	 */
	private static function find_post_for_place( $place, $recipe_type = 'food' ) {
		global $wpdb;
		$markers = array(
			'roundup' => array( '[wprm-recipe-roundup-item', '<!-- wp:wp-recipe-maker/recipe-roundup-item' ),
			'snippet' => array( '[wprm-recipe-snippet', '<!-- wp:wp-recipe-maker/recipe-snippet' ),
			'favorites' => array( '[wprm-favorite-recipes' ),
		);
		if ( isset( $markers[ $place ] ) ) {
			$likes = array();
			$values = array( WPRM_POST_TYPE );
			foreach ( $markers[ $place ] as $marker ) {
				$likes[] = 'post_content LIKE %s';
				$values[] = '%' . $wpdb->esc_like( $marker ) . '%';
			}
			// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Only placeholders are interpolated.
			$id = $wpdb->get_var( $wpdb->prepare( "SELECT ID FROM {$wpdb->posts} WHERE post_status = 'publish' AND post_type NOT IN ( 'revision', %s ) AND ( " . implode( ' OR ', $likes ) . ' ) ORDER BY post_date DESC, ID DESC LIMIT 1', $values ) );
			if ( $id ) {
				return intval( $id );
			}
			if ( 'snippet' !== $place ) {
				return false;
			}
		}
		// A recipe's parent post, a recipe of the preferred type first (recipes without a type are food).
		$recipe_type = in_array( $recipe_type, array( 'food', 'howto', 'other' ), true ) ? $recipe_type : 'food';
		$id = $wpdb->get_var( $wpdb->prepare(
			"SELECT p.ID FROM {$wpdb->posts} p INNER JOIN {$wpdb->postmeta} m ON m.meta_value = p.ID AND m.meta_key = 'wprm_parent_post_id' INNER JOIN {$wpdb->posts} r ON r.ID = m.post_id AND r.post_type = %s LEFT JOIN {$wpdb->postmeta} t ON t.post_id = r.ID AND t.meta_key = 'wprm_type' WHERE p.post_status = 'publish' ORDER BY ( COALESCE( NULLIF( t.meta_value, '' ), 'food' ) = %s ) DESC, p.post_date DESC, p.ID DESC LIMIT 1",
			WPRM_POST_TYPE,
			$recipe_type
		) );
		return $id ? intval( $id ) : false;
	}
}

WPRM_Template_Canvas::init();
