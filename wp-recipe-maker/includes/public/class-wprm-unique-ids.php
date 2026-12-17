<?php
/**
 * Keep element ids unique within rendered content.
 *
 * @link       https://bootstrapped.ventures
 * @since      10.9.2
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Keep element ids unique within rendered content.
 *
 * Recipe part containers (ingredients, instructions, ...) and the custom jump hash anchors are built from the recipe
 * ID, so outputting the same recipe or recipe part twice in one piece of content produced duplicate ids. This class
 * de-duplicates the finished content at the very end of every the_content run: the first element with an id keeps
 * the id it always had, later recipe part containers get a numeric suffix and repeated jump anchors lose their id.
 *
 * Working on the finished content keeps no state between renders, so content that is rendered and thrown away,
 * nested the_content runs and exceptions can never change what the real render outputs. The result holds for the
 * content as a whole: a filter that runs later and extracts part of it keeps the ids as rewritten here, so a repeat
 * it lifts out on its own has a suffixed id or no anchor. The content is read with the WordPress HTML Processor,
 * which builds the document the way a browser does:
 * text inside comments, scripts, styles or attribute values is not an element, tags a browser discards (a stray
 * table cell outside a table) are not elements either, and elements inside template, svg and math are skipped
 * because browsers do not treat those as regular content. Only div elements take part: every anchor and part
 * container is a div, and a browser never drops a div because of markup the theme opened around the content (unlike
 * a form or select tag), except where it drops the whole content and nothing is lost.
 *
 * The one assumption is that the theme inserts the content as ordinary body content, not inside a textarea, title,
 * script, style, xmp, iframe, noembed, noframes, noscript, select, frameset or template element it left open. A page
 * like that already shows the start of the content as literal text or not at all, and the pass could then count
 * elements the browser never creates and take the id of real ones after them. Where the content itself betrays such
 * a context, by closing one of those elements it never opened, it is left alone; a matched pair of them (an iframe
 * embed, a JSON-LD script) is common recipe output and does not stop the pass. Markup the HTML Processor does not
 * support, reads differently from a browser with scripting enabled
 * (noscript) or cannot parse (an exception, for example on extremely deep nesting) is left alone altogether,
 * duplicates included.
 * Output that does not go through the_content (print page, REST and
 * AJAX recipe renders, previews, themes rendering shortcodes directly) is left alone as well; a renderer can pass its
 * own markup through dedupe() to get the same treatment.
 *
 * @since      10.9.2
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Unique_Ids {
	/**
	 * Ids of the recipe part containers that get a numeric suffix when they repeat.
	 *
	 * @since    20.0.0
	 */
	const CONTAINER_ID_PATTERN = '/^(?:recipe-\d+-(?:ingredients|instructions|equipment|notes|nutrition)|wprm-recipe-video-container-\d+)$/';

	/**
	 * Register actions and filters.
	 *
	 * @since    10.9.2
	 */
	public static function init() {
		add_filter( 'the_content', array( __CLASS__, 'dedupe' ), PHP_INT_MAX );
	}

	/**
	 * Make the recipe part container ids and jump anchors in a piece of rendered content unique.
	 *
	 * Uses the HTML API (WordPress 6.4, the plugin requires 6.6). Content the HTML Processor cannot handle, which
	 * before WordPress 6.7 includes tables and inline SVG, stays as it was, duplicates included.
	 *
	 * @since    10.9.2
	 * @param	 mixed $html Rendered content.
	 * @return	 mixed The content with unique ids, or the unchanged input.
	 */
	public static function dedupe( $html ) {
		if ( ! is_string( $html ) || '' === $html || ! class_exists( 'WP_HTML_Processor' ) || ! class_exists( 'WP_HTML_Tag_Processor' ) ) {
			return $html;
		}

		// Nothing in here that could be ours, do not bother parsing.
		$anchors = self::get_anchor_ids();
		$parse = false !== strpos( $html, 'recipe-' );
		foreach ( $anchors as $anchor ) {
			if ( false !== strpos( $html, $anchor ) ) {
				$parse = true;
			}
		}
		if ( ! $parse ) {
			return $html;
		}

		// Browsers with scripting enabled treat noscript content as text, the HTML Processor parses it as elements.
		// The two trees can differ on malformed markup, so leave such content (and its duplicates) alone.
		if ( false !== stripos( $html, '<noscript' ) ) {
			return $html;
		}

		try {
			return self::dedupe_elements( $html, $anchors );
		} catch ( Throwable $e ) {
			// The HTML API could not parse this (extremely deep nesting, for example), keep the content as it was.
			return $html;
		}
	}

	/**
	 * Rewrite the repeated ids in content the HTML API can parse.
	 *
	 * @since    10.9.2
	 * @param	 string $html Rendered content.
	 * @param	 array $anchors Ids of the jump anchors.
	 * @return	 string The content with unique ids, or the unchanged input when the HTML Processor could not finish.
	 */
	private static function dedupe_elements( $html, $anchors ) {
		// First pass: every id that appears anywhere, so suffixes never collide with an id that is already there.
		// Along the way, make sure the content does not close an element it never opened. These elements change how
		// browsers read everything inside them; a stray closing tag would end a context the theme opened around the
		// content, which this fragment cannot see, so such content is left alone.
		$context = array_fill_keys( array( 'TEMPLATE', 'NOSCRIPT', 'SELECT', 'FRAMESET' ), 0 );
		// Elements whose content is raw text. The Tag Processor consumes a matched pair, closing tag included, as one
		// token, so a closing tag it does report is always a stray one.
		$raw_text = array( 'TEXTAREA', 'TITLE', 'SCRIPT', 'STYLE', 'XMP', 'IFRAME', 'NOEMBED', 'NOFRAMES' );
		$taken = array();
		$candidates = array();
		$repeated = false;
		$tags = new WP_HTML_Tag_Processor( $html );
		while ( $tags->next_tag( array( 'tag_closers' => 'visit' ) ) ) {
			$tag = $tags->get_tag();
			$closer = $tags->is_tag_closer();

			if ( $closer && in_array( $tag, $raw_text, true ) ) {
				return $html;
			}

			if ( isset( $context[ $tag ] ) ) {
				if ( ! $closer ) {
					$context[ $tag ]++;
				} elseif ( 0 < $context[ $tag ] ) {
					$context[ $tag ]--;
				} else {
					return $html;
				}
			}
			if ( $closer ) {
				continue;
			}

			$id = $tags->get_attribute( 'id' );

			if ( is_string( $id ) && '' !== $id ) {
				$taken[ $id ] = true;

				// Only ids of ours that occur more than once need the second, much slower pass.
				if ( ! $repeated && self::is_candidate( $id, $anchors ) ) {
					if ( isset( $candidates[ $id ] ) ) {
						$repeated = true;
					}
					$candidates[ $id ] = true;
				}
			}
		}

		if ( ! $repeated ) {
			return $html;
		}

		// Second pass over the elements a browser would actually create: the first element keeps its id, repeated
		// part containers get the next free suffix and repeated jump anchors lose their id. Other repeated ids are not
		// ours and are left alone.
		$processor = WP_HTML_Processor::create_fragment( $html );
		if ( ! $processor ) {
			return $html;
		}

		$seen = array();
		$next = array();
		while ( $processor->next_tag() ) {
			$id = $processor->get_attribute( 'id' );

			if ( ! is_string( $id ) || '' === $id ) {
				continue;
			}

			// Only divs take part. Browsers drop some other tags (form, select, table parts) depending on markup the
			// theme opened around the content, which this fragment cannot see, and they could claim an id here that
			// does not exist on the page. A div is never dropped like that, and all our anchors and containers are divs.
			if ( 'DIV' !== $processor->get_tag() ) {
				continue;
			}

			// Inert or foreign content, browsers do not see regular elements in there.
			$breadcrumbs = $processor->get_breadcrumbs();
			if ( is_array( $breadcrumbs ) && array_intersect( array( 'TEMPLATE', 'SVG', 'MATH' ), $breadcrumbs ) ) {
				continue;
			}

			if ( ! isset( $seen[ $id ] ) ) {
				$seen[ $id ] = true;
				continue;
			}

			if ( in_array( $id, $anchors, true ) ) {
				$processor->remove_attribute( 'id' );
			} elseif ( preg_match( self::CONTAINER_ID_PATTERN, $id ) ) {
				$suffix = isset( $next[ $id ] ) ? $next[ $id ] : 2;
				while ( isset( $taken[ $id . '-' . $suffix ] ) ) {
					$suffix++;
				}
				$taken[ $id . '-' . $suffix ] = true;
				$next[ $id ] = $suffix + 1;

				$processor->set_attribute( 'id', $id . '-' . $suffix );
			}
		}

		// Unsupported markup: the processor stopped early, keep the content exactly as it was.
		if ( null !== $processor->get_last_error() ) {
			return $html;
		}

		return $processor->get_updated_html();
	}

	/**
	 * Whether an id is one this class rewrites when it repeats: a jump anchor or a recipe part container.
	 *
	 * @since    20.0.0
	 * @param	 string $id Element id.
	 * @param	 array $anchors Ids of the jump anchors.
	 * @return	 bool
	 */
	private static function is_candidate( $id, $anchors ) {
		return in_array( $id, $anchors, true ) || 1 === preg_match( self::CONTAINER_ID_PATTERN, $id );
	}

	/**
	 * Get the ids of the jump anchors that WPRM_Custom_Hash adds in front of the recipe and the video.
	 *
	 * @since    10.9.2
	 * @return	 array Anchor ids.
	 */
	private static function get_anchor_ids() {
		$anchors = array();

		if ( class_exists( 'WPRM_Custom_Hash' ) ) {
			foreach ( array( WPRM_Custom_Hash::get_hash(), WPRM_Custom_Hash::get_video_hash() ) as $hash ) {
				if ( $hash ) {
					$anchors[] = $hash;
				}
			}
		}

		return array_values( array_unique( $anchors ) );
	}
}

WPRM_Unique_Ids::init();
