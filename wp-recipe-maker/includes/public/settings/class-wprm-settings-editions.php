<?php
/**
 * Which settings the site's edition includes.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/settings
 */

/**
 * Which settings the site's edition includes (docs/plans/archive/20.0.0-settings-page.md, section 3.6
 * and 6.5). One rule for every write the Settings page makes (save, import, reset, restore
 * and Undo): a setting of a higher edition is not changed and the answer says it was skipped. Its
 * stored value is kept, so a downgrade never loses it.
 *
 * A setting needs the edition named in `required` on itself, its subgroup or its group. On a
 * lower edition the free plugin does not register most paid settings; those are known from the
 * upgrade catalogue (templates/settings/upgrade-catalog.json).
 *
 * The old /setting REST route and the Tools page's settings transfer keep their behaviour.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/settings
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Settings_Editions {

	/**
	 * Editions from low to high.
	 */
	const EDITIONS = array( 'premium', 'pro', 'elite' );

	/**
	 * The edition a structure object asks for, if any.
	 *
	 * @since    20.0.0
	 * @param    array $object Group, subgroup or setting.
	 * @return   string|false
	 */
	public static function required_of( $object ) {
		return is_array( $object ) && isset( $object['required'] ) && in_array( $object['required'], self::EDITIONS, true ) ? $object['required'] : false;
	}

	/**
	 * Setting id => edition it needs, for every setting of a structure that needs one. A setting
	 * inherits the edition of its subgroup and group.
	 *
	 * @since    20.0.0
	 * @param    array $structure Groups, like WPRM_Settings::get_structure() or the catalogue's groups.
	 * @return   array id => premium|pro|elite
	 */
	public static function get_required_map( $structure ) {
		$map = array();

		foreach ( (array) $structure as $group ) {
			if ( ! is_array( $group ) ) {
				continue;
			}
			$group_required = self::required_of( $group );
			$parts = array();

			if ( isset( $group['settings'] ) && is_array( $group['settings'] ) ) {
				$parts[] = array( $group_required, $group['settings'] );
			}
			if ( isset( $group['subGroups'] ) && is_array( $group['subGroups'] ) ) {
				foreach ( $group['subGroups'] as $sub_group ) {
					if ( isset( $sub_group['settings'] ) && is_array( $sub_group['settings'] ) ) {
						$sub_required = self::required_of( $sub_group );
						$parts[] = array( $sub_required ? $sub_required : $group_required, $sub_group['settings'] );
					}
				}
			}

			foreach ( $parts as $part ) {
				list( $inherited, $settings ) = $part;
				foreach ( $settings as $setting ) {
					if ( ! is_array( $setting ) || empty( $setting['id'] ) ) {
						continue;
					}
					$required = self::required_of( $setting );
					$required = $required ? $required : $inherited;
					if ( $required && ! isset( $map[ $setting['id'] ] ) ) {
						$map[ $setting['id'] ] = $required;
					}
				}
			}
		}

		return $map;
	}

	/**
	 * Which editions are active, like wprm_admin.addons on the page.
	 *
	 * @since    20.0.0
	 * @return   array premium|pro|elite => bool
	 */
	public static function get_active() {
		$active = array();
		foreach ( self::EDITIONS as $edition ) {
			$active[ $edition ] = (bool) WPRM_Addons::is_active( $edition );
		}
		return $active;
	}

	/**
	 * Whether an edition requirement is met.
	 *
	 * @since    20.0.0
	 * @param    string|false $required Edition a setting needs.
	 * @param    array        $active   premium|pro|elite => bool.
	 * @return   bool
	 */
	public static function includes( $required, $active ) {
		return ! $required || ! empty( $active[ $required ] );
	}

	/**
	 * The ids of a list that the active editions do not include. Pure, for the unit checks.
	 *
	 * @since    20.0.0
	 * @param    array $ids          Setting ids.
	 * @param    array $required_map id => edition.
	 * @param    array $active       premium|pro|elite => bool.
	 * @return   array Ids not included.
	 */
	public static function excluded( $ids, $required_map, $active ) {
		$excluded = array();
		foreach ( (array) $ids as $id ) {
			$required = isset( $required_map[ $id ] ) ? $required_map[ $id ] : false;
			if ( ! self::includes( $required, $active ) ) {
				$excluded[] = $id;
			}
		}
		return $excluded;
	}

	/**
	 * Setting id => edition, for this site: the registered structure and, for settings this site
	 * does not register, the upgrade catalogue. A setting that can only become active through a
	 * setting this edition does not include is part of that edition too (apply_gates()).
	 *
	 * @since    20.0.0
	 * @param    array|null $values Settings with defaults, to tell which conditions are met. Defaults to the current settings.
	 * @return   array
	 */
	public static function get_site_required_map( $values = null ) {
		$structure = WPRM_Settings::get_structure();
		$catalog = array();

		if ( class_exists( 'WPRM_Settings_Page' ) ) {
			// Only the editions: no translation, nothing the write path does not use.
			$catalog = self::get_required_map( WPRM_Settings_Page::get_catalog( false ) );
		}

		$map = self::merge_catalog( self::get_required_map( $structure ), self::get_ids( $structure ), $catalog );
		$values = is_array( $values ) ? $values : WPRM_Settings::get_settings_with_defaults();

		return self::apply_gates( $map, $structure, $values, self::get_active() );
	}

	/**
	 * Settings that wait for a setting the active editions do not include are part of that
	 * edition (round 3): on Free, User Ratings is Premium, so everything that only does something
	 * with User Ratings on is Premium as well. It is not changed by the Settings page, and its
	 * stored value is kept. A setting whose conditions are met right now is not affected, and the
	 * template mode (which only decides where a setting shows) never locks. Follows chains: a
	 * setting waiting for a setting that is itself locked this way is locked too. Pure, for the
	 * unit checks.
	 *
	 * @since    20.0.0
	 * @param    array $map       id => edition, from the structure and catalogue.
	 * @param    array $structure Groups, with their dependencies.
	 * @param    array $values    Settings with defaults.
	 * @param    array $active    premium|pro|elite => bool.
	 * @return   array id => edition, with the locked settings added.
	 */
	public static function apply_gates( $map, $structure, $values, $active ) {
		$gates = self::get_gates( $structure );
		$result = $map;

		foreach ( $gates as $id => $dependencies ) {
			if ( ! self::includes( isset( $map[ $id ] ) ? $map[ $id ] : false, $active ) ) {
				continue;
			}
			$lock = self::gate_lock( $dependencies, $gates, $map, $values, $active, array( $id => true ) );
			if ( $lock ) {
				$result[ $id ] = $lock;
			}
		}

		return $result;
	}

	/**
	 * The edition that keeps one of these conditions from ever being met, if any.
	 *
	 * @since    20.0.0
	 * @param    array $dependencies Conditions of a setting.
	 * @param    array $gates        id => conditions, for every setting.
	 * @param    array $map          id => edition.
	 * @param    array $values       Settings with defaults.
	 * @param    array $active       Active editions.
	 * @param    array $seen         Ids already followed.
	 * @return   string|false
	 */
	private static function gate_lock( $dependencies, $gates, $map, $values, $active, $seen ) {
		foreach ( $dependencies as $dependency ) {
			if ( ! is_array( $dependency ) || empty( $dependency['id'] ) ) {
				continue;
			}
			$id = $dependency['id'];
			if ( 'recipe_template_mode' === $id || isset( $seen[ $id ] ) || self::condition_met( $dependency, $values ) ) {
				continue;
			}

			$required = isset( $map[ $id ] ) ? $map[ $id ] : false;
			if ( ! self::includes( $required, $active ) ) {
				return $required;
			}
			if ( isset( $gates[ $id ] ) ) {
				$seen[ $id ] = true;
				$lock = self::gate_lock( $gates[ $id ], $gates, $map, $values, $active, $seen );
				if ( $lock ) {
					return $lock;
				}
			}
		}
		return false;
	}

	/**
	 * Whether one condition is met, compared as the Settings page does (dependencies.js,
	 * conditionMet()): loosely, and a setting without a value only equals null.
	 *
	 * @since    20.0.0
	 * @param    array $dependency { id, value, type }.
	 * @param    array $values     Settings with defaults.
	 * @return   bool
	 */
	public static function condition_met( $dependency, $values ) {
		$expected = isset( $dependency['value'] ) ? $dependency['value'] : null;
		if ( array_key_exists( $dependency['id'], $values ) ) {
			$equal = $values[ $dependency['id'] ] == $expected; // phpcs:ignore Universal.Operators.StrictComparisons.LooseEqual -- loose, as the page compares.
		} else {
			$equal = null === $expected;
		}
		return isset( $dependency['type'] ) && 'inverse' === $dependency['type'] ? ! $equal : $equal;
	}

	/**
	 * Setting id => all its conditions (its group's, its subgroup's and its own), for every
	 * setting of a structure.
	 *
	 * @since    20.0.0
	 * @param    array $structure Groups.
	 * @return   array id => [ { id, value, type } ]
	 */
	public static function get_gates( $structure ) {
		$normalize = function( $dependency ) {
			if ( ! is_array( $dependency ) || ! $dependency ) {
				return array();
			}
			return isset( $dependency['id'] ) ? array( $dependency ) : array_values( $dependency );
		};
		$gates = array();

		foreach ( (array) $structure as $group ) {
			if ( ! is_array( $group ) ) {
				continue;
			}
			$group_dependencies = $normalize( isset( $group['dependency'] ) ? $group['dependency'] : array() );
			$parts = array( array( $group_dependencies, isset( $group['settings'] ) ? $group['settings'] : array() ) );
			if ( isset( $group['subGroups'] ) && is_array( $group['subGroups'] ) ) {
				foreach ( $group['subGroups'] as $sub_group ) {
					if ( is_array( $sub_group ) && isset( $sub_group['settings'] ) ) {
						$parts[] = array( array_merge( $group_dependencies, $normalize( isset( $sub_group['dependency'] ) ? $sub_group['dependency'] : array() ) ), $sub_group['settings'] );
					}
				}
			}
			foreach ( $parts as $part ) {
				foreach ( (array) $part[1] as $setting ) {
					if ( is_array( $setting ) && ! empty( $setting['id'] ) && ! isset( $gates[ $setting['id'] ] ) ) {
						$gates[ $setting['id'] ] = array_merge( $part[0], $normalize( isset( $setting['dependency'] ) ? $setting['dependency'] : array() ) );
					}
				}
			}
		}

		return $gates;
	}

	/**
	 * Add the catalogue's editions for settings the site does not register. A setting the running
	 * plugins register decides for itself: registered without an edition, it is always
	 * changeable, whatever the catalogue says about the same id. Pure, for the unit checks.
	 *
	 * @since    20.0.0
	 * @param    array $map         id => edition, from the registered structure.
	 * @param    array $registered  id => true, every registered setting.
	 * @param    array $catalog_map id => edition, from the catalogue.
	 * @return   array id => edition
	 */
	public static function merge_catalog( $map, $registered, $catalog_map ) {
		foreach ( (array) $catalog_map as $id => $required ) {
			if ( ! isset( $registered[ $id ] ) && ! isset( $map[ $id ] ) ) {
				$map[ $id ] = $required;
			}
		}
		return $map;
	}

	/**
	 * Every setting id of a structure.
	 *
	 * @since    20.0.0
	 * @param    array $structure Groups.
	 * @return   array id => true
	 */
	public static function get_ids( $structure ) {
		$ids = array();

		foreach ( (array) $structure as $group ) {
			if ( ! is_array( $group ) ) {
				continue;
			}
			$lists = array( isset( $group['settings'] ) ? $group['settings'] : array() );
			if ( isset( $group['subGroups'] ) && is_array( $group['subGroups'] ) ) {
				foreach ( $group['subGroups'] as $sub_group ) {
					$lists[] = is_array( $sub_group ) && isset( $sub_group['settings'] ) ? $sub_group['settings'] : array();
				}
			}
			foreach ( $lists as $settings ) {
				foreach ( (array) $settings as $setting ) {
					if ( is_array( $setting ) && ! empty( $setting['id'] ) ) {
						$ids[ $setting['id'] ] = true;
					}
				}
			}
		}

		return $ids;
	}

	/**
	 * Whether this site's edition includes a setting.
	 *
	 * @since    20.0.0
	 * @param    string     $id  Setting id.
	 * @param    array|null $map From get_site_required_map(), to reuse it.
	 * @return   bool
	 */
	public static function site_includes( $id, $map = null ) {
		$map = null === $map ? self::get_site_required_map() : $map;
		return self::includes( isset( $map[ $id ] ) ? $map[ $id ] : false, self::get_active() );
	}
}
