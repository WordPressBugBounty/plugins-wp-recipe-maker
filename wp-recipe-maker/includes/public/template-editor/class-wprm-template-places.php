<?php
/**
 * Where templates are used: one model over the template settings.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/template-editor
 */

/**
 * Every place a template is shown (recipe card, print, top-of-post buttons, roundup item, ...) for
 * every recipe type, read from and written to the same settings the Settings page uses. There is no
 * second copy: a change on the Settings page shows here and a publication in the Template Editor
 * shows on the Settings page.
 *
 * A place holds a template slug or "follows" another place (the settings' "Use same as Default
 * Recipe Template" and "Use same as Default Print Template" choices).
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/template-editor
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Template_Places {

	/**
	 * Follow values the settings use, and the kind of place they point to.
	 *
	 * @since 20.0.0
	 */
	const FOLLOWS = array(
		'default_recipe_template' => 'recipe',
		'default_print_template' => 'print',
	);

	/**
	 * Recipe types.
	 *
	 * @since 20.0.0
	 */
	const RECIPE_TYPES = array( 'food', 'howto', 'other' );

	/**
	 * Kinds of places, in the order the editor lists them.
	 *
	 * Setting names use {type} for the recipe type part: empty for food recipes where the setting
	 * name has none.
	 *
	 * @since 20.0.0
	 * @return array Kind => definition.
	 */
	public static function get_kinds() {
		$kinds = array(
			'recipe' => array(
				'label' => __( 'Recipe card', 'wp-recipe-maker' ),
				'templateType' => 'recipe',
				'plan' => 'free',
				'managerType' => 'single',
				'settings' => array( 'food' => 'default_recipe_template_modern', 'type' => 'default_{type}_recipe_template_modern' ),
			),
			'print' => array(
				'label' => __( 'Print', 'wp-recipe-maker' ),
				'templateType' => 'recipe',
				'plan' => 'free',
				'managerType' => 'print',
				'settings' => array( 'food' => 'default_print_template_modern', 'type' => 'default_{type}_print_template_modern' ),
			),
			'snippet' => array(
				'label' => __( 'Top-of-post buttons', 'wp-recipe-maker' ),
				'templateType' => 'snippet',
				'plan' => 'free',
				'managerType' => 'snippet',
				'settings' => array( 'food' => 'recipe_snippets_template', 'type' => '{type}_recipe_snippets_template' ),
			),
			'roundup' => array(
				'label' => __( 'Roundup item', 'wp-recipe-maker' ),
				'templateType' => 'roundup',
				'plan' => 'free',
				'managerType' => 'roundup',
				'settings' => array( 'food' => 'recipe_roundup_template', 'type' => '{type}_recipe_roundup_template' ),
			),
			'favorites' => array(
				'label' => __( 'Favorites card', 'wp-recipe-maker' ),
				'templateType' => 'favorites',
				'plan' => 'premium',
				'managerType' => 'favorites-list',
				'settings' => array( 'food' => 'favorite_recipes_template_modern', 'type' => 'favorite_recipes_{type}_template_modern' ),
			),
			'pdf' => array(
				'label' => __( 'PDF download', 'wp-recipe-maker' ),
				'templateType' => 'recipe',
				'plan' => 'premium',
				'managerType' => 'pdf',
				'settings' => array( 'food' => 'default_pdf_template_modern', 'type' => 'default_{type}_pdf_template_modern' ),
			),
			'collection' => array(
				'label' => __( 'Recipe in a collection', 'wp-recipe-maker' ),
				'templateType' => 'recipe',
				'plan' => 'elite',
				'managerType' => false,
				'settings' => array( 'food' => 'recipe_collections_template_modern', 'type' => 'recipe_collections_{type}_template_modern' ),
			),
			'collection-print' => array(
				'label' => __( 'Printing a collection', 'wp-recipe-maker' ),
				'templateType' => 'recipe',
				'plan' => 'elite',
				'managerType' => 'print-collection',
				'settings' => array( 'food' => 'recipe_collections_print_recipes_template_modern', 'type' => 'recipe_collections_print_{type}_recipes_template_modern' ),
			),
			'admin-print' => array(
				'label' => __( 'Printing from the Manage page', 'wp-recipe-maker' ),
				'templateType' => 'recipe',
				'plan' => 'free',
				'managerType' => false,
				'settings' => array( 'food' => 'default_print_template_admin' ),
			),
			'archive' => array(
				'label' => __( 'Recipe in a list of posts', 'wp-recipe-maker' ),
				'templateType' => 'recipe',
				'plan' => 'free',
				'managerType' => 'archive',
				'settings' => array( 'food' => 'default_recipe_archive_template' ),
			),
			'post-type-archive' => array(
				'label' => __( 'Recipe archive pages', 'wp-recipe-maker' ),
				'templateType' => 'recipe',
				'plan' => 'free',
				'managerType' => false,
				'settings' => array( 'food' => 'post_type_archive_output_template' ),
			),
			'amp' => array(
				'label' => __( 'AMP pages', 'wp-recipe-maker' ),
				'templateType' => 'recipe',
				'plan' => 'free',
				'managerType' => 'amp',
				'settings' => array( 'food' => 'default_recipe_amp_template' ),
			),
			'feed' => array(
				'label' => __( 'RSS feed', 'wp-recipe-maker' ),
				'templateType' => 'recipe',
				'plan' => 'free',
				'managerType' => 'feed',
				'settings' => array( 'food' => 'default_recipe_feed_template' ),
			),
		);

		return apply_filters( 'wprm_template_places', $kinds );
	}

	/**
	 * Setting id of a place.
	 *
	 * @since 20.0.0
	 * @param string $kind        Kind.
	 * @param string $recipe_type Recipe type.
	 * @return string|false Setting id.
	 */
	public static function get_setting_id( $kind, $recipe_type ) {
		$kinds = self::get_kinds();
		if ( ! isset( $kinds[ $kind ] ) ) {
			return false;
		}
		$settings = $kinds[ $kind ]['settings'];
		if ( 'food' === $recipe_type ) {
			return $settings['food'];
		}
		return isset( $settings['type'] ) && in_array( $recipe_type, self::RECIPE_TYPES, true ) ? str_replace( '{type}', $recipe_type, $settings['type'] ) : false;
	}

	/**
	 * Settings structure entries for template settings, with the dependencies of their groups.
	 *
	 * @since 20.0.0
	 * @return array Setting id => { name, options, default, dependencies }.
	 */
	public static function get_setting_definitions() {
		$definitions = array();
		$walk = function( $items, $dependencies ) use ( &$walk, &$definitions ) {
			foreach ( (array) $items as $item ) {
				if ( ! is_array( $item ) ) {
					continue;
				}
				$own = $dependencies;
				if ( isset( $item['dependency'] ) ) {
					$own = array_merge( $own, isset( $item['dependency']['id'] ) ? array( $item['dependency'] ) : $item['dependency'] );
				}
				if ( isset( $item['id'], $item['type'] ) && 'dropdownTemplateModern' === $item['type'] ) {
					$definitions[ $item['id'] ] = array(
						'name' => isset( $item['name'] ) ? $item['name'] : $item['id'],
						'options' => isset( $item['options'] ) ? $item['options'] : array(),
						'default' => isset( $item['default'] ) ? $item['default'] : false,
						'dependencies' => $own,
					);
				}
				foreach ( array( 'settings', 'subGroups', 'groups' ) as $key ) {
					if ( isset( $item[ $key ] ) ) {
						$walk( $item[ $key ], $own );
					}
				}
			}
		};
		$walk( WPRM_Settings::get_structure(), array() );
		return $definitions;
	}

	/**
	 * Whether the Settings page shows a setting: all its dependencies are met.
	 *
	 * @since 20.0.0
	 * @param array $dependencies Dependencies.
	 * @param array $settings     Settings with defaults.
	 * @return array List of unmet dependency setting ids.
	 */
	private static function unmet_dependencies( $dependencies, $settings ) {
		$unmet = array();
		foreach ( $dependencies as $dependency ) {
			if ( ! isset( $dependency['id'] ) ) {
				continue;
			}
			$value = isset( $settings[ $dependency['id'] ] ) ? $settings[ $dependency['id'] ] : null;
			$wanted = isset( $dependency['value'] ) ? $dependency['value'] : null;
			$matches = is_bool( $wanted ) ? (bool) $value === $wanted : (string) $value === (string) $wanted;
			if ( isset( $dependency['type'] ) && 'inverse' === $dependency['type'] ) {
				$matches = ! $matches;
			}
			if ( ! $matches ) {
				$unmet[] = $dependency['id'];
			}
		}
		return array_values( array_unique( $unmet ) );
	}

	/**
	 * The stored settings with defaults, read inside WPRM_Template_Store::atomic() without caches.
	 *
	 * @since 20.0.0
	 * @return array Settings.
	 */
	public static function read_settings_in_operation() {
		$stored = WPRM_Template_Store::read_option( 'wprm_settings' );
		return array_merge( WPRM_Settings::get_defaults(), is_array( $stored ) ? $stored : array() );
	}

	/**
	 * The stored settings with defaults, read fresh from the database the way
	 * read_settings_in_operation() reads them, for a review shown before the lock is taken. A review
	 * and the publication it confirms then describe the same settings.
	 *
	 * @since 20.0.0
	 * @return array Settings.
	 */
	public static function read_settings() {
		wp_cache_delete( 'wprm_settings', 'options' );
		wp_cache_delete( 'alloptions', 'options' );
		$stored = get_option( 'wprm_settings', array() );
		return array_merge( WPRM_Settings::get_defaults(), is_array( $stored ) ? $stored : array() );
	}

	/**
	 * How many recipes there are of each recipe type: the recipes a place of that type shows its
	 * template for. Recipes in the trash and automatic drafts do not count.
	 *
	 * @since 20.0.0
	 * @return array Recipe type => count.
	 */
	public static function recipe_counts() {
		global $wpdb;
		$counts = array_fill_keys( self::RECIPE_TYPES, 0 );
		$rows = $wpdb->get_results( $wpdb->prepare(
			"SELECT COALESCE( NULLIF( t.meta_value, '' ), 'food' ) AS recipe_type, COUNT(*) AS recipes FROM {$wpdb->posts} p LEFT JOIN {$wpdb->postmeta} t ON t.post_id = p.ID AND t.meta_key = 'wprm_type' WHERE p.post_type = %s AND p.post_status NOT IN ( 'trash', 'auto-draft', 'inherit' ) GROUP BY recipe_type",
			WPRM_POST_TYPE
		) );
		foreach ( (array) $rows as $row ) {
			$type = in_array( $row->recipe_type, self::RECIPE_TYPES, true ) ? $row->recipe_type : 'food';
			$counts[ $type ] += intval( $row->recipes );
		}
		return $counts;
	}

	/**
	 * The places of this site with the template each one shows.
	 *
	 * Without $settings, "template" is what the front end shows for the current language: places
	 * with a front-end selector use it (WPRM_Template_Manager::get_template_by_type(), which reads
	 * the settings through WPRM_Settings::get(), WPML translations included), the others read their
	 * setting the same way. "value" is the saved choice and "languages" lists the languages that
	 * have their own choice (WPML string translations of the setting).
	 *
	 * With $settings (a review of changes), everything is worked out from those settings.
	 *
	 * @since 20.0.0
	 * @param array|null $settings Settings to read (defaults: the stored ones).
	 * @param array      $extra    Slugs that count as templates of this site (for "@template").
	 * @return array List of places: { id, kind, recipeType, label, templateType, setting,
	 *               settingName, value, default, follows, options, plan, available,
	 *               shownInSettings, unmet, languages, template }.
	 */
	public static function get( $settings = null, $extra = array() ) {
		$live = null === $settings;
		$settings = $live ? WPRM_Settings::get_settings_with_defaults() : $settings;
		$definitions = self::get_setting_definitions();
		$kinds = self::get_kinds();
		$places = array();

		foreach ( $kinds as $kind => $definition ) {
			foreach ( self::RECIPE_TYPES as $recipe_type ) {
				$setting = self::get_setting_id( $kind, $recipe_type );
				if ( ! $setting ) {
					continue;
				}
				$structure = isset( $definitions[ $setting ] ) ? $definitions[ $setting ] : false;
				$value = isset( $settings[ $setting ] ) ? $settings[ $setting ] : ( $structure ? $structure['default'] : false );
				$follows = is_string( $value ) && isset( self::FOLLOWS[ $value ] ) ? self::followed_place( $value, $kind, $recipe_type ) : false;
				$unmet = $structure ? self::unmet_dependencies( $structure['dependencies'], $settings ) : array();

				$places[] = array(
					'id' => $kind . ':' . $recipe_type,
					'kind' => $kind,
					'recipeType' => $recipe_type,
					'label' => $definition['label'],
					'templateType' => $definition['templateType'],
					'setting' => $setting,
					'settingName' => $structure ? $structure['name'] : $setting,
					'value' => $value,
					'default' => $structure ? $structure['default'] : false,
					'follows' => $follows,
					'options' => $structure ? array_keys( $structure['options'] ) : array(),
					'plan' => $definition['plan'],
					'available' => WPRM_Template_Blocks::has_plan( $definition['plan'] ) && false !== $structure,
					// Hidden on the Settings page: switched off, or a recipe type the site does not use.
					'shownInSettings' => false !== $structure && ! $unmet,
					'unmet' => $unmet,
					'languages' => $live ? (object) self::language_choices( $setting, $value ) : (object) array(),
				);
			}
		}

		// Resolve the template each place shows, following "use same as".
		$by_id = array();
		foreach ( $places as $place ) {
			$by_id[ $place['id'] ] = $place;
		}
		$modern = 'modern' === ( isset( $settings['recipe_template_mode'] ) ? $settings['recipe_template_mode'] : 'modern' );
		foreach ( $places as $index => $place ) {
			$manager_type = $kinds[ $place['kind'] ]['managerType'];
			if ( $live && $modern && $manager_type ) {
				$template = WPRM_Template_Manager::get_template_by_type( $manager_type, $place['recipeType'] );
				$places[ $index ]['template'] = $template && isset( $template['slug'] ) ? $template['slug'] : false;
			} else {
				$places[ $index ]['template'] = self::resolve( $place['id'], $by_id, array(), $live, $extra );
			}
		}

		return $places;
	}

	/**
	 * Languages that have their own choice for a setting (WPML string translation).
	 *
	 * @since 20.0.0
	 * @param string $setting Setting id.
	 * @param mixed  $value   Saved value.
	 * @return array Language code ('current' when the active languages are unknown) => value.
	 */
	public static function language_choices( $setting, $value ) {
		if ( ! is_string( $value ) || ! has_filter( 'wpml_translate_single_string' ) || ! WPRM_Settings::is_translatable( $setting ) ) {
			return array();
		}
		$languages = apply_filters( 'wpml_active_languages', null, array( 'skip_missing' => 0 ) );
		$codes = is_array( $languages ) && $languages ? array_keys( $languages ) : array( null );
		$choices = array();
		foreach ( $codes as $code ) {
			$translated = apply_filters( 'wpml_translate_single_string', $value, 'wp-recipe-maker', 'Setting - ' . $setting, $code );
			if ( is_string( $translated ) && $translated !== $value ) {
				$choices[ null === $code ? 'current' : $code ] = $translated;
			}
		}
		return $choices;
	}

	/**
	 * The place a follow value points to.
	 *
	 * @since 20.0.0
	 * @param string $value       Follow value.
	 * @param string $kind        Kind of the place that follows.
	 * @param string $recipe_type Recipe type.
	 * @return string Place id.
	 */
	private static function followed_place( $value, $kind, $recipe_type ) {
		// The places only set for food recipes follow the food recipe card.
		return self::FOLLOWS[ $value ] . ':' . $recipe_type;
	}

	/**
	 * Slug of the template a place shows.
	 *
	 * @since 20.0.0
	 * @param string $id    Place id.
	 * @param array  $by_id Places by id.
	 * @param array  $seen  Places visited (loops).
	 * @param bool   $live  Read the value the front end reads (translated) instead of the saved one.
	 * @param array  $extra Slugs that count as templates of this site.
	 * @return string|false Slug.
	 */
	private static function resolve( $id, $by_id, $seen = array(), $live = false, $extra = array() ) {
		if ( ! isset( $by_id[ $id ] ) || in_array( $id, $seen, true ) ) {
			return false;
		}
		$place = $by_id[ $id ];
		$seen[] = $id;
		if ( $live && empty( $place['fallback'] ) ) {
			$value = WPRM_Settings::get( $place['setting'] );
			$place['value'] = $value;
			$place['follows'] = is_string( $value ) && isset( self::FOLLOWS[ $value ] ) ? self::followed_place( $value, $place['kind'], $place['recipeType'] ) : false;
		}
		if ( $place['follows'] ) {
			return self::resolve( $place['follows'], $by_id, $seen, $live, $extra );
		}
		$slug = is_string( $place['value'] ) ? $place['value'] : '';
		if ( in_array( $slug, $extra, true ) ) {
			return $slug;
		}
		$templates = WPRM_Template_Manager::get_templates();
		$template = isset( $templates['modern'][ $slug ] ) ? $templates['modern'][ $slug ] : false;
		if ( $template && ( ! $template['premium'] || WPRM_Template_Blocks::has_plan( 'premium' ) ) ) {
			return $slug;
		}

		// Like WPRM_Template_Manager::get_template_by_type(): a template that is gone falls back to the default.
		if ( $place['default'] && $place['default'] !== $place['value'] ) {
			$place['value'] = $place['default'];
			$place['fallback'] = true;
			$place['follows'] = isset( self::FOLLOWS[ $place['default'] ] ) ? self::followed_place( $place['default'], $place['kind'], $place['recipeType'] ) : false;
			$by_id[ $id ] = $place;
			array_pop( $seen );
			return self::resolve( $id, $by_id, $seen, $live, $extra );
		}
		return false;
	}

	/**
	 * Check a set of changes the way the Settings page and the front end read them: known places
	 * the site's plan has, and either a follow choice the setting offers or a template of this site
	 * of the type the place shows (a snippet template for top-of-post buttons, a recipe template for
	 * a recipe card, ...). The Settings page lists every template in every dropdown; the editor only
	 * offers and accepts the ones the place can show.
	 *
	 * @since 20.0.0
	 * @param array      $changes       Place id => slug, follow value or "@template".
	 * @param array|null $this_template Template "@template" stands for (null: "@template" is refused).
	 * @return array|WP_Error Setting id => value ("@template" kept), or a validation error.
	 */
	public static function validate_changes( $changes, $this_template = null ) {
		if ( ! is_array( $changes ) ) {
			return new WP_Error( 'wprm_template_places', __( 'The places to change are not valid.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
		}
		$places = array();
		foreach ( self::get() as $place ) {
			$places[ $place['id'] ] = $place;
		}
		$templates = WPRM_Template_Manager::get_templates();
		$settings = array();

		foreach ( $changes as $id => $value ) {
			if ( ! isset( $places[ $id ] ) || ! is_string( $value ) ) {
				return new WP_Error( 'wprm_template_places', __( 'One of the places to change does not exist on this site.', 'wp-recipe-maker' ), array( 'status' => 400, 'place' => $id ) );
			}
			$place = $places[ $id ];
			if ( ! $place['available'] ) {
				return new WP_Error( 'wprm_template_places', __( 'One of the places to change needs another plan.', 'wp-recipe-maker' ), array( 'status' => 403, 'place' => $id ) );
			}
			if ( in_array( $value, $place['options'], true ) ) {
				$settings[ $place['setting'] ] = $value;
				continue;
			}
			if ( WPRM_Template_Publisher::THIS_TEMPLATE === $value ) {
				$template = $this_template;
			} else {
				$template = isset( $templates['modern'][ $value ] ) ? $templates['modern'][ $value ] : false;
			}
			if ( ! $template || ( $template['premium'] && ! WPRM_Template_Blocks::has_plan( 'premium' ) ) ) {
				return new WP_Error( 'wprm_template_places', __( 'One of the templates to use is not available on this site.', 'wp-recipe-maker' ), array( 'status' => 400, 'place' => $id ) );
			}
			$type = isset( $template['type'] ) && $template['type'] ? $template['type'] : 'recipe';
			if ( $type !== $place['templateType'] ) {
				/* translators: %s: name of the place, for example "Top-of-post buttons". */
				return new WP_Error( 'wprm_template_places', sprintf( __( 'This kind of template cannot be used for "%s".', 'wp-recipe-maker' ), $place['label'] ), array( 'status' => 400, 'place' => $id ) );
			}
			$settings[ $place['setting'] ] = $value;
		}
		return $settings;
	}

	/**
	 * Inside atomic(): check that the places a publication changes still hold the values its review
	 * showed. Every changed place needs an expected value.
	 *
	 * @since 20.0.0
	 * @param array $settings Setting id => new value, from validate_changes().
	 * @param mixed $expected Place id => value the review showed (the place's "value").
	 * @return true|WP_Error True or a conflict.
	 */
	public static function check_expected_in_operation( $settings, $expected ) {
		if ( ! $settings ) {
			return true;
		}
		$expected = is_array( $expected ) ? $expected : array();
		$current = self::read_settings_in_operation();
		$by_setting = array();
		foreach ( self::get( $current ) as $place ) {
			$by_setting[ $place['setting'] ] = $place;
		}
		foreach ( $settings as $setting => $value ) {
			if ( ! isset( $by_setting[ $setting ] ) ) {
				// A toggle written with the places (publish_settings() $extra), not a place itself.
				continue;
			}
			$place = $by_setting[ $setting ];
			if ( ! array_key_exists( $place['id'], $expected ) ) {
				return new WP_Error( 'wprm_template_invalid', __( 'Say what each changed place showed in the review.', 'wp-recipe-maker' ), array( 'status' => 400, 'place' => $place['id'] ) );
			}
			if ( $expected[ $place['id'] ] !== $place['value'] ) {
				return new WP_Error( 'wprm_template_places_changed', __( 'Where templates are used was changed somewhere else since the review. Look at the changes again.', 'wp-recipe-maker' ), array( 'status' => 409, 'place' => $place['id'], 'places' => self::get( $current ) ) );
			}
		}
		return true;
	}

	/**
	 * What a set of changes does, for the review: every place whose value or template changes,
	 * with "breaksFollow" when a place that followed another gets its own value.
	 *
	 * @since 20.0.0
	 * @param array      $settings Setting id => value, from validate_changes() ("@template" kept).
	 * @param array|null $base     Settings the changes start from (default: the stored ones).
	 * @return array List of { id, label, recipeType, setting, before, after, breaksFollow } with
	 *               before and after { value, follows, template }.
	 */
	public static function describe_changes( $settings, $base = null ) {
		$base = null === $base ? WPRM_Settings::get_settings_with_defaults() : $base;
		$extra = array( WPRM_Template_Publisher::THIS_TEMPLATE );
		$before = self::get( $base, $extra );
		$after = self::get( array_merge( $base, $settings ), $extra );
		$changes = array();
		foreach ( $before as $index => $place ) {
			$new = $after[ $index ];
			if ( $place['value'] === $new['value'] && $place['template'] === $new['template'] ) {
				continue;
			}
			$changes[] = array(
				'id' => $place['id'],
				'label' => $place['label'],
				'recipeType' => $place['recipeType'],
				'setting' => $place['setting'],
				'shownInSettings' => $place['shownInSettings'],
				'before' => array( 'value' => $place['value'], 'follows' => $place['follows'], 'template' => $place['template'] ),
				'after' => array( 'value' => $new['value'], 'follows' => $new['follows'], 'template' => $new['template'] ),
				'breaksFollow' => false !== $place['follows'] && false === $new['follows'],
				'languages' => (object) self::language_effects( $place['setting'], $place['value'] ),
			);
		}
		return $changes;
	}

	/**
	 * Languages that keep their own choice for a place (WPML string translation of the setting):
	 * the change of the base choice does not reach visitors of those languages.
	 *
	 * @since 20.0.0
	 * @param string $setting Setting id.
	 * @param mixed  $value   Base value before the change.
	 * @return array Language code => { value, template, reached: false }.
	 */
	public static function language_effects( $setting, $value ) {
		$effects = array();
		$templates = WPRM_Template_Manager::get_templates();
		foreach ( self::language_choices( $setting, $value ) as $language => $choice ) {
			$effects[ $language ] = array(
				'value' => $choice,
				'template' => isset( $templates['modern'][ $choice ] ) ? $choice : false,
				'follows' => is_string( $choice ) && isset( self::FOLLOWS[ $choice ] ),
				'reached' => false,
			);
		}
		return $effects;
	}

	/**
	 * The default place changes when a built-in or theme template becomes the site's own version:
	 * every place that shows the original and does not follow another place. Places that follow
	 * one of those keep following, so they switch too.
	 *
	 * @since 20.0.0
	 * @param string $slug     Slug of the original.
	 * @param array  $settings Settings with defaults.
	 * @return array Place id => "@template".
	 */
	public static function default_own_version_changes( $slug, $settings ) {
		$changes = array();
		foreach ( self::get( $settings ) as $place ) {
			if ( ! $place['follows'] && $place['available'] && $slug === $place['template'] ) {
				$changes[ $place['id'] ] = WPRM_Template_Publisher::THIS_TEMPLATE;
			}
		}
		return $changes;
	}

	/**
	 * Inside WPRM_Template_Store::atomic(): write setting changes to the settings option.
	 *
	 * @since 20.0.0
	 * @param array $settings Setting id => value, from validate_changes().
	 * @return array { before, after } values of the changed settings (absent = null).
	 */
	public static function write_in_operation( $settings ) {
		$stored = WPRM_Template_Store::read_option( 'wprm_settings' );
		$stored = is_array( $stored ) ? $stored : array();
		$before = array();
		$after = array();
		foreach ( $settings as $id => $value ) {
			$before[ $id ] = array_key_exists( $id, $stored ) ? $stored[ $id ] : null;
			$after[ $id ] = $value;
			if ( null === $value ) {
				unset( $stored[ $id ] );
			} else {
				$stored[ $id ] = $value;
			}
		}
		if ( $before !== $after ) {
			WPRM_Template_Store::write_option( 'wprm_settings', $stored, 'yes' );
		}
		return array(
			'before' => $before,
			'after' => $after,
		);
	}

	/**
	 * After a write committed: forget cached settings, register the new values of translatable
	 * settings with WPML (as the Settings page does), log the change like Settings does and add
	 * it to Settings > History.
	 *
	 * @since 20.0.0
	 * @param array $change { before, after } from write_in_operation().
	 */
	public static function after_write( $change ) {
		WPRM_Settings::reset_cache();
		WPRM_Template_Manager::reset_cache();
		foreach ( $change['after'] as $id => $value ) {
			$was = array_key_exists( $id, $change['before'] ) ? $change['before'][ $id ] : null;
			if ( is_string( $value ) && $value !== $was && WPRM_Settings::is_translatable( $id ) ) {
				do_action( 'wpml_register_single_string', 'wp-recipe-maker', 'Setting - ' . $id, $value );
			}
		}
		$new = WPRM_Settings::get_settings();
		$old = $new;
		foreach ( $change['before'] as $id => $value ) {
			if ( null === $value ) {
				unset( $old[ $id ] );
			} else {
				$old[ $id ] = $value;
			}
		}
		if ( $change['before'] !== $change['after'] ) {
			WPRM_Settings::log_settings_change( $old, $new, array( 'source' => 'template_editor' ) );
			// The write went past update_option(), so Settings > History did not see it: tell it,
			// so a template chosen here can be found and put back there like any other setting.
			if ( class_exists( 'WPRM_Settings_History' ) ) {
				WPRM_Settings_History::set_context( array(
					'source' => 'screen',
					'label' => __( 'Template Editor', 'wp-recipe-maker' ),
				) );
				WPRM_Settings_History::updated( $old, $new );
				WPRM_Settings_History::clear_context();
			}
			do_action( 'wprm_template_places_updated', $change['before'], $change['after'] );
		}
	}

	/**
	 * Places a change of a template reaches: the places showing it and the places following those.
	 *
	 * @since 20.0.0
	 * @param string     $slug   Template slug.
	 * @param array|null $places Places from get().
	 * @return array Place ids.
	 */
	public static function get_places_showing( $slug, $places = null ) {
		$places = null === $places ? self::get() : $places;
		$ids = array();
		foreach ( $places as $place ) {
			if ( $slug === $place['template'] ) {
				$ids[] = $place['id'];
			}
		}
		return $ids;
	}

	/**
	 * Places whose saved setting names a template, in any language. Places following one of those
	 * places are not listed separately: they show it through the place they follow.
	 *
	 * @since 20.0.0
	 * @param string $slug     Template slug.
	 * @param array  $settings Saved settings.
	 * @return array Place ids, with "@<language>" for a language's own choice.
	 */
	public static function find_references_in_settings( $slug, $settings ) {
		$ids = array();
		foreach ( self::get_kinds() as $kind => $definition ) {
			foreach ( self::RECIPE_TYPES as $recipe_type ) {
				$setting = self::get_setting_id( $kind, $recipe_type );
				if ( ! $setting || ! isset( $settings[ $setting ] ) ) {
					continue;
				}
				if ( $slug === $settings[ $setting ] ) {
					$ids[] = $kind . ':' . $recipe_type;
				}
				foreach ( self::language_choices( $setting, $settings[ $setting ] ) as $language => $value ) {
					if ( $slug === $value ) {
						$ids[] = $kind . ':' . $recipe_type . '@' . $language;
					}
				}
			}
		}
		return $ids;
	}

	/**
	 * Posts that choose their own template in a shortcode or block, so a change that does not show
	 * up there is explained. Read on demand only: a loose search through post content, then
	 * WordPress's own shortcode and block parsing (escaped shortcodes do not count).
	 *
	 * @since 20.0.0
	 * @param int   $limit Most posts to return.
	 * @param array $args  {
	 *     @type string|null $slug        Only posts choosing this template.
	 *     @type bool        $checkAccess Only posts the person may see (false for internal checks).
	 *     @type int         $maxScanned  Most posts to read.
	 * }
	 * @return array { posts: list of { id, title, type, status, templates }, partial: whether there
	 *               may be more than the list shows, scanned: posts read }.
	 */
	public static function get_posts_with_own_template( $limit = 100, $args = array() ) {
		global $wpdb;
		$args = wp_parse_args( $args, array(
			'slug' => null,
			'checkAccess' => true,
			/**
			 * Most posts the search for posts that choose their own template reads. Beyond it the
			 * result is "partial": the editor says the list may be incomplete, and undo keeps a
			 * template it cannot prove unused.
			 *
			 * @since 20.0.0
			 * @param int $max Most posts read.
			 */
			'maxScanned' => intval( apply_filters( 'wprm_template_posts_scan_limit', 3000 ) ),
		) );
		$limit = max( 1, intval( $limit ) );
		$like = '%' . $wpdb->esc_like( $args['slug'] ? $args['slug'] : 'template' ) . '%';
		$batch = max( 1, min( 200, intval( $args['maxScanned'] ) ) );
		$last = PHP_INT_MAX;
		$posts = array();
		$scanned = 0;
		$partial = false;

		while ( true ) {
			$rows = $wpdb->get_results( $wpdb->prepare(
				"SELECT ID, post_title, post_type, post_status, post_content FROM {$wpdb->posts}
				WHERE ID < %d AND post_status IN ( 'publish', 'future', 'draft', 'pending', 'private' )
				AND post_type NOT IN ( 'revision', 'nav_menu_item', %s )
				AND post_content LIKE %s
				ORDER BY ID DESC LIMIT %d",
				$last,
				WPRM_POST_TYPE,
				$like,
				$batch
			) );
			foreach ( $rows as $row ) {
				$scanned++;
				$last = intval( $row->ID );
				if ( $args['checkAccess'] && ! current_user_can( 'edit_post', $row->ID ) && ! current_user_can( 'read_post', $row->ID ) ) {
					continue;
				}
				$templates = self::find_templates_in_content( $row->post_content );
				if ( $args['slug'] ) {
					$templates = array_values( array_intersect( $templates, array( $args['slug'] ) ) );
				}
				if ( ! $templates ) {
					continue;
				}
				if ( count( $posts ) >= $limit ) {
					$partial = true;
					break 2;
				}
				$posts[] = array(
					'id' => intval( $row->ID ),
					'title' => $row->post_title,
					'type' => $row->post_type,
					'status' => $row->post_status,
					'templates' => $templates,
				);
			}
			if ( count( $rows ) < $batch ) {
				break;
			}
			if ( $scanned >= $args['maxScanned'] ) {
				$partial = true;
				break;
			}
		}
		return array(
			'posts' => $posts,
			'partial' => $partial,
			'scanned' => $scanned,
		);
	}

	/**
	 * Saved roundup lists that choose a template: for the whole list (list meta wprm_template) or
	 * for one of its items (the item's template in wprm_items). [wprm-list id="..."] renders those
	 * choices, which are not in any post's content.
	 *
	 * @since 20.0.0
	 * @param string $slug Template slug.
	 * @return array List of { id, title, status, whole: bool, items: int }.
	 */
	public static function get_lists_with_template( $slug ) {
		global $wpdb;
		if ( ! defined( 'WPRM_LIST_POST_TYPE' ) || '' === (string) $slug ) {
			return array();
		}
		$rows = $wpdb->get_results( $wpdb->prepare(
			"SELECT p.ID, p.post_title, p.post_status, m.meta_key, m.meta_value FROM {$wpdb->posts} p
			INNER JOIN {$wpdb->postmeta} m ON m.post_id = p.ID
			WHERE p.post_type = %s AND p.post_status NOT IN ( 'auto-draft' )
			AND ( ( m.meta_key = 'wprm_template' AND m.meta_value = %s ) OR ( m.meta_key = 'wprm_items' AND m.meta_value LIKE %s ) )",
			WPRM_LIST_POST_TYPE,
			$slug,
			'%' . $wpdb->esc_like( $slug ) . '%'
		) );
		$lists = array();
		foreach ( $rows as $row ) {
			$id = intval( $row->ID );
			if ( ! isset( $lists[ $id ] ) ) {
				$lists[ $id ] = array(
					'id' => $id,
					'title' => $row->post_title,
					'status' => $row->post_status,
					'whole' => false,
					'items' => 0,
				);
			}
			if ( 'wprm_template' === $row->meta_key ) {
				$lists[ $id ]['whole'] = true;
				continue;
			}
			$issue = null;
			$items = class_exists( 'WPRM_Meta_Storage' ) ? WPRM_Meta_Storage::read_array( $row->meta_value, 'list_items', $issue, array( 'decode' => false ) ) : maybe_unserialize( $row->meta_value );
			if ( ! is_array( $items ) || ( $issue && isset( $issue['status'] ) && 'unrecoverable' === $issue['status'] ) ) {
				// The items cannot be read, but they mention the template: count it as a choice.
				$lists[ $id ]['items']++;
				continue;
			}
			foreach ( $items as $item ) {
				if ( is_array( $item ) && isset( $item['data']['template'] ) && is_string( $item['data']['template'] ) && WPRM_Template_Manager::slugify( $item['data']['template'] ) === $slug ) {
					$lists[ $id ]['items']++;
				}
			}
		}
		return array_values( array_filter( $lists, function( $list ) {
			return $list['whole'] || $list['items'];
		} ) );
	}

	/**
	 * Posts and saved roundup lists that name a template themselves, for the review and the
	 * Library: they show the template whatever the place settings say. The same lookup runs again
	 * when publishing, so a post that started naming the template since the review gets a fresh
	 * review instead of a change nobody looked at.
	 *
	 * @since 20.0.0
	 * @param string $slug  Template slug.
	 * @param int    $limit Most posts to list; with more, the result is partial.
	 * @return array { posts: list of { id, title, status, editUrl, url }, lists: list of { id, title,
	 *               status, whole, items, editUrl }, partial: the search could not read every post
	 *               or found more than $limit }.
	 */
	public static function get_direct_references( $slug, $limit = 20 ) {
		$slug = (string) $slug;
		if ( '' === $slug ) {
			return array( 'posts' => array(), 'lists' => array(), 'partial' => false );
		}
		$posts = self::get_posts_with_own_template( $limit, array(
			'slug' => $slug,
			'checkAccess' => false,
		) );
		$link = function( $reference, $public ) {
			$reference['title'] = '' !== (string) $reference['title'] ? $reference['title'] : sprintf(
				/* translators: %d: post id. */
				__( 'Untitled (#%d)', 'wp-recipe-maker' ),
				$reference['id']
			);
			$reference['editUrl'] = current_user_can( 'edit_post', $reference['id'] ) ? (string) get_edit_post_link( $reference['id'], 'raw' ) : '';
			if ( $public ) {
				$reference['url'] = 'publish' === $reference['status'] ? (string) get_permalink( $reference['id'] ) : '';
			}
			unset( $reference['templates'], $reference['type'] );
			return $reference;
		};
		return array(
			'posts' => array_map( function( $post ) use ( $link ) {
				return $link( $post, true );
			}, $posts['posts'] ),
			'lists' => array_map( function( $list ) use ( $link ) {
				return $link( $list, false );
			}, self::get_lists_with_template( $slug ) ),
			'partial' => (bool) $posts['partial'],
		);
	}

	/**
	 * What of get_direct_references() decides a review: which posts and lists, and whether the
	 * search was partial. Titles and links are left out, so renaming a post does not count.
	 *
	 * @since 20.0.0
	 * @param array $references From get_direct_references().
	 * @return array Key material.
	 */
	public static function direct_references_key( $references ) {
		return array(
			array_map( 'intval', wp_list_pluck( $references['posts'], 'id' ) ),
			array_map( function( $list ) {
				return array( intval( $list['id'] ), (bool) $list['whole'], intval( $list['items'] ) );
			}, $references['lists'] ),
			(bool) $references['partial'],
		);
	}

	/**
	 * Template slugs a post's content asks for in WP Recipe Maker shortcodes and blocks.
	 *
	 * @since 20.0.0
	 * @param string $content Post content.
	 * @return array Slugs.
	 */
	public static function find_templates_in_content( $content ) {
		$slugs = array_filter( wp_list_pluck( self::find_template_choices( $content ), 'template' ) );
		return array_values( array_unique( $slugs ) );
	}

	/**
	 * Every WP Recipe Maker shortcode and block in a post's content with the template it chooses,
	 * read the way WordPress reads them (get_shortcode_regex(), shortcode_parse_atts(),
	 * parse_blocks()). Escaped shortcodes are text and do not count.
	 *
	 * @since 20.0.0
	 * @param string $content Post content.
	 * @return array List of { name: shortcode tag or block name, template: slug or null, id: the id
	 *               attribute (recipe or list) or null }.
	 */
	public static function find_template_choices( $content ) {
		global $shortcode_tags;
		$choices = array();
		$content = (string) $content;
		// Classic posts store a recipe as fallback HTML with its shortcode options in a comment;
		// the_content turns it back into the shortcode first.
		if ( class_exists( 'WPRM_Fallback_Recipe' ) ) {
			$content = WPRM_Fallback_Recipe::replace_fallback_with_shortcode( $content );
		}
		$slug = function( $value ) {
			$value = is_string( $value ) ? WPRM_Template_Manager::slugify( $value ) : '';
			return '' === $value ? null : $value;
		};

		$tags = array_values( array_filter( array_keys( (array) $shortcode_tags ), function( $tag ) {
			return 0 === strpos( $tag, 'wprm-' );
		} ) );
		if ( $tags && false !== strpos( $content, '[' ) ) {
			$pattern = '/' . get_shortcode_regex( $tags ) . '/';
			$walk = function( $text ) use ( &$walk, &$choices, $pattern, $slug ) {
				if ( ! preg_match_all( $pattern, $text, $matches, PREG_SET_ORDER ) ) {
					return;
				}
				foreach ( $matches as $match ) {
					// [[shortcode]] is printed as text.
					if ( '[' === $match[1] && ']' === $match[6] ) {
						continue;
					}
					$attributes = shortcode_parse_atts( $match[3] );
					$choices[] = array(
						'name' => $match[2],
						'template' => is_array( $attributes ) && isset( $attributes['template'] ) ? $slug( $attributes['template'] ) : null,
						'id' => is_array( $attributes ) && isset( $attributes['id'] ) ? $attributes['id'] : null,
					);
					if ( isset( $match[5] ) && '' !== $match[5] ) {
						$walk( $match[5] );
					}
				}
			};
			$walk( $content );
		}

		if ( function_exists( 'has_blocks' ) && has_blocks( $content ) ) {
			$walk_blocks = function( $blocks ) use ( &$walk_blocks, &$choices, $slug ) {
				foreach ( $blocks as $block ) {
					if ( is_string( $block['blockName'] ) && 0 === strpos( $block['blockName'], 'wp-recipe-maker/' ) ) {
						$choices[] = array(
							'name' => $block['blockName'],
							'template' => isset( $block['attrs']['template'] ) ? $slug( $block['attrs']['template'] ) : null,
							'id' => isset( $block['attrs']['id'] ) ? $block['attrs']['id'] : null,
						);
					}
					if ( ! empty( $block['innerBlocks'] ) ) {
						$walk_blocks( $block['innerBlocks'] );
					}
				}
			};
			$walk_blocks( parse_blocks( $content ) );
		}
		return $choices;
	}
}
