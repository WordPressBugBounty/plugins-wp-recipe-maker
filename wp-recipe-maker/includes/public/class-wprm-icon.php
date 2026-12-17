<?php
/**
 * Handle icons.
 *
 * @link       https://bootstrapped.ventures
 * @since      3.3.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Handle icons.
 *
 * @since      3.3.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Icon {

	/**
	 * SVG contents of icons found by keyword during this request, false for keywords without a file.
	 *
	 * @since	20.0.0
	 * @access	private
	 * @var		array $files Keyword => SVG contents or false.
	 */
	private static $files = array();

	/**
	 * Get the icon.
	 *
	 * @since	3.3.0
	 * @param	mixed $keyword_or_url Keyword or URL for the icon.
	 * @param	mixed $color Color to return the icon in.
	 */
	public static function get( $keyword_or_url, $color = false ) {
		$icon = false;
		$resolved_by_keyword = false;

		if ( ! $keyword_or_url ) {
			return $icon;
		}

		$keyword = sanitize_key( $keyword_or_url ); // Prevent directory traversal.
		$file = self::get_file( $keyword );

		if ( $file ) {
			$icon = $file;
			$resolved_by_keyword = true;
		}

		// No keyword match? Use as URL.
		if ( ! $icon ) {
			$icon = '<img src="' . esc_attr( $keyword_or_url ) . '" alt="" data-pin-nopin="true"/>';
		}

		$preserve_icon_color = $resolved_by_keyword && preg_match( '/-color$/i', $keyword );

		// Only an SVG of the plugin or theme is colored: an image URL is used as it is, or a
		// "#abc" in it would be replaced.
		if ( $color && $resolved_by_keyword && ! $preserve_icon_color ) {
			$color = esc_attr( $color ); // Prevent misuse of color attribute.
			$icon = preg_replace( '/#[0-9a-f]{3,6}/mi', $color, $icon );
		}

		return $icon;
	}
	
	/**
	 * Whether an icon file exists for a keyword, without scanning every icon directory.
	 *
	 * @since	20.0.0
	 * @param	mixed $keyword Icon keyword.
	 */
	public static function exists( $keyword ) {
		$keyword = sanitize_key( $keyword );

		return '' !== $keyword && false !== self::get_file( $keyword );
	}

	/**
	 * Get the SVG contents of an icon by its sanitized keyword, read once per request.
	 *
	 * @since	20.0.0
	 * @param	string $keyword Sanitized icon keyword.
	 * @return	string|false SVG contents, or false when no source has this icon.
	 */
	private static function get_file( $keyword ) {
		if ( ! array_key_exists( $keyword, self::$files ) ) {
			self::$files[ $keyword ] = false;

			if ( '' !== $keyword ) {
				$sources = array_reverse( self::get_sources() ); // Reverse to give priority to child theme versions of icon.

				foreach ( $sources as $source ) {
					if ( file_exists( $source['dir'] . '/' . $keyword . '.svg' ) ) {
						// Use file_get_contents instead of include as include breaks when the svg file starts with <?xml.
						self::$files[ $keyword ] = file_get_contents( $source['dir'] . '/' . $keyword . '.svg' );
						break;
					}
				}
			}
		}

		return self::$files[ $keyword ];
	}

	/**
	 * Get all icons.
	 *
	 * @since	4.0.0
	 */
	public static function get_all() {
		$icons = array();
		$sources = self::get_sources();

		foreach ( $sources as $source ) {
			if ( file_exists( $source['dir'] ) && $handle = opendir( $source['dir'] ) ) {
				while ( false !== ( $file = readdir( $handle ) ) ) {
					preg_match( '/(.*?).svg$/', $file, $match );
					if ( isset( $match[1] ) ) {
						$id = $match[1];

						$icons[ $id ] = array(
							'id' => $id,
							'name' => ucwords( str_replace( '-', ' ', $id ) ),
							'url' => $source['url'] . $match[0],
						);
					}
				}
			}
		}

		return $icons;
	}

	/**
	 * Get all icon sources.
	 *
	 * @since	7.3.0
	 */
	public static function get_sources() {
		$sources = array(
			array(
				'dir' => WPRM_DIR . 'assets/icons',
				'url' => WPRM_URL . 'assets/icons/',
			),
		);

		// Load icons from parent theme.
		$theme_dir = get_template_directory();
		$sources[] = array(
			'dir' => $theme_dir . '/wprm-icons',
			'url' => get_template_directory_uri() . '/wprm-icons/',
		);

		// Load icons from child theme (if present).
		if ( get_stylesheet_directory() !== $theme_dir ) {
			$child_theme_dir = get_stylesheet_directory();			
			$sources[] = array(
				'dir' => $child_theme_dir . '/wprm-icons',
				'url' => get_stylesheet_directory_uri() . '/wprm-icons/',
			);
		}

		// Allow others to filter the icon sources.
		return apply_filters( 'wprm_icon_sources', $sources );
	}
}
