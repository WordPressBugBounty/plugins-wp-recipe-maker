<?php
/**
 * Site styles: a few values every template can follow.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/template-editor
 */

/**
 * Site styles are stored in one small option (wprm_site_styles) and start unset, so nothing changes
 * on an existing site until the owner sets one. The values are swapped into a template's CSS when it
 * is rendered (WPRM_Template_Manager::get_template_css()). The template itself keeps its own values,
 * so an exported template looks the same on a site without site styles.
 *
 * Which template property follows which role (see "siteStyles" in blocks.json):
 * - "site=<role>" in the property comment: follows that role;
 * - "site=none": keeps its own value;
 * - otherwise: follows the role that lists the property id, when the property type matches.
 * A template opts out as a whole with the comment "/* wprm_site_styles=off *\/".
 *
 * Shortcode attributes follow a role too (round 6): the attribute site_<role> on a shortcode names
 * the attributes that follow it, as in [wprm-recipe-print button_color="#5A822B"
 * site_accent="button_color,border_color"]. The template's own value stays in the shortcode as the
 * fallback. Only attributes whose type matches the role follow. The values are swapped in where
 * every template shortcode reads its attributes (WPRM_Template_Shortcode::get_attributes()), so no
 * template HTML is rewritten, and older plugin versions ignore the extra attribute.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/template-editor
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Template_Site_Styles {

	/**
	 * Option holding the values.
	 *
	 * @since 20.0.0
	 */
	const OPTION = 'wprm_site_styles';

	/**
	 * Start of the shortcode attribute that names the attributes following a role: site_accent.
	 *
	 * @since 20.0.0
	 */
	const ATTRIBUTE_PREFIX = 'site_';

	/**
	 * Template properties of built-in templates that follow a role although their CSS has no
	 * site=<role> of its own: slug => property id => role. Basic and Classic ignore the accent
	 * (the owner, round 7). Boxes and Cutout follow it since round 8: their big coloured surfaces
	 * (Boxes' header boxes and meta boxes, Cutout's top header) and their links. Text on those
	 * surfaces keeps its own colour; the links inside them are in BUILT_IN_ON.
	 *
	 * The mark (site=<role>) is added to their property comments where the template's own CSS is
	 * read (the editor, export, the followers of a role) and when the role is set. With the role
	 * unset the rendered CSS stays exactly as it was before 20.0.0.
	 *
	 * @since 20.0.0
	 */
	const BUILT_IN_CSS = array(
		'chic' => array( 'link' => 'accent' ),
		'boxes' => array(
			'link' => 'accent',
			'header_background' => 'accent',
			'meta_background' => 'accent',
		),
		'cutout' => array(
			'link' => 'accent',
			'top_header_background' => 'accent',
		),
	);

	/**
	 * Colours of built-in templates that sit on a surface following a role: slug => property id =>
	 * property id of that surface. While the surface follows a role that is set they are drawn in
	 * ON_SURFACE_COLOR, the colour of the text on those surfaces: Boxes' and Cutout's links in
	 * their coloured headers and boxes were a blue and a black of their own, which cannot be read
	 * (or seen at all) on a blue, red or dark accent. With the role unset they keep their own
	 * colour, so nothing changes for a site without an accent; the same once the owner gives the
	 * surface a colour of its own (site=none), which need not be dark.
	 *
	 * The mark in the property comment is on=<surface property id>, added in the same places as
	 * site=<role>.
	 *
	 * @since 20.0.0
	 */
	const BUILT_IN_ON = array(
		'boxes' => array(
			'header_link' => 'header_background',
			'meta_link' => 'meta_background',
		),
		'cutout' => array(
			'top_header_link' => 'top_header_background',
		),
	);

	/**
	 * The colour of a property marked on=<surface> while that surface follows a role that is set.
	 *
	 * @since 20.0.0
	 */
	const ON_SURFACE_COLOR = '#ffffff';

	/**
	 * Bundled fonts already printed for site styles on this page.
	 *
	 * @since 20.0.0
	 * @var   array
	 */
	private static $loaded_fonts = array();

	/**
	 * Values in use for this request, when a preview overrides them.
	 *
	 * @since 20.0.0
	 * @var   array|null
	 */
	private static $override = null;

	/**
	 * Sanitised stored values for this request, by stored value.
	 *
	 * @since 20.0.0
	 * @var   array
	 */
	private static $sanitized = array();

	/**
	 * Results of apply() for this request, by CSS and values.
	 *
	 * @since 20.0.0
	 * @var   array
	 */
	private static $applied = array();

	/**
	 * Results of get_followed_roles() for this request, by CSS.
	 *
	 * @since 20.0.0
	 * @var   array
	 */
	private static $followed = array();

	/**
	 * Whether a template opts out, for the templates rendered in this request, by slug and CSS.
	 *
	 * @since 20.0.0
	 * @var   array
	 */
	private static $template_opt_out = array();

	/**
	 * Register actions and filters.
	 *
	 * @since 20.0.0
	 */
	public static function init() {
		add_action( 'wprm_print_head', array( __CLASS__, 'print_theme_variables' ) );
	}

	/**
	 * The print page leaves the theme's styles out, so a site style set to one of the theme's
	 * colors (var(--wp--preset--color--accent), a swatch of the color field) would name a color
	 * that is not there: the followed Print button of Chic had no background. When a site style
	 * names a theme variable, the print page gets the theme's variables, and nothing else of it.
	 *
	 * @since 20.0.0
	 */
	public static function print_theme_variables() {
		$needed = false;
		foreach ( self::get() as $value ) {
			if ( is_string( $value ) && false !== strpos( $value, 'var(--wp--' ) ) {
				$needed = true;
				break;
			}
		}
		if ( ! $needed || ! function_exists( 'wp_get_global_stylesheet' ) ) {
			return;
		}
		$css = wp_get_global_stylesheet( array( 'variables' ) );
		if ( $css ) {
			echo '<style id="wprm-print-theme-variables">' . wp_strip_all_tags( $css ) . '</style>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- CSS of WordPress itself.
		}
	}

	/**
	 * Role definitions from blocks.json.
	 *
	 * @since 20.0.0
	 * @return array Role id => definition.
	 */
	public static function get_roles() {
		$description = WPRM_Template_Blocks::get();
		return isset( $description['siteStyles']['roles'] ) ? $description['siteStyles']['roles'] : array();
	}

	/**
	 * The values the site has set. Empty by default.
	 *
	 * @since 20.0.0
	 * @return array Role id => value.
	 */
	public static function get() {
		if ( null !== self::$override ) {
			return self::$override;
		}
		$values = get_option( self::OPTION, array() );
		// Nothing set (the usual case): no role definitions to load.
		if ( ! $values || ! is_array( $values ) ) {
			return array();
		}
		$key = md5( serialize( $values ) ); // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.serialize_serialize -- Cache key only.
		if ( ! isset( self::$sanitized[ $key ] ) ) {
			self::$sanitized = array( $key => self::sanitize( $values ) );
		}
		return self::$sanitized[ $key ];
	}

	/**
	 * Check site style changes from the editor: known roles, and values that are valid for them
	 * ('' unsets a role). A value that is not valid is refused, never turned into an unset.
	 *
	 * @since 20.0.0
	 * @param mixed $changes Role => value.
	 * @return array|WP_Error Role => value, or a validation error.
	 */
	public static function validate_changes( $changes ) {
		if ( ! is_array( $changes ) ) {
			return new WP_Error( 'wprm_template_invalid', __( 'The site styles are not valid.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
		}
		$roles = self::get_roles();
		$valid = array();
		foreach ( $changes as $role => $value ) {
			if ( ! is_string( $role ) || ! isset( $roles[ $role ] ) || ! is_string( $value ) ) {
				return new WP_Error( 'wprm_template_invalid', __( 'One of the site styles does not exist.', 'wp-recipe-maker' ), array( 'status' => 400, 'role' => $role ) );
			}
			if ( '' === trim( $value ) ) {
				$valid[ $role ] = '';
				continue;
			}
			$sanitized = self::sanitize_value( $roles[ $role ], $value );
			if ( '' === $sanitized ) {
				/* translators: %s: name of the site style, for example "Accent color". */
				return new WP_Error( 'wprm_template_invalid', sprintf( __( 'The value for "%s" is not valid.', 'wp-recipe-maker' ), $roles[ $role ]['name'] ), array( 'status' => 400, 'role' => $role ) );
			}
			$valid[ $role ] = $sanitized;
		}
		return $valid;
	}

	/**
	 * Use other values for the rest of this request (draft previews). Null goes back to the stored ones.
	 *
	 * @since 20.0.0
	 * @param array|null $values Values.
	 */
	public static function set_override( $values ) {
		self::$override = null === $values ? null : self::sanitize( $values );
	}

	/**
	 * Keep known roles with valid values; drop the rest.
	 *
	 * @since 20.0.0
	 * @param mixed $values Values.
	 * @return array Role id => value.
	 */
	public static function sanitize( $values ) {
		$sanitized = array();
		if ( ! is_array( $values ) ) {
			return $sanitized;
		}
		foreach ( self::get_roles() as $role => $definition ) {
			if ( ! isset( $values[ $role ] ) || ! is_string( $values[ $role ] ) ) {
				continue;
			}
			$value = self::sanitize_value( $definition, $values[ $role ] );
			if ( '' !== $value ) {
				$sanitized[ $role ] = $value;
			}
		}
		return $sanitized;
	}

	/**
	 * One value, or '' when it is not valid for the role.
	 *
	 * @since 20.0.0
	 * @param array  $definition Role definition.
	 * @param string $value      Value.
	 * @return string Value.
	 */
	public static function sanitize_value( $definition, $value ) {
		$value = trim( wp_strip_all_tags( $value ) );
		switch ( $definition['type'] ) {
			case 'color':
				if ( preg_match( '/^(#[0-9a-f]{3,8}|(rgb|rgba|hsl|hsla)\([0-9.,%\s\/deg]+\)|[a-z]{3,30}|var\(--[a-z0-9_-]+\))$/i', $value ) ) {
					return $value;
				}
				return '';
			case 'font':
				// Family names, quoted or not, separated by commas.
				if ( strlen( $value ) <= 200 && preg_match( '/^[a-z0-9\s,"\'_-]+$/i', $value ) && substr_count( $value, '"' ) % 2 === 0 && substr_count( $value, "'" ) % 2 === 0 ) {
					return $value;
				}
				return '';
			case 'shape':
				foreach ( $definition['options'] as $option ) {
					if ( $option['value'] === $value ) {
						return $value;
					}
				}
				return '';
		}
		return '';
	}

	/**
	 * CSS value of a role for the template property.
	 *
	 * @since 20.0.0
	 * @param string $role  Role.
	 * @param string $value Stored value.
	 * @return string CSS value.
	 */
	private static function css_value( $role, $value ) {
		$roles = self::get_roles();
		if ( 'shape' === $roles[ $role ]['type'] ) {
			foreach ( $roles[ $role ]['options'] as $option ) {
				if ( $option['value'] === $value ) {
					return $option['css'];
				}
			}
		}
		return $value;
	}

	/**
	 * Whether a template's CSS opts out of site styles as a whole.
	 *
	 * @since 20.0.0
	 * @param string $css CSS.
	 * @return bool Whether it opts out.
	 */
	public static function is_opted_out( $css ) {
		return (bool) preg_match( '/\/\*\s*wprm_site_styles=off\s*\*\//', $css );
	}

	/**
	 * The role a property follows, if any.
	 *
	 * @since 20.0.0
	 * @param array $property Property from WPRM_Template_Css_Properties::parse().
	 * @return string|false Role or false.
	 */
	public static function role_for_property( $property ) {
		$roles = self::get_roles();
		if ( isset( $property['fields']['site'] ) ) {
			$role = $property['fields']['site'];
			return isset( $roles[ $role ] ) ? $role : false;
		}
		$type = isset( $property['fields']['type'] ) ? $property['fields']['type'] : 'text';
		foreach ( $roles as $role => $definition ) {
			if ( in_array( $property['id'], $definition['properties'], true ) && in_array( $type, $definition['propertyTypes'], true ) ) {
				return $role;
			}
		}
		return false;
	}

	/**
	 * Roles a template's CSS follows.
	 *
	 * @since 20.0.0
	 * @param string $css CSS.
	 * @return array Role => list of property ids.
	 */
	public static function get_followed_roles( $css ) {
		$followed = array();
		if ( self::is_opted_out( $css ) ) {
			return $followed;
		}
		$key = md5( $css );
		if ( isset( self::$followed[ $key ] ) ) {
			return self::$followed[ $key ];
		}
		foreach ( WPRM_Template_Css_Properties::parse( $css ) as $property ) {
			$role = self::role_for_property( $property );
			if ( $role && ( ! isset( $followed[ $role ] ) || ! in_array( $property['id'], $followed[ $role ], true ) ) ) {
				$followed[ $role ][] = $property['id'];
			}
		}
		if ( count( self::$followed ) > 50 ) {
			self::$followed = array();
		}
		self::$followed[ $key ] = $followed;
		return $followed;
	}

	/**
	 * The marks of BUILT_IN_CSS for a built-in template's CSS: site=<role> added to the property
	 * comments of the listed properties that do not say site= themselves.
	 *
	 * @since 20.0.0
	 * @param array  $template    Template.
	 * @param string $css         Its CSS, as read from its files.
	 * @param bool   $site_styles Whether the CSS is read for rendering with the site styles (true) or
	 *                            as the template's own CSS (false: editor, export, followers).
	 * @return string CSS.
	 */
	public static function mark_built_in_css( $template, $css, $site_styles ) {
		if ( ! $template || 'file' !== $template['location'] || ! empty( $template['custom'] ) || ! isset( self::BUILT_IN_CSS[ $template['slug'] ] ) ) {
			return $css;
		}
		$marks = array(
			'site' => self::BUILT_IN_CSS[ $template['slug'] ],
			'on' => isset( self::BUILT_IN_ON[ $template['slug'] ] ) ? self::BUILT_IN_ON[ $template['slug'] ] : array(),
		);
		if ( $site_styles ) {
			// Rendering: only the marks of roles that are set, so nothing changes while none is.
			$values = self::get();
			$marks['site'] = array_filter( $marks['site'], function( $role ) use ( $values ) {
				return isset( $values[ $role ] );
			} );
			$surfaces = $marks['site'];
			$marks['on'] = array_filter( $marks['on'], function( $surface ) use ( $surfaces ) {
				return isset( $surfaces[ $surface ] );
			} );
			if ( ! $marks['site'] && ! $marks['on'] ) {
				return $css;
			}
		}
		return preg_replace_callback( '/\/\*(\s*)wprm_([a-z0-9_]+)\b([^*]*)\*\//i', function( $match ) use ( $marks ) {
			$id = strtolower( $match[2] );
			$fields = rtrim( $match[3] );
			$space = substr( $match[3], strlen( $fields ) );
			$added = '';
			foreach ( $marks as $field => $list ) {
				if ( isset( $list[ $id ] ) && ! preg_match( '/(^|\s)' . $field . '=/', $match[3] ) ) {
					$added .= ' ' . $field . '=' . $list[ $id ];
				}
			}
			return '' === $added ? $match[0] : '/*' . $match[1] . 'wprm_' . $match[2] . $fields . $added . $space . '*/';
		}, $css );
	}

	/**
	 * Attribute names in a site_<role> list: "button_color, border_color".
	 *
	 * @since 20.0.0
	 * @param mixed $value Attribute value.
	 * @return array Names.
	 */
	public static function parse_follow_list( $value ) {
		$names = array();
		foreach ( explode( ',', is_string( $value ) ? $value : '' ) as $name ) {
			$name = strtolower( trim( $name ) );
			if ( preg_match( '/^[a-z0-9_]+$/', $name ) && ! in_array( $name, $names, true ) ) {
				$names[] = $name;
			}
		}
		return $names;
	}

	/**
	 * The attributes of a shortcode that follow a role: the ones its site_<role> attributes name,
	 * when the shortcode has that attribute and its type matches the role. An attribute named
	 * under two roles follows the first role of blocks.json.
	 *
	 * @since 20.0.0
	 * @param string     $shortcode Shortcode name.
	 * @param array      $atts      Attributes as written (raw).
	 * @param array|null $structure Attribute descriptions (defaults to the registered shortcode's).
	 * @return array Attribute => role.
	 */
	public static function attribute_roles( $shortcode, $atts, $structure = null ) {
		$followed = array();
		if ( ! is_array( $atts ) ) {
			return $followed;
		}
		if ( null === $structure ) {
			$structure = isset( WPRM_Template_Shortcodes::$shortcodes[ $shortcode ] ) ? WPRM_Template_Shortcodes::$shortcodes[ $shortcode ] : array();
		}
		foreach ( self::get_roles() as $role => $definition ) {
			$key = self::ATTRIBUTE_PREFIX . $role;
			if ( ! isset( $atts[ $key ] ) ) {
				continue;
			}
			foreach ( self::parse_follow_list( $atts[ $key ] ) as $name ) {
				$type = isset( $structure[ $name ]['type'] ) ? $structure[ $name ]['type'] : '';
				if ( ! isset( $followed[ $name ] ) && in_array( $type, $definition['propertyTypes'], true ) ) {
					$followed[ $name ] = $role;
				}
			}
		}
		return $followed;
	}

	/**
	 * Swap the site's values into the attributes of a template shortcode that follow a role. Called
	 * by WPRM_Template_Shortcode::get_attributes() for every template shortcode; costs one look at
	 * the attribute names while no site_<role> attribute is written.
	 *
	 * Nothing follows in a template that opts out as a whole. A shortcode outside of a template (in
	 * a post) follows the site's values.
	 *
	 * @since 20.0.0
	 * @param string     $shortcode Shortcode name.
	 * @param array      $raw       Attributes as written.
	 * @param array      $atts      Attributes with their defaults.
	 * @param array|null $values    Values to use instead of the site's (tests).
	 * @return array Attributes.
	 */
	public static function apply_to_attributes( $shortcode, $raw, $atts, $values = null ) {
		if ( ! is_array( $raw ) ) {
			return $atts;
		}
		$asks = false;
		foreach ( $raw as $key => $value ) {
			if ( is_string( $key ) && 0 === strpos( $key, self::ATTRIBUTE_PREFIX ) ) {
				$asks = true;
				break;
			}
		}
		if ( ! $asks ) {
			return $atts;
		}
		$values = null === $values ? self::get() : self::sanitize( $values );
		if ( ! $values || self::rendering_template_opted_out() ) {
			return $atts;
		}
		foreach ( self::attribute_roles( $shortcode, $raw ) as $name => $role ) {
			if ( isset( $values[ $role ] ) && array_key_exists( $name, $atts ) ) {
				$atts[ $name ] = self::css_value( $role, $values[ $role ] );
			}
		}
		return $atts;
	}

	/**
	 * The attributes of a block as its template writes them, with the site's values in the ones
	 * that follow a role: what the block gets when the template renders. For code that reads a
	 * template's source instead of rendering it (the recipe editor's tip defaults).
	 *
	 * @since 20.0.0
	 * @param array  $template  Modern template, as the template manager returns it.
	 * @param string $shortcode Shortcode name.
	 * @param array  $raw       Attributes as written.
	 * @return array Attributes.
	 */
	public static function apply_to_template_source( $template, $shortcode, $raw ) {
		$values = self::get();
		if ( ! $values || ! is_array( $raw ) || ! is_array( $template ) ) {
			return $raw;
		}
		$roles = self::attribute_roles( $shortcode, $raw );
		if ( ! $roles ) {
			return $raw;
		}
		$is_file = isset( $template['location'] ) && 'file' === $template['location'];
		$css = ! $is_file && isset( $template['css'] ) ? $template['css'] : WPRM_Template_Manager::get_template_css( $template, false, false );
		if ( self::is_opted_out( (string) $css ) ) {
			return $raw;
		}
		foreach ( $roles as $name => $role ) {
			if ( isset( $values[ $role ] ) ) {
				$raw[ $name ] = self::css_value( $role, $values[ $role ] );
			}
		}
		return $raw;
	}

	/**
	 * Whether the template whose shortcodes are running opts out of the site styles.
	 *
	 * @since 20.0.0
	 * @return bool Whether it does.
	 */
	private static function rendering_template_opted_out() {
		$template = class_exists( 'WPRM_Template_Manager' ) ? WPRM_Template_Manager::get_rendering_template() : false;
		if ( ! $template || ! isset( $template['mode'] ) || 'modern' !== $template['mode'] ) {
			return false;
		}
		if ( 'file' !== $template['location'] && isset( $template['css'] ) ) {
			return self::is_opted_out( (string) $template['css'] );
		}
		$key = $template['slug'];
		if ( ! isset( self::$template_opt_out[ $key ] ) ) {
			self::$template_opt_out[ $key ] = self::is_opted_out( (string) WPRM_Template_Manager::get_template_css( $template, false, false ) );
		}
		return self::$template_opt_out[ $key ];
	}

	/**
	 * Roles the shortcode attributes of a template's HTML follow.
	 *
	 * @since 20.0.0
	 * @param string $html Template HTML.
	 * @return array Role => list of "shortcode:attribute".
	 */
	public static function get_followed_attribute_roles( $html ) {
		$followed = array();
		// As WordPress runs them: attribute names in any case, and no block that is inside an HTML
		// comment or written as text ([[...]]), which the editor does not list either.
		if ( ! is_string( $html ) || false === stripos( $html, self::ATTRIBUTE_PREFIX ) ) {
			return $followed;
		}
		$html = preg_replace( '/<!--.*?-->/s', '', $html );
		if ( ! preg_match_all( '/(\[?)\[(wprm-[a-z0-9-]+)(\s[^\]]*)?\](\]?)/i', (string) $html, $matches, PREG_SET_ORDER ) ) {
			return $followed;
		}
		foreach ( $matches as $match ) {
			if ( empty( $match[3] ) || false === stripos( $match[3], self::ATTRIBUTE_PREFIX ) || ( '[' === $match[1] && ']' === $match[4] ) ) {
				continue;
			}
			$atts = shortcode_parse_atts( trim( $match[3] ) );
			foreach ( self::attribute_roles( strtolower( $match[2] ), is_array( $atts ) ? $atts : array() ) as $name => $role ) {
				$entry = strtolower( $match[2] ) . ':' . $name;
				if ( ! isset( $followed[ $role ] ) || ! in_array( $entry, $followed[ $role ], true ) ) {
					$followed[ $role ][] = $entry;
				}
			}
		}
		return $followed;
	}

	/**
	 * Roles a template follows: its CSS properties and its shortcode attributes, nothing when it
	 * opts out as a whole.
	 *
	 * @since 20.0.0
	 * @param string $css  CSS (the template's own).
	 * @param string $html HTML.
	 * @return array Role => list of property ids and "shortcode:attribute".
	 */
	public static function get_template_followed_roles( $css, $html ) {
		if ( self::is_opted_out( $css ) ) {
			return array();
		}
		$followed = self::get_followed_roles( $css );
		foreach ( self::get_followed_attribute_roles( $html ) as $role => $entries ) {
			$followed[ $role ] = array_merge( isset( $followed[ $role ] ) ? $followed[ $role ] : array(), $entries );
		}
		return $followed;
	}

	/**
	 * Swap the site's values into template CSS. Does nothing (and costs nothing) while no site
	 * style is set.
	 *
	 * @since 20.0.0
	 * @param string     $css    Template CSS.
	 * @param array|null $values Values to use instead of the site's.
	 * @return array { css, roles } with the roles that were applied.
	 */
	public static function apply( $css, $values = null ) {
		$values = null === $values ? self::get() : self::sanitize( $values );
		if ( ! $values || ! is_string( $css ) || false === strpos( $css, 'wprm_' ) || self::is_opted_out( $css ) ) {
			return array(
				'css' => $css,
				'roles' => array(),
			);
		}
		// The same template CSS is often produced more than once on a page (head, footer fonts).
		$key = md5( $css . "\0" . wp_json_encode( $values ) );
		if ( isset( self::$applied[ $key ] ) ) {
			return self::$applied[ $key ];
		}
		$applied = array();
		// The surfaces of this CSS that follow a role that is set (for on=<surface>, below).
		$surfaces = array();
		if ( false !== strpos( $css, ' on=' ) ) {
			foreach ( WPRM_Template_Css_Properties::parse( $css ) as $property ) {
				$role = self::role_for_property( $property );
				if ( $role && isset( $values[ $role ] ) ) {
					$surfaces[ $property['id'] ] = $role;
				}
			}
		}
		$css = WPRM_Template_Css_Properties::replace_values( $css, function( $property ) use ( $values, $surfaces, &$applied ) {
			// A colour on a surface (on=<surface property>): the text colour of that surface while it
			// follows a role that is set, its own colour otherwise.
			$type = isset( $property['fields']['type'] ) ? $property['fields']['type'] : 'text';
			if ( isset( $property['fields']['on'] ) && 'color' === $type ) {
				$surface = $property['fields']['on'];
				if ( isset( $surfaces[ $surface ] ) ) {
					$applied[ $surfaces[ $surface ] ] = true;
					return self::ON_SURFACE_COLOR;
				}
				return null;
			}
			$role = self::role_for_property( $property );
			if ( ! $role || ! isset( $values[ $role ] ) ) {
				return null;
			}
			$applied[ $role ] = true;
			return self::css_value( $role, $values[ $role ] );
		} );
		if ( count( self::$applied ) > 50 ) {
			self::$applied = array();
		}
		self::$applied[ $key ] = array(
			'css' => $css,
			'roles' => array_keys( $applied ),
		);
		return self::$applied[ $key ];
	}

	/**
	 * Font face CSS for bundled fonts that applied site style fonts use, once per page.
	 *
	 * @since 20.0.0
	 * @param array      $roles  Applied roles.
	 * @param array|null $values Values to use instead of the site's.
	 * @return string CSS.
	 */
	public static function get_font_css( $roles, $values = null ) {
		$values = null === $values ? self::get() : self::sanitize( $values );
		$definitions = self::get_roles();
		$css = '';
		foreach ( $roles as $role ) {
			if ( ! isset( $values[ $role ] ) || 'font' !== $definitions[ $role ]['type'] ) {
				continue;
			}
			foreach ( WPRM_Template_Fonts::get_fonts_in_css( '.x{font-family:' . $values[ $role ] . '}' ) as $font ) {
				if ( ! in_array( $font, self::$loaded_fonts, true ) ) {
					self::$loaded_fonts[] = $font;
					$css .= WPRM_Template_Fonts::get_css_for_font( $font );
				}
			}
		}
		return $css;
	}

	/**
	 * Templates that follow site styles, for the review of a site style change.
	 *
	 * @since 20.0.0
	 * @param array|null $roles Only these roles.
	 * @return array Slug => { name, roles }.
	 */
	public static function get_followers( $roles = null ) {
		$followers = array();
		$templates = WPRM_Template_Manager::get_templates();
		foreach ( $templates['modern'] as $slug => $template ) {
			$followed = self::get_template_followed_roles( (string) WPRM_Template_Manager::get_template_css( $template, false, false ), (string) $template['html'] );
			if ( null !== $roles ) {
				$followed = array_intersect_key( $followed, array_flip( $roles ) );
			}
			if ( $followed ) {
				$followers[ $slug ] = array(
					'name' => $template['name'],
					'roles' => array_keys( $followed ),
				);
			}
		}
		return $followers;
	}

	/**
	 * For every template: the site styles it follows and the ones it does not follow, with why
	 * (the Site styles panel says it for the templates the site uses).
	 *
	 * @since 20.0.0
	 * @return array Slug => { name, follows: roles, declined: role => 'opted-out'|'own-value' }. A
	 *               role in neither list is one the template has no value for.
	 */
	public static function get_use() {
		$use = array();
		$templates = WPRM_Template_Manager::get_templates();
		foreach ( $templates['modern'] as $slug => $template ) {
			$css = (string) WPRM_Template_Manager::get_template_css( $template, false, false );
			$use[ $slug ] = array(
				'name' => $template['name'],
				'follows' => array_keys( self::get_template_followed_roles( $css, (string) $template['html'] ) ),
				'declined' => (object) self::get_declined_roles( $css ),
			);
		}
		return $use;
	}

	/**
	 * Roles a template's CSS would follow by default but does not: the whole template opts out, or
	 * single properties keep their own value (site=none).
	 *
	 * @since 20.0.0
	 * @param string $css CSS.
	 * @return array Role => reason ('opted-out' or 'own-value').
	 */
	public static function get_declined_roles( $css ) {
		$declined = array();
		$opted_out = self::is_opted_out( $css );
		$roles = self::get_roles();
		foreach ( WPRM_Template_Css_Properties::parse( $css ) as $property ) {
			$site = isset( $property['fields']['site'] ) ? $property['fields']['site'] : null;
			if ( null !== $site && 'none' !== $site ) {
				if ( $opted_out && isset( $roles[ $site ] ) ) {
					$declined[ $site ] = 'opted-out';
				}
				continue;
			}
			$type = isset( $property['fields']['type'] ) ? $property['fields']['type'] : 'text';
			foreach ( $roles as $role => $definition ) {
				if ( in_array( $property['id'], $definition['properties'], true ) && in_array( $type, $definition['propertyTypes'], true ) ) {
					if ( $opted_out ) {
						$declined[ $role ] = 'opted-out';
					} elseif ( 'none' === $site && ! isset( $declined[ $role ] ) ) {
						$declined[ $role ] = 'own-value';
					}
				}
			}
		}
		return $declined;
	}

	/**
	 * What a change of site styles does, for its review: every template that changes with it and the
	 * places that show those templates, and the templates that do not change, with the reason.
	 *
	 * @since 20.0.0
	 * @param array      $changes Role => new value ('' to unset).
	 * @param array      $css     Slug => CSS to read instead of the stored template (a draft).
	 * @param array|null $places  Places from WPRM_Template_Places::get() (the places after the
	 *                            publication's place changes).
	 * @param array      $html    Slug => HTML to read instead of the stored template (a draft).
	 * @param array      $new     Templates this publication makes (an own version, a separate copy),
	 *                            which are not stored yet: list of { slug, name, premium, css, html },
	 *                            the slug being the value their places have in $places.
	 * @return array { templates: list of { slug, name, roles, places }, notAffected: list of
	 *               { slug, name, roles, reason } } with reason opted-out, own-value or
	 *               not-available (needs another plan).
	 */
	public static function describe_effects( $changes, $css = array(), $places = null, $html = array(), $new = array() ) {
		$result = array(
			'templates' => array(),
			'notAffected' => array(),
		);
		$roles = array_keys( (array) $changes );
		if ( ! $roles ) {
			return $result;
		}
		$places = null === $places ? WPRM_Template_Places::get() : $places;
		$templates = WPRM_Template_Manager::get_templates();
		$premium = WPRM_Template_Blocks::has_plan( 'premium' );
		$described = array();
		foreach ( $templates['modern'] as $slug => $template ) {
			$described[] = array(
				'slug' => $slug,
				'name' => $template['name'],
				'premium' => $template['premium'],
				'css' => isset( $css[ $slug ] ) ? $css[ $slug ] : (string) WPRM_Template_Manager::get_template_css( $template, false, false ),
				'html' => isset( $html[ $slug ] ) ? $html[ $slug ] : (string) $template['html'],
			);
		}
		foreach ( array_merge( $described, array_values( (array) $new ) ) as $template ) {
			$slug = $template['slug'];
			$followed = array_intersect_key( self::get_template_followed_roles( $template['css'], $template['html'] ), array_flip( $roles ) );
			$declined = array_intersect_key( self::get_declined_roles( $template['css'] ), array_flip( $roles ) );
			if ( $followed && $template['premium'] && ! $premium ) {
				$result['notAffected'][] = array(
					'slug' => $slug,
					'name' => $template['name'],
					'roles' => array_keys( $followed ),
					'reason' => 'not-available',
				);
				continue;
			}
			if ( $followed ) {
				$result['templates'][] = array(
					'slug' => $slug,
					'name' => $template['name'],
					'roles' => array_keys( $followed ),
					'places' => WPRM_Template_Places::get_places_showing( $slug, $places ),
				);
			}
			foreach ( array_unique( array_values( array_diff_key( $declined, $followed ) ) ) as $reason ) {
				$result['notAffected'][] = array(
					'slug' => $slug,
					'name' => $template['name'],
					'roles' => array_keys( array_filter( $declined, function( $value ) use ( $reason ) {
						return $value === $reason;
					} ) ),
					'reason' => $reason,
				);
			}
		}
		return $result;
	}

	/**
	 * Reset the per-page font list and the caches (tests and previews rendering several pages in one
	 * request).
	 *
	 * @since 20.0.0
	 */
	public static function reset() {
		self::$loaded_fonts = array();
		self::$sanitized = array();
		self::$applied = array();
		self::$followed = array();
		self::$template_opt_out = array();
	}
}

WPRM_Template_Site_Styles::init();
