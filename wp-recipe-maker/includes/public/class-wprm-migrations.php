<?php
/**
 * Responsible for handling migrations when updating the plugin.
 *
 * @link       https://bootstrapped.ventures
 * @since      1.7.1
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Responsible for handling migrations when updating the plugin.
 *
 * @since      1.7.1
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Migrations {

	/**
	 *  Notices to show after migrating.
	 *
	 * @since    1.10.0
	 * @access   private
	 * @var      array $notices Notices to show.
	 */
	private static $notices = array();

	/**
	 * Array containing the specific migrations that have been performed.
	 *
	 * @since    2.2.0
	 * @access   private
	 * @var      array $links Array containing the specific migrations that have been performed.
	 */
	private static $specific_migrations = array();

	/**
	 * Register actions and filters.
	 *
	 * @since    1.7.1
	 */
	public static function init() {
		add_action( 'admin_init', array( __CLASS__, 'check_if_migration_needed' ) );
		add_action( 'admin_notices', array( __CLASS__, 'migration_notices' ) );
	}

	/**
	 * Add the import submenu to the WPRM menu.
	 *
	 * @since    1.7.1
	 */
	public static function check_if_migration_needed() {
		$migrated_to_version = get_option( 'wprm_migrated_to_version', '0.0.0' );

		// The default for loading the fonts of built-in templates is decided once per site.
		$decide_template_fonts = ! WPRM_Template_Fonts::get_default_decision();
		// A site that is still undecided now was not activated empty (WPRM_Onboarding::activated()):
		// an update, a restored database, or a plugin switched on without its activation hook. It is
		// recorded as an existing site before this request writes anything.
		if ( ! WPRM_Onboarding::get_site_decision() ) {
			WPRM_Onboarding::decide_site( false );
		}
		$is_new_install = false;

		if ( version_compare( $migrated_to_version, '1.10.0' ) < 0 ) {
			require_once( WPRM_DIR . 'includes/admin/migrations/wprm-1-10-0-wpurp.php' );
		}

		if ( '0.0.0' === $migrated_to_version ) {
			// Checked before anything below stores options.
			$is_new_install = self::is_new_install();

			self::$notices = array();
			self::set_migrated_to( 'ratings_db' );
			self::set_migrated_to( 'ratings_db_post_id' );
		} else {
			// Only do these migrations when coming from an older version.
			if ( version_compare( $migrated_to_version, '1.7.1' ) < 0 ) {
				require_once( WPRM_DIR . 'includes/admin/migrations/wprm-1-7-1-ingredient-ids.php' );
			}
			if ( version_compare( $migrated_to_version, '1.19.0' ) < 0 ) {
				require_once( WPRM_DIR . 'includes/admin/migrations/wprm-1-19-0-nutrition-label.php' );
			}
			if ( version_compare( $migrated_to_version, '1.23.0' ) < 0 ) {
				require_once( WPRM_DIR . 'includes/admin/migrations/wprm-1-23-0-categories.php' );
			}
			if ( version_compare( $migrated_to_version, '1.25.0' ) < 0 ) {
				require_once( WPRM_DIR . 'includes/admin/migrations/wprm-1-25-0-metadata.php' );
			}
			if ( version_compare( $migrated_to_version, '1.27.0' ) < 0 ) {
				require_once( WPRM_DIR . 'includes/admin/migrations/wprm-1-27-0-facebook.php' );
			}
			if ( version_compare( $migrated_to_version, '3.0.0' ) < 0 ) {
				require_once( WPRM_DIR . 'includes/admin/migrations/wprm-3-0-0-labels.php' );
			}
			if ( version_compare( $migrated_to_version, '3.0.3' ) < 0 ) {
				require_once( WPRM_DIR . 'includes/admin/migrations/wprm-3-0-3-license.php' );
			}
			if ( version_compare( $migrated_to_version, '3.2.0' ) < 0 ) {
				require_once( WPRM_DIR . 'includes/admin/migrations/wprm-3-2-0-clean-template.php' );
			}
			if ( version_compare( $migrated_to_version, '4.0.0' ) < 0 ) {
				require_once( WPRM_DIR . 'includes/admin/migrations/wprm-4-0-0-template-mode.php' );
			}
			if ( version_compare( $migrated_to_version, '4.0.4' ) < 0 ) {
				require_once( WPRM_DIR . 'includes/admin/migrations/wprm-4-0-4-cutout-template.php' );
			}
			if ( version_compare( $migrated_to_version, '4.2.0' ) < 0 ) {
				require_once( WPRM_DIR . 'includes/admin/migrations/wprm-4-2-0-comment-stars.php' );
			}
			if ( version_compare( $migrated_to_version, '5.2.1' ) < 0 ) {
				require_once( WPRM_DIR . 'includes/admin/migrations/wprm-5-2-1-type-templates.php' );
			}
			if ( version_compare( $migrated_to_version, '5.3.0' ) < 0 ) {
				require_once( WPRM_DIR . 'includes/admin/migrations/wprm-5-3-0-nutrition-daily-values.php' );
			}
			if ( version_compare( $migrated_to_version, '5.8.0' ) < 0 ) {
				require_once( WPRM_DIR . 'includes/admin/migrations/wprm-5-8-0-snippet-templates.php' );
			}
			if ( version_compare( $migrated_to_version, '5.11.0' ) < 0 ) {
				require_once( WPRM_DIR . 'includes/admin/migrations/wprm-5-11-0-roundup-templates.php' );
			}
			if ( version_compare( $migrated_to_version, '6.8.0' ) < 0 ) {
				require_once( WPRM_DIR . 'includes/admin/migrations/wprm-6-8-0-nutrition-style.php' );
			}
			if ( version_compare( $migrated_to_version, '7.3.0' ) < 0 ) {
				require_once( WPRM_DIR . 'includes/admin/migrations/wprm-7-3-0-cls-settings.php' );
			}
			if ( version_compare( $migrated_to_version, '7.6.0' ) < 0 ) {
				require_once( WPRM_DIR . 'includes/admin/migrations/wprm-7-6-0-nofollow-settings.php' );
			}
			if ( version_compare( $migrated_to_version, '8.0.0' ) < 0 ) {
				require_once( WPRM_DIR . 'includes/admin/migrations/wprm-8-0-0-collection-layout.php' );
			}
			if ( version_compare( $migrated_to_version, '8.10.0' ) < 0 ) {
				require_once( WPRM_DIR . 'includes/admin/migrations/wprm-8-10-0-temperature-settings.php' );
			}
			if ( version_compare( $migrated_to_version, '9.0.0' ) < 0 ) {
				require_once( WPRM_DIR . 'includes/admin/migrations/wprm-9-0-0-shopping-list-shortcut.php' );
			}
			if ( version_compare( $migrated_to_version, '9.2.0' ) < 0 ) {
				require_once( WPRM_DIR . 'includes/admin/migrations/wprm-9-2-0-collection-add-layout.php' );
				require_once( WPRM_DIR . 'includes/admin/migrations/wprm-9-2-0-user-ratings-mode.php' );
			}
			if ( version_compare( $migrated_to_version, '9.3.1' ) < 0 ) {
				require_once( WPRM_DIR . 'includes/admin/migrations/wprm-9-3-1-user-ratings-thank-you.php' );
			}
			if ( version_compare( $migrated_to_version, '9.4.0' ) < 0 ) {
				require_once( WPRM_DIR . 'includes/admin/migrations/wprm-9-4-0-user-ratings-thank-you-title.php' );
			}
			if ( version_compare( $migrated_to_version, '9.4.2' ) < 0 ) {
				require_once( WPRM_DIR . 'includes/admin/migrations/wprm-9-4-2-user-ratings-submit-button.php' );
			}
			if ( version_compare( $migrated_to_version, '9.6.0' ) < 0 ) {
				require_once( WPRM_DIR . 'includes/admin/migrations/wprm-9-6-0-collection-structure-layout.php' );
			}
			if ( version_compare( $migrated_to_version, '10.9.0' ) < 0 ) {
				require_once( WPRM_DIR . 'includes/admin/migrations/wprm-10-9-0-remove-dailygrub.php' );
			}

			// Specific migrations.
			if ( ! self::is_migrated_to( 'ratings_db' ) ) {
				$notice = 'A migration for your recipe ratings is required for them to display.<br/>';
				$notice .= '<a href="' . esc_url( admin_url( 'admin.php?page=wprm_finding_ratings' ) ) . '" target="_blank">Click here to migrate your ratings now</a>.';

				self::$notices[] = $notice;
			}
			if ( ! self::is_migrated_to( 'ratings_db_post_id' ) ) {
				$notice = 'A performance update for your comment ratings is required.<br/>';
				$notice .= '<a href="' . esc_url( admin_url( 'admin.php?page=wprm_finding_ratings' ) ) . '" target="_blank">Click here to update your comment ratings now</a>. Run twice to clear the cache!';

				self::$notices[] = $notice;
			}
		}

		// By its own marker, not the version, and for every site: it runs once, also if the first
		// try could not save or the version option was lost. A new install has two equal defaults,
		// so there it only sets the marker. Until then the border keeps the background colour
		// (WPRM_Assets::get_custom_css()).
		if ( ! self::is_migrated_to( 'tooltip_dropdown_border_color' ) ) {
			require_once( WPRM_DIR . 'includes/admin/migrations/wprm-20-0-0-tooltip-dropdown-border.php' );
		}

		// On for a new install, off for every existing site. Until it is stored, the fonts
		// stay off (and this runs again).
		if ( $decide_template_fonts ) {
			WPRM_Template_Fonts::decide_default( $is_new_install );
		}

		// The Settings page's "New since your last visit" counts from the version a new install
		// started on. Stored once, and only when every doubt says this site is new.
		if ( $is_new_install ) {
			WPRM_Settings_Page::store_first_version();
		}

		// From where "new since your last visit" counts on the Manage page for a user who
		// never opened a table: what the site has when it gets this version. Decided once.
		WPRM_Manage_Seen::decide_baseline( '0.0.0' !== $migrated_to_version );

		update_option( 'wprm_migrated_to_version', WPRM_VERSION );
	}

	/**
	 * Whether this site has never had WP Recipe Maker before. Only used for choices a new
	 * site gets that an existing site must never get from an update, so every doubt counts
	 * as an existing site.
	 *
	 * A missing wprm_migrated_to_version alone is no proof: it is also missing after a
	 * partial database restore or a migration that never ran. So the site must also have
	 * none of what any earlier WP Recipe Maker leaves behind: no recipe in any status
	 * (trash and auto-drafts included), and no stored settings, specific migrations or
	 * database templates. The recipe taxonomies are no evidence: activation creates their
	 * default terms on new sites too.
	 *
	 * @since    20.0.0
	 * @return   bool
	 */
	public static function is_new_install() {
		global $wpdb;

		if ( false !== get_option( 'wprm_migrated_to_version', false ) ) {
			return false;
		}

		foreach ( array( 'wprm_settings', 'wprm_specific_migrations', 'wprm_templates' ) as $option ) {
			if ( null !== get_option( $option, null ) ) {
				return false;
			}
		}

		$recipe = $wpdb->get_var( $wpdb->prepare( "SELECT ID FROM {$wpdb->posts} WHERE post_type = %s LIMIT 1", WPRM_POST_TYPE ) );

		// A failed query is no proof either.
		return null === $recipe && '' === $wpdb->last_error;
	}

	/**
	 * Show any migration notices that might have been set.
	 *
	 * @since    1.10.0
	 */
	public static function migration_notices() {
		foreach ( self::$notices as $notice ) {
			echo '<div class="notice notice-warning is-dismissible">';
			echo '<p><strong>WP Recipe Maker</strong><br/>';
			echo wp_kses_post( $notice );
			echo '</p>';
			echo '</div>';
		}
	}

	/**
	 * Get all specific migrations.
	 *
	 * @since    2.2.0
	 */
	public static function get_specific_migrations() {
		if ( ! is_array( isset( self::$specific_migrations ) ) ) {
			self::$specific_migrations = get_option( 'wprm_specific_migrations', array() );
		}

		return self::$specific_migrations;
	}

	/**
	 * Check if a specific migration has been performed.
	 *
	 * @since    2.2.0
	 * @param    mixed $migration Name of the migration to check.
	 */
	public static function is_migrated_to( $migration ) {
		$migrations = self::get_specific_migrations();
		return isset( $migrations[ $migration ] ) && $migrations[ $migration ];
	}

	/**
	 * Set a specific migration as performed.
	 *
	 * @since    2.2.0
	 * @param    mixed $migration Name of the migration.
	 */
	public static function set_migrated_to( $migration ) {
		$migrations = self::get_specific_migrations();
		$migrations[ $migration ] = true;
		self::$specific_migrations = $migrations;
		update_option( 'wprm_specific_migrations', $migrations, false );
	}
}

WPRM_Migrations::init();
