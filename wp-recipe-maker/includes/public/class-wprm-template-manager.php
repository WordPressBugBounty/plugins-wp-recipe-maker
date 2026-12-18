<?php
/**
 * Responsible for the recipe template.
 *
 * @link       https://bootstrapped.ventures
 * @since      1.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Responsible for the recipe template.
 *
 * @since      1.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Template_Manager {
	/**
	 * Cached version of all the available templates.
	 *
	 * @since    1.2.0
	 * @access   private
	 * @var      array    $templates    Array containing all templates that have been loaded.
	 */
	private static $templates = array();

	/**
	 * Drafts used in place of templates for this request (Template Editor previews only).
	 *
	 * @since    20.0.0
	 * @access   private
	 * @var      array $preview_templates Slug => template.
	 */
	private static $preview_templates = array();

	/**
	 * Templates found by slug without loading all of them, see get_templates_for_slug().
	 *
	 * @since    20.0.0
	 * @access   private
	 * @var      array    $templates_by_slug    Slug => templates array in the shape get_templates() returns.
	 */
	private static $templates_by_slug = array();

	/**
	 * Templates loaded in the head.
	 *
	 * @since    6.9.0
	 * @access   private
	 * @var      array    $head_templates    Array containing all templates that have been loaded in the head.
	 */
	private static $head_templates = array();

	/**
	 * Built-in templates whose CSS is in the head without their fonts.
	 *
	 * @since    20.0.0
	 * @access   private
	 * @var      array    $head_templates_without_fonts    Slugs of templates whose fonts the footer prints when they are used.
	 */
	private static $head_templates_without_fonts = array();

	/**
	 * Templates used in the output.
	 *
	 * @since    4.0.0
	 * @access   private
	 * @var      array    $used_templates    Array containing all templates that have been used in the output.
	 */
	private static $used_templates = array();

	/**
	 * IDs of recipes that are currently being output.
	 *
	 * @since    3.3.0
	 * @access   private
	 * @var      boolean    $currently_outputting    IDs of recipes that are currently being output.
	 */
	private static $currently_outputting = array();

	/**
	 * Templates whose shortcodes are running, the innermost last.
	 *
	 * @since    20.0.0
	 * @var      array
	 */
	private static $rendering_templates = array();

	/**
	 * The template whose shortcodes are running, for a shortcode that needs to know it (a
	 * tip looks a CSS variable of its template up, WPRM_Tip::get_render_contrast_color()).
	 *
	 * @since    20.0.0
	 * @return   array|false Template, or false outside of one.
	 */
	public static function get_rendering_template() {
		return self::$rendering_templates ? end( self::$rendering_templates ) : false;
	}

	/**
	 * Register actions and filters.
	 *
	 * @since    1.0.0
	 */
	public static function init() {
		add_action( 'wp_head', array( __CLASS__, 'head_css' ) );
		add_action( 'wp_footer', array( __CLASS__, 'templates_css' ), 99 );
		add_action( 'amp_post_template_css', array( __CLASS__, 'amp_style' ) );

		// Legacy.
		add_action( 'wp_enqueue_scripts', array( __CLASS__, 'enqueue_legacy_template' ) );
		add_action( 'enqueue_block_editor_assets', array( __CLASS__, 'enqueue_legacy_template' ) );
	}

	/**
	 * Add CSS to head if enabled in settings.
	 *
	 * @since	6.9.0
	 */
	public static function head_css() {
		
		$templates_to_load = array();

		// Templates in a food slot are used on every site with these settings. The how-to and
		// other defaults often are not (no such recipes), so built-in ones get their fonts only
		// where they are rendered, see templates_css().
		$food_templates = array();

		if ( false === WPRM_Settings::get( 'snippet_templates_in_footer' ) ) {
			$templates_to_load[] = WPRM_Settings::get( 'recipe_snippets_template' );
			$templates_to_load[] = WPRM_Settings::get( 'howto_recipe_snippets_template' );
			$templates_to_load[] = WPRM_Settings::get( 'other_recipe_snippets_template' );

			$food_templates[] = WPRM_Settings::get( 'recipe_snippets_template' );
		}

		if ( false === WPRM_Settings::get( 'recipe_templates_in_footer' ) ) {
			$templates_to_load[] = WPRM_Settings::get( 'default_recipe_template_modern' );
			$templates_to_load[] = WPRM_Settings::get( 'default_howto_recipe_template_modern' );
			$templates_to_load[] = WPRM_Settings::get( 'default_other_recipe_template_modern' );

			// In legacy mode this setting is not what renders a food recipe.
			if ( 'modern' === WPRM_Settings::get( 'recipe_template_mode' ) ) {
				$food_templates[] = WPRM_Settings::get( 'default_recipe_template_modern' );
			}
		}

		$style = '';

		$templates_to_load = array_unique( $templates_to_load );
		foreach ( $templates_to_load as $slug ) {
			$template = self::get_template_by_slug( $slug );

			if ( $template ) {
				self::$head_templates[] = $slug;

				// Database and theme templates keep their fonts in the head, as before.
				$include_fonts = ! WPRM_Template_Fonts::is_file_template( $template ) || in_array( $slug, $food_templates, true );

				if ( ! $include_fonts ) {
					self::$head_templates_without_fonts[] = $slug;
				}

				$style .= self::get_template_css( $template, $include_fonts );
			}
		}
		
		if ( $style ) {
			echo '<style type="text/css">' . $style . '</style>';
		}
	}

	/**
	 * Add CSS to footer for all recipes on this page.
	 *
	 * @since	4.0.0
	 */
	public static function templates_css() {
		if ( count( self::$used_templates ) ) {
			$style = '';
			
			foreach ( self::$used_templates as $slug => $template ) {
				
				// Only output in footer if not already output in head.
				if ( ! in_array( $slug, self::$head_templates ) ) {
					$style .= self::get_template_css( $template );
				} elseif ( in_array( $slug, self::$head_templates_without_fonts, true ) ) {
					// Its CSS is in the head, its fonts only now that it is used.
					$style .= WPRM_Template_Fonts::get_css_for_fonts_in_template( $template );

					// Fonts of the site styles it follows, if any are set.
					if ( WPRM_Template_Site_Styles::get() ) {
						$roles = WPRM_Template_Site_Styles::get_followed_roles( (string) self::get_template_css( $template, false, false ) );
						$style .= WPRM_Template_Site_Styles::get_font_css( array_keys( $roles ) );
					}
				}
			}

			if ( $style ) {
				echo '<style type="text/css">' . $style . '</style>';
			}
		}
	}

	/**
	 * Add template as being used on this page to output CSS for later.
	 *
	 * @since	4.3.0
	 */
	public static function add_used_template( $template ) {
		if ( 'modern' === $template['mode'] || ( 'roundup' === $template['type'] && ! $template['custom'] ) ) {
			if ( ! array_key_exists( $template['slug'], self::$used_templates ) ) {
				self::$used_templates[ $template['slug'] ] = $template;
			}
		}
	}

	/**
	 * Enqueue stylesheets and scripts.
	 *
	 * @since    1.0.0
	 */
	public static function enqueue_legacy_template() {
		$template = self::get_template_by_type( 'single' );

		if ( 'legacy' === $template['mode'] ) {
			wp_enqueue_style( 'wprm-template', $template['url'] . '/' . $template['stylesheet'], array(), WPRM_VERSION, 'all' );
		}
	}

	/**
	 * Enqueue template style on AMP pages.
	 *
	 * @since    2.1.0
	 */
	public static function amp_style() {
		$css = '';

		// Get AMP template style.
		$template = self::get_template_by_type( 'amp' );
		$css .= self::get_template_css( $template );

		// Get Snippet template style.
		$snippet_template = self::get_template_by_type( 'snippet' );
		$css .= self::get_template_css( $snippet_template );

		// Get rid of !important flags.
		$css = str_ireplace( ' !important', '', $css );
		$css = str_ireplace( '!important', '', $css );

		echo $css;
	}

	/**
	 * Get template for a specific recipe.
	 *
	 * @since    1.0.0
	 * @param		 object $recipe Recipe object to get the template for.
	 * @param		 mixed  $type 	Type of template we want to get, defaults to single.
	 * @param		 mixed  $slug 	Slug of the specific template we want.
	 * @param		 int    $public_post_id Optional public post rendering the recipe.
	 */
	public static function get_template( $recipe, $type = 'single', $slug = false, $public_post_id = 0 ) {
		// The template's shortcodes can ask for it while they run: get_rendering_template().
		if ( $slug ) {
			$template = self::get_template_by_slug( $slug );
		}

		if ( ! $slug || ! $template ) {
			$template = self::get_template_by_type( $type, $recipe->type() );
		}

		// Add template to array of used templats.
		self::add_used_template( $template );

		$wprm_template_output = '';
		// Recursion prevention.
		if ( isset( self::$currently_outputting[ $recipe->id() ] ) ) {
			return '';
		}

		// Set and reset current recipe ID for shortcodes (otherwise jump button won't be first recipe on page but last).
		$previous_context = WPRM_Template_Shortcodes::get_recipe_context();
		WPRM_Template_Shortcodes::set_current_recipe_id( $recipe->id(), $public_post_id, in_array( $type, array( 'print', 'print-collection', 'pdf' ), true ) );
		self::$currently_outputting[ $recipe->id() ] = true;
		self::$rendering_templates[] = $template;
		try {
			// Legacy templates call recipe methods directly and need the same print context as shortcodes.
			switch( $template['mode'] ) {
				case 'legacy':
					ob_start();
					require( $template['dir'] . '/' . $template['slug'] . '.php' );
					$wprm_template_output .= ob_get_contents();
					ob_end_clean();
					break;
				case 'modern':
					$wprm_template_output .= '<div class="wprm-recipe wprm-recipe-template-' . $template['slug'] . '">' . $template['html'] . '</div>';
					break;
			}

			$wprm_template_output = do_shortcode( $wprm_template_output );
		} finally {
			array_pop( self::$rendering_templates );
			unset( self::$currently_outputting[ $recipe->id() ] );
			WPRM_Template_Shortcodes::set_current_recipe_id( ...$previous_context );
		}

		return apply_filters( 'wprm_get_template', $wprm_template_output, $recipe, $type, $slug );
	}

	/**
	 * Get template styles for a specific recipe.
	 *
	 * @since	1.0.0
	 * @param	object $recipe Recipe object to get the template for.
	 * @param	mixed  $type 	Type of template we want to get, defaults to single.
	 */
	public static function get_template_styles( $recipe, $type = 'single' ) {
		$recipe_type = $recipe ? $recipe->type() : 'food';
		$template = self::get_template_by_type( $type, $recipe_type );
		return '<style type="text/css">' . self::get_template_css( $template ) . '</style>';
	}

	/**
	 * Get CSS for a specific template.
	 *
	 * @since	4.0.0
	 * @param	object $template      Template to get the CSS for.
	 * @param	bool   $include_fonts Whether to add the font faces the template needs.
	 * @param	bool   $site_styles   Whether to swap in the site styles (20.0.0). Pass false where the
	 *                                template's own CSS is needed: export, editing, font detection.
	 */
	public static function get_template_css( $template, $include_fonts = true, $site_styles = true ) {
		$css = '';

		if ( ! $template ) {
			return $css;
		}

		if ( 'modern' === $template['mode'] ) {
			if ( 'file' === $template['location'] ) {

				if ( ! $template['custom'] && 'recipe' === $template['type'] && 'excerpt' !== $template['slug'] ) {
					// Only load default CSS for recipe templates created before the Meadow template.
					if ( in_array( $template['slug'], array( 'basic', 'blend-in', 'chic', 'classic', 'compact', 'compact-howto', 'boxes', 'columns', 'cutout', 'poster' ) ) ) {
						// Get default CSS.
						ob_start();
						include( WPRM_DIR . 'templates/recipe/modern/default.css' );
						$css .= ob_get_contents();
						ob_end_clean();

						// Replace default classic with template specific one.
						$css = preg_replace( '/\.wprm-recipe(\[|:|\s|\{)/im', '.wprm-recipe-template-' . $template['slug'] . '$1', $css );
					}
				}

				// Get CSS from stylesheet.
				if ( $template['stylesheet'] ) {
					ob_start();
					include( $template['dir'] . '/' . $template['stylesheet'] );
					$css .= ob_get_contents();
					ob_end_clean();
				}

				// Built-in templates whose values follow a site style without saying so in their
				// files (20.0.0): marked when read as their own CSS or when that style is set.
				if ( class_exists( 'WPRM_Template_Site_Styles' ) ) {
					$css = WPRM_Template_Site_Styles::mark_built_in_css( $template, $css, $site_styles );
				}
			} else {
				// Get virtual CSS.
				$css = $template['css'];
			}
		} else {
			// Legacy template.
			ob_start();
			require( $template['dir'] . '/' . $template['stylesheet'] );
			$css .= ob_get_contents();
			ob_end_clean();
		}

		// Site styles, swapped in at render time only. Costs nothing while none is set.
		$site_font_css = '';
		if ( $site_styles && 'modern' === $template['mode'] ) {
			$applied = WPRM_Template_Site_Styles::apply( $css );
			$css = $applied['css'];

			if ( $include_fonts && $applied['roles'] ) {
				$site_font_css = WPRM_Template_Site_Styles::get_font_css( $applied['roles'] );
			}
		}

		// Maybe need to load fonts for template. File templates find theirs in the CSS read above.
		if ( $include_fonts ) {
			$css = WPRM_Template_Fonts::get_css_for_fonts_in_template( $template, $css ) . $site_font_css . $css;
		}

		return $css;
	}

	/**
	 * Get template by name.
	 *
	 * @since	1.2.0
	 * @param	mixed $slug Slug of the template we want to get.
	 */
	public static function get_template_by_slug( $slug ) {
		// On the front end, look the one template up instead of loading every template from disk. Not while
		// the Template Editor shows a draft in a template's place: that lives in the full list only.
		$templates = empty( self::$templates ) && empty( self::$preview_templates ) && ! is_admin() ? self::get_templates_for_slug( $slug ) : false;
		if ( false === $templates ) {
			$templates = self::get_templates();
		}

		// Find by template mode first.
		$template = isset( $templates[ WPRM_Settings::get( 'recipe_template_mode' ) ][ $slug ] ) ? $templates[ WPRM_Settings::get( 'recipe_template_mode' ) ][ $slug ] : false;

		// Not found? Try all template modes with modern as priority.
		if ( ! $template ) {
			$template = isset( $templates[ 'legacy' ][ $slug ] ) ? $templates[ 'legacy' ][ $slug ] : $template;
			$template = isset( $templates[ 'modern' ][ $slug ] ) ? $templates[ 'modern' ][ $slug ] : $template;
		}

		return $template;
	}

	/**
	 * Get template by type.
	 *
	 * @since    1.7.0
	 * @param	 mixed $type Type of template we want to get, defaults to single.
	 * * @param	 mixed $recipe_type Type of recipe we're displaying.
	 */
	public static function get_template_by_type( $type = 'single', $recipe_type = 'food' ) {
		$mode = 'modern' === WPRM_Settings::get( 'recipe_template_mode' ) ? '_modern' : '';

		// Archive and AMP template setting only exists in modern mode.
		if ( in_array( $type, array( 'archive', 'amp' ) ) && '_modern' !== $mode ) {
			$type = 'single';
		}
		if ( 'pdf' === $type && '_modern' !== $mode ) {
			return self::get_template_by_type( 'print', $recipe_type );
		}

		switch ( $type ) {
			case 'amp':
				$template_slug = WPRM_Settings::get( 'default_recipe_amp_template' );
				break;
			case 'archive':
				$template_slug = WPRM_Settings::get( 'default_recipe_archive_template' );
				break;
			case 'feed':
				$template_slug = WPRM_Settings::get( 'default_recipe_feed_template' );
				break;
			case 'print':
				if ( '_modern' === $mode ) {
					if ( 'food' === $recipe_type ) { 
						$template_slug = WPRM_Settings::get( 'default_print_template' . $mode );
					} else {
						$template_slug = WPRM_Settings::get( 'default_' . $recipe_type . '_print_template' . $mode );
					}
				} else {
					$template_slug = WPRM_Settings::get( 'default_print_template' . $mode );
				}
				break;
			case 'pdf':
				if ( 'food' === $recipe_type ) {
					$template_slug = WPRM_Settings::get( 'default_pdf_template' . $mode );
				} else {
					$template_slug = WPRM_Settings::get( 'default_' . $recipe_type . '_pdf_template' . $mode );
				}
				break;
			case 'print-collection':
				if ( '_modern' === $mode ) {
					if ( 'food' === $recipe_type ) { 
						$template_slug = WPRM_Settings::get( 'recipe_collections_print_recipes_template' . $mode );
						if ( 'default_print_template' === $template_slug ) {
							$template_slug = WPRM_Settings::get( 'default_print_template' . $mode );
						}
					} else {
						$template_slug = WPRM_Settings::get( 'recipe_collections_print_' . $recipe_type . '_recipes_template' . $mode );
						if ( 'default_print_template' === $template_slug ) {
							$template_slug = WPRM_Settings::get( 'default_' . $recipe_type . '_print_template' . $mode );
						}
					}
				} else {
					$template_slug = WPRM_Settings::get( 'recipe_collections_print_recipes_template' . $mode );
				}
				break;
			case 'favorites-list':
				if ( '_modern' === $mode ) {
					if ( 'food' === $recipe_type ) {
						$template_slug = WPRM_Settings::get( 'favorite_recipes_template' . $mode );
						if ( 'default_recipe_template' === $template_slug ) {
							$template_slug = WPRM_Settings::get( 'default_recipe_template' . $mode );
						}
					} else {
						$template_slug = WPRM_Settings::get( 'favorite_recipes_' . $recipe_type . '_template' . $mode );
						if ( 'default_recipe_template' === $template_slug ) {
							$template_slug = WPRM_Settings::get( 'default_' . $recipe_type . '_recipe_template' . $mode );
						}
					}
				} else {
					return self::get_template_by_type( 'single', $recipe_type );
				}
				break;
			case 'snippet':
				if ( 'food' === $recipe_type ) { 
					$template_slug = WPRM_Settings::get( 'recipe_snippets_template' );
				} else {
					$template_slug = WPRM_Settings::get( $recipe_type . '_recipe_snippets_template' );
				}
				break;
			case 'roundup':
				if ( 'food' === $recipe_type ) { 
					$template_slug = WPRM_Settings::get( 'recipe_roundup_template' );
				} else {
					$template_slug = WPRM_Settings::get( $recipe_type . '_recipe_roundup_template' );
				}
				break;
			default:
				if ( '_modern' === $mode ) {
					if ( 'food' === $recipe_type ) { 
						$template_slug = WPRM_Settings::get( 'default_recipe_template' . $mode );
					} else {
						$template_slug = WPRM_Settings::get( 'default_' . $recipe_type . '_recipe_template' . $mode );
					}
				} else {
					$template_slug = WPRM_Settings::get( 'default_recipe_template' . $mode );
				}
		}

		// Account for "Use same as Default Print Template" setting.
		if ( 'pdf' === $type && 'default_print_template' === $template_slug ) {
			return self::get_template_by_type( 'print', $recipe_type );
		}

		// Account for "Use same as Default Recipe Template" setting, but prevent infinite loop.
		if ( 'default_recipe_template' === $template_slug && 'single' !== $type ) {
			return self::get_template_by_type( 'single', $recipe_type );
		}

		$template = self::get_template_by_slug( $template_slug );

		// Only allow Premium templates if Premium is active.
		if ( $template && $template['premium'] && ! WPRM_Addons::is_active( 'premium' ) ) {
			$template = false;
		}

		// Get default template if the template in the settings doesn't exist anymore.
		if ( ! $template ) {
			switch ( $type ) {
				case 'amp':
					$template_slug = WPRM_Settings::get_default( 'default_recipe_amp_template' );
					break;
				case 'archive':
					$template_slug = WPRM_Settings::get_default( 'default_recipe_archive_template' );
					break;
				case 'feed':
					$template_slug = WPRM_Settings::get_default( 'default_recipe_feed_template' );
					break;
				case 'print':
					if ( '_modern' === $mode ) {
						if ( 'food' === $recipe_type ) { 
							$template_slug = WPRM_Settings::get_default( 'default_print_template' . $mode );
						} else {
							$template_slug = WPRM_Settings::get_default( 'default_' . $recipe_type . '_print_template' . $mode );
						}
					} else {
						$template_slug = WPRM_Settings::get_default( 'default_print_template' . $mode );
					}
					break;
				case 'pdf':
					if ( 'food' === $recipe_type ) {
						$template_slug = WPRM_Settings::get_default( 'default_pdf_template' . $mode );
					} else {
						$template_slug = WPRM_Settings::get_default( 'default_' . $recipe_type . '_pdf_template' . $mode );
					}
					break;
				case 'print-collection':
					if ( '_modern' === $mode ) {
						if ( 'food' === $recipe_type ) { 
							$template_slug = WPRM_Settings::get_default( 'recipe_collections_print_recipes_template' . $mode );
						} else {
							$template_slug = WPRM_Settings::get_default( 'recipe_collections_print_' . $recipe_type . '_recipes_template' . $mode );
						}
					} else {
						$template_slug = WPRM_Settings::get_default( 'recipe_collections_print_recipes_template' . $mode );
					}
					break;
				case 'snippet':
					if ( 'food' === $recipe_type ) { 
						$template_slug = WPRM_Settings::get_default( 'recipe_snippets_template' );
					} else {
						$template_slug = WPRM_Settings::get_default( $recipe_type . '_recipe_snippets_template' );
					}
					break;
				case 'roundup':
					if ( 'food' === $recipe_type ) { 
						$template_slug = WPRM_Settings::get_default( 'recipe_roundup_template' );
					} else {
						$template_slug = WPRM_Settings::get_default( $recipe_type . '_recipe_roundup_template' );
					}
					break;
				default:
					if ( '_modern' === $mode ) {
						if ( 'food' === $recipe_type ) { 
							$template_slug = WPRM_Settings::get_default( 'default_recipe_template' . $mode );
						} else {
							$template_slug = WPRM_Settings::get_default( 'default_' . $recipe_type . '_recipe_template' . $mode );
						}
					} else {
						$template_slug = WPRM_Settings::get_default( 'default_recipe_template' . $mode );
					}
			}

			// Account for "Use same as Default Print Template" setting.
			if ( 'pdf' === $type && 'default_print_template' === $template_slug ) {
				return self::get_template_by_type( 'print', $recipe_type );
			}

			// Account for "Use same as Default Recipe Template" setting, but prevent infinite loop.
			if ( 'default_recipe_template' === $template_slug && 'single' !== $type ) {
				return self::get_template_by_type( 'single', $recipe_type );
			}

			// Still no slug found? Fall back to single template, but prevent infinite loop.
			if ( false === $template_slug && 'single' !== $type ) {
				return self::get_template_by_type( 'single', $recipe_type );
			}

			$template = self::get_template_by_slug( $template_slug );
		}

		return $template;
	}

	/**
	 * Save a template.
	 *
	 * @since	4.0.0
	 * @param	mixed $template Template to save.
	 */
	public static function save_template( $template, $expected_revision = null ) {
		return WPRM_Template_Store::save( $template, $expected_revision );
	}

	/**
	 * Normalize a modern template without writing storage.
	 *
	 * @param array $template Template to normalize.
	 * @return array Template prepared for database storage.
	 */
	public static function prepare_template_for_save( $template ) {
		$templates = self::get_templates();
		$slug = isset( $template['slug'] ) && false !== $template['slug'] ? self::slugify( $template['slug'] ) : false;
		$old_slug = isset( $template['oldSlug'] ) ? self::slugify( $template['oldSlug'] ) : $slug;

		// New slug needed.
		if ( ! $slug || ( array_key_exists( $slug, $templates['modern'] ) && 'file' === $templates['modern'][ $slug ]['location'] ) ) {
			$slug_base = substr( self::slugify( $template['name'] ), 0, 70 );

			$slug = $slug_base;
			$i = 2;
			while ( array_key_exists( $slug, $templates['modern'] ) || WPRM_Template_Store::option_exists( 'wprm_template_' . $slug ) ) {
				$slug = $slug_base . '-' . $i;
				$i++;
			}

			if ( $old_slug ) {
				// Need to update CSS and HTML classes.
				$template['slug'] = $old_slug;
				$template = WPRM_Template_Package::rewrite_slug( $template, $slug );
			}
		}		

		// Sanitize template.
		$sanitized_template['mode'] = 'modern';
		$sanitized_template['location'] = 'database';
		$sanitized_template['custom'] = true;
		$sanitized_template['dir'] = false;
		$sanitized_template['url'] = false;
		$sanitized_template['stylesheet'] = false;
		$sanitized_template['screenshot'] = false;

		$sanitized_template['premium'] = ! empty( $template['premium'] );
		$sanitized_template['type'] = sanitize_key( $template['type'] );
		$sanitized_template['slug'] = $slug;
		$sanitized_template['name'] = sanitize_text_field( $template['name'] );
		$sanitized_template['css'] = trim( $template['css'] );
		$sanitized_template['html'] = trim( $template['html'] );

		// Fonts.
		$fonts = isset( $template['fonts'] ) ? $template['fonts'] : array();
		$sanitized_template['fonts'] = array_map( 'sanitize_text_field', $fonts );

		// Format version (20.0.0): absent means 1. The Template Editor of 20.0.0 saves 2, see
		// docs/plans/archive/20.0.0-template-editor.md. Older plugin versions ignore it.
		if ( isset( $template['formatVersion'] ) ) {
			$sanitized_template['formatVersion'] = max( 1, min( 99, intval( $template['formatVersion'] ) ) );
		}

		// The template this one was made from when the Template Editor made the site's own version.
		if ( isset( $template['basedOn'] ) && is_array( $template['basedOn'] ) ) {
			$sanitized_template['basedOn'] = array(
				'slug' => isset( $template['basedOn']['slug'] ) ? self::slugify( $template['basedOn']['slug'] ) : '',
				'location' => isset( $template['basedOn']['location'] ) ? sanitize_key( $template['basedOn']['location'] ) : '',
				'name' => isset( $template['basedOn']['name'] ) ? sanitize_text_field( $template['basedOn']['name'] ) : '',
			);
		}

		return $sanitized_template;
	}

	/**
	 * Sluggify the name of a template.
	 *
	 * @since	8.3.0
	 * @param	mixed $slug Starting text.
	 */
	public static function slugify( $slug ) {
		$slug = strtolower( $slug );
		$slug = preg_replace( '/[^a-z0-9-_\s]+/', '', $slug );
		$slug = str_replace( ' ', '-', $slug);
		$slug = trim( $slug, '-' );
		
		if ( ! $slug ) {
			$slug = 'recipe-template';
		}

		return $slug;
	}

	/**
	 * Delete a template.
	 *
	 * @since	4.0.0
	 * @param	mixed $slug Slug of the template to delete.
	 */
	public static function delete_template( $slug ) {
		return WPRM_Template_Store::delete( $slug );
	}

	/**
	 * Get all available templates.
	 *
	 * @since    1.2.0
	 * @param	 mixed $mode Mode to get the templates for.
	 */
	public static function reset_cache() { self::$templates = array(); self::$templates_by_slug = array(); }

	public static function get_templates() {
		if ( empty( self::$templates ) ) {
			self::load_templates();
		}

		foreach ( self::$templates['modern'] as $slug => $template ) { self::$templates['modern'][$slug] = WPRM_Template_Store::describe( $template ); }

		// Drafts shown to their editor in place of the published template (Template Editor previews).
		foreach ( self::$preview_templates as $slug => $template ) { self::$templates['modern'][ $slug ] = $template; }

		return self::$templates;
	}

	/**
	 * Use a draft in place of a template for the rest of this request. Only the Template Editor's
	 * previews call this, after checking that the person may edit templates.
	 *
	 * @since	20.0.0
	 * @param	string $slug     Slug the draft takes the place of.
	 * @param	array  $template Template (mode modern, location database).
	 */
	public static function set_preview_template( $slug, $template ) {
		self::$preview_templates[ $slug ] = $template;
	}

	/**
	 * Stop using drafts in place of templates.
	 *
	 * @since	20.0.0
	 */
	public static function clear_preview_templates() {
		self::$preview_templates = array();
	}

	/**
	 * Get the templates with one slug, in the shape and with the precedence of get_templates(): a later location
	 * overrides an earlier one with the same slug and mode, a database template overrides a modern file template.
	 *
	 * @since    20.0.0
	 * @param	 mixed $slug Template slug.
	 * @return	 array|false Templates by mode, or false when the slug cannot be looked up directly.
	 */
	private static function get_templates_for_slug( $slug ) {
		// Only plain slugs map to a directory name directly. Anything else goes through the full list.
		if ( ! is_string( $slug ) || ! preg_match( '/^[a-z0-9_-]+$/', $slug ) ) {
			return false;
		}

		if ( ! isset( self::$templates_by_slug[ $slug ] ) ) {
			$templates = array(
				'legacy' => array(),
				'modern' => array(),
			);

			foreach ( self::get_template_locations() as $location ) {
				$dir = $location['dir'] . $slug;

				if ( is_dir( $dir ) ) {
					$template = self::load_template( $dir, $location['url'], $location['custom'], $location['premium'] );
					$templates[ $template['mode'] ][ $slug ] = $template;
				}
			}

			$db_templates = WPRM_Template_Store::get_option( 'wprm_templates', array() );

			if ( in_array( $slug, $db_templates, true ) ) {
				$template = WPRM_Template_Store::get_option( 'wprm_template_' . $slug, false );

				if ( is_array( $template ) && $template ) {
					// Same broken slug check as load_templates().
					if ( $slug !== self::slugify( $slug ) ) {
						$template['brokenSlug'] = true;
					}

					$templates['modern'][ $slug ] = $template;
				}
			}

			if ( isset( $templates['modern'][ $slug ] ) ) {
				$templates['modern'][ $slug ] = WPRM_Template_Store::describe( $templates['modern'][ $slug ] );
			}

			self::$templates_by_slug[ $slug ] = $templates;
		}

		return self::$templates_by_slug[ $slug ];
	}

	/**
	 * Directories that hold one template per subdirectory, from lowest to highest precedence.
	 *
	 * @since    20.0.0
	 */
	private static function get_template_locations() {
		$locations = array(
			array( 'dir' => WPRM_DIR . 'templates/recipe/legacy/', 'url' => WPRM_URL . 'templates/recipe/legacy/', 'custom' => false, 'premium' => false ),
			array( 'dir' => WPRM_DIR . 'templates/recipe/modern/', 'url' => WPRM_URL . 'templates/recipe/modern/', 'custom' => false, 'premium' => false ),
			array( 'dir' => WPRM_DIR . 'templates/recipe/premium/', 'url' => WPRM_URL . 'templates/recipe/premium/', 'custom' => false, 'premium' => true ),
		);

		if ( WPRM_Addons::is_active( 'premium' ) ) {
			$locations[] = array( 'dir' => WPRMP_DIR . 'templates/recipe/legacy/', 'url' => WPRMP_URL . 'templates/recipe/legacy/', 'custom' => false, 'premium' => true );
		}

		$theme_dir = get_template_directory();
		$locations[] = array( 'dir' => $theme_dir . '/wprm-templates/recipe/', 'url' => get_template_directory_uri() . '/wprm-templates/recipe/', 'custom' => true, 'premium' => false );

		if ( get_stylesheet_directory() !== $theme_dir ) {
			$locations[] = array( 'dir' => get_stylesheet_directory() . '/wprm-templates/recipe/', 'url' => get_stylesheet_directory_uri() . '/wprm-templates/recipe/', 'custom' => true, 'premium' => false );
		}

		return $locations;
	}

	/**
	 * Load all available templates.
	 *
	 * @since    1.2.0
	 */
	private static function load_templates() {
		$templates = array(
			'legacy' => array(),
			'modern' => array(),
		);

		// Load legacy templates.
		$dirs = array_filter( glob( WPRM_DIR . 'templates/recipe/legacy/*' ), 'is_dir' );
		$url = WPRM_URL . 'templates/recipe/legacy/';

		foreach ( $dirs as $dir ) {
			$template = self::load_template( $dir, $url, false );
			$templates[ $template['mode'] ][ $template['slug'] ] = $template;
		}

		// Load modern templates.
		$dirs = array_filter( glob( WPRM_DIR . 'templates/recipe/modern/*' ), 'is_dir' );
		$url = WPRM_URL . 'templates/recipe/modern/';

		foreach ( $dirs as $dir ) {
			$template = self::load_template( $dir, $url, false );
			$templates[ $template['mode'] ][ $template['slug'] ] = $template;
		}

		// Load premium modern templates.
		$dirs = array_filter( glob( WPRM_DIR . 'templates/recipe/premium/*' ), 'is_dir' );
		$url = WPRM_URL . 'templates/recipe/premium/';

		foreach ( $dirs as $dir ) {
			$template = self::load_template( $dir, $url, false, true );
			$templates[ $template['mode'] ][ $template['slug'] ] = $template;
		}

		// Load premium legacy templates.
		if ( WPRM_Addons::is_active( 'premium' ) ) {
			$dirs = array_filter( glob( WPRMP_DIR . 'templates/recipe/legacy/*' ), 'is_dir' );
			$url = WPRMP_URL . 'templates/recipe/legacy/';

			foreach ( $dirs as $dir ) {
				$template = self::load_template( $dir, $url, false, true );
				$templates[ $template['mode'] ][ $template['slug'] ] = $template;
			}
		}

		// Load custom templates from parent theme.
		$theme_dir = get_template_directory();

		if ( file_exists( $theme_dir . '/wprm-templates' ) && file_exists( $theme_dir . '/wprm-templates/recipe' ) ) {
			$url = get_template_directory_uri() . '/wprm-templates/recipe/';

			$dirs = array_filter( glob( $theme_dir . '/wprm-templates/recipe/*' ), 'is_dir' );

			foreach ( $dirs as $dir ) {
				$template = self::load_template( $dir, $url, true );
				$templates[ $template['mode'] ][ $template['slug'] ] = $template;
			}
		}

		// Load custom templates from child theme (if present).
		if ( get_stylesheet_directory() !== $theme_dir ) {
			$theme_dir = get_stylesheet_directory();

			if ( file_exists( $theme_dir . '/wprm-templates' ) && file_exists( $theme_dir . '/wprm-templates/recipe' ) ) {
				$url = get_stylesheet_directory_uri() . '/wprm-templates/recipe/';

				$dirs = array_filter( glob( $theme_dir . '/wprm-templates/recipe/*' ), 'is_dir' );

				foreach ( $dirs as $dir ) {
					$template = self::load_template( $dir, $url, true );
					$templates[ $template['mode'] ][ $template['slug'] ] = $template;
				}
			}
		}

		// Load templates from database.
		$db_templates = WPRM_Template_Store::get_option( 'wprm_templates', array() );

		foreach ( $db_templates as $slug ) {
			if ( ! is_string( $slug ) || '' === $slug ) { continue; }
			$template = WPRM_Template_Store::get_option( 'wprm_template_' . $slug, false );

			if ( is_array( $template ) && $template ) {
				// Check for potential broken slug.
				if ( $slug !== self::slugify( $slug ) ) {
					$template['brokenSlug'] = true;
				}

				$templates['modern'][ $slug ] = $template;
			}
		}

		self::$templates = $templates;
	}

	/**
	 * Load template from directory.
	 *
	 * @since    1.2.0
	 * @param		 mixed 	 $dir 	  Directory to load the template from.
	 * @param		 mixed 	 $url 	  URL to load the template from.
	 * @param		 boolean $custom  Whether or not this is a custom template included by the user.
	 * @param		 boolean $premium Whether or not this is a premium template.
	 */
	private static function load_template( $dir, $url, $custom = false, $premium = false ) {
		$slug = basename( $dir );
		$name = ucwords( str_replace( '-', ' ', $slug ) );
		$screenshot = false;

		// Screenshots are only for choosing a template in the admin.
		if ( ! is_admin() ) {
			$screenshots = array();
		} elseif ( defined( 'GLOB_BRACE' ) ) {
			$screenshots = glob( $dir . '/' . $slug . '.{jpg,jpeg,png,gif}', GLOB_BRACE );
		} else {
			$screenshots = array();
			$screenshots = array_merge( $screenshots, glob( $dir . '/' . $slug . '.jpg' ) );
			$screenshots = array_merge( $screenshots, glob( $dir . '/' . $slug . '.jpeg' ) );
			$screenshots = array_merge( $screenshots, glob( $dir . '/' . $slug . '.png' ) );
			$screenshots = array_merge( $screenshots, glob( $dir . '/' . $slug . '.gif' ) );
		}

		if ( ! empty( $screenshots ) ) {
			$info = pathinfo( $screenshots[0] );
			$screenshot = $info['extension'];
		}

		// Allow both .min.css and .css as extension.
		$stylesheet = file_exists( $dir . '/' . $slug . '.min.css' ) ? $slug . '.min.css' : $slug . '.css';

		// Check for HTML file.
		$html = file_exists( $dir . '/' . $slug . '.html' ) ? trim( file_get_contents( $dir . '/' . $slug . '.html' ) ) : false;

		$mode = $html ? 'modern' : 'legacy';

		// Check type if modern.
		$type = 'recipe';
		if ( 'modern' === $mode && ! $custom && 'snippet-' === substr( $slug, 0, 8 ) ) {
			$type = 'snippet';
		} elseif ( 'modern' === $mode && ! $custom && 'roundup-' === substr( $slug, 0, 8 ) ) {
			$type = 'roundup';
		} elseif ( 'modern' === $mode && ! $custom && 'favorites-' === substr( $slug, 0, 10 ) ) {
			$type = 'favorites';
		}

		// Bundled fonts declared at the top of the stylesheet, e.g. /* @wprm-fonts frank-ruhl-libre */.
		$fonts = 'modern' === $mode ? self::get_declared_fonts( $dir . '/' . $stylesheet ) : array();

		return array(
			'mode' => $mode,
			'type' => $type,
			'location' => 'file',
			'custom' => $custom,
			'premium' => $premium,
			'name' => $name,
			'slug' => $slug,
			'dir' => $dir,
			'url' => $url . $slug,
			'stylesheet' => $stylesheet,
			'html' => $html,
			'screenshot' => $screenshot,
			'fonts' => $fonts,
		);
	}

	/**
	 * Get the bundled fonts a file template declares in its stylesheet.
	 *
	 * File templates have no stored font list, so they declare the fonts to load
	 * with a comment near the top of their stylesheet: /* @wprm-fonts slug, slug *\/
	 * Only slugs of bundled fonts are kept, in declared order and without duplicates.
	 *
	 * @param	string $stylesheet Path to the template stylesheet.
	 * @return	array Bundled font slugs.
	 */
	private static function get_declared_fonts( $stylesheet ) {
		if ( ! is_file( $stylesheet ) ) {
			return array();
		}

		// The declaration belongs to the stylesheet header, so the start of the file is enough.
		$header = file_get_contents( $stylesheet, false, null, 0, 2048 );

		if ( ! $header || ! preg_match( '/\/\*\s*@wprm-fonts\s+([a-z0-9,\s-]+?)\s*\*\//i', $header, $match ) ) {
			return array();
		}

		$available = WPRM_Template_Fonts::get_available_fonts();
		$fonts = array();

		foreach ( preg_split( '/[\s,]+/', strtolower( $match[1] ) ) as $font ) {
			if ( $font && isset( $available[ $font ] ) && ! in_array( $font, $fonts, true ) ) {
				$fonts[] = $font;
			}
		}

		return $fonts;
	}
}

WPRM_Template_Manager::init();
