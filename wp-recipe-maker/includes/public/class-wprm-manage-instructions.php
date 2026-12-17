<?php
/**
 * Instruction previews and filters for Manage Recipes.
 *
 * @package WP_Recipe_Maker
 */
class WPRM_Manage_Instructions {
	const GENERATION = 'wprm_manage_instruction_generation';
	const CACHE = 'wprm_manage_instruction_filters';

	/** Count photos on steps. Inline ingredients can also appear in a tip. */
	public static function summary( $groups ) {
		$info = array( 'steps' => 0, 'photos' => 0, 'inline' => false, 'associated' => false );
		foreach ( $groups as $group ) {
			foreach ( (array) ( $group['instructions'] ?? array() ) as $step ) {
				if ( isset( $step['text'] ) && is_string( $step['text'] ) && preg_match( '/<wprm-ingredient[\s>]|(?<!\[)\[wprm-ingredient[\s\]]/', $step['text'] ) ) {
					$info['inline'] = true;
				}
				if ( isset( $step['type'] ) && 'tip' === $step['type'] ) {
					continue;
				}
				++$info['steps'];
				if ( ! empty( $step['image'] ) && (int) $step['image'] > 0 ) {
					++$info['photos'];
				}
				if ( ! empty( $step['ingredients'] ) && is_array( $step['ingredients'] ) ) {
					$info['associated'] = true;
				}
			}
		}
		return $info;
	}

	/** Keep the body of other registered shortcodes, or identify a dynamic embed by name. */
	private static function step_text( $html, $recipe ) {
		$text = WPRM_Ability_Recipe_Projection::to_plain_text( $html, $recipe );
		if ( false === strpos( $text, '[' ) ) {
			return $text;
		}
		$tags = array_diff( get_shortcode_tags_in_content( $text ), WPRM_Ability_Recipe_Projection::INLINE_SHORTCODES );
		if ( ! $tags ) {
			return $text;
		}
		$pattern = '/' . get_shortcode_regex( array_unique( $tags ) ) . '/';
		$readable = static function( $match ) use ( &$readable, $pattern ) {
			if ( '[' === $match[1] && ']' === $match[6] ) {
				return substr( $match[0], 1, -1 );
			}
			if ( isset( $match[5] ) && '' !== $match[5] ) {
				return preg_replace_callback( $pattern, $readable, $match[5] );
			}
			// translators: %s is the name of a shortcode whose output is generated dynamically.
			return sprintf( __( '(%s shortcode)', 'wp-recipe-maker' ), $match[2] );
		};
		return preg_replace_callback( $pattern, $readable, $text );
	}

	/** Project just the display fields, without running arbitrary shortcodes in wp-admin. */
	public static function preview( $groups, $recipe ) {
		$preview = self::summary( $groups );
		$preview['groups'] = array();
		foreach ( $groups as $group ) {
			$steps = array();
			foreach ( (array) ( $group['instructions'] ?? array() ) as $step ) {
				if ( ! is_array( $step ) ) {
					$step = array( 'text' => $step );
				}
				$steps[] = array(
					'tip' => isset( $step['type'] ) && 'tip' === $step['type'],
					'name' => WPRM_Ability_Recipe_Projection::to_plain_text( $step['tip_label'] ?? $step['name'] ?? '', $recipe ),
					'text' => self::step_text( $step['text'] ?? '', $recipe ),
					'photo' => ! empty( $step['image'] ) && (int) $step['image'] > 0,
				);
			}
			$preview['groups'][] = array(
				'name' => WPRM_Ability_Recipe_Projection::to_plain_text( $group['name'] ?? '', $recipe ),
				'steps' => $steps,
			);
		}
		return $preview;
	}

	/** A catalogue built concurrently with a change must not be reused after it. */
	public static function meta_changed( $meta_id, $post_id, $key ) {
		if ( 'wprm_instructions' === $key ) {
			delete_option( self::GENERATION );
		}
	}

	/**
	 * Scan only the stored instruction field, in batches, on first use of an instruction filter.
	 * Cache ID lists, never recipe text. Missing meta naturally belongs to the negative filters.
	 */
	private static function index() {
		global $wpdb;
		$generation = get_option( self::GENERATION );
		if ( ! $generation ) {
			add_option( self::GENERATION, wp_generate_uuid4(), '', false );
			$generation = get_option( self::GENERATION );
		}
		$cached = get_transient( self::CACHE );
		if ( $generation && isset( $cached['generation'], $cached['index'] ) && $generation === $cached['generation'] ) {
			return $cached['index'];
		}

		$index = array( 'photos' => array(), 'missing' => array(), 'inline' => array(), 'associated' => array() );
		$after = 0;
		$seen = array();
		do {
			$rows = $wpdb->get_results( $wpdb->prepare(
				"SELECT m.meta_id, m.post_id, m.meta_value FROM {$wpdb->postmeta} m
				 INNER JOIN {$wpdb->posts} p ON p.ID = m.post_id AND p.post_type = %s
				 WHERE m.meta_key = 'wprm_instructions' AND m.meta_id > %d ORDER BY m.meta_id LIMIT 32",
				WPRM_POST_TYPE, $after
			) );
			foreach ( $rows as $row ) {
				$after = (int) $row->meta_id;
				// Match the recipe reader, which uses the first row for a meta key.
				if ( isset( $seen[ $row->post_id ] ) ) {
					continue;
				}
				$seen[ $row->post_id ] = true;
				$info = self::summary( WPRM_Meta_Storage::read_array( $row->meta_value, 'instructions' ) );
				$info['missing'] = $info['steps'] > $info['photos'];
				foreach ( array_keys( $index ) as $feature ) {
					if ( $info[ $feature ] ) {
						$index[ $feature ][] = (int) $row->post_id;
					}
				}
			}
		} while ( 32 === count( $rows ) );

		if ( ! $wpdb->last_error ) {
			set_transient( self::CACHE, array( 'generation' => $generation, 'index' => $index ), DAY_IN_SECONDS );
		}
		return $index;
	}

	/** Apply the same restrictions before counting, paging, exporting or selecting IDs. */
	public static function filter_args( $args, $filters ) {
		$index = self::index();
		foreach ( $filters as $field => $value ) {
			$exclude = in_array( $value, array( 'none', 'no_inline', 'no_associated', 'neither' ), true );
			if ( 'step_photos' === $field && 'all_steps' === $value ) {
				$ids = array_diff( $index['photos'], $index['missing'] );
			} elseif ( 'step_ingredients' === $field && 'both' === $value ) {
				$ids = array_intersect( $index['inline'], $index['associated'] );
			} elseif ( 'step_ingredients' === $field && in_array( $value, array( 'either', 'neither' ), true ) ) {
				$ids = array_unique( array_merge( $index['inline'], $index['associated'] ) );
			} else {
				$features = 'step_photos' === $field
					? array( 'any' => 'photos', 'none' => 'photos', 'missing' => 'missing' )
					: array( 'inline' => 'inline', 'no_inline' => 'inline', 'associated' => 'associated', 'no_associated' => 'associated' );
				if ( ! is_string( $value ) || ! isset( $features[ $value ] ) ) {
					continue;
				}
				$ids = $index[ $features[ $value ] ];
			}
			if ( $exclude && ! isset( $args['post__in'] ) ) {
				$args['post__not_in'] = array_merge( $args['post__not_in'] ?? array(), $ids );
			} else {
				if ( isset( $args['post__in'] ) ) {
					$ids = $exclude ? array_diff( $args['post__in'], $ids ) : array_intersect( $args['post__in'], $ids );
				}
				$ids = array_diff( $ids, $args['post__not_in'] ?? array() );
				unset( $args['post__not_in'] );
				$args['post__in'] = $ids ? array_values( $ids ) : array( 0 );
			}
		}
		return $args;
	}
}
