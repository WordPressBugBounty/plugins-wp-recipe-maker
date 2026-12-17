<?php
/**
 * Handle the recipe video shortcode.
 *
 * @link       https://bootstrapped.ventures
 * @since      3.2.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/shortcodes/recipe
 */

/**
 * Handle the recipe video shortcode.
 *
 * @since      3.2.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/shortcodes/recipe
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_SC_Video extends WPRM_Template_Shortcode {
	public static $shortcode = 'wprm-recipe-video';

	public static function init() {
		$atts = array(
			'id' => array(
				'default' => '0',
			),
			'section_header' => array(
				'type' => 'header',
				'default' => __( 'Header', 'wp-recipe-maker' ),
			),
			'container_header' => array(
				'type' => 'header',
				'default' => __( 'Video Container', 'wp-recipe-maker' ),
			),
		);

		$atts = WPRM_Shortcode_Helper::insert_atts_after_key( $atts, 'section_header', WPRM_Shortcode_Helper::get_section_atts() );
		$atts = WPRM_Shortcode_Helper::insert_atts_after_key( $atts, 'container_header', WPRM_Shortcode_Helper::get_internal_container_atts() );
		self::$attributes = $atts;
	
		parent::init();
	}

	/**
	 * Output for the shortcode.
	 *
	 * @since	3.2.0
	 * @param	array $atts Options passed along with the shortcode.
	 */
	public static function shortcode( $atts ) {
		$atts = parent::get_attributes( $atts );

		$recipe = WPRM_Template_Shortcodes::get_recipe( $atts['id'] );
		if ( ! $recipe || ! $recipe->video() ) {
			return apply_filters( parent::get_hook(), '', $atts, $recipe );
		}

		// Output.
		$classes = array(
			'wprm-recipe-video-container',
		);

		// Add custom class if set.
		if ( $atts['class'] ) { $classes[] = esc_attr( $atts['class'] ); }

		$output = '<div id="wprm-recipe-video-container-' . esc_attr( $recipe->id() ) . '" class="' . esc_attr( implode( ' ', $classes ) ) . '">';
		$output .= WPRM_Shortcode_Helper::get_section_header( $atts, 'video' );

		if ( (bool) $atts['has_container'] ) {
			$output .= WPRM_Shortcode_Helper::get_internal_container( $atts, 'video' );
		}

		$output .= '<div class="wprm-recipe-video">' . self::maybe_facade( do_shortcode( $recipe->video() ), $recipe ) . '</div>';
		
		if ( (bool) $atts['has_container'] ) {
			$output .= '</div>';
		}

		$output .= '</div>';

		// Check if force Mediavine video is enabled.
		if ( WPRM_Settings::get( 'metadata_force_mediavine_video_output' ) ) {
			$output = str_ireplace( ' data-disable-jsonld="true"', '', $output );
		}

		return apply_filters( parent::get_hook(), $output, $atts, $recipe );
	}

	/**
	 * Replace a YouTube or Vimeo player with a preview image that loads the player when clicked.
	 * Only with the "Load Recipe Videos on Click" setting, and only when the video is a single
	 * player we recognize with a preview image we know without asking another site.
	 *
	 * @since	20.0.0
	 * @param	string $html   Video output.
	 * @param	mixed  $recipe Recipe the video is for.
	 */
	public static function maybe_facade( $html, $recipe ) {
		if ( ! WPRM_Settings::get( 'performance_video_facade' ) || ! self::facade_context() ) {
			return $html;
		}

		// One player and nothing that needs to run with it.
		if ( 1 !== preg_match_all( '/<iframe\b[^>]*>.*?<\/iframe>/is', $html, $iframes ) || preg_match( '/<(script|video|object|embed)\b/i', $html ) ) {
			return $html;
		}

		$iframe = $iframes[0][0];
		$processor = new WP_HTML_Tag_Processor( $iframe );
		if ( ! $processor->next_tag( 'IFRAME' ) || null !== $processor->get_attribute( 'sandbox' ) ) {
			return $html;
		}

		$get_attr = function( $name ) use ( $processor ) {
			$value = $processor->get_attribute( $name );
			return is_string( $value ) ? $value : '';
		};

		$src = $get_attr( 'src' );
		$src = 0 === strpos( $src, '//' ) ? 'https:' . $src : $src;
		$thumbnail = '';

		if ( preg_match( '~^https?://(?:www\.)?(?:youtube\.com|youtube-nocookie\.com)/embed/([A-Za-z0-9_-]{11})(?:[?&#]|$)~i', $src, $match ) ) {
			// Exists for every YouTube video.
			$thumbnail = 'https://i.ytimg.com/vi/' . $match[1] . '/hqdefault.jpg';
		} elseif ( preg_match( '~^https?://player\.vimeo\.com/video/\d+(?:[/?&#]|$)~i', $src ) ) {
			// Vimeo needs a request for its image: only use the one saved with the video metadata.
			$metadata = $recipe->video_metadata();
			$thumbnail = $metadata && isset( $metadata['thumbnailUrl'] ) ? $metadata['thumbnailUrl'] : '';
			$thumbnail = is_array( $thumbnail ) ? reset( $thumbnail ) : $thumbnail;
		}

		if ( ! $thumbnail || ! is_string( $thumbnail ) ) {
			return $html;
		}

		// Pixel sizes only: width="100%" is no ratio. Without both, use the usual 16:9 at the full width.
		$pixels = function( $name ) use ( $get_attr ) {
			return preg_match( '/^\s*(\d+)(?:px)?\s*$/i', $get_attr( $name ), $match ) ? intval( $match[1] ) : 0;
		};
		$width = $pixels( 'width' );
		$height = $pixels( 'height' );
		if ( 0 >= $width || 0 >= $height ) {
			$width = 0;
			$height = 0;
			$style = 'aspect-ratio: 16 / 9;';
		} else {
			$style = 'aspect-ratio: ' . $width . ' / ' . $height . ';';
		}

		if ( $width && ! WPRM_Settings::get( 'video_force_ratio' ) ) {
			// The player keeps its own width then.
			$style .= ' max-width: ' . $width . 'px;';
		}

		$title = trim( $get_attr( 'title' ) );
		if ( '' === $title ) {
			$title = $recipe->name();
		}
		/* translators: %s: video or recipe title. */
		$label = $title ? sprintf( __( 'Play video: %s', 'wp-recipe-maker' ), $title ) : __( 'Play video', 'wp-recipe-maker' );

		$facade = '<div class="wprm-recipe-video-facade" style="' . esc_attr( $style ) . '"';
		$facade .= ' data-src="' . esc_url( $src ) . '"';
		$facade .= ' data-title="' . esc_attr( $title ) . '"';
		if ( $width ) {
			$facade .= ' data-width="' . esc_attr( $width ) . '" data-height="' . esc_attr( $height ) . '"';
		}
		foreach ( array( 'allow', 'referrerpolicy', 'class' ) as $attribute ) {
			$value = $get_attr( $attribute );
			if ( '' !== $value ) {
				$facade .= ' data-' . $attribute . '="' . esc_attr( $value ) . '"';
			}
		}
		$facade .= '>';
		$facade .= '<button type="button" class="wprm-recipe-video-facade-button" aria-label="' . esc_attr( $label ) . '">';
		$facade .= '<img class="wprm-recipe-video-facade-image" src="' . esc_url( $thumbnail ) . '" alt="" loading="lazy" decoding="async" data-pin-nopin="true" />';
		$facade .= '<span class="wprm-recipe-video-facade-play" aria-hidden="true"></span>';
		$facade .= '</button>';
		$facade .= '</div>';

		// Load video preview styles only when a preview is actually rendered.
		// Before wp_head() (block themes) enqueue into <head>; after wp_head() (classic themes)
		// inline the small stylesheet once right before the first preview to avoid FOUC/resizing.
		$inline_style = '';
		if ( ! did_action( 'wp_head' ) || doing_action( 'wp_head' ) ) {
			WPRM_Assets::enqueue_video_facade_style();
		} else {
			$inline_style = WPRM_Assets::get_video_facade_inline_style();
		}

		return str_replace( $iframe, $inline_style . $facade, $html );
	}

	/**
	 * Whether this page runs the JavaScript that starts the video.
	 *
	 * @since	20.0.0
	 */
	private static function facade_context() {
		if ( is_admin() || is_feed() || ( defined( 'REST_REQUEST' ) && REST_REQUEST ) || WPRM_Context::is_gutenberg_preview() ) {
			return false;
		}

		return ! function_exists( 'is_amp_endpoint' ) || ! is_amp_endpoint();
	}
}

WPRM_SC_Video::init();
