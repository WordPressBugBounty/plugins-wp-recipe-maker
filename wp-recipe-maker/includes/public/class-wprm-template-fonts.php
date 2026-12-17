<?php
/**
 * Responsible for the recipe template fonts.
 *
 * @link       https://bootstrapped.ventures
 * @since      10.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Responsible for the recipe template fonts.
 *
 * @since      10.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Template_Fonts {
	/**
	 * Fonts that have already been loaded.
	 *
	 * @since    10.0.0
	 * @access   private
	 * @var      array    $loaded_fonts    Array containing all fonts that have been loaded.
	 */
	private static $loaded_fonts = array();

	/**
	 * Setting for loading the fonts of file templates. The plugin's default is on: a new
	 * install has it on, and resetting the settings turns it on. Only a site that had
	 * WP Recipe Maker before starts with it off. A stored boolean wins, anything else stored
	 * is off, and without a stored value the site's default applies, see
	 * builtin_fonts_enabled().
	 *
	 * @since    20.0.0
	 */
	const SETTING = 'template_builtin_fonts';

	/**
	 * Option holding the site's default for the setting, decided once by decide_default()
	 * and turned on when the site's settings are reset (settings_were_reset()). Kept out of
	 * wprm_settings so saving or importing settings cannot change it. The name
	 * must not start with wprm_template_: a saved template is stored in the option
	 * wprm_template_ followed by its slug.
	 *
	 * @since    20.0.0
	 */
	const DEFAULT_OPTION = 'wprm_builtin_fonts_default';

	/**
	 * Admin screens that show the fonts notice, and the location their notices list
	 * (assets/js/admin-manage/Notices.js). WordPress notices are hidden on these screens.
	 *
	 * @since    20.0.0
	 */
	const NOTICE_SCREENS = array(
		'toplevel_page_wprecipemaker' => 'wprm_dashboard',
		'wp-recipe-maker_page_wprm_manage' => 'wprm_manage',
		'wp-recipe-maker_page_wprm_settings' => 'wprm_settings',
	);

	/**
	 * ID of the fonts notice. On multisite its dismissal is stored per site, see per_site_notice_ids().
	 *
	 * @since    20.0.0
	 */
	const NOTICE_ID = 'template_fonts_not_loading';

	/**
	 * Bundled fonts used by each template stylesheet, for this request.
	 *
	 * @since    20.0.0
	 * @access   private
	 * @var      array    $file_fonts    Template location and slug => font keys.
	 */
	private static $file_fonts = array();

	/**
	 * Family name of each bundled font.
	 *
	 * @since    20.0.0
	 * @access   private
	 * @var      array|null    $families    Font key => family name.
	 */
	private static $families = null;

	/**
	 * Register actions and filters.
	 *
	 * @since    10.0.0
	 */
	public static function init() {
		add_action( 'admin_head', array( __CLASS__, 'template_editor_fonts' ) );

		add_filter( 'wprm_settings', array( __CLASS__, 'normalize_setting' ) );
		add_filter( 'wprm_settings_structure', array( __CLASS__, 'set_setting_default' ) );
		add_filter( 'wprm_settings_reset_defaults', array( __CLASS__, 'reset_defaults' ) );
		add_action( 'wprm_settings_reset', array( __CLASS__, 'settings_were_reset' ) );

		add_action( 'admin_init', array( __CLASS__, 'check_for_enable' ) );
		add_filter( 'wprm_admin_notices', array( __CLASS__, 'fonts_notice' ) );
		add_filter( 'wprm_dismissible_notice_ids', array( __CLASS__, 'dismissible_notice_ids' ) );
		add_filter( 'wprm_per_site_notice_ids', array( __CLASS__, 'per_site_notice_ids' ) );
	}

	/**
	 * Turn on the fonts of built-in templates from the notice's action.
	 *
	 * @since    20.0.0
	 */
	public static function check_for_enable() {
		if ( ! isset( $_GET['wprm_template_fonts'], $_GET['_wpnonce'] ) || 'enable' !== $_GET['wprm_template_fonts'] || ! is_string( $_GET['_wpnonce'] ) ) {
			return;
		}

		if ( ! current_user_can( 'manage_options' ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_GET['_wpnonce'] ) ), 'wprm_template_fonts_enable' ) ) {
			wp_die( esc_html__( 'You are not allowed to change this setting.', 'wp-recipe-maker' ), '', array( 'response' => 403 ) );
		}

		WPRM_Settings::update_settings( array(
			self::SETTING => true,
		), array(
			'log_change' => true,
		) );

		// Not saved (another save held the settings too long, or a database error): say so.
		$result = WPRM_Settings::get_last_update_error() ? 'failed' : 'enabled';

		if ( wp_safe_redirect( add_query_arg( 'wprm_template_fonts', $result, remove_query_arg( array( 'wprm_template_fonts', '_wpnonce' ) ) ) ) ) {
			exit;
		}
	}

	/**
	 * A stored value that is not boolean true counts as off. Settings sanitising stores
	 * toggles as booleans, so anything else came from elsewhere (an old import, a copied
	 * database, code writing the option directly) and is no choice by the site owner.
	 * Normalising it here makes the settings screen and the REST API show what the
	 * renderer does, and a settings object read and saved again keeps it off.
	 *
	 * @since    20.0.0
	 * @param    array $settings Stored settings.
	 * @return   array
	 */
	public static function normalize_setting( $settings ) {
		if ( is_array( $settings ) && array_key_exists( self::SETTING, $settings ) && true !== $settings[ self::SETTING ] ) {
			$settings[ self::SETTING ] = false;
		}

		return $settings;
	}

	/**
	 * Sanitise the setting when it is saved: only boolean true turns it on.
	 *
	 * @since    20.0.0
	 * @param    mixed $value Value to save.
	 * @return   bool
	 */
	public static function sanitize_setting( $value ) {
		return true === $value;
	}

	/**
	 * Let the fonts notice be dismissed through the REST API, where no screen is known.
	 *
	 * @since    20.0.0
	 * @param    array $ids Dismissible notice IDs.
	 * @return   array
	 */
	public static function dismissible_notice_ids( $ids ) {
		if ( current_user_can( 'manage_options' ) ) {
			$ids[] = self::NOTICE_ID;
		}

		return $ids;
	}

	/**
	 * The notice is about the current site's templates and setting: on multisite, store its
	 * dismissal for the current site only (see WPRM_Notices::get_site_meta_key()).
	 *
	 * @since    20.0.0
	 * @param    array $ids Notice IDs dismissed per site.
	 * @return   array
	 */
	public static function per_site_notice_ids( $ids ) {
		$ids[] = self::NOTICE_ID;

		return $ids;
	}

	/**
	 * Default recipe templates with bundled fonts that are not loading: the template a food,
	 * how-to or other recipe is shown with when nothing else is chosen for it. How-to and
	 * other only count once the site has such recipes. In legacy mode that is a legacy
	 * template, which uses no bundled fonts.
	 *
	 * Only these: a template picked elsewhere (for print, snippets, roundups, archives,
	 * collections, or in one recipe or shortcode) is not looked at. Whether such a choice is
	 * rendered depends on other settings, and print, PDF, archive, AMP, feed, collections
	 * and Favorites show the recipe template unless another one is picked for them.
	 *
	 * @since    20.0.0
	 * @return   array With 'file' (the setting would load them) and 'database' (their font list lacks them) lists.
	 */
	public static function get_affected_templates() {
		$affected = array( 'file' => array(), 'database' => array() );
		$builtin_enabled = self::builtin_fonts_enabled();
		$checked = array();

		foreach ( array( 'food', 'howto', 'other' ) as $recipe_type ) {
			// A dependency means the site has no recipes of this type.
			if ( 'food' !== $recipe_type && WPRM_Settings::get_recipe_type_template_dependency( $recipe_type ) ) {
				continue;
			}

			$template = WPRM_Template_Manager::get_template_by_type( 'single', $recipe_type );

			if ( ! is_array( $template ) || ! isset( $template['mode'], $template['slug'], $template['location'] ) || 'modern' !== $template['mode'] ) {
				continue;
			}

			// The same template can be the default for several recipe types.
			if ( isset( $checked[ $template['slug'] ] ) ) {
				continue;
			}
			$checked[ $template['slug'] ] = true;

			$is_file = self::is_file_template( $template );

			// A built-in template loads every font it uses while the setting is on: nothing to read.
			if ( $is_file && $builtin_enabled ) {
				continue;
			}

			// Theme templates load no bundled fonts and are left out.
			if ( ! $is_file && 'database' !== $template['location'] ) {
				continue;
			}

			$missing = self::get_missing_fonts( $template );
			if ( $missing ) {
				$affected[ $is_file ? 'file' : 'database' ][] = array(
					'slug' => $template['slug'],
					'name' => $template['name'],
					'fonts' => $missing,
				);
			}
		}

		return $affected;
	}

	/**
	 * Tell administrators when a default recipe template has fonts that are not loading.
	 *
	 * @since    20.0.0
	 * @param    array $notices Existing notices.
	 * @return   array
	 */
	public static function fonts_notice( $notices ) {
		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : false;

		if ( ! $screen || ! isset( self::NOTICE_SCREENS[ $screen->id ] ) || ! current_user_can( 'manage_options' ) ) {
			return $notices;
		}

		$location = array( self::NOTICE_SCREENS[ $screen->id ] );

		// Just turned on from the notice.
		if ( isset( $_GET['wprm_template_fonts'] ) && 'enabled' === $_GET['wprm_template_fonts'] && self::builtin_fonts_enabled() ) {
			$notices[] = array(
				'title' => __( 'Recipe template fonts', 'wp-recipe-maker' ),
				'text' => '<p>' . esc_html__( 'Built-in templates now load their fonts.', 'wp-recipe-maker' ) . '</p>',
				'status' => 'success',
				'dismissable' => false,
				'capability' => 'manage_options',
				'location' => $location,
			);
		}

		// The action did not save.
		if ( isset( $_GET['wprm_template_fonts'] ) && 'failed' === $_GET['wprm_template_fonts'] && ! self::builtin_fonts_enabled() ) {
			$notices[] = array(
				'title' => __( 'Recipe template fonts', 'wp-recipe-maker' ),
				'text' => '<p>' . esc_html__( 'The fonts setting could not be saved, so the fonts are still not loading. Please try again.', 'wp-recipe-maker' ) . '</p>',
				'status' => 'error',
				'dismissable' => false,
				'capability' => 'manage_options',
				'location' => $location,
			);
		}

		if ( WPRM_Notices::is_dismissed( self::NOTICE_ID ) ) {
			return $notices;
		}

		$affected = self::get_affected_templates();

		if ( ! $affected['file'] && ! $affected['database'] ) {
			return $notices;
		}

		$text = '';
		$summary = '';
		$actions = array();

		// WP Recipe Maker cannot know whether the site loads a font some other way, so every
		// sentence only says what WP Recipe Maker does.
		if ( $affected['file'] ) {
			$all_fonts = array();
			foreach ( $affected['file'] as $template ) {
				$all_fonts = array_merge( $all_fonts, $template['fonts'] );
				$text .= '<p>' . esc_html( sprintf(
					/* translators: 1: template name, 2: list of font names. */
					_n( 'The %1$s template is designed with the %2$s font.', 'The %1$s template is designed with the %2$s fonts.', count( $template['fonts'] ), 'wp-recipe-maker' ),
					$template['name'],
					self::get_font_names( $template['fonts'] )
				) ) . '</p>';
			}
			$font_count = count( array_unique( $all_fonts ) );
			// Keep the names and the effect of the choice visible before opening the full explanation.
			if ( ! $affected['database'] ) {
				$summary = $text . '<p>' . esc_html( _n( 'Loading the font can change how your recipes look.', 'Loading the fonts can change how your recipes look.', $font_count, 'wp-recipe-maker' ) ) . '</p>';
			}

			$text .= '<p>' . esc_html( _n(
				'WP Recipe Maker is not loading this font for your visitors. Older versions never loaded it because of a bug. Loading it is now a setting, and it is off on this site, so your recipes keep the look they have today. Unless your site already loads this font another way (through your theme, for example), visitors see a default font instead.',
				'WP Recipe Maker is not loading these fonts for your visitors. Older versions never loaded them because of a bug. Loading them is now a setting, and it is off on this site, so your recipes keep the look they have today. Unless your site already loads these fonts another way (through your theme, for example), visitors see a default font instead.',
				$font_count,
				'wp-recipe-maker'
			) ) . '</p>';

			// Not wp_nonce_url(): that escapes the URL for HTML, and the notice component puts it in an href itself.
			$enable_url = add_query_arg( array(
				'wprm_template_fonts' => 'enable',
				'_wpnonce' => wp_create_nonce( 'wprm_template_fonts_enable' ),
			) );
			$settings_url = WPRM_Settings_Page::get_url( self::SETTING );

			$actions[] = array(
				'label' => _n( 'Load the font', 'Load the fonts', $font_count, 'wp-recipe-maker' ),
				'url' => esc_url_raw( $enable_url ),
				'primary' => true,
			);
			$text .= '<p>' . sprintf(
				/* translators: %s: link to the setting. */
				esc_html( _n(
					'Loading the font can change how your recipes look. You can turn this on or off at any time under %s.',
					'Loading the fonts can change how your recipes look. You can turn this on or off at any time under %s.',
					$font_count,
					'wp-recipe-maker'
				) ),
				'<a href="' . esc_url( $settings_url ) . '">' . esc_html__( 'WP Recipe Maker > Settings > Recipe Template', 'wp-recipe-maker' ) . '</a>'
			) . '</p>';
		}

		foreach ( $affected['database'] as $template ) {
			$editor_url = admin_url( 'admin.php?page=wprm_template_editor#/editor/' . rawurlencode( $template['slug'] ) . '/template' );

			$text .= '<p>' . esc_html( sprintf(
				/* translators: 1: template name, 2: list of font names. */
				_n(
					'Your template "%1$s" uses the %2$s font, but WP Recipe Maker is not loading it. Unless your site already loads it another way, visitors see a default font instead.',
					'Your template "%1$s" uses the %2$s fonts, but WP Recipe Maker is not loading them. Unless your site already loads them another way, visitors see a default font instead.',
					count( $template['fonts'] ),
					'wp-recipe-maker'
				),
				$template['name'],
				self::get_font_names( $template['fonts'] )
			) ) . '</p>';
			$actions[] = array(
				'label' => 1 < count( $affected['database'] )
					/* translators: %s: template name. */
					? sprintf( __( 'Open "%s" in the Template Editor', 'wp-recipe-maker' ), $template['name'] )
					: __( 'Open in the Template Editor', 'wp-recipe-maker' ),
				'url' => esc_url_raw( $editor_url ),
			);
		}

		$template_count = count( $affected['file'] ) + count( $affected['database'] );

		$notices[] = array(
			'id' => self::NOTICE_ID,
			'title' => _n( 'WP Recipe Maker is not loading fonts for your recipe template', 'WP Recipe Maker is not loading fonts for your recipe templates', $template_count, 'wp-recipe-maker' ),
			'text' => $text,
			'summary' => $summary,
			'actions' => $actions,
			'capability' => 'manage_options',
			'location' => $location,
			'dismiss_label' => __( 'Keep the current look', 'wp-recipe-maker' ),
		);

		return $notices;
	}

	/**
	 * Load all fonts in template editor.
	 *
	 * @since    10.0.0
	 */
	public static function template_editor_fonts() {
		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : false;

		if ( $screen && 'wp-recipe-maker_page_wprm_template_editor' === $screen->id ) {
			echo '<style type="text/css">' . self::get_css_for_all_fonts() . '</style>';
		}
	}

	/**
	 * Get the CSS for the fonts used in the template.
	 *
	 * @since    10.0.0
	 * @param    array    $template    Current template.
	 */
	public static function get_css_for_fonts_in_template( $template, $template_css = null ) {
		$css = '';

		// Get custom fonts used in template.
		$fonts = self::get_template_fonts( $template, $template_css );
		$fonts = array_unique( $fonts );

		foreach ( $fonts as $font ) {
			if ( ! in_array( $font, self::$loaded_fonts ) ) {
				$css .= self::get_css_for_font( $font );
				self::$loaded_fonts[] = $font;
			}
		}

		if ( $css ) {
			$css .= ' ';
		}

		return $css;
	}

	/**
	 * Whether built-in templates (shipped with WP Recipe Maker or Premium, see
	 * is_file_template()) load the bundled fonts their CSS uses.
	 *
	 * A stored boolean is the site owner's choice and wins. Any other stored value is off.
	 * Without a stored value the site's default applies (get_site_default()): decided once
	 * per site, on for a new install, off for a site that had WP Recipe Maker before, and off
	 * until it is decided, so updating the plugin never makes a font start loading on an
	 * existing site. Resetting the settings is the site owner asking for the plugin's
	 * defaults and turns it on (reset_defaults(), settings_were_reset()).
	 *
	 * Reads the current site's stored options rather than WPRM_Settings::get_settings(),
	 * which keeps the settings of the site that was current first for the whole request:
	 * after switch_to_blog() this must answer for the site being rendered. The option is
	 * what WPRM_Settings::update_settings() writes, so it is up to date after a save in the
	 * same request. The settings screen and REST API get the same answer through
	 * normalize_setting() (stored values) and set_setting_default() (no stored value).
	 *
	 * @since    20.0.0
	 * @return   bool
	 */
	public static function builtin_fonts_enabled() {
		$settings = get_option( 'wprm_settings', array() );

		if ( is_array( $settings ) && array_key_exists( self::SETTING, $settings ) ) {
			return true === $settings[ self::SETTING ];
		}

		return self::get_site_default();
	}

	/**
	 * The current site's stored default decision, false while undecided.
	 *
	 * @since    20.0.0
	 * @return   array|false
	 */
	public static function get_default_decision() {
		$decision = get_option( self::DEFAULT_OPTION, false );

		return self::is_valid_decision( $decision ) ? $decision : false;
	}

	/**
	 * Whether a value is a complete default decision, as decide_default() and
	 * settings_were_reset() write it: on for a new install, off for an existing site, on
	 * after a settings reset. Anything else counts as undecided. Extra keys are allowed.
	 *
	 * @since    20.0.0
	 * @param    mixed $decision Stored value.
	 * @return   bool
	 */
	private static function is_valid_decision( $decision ) {
		if ( ! is_array( $decision ) || ! isset( $decision['enabled'], $decision['reason'], $decision['version'], $decision['time'] ) ) {
			return false;
		}

		if ( ! is_bool( $decision['enabled'] ) || ! is_string( $decision['reason'] ) || ! is_string( $decision['version'] ) || ! is_int( $decision['time'] ) ) {
			return false;
		}

		if ( 'new_install' === $decision['reason'] ) {
			return true === $decision['enabled'];
		}

		if ( 'existing' === $decision['reason'] ) {
			return false === $decision['enabled'];
		}

		if ( 'reset' === $decision['reason'] ) {
			return true === $decision['enabled'];
		}

		return false;
	}

	/**
	 * The value the setting has on the current site while nothing is stored: on only once
	 * the site has decided on (a new install, or a site whose settings were reset).
	 *
	 * @since    20.0.0
	 * @return   bool
	 */
	public static function get_site_default() {
		$decision = self::get_default_decision();

		return $decision && true === $decision['enabled'];
	}

	/**
	 * Give the setting the current site's default, so the settings screen and the settings
	 * REST API show what the renderer does while nothing is stored. WPRM_Settings applies
	 * this filter every time it reads the structure; decide_default() refreshes its cached
	 * defaults. What "Reset to Defaults" sets is not this value, see reset_defaults().
	 *
	 * @since    20.0.0
	 * @param    array $structure Settings structure.
	 * @return   array
	 */
	public static function set_setting_default( $structure ) {
		if ( ! is_array( $structure ) ) {
			return $structure;
		}

		$default = self::get_site_default();

		foreach ( $structure as $group_id => $group ) {
			if ( ! isset( $group['subGroups'] ) || ! is_array( $group['subGroups'] ) ) {
				continue;
			}

			foreach ( $group['subGroups'] as $sub_group_id => $sub_group ) {
				if ( ! isset( $sub_group['settings'] ) || ! is_array( $sub_group['settings'] ) ) {
					continue;
				}

				foreach ( $sub_group['settings'] as $setting_index => $setting ) {
					if ( isset( $setting['id'] ) && self::SETTING === $setting['id'] ) {
						$structure[ $group_id ]['subGroups'][ $sub_group_id ]['settings'][ $setting_index ]['default'] = $default;
						return $structure;
					}
				}
			}
		}

		return $structure;
	}

	/**
	 * What "Reset to Defaults" on the settings screen sets: on, on every site. The plugin's
	 * default is on. An existing site only has the setting off without a stored choice so
	 * the update alone changes nothing; a site owner who resets the settings asks for the
	 * plugin's defaults.
	 *
	 * @since    20.0.0
	 * @param    array $defaults Setting ID => value a reset sets (WPRM_Settings::get_reset_defaults()).
	 * @return   array
	 */
	public static function reset_defaults( $defaults ) {
		if ( is_array( $defaults ) ) {
			$defaults[ self::SETTING ] = true;
		}

		return $defaults;
	}

	/**
	 * Tools > Reset Settings deleted the current site's settings: from now on the site's
	 * default is on, as on a new install. Stored as a decision with reason "reset", in
	 * place of the "existing" one (or of none, when the site was still undecided).
	 *
	 * @since    20.0.0
	 */
	public static function settings_were_reset() {
		$decision = self::get_default_decision();

		if ( $decision && true === $decision['enabled'] ) {
			return;
		}

		update_option(
			self::DEFAULT_OPTION,
			array(
				'enabled' => true,
				'reason' => 'reset',
				'version' => defined( 'WPRM_VERSION' ) ? WPRM_VERSION : '',
				'time' => time(),
			),
			true
		);

		// Defaults read earlier in this request were the ones from before the reset.
		WPRM_Settings::get_defaults( true );
	}

	/**
	 * Decide the current site's default once, on the first admin request after an install
	 * or update (WPRM_Migrations::check_if_migration_needed()). Does nothing once decided.
	 *
	 * On for a new install, off for every other site, so the update alone never changes how
	 * an existing site's recipes look. Off stays the site's default until its settings are
	 * reset (settings_were_reset()). The first valid decision stored wins: one another
	 * request stored in the meantime is kept and returned. When the write does not stick,
	 * the site stays undecided (off) and the next admin request tries again.
	 *
	 * @since    20.0.0
	 * @param    bool $is_new_install Whether WPRM_Migrations::is_new_install() said so before anything was stored.
	 * @return   array|false The stored decision, false when it could not be stored.
	 */
	public static function decide_default( $is_new_install ) {
		global $wpdb;

		$decision = self::get_default_decision();
		if ( $decision ) {
			return $decision;
		}

		// Read the database, not the option cache: another request may have decided since.
		$row = self::read_stored_default();

		if ( $row ) {
			$stored = maybe_unserialize( $row['value'] );

			if ( self::is_valid_decision( $stored ) ) {
				self::forget_cached_default();
				WPRM_Settings::get_defaults( true );

				return $stored;
			}

			// A stored value that is no decision is removed, or no decision could be inserted.
			// Only the row this request looked at: a decision another request stored in its
			// place in the meantime stays.
			$wpdb->query(
				$wpdb->prepare(
					"DELETE FROM {$wpdb->options} WHERE option_id = %d AND option_name = %s AND option_value = CAST( %s AS BINARY )",
					$row['id'],
					self::DEFAULT_OPTION,
					$row['value']
				)
			);
		}

		$decision = array(
			'enabled' => (bool) $is_new_install,
			'reason' => $is_new_install ? 'new_install' : 'existing',
			'version' => defined( 'WPRM_VERSION' ) ? WPRM_VERSION : '',
			'time' => time(),
		);

		// Not add_option(): that overwrites a row another request inserted in the meantime.
		// INSERT IGNORE leaves an existing row as it is. Autoloaded with 'on', what
		// add_option() itself writes since WordPress 6.6 (the oldest version supported).
		$wpdb->query(
			$wpdb->prepare(
				"INSERT IGNORE INTO {$wpdb->options} ( option_name, option_value, autoload ) VALUES ( %s, %s, %s )",
				self::DEFAULT_OPTION,
				maybe_serialize( $decision ),
				'on'
			)
		);
		self::forget_cached_default();

		// Whatever the database holds now is the decision, also when another request stored it.
		// A failed write leaves the site undecided.
		$row = self::read_stored_default();
		$stored = $row ? maybe_unserialize( $row['value'] ) : null;

		if ( ! self::is_valid_decision( $stored ) ) {
			return false;
		}

		// Defaults read earlier in this request were the undecided ones.
		WPRM_Settings::get_defaults( true );

		return $stored;
	}

	/**
	 * The stored row of the default decision as the database holds it, null without a row.
	 *
	 * @since    20.0.0
	 * @return   array|null With 'id' (option ID) and 'value' (raw option value).
	 */
	private static function read_stored_default() {
		global $wpdb;

		$row = $wpdb->get_row( $wpdb->prepare( "SELECT option_id, option_value FROM {$wpdb->options} WHERE option_name = %s LIMIT 1", self::DEFAULT_OPTION ), ARRAY_A );

		if ( ! is_array( $row ) ) {
			return null;
		}

		return array(
			'id' => (int) $row['option_id'],
			'value' => (string) $row['option_value'],
		);
	}

	/**
	 * Drop the cached default decision, so the next read gets what the database holds.
	 *
	 * @since    20.0.0
	 */
	private static function forget_cached_default() {
		wp_cache_delete( self::DEFAULT_OPTION, 'options' );
		wp_cache_delete( 'alloptions', 'options' );
		wp_cache_delete( 'notoptions', 'options' );
	}

	/**
	 * Whether the plugin, not the template's own font list, decides which fonts a template loads.
	 * True for modern templates shipped with WP Recipe Maker or its Premium plugin. A template
	 * in a theme's wprm-templates folder (also one overriding a built-in slug) is not: it
	 * loads no bundled fonts, whatever the setting.
	 *
	 * @since    20.0.0
	 * @param    array $template Template.
	 * @return   bool
	 */
	public static function is_file_template( $template ) {
		return is_array( $template )
			&& isset( $template['mode'], $template['location'] )
			&& 'modern' === $template['mode']
			&& 'file' === $template['location']
			&& empty( $template['custom'] );
	}

	/**
	 * The bundled fonts that are loaded for a template.
	 * Database templates: their own font list. Built-in templates: the bundled fonts their CSS
	 * uses when the "Load fonts of built-in templates" setting is on, none otherwise. Theme
	 * templates: none (they have no font list).
	 *
	 * @since    20.0.0
	 * @param    array       $template     Template.
	 * @param    string|null $template_css Template CSS when the caller has it already.
	 * @return   array Font keys.
	 */
	public static function get_template_fonts( $template, $template_css = null ) {
		if ( self::is_file_template( $template ) ) {
			return self::builtin_fonts_enabled() ? self::get_fonts_used_by_template( $template, $template_css ) : array();
		}

		return isset( $template['fonts'] ) && is_array( $template['fonts'] ) ? array_values( $template['fonts'] ) : array();
	}

	/**
	 * Font list for content written for a template (a Template Editor draft, the own version
	 * it publishes). A built-in template loads every bundled font its CSS uses while the
	 * "Load fonts of built-in templates" setting is on, so its list is completed with those:
	 * changing one font must not stop the others from loading. Other templates, and built-in
	 * ones with the setting off, keep their list as it is.
	 *
	 * @since    20.0.0
	 * @param    array  $template Template the content is for.
	 * @param    mixed  $fonts    Font list of the content.
	 * @param    string $css      CSS of the content.
	 * @return   array Font keys.
	 */
	public static function complete_font_list( $template, $fonts, $css ) {
		$fonts = is_array( $fonts ) ? array_values( array_filter( $fonts, 'is_string' ) ) : array();
		if ( self::is_file_template( $template ) && self::builtin_fonts_enabled() ) {
			$fonts = array_merge( $fonts, self::get_fonts_in_css( (string) $css ) );
		}
		return array_values( array_unique( $fonts ) );
	}

	/**
	 * Bundled fonts a template's CSS uses but that are not loaded for it.
	 *
	 * @since    20.0.0
	 * @param    array $template Template.
	 * @return   array Font keys.
	 */
	public static function get_missing_fonts( $template ) {
		$used = self::get_fonts_used_by_template( $template );
		return array_values( array_diff( $used, self::get_template_fonts( $template ) ) );
	}

	/**
	 * Bundled fonts the CSS of a template uses, in order of first use. Looks at the CSS
	 * the renderer outputs for the template (without fonts).
	 *
	 * @since    20.0.0
	 * @param    array       $template     Template.
	 * @param    string|null $template_css Template CSS when the caller has it already.
	 * @return   array Font keys.
	 */
	public static function get_fonts_used_by_template( $template, $template_css = null ) {
		// Legacy templates do not use the bundled fonts.
		if ( ! is_array( $template ) || ! isset( $template['mode'] ) || 'modern' !== $template['mode'] ) {
			return array();
		}

		if ( null !== $template_css ) {
			return self::get_fonts_in_css( $template_css );
		}

		if ( self::is_file_template( $template ) ) {
			$key = $template['location'] . ':' . ( isset( $template['slug'] ) ? $template['slug'] : '' );

			// Each file template is rendered once per request, and only when asked about.
			if ( ! array_key_exists( $key, self::$file_fonts ) ) {
				self::$file_fonts[ $key ] = self::get_fonts_in_css( (string) WPRM_Template_Manager::get_template_css( $template, false, false ) );
			}

			return self::$file_fonts[ $key ];
		}

		return self::get_fonts_in_css( (string) WPRM_Template_Manager::get_template_css( $template, false, false ) );
	}

	/**
	 * Bundled fonts a stylesheet asks for, in order of first use.
	 *
	 * Looks at the families in font-family and font declarations and in CSS custom
	 * properties (--x-heading-font: "Gloock", serif;). A family only matches as a whole
	 * name, so "Inter Tight" or "Open Sans Condensed" do not load Inter or Open Sans. In
	 * the font shorthand the family starts after the size, so "16px Brand Inter" is the
	 * family "Brand Inter", not Inter. A trailing !important is not part of a family; a
	 * quoted "Inter!important" is its own family.
	 *
	 * assets/js/template-editor/schema/template-fonts.js does the same in the editor, and
	 * tests/checks/fixtures/template-font-css-cases.json holds the cases both must agree on.
	 *
	 * Known limits, on purpose: CSS escapes (\49 nter), comments inside a family name,
	 * fallbacks in var(), strings in content that look like declarations, custom
	 * properties that nothing uses, and in the font shorthand a family written against
	 * a closing parenthesis (calc(1em)Inter), a function as the oblique angle, and signed
	 * or exponent numbers as the size (-0, 1e1px). None of these appear in the bundled
	 * templates or in what the Template Editor writes.
	 *
	 * @since    20.0.0
	 * @param    string $css CSS to look at.
	 * @return   array Font keys.
	 */
	public static function get_fonts_in_css( $css ) {
		if ( ! is_string( $css ) || '' === $css ) {
			return array();
		}

		$families = array();
		foreach ( self::get_font_families() as $font => $family ) {
			$families[ strtolower( $family ) ] = $font;
		}

		$fonts = array();
		foreach ( self::get_font_declarations( self::strip_css_comments( $css ) ) as $declaration ) {
			foreach ( self::get_families_in_declaration( $declaration['property'], $declaration['value'] ) as $name ) {
				if ( isset( $families[ $name ] ) && ! in_array( $families[ $name ], $fonts, true ) ) {
					$fonts[] = $families[ $name ];
				}
			}
		}

		return $fonts;
	}

	/**
	 * CSS without its comments. Uses no regular expression, so a long comment can never
	 * hit the PCRE backtracking limit.
	 *
	 * @since    20.0.0
	 * @param    string $css CSS.
	 * @return   string
	 */
	private static function strip_css_comments( $css ) {
		$result = '';
		$offset = 0;

		while ( false !== ( $start = strpos( $css, '/*', $offset ) ) ) {
			$result .= substr( $css, $offset, $start - $offset ) . ' ';
			$end = strpos( $css, '*/', $start + 2 );

			if ( false === $end ) {
				return $result;
			}

			$offset = $end + 2;
		}

		return $result . substr( $css, $offset );
	}

	/**
	 * Font-related declarations in CSS without comments.
	 *
	 * @since    20.0.0
	 * @param    string $css CSS without comments.
	 * @return   array List of array( 'property' => lowercase name, 'value' => value ).
	 */
	private static function get_font_declarations( $css ) {
		// Possessive quantifiers: no backtracking, whatever the size of the CSS.
		$found = preg_match_all( '~(?:^|[;{ \t\n\r\f])(font-family|font|--[a-z0-9_-]++)[ \t\n\r\f]*+:[ \t\n\r\f]*+([^;{}]++)~i', $css, $matches, PREG_SET_ORDER );

		if ( ! $found ) {
			return array();
		}

		$declarations = array();
		foreach ( $matches as $match ) {
			$declarations[] = array(
				'property' => strtolower( $match[1] ),
				'value' => $match[2],
			);
		}

		return $declarations;
	}

	/**
	 * Family names in one declaration value, lowercase.
	 *
	 * @since    20.0.0
	 * @param    string $property Lowercase property name.
	 * @param    string $value    Declaration value.
	 * @return   array
	 */
	private static function get_families_in_declaration( $property, $value ) {
		// "! important" at the end, outside quotes, is not part of the value.
		$value = preg_replace( '~![ \t\n\r\f]*+important[ \t\n\r\f]*+$~i', '', $value );
		if ( ! is_string( $value ) ) {
			return array();
		}

		// Shorthand: style, weight, size and line height come before the families.
		if ( 'font' === $property ) {
			$value = self::get_families_in_font_shorthand( $value );
		}

		$found = preg_match_all( '~"([^"]*+)"|\'([^\']*+)\'|([^,"\']++)~', $value, $tokens, PREG_SET_ORDER );
		if ( ! $found ) {
			return array();
		}

		$names = array();

		foreach ( $tokens as $token ) {
			$quoted = ! isset( $token[3] );
			$name = $quoted ? ( '' !== $token[1] ? $token[1] : ( isset( $token[2] ) ? $token[2] : '' ) ) : $token[3];

			// Unquoted: CSS whitespace (not a non-breaking space) between words counts as one
			// space. Quoted: the name is exactly what is between the quotes.
			if ( ! $quoted ) {
				$name = trim( preg_replace( '~[ \t\n\r\f]++~', ' ', $name ), ' ' );
			}
			$name = strtolower( $name );

			if ( '' !== $name ) {
				$names[] = $name;
			}
		}

		return $names;
	}

	/**
	 * The family list of a font shorthand, like "Lora, serif" in "italic 700 1em/1.2 Lora, serif":
	 * what follows the size and optional line height. Without a size there is no family
	 * (like "caption", a system font keyword, or "700 Inter", which is not valid CSS).
	 *
	 * Reads the value word by word, splitting only at top-level whitespace and slashes, so
	 * functions like clamp(12px, 2vw, 24px) or calc(1 + .2) stay one word.
	 *
	 * @since    20.0.0
	 * @param    string $value Shorthand value.
	 * @return   string
	 */
	private static function get_families_in_font_shorthand( $value ) {
		$length = strlen( $value );
		$whitespace = " \t\n\r\f";
		$state = 'size'; // Looking for the size, then 'slash' (after it), 'line-height' (after a slash).
		$i = 0;

		while ( $i < $length ) {
			$char = $value[ $i ];

			if ( false !== strpos( $whitespace, $char ) ) {
				$i++;
				continue;
			}

			if ( 'slash' === $state ) {
				if ( '/' !== $char ) {
					return substr( $value, $i );
				}
				$state = 'line-height';
				$i++;
				continue;
			}

			// A family list or a slash before the size: no valid shorthand.
			if ( '/' === $char || ',' === $char || '"' === $char || "'" === $char ) {
				return '';
			}

			// One word, with any parentheses in it.
			$start = $i;
			$depth = 0;
			while ( $i < $length ) {
				$char = $value[ $i ];
				if ( '(' === $char ) {
					$depth++;
				} elseif ( ')' === $char ) {
					$depth = max( 0, $depth - 1 );
				} elseif ( 0 === $depth && ( false !== strpos( $whitespace . '/,"\'', $char ) ) ) {
					break;
				}
				$i++;
			}

			if ( 'line-height' === $state ) {
				return substr( $value, $i );
			}

			if ( self::is_font_size( substr( $value, $start, $i - $start ) ) ) {
				$state = 'slash';
			}
		}

		return '';
	}

	/**
	 * Whether a word in a font shorthand is its size: a length or percentage, 0, a size
	 * keyword or a function like calc(). Not a weight like 700 or an angle like 10deg
	 * (after "oblique").
	 *
	 * @since    20.0.0
	 * @param    string $word Word.
	 * @return   bool
	 */
	private static function is_font_size( $word ) {
		if ( preg_match( '~^[+]?+(?:[0-9]++(?:\.[0-9]*+)?+|\.[0-9]++)([a-z]*+|%)$~i', $word, $match ) ) {
			if ( '' === $match[1] ) {
				return 0.0 === (float) $word;
			}

			return ! in_array( strtolower( $match[1] ), array( 'deg', 'grad', 'rad', 'turn' ), true );
		}

		return 1 === preg_match( '~^(?:xx-small|x-small|small|medium|large|x-large|xx-large|xxx-large|smaller|larger|[a-z-]++\(.*)$~is', $word );
	}

	/**
	 * Family name of each bundled font, read from its @font-face rules.
	 *
	 * @since    20.0.0
	 * @return   array Font key => family name.
	 */
	public static function get_font_families() {
		if ( null === self::$families ) {
			self::$families = array();

			foreach ( self::get_available_fonts() as $font => $css ) {
				if ( preg_match( '~font-family:\s*[\'"]([^\'"]+)[\'"]~', $css, $match ) ) {
					self::$families[ $font ] = $match[1];
				}
			}
		}

		return self::$families;
	}

	/**
	 * Readable list of font names, like "Inter and Gloock".
	 *
	 * @since    20.0.0
	 * @param    array $fonts Font keys.
	 * @return   string
	 */
	public static function get_font_names( $fonts ) {
		$families = self::get_font_families();
		$names = array();

		foreach ( $fonts as $font ) {
			$names[] = isset( $families[ $font ] ) ? $families[ $font ] : $font;
		}

		if ( count( $names ) < 2 ) {
			return implode( '', $names );
		}

		$last = array_pop( $names );
		/* translators: 1: comma-separated list of font names, 2: the last font name. */
		return sprintf( __( '%1$s and %2$s', 'wp-recipe-maker' ), implode( ', ', $names ), $last );
	}

	/**
	 * Get the CSS for the given font.
	 *
	 * @since    10.0.0
	 * @param    string    $font    Font to get the CSS for.
	 */
	public static function get_css_for_font( $font ) {
		$available_fonts = self::get_available_fonts();

		return isset( $available_fonts[ $font ] ) ? $available_fonts[ $font ] : '';
	}
	
	/**
	 * Get the CSS for all available fonts.
	 *
	 * @since    10.0.0
	 */
	public static function get_css_for_all_fonts() {
		$css = '';

		$available_fonts = self::get_available_fonts();

		foreach ( $available_fonts as $font => $css_font ) {
			$css .= $css_font;
		}

		return $css;
	}

	/**
	 * Get the available fonts.
	 *
	 * @since    10.0.0
	 */
	public static function get_available_fonts() {
		$font_url = WPRM_URL . 'assets/fonts/google/';

		return array(
			'asar' => "/* latin-ext */
				@font-face {
					font-family: 'Asar';
					font-style: normal;
					font-weight: 400;
					font-display: swap;
					src: url('{$font_url}asar/sZlLdRyI6TBIbk8aDZtQS6AvcA.woff2') format('woff2');
					unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
					font-family: 'Asar';
					font-style: normal;
					font-weight: 400;
					font-display: swap;
					src: url('{$font_url}asar/sZlLdRyI6TBIbkEaDZtQS6A.woff2') format('woff2');
					unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}",
			'open-sans' => "/* latin-ext */
				@font-face {
				font-family: 'Open Sans';
				font-style: italic;
				font-weight: 300 800;
				font-stretch: 100%;
				font-display: swap;
				src: url({$font_url}open-sans/memtYaGs126MiZpBA-UFUIcVXSCEkx2cmqvXlWqWt06FxZCJgvAQ.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Open Sans';
				font-style: italic;
				font-weight: 300 800;
				font-stretch: 100%;
				font-display: swap;
				src: url({$font_url}open-sans/memtYaGs126MiZpBA-UFUIcVXSCEkx2cmqvXlWqWuU6FxZCJgg.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}
				/* latin-ext */
				@font-face {
				font-family: 'Open Sans';
				font-style: normal;
				font-weight: 300 800;
				font-stretch: 100%;
				font-display: swap;
				src: url({$font_url}open-sans/memvYaGs126MiZpBA-UvWbX2vVnXBbObj2OVTSGmu0SC55K5gw.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Open Sans';
				font-style: normal;
				font-weight: 300 800;
				font-stretch: 100%;
				font-display: swap;
				src: url({$font_url}open-sans/memvYaGs126MiZpBA-UvWbX2vVnXBbObj2OVTS-mu0SC55I.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}",
			'mulish' => "/* latin-ext */
				@font-face {
				font-family: 'Mulish';
				font-style: italic;
				font-weight: 200 1000;
				font-display: swap;
				src: url({$font_url}mulish/1Pttg83HX_SGhgqk2johaqRFB_ie_Vo.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Mulish';
				font-style: italic;
				font-weight: 200 1000;
				font-display: swap;
				src: url({$font_url}mulish/1Pttg83HX_SGhgqk2jovaqRFB_ie.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}
				/* latin-ext */
				@font-face {
				font-family: 'Mulish';
				font-style: normal;
				font-weight: 200 1000;
				font-display: swap;
				src: url({$font_url}mulish/1Ptvg83HX_SGhgqk0QotYKNnBcif.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Mulish';
				font-style: normal;
				font-weight: 200 1000;
				font-display: swap;
				src: url({$font_url}mulish/1Ptvg83HX_SGhgqk3wotYKNnBQ.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}",
			'nunito' => "/* latin-ext */
				@font-face {
				font-family: 'Nunito';
				font-style: italic;
				font-weight: 200 1000;
				font-display: swap;
				src: url({$font_url}nunito/XRXX3I6Li01BKofIMNaNRs7nczIHNHI.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Nunito';
				font-style: italic;
				font-weight: 200 1000;
				font-display: swap;
				src: url({$font_url}nunito/XRXX3I6Li01BKofIMNaDRs7nczIH.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}
				/* latin-ext */
				@font-face {
				font-family: 'Nunito';
				font-style: normal;
				font-weight: 200 1000;
				font-display: swap;
				src: url({$font_url}nunito/XRXV3I6Li01BKofIO-aBTMnFcQIG.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Nunito';
				font-style: normal;
				font-weight: 200 1000;
				font-display: swap;
				src: url({$font_url}nunito/XRXV3I6Li01BKofINeaBTMnFcQ.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}",
			'poppins' => "/* latin-ext */
				@font-face {
				font-family: 'Poppins';
				font-style: normal;
				font-weight: 400;
				font-display: swap;
				src: url({$font_url}poppins/pxiEyp8kv8JHgFVrJJnecnFHGPezSQ.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Poppins';
				font-style: normal;
				font-weight: 400;
				font-display: swap;
				src: url({$font_url}poppins/pxiEyp8kv8JHgFVrJJfecnFHGPc.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}/* latin-ext */
				@font-face {
				font-family: 'Poppins';
				font-style: normal;
				font-weight: 700;
				font-display: swap;
				src: url({$font_url}poppins/pxiByp8kv8JHgFVrLCz7Z1JlFd2JQEl8qw.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Poppins';
				font-style: normal;
				font-weight: 700;
				font-display: swap;
				src: url({$font_url}poppins/pxiByp8kv8JHgFVrLCz7Z1xlFd2JQEk.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}",
			'quicksand' => "@font-face {
				font-family: 'Quicksand';
				font-style: normal;
				font-weight: 300 700;
				font-display: swap;
				src: url({$font_url}quicksand/6xKtdSZaM9iE8KbpRA_hJVQNYuDyP7bh.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Quicksand';
				font-style: normal;
				font-weight: 300 700;
				font-display: swap;
				src: url({$font_url}quicksand/6xKtdSZaM9iE8KbpRA_hK1QNYuDyPw.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}",
			'cormorant-garamond' => "/* latin-ext */
				@font-face {
				font-family: 'Cormorant Garamond';
				font-style: italic;
				font-weight: 300 700;
				font-display: swap;
				src: url({$font_url}cormorant-garamond/co3ZmX5slCNuHLi8bLeY9MK7whWMhyjYrEtGmSqn7B6DxjY.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Cormorant Garamond';
				font-style: italic;
				font-weight: 300 700;
				font-display: swap;
				src: url({$font_url}cormorant-garamond/co3ZmX5slCNuHLi8bLeY9MK7whWMhyjYrEtImSqn7B6D.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}
				/* latin-ext */
				@font-face {
				font-family: 'Cormorant Garamond';
				font-style: normal;
				font-weight: 300 700;
				font-display: swap;
				src: url({$font_url}cormorant-garamond/co3bmX5slCNuHLi8bLeY9MK7whWMhyjYp3tKky2F7i6C.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Cormorant Garamond';
				font-style: normal;
				font-weight: 300 700;
				font-display: swap;
				src: url({$font_url}cormorant-garamond/co3bmX5slCNuHLi8bLeY9MK7whWMhyjYqXtKky2F7g.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}",
			'lora' => "/* latin-ext */
				@font-face {
				font-family: 'Lora';
				font-style: italic;
				font-weight: 400 700;
				font-display: swap;
				src: url({$font_url}lora/0QIhMX1D_JOuMw_LL_tLtfOm84TX.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Lora';
				font-style: italic;
				font-weight: 400 700;
				font-display: swap;
				src: url({$font_url}lora/0QIhMX1D_JOuMw_LIftLtfOm8w.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}
				/* latin-ext */
				@font-face {
				font-family: 'Lora';
				font-style: normal;
				font-weight: 400 700;
				font-display: swap;
				src: url({$font_url}lora/0QIvMX1D_JOuMwT7I_FMl_GW8g.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Lora';
				font-style: normal;
				font-weight: 400 700;
				font-display: swap;
				src: url({$font_url}lora/0QIvMX1D_JOuMwr7I_FMl_E.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}",
			'playfair-display' => "/* latin-ext */
				@font-face {
				font-family: 'Playfair Display';
				font-style: italic;
				font-weight: 400 900;
				font-display: swap;
				src: url({$font_url}playfair-display/nuFkD-vYSZviVYUb_rj3ij__anPXDTnojEk7yRZrPJ-M.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Playfair Display';
				font-style: italic;
				font-weight: 400 900;
				font-display: swap;
				src: url({$font_url}playfair-display/nuFkD-vYSZviVYUb_rj3ij__anPXDTnogkk7yRZrPA.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}
				/* latin-ext */
				@font-face {
				font-family: 'Playfair Display';
				font-style: normal;
				font-weight: 400 900;
				font-display: swap;
				src: url({$font_url}playfair-display/nuFiD-vYSZviVYUb_rj3ij__anPXDTLYgEM86xRbPQ.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Playfair Display';
				font-style: normal;
				font-weight: 400 900;
				font-display: swap;
				src: url({$font_url}playfair-display/nuFiD-vYSZviVYUb_rj3ij__anPXDTzYgEM86xQ.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}",
			'amatic-sc' => "/* latin-ext */
				@font-face {
				font-family: 'Amatic SC';
				font-style: normal;
				font-weight: 400;
				font-display: swap;
				src: url({$font_url}amatic-sc/TUZyzwprpvBS1izr_vOEBOSfU5cP1V3r.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Amatic SC';
				font-style: normal;
				font-weight: 400;
				font-display: swap;
				src: url({$font_url}amatic-sc/TUZyzwprpvBS1izr_vOECuSfU5cP1Q.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}
				/* latin-ext */
				@font-face {
				font-family: 'Amatic SC';
				font-style: normal;
				font-weight: 700;
				font-display: swap;
				src: url({$font_url}amatic-sc//TUZ3zwprpvBS1izr_vOMscGKcLUC_2fi-Vl4.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Amatic SC';
				font-style: normal;
				font-weight: 700;
				font-display: swap;
				src: url({$font_url}amatic-sc/TUZ3zwprpvBS1izr_vOMscGKfrUC_2fi-Q.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}",
			'caveat' => "/* latin-ext */
				@font-face {
				font-family: 'Caveat';
				font-style: normal;
				font-weight: 400 700;
				font-display: swap;
				src: url({$font_url}caveat/Wnz6HAc5bAfYB2Q7aDYYiAzcPDKo.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Caveat';
				font-style: normal;
				font-weight: 400 700;
				font-display: swap;
				src: url({$font_url}caveat/Wnz6HAc5bAfYB2Q7ZjYYiAzcPA.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}",
			'dancing-script' => "/* latin-ext */
				@font-face {
				font-family: 'Dancing Script';
				font-style: normal;
				font-weight: 400 700;
				font-display: swap;
				src: url({$font_url}dancing-script/If2RXTr6YS-zF4S-kcSWSVi_szLuiuEHiC4Wl-8.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Dancing Script';
				font-style: normal;
				font-weight: 400 700;
				font-display: swap;
				src: url({$font_url}dancing-script/If2RXTr6YS-zF4S-kcSWSVi_szLgiuEHiC4W.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}",
			'pacifico' => "/* latin-ext */
				@font-face {
				font-family: 'Pacifico';
				font-style: normal;
				font-weight: 400;
				font-display: swap;
				src: url({$font_url}pacifico/FwZY7-Qmy14u9lezJ-6J6MmBp0u-zK4.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Pacifico';
				font-style: normal;
				font-weight: 400;
				font-display: swap;
				src: url({$font_url}pacifico/FwZY7-Qmy14u9lezJ-6H6MmBp0u-.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}",
			'inter' => "/* latin-ext */
				@font-face {
				font-family: 'Inter';
				font-style: italic;
				font-weight: 100 900;
				font-display: swap;
				src: url({$font_url}inter/UcCm3FwrK3iLTcvnUwoT9mI1F55MKw.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Inter';
				font-style: italic;
				font-weight: 100 900;
				font-display: swap;
				src: url({$font_url}inter/UcCm3FwrK3iLTcvnUwQT9mI1F54.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}
				/* latin-ext */
				@font-face {
				font-family: 'Inter';
				font-style: normal;
				font-weight: 100 900;
				font-display: swap;
				src: url({$font_url}inter/UcCo3FwrK3iLTcvsYwYZ8UA3J58.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Inter';
				font-style: normal;
				font-weight: 100 900;
				font-display: swap;
				src: url({$font_url}inter/UcCo3FwrK3iLTcviYwYZ8UA3.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}",
			'jost' => "/* latin-ext */
				@font-face {
				font-family: 'Jost';
				font-style: italic;
				font-weight: 100 900;
				font-display: swap;
				src: url({$font_url}jost/92zUtBhPNqw73oHt7j4hXRAy7lRq.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Jost';
				font-style: italic;
				font-weight: 100 900;
				font-display: swap;
				src: url({$font_url}jost/92zUtBhPNqw73oHt4D4hXRAy7g.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}
				/* latin-ext */
				@font-face {
				font-family: 'Jost';
				font-style: normal;
				font-weight: 100 900;
				font-display: swap;
				src: url({$font_url}jost/92zatBhPNqw73ord4jQmfxIC7w.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Jost';
				font-style: normal;
				font-weight: 100 900;
				font-display: swap;
				src: url({$font_url}jost/92zatBhPNqw73oTd4jQmfxI.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}",
			'gloock' => "/* latin-ext */
				@font-face {
				font-family: 'Gloock';
				font-style: normal;
				font-weight: 400;
				font-display: swap;
				src: url({$font_url}gloock/Iurb6YFw84WUY4NJhhakJLRBjIlJ.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Gloock';
				font-style: normal;
				font-weight: 400;
				font-display: swap;
				src: url({$font_url}gloock/Iurb6YFw84WUY4NJiBakJLRBjA.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}",
			'fraunces' => "/* latin-ext */
				@font-face {
				font-family: 'Fraunces';
				font-style: italic;
				font-weight: 300 900;
				font-display: swap;
				src: url({$font_url}fraunces/6NUs8FyLNQOQZAnv9ZwNjucMHVn85Ni7emAe9lKqZTnbB-gzTK0K1ChJdt9vIVYX9G37lvd9mvMiQublWIIkfg.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Fraunces';
				font-style: italic;
				font-weight: 300 900;
				font-display: swap;
				src: url({$font_url}fraunces/6NUs8FyLNQOQZAnv9ZwNjucMHVn85Ni7emAe9lKqZTnbB-gzTK0K1ChJdt9vIVYX9G37lvd9mv0iQublWII.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}
				/* latin-ext */
				@font-face {
				font-family: 'Fraunces';
				font-style: normal;
				font-weight: 300 900;
				font-display: swap;
				src: url({$font_url}fraunces/6NUu8FyLNQOQZAnv9bYEvDiIdE9Ea92uemAk_WBq8U_9v0c2Wa0K7iN7hzFUPJH58nib14c1qv8oRcTnaIM.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Fraunces';
				font-style: normal;
				font-weight: 300 900;
				font-display: swap;
				src: url({$font_url}fraunces/6NUu8FyLNQOQZAnv9bYEvDiIdE9Ea92uemAk_WBq8U_9v0c2Wa0K7iN7hzFUPJH58nib14c7qv8oRcTn.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}",
			'frank-ruhl-libre' => "/* latin-ext */
				@font-face {
				font-family: 'Frank Ruhl Libre';
				font-style: normal;
				font-weight: 300 900;
				font-display: swap;
				src: url({$font_url}frank-ruhl-libre/j8_w6_fAw7jrcalD7oKYNX0QfAnPW77l4brkiY-xBg.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Frank Ruhl Libre';
				font-style: normal;
				font-weight: 300 900;
				font-display: swap;
				src: url({$font_url}frank-ruhl-libre/j8_w6_fAw7jrcalD7oKYNX0QfAnPW7Dl4brkiY8.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}",
			'oswald' => "/* latin-ext */
				@font-face {
				font-family: 'Oswald';
				font-style: normal;
				font-weight: 300 700;
				font-display: swap;
				src: url({$font_url}oswald/TK3iWkUHHAIjg752Fz8Gl-1PK62t.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Oswald';
				font-style: normal;
				font-weight: 300 700;
				font-display: swap;
				src: url({$font_url}oswald/TK3iWkUHHAIjg752GT8Gl-1PKw.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}",
			'overpass' => "/* latin-ext */
				@font-face {
				font-family: 'Overpass';
				font-style: normal;
				font-weight: 400 700;
				font-display: swap;
				src: url({$font_url}overpass/qFdH35WCmI96Ajtm81GrU9vgwBcIs1s.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Overpass';
				font-style: normal;
				font-weight: 400 700;
				font-display: swap;
				src: url({$font_url}overpass/qFdH35WCmI96Ajtm81GlU9vgwBcI.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}",
			'anton' => "/* latin-ext */
				@font-face {
				font-family: 'Anton';
				font-style: normal;
				font-weight: 400;
				font-display: swap;
				src: url({$font_url}anton/1Ptgg87LROyAm3K9-C8CSKlvPfE.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Anton';
				font-style: normal;
				font-weight: 400;
				font-display: swap;
				src: url({$font_url}anton/1Ptgg87LROyAm3Kz-C8CSKlv.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}",
			'courier-prime' => "/* latin-ext */
				@font-face {
				font-family: 'Courier Prime';
				font-style: italic;
				font-weight: 400;
				font-display: swap;
				src: url({$font_url}courier-prime/u-4n0q2lgwslOqpF_6gQ8kELawRZVsf6hPvhPUWH.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Courier Prime';
				font-style: italic;
				font-weight: 400;
				font-display: swap;
				src: url({$font_url}courier-prime/u-4n0q2lgwslOqpF_6gQ8kELawRZWMf6hPvhPQ.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}
				/* latin-ext */
				@font-face {
				font-family: 'Courier Prime';
				font-style: italic;
				font-weight: 700;
				font-display: swap;
				src: url({$font_url}courier-prime/u-4i0q2lgwslOqpF_6gQ8kELawRR4-Lvp9nsF3-OA6Fw.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Courier Prime';
				font-style: italic;
				font-weight: 700;
				font-display: swap;
				src: url({$font_url}courier-prime/u-4i0q2lgwslOqpF_6gQ8kELawRR4-LvqdnsF3-OAw.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}
				/* latin-ext */
				@font-face {
				font-family: 'Courier Prime';
				font-style: normal;
				font-weight: 400;
				font-display: swap;
				src: url({$font_url}courier-prime/u-450q2lgwslOqpF_6gQ8kELaw9pWs39pvnRPA.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Courier Prime';
				font-style: normal;
				font-weight: 400;
				font-display: swap;
				src: url({$font_url}courier-prime/u-450q2lgwslOqpF_6gQ8kELawFpWs39pvk.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}
				/* latin-ext */
				@font-face {
				font-family: 'Courier Prime';
				font-style: normal;
				font-weight: 700;
				font-display: swap;
				src: url({$font_url}courier-prime/u-4k0q2lgwslOqpF_6gQ8kELY7pMT-7fq9PrNX2-Ag.woff2) format('woff2');
				unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF;
				}
				/* latin */
				@font-face {
				font-family: 'Courier Prime';
				font-style: normal;
				font-weight: 700;
				font-display: swap;
				src: url({$font_url}courier-prime/u-4k0q2lgwslOqpF_6gQ8kELY7pMT-Dfq9PrNX0.woff2) format('woff2');
				unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
				}",
		);
	}
}

WPRM_Template_Fonts::init();
