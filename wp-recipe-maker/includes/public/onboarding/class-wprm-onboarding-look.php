<?php
/**
 * The look step of the guided start: templates, colours, top-of-post buttons, preview and apply.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/onboarding
 */

/**
 * The look step (mockup c3b).
 *
 * - A look is { template, accent, buttons }: the template of the food recipe card, the site
 *   style accent of the Template Editor ('' for the template's own colour) and whether the
 *   "Jump to Recipe" and "Print Recipe" buttons are added at the top of posts.
 * - Previewing never writes: a preview address carries the look and a nonce, and for that
 *   request only the settings and site styles are replaced (apply_overrides()).
 * - "Use this look" is one Template Editor publication (WPRM_Template_Publisher::publish_settings()),
 *   so the place, the site style and the buttons setting change together, in one write, with one
 *   Undo in the Template Editor.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/onboarding
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Onboarding_Look {

	/**
	 * Nonce action of preview addresses.
	 *
	 * @since 20.0.0
	 */
	const NONCE = 'wprm_onboarding_look';

	/**
	 * Colours offered when the theme has none that work as an accent.
	 *
	 * @since 20.0.0
	 */
	const FALLBACK_COLORS = array( '#8a3b1f', '#2f5d50', '#1f4e79', '#8a2f4c', '#3c3c3c' );

	/**
	 * Register actions and filters.
	 *
	 * @since 20.0.0
	 */
	public static function init() {
		add_action( 'wp', array( __CLASS__, 'maybe_preview_post' ), 0 );
	}

	/**
	 * Whether a template is a complete recipe card: a recipe template that shows the ingredients
	 * and the instructions. A summary-only template (Excerpt) is not.
	 *
	 * @since 20.0.0
	 * @param array $template Template from WPRM_Template_Manager.
	 * @return bool
	 */
	public static function is_full_card( $template ) {
		if ( 'recipe' !== $template['type'] || '-howto' === substr( $template['slug'], -6 ) ) {
			return false;
		}
		$html = isset( $template['html'] ) ? (string) $template['html'] : '';
		return false !== strpos( $html, '[wprm-recipe-ingredients' ) && false !== strpos( $html, '[wprm-recipe-instructions' );
	}

	/**
	 * Whether a template follows the site style accent of the Template Editor (Meadow, Glacier).
	 * Other templates keep their own colours, so a colour picked for them changes nothing.
	 *
	 * @since 20.0.0
	 * @param array $template Template from WPRM_Template_Manager.
	 * @return bool
	 */
	public static function follows_accent( $template ) {
		$css = (string) WPRM_Template_Manager::get_template_css( $template, false, false );
		return isset( WPRM_Template_Site_Styles::get_followed_roles( $css )['accent'] );
	}

	/**
	 * Templates the look step offers: the site's complete recipe cards it can use (food recipes),
	 * the current one first. How-to, summary-only, roundup and snippet templates are left out.
	 *
	 * @since 20.0.0
	 * @param bool $with_accent Also say whether each follows the accent (reads every template's CSS).
	 * @return array List of { slug, name, revision, current, kitchenId, followsAccent }.
	 */
	public static function get_templates( $with_accent = true ) {
		$current = WPRM_Settings::get( 'default_recipe_template_modern' );
		$premium = WPRM_Addons::is_active( 'premium' );
		$preferred = array( 'meadow', 'chic', 'basic', 'classic', 'compact', 'blend-in' );
		$templates = array();

		foreach ( WPRM_Template_Manager::get_templates()['modern'] as $template ) {
			if ( ( $template['premium'] && ! $premium ) || ! self::is_full_card( $template ) ) {
				continue;
			}
			$order = array_search( $template['slug'], $preferred, true );
			$templates[] = array(
				'slug' => $template['slug'],
				'name' => $template['name'],
				'revision' => isset( $template['revision'] ) ? $template['revision'] : 0,
				'current' => $current === $template['slug'],
				// A WPRM Kitchen design installed on the site: its id there.
				'kitchenId' => isset( $template['kitchen']['template_id'] ) ? $template['kitchen']['template_id'] : '',
				'followsAccent' => $with_accent ? self::follows_accent( $template ) : null,
				'order' => $current === $template['slug'] ? -1 : ( false === $order ? 100 : $order ),
			);
		}

		usort( $templates, function( $a, $b ) {
			return $a['order'] === $b['order'] ? strcmp( $a['name'], $b['name'] ) : $a['order'] - $b['order'];
		} );

		return array_map( function( $template ) {
			unset( $template['order'] );
			return $template;
		}, $templates );
	}

	/**
	 * The free WPRM Kitchen designs, offered as examples. With a copy of Kitchen's catalog
	 * (WPRM_Kitchen_Designs::get_editor_designs()) a design has a reference ("kitchen:<templateId>")
	 * and is drawn live with the person's own recipe; without one, its shipped picture shows.
	 * Using a design needs a Kitchen connection and installing it there. Designs the site
	 * already installed are among the templates instead.
	 *
	 * Kitchen is only asked with $fetch (the look step's own route, when the step opens), with
	 * the catalog's 12-hour copy and 15-minute wait between tries.
	 *
	 * @since 20.0.0
	 * @param bool $fetch Ask Kitchen when the copy is old.
	 * @return array { designs: list of { slug, name, image, templateId, reference, release,
	 *               followsAccent }, kitchen: { connected, pageUrl, url } }.
	 */
	public static function get_kitchen_examples( $fetch = false ) {
		// Checking the packages costs something, and a preview asks more than once.
		static $copy = null;
		if ( ! $fetch && null !== $copy ) {
			return $copy;
		}
		$designs = array();
		$installed = array();
		foreach ( WPRM_Template_Manager::get_templates()['modern'] as $template ) {
			if ( isset( $template['kitchen']['template_id'] ) ) {
				$installed[] = $template['kitchen']['template_id'];
			}
		}
		self::load_kitchen_designs();
		// The pictures that ship with the plugin come first: no request to Kitchen for a picture
		// that only shows while the design is drawn (or when it cannot be).
		$shipped = array();
		$examples = array();
		foreach ( WPRM_Kitchen_Designs::get_designs() as $design ) {
			$shipped[ $design['template_id'] ] = $design['image'];
			if ( ! $design['premium'] && $design['template_id'] && $design['image'] && ! in_array( $design['template_id'], $installed, true ) ) {
				$examples[ $design['template_id'] ] = $design;
			}
		}
		foreach ( WPRM_Kitchen_Designs::get_editor_designs( $fetch )['designs'] as $design ) {
			$type = isset( $design['type'] ) ? $design['type'] : 'recipe';
			if ( $design['premium'] || 'recipe' !== $type || in_array( $design['template_id'], $installed, true ) ) {
				continue;
			}
			$reference = isset( $design['reference'] ) ? $design['reference'] : '';
			$follows = false;
			if ( $reference ) {
				$preview = WPRM_Kitchen_Designs::get_preview_template( $reference );
				if ( is_wp_error( $preview ) ) {
					$reference = '';
				} else {
					$follows = isset( WPRM_Template_Site_Styles::get_followed_roles( (string) $preview['css'] )['accent'] );
				}
			}
			// Without a reference only a design with a picture can show.
			if ( ! $reference && ! $design['image'] ) {
				continue;
			}
			$designs[] = array(
				'slug' => $design['slug'],
				'name' => $design['name'],
				'image' => isset( $shipped[ $design['template_id'] ] ) ? $shipped[ $design['template_id'] ] : $design['image'],
				'templateId' => $design['template_id'],
				'reference' => $reference,
				'release' => isset( $design['release'] ) ? (string) $design['release'] : '',
				'followsAccent' => $follows,
			);
		}
		// Every shipped example that is not installed keeps its place, in the shipped order, also
		// when the catalog has no usable design for it (left out, an unusable package, a package
		// that cannot be drawn): then its shipped picture shows. Other catalog designs follow.
		$live = array();
		foreach ( $designs as $index => $design ) {
			if ( isset( $examples[ $design['templateId'] ] ) ) {
				$live[ $design['templateId'] ] = $design;
				unset( $designs[ $index ] );
			}
		}
		$first = array();
		foreach ( $examples as $template_id => $example ) {
			$first[] = isset( $live[ $template_id ] ) && $live[ $template_id ]['reference'] ? $live[ $template_id ] : array(
				'slug' => $example['slug'],
				'name' => $example['name'],
				'image' => $example['image'],
				'templateId' => $template_id,
				'reference' => '',
				'release' => '',
				'followsAccent' => false,
			);
		}
		$designs = array_merge( $first, array_values( $designs ) );
		$kitchen = WPRM_Kitchen_Designs::get_kitchen();
		$copy = array(
			'designs' => $designs,
			'kitchen' => array(
				'connected' => (bool) $kitchen['connected'],
				'url' => $kitchen['url'],
				'pageUrl' => $kitchen['page_url'],
			),
		);
		return $copy;
	}

	/**
	 * Load WPRM_Kitchen_Designs: it is loaded for admin pages only, and the look step also asks
	 * over REST and on the preview of a post.
	 *
	 * @since 20.0.0
	 */
	private static function load_kitchen_designs() {
		if ( ! class_exists( 'WPRM_Kitchen_Designs' ) ) {
			require_once WPRM_DIR . 'includes/admin/class-wprm-kitchen-designs.php';
		}
	}

	/**
	 * Whether a template value is a free WPRM Kitchen design of the catalog copy that can be
	 * previewed here ("kitchen:<templateId>"). Never usable with "Use this look".
	 *
	 * @since 20.0.0
	 * @param string $template Template value.
	 * @return bool
	 */
	public static function is_kitchen_preview( $template ) {
		if ( ! is_string( $template ) || 0 !== strpos( $template, 'kitchen:' ) ) {
			return false;
		}
		foreach ( self::get_kitchen_examples( false )['designs'] as $design ) {
			if ( $design['reference'] && $design['reference'] === $template ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Colours the theme offers that work as an accent on a light page (not too light), at most
	 * five. A theme without usable colours gets a small fixed set.
	 *
	 * @since 20.0.0
	 * @return array { colors: list of { color, name }, fromTheme: bool }.
	 */
	public static function get_colors() {
		$colors = array();
		if ( function_exists( 'wp_get_global_settings' ) ) {
			$palettes = wp_get_global_settings( array( 'color', 'palette' ) );
			foreach ( array( 'custom', 'theme' ) as $origin ) {
				if ( empty( $palettes[ $origin ] ) || ! is_array( $palettes[ $origin ] ) ) {
					continue;
				}
				foreach ( $palettes[ $origin ] as $entry ) {
					$color = isset( $entry['color'] ) ? strtolower( trim( $entry['color'] ) ) : '';
					if ( ! preg_match( '/^#([0-9a-f]{3}|[0-9a-f]{6})$/', $color ) ) {
						continue;
					}
					$luminance = self::luminance( $color );
					// Too light to show white text on, or a near-white background colour.
					if ( $luminance > 0.6 ) {
						continue;
					}
					$colors[ $color ] = array(
						'color' => $color,
						'name' => isset( $entry['name'] ) ? sanitize_text_field( $entry['name'] ) : $color,
					);
				}
			}
		}
		$colors = array_slice( array_values( $colors ), 0, 5 );

		if ( $colors ) {
			return array(
				'colors' => $colors,
				'fromTheme' => true,
			);
		}
		return array(
			'colors' => array_map( function( $color ) {
				return array(
					'color' => $color,
					'name' => $color,
				);
			}, self::FALLBACK_COLORS ),
			'fromTheme' => false,
		);
	}

	/**
	 * Relative luminance of a hex colour.
	 *
	 * @since 20.0.0
	 * @param string $hex Colour.
	 * @return float 0 (black) to 1 (white).
	 */
	private static function luminance( $hex ) {
		$hex = ltrim( $hex, '#' );
		if ( 3 === strlen( $hex ) ) {
			$hex = $hex[0] . $hex[0] . $hex[1] . $hex[1] . $hex[2] . $hex[2];
		}
		$channels = array();
		foreach ( array( 0, 2, 4 ) as $offset ) {
			$value = hexdec( substr( $hex, $offset, 2 ) ) / 255;
			$channels[] = $value <= 0.03928 ? $value / 12.92 : pow( ( $value + 0.055 ) / 1.055, 2.4 );
		}
		return 0.2126 * $channels[0] + 0.7152 * $channels[1] + 0.0722 * $channels[2];
	}

	/**
	 * The look the site has now.
	 *
	 * @since 20.0.0
	 * @return array { template, accent, buttons }.
	 */
	public static function get_current() {
		$site_styles = WPRM_Template_Site_Styles::get();
		return array(
			'template' => WPRM_Settings::get( 'default_recipe_template_modern' ),
			'accent' => isset( $site_styles['accent'] ) ? $site_styles['accent'] : '',
			'buttons' => (bool) WPRM_Settings::get( 'recipe_snippets_automatically_add_modern' ),
		);
	}

	/**
	 * Check a look sent by the browser.
	 *
	 * @since 20.0.0
	 * @param mixed $look    { template, accent, buttons }.
	 * @param bool  $preview For a preview only: a free WPRM Kitchen design ("kitchen:<templateId>")
	 *                       is allowed too, for people who may change the look.
	 * @return array|WP_Error Clean look.
	 */
	public static function validate( $look, $preview = false ) {
		if ( ! is_array( $look ) ) {
			return new WP_Error( 'wprm_onboarding_look', __( 'This look is not valid.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
		}
		$kitchen = $preview && isset( $look['template'] ) && self::can_preview() && self::is_kitchen_preview( $look['template'] );
		$template = isset( $look['template'] ) && is_string( $look['template'] ) ? WPRM_Template_Manager::slugify( $look['template'] ) : '';
		if ( ! $kitchen && isset( $look['template'] ) && is_string( $look['template'] ) && 0 === strpos( $look['template'], 'kitchen:' ) ) {
			// A WPRM Kitchen reference is a preview only. Refused before the slug is normalised:
			// "kitchen:<id>" must never resolve to an installed template that happens to share its slug.
			return new WP_Error( 'wprm_onboarding_template', __( 'This template cannot be used on this site.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
		} elseif ( $kitchen ) {
			$template = $look['template'];
		} elseif ( ! in_array( $template, wp_list_pluck( self::get_templates( false ), 'slug' ), true ) ) {
			return new WP_Error( 'wprm_onboarding_template', __( 'This template cannot be used on this site.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
		}
		$accent = isset( $look['accent'] ) && is_string( $look['accent'] ) ? trim( $look['accent'] ) : '';
		if ( '' !== $accent ) {
			$roles = WPRM_Template_Site_Styles::get_roles();
			if ( ! isset( $roles['accent'] ) || '' === WPRM_Template_Site_Styles::sanitize_value( $roles['accent'], $accent ) ) {
				return new WP_Error( 'wprm_onboarding_color', __( 'This colour is not valid.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
			}
		}
		return array(
			'template' => $template,
			'accent' => $accent,
			'buttons' => ! empty( $look['buttons'] ) && 'false' !== $look['buttons'] && '0' !== $look['buttons'],
		);
	}

	/**
	 * For the rest of this request, show a look without storing it: the recipe card template, the
	 * site style accent and the top-of-post buttons.
	 *
	 * @since 20.0.0
	 * @param array $look Clean look.
	 */
	public static function apply_overrides( $look ) {
		// A WPRM Kitchen design: drawn from the catalog copy under its own slug, for this request
		// only, like the Template Editor's previews (WPRM_Template_Canvas::render()).
		if ( self::is_kitchen_preview( $look['template'] ) ) {
			self::load_kitchen_designs();
			$design = WPRM_Kitchen_Designs::get_preview_template( $look['template'] );
			if ( is_wp_error( $design ) ) {
				return;
			}
			WPRM_Template_Manager::set_preview_template( $design['slug'], $design );
			$look['template'] = $design['slug'];
		}
		$settings = array(
			'recipe_template_mode' => 'modern',
			'default_recipe_template_modern' => $look['template'],
			'recipe_snippets_automatically_add_modern' => $look['buttons'],
		);
		add_filter( 'wprm_settings', function( $values ) use ( $settings ) {
			return array_merge( is_array( $values ) ? $values : array(), $settings );
		}, 1000 );
		WPRM_Settings::reset_cache();
		WPRM_Template_Manager::reset_cache();

		$values = WPRM_Template_Site_Styles::get();
		if ( '' === $look['accent'] ) {
			unset( $values['accent'] );
		} else {
			$values['accent'] = $look['accent'];
		}
		WPRM_Template_Site_Styles::set_override( $values );
	}

	/**
	 * A look as query arguments with a nonce, for preview addresses.
	 *
	 * @since 20.0.0
	 * @param array $look Clean look.
	 * @return array Query arguments.
	 */
	public static function query_args( $look ) {
		return array(
			'wprm_look' => '1',
			'wprm_look_template' => $look['template'],
			'wprm_look_accent' => $look['accent'],
			'wprm_look_buttons' => $look['buttons'] ? '1' : '0',
			'wprm_look_nonce' => wp_create_nonce( self::NONCE ),
		);
	}

	/**
	 * The look in the query of this request, when its nonce is valid for the current person.
	 *
	 * @since 20.0.0
	 * @return array|false Clean look.
	 */
	public static function from_query() {
		// phpcs:disable WordPress.Security.NonceVerification.Recommended -- Checked just below.
		if ( ! isset( $_GET['wprm_look'], $_GET['wprm_look_nonce'] ) ) {
			return false;
		}
		$nonce = sanitize_text_field( wp_unslash( $_GET['wprm_look_nonce'] ) );
		if ( ! wp_verify_nonce( $nonce, self::NONCE ) ) {
			return false;
		}
		$look = self::validate( array(
			'template' => isset( $_GET['wprm_look_template'] ) ? sanitize_text_field( wp_unslash( $_GET['wprm_look_template'] ) ) : '',
			'accent' => isset( $_GET['wprm_look_accent'] ) ? sanitize_text_field( wp_unslash( $_GET['wprm_look_accent'] ) ) : '',
			'buttons' => isset( $_GET['wprm_look_buttons'] ) ? sanitize_text_field( wp_unslash( $_GET['wprm_look_buttons'] ) ) : '0',
		), true );
		// phpcs:enable WordPress.Security.NonceVerification.Recommended
		return is_wp_error( $look ) ? false : $look;
	}

	/**
	 * The preview address of a post with a look: the post's draft preview (or its address when
	 * published) with the look in the query.
	 *
	 * @since 20.0.0
	 * @param int   $post_id Post.
	 * @param array $look    Clean look.
	 * @return string|false Address.
	 */
	public static function get_post_preview_url( $post_id, $look ) {
		$post = get_post( $post_id );
		if ( ! $post || ! current_user_can( 'edit_post', $post->ID ) ) {
			return false;
		}
		$url = 'publish' === $post->post_status ? get_permalink( $post ) : get_preview_post_link( $post );
		return $url ? add_query_arg( self::query_args( $look ), $url ) : false;
	}

	/**
	 * On a post opened with a look in its query: show the look for this request only, without
	 * the admin bar, to the person the address was made for.
	 *
	 * @since 20.0.0
	 */
	public static function maybe_preview_post() {
		if ( is_admin() || ! self::can_preview() ) {
			return;
		}
		$look = self::from_query();
		if ( ! $look ) {
			return;
		}
		nocache_headers();
		if ( ! defined( 'DONOTCACHEPAGE' ) ) {
			define( 'DONOTCACHEPAGE', true );
		}
		add_filter( 'wp_robots', 'wp_robots_no_robots' );
		show_admin_bar( false );
		self::apply_overrides( $look );
	}

	/**
	 * Whether the current person may preview and apply looks: the Template Editor and the settings
	 * are both for people who may manage options.
	 *
	 * @since 20.0.0
	 * @return bool
	 */
	public static function can_preview() {
		return WPRM_Onboarding::can( 'change_look' );
	}

	/**
	 * Option with the time and person of the last "Use this look" that changed nothing: the look
	 * was chosen, even though the site already had it (Home's checklist counts it).
	 *
	 * @since 20.0.0
	 */
	const CHOSEN_OPTION = 'wprm_onboarding_look_chosen';

	/**
	 * The look as it is stored, read from the database inside the publication lock: the same
	 * values get_current() gives, without any cache or in-memory override.
	 *
	 * @since 20.0.0
	 * @return array { template, accent, buttons }.
	 */
	private static function read_current_in_operation() {
		$settings = WPRM_Template_Places::read_settings_in_operation();
		$site_styles = WPRM_Template_Store::read_option( WPRM_Template_Site_Styles::OPTION );
		$site_styles = WPRM_Template_Site_Styles::sanitize( is_array( $site_styles ) ? $site_styles : array() );
		return array(
			'template' => isset( $settings['default_recipe_template_modern'] ) ? (string) $settings['default_recipe_template_modern'] : '',
			'accent' => isset( $site_styles['accent'] ) ? (string) $site_styles['accent'] : '',
			'buttons' => ! empty( $settings['recipe_snippets_automatically_add_modern'] ),
		);
	}

	/**
	 * A look snapshot from the browser, cleaned, or false when it is not a complete one.
	 *
	 * @since 20.0.0
	 * @param mixed $seen { template, accent, buttons }.
	 * @return array|false
	 */
	public static function clean_snapshot( $seen ) {
		if ( ! is_array( $seen ) || ! isset( $seen['template'] ) || ! array_key_exists( 'accent', $seen ) || ! array_key_exists( 'buttons', $seen ) ) {
			return false;
		}
		return array(
			'template' => (string) $seen['template'],
			'accent' => null === $seen['accent'] ? '' : (string) $seen['accent'],
			'buttons' => true === $seen['buttons'] || 1 === $seen['buttons'] || '1' === $seen['buttons'] || 'true' === $seen['buttons'],
		);
	}

	/**
	 * Whether the template with this slug follows the accent.
	 *
	 * @since 20.0.0
	 * @param string $slug Template slug.
	 * @return bool
	 */
	public static function template_follows_accent( $slug ) {
		$template = WPRM_Template_Manager::get_template_by_slug( $slug );
		return $template ? self::follows_accent( $template ) : false;
	}

	/**
	 * Whether someone chose a look with "Use this look" while the site already had it.
	 *
	 * @since 20.0.0
	 * @return bool
	 */
	public static function was_chosen() {
		return (bool) get_option( self::CHOSEN_OPTION, false );
	}

	/**
	 * "Use this look": the template for food recipe cards, the site style accent and the buttons
	 * setting, as one Template Editor publication.
	 *
	 * The snapshot of the site's look the step showed is required. Inside the publication's lock
	 * the three stored values are read once and compared with it; any difference refuses the
	 * publication with nothing written. Only what differs from the snapshot is written. A look
	 * the site already has writes no publication, but records that the look was chosen.
	 *
	 * @since 20.0.0
	 * @param array $look Clean look.
	 * @param array $seen The site's look when the step was opened (clean_snapshot()).
	 * @return array|WP_Error { changed: bool, look, publication id }.
	 */
	public static function apply( $look, $seen ) {
		$seen = self::clean_snapshot( $seen );
		if ( ! $seen ) {
			return new WP_Error( 'wprm_onboarding_look_snapshot', __( 'Open this step again: the page did not say which look it started from.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
		}
		$changed_elsewhere = function() {
			return new WP_Error( 'wprm_onboarding_look_changed', __( 'The look of the site was changed somewhere else in the meantime. Open this step again to see it.', 'wp-recipe-maker' ), array( 'status' => 409 ) );
		};

		$places = array();
		if ( $look['template'] !== $seen['template'] ) {
			$places['recipe:food'] = $look['template'];
		}
		$site_styles = array();
		if ( $look['accent'] !== $seen['accent'] && self::template_follows_accent( $look['template'] ) ) {
			$site_styles['accent'] = $look['accent'];
		}
		$extra = array();
		if ( $look['buttons'] !== $seen['buttons'] ) {
			$extra['recipe_snippets_automatically_add_modern'] = $look['buttons'];
		}

		if ( ! $places && ! $site_styles && ! $extra ) {
			// Nothing to write, as long as the site still has the look the step showed.
			$current = WPRM_Template_Store::atomic( function() {
				return self::read_current_in_operation();
			} );
			if ( is_wp_error( $current ) ) {
				return $current;
			}
			if ( $current !== $seen ) {
				return $changed_elsewhere();
			}
			update_option( self::CHOSEN_OPTION, array(
				'time' => time(),
				'user' => get_current_user_id(),
			), false );
			if ( class_exists( 'WPRM_Onboarding_Home' ) ) {
				WPRM_Onboarding_Home::forget_site_facts();
			}
			return array(
				'changed' => false,
				'look' => $current,
				'publication' => null,
			);
		}

		$description = array(
			'summary' => __( 'Look chosen in the guided start', 'wp-recipe-maker' ),
			'changes' => array(),
		);

		// The publisher wants what each changed place and style showed. The whole look is compared
		// with the snapshot in one read inside the lock (check), before anything is written.
		$expected = array(
			'places' => array(),
			'siteStyles' => array(),
			'check' => function() use ( $seen, $changed_elsewhere ) {
				return self::read_current_in_operation() === $seen ? true : $changed_elsewhere();
			},
		);
		if ( $places ) {
			// What the places show now; the publisher compares them again inside its lock.
			foreach ( WPRM_Template_Places::get() as $place ) {
				if ( isset( $places[ $place['id'] ] ) ) {
					$expected['places'][ $place['id'] ] = $place['value'];
				}
			}
		}
		if ( $site_styles ) {
			$expected['siteStyles']['accent'] = $seen['accent'];
		}

		$result = WPRM_Template_Publisher::publish_settings( $places, $site_styles, $description, $expected, $extra );
		if ( is_wp_error( $result ) ) {
			return $result;
		}

		WPRM_Settings::reset_cache();
		WPRM_Template_Site_Styles::reset();
		if ( class_exists( 'WPRM_Onboarding_Home' ) ) {
			WPRM_Onboarding_Home::forget_site_facts();
		}

		return array(
			'changed' => true,
			'look' => self::get_current(),
			'publication' => $result['publication']['id'],
		);
	}

	/**
	 * What the top-of-post tick adds, in the words of the site's snippet template: the default
	 * template has the "Jump to Recipe" and "Print Recipe" buttons, another one is named.
	 *
	 * @since 20.0.0
	 * @return string
	 */
	public static function get_buttons_label() {
		$slug = WPRM_Settings::get( 'recipe_snippets_template' );
		if ( ! $slug || 'snippet-basic-buttons' === $slug ) {
			return __( '"Jump to Recipe" and "Print Recipe" buttons', 'wp-recipe-maker' );
		}
		$template = WPRM_Template_Manager::get_template_by_slug( $slug );
		$name = $template && ! empty( $template['name'] ) ? $template['name'] : $slug;
		// translators: %s: name of the snippet template.
		return sprintf( __( 'The buttons of your snippet template "%s"', 'wp-recipe-maker' ), $name );
	}
}

WPRM_Onboarding_Look::init();
