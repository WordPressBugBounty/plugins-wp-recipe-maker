<?php
/**
 * Handle access to recipes.
 *
 * @link       https://bootstrapped.ventures
 * @since      8.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Handle access to recipes.
 *
 * @since      8.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Access {

	/**
	 * Check if using membership plugin.
	 *
	 * @since	8.0.0
	 */
	public static function membership_plugin() {
		if ( function_exists( 'pmpro_has_membership_access' ) ) {
			return 'paidmembershipspro';
		}
		if ( class_exists( 'MeprRule' ) ) {
			return 'memberpress';
		}

		return false;
	}

	/**
	 * Check if the current user can access a specific recipe.
	 *
	 * @since	8.0.0
	 * @param	int $post_id Post ID to check access for.
	 * @param	mixed $recipe Optional already loaded recipe, for print-only access.
	 * @param	int $public_post_id Optional trusted/verified rendering post instead of the stored parent.
	 */
	public static function can_access( $post_id, $recipe = false, $public_post_id = 0 ) {
		// Allow overriding of this function.
		$override_can_access = apply_filters( 'wprm_can_access', null, $post_id );
		
		if ( ! is_null( $override_can_access ) ) {
			return $override_can_access;
		}

		// Default checks.
		$membership_plugin = self::membership_plugin();

		// Only return false here, not true as we might have to check parent post as well.
		// Even without a built-in integration, continue to the parent so custom
		// wprm_can_access filters can protect recipes through their containing post.
		switch ( $membership_plugin ) {
			case 'paidmembershipspro':
				if ( ! pmpro_has_membership_access( $post_id ) ) {
					return false;
				}
				break;
			case 'memberpress':
				$post = get_post( $post_id );

				if ( $post && MeprRule::is_locked( $post ) ) {
					return false;
				}
				break;
		}

		// If we were checking a recipe, check the parent post restrictions as well.
		if ( WPRM_POST_TYPE === get_post_type( $post_id ) ) {
			if ( ! $recipe instanceof WPRM_Recipe || intval( $recipe->id() ) !== intval( $post_id ) ) {
				$recipe = WPRM_Recipe_Manager::get_recipe( $post_id );
			}
			if ( ! $recipe ) {
				return false;
			}
			// Only internal callers with an authorized rendering context may override
			// stale parent metadata. The recipe's own restrictions are checked above.
			$parent_post_id = $public_post_id ? intval( $public_post_id ) : $recipe->parent_post_id();

			if ( $parent_post_id && $post_id !== $parent_post_id ) {
				return self::can_access( $parent_post_id );
			}
		}

		// Couldn't find any restrictions, allow access.
		return true;
	}
}
