<?php
/**
 * Shared tip helper.
 *
 * @link       https://bootstrapped.ventures
 * @since      10.3.2
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Shared tip helper.
 *
 * @since      10.3.2
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Tip {
	const DEFAULT_ICON = 'lightbulb';
	const DEFAULT_ACCENT = '#2b6cb0';
	const DEFAULT_TEXT_COLOR = '#000000';
	const DEFAULT_STYLE = 'left-border-straight';
	const NO_ICON = '__none__';
	const CONTRAST_LIGHT = '#ffffff';
	const CONTRAST_DARK = '#000000';
	// Contrast color in the browser, for an accent PHP can't know (_instructions.scss).
	const CONTRAST_AUTO = 'var(--wprm-tip-contrast-auto, #ffffff)';
	const TEMPLATE_DEFAULTS_CACHE = 'wprm_tip_template_defaults';

	/**
	 * Cached valid icon IDs.
	 *
	 * @since    10.3.2
	 * @var      mixed
	 */
	private static $icon_ids = false;

	/**
	 * Get valid tip styles, in the order they are offered: styles that look alike are next
	 * to each other (the bars, the filled ones, the outlined ones).
	 *
	 * @since    10.3.2
	 */
	public static function get_styles() {
		return array(
			'left-border-straight',
			'left-border-rounded',
			'top-bar',
			'filled',
			'solid',
			'outline',
			'dashed',
			'banner',
			'plain',
			'icon-badge',
		);
	}

	/**
	 * Names of the tip styles, for the style options of the Template Editor.
	 *
	 * @since    20.0.0
	 */
	public static function get_style_options() {
		return array(
			'left-border-straight' => __( 'Left Border Straight', 'wp-recipe-maker' ),
			'left-border-rounded' => __( 'Left Border Rounded', 'wp-recipe-maker' ),
			'top-bar' => __( 'Top Bar', 'wp-recipe-maker' ),
			'filled' => __( 'Filled', 'wp-recipe-maker' ),
			'solid' => __( 'Solid', 'wp-recipe-maker' ),
			'outline' => __( 'Outline', 'wp-recipe-maker' ),
			'dashed' => __( 'Dashed', 'wp-recipe-maker' ),
			'banner' => __( 'Banner', 'wp-recipe-maker' ),
			'plain' => __( 'Plain', 'wp-recipe-maker' ),
			'icon-badge' => __( 'Icon Badge', 'wp-recipe-maker' ),
		);
	}

	/**
	 * Sanitize a tip's label: a short line of plain text, such as "Warning", stored and passed
	 * on as typed. Nothing is encoded or stripped ("<1 day>", "Use &lt; literally" and
	 * "Step %20" stay as they are): control characters and line breaks become spaces, runs
	 * of spaces become one and spaces at the ends go, so sanitizing twice gives the same label.
	 * Escape it where it is output, with escape_label(). getTipLabel() in recipe/tips.js does
	 * the same for the recipe editor.
	 *
	 * @since    20.0.0
	 * @param    mixed $label Label.
	 * @return   string Label, '' for none.
	 */
	public static function sanitize_label( $label ) {
		if ( ! is_string( $label ) && ! is_numeric( $label ) ) {
			return '';
		}

		$label = wp_check_invalid_utf8( (string) $label, true );
		$label = preg_replace( '/[\x00-\x1F\x7F\x{0085}\x{2028}\x{2029}]+/u', ' ', $label );
		$label = preg_replace( '/ {2,}/', ' ', (string) $label );

		return trim( (string) $label, ' ' );
	}

	/**
	 * A label as HTML text. Unlike esc_html(), which leaves what looks like an entity alone,
	 * every "&" is escaped, so a label that says "&lt;" shows "&lt;".
	 *
	 * @since    20.0.0
	 * @param    string $label Sanitized label.
	 */
	public static function escape_label( $label ) {
		return htmlspecialchars( (string) $label, ENT_QUOTES, 'UTF-8', true );
	}

	/**
	 * Decode the label attribute of [wprm-tip]: percent-encoded, as "Insert tip" writes it
	 * (encodeLabelAttribute() in RecipeNotes.js), decoded once. A literal "%" is "%25".
	 *
	 * @since    20.0.0
	 * @param    string $value Attribute value.
	 */
	public static function decode_label_attribute( $value ) {
		return self::sanitize_label( rawurldecode( (string) $value ) );
	}

	/**
	 * The color for text and icons on a background of the accent: white when white has a
	 * contrast of at least 4.5:1 with it (WCAG relative luminance), black otherwise, which
	 * then has more than that. White comes first because an accent of medium lightness, where
	 * both would do, reads as a dark color: the default template's green keeps white text.
	 * getContrastColor() in recipe/tips.js works it out the same way for the recipe editor.
	 * An accent that isn't a hex color gives white here; render() first looks a template's
	 * variable up, and leaves one it can't know to the browser (CONTRAST_AUTO).
	 *
	 * @since    20.0.0
	 * @param    mixed $accent Accent color.
	 * @return   string #ffffff or #000000.
	 */
	public static function get_contrast_color( $accent ) {
		$hex = sanitize_hex_color( trim( (string) $accent ) );
		if ( ! $hex ) {
			return self::CONTRAST_LIGHT;
		}

		$hex = self::expand_hex_color( $hex );
		$with_light = 1.05 / ( self::get_luminance( $hex ) + 0.05 );

		return $with_light >= 4.5 ? self::CONTRAST_LIGHT : self::CONTRAST_DARK;
	}

	/**
	 * Relative luminance of a six-digit hex color, from 0 (black) to 1 (white).
	 *
	 * @since    20.0.0
	 * @param    string $hex Six-digit hex color.
	 */
	private static function get_luminance( $hex ) {
		$channels = array();
		foreach ( array( 1, 3, 5 ) as $index ) {
			$value = hexdec( substr( $hex, $index, 2 ) ) / 255;
			$channels[] = $value <= 0.03928 ? $value / 12.92 : pow( ( $value + 0.055 ) / 1.055, 2.4 );
		}

		return 0.2126 * $channels[0] + 0.7152 * $channels[1] + 0.0722 * $channels[2];
	}

	/**
	 * Normalize supported tip style values.
	 *
	 * @since    10.3.2
	 * @param    mixed $style Tip style.
	 */
	public static function normalize_style( $style ) {
		$style = sanitize_key( trim( (string) $style ) );

		// Legacy value used before split styles were introduced.
		if ( 'left-border' === $style ) {
			$style = 'left-border-straight';
		}

		return in_array( $style, self::get_styles(), true ) ? $style : false;
	}

	/**
	 * Check if style is valid.
	 *
	 * @since    10.3.2
	 * @param    mixed $style Tip style.
	 */
	public static function is_valid_style( $style ) {
		return false !== self::normalize_style( $style );
	}

	/**
	 * Check if a tip icon value explicitly indicates no icon.
	 *
	 * @since    10.3.2
	 * @param    mixed $icon Tip icon value.
	 */
	public static function is_no_icon( $icon ) {
		return self::NO_ICON === strtolower( trim( (string) $icon ) );
	}

	/**
	 * Resolve tip style with fallback.
	 *
	 * @since    10.3.2
	 * @param    mixed $style        Raw style.
	 * @param    mixed $default_style Raw default style.
	 */
	public static function resolve_style( $style, $default_style = self::DEFAULT_STYLE ) {
		$resolved_style = self::normalize_style( $style );
		if ( ! $resolved_style ) {
			$resolved_style = self::normalize_style( $default_style );
		}
		if ( ! $resolved_style ) {
			$resolved_style = self::DEFAULT_STYLE;
		}

		return $resolved_style;
	}

	/**
	 * Validate and sanitize tip accent color value.
	 * Allows hex colors and CSS variables (var(--variable-name)), and the other ways a site
	 * style can write its accent color, which a template's tips may follow: a hex color with
	 * opacity, rgb(), hsl() and a color name (WPRM_Template_Site_Styles::sanitize_value()).
	 *
	 * @since    10.3.2
	 * @param    mixed $accent Accent color value.
	 */
	public static function sanitize_accent( $accent ) {
		if ( ! $accent || ! is_string( $accent ) ) {
			return false;
		}

		$accent = trim( $accent );
		if ( ! $accent ) {
			return false;
		}

		$hex_color = sanitize_hex_color( $accent );
		if ( $hex_color ) {
			return $hex_color;
		}

		// Allow CSS custom property usage, e.g. var(--glacier-accent-color).
		if ( preg_match( '/^var\(\s*--[a-z0-9_-]+\s*\)$/i', $accent ) ) {
			return $accent;
		}

		// A color in another notation; its contrast color is worked out in the browser (CONTRAST_AUTO).
		if ( preg_match( '/^(#[0-9a-f]{4}|#[0-9a-f]{8}|(rgb|rgba|hsl|hsla)\([0-9.,%\s\/deg]+\)|[a-z]{3,30})$/i', $accent ) ) {
			return $accent;
		}

		return false;
	}

	/**
	 * Validate and sanitize tip text color value.
	 * Allows hex colors and CSS variables (var(--variable-name)).
	 *
	 * @since    10.3.2
	 * @param    mixed $text_color Text color value.
	 */
	public static function sanitize_text_color( $text_color ) {
		if ( ! $text_color || ! is_string( $text_color ) ) {
			return false;
		}

		$text_color = trim( $text_color );
		if ( ! $text_color ) {
			return false;
		}

		$hex_color = sanitize_hex_color( $text_color );
		if ( $hex_color ) {
			return $hex_color;
		}

		// Allow CSS custom property usage, e.g. var(--glacier-text-color).
		if ( preg_match( '/^var\(\s*--[a-z0-9_-]+\s*\)$/i', $text_color ) ) {
			return $text_color;
		}

		return false;
	}

	/**
	 * Resolve tip accent with fallback.
	 *
	 * @since    10.3.2
	 * @param    mixed $accent         Raw accent.
	 * @param    mixed $default_accent Raw default accent.
	 */
	public static function resolve_accent( $accent, $default_accent = self::DEFAULT_ACCENT ) {
		$resolved_accent = self::sanitize_accent( $accent );
		if ( ! $resolved_accent ) {
			$resolved_accent = self::sanitize_accent( $default_accent );
		}
		if ( ! $resolved_accent ) {
			$resolved_accent = self::DEFAULT_ACCENT;
		}

		return $resolved_accent;
	}

	/**
	 * Resolve tip text color with fallback.
	 *
	 * @since    10.3.2
	 * @param    mixed $text_color         Raw text color.
	 * @param    mixed $default_text_color Raw default text color.
	 */
	public static function resolve_text_color( $text_color, $default_text_color = self::DEFAULT_TEXT_COLOR ) {
		$resolved_text_color = self::sanitize_text_color( $text_color );
		if ( ! $resolved_text_color ) {
			$resolved_text_color = self::sanitize_text_color( $default_text_color );
		}
		if ( ! $resolved_text_color ) {
			$resolved_text_color = self::DEFAULT_TEXT_COLOR;
		}

		return $resolved_text_color;
	}

	/**
	 * Validate and sanitize tip icon ID or URL.
	 *
	 * @since    10.3.2
	 * @param    mixed $icon Icon ID or URL.
	 */
	public static function sanitize_icon( $icon ) {
		if ( ! $icon || ! is_string( $icon ) ) {
			return false;
		}

		$icon = trim( $icon );
		if ( ! $icon || self::is_no_icon( $icon ) ) {
			return false;
		}

		// Allow custom URLs.
		if ( filter_var( $icon, FILTER_VALIDATE_URL ) ) {
			return $icon;
		}

		$icon_id = sanitize_key( $icon );

		if ( false === self::$icon_ids ) {
			self::$icon_ids = array_keys( WPRM_Icon::get_all() );
		}

		if ( in_array( $icon_id, self::$icon_ids, true ) ) {
			return $icon_id;
		}

		return false;
	}

	/**
	 * Resolve tip icon with fallback and explicit no-icon support.
	 *
	 * @since    10.3.2
	 * @param    mixed $icon                 Raw icon value.
	 * @param    mixed $default_icon         Raw default icon value.
	 * @param    mixed $default_icon_defined Whether default icon was explicitly defined.
	 */
	public static function resolve_icon( $icon, $default_icon = self::DEFAULT_ICON, $default_icon_defined = true ) {
		$icon = trim( (string) $icon );
		$default_icon = trim( (string) $default_icon );
		$default_icon_defined = (bool) $default_icon_defined;

		// Explicit per-tip icon disable always wins.
		if ( self::is_no_icon( $icon ) ) {
			return false;
		}

		$resolved_icon = self::sanitize_icon( $icon );

		if ( ! $resolved_icon && $default_icon ) {
			$resolved_icon = self::sanitize_icon( $default_icon );
		}

		// Explicitly empty default means "no icon".
		if ( ! $resolved_icon && $default_icon_defined && ( '' === $default_icon || self::is_no_icon( $default_icon ) ) ) {
			return false;
		}

		// Missing or invalid non-empty defaults fall back to lightbulb.
		if ( ! $resolved_icon ) {
			$resolved_icon = self::sanitize_icon( self::DEFAULT_ICON );
		}

		return $resolved_icon;
	}

	/**
	 * Tip defaults of the site's default recipe templates, so the recipe editor can show a tip
	 * with options left at their default the way the recipe card will, per recipe type: those
	 * of the template's Instructions block for a tip between the steps, or those of its Notes
	 * block for a [wprm-tip] in the recipe's notes (WPRM_SC_Notes passes them on).
	 *
	 * A recipe shown with another template, through a block or shortcode setting, can still
	 * differ: the editor only knows the site's defaults.
	 *
	 * @since    20.0.0
	 * @param    string $shortcode Block the tip is in: wprm-recipe-instructions or wprm-recipe-notes.
	 */
	public static function get_template_defaults( $shortcode = 'wprm-recipe-instructions' ) {
		$recipe_types = array( 'food', 'howto', 'other' );
		$defaults = array();
		$shortcode = 'wprm-recipe-notes' === $shortcode ? 'wprm-recipe-notes' : 'wprm-recipe-instructions';

		// Legacy templates have no tip settings: they show tips with the plugin's defaults.
		if ( 'modern' !== WPRM_Settings::get( 'recipe_template_mode' ) ) {
			foreach ( $recipe_types as $recipe_type ) {
				$defaults[ $recipe_type ] = self::get_defaults_from_template( false, $shortcode );
			}

			return $defaults;
		}

		// Finding the templates loads all of them, and the editor's data is on most admin pages,
		// so the answer is kept. Writes to stored templates clear it (WPRM_Template_Store::atomic);
		// the key covers what else decides it: the plugin versions, which templates are the
		// defaults, the theme, the files of a default template the theme brings and the site styles.
		$slugs = array();
		foreach ( $recipe_types as $recipe_type ) {
			$slugs[ $recipe_type ] = (string) WPRM_Settings::get( 'food' === $recipe_type ? 'default_recipe_template_modern' : 'default_' . $recipe_type . '_recipe_template_modern' );
		}

		$theme_files = array();
		$theme_dirs = array_unique( array( get_stylesheet_directory(), get_template_directory() ) );
		foreach ( array_unique( array_filter( $slugs ) ) as $slug ) {
			$slug = basename( $slug );

			foreach ( $theme_dirs as $theme_dir ) {
				foreach ( array( '.html', '.css', '.min.css' ) as $extension ) {
					$file = $theme_dir . '/wprm-templates/recipe/' . $slug . '/' . $slug . $extension;
					$theme_files[] = file_exists( $file ) ? filemtime( $file ) : 0;
				}
			}
		}

		$key = md5( wp_json_encode( array(
			2, // Format of the cached defaults.
			$shortcode,
			WPRM_VERSION,
			defined( 'WPRMP_VERSION' ) ? WPRMP_VERSION : '',
			WPRM_Addons::is_active( 'premium' ),
			get_stylesheet(),
			get_template(),
			$slugs,
			$theme_files,
			WPRM_Template_Site_Styles::get(),
		) ) );

		// A few answers are kept, as a multilingual site can have other default templates per language.
		$cached = get_transient( self::TEMPLATE_DEFAULTS_CACHE );
		$cached = is_array( $cached ) ? $cached : array();
		if ( isset( $cached[ $key ] ) && is_array( $cached[ $key ] ) ) {
			return $cached[ $key ];
		}

		foreach ( $recipe_types as $recipe_type ) {
			$template = WPRM_Template_Manager::get_template_by_type( 'single', $recipe_type );

			$defaults[ $recipe_type ] = self::get_defaults_from_template( $template, $shortcode );
		}

		// Two answers per set of default templates: one for each block.
		unset( $cached[ $key ] );
		$cached[ $key ] = $defaults;
		set_transient( self::TEMPLATE_DEFAULTS_CACHE, array_slice( $cached, -10, null, true ), DAY_IN_SECONDS );

		return $defaults;
	}

	/**
	 * Forget the cached tip defaults of the default templates, after a template changed.
	 *
	 * @since    20.0.0
	 */
	public static function clear_template_defaults_cache() {
		delete_transient( self::TEMPLATE_DEFAULTS_CACHE );
	}

	/**
	 * Tip defaults set on a block of a template: its style, icon, accent and text color.
	 *
	 * Reads the first block with that shortcode in a modern template, skipping one in an HTML
	 * comment or escaped as [[...]], falling back to the block's own defaults for whatever it
	 * leaves out, the way the shortcode resolves them.
	 * Legacy templates and templates without the block give the plugin's defaults. A color
	 * set as a CSS variable of the template, such as var(--meadow-accent-color), is looked
	 * up in the template's CSS; a variable it doesn't define (one from the theme) gives the
	 * plugin's default, as the editor can't know it.
	 *
	 * The icon follows how the block hands it on. Instructions use it as the default for a
	 * tip's own icon, so an empty one means no icon. Notes give it to [wprm-tip] as the
	 * tip's own icon, with the plugin's icon as the default, so an empty one is the lightbulb.
	 *
	 * @since    20.0.0
	 * @param    mixed  $template  Template array, as the template manager returns it.
	 * @param    string $shortcode Shortcode of the block, such as wprm-recipe-instructions.
	 * @return   array Style, icon (an icon ID, a URL or the no-icon value), accent and text color as hex colors.
	 */
	public static function get_defaults_from_template( $template, $shortcode ) {
		$atts = array();
		$is_modern = is_array( $template ) && isset( $template['mode'] ) && 'modern' === $template['mode'];

		if ( $is_modern ) {
			$html = isset( $template['html'] ) ? (string) $template['html'] : '';

			if ( $html && false !== strpos( $html, '[' . $shortcode ) ) {
				$html = preg_replace( '/<!--.*?-->/s', '', $html );
				$pattern = get_shortcode_regex( array( $shortcode ) );

				if ( preg_match_all( '/' . $pattern . '/s', $html, $matches, PREG_SET_ORDER ) ) {
					foreach ( $matches as $match ) {
						// [[shortcode]] is shown as text, not run.
						if ( '[' === $match[1] && ']' === $match[6] ) {
							continue;
						}

						$parsed = shortcode_parse_atts( $match[3] );
						$atts = is_array( $parsed ) ? $parsed : array();
						break;
					}
				}
			}
		}

		// The site's values in the settings that follow a site style, as on the recipe card.
		if ( $is_modern && $atts ) {
			$atts = WPRM_Template_Site_Styles::apply_to_template_source( $template, $shortcode, $atts );
		}

		$icon_default = array_key_exists( 'tips_default_icon', $atts ) ? (string) $atts['tips_default_icon'] : self::DEFAULT_ICON;
		$icon = 'wprm-recipe-notes' === $shortcode ? self::resolve_icon( $icon_default, self::DEFAULT_ICON, true ) : self::resolve_icon( '', $icon_default, true );

		return array(
			'style' => self::resolve_style( isset( $atts['tips_style'] ) ? $atts['tips_style'] : '' ),
			'icon' => false === $icon ? self::NO_ICON : $icon,
			'accent' => self::resolve_template_color( isset( $atts['tips_default_accent'] ) ? $atts['tips_default_accent'] : '', $is_modern ? $template : false, self::DEFAULT_ACCENT ),
			'text_color' => self::resolve_template_color( isset( $atts['tips_default_text_color'] ) ? $atts['tips_default_text_color'] : '', $is_modern ? $template : false, self::DEFAULT_TEXT_COLOR ),
		);
	}

	/**
	 * A color of a template setting as a six-digit hex color (what a color field takes): as
	 * set, or the value its template's CSS gives the variable it names. Of a variable, the
	 * last declaration outside comments counts, as it would in the browser for a template
	 * that declares it once per rule.
	 *
	 * @since    20.0.0
	 * @param    mixed  $color    Color as set on the block: a hex color or var(--name).
	 * @param    mixed  $template The modern template the block is in, or false.
	 * @param    string $default  Hex color when the color can't be known.
	 */
	private static function resolve_template_color( $color, $template, $default ) {
		$color = trim( (string) $color );

		$hex_color = sanitize_hex_color( $color );
		if ( $hex_color ) {
			return self::expand_hex_color( $hex_color );
		}

		if ( $template && preg_match( '/^var\(\s*(--[a-z0-9_-]+)\s*\)$/i', $color, $variable ) ) {
			// Only read when needed: a file template's CSS is in its stylesheet.
			$css = WPRM_Template_Manager::get_template_css( $template, false );
			$css = preg_replace( '/\/\*.*?\*\//s', '', (string) $css );

			$declaration = '/(?<![a-z0-9_-])' . preg_quote( $variable[1], '/' ) . '\s*:\s*(#[0-9a-f]{3}(?:[0-9a-f]{3})?)\s*(?:!important\s*)?(?=[;}]|$)/i';
			if ( $css && preg_match_all( $declaration, $css, $values ) ) {
				$hex_color = sanitize_hex_color( end( $values[1] ) );
				if ( $hex_color ) {
					return self::expand_hex_color( $hex_color );
				}
			}
		}

		return $default;
	}

	/**
	 * A hex color with six digits, in lowercase: #abc becomes #aabbcc.
	 *
	 * @since    20.0.0
	 * @param    string $color Valid three or six-digit hex color.
	 */
	private static function expand_hex_color( $color ) {
		$color = strtolower( $color );

		if ( 4 === strlen( $color ) ) {
			$color = '#' . $color[1] . $color[1] . $color[2] . $color[2] . $color[3] . $color[3];
		}

		return $color;
	}

	/**
	 * The contrast color of an accent on the recipe card. An accent that is a variable of the
	 * template being rendered is looked up in its CSS, as the recipe editor's defaults are
	 * (get_defaults_from_template()), so both pick the same color. A variable the template
	 * doesn't define (one of the theme) is left to the browser: CONTRAST_AUTO, worked out in CSS
	 * where relative colors are supported, white elsewhere.
	 *
	 * @since    20.0.0
	 * @param    string $accent Resolved accent: a hex color or var(--name).
	 */
	public static function get_render_contrast_color( $accent ) {
		if ( sanitize_hex_color( $accent ) ) {
			return self::get_contrast_color( $accent );
		}

		$template = class_exists( 'WPRM_Template_Manager' ) ? WPRM_Template_Manager::get_rendering_template() : false;
		$hex = $template && isset( $template['mode'] ) && 'modern' === $template['mode'] ? self::resolve_template_color( $accent, $template, '' ) : '';

		return $hex ? self::get_contrast_color( $hex ) : self::CONTRAST_AUTO;
	}

	/**
	 * Render tip markup.
	 *
	 * A Solid tip has the accent as background: its text and icon take the tip's own text
	 * color ('text_color'), or else the contrast color of the accent, never the default text
	 * color, which is chosen for the light styles. An Icon badge tip has its icon in the
	 * contrast color, on a circle of the accent.
	 * A label shows on a line of its own above the text; without one there is no markup for it.
	 *
	 * @since    10.3.2
	 * @param    mixed $text    Tip text content.
	 * @param    mixed $options Rendering options.
	 */
	public static function render( $text, $options = array() ) {
		$options = wp_parse_args(
			$options,
			array(
				'id' => '',
				'wrapper' => 'div',
				'classes' => array(),
				'css' => '',
				'style' => '',
				'style_default' => self::DEFAULT_STYLE,
				'style_class_prefixes' => array( 'wprm-recipe-tip-style-' ),
				'accent' => '',
				'accent_default' => self::DEFAULT_ACCENT,
				'text_color' => '',
				'text_color_default' => self::DEFAULT_TEXT_COLOR,
				'icon' => '',
				'icon_default' => self::DEFAULT_ICON,
				'icon_default_defined' => true,
				'icon_classes' => array( 'wprm-recipe-icon', 'wprm-recipe-tip-icon' ),
				'text_classes' => array( 'wprm-recipe-tip-text' ),
				'label' => '',
			)
		);

		$style = self::resolve_style( $options['style'], $options['style_default'] );
		$accent = self::resolve_accent( $options['accent'], $options['accent_default'] );
		$text_color = self::resolve_text_color( $options['text_color'], $options['text_color_default'] );
		$icon = self::resolve_icon( $options['icon'], $options['icon_default'], $options['icon_default_defined'] );
		$label = self::sanitize_label( $options['label'] );

		// The color of the icon: the accent, or on the accent the color that reads on it.
		$icon_color = $accent;
		if ( 'solid' === $style || 'icon-badge' === $style ) {
			$contrast = self::get_render_contrast_color( $accent );

			if ( 'solid' === $style ) {
				$own_text_color = self::sanitize_text_color( $options['text_color'] );
				$text_color = $own_text_color ? $own_text_color : $contrast;
				$icon_color = $text_color;
			} else {
				$icon_color = $contrast;
			}
		}

		$classes = array();
		$classes_raw = $options['classes'];
		if ( ! is_array( $classes_raw ) ) {
			$classes_raw = array( $classes_raw );
		}
		foreach ( $classes_raw as $class_raw ) {
			$class_raw = trim( (string) $class_raw );
			if ( ! $class_raw ) {
				continue;
			}

			$class_names = preg_split( '/\s+/', $class_raw );
			foreach ( $class_names as $class_name ) {
				if ( $class_name ) {
					$classes[] = sanitize_html_class( $class_name );
				}
			}
		}
		$classes[] = 'wprm-recipe-tip';
		if ( '' !== $label ) {
			$classes[] = 'wprm-recipe-tip-has-label';
		}

		$style_class_prefixes = is_array( $options['style_class_prefixes'] ) ? $options['style_class_prefixes'] : array();
		foreach ( $style_class_prefixes as $prefix ) {
			if ( $prefix ) {
				$classes[] = $prefix . $style;
			}
		}

		$classes = array_filter( array_unique( $classes ) );

		$css = '--wprm-tip-accent: ' . $accent . ';';
		$css .= '--wprm-tip-text-color: ' . $text_color . ';';
		if ( $options['css'] ) {
			$css .= (string) $options['css'];
		}
		$style_attr = WPRM_Shortcode_Helper::get_inline_style( $css );

		$id = '';
		if ( $options['id'] ) {
			$id = ' id="' . esc_attr( $options['id'] ) . '"';
		}

		$wrapper = WPRM_Shortcode_Helper::sanitize_html_element( $options['wrapper'] );
		$output = '<' . $wrapper . $id . ' class="' . esc_attr( implode( ' ', $classes ) ) . '"' . $style_attr . '>';

		if ( $icon ) {
			$icon_classes = is_array( $options['icon_classes'] ) ? $options['icon_classes'] : array( 'wprm-recipe-icon', 'wprm-recipe-tip-icon' );
			// A multicolor icon or an image keeps its own colors (WPRM_Icon::get()).
			if ( filter_var( $icon, FILTER_VALIDATE_URL ) || preg_match( '/-color$/i', $icon ) ) {
				$icon_classes[] = 'wprm-recipe-tip-icon-keep-colors';
			}
			$icon_classes = array_map( 'sanitize_html_class', array_filter( array_unique( $icon_classes ) ) );

			// A color only the browser knows can't be written into the SVG: it draws in
			// currentColor, which the icon gets from its style.
			$icon_style = '';
			if ( self::CONTRAST_AUTO === $icon_color ) {
				$icon_style = ' style="' . esc_attr( 'color: ' . $icon_color . ';' ) . '"';
				$icon_color = 'currentColor';
			}
			$output .= '<span class="' . esc_attr( implode( ' ', $icon_classes ) ) . '" aria-hidden="true"' . $icon_style . '>' . WPRM_Icon::get( $icon, $icon_color ) . '</span>';
		}

		if ( '' !== $label ) {
			$output .= '<div class="wprm-recipe-tip-label">' . self::escape_label( $label ) . '</div>';
		}

		if ( $text ) {
			$text_classes = is_array( $options['text_classes'] ) ? $options['text_classes'] : array( 'wprm-recipe-tip-text' );
			$text_classes = array_map( 'sanitize_html_class', array_filter( array_unique( $text_classes ) ) );
			$output .= '<div class="' . esc_attr( implode( ' ', $text_classes ) ) . '">' . $text . '</div>';
		}

		$output .= '</' . $wrapper . '>';

		return $output;
	}
}
