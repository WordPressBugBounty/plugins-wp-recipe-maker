<?php
/**
 * Puts a plugin package in place of an installed plugin with WordPress' own upgrader.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/rollout
 */

/**
 * The step WPRM_Go_Back takes per plugin. It runs what Plugin_Upgrader::upgrade() runs, with
 * the package given and without deactivating the plugin first: WordPress reactivates a plugin
 * after an update by loading it, which would load 10.9's code next to the 20 code of this
 * request. The plugin stays in the list of active plugins, so it is active with its new files on
 * the next request.
 *
 * WordPress keeps the old folder in wp-content/upgrade-temp-backup until the request ends. When
 * a step fails, install() puts it back itself before returning (WordPress would only do it on
 * shutdown, after maintenance mode ended), and restore() puts it back when a later step fails.
 * The unpacked package is checked (check_package()) before WordPress moves the installed folder.
 *
 * Checks replace this class with the filter wprm_go_back_installer.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/rollout
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Go_Back_Installer {

	/**
	 * The upgraders that ran, by plugin file, for restore().
	 *
	 * @since 20.0.0
	 * @var Plugin_Upgrader[]
	 */
	private $upgraders = array();

	/**
	 * The upgrader that switches maintenance mode.
	 *
	 * @since 20.0.0
	 * @var Plugin_Upgrader|null
	 */
	private $maintenance = null;

	/**
	 * Load WordPress' upgrader classes.
	 *
	 * @since 20.0.0
	 */
	private function load() {
		require_once ABSPATH . 'wp-admin/includes/file.php';
		require_once ABSPATH . 'wp-admin/includes/plugin.php';
		require_once ABSPATH . 'wp-admin/includes/misc.php';
		require_once ABSPATH . 'wp-admin/includes/class-wp-upgrader.php';
	}

	/**
	 * Whether WordPress can write the plugin folders without asking for FTP details.
	 *
	 * @since 20.0.0
	 * @return bool
	 */
	public function can_write() {
		$this->load();
		ob_start();
		$credentials = request_filesystem_credentials( '', '', false, WP_PLUGIN_DIR, null, true );
		ob_end_clean();
		return false !== $credentials && WP_Filesystem( $credentials, WP_PLUGIN_DIR, true );
	}

	/**
	 * Before the first step: maintenance mode, so a visit during the copy gets WordPress'
	 * "Briefly unavailable" page instead of half a plugin (WordPress does the same for automatic
	 * updates).
	 *
	 * @since 20.0.0
	 */
	public function begin() {
		$this->load();
		if ( ! $this->can_write() ) {
			return;
		}
		$this->maintenance = new Plugin_Upgrader( new WP_Ajax_Upgrader_Skin() );
		$this->maintenance->init();
		$this->maintenance->maintenance_mode( true );
	}

	/**
	 * After the last step.
	 *
	 * @since 20.0.0
	 */
	public function end() {
		if ( $this->maintenance ) {
			$this->maintenance->maintenance_mode( false );
			$this->maintenance = null;
		}
	}

	/**
	 * Put a package in place of an installed plugin.
	 *
	 * @since 20.0.0
	 * @param string $file    Plugin file, like wp-recipe-maker/wp-recipe-maker.php.
	 * @param string $package Address of the zip.
	 * @return true|WP_Error
	 */
	public function install( $file, $package ) {
		$this->load();
		if ( ! $this->can_write() ) {
			return new WP_Error( 'wprm_go_back_filesystem', __( 'WordPress can\'t write to the plugin folder.', 'wp-recipe-maker' ) );
		}

		$skin = new WP_Ajax_Upgrader_Skin();
		$upgrader = new Plugin_Upgrader( $skin );
		$upgrader->init();
		$upgrader->upgrade_strings();

		$folder = dirname( $file );
		$checked = false;
		// The zip's folder gets the name of the installed plugin's folder, so the active plugin's
		// file stays where WordPress looks for it. Then the unpacked files are checked, before
		// WordPress moves the installed folder away: a WP_Error here leaves the site as it was.
		$rename = function( $source, $remote_source, $upgrader_object, $hook_extra = array() ) use ( $file, $folder, &$checked ) {
			global $wp_filesystem;
			if ( is_wp_error( $source ) || ! isset( $hook_extra['plugin'] ) || $hook_extra['plugin'] !== $file ) {
				return $source;
			}
			$wanted = trailingslashit( $remote_source ) . $folder . '/';
			if ( untrailingslashit( $source ) !== untrailingslashit( $wanted ) && ! $wp_filesystem->move( $source, $wanted, true ) ) {
				return new WP_Error( 'wprm_go_back_rename', __( 'The downloaded plugin could not be prepared.', 'wp-recipe-maker' ) );
			}
			$check = self::check_package( $wanted, trailingslashit( $wp_filesystem->wp_plugins_dir() ) . $folder . '/', $file, $wp_filesystem );
			if ( is_wp_error( $check ) ) {
				return $check;
			}
			$checked = true;
			return $wanted;
		};

		add_filter( 'upgrader_source_selection', $rename, 10, 4 );
		add_filter( 'upgrader_clear_destination', array( $upgrader, 'delete_old_plugin' ), 10, 4 );

		$result = $upgrader->run( array(
			'package' => $package,
			'destination' => WP_PLUGIN_DIR,
			'clear_destination' => true,
			'clear_working' => true,
			'hook_extra' => array(
				'plugin' => $file,
				'type' => 'plugin',
				'action' => 'update',
				'temp_backup' => array(
					'slug' => $folder,
					'src' => WP_PLUGIN_DIR,
					'dir' => 'plugins',
				),
			),
		) );

		remove_filter( 'upgrader_source_selection', $rename, 10 );
		remove_filter( 'upgrader_clear_destination', array( $upgrader, 'delete_old_plugin' ), 10 );

		$this->upgraders[ $file ] = $upgrader;
		wp_clean_plugins_cache( true );

		$error = false;
		if ( is_wp_error( $result ) ) {
			$error = $result;
		} elseif ( $skin->get_errors()->has_errors() ) {
			$error = $skin->get_errors();
		} elseif ( ! $result ) {
			$error = new WP_Error( 'wprm_go_back_install', __( 'The update did not finish.', 'wp-recipe-maker' ) );
		} elseif ( WPRM_Go_Back::TARGET !== $this->version_on_disk( $file ) ) {
			// The second check: the plugin on disk must now be the version asked for.
			$error = new WP_Error( 'wprm_go_back_version', __( 'The installed files are not the expected version.', 'wp-recipe-maker' ) );
		}

		if ( $error ) {
			// The old folder back now, while maintenance mode is still on, instead of on shutdown.
			// WordPress' own call on shutdown then finds no backup and does nothing. Only when the
			// package passed check_package(): before that, WordPress didn't move anything.
			if ( $checked ) {
				if ( array_intersect( array( 'fs_temp_backup_mkdir', 'fs_temp_backup_move' ), $error->get_error_codes() ) ) {
					// WordPress could not make its backup copy and left the installed folder as it
					// was. What is in the backup folder may be half a copy: nothing is put back
					// from it, now or by WordPress on shutdown.
					remove_action( 'shutdown', array( $upgrader, 'restore_temp_backup' ) );
				} else {
					$this->restore( $file );
				}
			}
			return $error;
		}

		return true;
	}

	/**
	 * Check unpacked files before they replace an installed plugin: the main file is there, its
	 * version is the target, and for the paid plugin the edition is the installed one (the rule of
	 * WP_Recipe_Maker_Premium::define_constants(): addons-elite is Elite, else addons-pro is Pro,
	 * else Premium).
	 *
	 * @since 20.0.0
	 * @param string             $source     Unpacked folder, with a trailing slash.
	 * @param string             $installed  Installed plugin's folder, with a trailing slash.
	 * @param string             $file       Plugin file, like wp-recipe-maker/wp-recipe-maker.php.
	 * @param WP_Filesystem_Base $filesystem WordPress' filesystem.
	 * @return true|WP_Error
	 */
	public static function check_package( $source, $installed, $file, $filesystem ) {
		$wrong = new WP_Error( 'wprm_go_back_package', __( 'The download was not the expected plugin.', 'wp-recipe-maker' ) );

		$main = $source . basename( $file );
		$contents = $filesystem->exists( $main ) ? $filesystem->get_contents( $main ) : false;
		if ( ! is_string( $contents ) ) {
			return $wrong;
		}
		// The Version header, as get_file_data() reads it (first 8 KB).
		if ( ! preg_match( '/^(?:[ \t]*<\?php)?[ \t\/*#@]*Version:(.*)$/mi', substr( $contents, 0, 8192 ), $match ) || WPRM_Go_Back::TARGET !== trim( _cleanup_header_comment( $match[1] ) ) ) {
			return $wrong;
		}

		if ( 'wp-recipe-maker-premium.php' === basename( $file ) ) {
			$edition = function( $folder ) use ( $filesystem ) {
				if ( $filesystem->exists( $folder . 'addons-elite' ) ) {
					return 'elite';
				}
				return $filesystem->exists( $folder . 'addons-pro' ) ? 'pro' : 'premium';
			};
			if ( $edition( $source ) !== $edition( $installed ) ) {
				return $wrong;
			}
		}

		return true;
	}

	/**
	 * The version in a plugin's main file on disk now, false when the file is missing or has no
	 * version.
	 *
	 * @since 20.0.0
	 * @param string $file Plugin file.
	 * @return string|false
	 */
	public function version_on_disk( $file ) {
		require_once ABSPATH . 'wp-admin/includes/plugin.php';
		wp_clean_plugins_cache( true );
		clearstatcache();
		$path = WP_PLUGIN_DIR . '/' . $file;
		if ( ! is_readable( $path ) ) {
			return false;
		}
		$data = get_plugin_data( $path, false, false );
		return ! empty( $data['Version'] ) ? $data['Version'] : false;
	}

	/**
	 * Put back the folder an install() of this request replaced. Nothing happens when there is no
	 * backup (WordPress' restore_temp_backup() then returns true): the caller reads the disk.
	 *
	 * @since 20.0.0
	 * @param string $file Plugin file.
	 * @return true|WP_Error
	 */
	public function restore( $file ) {
		if ( ! isset( $this->upgraders[ $file ] ) || ! method_exists( $this->upgraders[ $file ], 'restore_temp_backup' ) ) {
			return new WP_Error( 'wprm_go_back_restore', __( 'There is no copy to put back.', 'wp-recipe-maker' ) );
		}
		$result = $this->upgraders[ $file ]->restore_temp_backup( array(
			array(
				'slug' => dirname( $file ),
				'src' => WP_PLUGIN_DIR,
				'dir' => 'plugins',
			),
		) );
		wp_clean_plugins_cache( true );
		return true === $result ? true : ( is_wp_error( $result ) ? $result : new WP_Error( 'wprm_go_back_restore', __( 'The copy could not be put back.', 'wp-recipe-maker' ) ) );
	}
}
