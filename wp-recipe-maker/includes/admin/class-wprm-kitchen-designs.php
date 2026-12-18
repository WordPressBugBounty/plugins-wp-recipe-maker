<?php
/**
 * Kitchen links and the recipe designs promoted in wp-admin.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin
 */

/**
 * Kitchen links and the recipe designs promoted in wp-admin.
 *
 * The designs and their thumbnails ship with the plugin, so the Templates page always has them. Kitchen's public
 * catalog (GET {origin}/api/catalog/designs) adds what it publishes since: the designs with their template package,
 * fetched by the server when the Template Editor asks for them (never while a page loads, never from cron), kept in
 * one option and drawn with the site's own recipe without installing anything. See the plan doc,
 * docs/plans/archive/20.0.0-template-editor.md, "Kitchen designs drawn live".
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Kitchen_Designs {

	/**
	 * Option holding the last copy of Kitchen's catalog (not autoloaded).
	 *
	 * @since 20.0.0
	 */
	const CATALOG_OPTION = 'wprm_kitchen_catalog';

	/**
	 * Path of Kitchen's public catalog of designs.
	 *
	 * @since 20.0.0
	 */
	const CATALOG_PATH = '/api/catalog/designs';

	/**
	 * A copy younger than this is used as it is.
	 *
	 * @since 20.0.0
	 */
	const CATALOG_FRESH = 43200; // 12 hours.

	/**
	 * After a try (failed or not), the next one waits at least this long.
	 *
	 * @since 20.0.0
	 */
	const CATALOG_RETRY = 900; // 15 minutes.

	/**
	 * Seconds to wait for Kitchen.
	 *
	 * @since 20.0.0
	 */
	const CATALOG_TIMEOUT = 5;

	/**
	 * Reference of a Kitchen design for the editor's render routes.
	 *
	 * @since 20.0.0
	 */
	const REFERENCE_PREFIX = 'kitchen:';

	/**
	 * Register actions and filters.
	 *
	 * @since 20.0.0
	 */
	public static function init() {
		// After WPRM_Assets::enqueue_admin() (priority 1) has enqueued the settings script.
		add_action( 'admin_enqueue_scripts', array( __CLASS__, 'localize_settings' ), 20 );
	}

	/**
	 * Kitchen data shared by the admin pages that link to Kitchen.
	 *
	 * Links to Kitchen only work with a valid origin. Without a connected site they lead to the plugin's own
	 * WPRM Kitchen page instead.
	 *
	 * @since 20.0.0
	 * @return array
	 */
	public static function get_kitchen() {
		$kitchen_origin = WPRM_Kitchen_Client::get_origin();
		$kitchen_url = is_wp_error( $kitchen_origin ) ? '' : $kitchen_origin;
		$kitchen_connection_id = $kitchen_url ? WPRM_Api_App_Kitchen::get_connection_id() : '';

		return array(
			'url' => $kitchen_url,
			'connected' => '' !== $kitchen_connection_id,
			'connection_id' => $kitchen_connection_id,
			'page_url' => admin_url( 'admin.php?page=wprm_kitchen' ),
		);
	}

	/**
	 * Recipe designs from Kitchen to show in the Template Editor, free ones first.
	 *
	 * @since 20.0.0
	 * @return array List of designs with name, slug, premium, template_id and image.
	 */
	public static function get_designs() {
		$designs = array(
			// The template ID is the design's ID in Kitchen. Birch, Pebble and Dune go live there with the 20.0.0 release.
			array(
				'name' => 'Birch',
				'slug' => 'birch',
				'premium' => false,
				'template_id' => '52f493e5-142f-479d-8fc4-55a95871e362',
			),
			array(
				'name' => 'Pebble',
				'slug' => 'pebble',
				'premium' => false,
				'template_id' => 'f4f82657-dbb0-455f-992e-acaefccd1587',
			),
			array(
				'name' => 'Dune',
				'slug' => 'dune',
				'premium' => false,
				'template_id' => 'd950b339-a509-4e0f-a1f8-758feda6480e',
			),
			array(
				'name' => 'Atelier',
				'slug' => 'atelier',
				'premium' => true,
				'template_id' => 'a737cb1a-b52b-4eee-a977-6b75d09c02fa',
			),
			array(
				'name' => 'Citrus',
				'slug' => 'citrus',
				'premium' => true,
				'template_id' => 'e7114398-3886-4f2f-82e3-4ae796ba731c',
			),
			array(
				'name' => 'Gallery',
				'slug' => 'gallery',
				'premium' => true,
				'template_id' => 'b99268d3-9996-4786-8fe5-f10223a21556',
			),
		);

		foreach ( $designs as $index => $design ) {
			$designs[ $index ]['image'] = WPRM_URL . 'assets/images/kitchen/' . $design['slug'] . '.jpg';
		}

		/**
		 * Filter the Kitchen recipe designs promoted in the Template Editor.
		 *
		 * @since 20.0.0
		 * @param array $designs Designs with name, slug, premium (bool), template_id (Kitchen template ID, can be empty) and image (URL).
		 */
		$designs = apply_filters( 'wprm_kitchen_designs', $designs );

		return self::sanitize_designs( $designs );
	}

	/**
	 * Keep only complete designs, in the shape the Template Editor expects.
	 *
	 * @since 20.0.0
	 * @param mixed $designs Designs to sanitize.
	 * @return array
	 */
	private static function sanitize_designs( $designs, $catalog = false ) {
		$sanitized = array();

		if ( ! is_array( $designs ) ) {
			return $sanitized;
		}

		foreach ( $designs as $design ) {
			if ( ! is_array( $design ) ) {
				continue;
			}

			// Text only: a filter could pass anything, and esc_url_raw() fails on an array.
			$text = array();
			foreach ( array( 'name', 'slug', 'image', 'template_id' ) as $key ) {
				$text[ $key ] = isset( $design[ $key ] ) && is_string( $design[ $key ] ) ? $design[ $key ] : '';
			}

			$name = sanitize_text_field( $text['name'] );
			$slug = sanitize_key( $text['slug'] );
			$image = esc_url_raw( $text['image'], array( 'http', 'https' ) );
			$template_id = sanitize_text_field( $text['template_id'] );
			// Drawn live: only a design of Kitchen's catalog, by its own template ID.
			$reference = $catalog && isset( $design['reference'] ) && self::REFERENCE_PREFIX . $template_id === $design['reference'] && self::reference_id( $design['reference'] ) ? $design['reference'] : '';

			// Without a picture only a design that is drawn live can show.
			if ( ! $name || ! $slug || ( ! $image && ! $reference ) ) {
				continue;
			}

			$entry = array(
				'name' => $name,
				'slug' => $slug,
				'premium' => ! empty( $design['premium'] ),
				'template_id' => $template_id,
				'image' => $image,
			);
			if ( $catalog ) {
				$entry['reference'] = $reference;
				$entry['description'] = isset( $design['description'] ) && is_string( $design['description'] ) ? sanitize_textarea_field( $design['description'] ) : '';
				$entry['release'] = isset( $design['release'] ) && is_string( $design['release'] ) ? sanitize_text_field( $design['release'] ) : '';
				$entry['type'] = isset( $design['type'] ) && in_array( $design['type'], array( 'recipe', 'snippet', 'roundup', 'favorites' ), true ) ? $design['type'] : 'recipe';
				$entry['needsPremium'] = $reference && ! empty( $design['needsPremium'] );
			}
			$sanitized[] = $entry;
		}

		return $sanitized;
	}

	/**
	 * The designs for the Template Editor's Templates page: Kitchen's catalog when there is a copy of it (its list is
	 * the truth then), otherwise the designs that ship with the plugin. Never the packages themselves: the editor
	 * draws a design through the render routes with its reference.
	 *
	 * @since 20.0.0
	 * Each design says whether it needs Premium on this site (needsPremium) and whether this site can add it now
	 * (installable: the catalog copy holds its package and nothing it needs is missing). A shipped design never
	 * can: the plugin ships its picture, not its package.
	 *
	 * @param bool $fetch Whether Kitchen may be asked (an old or missing copy). False while a page loads.
	 * @return array { designs, source: kitchen|shipped }.
	 */
	public static function get_editor_designs( $fetch = false ) {
		$catalog = self::get_catalog( $fetch );
		$premium_active = WPRM_Addons::is_active( 'premium' );
		if ( ! is_array( $catalog['designs'] ) ) {
			return array(
				'designs' => array_map( function( $design ) use ( $premium_active ) {
					$design['needsPremium'] = $design['premium'] && ! $premium_active;
					$design['installable'] = false;
					return $design;
				}, self::get_designs() ),
				'source' => 'shipped',
			);
		}

		$shipped = array();
		foreach ( self::get_designs() as $design ) {
			if ( $design['template_id'] ) {
				$shipped[ $design['template_id'] ] = $design;
			}
		}
		$designs = array();
		foreach ( $catalog['designs'] as $design ) {
			// The picture the plugin ships for the same design, never Kitchen's: the browser asks Kitchen for nothing to
			// show these cards. A design without one shows a placeholder until it is drawn live.
			$image = isset( $shipped[ $design['template_id'] ] ) ? $shipped[ $design['template_id'] ]['image'] : '';
			$designs[] = array(
				'name' => $design['name'],
				'slug' => $design['slug'],
				'premium' => $design['premium'],
				'template_id' => $design['template_id'],
				'image' => $image,
				'description' => $design['description'],
				'type' => $design['type'],
				// The release, so a picture drawn of an older one is not shown for it.
				'release' => $design['release']['id'],
				// Drawn live with the site's recipes through the render routes.
				'reference' => self::REFERENCE_PREFIX . $design['template_id'],
				'needsPremium' => $design['premium'] && ! $premium_active,
			);
		}

		/** This filter is documented in get_designs(). */
		$designs = apply_filters( 'wprm_kitchen_designs', $designs );

		$designs = array_map( function( $design ) use ( $premium_active ) {
			// A design a filter added without a reference is shown as its picture only.
			if ( ! $design['reference'] ) {
				$design['needsPremium'] = $design['premium'] && ! $premium_active;
			}
			$design['installable'] = $design['reference'] && ! $design['needsPremium'];
			return $design;
		}, self::sanitize_designs( $designs, true ) );

		return array(
			'designs' => $designs,
			'source' => 'kitchen',
		);
	}

	/**
	 * The copy of Kitchen's catalog: used as it is while fresh, fetched again when old (when allowed).
	 *
	 * @since 20.0.0
	 * @param bool $fetch Whether Kitchen may be asked.
	 * @return array { fetchedAt, triedAt, version, designs: checked designs, or null without a copy }.
	 */
	public static function get_catalog( $fetch = false ) {
		$stored = get_option( self::CATALOG_OPTION, false );
		$catalog = array(
			'fetchedAt' => 0,
			'triedAt' => 0,
			'version' => '',
			'designs' => null,
		);
		if ( is_array( $stored ) ) {
			$catalog = array_merge( $catalog, array_intersect_key( $stored, $catalog ) );
		}
		if ( ! is_array( $catalog['designs'] ) ) {
			$catalog['designs'] = null;
		}

		$now = time();
		// A copy checked by another version of the plugin is checked again: the designs it can use differ.
		$fresh = null !== $catalog['designs'] && WPRM_VERSION === $catalog['version'] && $now - intval( $catalog['fetchedAt'] ) < self::CATALOG_FRESH;
		if ( $fresh || ! $fetch || $now - intval( $catalog['triedAt'] ) < self::CATALOG_RETRY ) {
			return $catalog;
		}

		$catalog['triedAt'] = $now;
		$designs = self::fetch_catalog();
		if ( ! is_wp_error( $designs ) ) {
			$catalog['designs'] = $designs;
			$catalog['fetchedAt'] = $now;
			$catalog['version'] = WPRM_VERSION;
		}
		// After a failure the old copy (if any) stays in use; the next try is no sooner than CATALOG_RETRY.
		update_option( self::CATALOG_OPTION, $catalog, false );
		return $catalog;
	}

	/**
	 * Ask Kitchen for its catalog and keep the designs that pass every check.
	 *
	 * Nothing about the site is sent: no cookies, and a plain user agent instead of WordPress's own (which names the
	 * site's address).
	 *
	 * @since 20.0.0
	 * @return array|WP_Error Checked designs.
	 */
	public static function fetch_catalog() {
		$origin = WPRM_Kitchen_Client::get_request_origin();
		if ( is_wp_error( $origin ) ) {
			return $origin;
		}
		$response = wp_safe_remote_get( $origin . self::CATALOG_PATH, array(
			'timeout' => self::CATALOG_TIMEOUT,
			'redirection' => 2,
			'user-agent' => 'WP Recipe Maker/' . WPRM_VERSION,
			'headers' => array( 'Accept' => 'application/json' ),
			'limit_response_size' => 4 * MB_IN_BYTES,
		) );
		if ( is_wp_error( $response ) ) {
			return $response;
		}
		if ( 200 !== intval( wp_remote_retrieve_response_code( $response ) ) ) {
			return new WP_Error( 'wprm_kitchen_catalog', 'Kitchen did not answer with its catalog.' );
		}
		$body = json_decode( wp_remote_retrieve_body( $response ), true );
		if ( ! is_array( $body ) || 1 !== ( isset( $body['formatVersion'] ) ? $body['formatVersion'] : null ) || ! isset( $body['designs'] ) || ! is_array( $body['designs'] ) ) {
			return new WP_Error( 'wprm_kitchen_catalog', 'Kitchen\'s catalog is not in a format this version knows.' );
		}
		$designs = array();
		$seen = array();
		foreach ( $body['designs'] as $entry ) {
			$design = self::check_design( $entry );
			if ( $design && ! isset( $seen[ $design['template_id'] ] ) ) {
				$seen[ $design['template_id'] ] = true;
				$designs[] = $design;
			}
		}
		return $designs;
	}

	/**
	 * Check one design of Kitchen's catalog. Its package must pass the checks an install applies (format,
	 * algorithm, checksum, fonts this plugin has, a known type, safe markup, this plugin's version), without the
	 * Premium entitlement: a Premium design is drawn on a free site too, without its Premium parts.
	 *
	 * @since 20.0.0
	 * @param mixed $entry Entry of the catalog.
	 * @return array|false Design as kept, or false when it fails a check.
	 */
	public static function check_design( $entry ) {
		if ( ! is_array( $entry ) ) {
			return false;
		}
		$uuid = '/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/';
		$template_id = isset( $entry['templateId'] ) && is_string( $entry['templateId'] ) ? $entry['templateId'] : '';
		$name = isset( $entry['name'] ) && is_string( $entry['name'] ) ? sanitize_text_field( $entry['name'] ) : '';
		if ( ! preg_match( $uuid, $template_id ) || '' === $name || ! isset( $entry['premium'] ) || ! is_bool( $entry['premium'] ) ) {
			return false;
		}
		$description = isset( $entry['description'] ) && is_string( $entry['description'] ) ? sanitize_textarea_field( $entry['description'] ) : '';
		$image = isset( $entry['previewUrl'] ) && is_string( $entry['previewUrl'] ) ? esc_url_raw( $entry['previewUrl'], array( 'https', 'http' ) ) : '';

		$release = isset( $entry['release'] ) && is_array( $entry['release'] ) ? $entry['release'] : array();
		$release_id = isset( $release['id'] ) && is_string( $release['id'] ) ? $release['id'] : '';
		if ( ! preg_match( $uuid, $release_id ) ) {
			return false;
		}
		$release = array(
			'id' => $release_id,
			'releaseVersion' => isset( $release['releaseVersion'] ) && is_string( $release['releaseVersion'] ) ? sanitize_text_field( $release['releaseVersion'] ) : null,
			'releasedAt' => isset( $release['releasedAt'] ) && is_string( $release['releasedAt'] ) ? sanitize_text_field( $release['releasedAt'] ) : '',
		);

		$package = isset( $entry['package'] ) ? WPRM_Template_Package::validate( $entry['package'], false ) : false;
		if ( ! is_array( $package ) || $template_id !== $package['template_id'] || $release_id !== $package['version_id'] || $entry['premium'] !== $package['template']['premium'] || ! in_array( $package['template']['type'], array( 'recipe', 'snippet', 'roundup', 'favorites' ), true ) ) {
			return false;
		}

		return array(
			'template_id' => $template_id,
			'name' => $name,
			'slug' => $package['template']['slug'],
			'type' => $package['template']['type'],
			'premium' => $entry['premium'],
			'description' => $description,
			'image' => $image,
			'release' => $release,
			'package' => $package,
		);
	}

	/**
	 * A Kitchen design of the cached catalog as a template to draw: never saved, never in the site's list of
	 * templates. On a site without Premium a Premium design is drawn without its Premium parts.
	 *
	 * @since 20.0.0
	 * @param string $reference Reference ("kitchen:<templateId>").
	 * @return array|WP_Error Template (mode modern, location database), or an error.
	 */
	public static function get_preview_template( $reference ) {
		$template_id = self::reference_id( $reference );
		$catalog = $template_id ? self::get_catalog( false ) : array( 'designs' => null );
		$found = null;
		foreach ( is_array( $catalog['designs'] ) ? $catalog['designs'] : array() as $design ) {
			if ( $design['template_id'] === $template_id ) {
				$found = $design;
			}
		}
		if ( ! $found ) {
			return new WP_Error( 'wprm_template_missing', __( 'This WPRM Kitchen design cannot be shown.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
		}
		// Checked again: the copy was checked when it was fetched, and is used as it is now.
		$package = WPRM_Template_Package::validate( $found['package'], false );
		if ( is_wp_error( $package ) ) {
			return new WP_Error( 'wprm_template_missing', __( 'This WPRM Kitchen design cannot be shown.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
		}
		$template = $package['template'];
		return array(
			'mode' => 'modern',
			'location' => 'database',
			'slug' => $template['slug'],
			'name' => $template['name'],
			'type' => $template['type'],
			'premium' => $template['premium'] && WPRM_Addons::is_active( 'premium' ),
			'custom' => false,
			'html' => $template['html'],
			'css' => $template['css'],
			'fonts' => $template['fonts'],
			'kitchenPreview' => $template_id,
		);
	}

	/**
	 * Add one design of the cached Kitchen catalog to this site ("Add to my site" in the Template
	 * Editor, "Use this look" in the onboarding). Only the design's Kitchen template ID comes from
	 * the browser: the package is the one in the catalog copy, checked as a Kitchen install
	 * checks it (format, checksum, fonts, safe markup, minimum versions, and a Premium design
	 * needs Premium), and installed through WPRM_Template_Store::import(), so the template carries
	 * its Kitchen template and version IDs. Kitchen's own inventory sync finds it by those; nothing
	 * is sent to Kitchen. A design the site has already is returned instead of a second copy.
	 *
	 * The caller checks manage_options; this checks the Kitchen connection on the server.
	 *
	 * @since 20.0.0
	 * @param mixed $template_id Kitchen template ID.
	 * @return array|WP_Error { slug, name, templateId, added: false when the site had it }.
	 */
	public static function install( $template_id ) {
		$template_id = is_string( $template_id ) ? strtolower( $template_id ) : '';
		if ( ! preg_match( '/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/', $template_id ) ) {
			return new WP_Error( 'wprm_kitchen_design_unknown', __( 'This WPRM Kitchen design is not available. Reload the page and try again.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
		}
		if ( ! class_exists( 'WPRM_Api_App_Kitchen' ) || '' === WPRM_Api_App_Kitchen::get_connection_id() ) {
			return new WP_Error( 'wprm_kitchen_not_connected', __( 'Connect this site to WPRM Kitchen first.', 'wp-recipe-maker' ), array( 'status' => 409 ) );
		}

		// One install of a design at a time: a second request waits and finds the first one's template.
		$lock = 'kitchen_design_' . md5( $template_id );
		if ( ! WPRM_Lock::acquire( $lock, 10 ) ) {
			return new WP_Error( 'wprm_kitchen_design_busy', __( 'This design is being added already. Try again in a moment.', 'wp-recipe-maker' ), array( 'status' => 409 ) );
		}
		try {
			$installed = self::find_installed( $template_id );
			if ( $installed ) {
				return array(
					'slug' => $installed['slug'],
					'name' => $installed['name'],
					'templateId' => $template_id,
					'added' => false,
				);
			}

			$found = null;
			$catalog = self::get_catalog( false );
			foreach ( is_array( $catalog['designs'] ) ? $catalog['designs'] : array() as $design ) {
				if ( $design['template_id'] === $template_id ) {
					$found = $design;
				}
			}
			if ( ! $found ) {
				return new WP_Error( 'wprm_kitchen_design_unknown', __( 'This WPRM Kitchen design is not available. Reload the page and try again.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
			}
			// The checks of a Kitchen install, with the entitlement: a Premium design needs Premium.
			$package = WPRM_Template_Package::validate( $found['package'], true );
			if ( is_wp_error( $package ) ) {
				if ( $found['premium'] && ! WPRM_Addons::is_active( 'premium' ) ) {
					return new WP_Error( 'wprm_kitchen_design_premium', __( 'This design needs WP Recipe Maker Premium.', 'wp-recipe-maker' ), array( 'status' => 403 ) );
				}
				return new WP_Error( $package->get_error_code(), $package->get_error_message(), array( 'status' => 422 ) );
			}
			$result = WPRM_Template_Store::import( array(
				'operation_id' => wp_generate_uuid4(),
				'issued_at' => time(),
				'package' => $package,
			) );
			if ( is_wp_error( $result ) ) {
				return $result;
			}
			WPRM_Template_Manager::reset_cache();
			return array(
				'slug' => $result['slug'],
				'name' => $result['name'],
				'templateId' => $template_id,
				'added' => true,
			);
		} finally {
			WPRM_Lock::release( $lock );
		}
	}

	/**
	 * The template on this site that was installed from a Kitchen design.
	 *
	 * @since 20.0.0
	 * @param string $template_id Kitchen template ID.
	 * @return array|false Template, or false.
	 */
	public static function find_installed( $template_id ) {
		WPRM_Template_Manager::reset_cache();
		foreach ( WPRM_Template_Manager::get_templates()['modern'] as $template ) {
			if ( isset( $template['kitchen']['template_id'] ) && $template_id === $template['kitchen']['template_id'] ) {
				return $template;
			}
		}
		return false;
	}

	/**
	 * The Kitchen template ID in a design reference.
	 *
	 * @since 20.0.0
	 * @param mixed $reference Reference.
	 * @return string Template ID, or '' when it is not a design reference.
	 */
	public static function reference_id( $reference ) {
		if ( ! is_string( $reference ) || 0 !== strpos( $reference, self::REFERENCE_PREFIX ) ) {
			return '';
		}
		$id = substr( $reference, strlen( self::REFERENCE_PREFIX ) );
		return preg_match( '/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/', $id ) ? $id : '';
	}

	/**
	 * Make the Kitchen data available on the settings page.
	 *
	 * @since 20.0.0
	 */
	public static function localize_settings() {
		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : false;

		if ( $screen && 'wp-recipe-maker_page_wprm_settings' === $screen->id && wp_script_is( 'wprm-admin-settings', 'enqueued' ) ) {
			wp_localize_script( 'wprm-admin-settings', 'wprm_admin_settings_kitchen', self::get_kitchen() );
		}
	}
}

WPRM_Kitchen_Designs::init();
