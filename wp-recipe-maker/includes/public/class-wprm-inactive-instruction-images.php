<?php
/**
 * Keep image details when the editor cannot edit them. This file ships in both plugins:
 * either may be the only one updated when the recipe is saved.
 *
 * @since 20.0.0
 * @package WP_Recipe_Maker
 */
class WPRM_Inactive_Instruction_Images {

	/**
	 * Restore only stored values for the same step and photo, never submitted values.
	 * Use the editor's flat list so old steps without a UID get the same generated ID.
	 *
	 * @since 20.0.0
	 * @param array $meta Recipe meta about to be written.
	 * @param int   $id   Recipe ID.
	 * @return array
	 */
	public static function preserve( $meta, $id ) {
		if ( empty( $meta['wprm_instructions'] ) || WPRM_Addons::is_active( 'premium' ) ) {
			return $meta;
		}

		// Avoid looking up thumbnails for ordinary Free recipes. Read the stored
		// row again, as the same request may already have saved a different photo.
		$raw = get_post_meta( $id );
		$value = isset( $raw['wprm_instructions'][0] ) ? $raw['wprm_instructions'][0] : '';
		if ( ! is_string( $value ) || ( false === strpos( $value, 'image_link' ) && false === strpos( $value, 'image_tooltip' ) ) ) {
			return $meta;
		}
		$post = get_post( $id );
		if ( ! $post || WPRM_POST_TYPE !== $post->post_type ) {
			return $meta;
		}

		$recipe = new WPRM_Recipe( $post );
		$images = array();
		foreach ( $recipe->instructions_flat() as $step ) {
			if ( ! empty( $step['image'] ) && isset( $step['uid'] ) ) {
				$images[ $step['uid'] ] = $step;
			}
		}

		foreach ( $meta['wprm_instructions'] as $group_index => $group ) {
			foreach ( $group['instructions'] as $index => $step ) {
				if ( empty( $step['image'] ) || ! isset( $step['uid'], $images[ $step['uid'] ] ) ) {
					continue;
				}
				$stored = $images[ $step['uid'] ];
				if ( (int) $stored['image'] !== (int) $step['image'] ) {
					continue;
				}
				foreach ( array( 'image_link', 'image_tooltip' ) as $key ) {
					if ( isset( $stored[ $key ] ) ) {
						$meta['wprm_instructions'][ $group_index ]['instructions'][ $index ][ $key ] = $stored[ $key ];
					}
				}
			}
		}
		return $meta;
	}
}

add_filter( 'wprm_recipe_save_meta', array( 'WPRM_Inactive_Instruction_Images', 'preserve' ), 10, 2 );
