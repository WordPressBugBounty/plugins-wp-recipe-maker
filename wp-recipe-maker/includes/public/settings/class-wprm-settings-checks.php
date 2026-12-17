<?php
/**
 * Checks for things on this site that contradict each other, for the "Worth a look" card.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/settings
 */

/**
 * Checks on the saved settings, for the "Worth a look" card on the Settings page Overview.
 *
 * Every check is a small unit: id, the chapter (and setting) it belongs to, a state, a sentence
 * and one action. Failing checks show on the card; passing and idle ones stay in the data, for a
 * later per-feature checklist. Checks are cheap: no remote requests and no scans of posts, only
 * the site's templates (the Settings page loads them anyway) and at most one page per link setting.
 *
 * States: fail (the settings contradict each other), pass (they agree) and idle (the check has
 * nothing to look at, like a feature that is switched off).
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/settings
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Settings_Checks {

	/**
	 * Option with the ids of the checks dismissed on this site.
	 */
	const DISMISSED_OPTION = 'wprm_settings_checks_dismissed';

	/**
	 * Shortcodes found in the templates of this request, by template type.
	 *
	 * @var array
	 */
	private static $shortcodes = array();

	/**
	 * Register actions and filters.
	 *
	 * @since    20.0.0
	 */
	public static function init() {
		add_filter( 'wprm_settings_page_data', array( __CLASS__, 'page_data' ) );
	}

	/**
	 * Add the checks to the data of the Settings page.
	 *
	 * @since    20.0.0
	 * @param    array $data Page data.
	 * @return   array
	 */
	public static function page_data( $data ) {
		$data['checks'] = self::get_facts();
		return $data;
	}

	/**
	 * The checks with the dismissed ids, as the page's facts carry them.
	 *
	 * @since    20.0.0
	 * @param    array|null $items Checks already run in this request, or null to run them.
	 * @return   array { items: [], dismissed: [] }
	 */
	public static function get_facts( $items = null ) {
		if ( ! is_array( $items ) ) {
			self::$shortcodes = array();
			$items = self::get_checks();
		}

		return array(
			'items' => $items,
			'dismissed' => array_values( array_intersect( self::get_dismissed(), wp_list_pluck( $items, 'id' ) ) ),
		);
	}

	/**
	 * Run every check this site's edition has.
	 *
	 * @since    20.0.0
	 * @return   array [ { id, chapter, setting, state, text, action: { label, url } or { label, chapter, setting } } ]
	 */
	public static function get_checks() {
		$checks = array();

		// Legacy mode gets no new features: none of the template checks apply there.
		$modern = 'modern' === WPRM_Settings::get( 'recipe_template_mode' );

		// First: a template of the wrong kind changes what every visitor sees.
		if ( $modern ) {
			foreach ( self::get_template_settings() as $setting ) {
				$checks[] = self::check_template_kind( $setting );
			}
		}

		if ( $modern && WPRM_Addons::is_active( 'premium' ) ) {
			$checks[] = self::check_user_ratings();
		}
		if ( $modern && WPRM_Addons::is_active( 'unit-conversion' ) ) {
			$checks[] = self::check_unit_conversion();
		}
		if ( WPRM_Addons::is_active( 'unit-conversion' ) ) {
			$checks[] = self::check_unit_systems();
		}
		$checks[] = self::check_comment_ratings();

		foreach ( self::get_link_settings() as $link ) {
			$checks[] = self::check_link( $link );
		}

		$checks = apply_filters( 'wprm_settings_checks', array_values( array_filter( $checks ) ) );

		return array_values( array_filter( $checks, array( __CLASS__, 'is_check' ) ) );
	}

	/**
	 * Whether a value is a well-formed check (filters can add their own).
	 *
	 * @param    mixed $check Value to test.
	 * @return   bool
	 */
	private static function is_check( $check ) {
		return is_array( $check ) && ! empty( $check['id'] ) && isset( $check['state'] ) && in_array( $check['state'], array( 'pass', 'fail', 'idle' ), true );
	}

	/**
	 * One check in the shape the page reads.
	 *
	 * @param    string $id      Check id.
	 * @param    string $chapter Chapter slug on the Settings page.
	 * @param    string $setting Setting id the check is about.
	 * @param    string $state   fail, pass or idle.
	 * @param    string $text    The sentence.
	 * @param    array  $action  { label, url } or { label, chapter, setting }, or empty.
	 * @return   array
	 */
	private static function check( $id, $chapter, $setting, $state, $text, $action = array() ) {
		return array(
			'id' => $id,
			'chapter' => $chapter,
			'setting' => $setting,
			'state' => $state,
			'text' => $text,
			'action' => $action ? $action : null,
		);
	}

	/**
	 * The action that opens the Template Editor.
	 *
	 * @return   array
	 */
	private static function template_editor_action() {
		return array(
			'label' => __( 'Open the Template Editor', 'wp-recipe-maker' ),
			'url' => admin_url( 'admin.php?page=wprm_template_editor' ),
		);
	}

	/**
	 * A template of a type, or false: the default food template, or the snippet template.
	 *
	 * @param    string $type single or snippet.
	 * @return   array|false
	 */
	private static function template( $type ) {
		$template = WPRM_Template_Manager::get_template_by_type( $type, 'food' );
		return is_array( $template ) && isset( $template['html'] ) ? $template : false;
	}

	/**
	 * The shortcodes of a template, with their attributes, read the way WordPress reads them.
	 *
	 * @param    string $type single or snippet.
	 * @return   array [ [ tag, atts ] ]
	 */
	private static function template_shortcodes( $type ) {
		if ( ! isset( self::$shortcodes[ $type ] ) ) {
			$template = self::template( $type );
			self::$shortcodes[ $type ] = $template ? self::shortcodes_in( $template['html'] ) : array();
		}
		return self::$shortcodes[ $type ];
	}

	/**
	 * The WPRM shortcodes in a text, also inside other shortcodes (conditions, layout blocks).
	 *
	 * @param    string $html Template HTML.
	 * @return   array [ [ tag, atts ] ]
	 */
	public static function shortcodes_in( $html ) {
		$found = array();
		if ( ! preg_match_all( '/\[(wprm-[a-z0-9-]+)(\s[^\]]*)?\]/i', (string) $html, $matches, PREG_SET_ORDER ) ) {
			return $found;
		}
		foreach ( $matches as $match ) {
			$atts = isset( $match[2] ) ? shortcode_parse_atts( stripslashes( $match[2] ) ) : array();
			$found[] = array( strtolower( $match[1] ), is_array( $atts ) ? $atts : array() );
		}
		return $found;
	}

	/**
	 * Whether a template type has a shortcode that passes a test.
	 *
	 * @param    string   $type single or snippet.
	 * @param    string   $tag  Shortcode tag.
	 * @param    callable $test atts => bool, or null for any.
	 * @return   bool
	 */
	private static function template_has( $type, $tag, $test = null ) {
		foreach ( self::template_shortcodes( $type ) as $shortcode ) {
			if ( $tag === $shortcode[0] && ( ! $test || call_user_func( $test, $shortcode[1] ) ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Whether the Instructions block draws a Cook Mode button: placed before or after the
	 * instructions, or in its header when the block has one (the header is not drawn without
	 * a text).
	 *
	 * @param    array $atts Shortcode attributes.
	 * @return   bool
	 */
	public static function instructions_show_cook_mode( $atts ) {
		$place = isset( $atts['cook_mode'] ) ? (string) $atts['cook_mode'] : '';
		if ( 'before' === $place || 'after' === $place ) {
			return true;
		}
		return 'header' === $place && isset( $atts['header'] ) && '' !== trim( (string) $atts['header'] );
	}

	/**
	 * Whether a template type shows a Cook Mode button: its own block, or placed through the
	 * Instructions block.
	 *
	 * @param    string $type single or snippet.
	 * @return   bool
	 */
	private static function template_has_cook_mode( $type ) {
		return self::template_has( $type, 'wprm-recipe-cook-mode' )
			|| self::template_has( $type, 'wprm-recipe-instructions', array( __CLASS__, 'instructions_show_cook_mode' ) );
	}

	/**
	 * Whether a template type can show things this check cannot read: the template's output is
	 * changed by a filter, or it holds a shortcode of another plugin (which can output anything).
	 * The checks then make no claim about something missing.
	 *
	 * @param    string $type single or snippet.
	 * @return   bool
	 */
	private static function template_unreadable( $type ) {
		if ( has_filter( 'wprm_get_template' ) ) {
			return true;
		}
		$template = self::template( $type );
		return $template ? self::has_other_shortcode( $template['html'] ) : false;
	}

	/**
	 * Whether a text holds a registered shortcode that is not one of WP Recipe Maker's own.
	 *
	 * @param    string $html Template HTML.
	 * @return   bool
	 */
	public static function has_other_shortcode( $html ) {
		if ( ! preg_match_all( '/\[([a-zA-Z0-9_-]+)[\s\]\/]/', (string) $html, $matches ) ) {
			return false;
		}
		foreach ( array_unique( $matches[1] ) as $tag ) {
			$tag = strtolower( $tag );
			if ( 0 === strpos( $tag, 'wprm-' ) || in_array( $tag, array( 'adjustable', 'timer' ), true ) ) {
				continue;
			}
			if ( shortcode_exists( $tag ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Template types a visitor sees a recipe's blocks in: the recipe card, and the snippet
	 * when snippets are added automatically.
	 *
	 * @return   array
	 */
	private static function visible_template_types() {
		$types = array( 'single' );
		if ( WPRM_Settings::get( 'recipe_snippets_automatically_add_modern' ) && self::template( 'snippet' ) ) {
			$types[] = 'snippet';
		}
		return $types;
	}

	/**
	 * Name of the default recipe template, for the sentences.
	 *
	 * @return   string
	 */
	private static function template_name() {
		$template = self::template( 'single' );
		return $template && ! empty( $template['name'] ) ? $template['name'] : WPRM_Settings::get( 'default_recipe_template_modern' );
	}

	/**
	 * Whether rating stars in a template take votes: stars shown, voting not switched off.
	 *
	 * @param    array $atts Shortcode attributes.
	 * @return   bool
	 */
	public static function rating_takes_votes( $atts ) {
		$display = isset( $atts['display'] ) ? $atts['display'] : 'stars';
		$voteable = isset( $atts['voteable'] ) ? $atts['voteable'] : '1';
		return in_array( $display, array( 'stars', 'stars-details' ), true ) && ! in_array( strtolower( (string) $voteable ), array( '0', 'false', '' ), true );
	}

	/**
	 * Whether a Call to Action opens the rating popup.
	 *
	 * @param    array $atts Shortcode attributes.
	 * @return   bool
	 */
	public static function call_to_action_opens_rating( $atts ) {
		return isset( $atts['action'] ) && 'rating' === $atts['action'];
	}

	/**
	 * Whether a template type has a way into the rating popup, where visitors pick their stars:
	 * the "Open User Ratings Modal" button, or a Call to Action set to open it.
	 *
	 * @param    string $type single or snippet.
	 * @return   bool
	 */
	private static function template_opens_rating_popup( $type ) {
		return self::template_has( $type, 'wprm-recipe-user-ratings-modal' )
			|| self::template_has( $type, 'wprm-call-to-action', array( __CLASS__, 'call_to_action_opens_rating' ) );
	}

	/**
	 * Whether the ingredients block shows the unit switcher.
	 *
	 * @param    array $atts Shortcode attributes.
	 * @return   bool
	 */
	public static function ingredients_show_switcher( $atts ) {
		return ! isset( $atts['unit_conversion'] ) || '' !== $atts['unit_conversion'];
	}

	/**
	 * User Ratings are on: visitors need stars that take votes. They can be in the recipe card,
	 * in the automatic snippet, in the rating popup behind its own button or a Call to Action, or
	 * on the Cook Mode closing screen behind a Cook Mode button (its own block or placed through
	 * the Instructions block). When the template can show things the check cannot read, it makes
	 * no claim (idle).
	 *
	 * @return   array
	 */
	private static function check_user_ratings() {
		$id = 'user_ratings_template';
		if ( ! WPRM_Settings::get( 'features_user_ratings' ) || ! self::template( 'single' ) ) {
			return self::check( $id, 'star-ratings', 'features_user_ratings', 'idle', __( 'User Ratings are off.', 'wp-recipe-maker' ) );
		}
		if ( self::default_template_other_kind() ) {
			return self::check( $id, 'star-ratings', 'features_user_ratings', 'idle', __( 'Your default recipe template is not a full recipe template.', 'wp-recipe-maker' ) );
		}

		$found = false;
		$unreadable = false;
		foreach ( self::visible_template_types() as $type ) {
			if ( self::template_has( $type, 'wprm-recipe-rating', array( __CLASS__, 'rating_takes_votes' ) )
				|| self::template_opens_rating_popup( $type )
				|| ( WPRM_Settings::get( 'cook_mode_closing_screen_show_stars' ) && self::template_has_cook_mode( $type ) ) ) {
				$found = true;
			}
			if ( self::template_unreadable( $type ) ) {
				$unreadable = true;
			}
		}

		if ( $found ) {
			return self::check( $id, 'star-ratings', 'features_user_ratings', 'pass', __( 'Your default recipe template has rating stars that visitors can click.', 'wp-recipe-maker' ) );
		}
		if ( $unreadable ) {
			return self::check( $id, 'star-ratings', 'features_user_ratings', 'idle', __( 'Your default recipe template has parts this check cannot read.', 'wp-recipe-maker' ) );
		}

		return self::check(
			$id,
			'star-ratings',
			'features_user_ratings',
			'fail',
			/* translators: %s: name of the default recipe template. */
			sprintf( __( 'User Ratings are on, but %s has no clickable rating stars.', 'wp-recipe-maker' ), self::template_name() ),
			self::template_editor_action()
		);
	}

	/**
	 * Unit Conversion is on: visitors need a switcher. It can be its own block, part of the
	 * ingredients block (on by default), or in Cook Mode behind a Cook Mode button (its own block
	 * or placed through the Instructions block). When the template can show things the check
	 * cannot read, it makes no claim (idle).
	 *
	 * @return   array
	 */
	private static function check_unit_conversion() {
		$id = 'unit_conversion_template';
		if ( ! WPRM_Settings::get( 'unit_conversion_enabled' ) || ! self::template( 'single' ) ) {
			return self::check( $id, 'unit-conversion', 'unit_conversion_enabled', 'idle', __( 'Unit Conversion is off.', 'wp-recipe-maker' ) );
		}
		if ( self::default_template_other_kind() ) {
			return self::check( $id, 'unit-conversion', 'unit_conversion_enabled', 'idle', __( 'Your default recipe template is not a full recipe template.', 'wp-recipe-maker' ) );
		}

		$found = false;
		$unreadable = false;
		foreach ( self::visible_template_types() as $type ) {
			if ( self::template_has( $type, 'wprm-recipe-unit-conversion' )
				|| self::template_has( $type, 'wprm-recipe-ingredients', array( __CLASS__, 'ingredients_show_switcher' ) )
				|| self::template_has_cook_mode( $type ) ) {
				$found = true;
			}
			if ( self::template_unreadable( $type ) ) {
				$unreadable = true;
			}
		}

		if ( $found ) {
			return self::check( $id, 'unit-conversion', 'unit_conversion_enabled', 'pass', __( 'Your default recipe template has a unit switcher.', 'wp-recipe-maker' ) );
		}
		if ( $unreadable ) {
			return self::check( $id, 'unit-conversion', 'unit_conversion_enabled', 'idle', __( 'Your default recipe template has parts this check cannot read.', 'wp-recipe-maker' ) );
		}

		return self::check(
			$id,
			'unit-conversion',
			'unit_conversion_enabled',
			'fail',
			/* translators: %s: name of the default recipe template. */
			sprintf( __( 'Unit Conversion is on, but %s has no unit switcher.', 'wp-recipe-maker' ), self::template_name() ),
			self::template_editor_action()
		);
	}

	/**
	 * Unit Conversion is on with two systems that use the same units. Cup, spoon and temperature
	 * settings count too. Only the units are compared (other settings, like fractions, can still
	 * differ per system), so the sentence claims nothing more.
	 *
	 * @return   array
	 */
	private static function check_unit_systems() {
		$id = 'unit_systems_same';
		$chapter = 'unit-conversion';
		$setting = 'unit_conversion_system_2_weight_units';
		if ( ! WPRM_Settings::get( 'unit_conversion_enabled' ) ) {
			return self::check( $id, $chapter, $setting, 'idle', __( 'Unit Conversion is off.', 'wp-recipe-maker' ) );
		}

		$same = true;
		foreach ( array( 'weight_units', 'volume_units' ) as $key ) {
			$one = array_values( array_unique( array_map( 'strval', (array) WPRM_Settings::get( 'unit_conversion_system_1_' . $key ) ) ) );
			$two = array_values( array_unique( array_map( 'strval', (array) WPRM_Settings::get( 'unit_conversion_system_2_' . $key ) ) ) );
			sort( $one );
			sort( $two );
			if ( $one !== $two ) {
				$same = false;
			}
		}
		foreach ( array( 'cup_type', 'tablespoon_type', 'teaspoon_type' ) as $key ) {
			if ( WPRM_Settings::get( 'unit_conversion_system_1_' . $key ) !== WPRM_Settings::get( 'unit_conversion_system_2_' . $key ) ) {
				$same = false;
			}
		}
		if ( 'none' !== WPRM_Settings::get( 'unit_conversion_temperature' ) && WPRM_Settings::get( 'unit_conversion_system_1_temperature' ) !== WPRM_Settings::get( 'unit_conversion_system_2_temperature' ) ) {
			$same = false;
		}

		if ( ! $same ) {
			return self::check( $id, $chapter, $setting, 'pass', __( 'The two unit systems convert to different units.', 'wp-recipe-maker' ) );
		}

		return self::check(
			$id,
			$chapter,
			$setting,
			'fail',
			__( 'Both unit systems use the same units.', 'wp-recipe-maker' ),
			array(
				'label' => __( 'Open Unit Conversion', 'wp-recipe-maker' ),
				'chapter' => $chapter,
				'setting' => $setting,
			)
		);
	}

	/**
	 * Comment Ratings are on while WordPress closes comments on new posts: new recipes get no
	 * comment form, so no ratings either.
	 *
	 * @return   array
	 */
	private static function check_comment_ratings() {
		$id = 'comment_ratings_closed';
		if ( ! WPRM_Settings::get( 'features_comment_ratings' ) ) {
			return self::check( $id, 'star-ratings', 'features_comment_ratings', 'idle', __( 'Comment Ratings are off.', 'wp-recipe-maker' ) );
		}

		if ( 'closed' !== get_option( 'default_comment_status' ) ) {
			return self::check( $id, 'star-ratings', 'features_comment_ratings', 'pass', __( 'New posts are open for comments, so readers can rate in a comment.', 'wp-recipe-maker' ) );
		}

		return self::check(
			$id,
			'star-ratings',
			'features_comment_ratings',
			'fail',
			__( 'Comment Ratings are on, and WordPress closes comments on new posts.', 'wp-recipe-maker' ),
			array(
				'label' => __( 'Open the Discussion settings', 'wp-recipe-maker' ),
				'url' => admin_url( 'options-discussion.php' ),
			)
		);
	}

	/**
	 * The kind of a template: recipe (a full recipe card), snippet, roundup or favorites. The
	 * template dropdowns list every other type with the full recipe templates too.
	 *
	 * @since    20.0.0
	 * @param    mixed $template Template, as the Template Manager gives it.
	 * @return   string
	 */
	public static function template_kind( $template ) {
		$type = is_array( $template ) && isset( $template['type'] ) ? $template['type'] : '';
		return in_array( $type, array( 'snippet', 'roundup', 'favorites' ), true ) ? $type : 'recipe';
	}

	/**
	 * Whether the default recipe template is a snippet, roundup or favorites template. The
	 * template kind check says so; what such a template lacks is then no news of its own.
	 *
	 * @return   bool
	 */
	private static function default_template_other_kind() {
		$template = self::template( 'single' );
		return $template && 'recipe' !== self::template_kind( $template );
	}

	/**
	 * A kind of template as it reads in a sentence.
	 *
	 * @param    string $kind From template_kind().
	 * @return   string
	 */
	private static function template_kind_phrase( $kind ) {
		switch ( $kind ) {
			case 'snippet':
				return __( 'a snippet template', 'wp-recipe-maker' );
			case 'roundup':
				return __( 'a roundup template', 'wp-recipe-maker' );
			case 'favorites':
				return __( 'a favorites template', 'wp-recipe-maker' );
		}
		return __( 'a full recipe template', 'wp-recipe-maker' );
	}

	/**
	 * Settings that choose a template, with the kind of template they are for: the kind their
	 * dropdown lists first, or a full recipe template.
	 *
	 * @since    20.0.0
	 * @return   array [ { id, name, chapter, feature, expected, options } ]
	 */
	public static function get_template_settings() {
		// Chapter of the Settings page each group with template settings shows in.
		$chapters = array(
			'recipeTemplate' => 'recipe-card',
			'recipeSnippets' => 'recipe-snippets',
			'recipePrint' => 'print-version',
			'pdfDownload' => 'pdf-download',
			'recipeRoundup' => 'recipe-roundup',
			'favorites' => 'favorites',
			'recipeCollections' => 'recipe-collections',
			'recipeCollectionsAppearance' => 'recipe-collections',
			'recipeCollectionsFunctionality' => 'recipe-collections',
			'recipeCollectionsShoppingList' => 'recipe-collections',
			'postType' => 'post-type',
		);
		// Features whose template settings have names that need the feature next to them ("Food Template").
		$features = array(
			'favorites' => __( 'Favorite Recipes', 'wp-recipe-maker' ),
			'recipe-collections' => __( 'Recipe Collections', 'wp-recipe-maker' ),
		);

		$found = array();
		foreach ( WPRM_Settings::get_structure() as $group ) {
			if ( ! is_array( $group ) ) {
				continue;
			}
			$chapter = isset( $group['id'], $chapters[ $group['id'] ] ) ? $chapters[ $group['id'] ] : 'recipe-card';
			$lists = isset( $group['settings'] ) && is_array( $group['settings'] ) ? array( $group['settings'] ) : array();
			if ( isset( $group['subGroups'] ) && is_array( $group['subGroups'] ) ) {
				foreach ( $group['subGroups'] as $sub_group ) {
					if ( isset( $sub_group['settings'] ) && is_array( $sub_group['settings'] ) ) {
						$lists[] = $sub_group['settings'];
					}
				}
			}

			foreach ( $lists as $settings ) {
				foreach ( $settings as $setting ) {
					if ( ! is_array( $setting ) || empty( $setting['id'] ) || ! isset( $setting['type'] ) || 'dropdownTemplateModern' !== $setting['type'] ) {
						continue;
					}
					$found[] = array(
						'id' => $setting['id'],
						'name' => isset( $setting['name'] ) && '' !== trim( (string) $setting['name'] ) ? (string) $setting['name'] : $setting['id'],
						'chapter' => $chapter,
						'feature' => isset( $features[ $chapter ] ) ? $features[ $chapter ] : '',
						'expected' => self::template_kind( array( 'type' => isset( $setting['priority'] ) ? $setting['priority'] : '' ) ),
						'options' => isset( $setting['options'] ) && is_array( $setting['options'] ) ? array_map( 'strval', array_keys( $setting['options'] ) ) : array(),
					);
				}
			}
		}

		return $found;
	}

	/**
	 * A template setting holds a template of another kind than it is for, like a roundup
	 * template as the Food Recipe Template: usually chosen by accident. The id carries the
	 * template, so hiding the line for one template does not hide it for the next one.
	 *
	 * @param    array $setting From get_template_settings().
	 * @return   array
	 */
	private static function check_template_kind( $setting ) {
		$id = 'template_kind_' . sanitize_key( $setting['id'] );
		$value = WPRM_Settings::get( $setting['id'] );

		if ( ! is_string( $value ) || '' === $value || in_array( $value, $setting['options'], true ) ) {
			/* translators: %s: name of a setting, like Food Recipe Template. */
			return self::check( $id, $setting['chapter'], $setting['id'], 'pass', sprintf( __( '%s follows another setting.', 'wp-recipe-maker' ), $setting['name'] ) );
		}

		$templates = WPRM_Template_Manager::get_templates();
		$template = isset( $templates['modern'][ $value ] ) && is_array( $templates['modern'][ $value ] ) ? $templates['modern'][ $value ] : false;
		if ( ! $template ) {
			/* translators: %s: name of a setting, like Food Recipe Template. */
			return self::check( $id, $setting['chapter'], $setting['id'], 'idle', sprintf( __( '%s is set to a template this site does not have.', 'wp-recipe-maker' ), $setting['name'] ) );
		}

		$name = ! empty( $template['name'] ) ? $template['name'] : $value;
		$kind = self::template_kind( $template );
		if ( $kind === $setting['expected'] ) {
			/* translators: %1$s: name of a setting, like Food Recipe Template. %2$s: name of a template. %3$s: a kind of template, like "a roundup template". */
			return self::check( $id, $setting['chapter'], $setting['id'], 'pass', sprintf( __( '%1$s is set to “%2$s”, which is %3$s.', 'wp-recipe-maker' ), $setting['name'], $name, self::template_kind_phrase( $kind ) ) );
		}

		if ( '' !== $setting['feature'] ) {
			/* translators: %1$s: name of a setting, like Food Template. %2$s: name of a feature, like Favorite Recipes. %3$s: name of a template. %4$s and %5$s: a kind of template, like "a roundup template". */
			$text = sprintf( __( '%1$s (%2$s) is set to “%3$s”, which is %4$s. It usually takes %5$s.', 'wp-recipe-maker' ), $setting['name'], $setting['feature'], $name, self::template_kind_phrase( $kind ), self::template_kind_phrase( $setting['expected'] ) );
		} else {
			/* translators: %1$s: name of a setting, like Food Recipe Template. %2$s: name of a template. %3$s and %4$s: a kind of template, like "a roundup template". */
			$text = sprintf( __( '%1$s is set to “%2$s”, which is %3$s. It usually takes %4$s.', 'wp-recipe-maker' ), $setting['name'], $name, self::template_kind_phrase( $kind ), self::template_kind_phrase( $setting['expected'] ) );
		}

		return self::check(
			sanitize_key( $id . '_' . $value ),
			$setting['chapter'],
			$setting['id'],
			'fail',
			$text,
			array(
				'label' => __( 'Choose another template', 'wp-recipe-maker' ),
				'chapter' => $setting['chapter'],
				'setting' => $setting['id'],
			)
		);
	}

	/**
	 * Link settings that must point to a page holding a feature's shortcode or block.
	 *
	 * @return   array [ { id, setting, chapter, feature, shortcode, block } ]
	 */
	public static function get_link_settings() {
		$links = array();

		if ( WPRM_Addons::is_active( 'premium' ) ) {
			$links[] = array(
				'id' => 'favorite_recipes_link_page',
				'setting' => 'favorite_recipes_link',
				'chapter' => 'favorites',
				'feature' => __( 'Favorite Recipes', 'wp-recipe-maker' ),
				'open' => __( 'Open Favorites', 'wp-recipe-maker' ),
				'shortcode' => 'wprm-favorite-recipes',
				'block' => 'wp-recipe-maker/favorite-recipes',
			);
		}
		if ( WPRM_Addons::is_active( 'recipe-collections' ) ) {
			$links[] = array(
				'id' => 'recipe_collections_link_page',
				'setting' => 'recipe_collections_link',
				'chapter' => 'recipe-collections',
				'feature' => __( 'Recipe Collections', 'wp-recipe-maker' ),
				'open' => __( 'Open Recipe Collections', 'wp-recipe-maker' ),
				'shortcode' => 'wprm-recipe-collections',
				'block' => 'wp-recipe-maker/recipe-collections',
			);
			$links[] = array(
				'id' => 'quick_access_shopping_list_link_page',
				'setting' => 'quick_access_shopping_list_link',
				'chapter' => 'recipe-collections',
				'feature' => __( 'Shopping List', 'wp-recipe-maker' ),
				'open' => __( 'Open Recipe Collections', 'wp-recipe-maker' ),
				'shortcode' => 'wprm-shopping-list',
				'block' => 'wp-recipe-maker/shopping-list',
			);
		}

		return $links;
	}

	/**
	 * The post a link setting points to on this site: its id, or 0 when the link is empty,
	 * goes elsewhere, or WordPress cannot resolve it.
	 *
	 * @param    string $url Link setting value.
	 * @return   int
	 */
	public static function post_of_link( $url ) {
		$url = trim( (string) $url );
		if ( '' === $url ) {
			return 0;
		}

		// A path on this site counts; another host is no claim of ours.
		if ( '/' === substr( $url, 0, 1 ) && '//' !== substr( $url, 0, 2 ) ) {
			$url = home_url( $url );
		}
		$host = wp_parse_url( $url, PHP_URL_HOST );
		$home = wp_parse_url( home_url(), PHP_URL_HOST );
		if ( ! $host || ! $home || strtolower( $host ) !== strtolower( $home ) ) {
			return 0;
		}

		return (int) url_to_postid( $url );
	}

	/**
	 * How deep synced patterns inside synced patterns are followed.
	 */
	const PATTERN_DEPTH = 3;

	/**
	 * Whether a text holds a shortcode, read as WordPress reads it: the real tag, not an escaped
	 * one ([[tag]]) and not a longer tag that starts the same way.
	 *
	 * @param    string $content   Text.
	 * @param    string $shortcode Shortcode tag.
	 * @return   bool
	 */
	public static function content_has_shortcode( $content, $shortcode ) {
		$content = (string) $content;
		if ( false === strpos( $content, '[' . $shortcode ) ) {
			return false;
		}
		if ( ! preg_match_all( '/' . get_shortcode_regex( array( $shortcode ) ) . '/', $content, $matches, PREG_SET_ORDER ) ) {
			return false;
		}
		foreach ( $matches as $match ) {
			// [[tag]] is the escaped form: WordPress prints it as text.
			if ( ! ( '[' === $match[1] && ']' === $match[6] ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Whether block content holds a shortcode or block, following synced patterns (core/block
	 * with a ref) the way WordPress renders them: only published ones, each once, up to a small
	 * depth.
	 *
	 * @param    string $content   Post content.
	 * @param    string $shortcode Shortcode tag.
	 * @param    string $block     Block name.
	 * @param    array  $seen      Pattern ids already followed (guards against loops).
	 * @param    int    $depth     Patterns followed so far on this path.
	 * @return   string yes, no or unknown (a pattern nested deeper than the limit).
	 */
	public static function content_holds( $content, $shortcode, $block, &$seen = array(), $depth = 0 ) {
		$content = (string) $content;
		if ( self::content_has_shortcode( $content, $shortcode ) ) {
			return 'yes';
		}
		if ( false === strpos( $content, '<!-- wp:' ) ) {
			return 'no';
		}
		return self::blocks_hold( parse_blocks( $content ), $shortcode, $block, $seen, $depth );
	}

	/**
	 * Whether parsed blocks hold a block, or a synced pattern that holds the shortcode or block.
	 *
	 * @param    array  $blocks    Parsed blocks.
	 * @param    string $shortcode Shortcode tag.
	 * @param    string $block     Block name.
	 * @param    array  $seen      Pattern ids already followed.
	 * @param    int    $depth     Patterns followed so far on this path.
	 * @return   string yes, no or unknown.
	 */
	private static function blocks_hold( $blocks, $shortcode, $block, &$seen, $depth ) {
		$result = 'no';
		foreach ( $blocks as $parsed ) {
			$name = isset( $parsed['blockName'] ) ? $parsed['blockName'] : null;
			if ( $block === $name ) {
				return 'yes';
			}
			if ( 'core/block' === $name && ! empty( $parsed['attrs']['ref'] ) ) {
				$ref = (int) $parsed['attrs']['ref'];
				if ( isset( $seen[ $ref ] ) ) {
					continue;
				}
				if ( $depth >= self::PATTERN_DEPTH ) {
					$result = 'unknown';
					continue;
				}
				$seen[ $ref ] = true;
				$pattern = get_post( $ref );
				// WordPress renders a synced pattern only when it is published and has no password.
				if ( ! $pattern || 'wp_block' !== $pattern->post_type || 'publish' !== $pattern->post_status || ! empty( $pattern->post_password ) ) {
					continue;
				}
				$inner = self::content_holds( $pattern->post_content, $shortcode, $block, $seen, $depth + 1 );
				if ( 'yes' === $inner ) {
					return 'yes';
				}
				if ( 'unknown' === $inner ) {
					$result = 'unknown';
				}
			}
			if ( ! empty( $parsed['innerBlocks'] ) ) {
				$inner = self::blocks_hold( $parsed['innerBlocks'], $shortcode, $block, $seen, $depth );
				if ( 'yes' === $inner ) {
					return 'yes';
				}
				if ( 'unknown' === $inner ) {
					$result = 'unknown';
				}
			}
		}
		return $result;
	}

	/**
	 * Whether a post holds a shortcode or block: in its content (synced patterns followed), or
	 * in its post meta, where page builders keep their layout.
	 *
	 * @param    WP_Post $post      Post.
	 * @param    string  $shortcode Shortcode tag.
	 * @param    string  $block     Block name.
	 * @return   string yes, no or unknown.
	 */
	public static function post_holds( $post, $shortcode, $block ) {
		$seen = array();
		$holds = self::content_holds( $post->post_content, $shortcode, $block, $seen );
		if ( 'yes' === $holds ) {
			return 'yes';
		}

		global $wpdb;
		$found = $wpdb->get_var( $wpdb->prepare(
			"SELECT 1 FROM {$wpdb->postmeta} WHERE post_id = %d AND ( meta_value LIKE %s OR meta_value LIKE %s ) LIMIT 1",
			$post->ID,
			'%' . $wpdb->esc_like( $shortcode ) . '%',
			'%' . $wpdb->esc_like( $block ) . '%'
		) );
		return ! empty( $found ) ? 'yes' : $holds;
	}

	/**
	 * A link setting points to a page on this site that is not published, or that does not hold
	 * the feature's shortcode or block.
	 *
	 * @param    array $link From get_link_settings().
	 * @return   array
	 */
	private static function check_link( $link ) {
		$post_id = self::post_of_link( WPRM_Settings::get( $link['setting'] ) );
		$post = $post_id ? get_post( $post_id ) : false;
		if ( ! $post ) {
			/* translators: %s: name of a feature, like Favorite Recipes. */
			return self::check( $link['id'], $link['chapter'], $link['setting'], 'idle', sprintf( __( 'The %s link does not point to a page on this site.', 'wp-recipe-maker' ), $link['feature'] ) );
		}

		$title = '' !== trim( $post->post_title ) ? $post->post_title : __( '(no title)', 'wp-recipe-maker' );
		$action = array(
			'label' => $link['open'],
			'chapter' => $link['chapter'],
			'setting' => $link['setting'],
		);

		if ( 'publish' !== $post->post_status ) {
			/* translators: %1$s: name of a feature, like Favorite Recipes. %2$s: title of a page. */
			return self::check( $link['id'], $link['chapter'], $link['setting'], 'fail', sprintf( __( 'The %1$s link goes to “%2$s”, which is not published.', 'wp-recipe-maker' ), $link['feature'], $title ), $action );
		}

		$holds = self::post_holds( $post, $link['shortcode'], $link['block'] );
		if ( 'unknown' === $holds ) {
			/* translators: %1$s: name of a feature, like Favorite Recipes. %2$s: title of a page. */
			return self::check( $link['id'], $link['chapter'], $link['setting'], 'idle', sprintf( __( 'The %1$s link goes to “%2$s”, which this check cannot fully read.', 'wp-recipe-maker' ), $link['feature'], $title ) );
		}
		if ( 'no' === $holds ) {
			/* translators: %1$s: name of a feature, like Favorite Recipes. %2$s: title of a page. */
			return self::check( $link['id'], $link['chapter'], $link['setting'], 'fail', sprintf( __( 'The %1$s link goes to “%2$s”, which has no %1$s block.', 'wp-recipe-maker' ), $link['feature'], $title ), $action );
		}

		/* translators: %1$s: name of a feature, like Favorite Recipes. %2$s: title of a page. */
		return self::check( $link['id'], $link['chapter'], $link['setting'], 'pass', sprintf( __( 'The %1$s link goes to “%2$s”, which holds the %1$s block.', 'wp-recipe-maker' ), $link['feature'], $title ) );
	}

	/**
	 * Ids of the checks dismissed on this site.
	 *
	 * @since    20.0.0
	 * @return   array
	 */
	public static function get_dismissed() {
		$dismissed = get_option( self::DISMISSED_OPTION, array() );
		return is_array( $dismissed ) ? array_values( array_unique( array_map( 'sanitize_key', $dismissed ) ) ) : array();
	}

	/**
	 * Dismiss a check on this site, or bring it back: one id per call, added to or removed from
	 * the list as stored right now (read fresh, so another request's change is kept).
	 *
	 * @since    20.0.0
	 * @param    string     $id        Check id.
	 * @param    bool       $dismissed Whether it is dismissed.
	 * @param    array|null $items     Checks already run in this request, or null to run them.
	 * @return   string ok, unknown (not a check that runs on this site) or failed (not stored).
	 */
	public static function set_dismissed( $id, $dismissed, $items = null ) {
		$id = sanitize_key( $id );
		$items = is_array( $items ) ? $items : self::get_checks();
		if ( ! in_array( $id, wp_list_pluck( $items, 'id' ), true ) ) {
			return 'unknown';
		}

		// What is stored now, not what this request read earlier.
		wp_cache_delete( self::DISMISSED_OPTION, 'options' );
		wp_cache_delete( 'notoptions', 'options' );
		$ids = self::get_dismissed();
		if ( $dismissed === in_array( $id, $ids, true ) ) {
			return 'ok';
		}

		$ids = array_values( array_diff( $ids, array( $id ) ) );
		if ( $dismissed ) {
			$ids[] = $id;
		}

		if ( $ids ) {
			update_option( self::DISMISSED_OPTION, $ids, false );
		} else {
			delete_option( self::DISMISSED_OPTION );
		}

		// update_option() also answers false when nothing changed: look at what is stored.
		wp_cache_delete( self::DISMISSED_OPTION, 'options' );
		wp_cache_delete( 'notoptions', 'options' );
		return $dismissed === in_array( $id, self::get_dismissed(), true ) ? 'ok' : 'failed';
	}
}

WPRM_Settings_Checks::init();
