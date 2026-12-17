<?php
/**
 * The shared description of template blocks.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/template-editor
 */

/**
 * Reads blocks.json: block names, descriptions, groups, plans, enclosing shortcodes and layout
 * elements. JavaScript reads the same file (assets/js/template-editor/schema/blocks.js).
 * Shortcode attributes stay in the shortcode classes (WPRM_Template_Shortcodes).
 *
 * Only read for the Template Editor and its REST routes, never on a front-end page load.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/template-editor
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Template_Blocks {

	/**
	 * Parsed description.
	 *
	 * @since 20.0.0
	 * @var   array|null
	 */
	private static $description = null;

	/**
	 * Full description, after the wprm_template_blocks filter (add-ons describe their blocks).
	 *
	 * @since 20.0.0
	 * @return array { version, groups, blocks, layout }.
	 */
	public static function get() {
		if ( null === self::$description ) {
			$json = file_get_contents( __DIR__ . '/blocks.json' ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
			$description = json_decode( $json, true );
			if ( ! is_array( $description ) ) {
				$description = array( 'version' => 1, 'groups' => array(), 'blocks' => array(), 'layout' => array( 'elements' => array(), 'properties' => array() ) );
			}
			unset( $description['$comment'] );
			self::$description = apply_filters( 'wprm_template_blocks', $description );
		}
		return self::$description;
	}

	/**
	 * Description of one block.
	 *
	 * @since 20.0.0
	 * @param string $id Shortcode id.
	 * @return array|false Block or false.
	 */
	public static function get_block( $id ) {
		$description = self::get();
		return isset( $description['blocks'][ $id ] ) ? $description['blocks'][ $id ] : false;
	}

	/**
	 * Plan a site needs for a block: free, premium, pro or elite.
	 *
	 * @since 20.0.0
	 * @param string $id Shortcode id.
	 * @return string Plan.
	 */
	public static function get_plan( $id ) {
		$block = self::get_block( $id );
		return $block && isset( $block['plan'] ) ? $block['plan'] : 'free';
	}

	/**
	 * Whether this site has a plan.
	 *
	 * @since 20.0.0
	 * @param string $plan free, premium, pro or elite.
	 * @return bool Whether it is active.
	 */
	public static function has_plan( $plan ) {
		if ( 'free' === $plan ) {
			return true;
		}
		if ( ! class_exists( 'WPRM_Addons' ) ) {
			return false;
		}
		switch ( $plan ) {
			case 'premium':
				return WPRM_Addons::is_active( 'premium' );
			case 'pro':
				return WPRM_Addons::is_active( 'pro' ) || WPRM_Addons::is_active( 'elite' );
			case 'elite':
				return WPRM_Addons::is_active( 'elite' );
		}
		return false;
	}

	/**
	 * Shortcode names that always wrap content.
	 *
	 * @since 20.0.0
	 * @param bool $optional Include shortcodes whose content is optional (wprm-tip).
	 * @return array Ids.
	 */
	public static function get_enclosing_shortcodes( $optional = false ) {
		$ids = array();
		foreach ( self::get()['blocks'] as $id => $block ) {
			$encloses = isset( $block['encloses'] ) ? $block['encloses'] : false;
			if ( true === $encloses || ( $optional && 'optional' === $encloses ) ) {
				$ids[] = $id;
			}
		}
		return $ids;
	}

	/**
	 * Description for the editor: names, descriptions and help translated, plus which plans the
	 * site has.
	 *
	 * @since 20.0.0
	 * @return array Description.
	 */
	public static function get_for_editor() {
		$description = self::get();

		foreach ( $description['groups'] as $index => $group ) {
			$description['groups'][ $index ]['name'] = self::translate( $group['name'] );
			$description['groups'][ $index ]['description'] = self::translate( $group['description'] );
		}
		foreach ( $description['blocks'] as $id => $block ) {
			foreach ( array( 'name', 'description' ) as $key ) {
				if ( isset( $block[ $key ] ) ) {
					$description['blocks'][ $id ][ $key ] = self::translate( $block[ $key ] );
				}
			}
			$description['blocks'][ $id ]['available'] = self::has_plan( isset( $block['plan'] ) ? $block['plan'] : 'free' );
		}
		foreach ( $description['layout']['elements'] as $id => $element ) {
			$description['layout']['elements'][ $id ]['name'] = self::translate( $element['name'] );
			$description['layout']['elements'][ $id ]['description'] = self::translate( $element['description'] );
		}
		foreach ( $description['layout']['properties'] as $id => $property ) {
			$description['layout']['properties'][ $id ]['name'] = self::translate( $property['name'] );
			if ( isset( $property['help'] ) ) {
				$description['layout']['properties'][ $id ]['help'] = self::translate( $property['help'] );
			}
			if ( isset( $property['options'] ) ) {
				foreach ( $property['options'] as $index => $option ) {
					$description['layout']['properties'][ $id ]['options'][ $index ]['label'] = self::translate( $option['label'] );
				}
			}
		}

		if ( isset( $description['siteStyles']['roles'] ) ) {
			foreach ( $description['siteStyles']['roles'] as $id => $role ) {
				$description['siteStyles']['roles'][ $id ]['name'] = self::translate( $role['name'] );
				if ( isset( $role['options'] ) ) {
					foreach ( $role['options'] as $index => $option ) {
						$description['siteStyles']['roles'][ $id ]['options'][ $index ]['label'] = self::translate( $option['label'] );
					}
				}
			}
		}

		$description['plans'] = array(
			'premium' => self::has_plan( 'premium' ),
			'pro' => self::has_plan( 'pro' ),
			'elite' => self::has_plan( 'elite' ),
		);
		return $description;
	}

	/**
	 * Translate a string from blocks.json. The strings are listed for translation tools in
	 * template-blocks-strings.php, generated by tests/checks/template-blocks.test.cjs.
	 *
	 * @since 20.0.0
	 * @param string $text English text.
	 * @return string Translated text.
	 */
	private static function translate( $text ) {
		// phpcs:ignore WordPress.WP.I18n.NonSingularStringLiteralText
		return translate( $text, 'wp-recipe-maker' );
	}
}
