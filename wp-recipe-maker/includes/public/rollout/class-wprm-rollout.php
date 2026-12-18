<?php
/**
 * The versions of both plugins and what to say when they don't go together.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/rollout
 */

/**
 * docs/plans/archive/20.0.0-rollout.md, part 6 (cases A and B; case C is shown by the paid plugin).
 *
 * Everything that depends on the versions or the licence reads them through versions(), one
 * function with a filter, so checks and a test site can pass any combination.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/rollout
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Rollout {

	/**
	 * Where a licence is renewed when its key is not known. OPEN: the owner may prefer another page.
	 *
	 * @since 20.0.0
	 */
	const RENEW_URL = 'https://bootstrapped.ventures/account/';

	/**
	 * The action behind case A's update button (admin-post.php).
	 *
	 * @since 20.0.0
	 */
	const UPDATE_ACTION = 'wprm_rollout_update_paid';

	/**
	 * The shop the paid plugin's updater asks (WPRMP_License::$store).
	 *
	 * @since 20.0.0
	 */
	const STORE_URL = 'https://bootstrapped.ventures';

	/**
	 * The shop's item ids per edition (as WPRMP_License has them).
	 *
	 * @since 20.0.0
	 */
	const ITEM_IDS = array(
		'premium' => 4684,
		'pro' => 23292,
		'elite' => 23343,
	);

	/**
	 * Register actions and filters.
	 *
	 * @since 20.0.0
	 */
	public static function init() {
		add_action( 'wprm_init', array( __CLASS__, 'protect_recipe_data' ), 20 );
		add_action( 'admin_notices', array( __CLASS__, 'admin_notice' ) );
		add_action( 'network_admin_notices', array( __CLASS__, 'admin_notice' ) );
		add_action( 'admin_post_' . self::UPDATE_ACTION, array( __CLASS__, 'update_paid' ) );
		add_filter( 'wprm_localize_admin', array( __CLASS__, 'localize_admin' ) );
	}

	/**
	 * The old paid plugin skips its recipe filters when Free updates first.
	 * When paid updated first, it marked partial rating totals for a recount.
	 *
	 * @since 20.0.0
	 */
	public static function protect_recipe_data() {
		if ( ! WPRM_Addons::is_active( 'premium' ) ) {
			require_once WPRM_DIR . 'includes/public/class-wprm-inactive-instruction-images.php';
		} elseif ( ! empty( wp_load_alloptions()['wprm_recount_after_upgrade'] ) ) {
			add_action( 'init', array( __CLASS__, 'recount_ratings' ), 99 );
		}
	}

	/**
	 * Repair a bounded number per request. Keep the marker on private recipes until
	 * someone who can read them visits the site.
	 *
	 * @since 20.0.0
	 */
	public static function recount_ratings() {
		global $wpdb;
		// Once only non-public recipes remain, retry on an administrator's visit
		// instead of querying inaccessible posts on every public page.
		if ( 'admin' === get_option( 'wprm_recount_after_upgrade' ) && ! current_user_can( 'manage_options' ) ) {
			return;
		}
		$ids = $wpdb->get_col( $wpdb->prepare(
			"SELECT pm.post_id FROM {$wpdb->postmeta} pm INNER JOIN {$wpdb->posts} p ON p.ID = pm.post_id
			WHERE pm.meta_key = '_wprm_recount_after_upgrade' AND p.post_type = %s
			ORDER BY p.post_status = 'publish' DESC, pm.meta_id LIMIT 10",
			WPRM_POST_TYPE
		) );
		$recounted = 0;
		foreach ( $ids as $id ) {
			if ( WPRM_Recipe_Manager::get_recipe( $id ) ) {
				WPRM_Rating::update_recipe_rating( $id );
				WPRM_Recipe_Manager::invalidate_recipe( $id );
				delete_post_meta( $id, '_wprm_recount_after_upgrade' );
				++$recounted;
			}
		}
		if ( ! $ids && ! $wpdb->last_error ) {
			delete_option( 'wprm_recount_after_upgrade' );
		} elseif ( $ids && ! $recounted ) {
			update_option( 'wprm_recount_after_upgrade', 'admin', true );
		}
	}

	/**
	 * The versions of both plugins and the paid plugin's licence.
	 *
	 * - free, free_file: WP Recipe Maker's version and plugin file.
	 * - paid, paid_file: the paid plugin's version and plugin file, false and '' without it.
	 * - paid_required: the paid version this Free needs (WPRM_PREMIUM_VERSION_REQUIRED).
	 * - edition: premium, pro or elite ('' without the paid plugin).
	 * - licence: the licence status the paid plugin stored ('valid', 'expired', 'inactive', …).
	 * - licence_key: the key, for the shop.
	 *
	 * @since 20.0.0
	 * @return array
	 */
	public static function versions() {
		$paid = defined( 'WPRMP_VERSION' ) ? WPRMP_VERSION : false;
		$edition = defined( 'WPRMP_BUNDLE' ) ? strtolower( WPRMP_BUNDLE ) : '';
		$licence = '';
		$key = '';

		if ( $paid && $edition && class_exists( 'WPRMP_License' ) ) {
			if ( method_exists( 'WPRMP_License', 'get_license_status' ) ) {
				$licence = WPRMP_License::get_license_status( $edition );
			}
			$key = WPRM_Settings::get( 'license_' . $edition );
		}

		$versions = array(
			'free' => WPRM_VERSION,
			'free_file' => plugin_basename( WPRM_DIR . 'wp-recipe-maker.php' ),
			'paid' => $paid,
			'paid_file' => $paid && defined( 'WPRMP_DIR' ) ? plugin_basename( WPRMP_DIR . 'wp-recipe-maker-premium.php' ) : '',
			'paid_required' => WPRM_PREMIUM_VERSION_REQUIRED,
			'edition' => $edition,
			'licence' => is_string( $licence ) ? $licence : '',
			'licence_key' => is_string( $key ) ? trim( $key ) : '',
		);

		$versions = apply_filters( 'wprm_rollout_versions', $versions );
		return is_array( $versions ) ? $versions : array();
	}

	/**
	 * Which notice applies: 'A' (paid plugin too old, licence active), 'B' (too old, licence not
	 * active) or false.
	 *
	 * @since 20.0.0
	 * @param array|null $versions versions() (default: the site's).
	 * @return string|false
	 */
	public static function notice_case( $versions = null ) {
		$versions = null === $versions ? self::versions() : $versions;
		if ( empty( $versions['paid'] ) || version_compare( $versions['paid'], $versions['paid_required'], '>=' ) ) {
			return false;
		}
		return 'valid' === $versions['licence'] ? 'A' : 'B';
	}

	/**
	 * The update WordPress knows for a plugin, false when it has not seen one.
	 *
	 * @since 20.0.0
	 * @param string $file Plugin file.
	 * @return string|false Version.
	 */
	public static function known_update( $file ) {
		$updates = get_site_transient( 'update_plugins' );
		if ( $file && is_object( $updates ) && isset( $updates->response[ $file ]->new_version ) ) {
			return (string) $updates->response[ $file ]->new_version;
		}
		return false;
	}

	/**
	 * Whether WordPress knows an update of a plugin to at least a version.
	 *
	 * @since 20.0.0
	 * @param string $file     Plugin file.
	 * @param string $required Version.
	 * @return bool
	 */
	public static function offer_meets( $file, $required ) {
		$known = self::known_update( $file );
		return $known && version_compare( $known, $required, '>=' ) && self::offer_has_package( $file );
	}

	/**
	 * Whether the update WordPress knows for a plugin comes with a download. The paid plugin's
	 * updater passes on the version without one when the shop withholds it (a licence that is no
	 * longer valid for this site); WordPress then answers "Update package not available".
	 *
	 * @since 20.0.0
	 * @param string $file Plugin file.
	 * @return bool
	 */
	public static function offer_has_package( $file ) {
		$updates = get_site_transient( 'update_plugins' );
		return $file && is_object( $updates ) && ! empty( $updates->response[ $file ]->package );
	}

	/**
	 * A link with a nonce, not yet escaped: for a redirect, and for esc_url() where it is printed
	 * (wp_nonce_url() escapes for HTML, which breaks a redirect).
	 *
	 * @since 20.0.0
	 * @param string $url    Address.
	 * @param string $action Nonce action.
	 * @return string
	 */
	private static function nonce_url( $url, $action ) {
		return add_query_arg( '_wpnonce', wp_create_nonce( $action ), $url );
	}

	/**
	 * The Updates screen, without a fresh check: with force-check=1 the paid plugin forgets its
	 * updater's stored answer (WPRMP_License::clear_cache_on_force_check()), which is of no use
	 * to someone its updater doesn't answer.
	 *
	 * @since 20.0.0
	 * @return string
	 */
	public static function updates_url() {
		return ( is_multisite() ? network_admin_url( '' ) : admin_url( '' ) ) . 'update-core.php';
	}

	/**
	 * WordPress' own update of one plugin. Only for an offer that meets the version wanted
	 * (offer_meets()): WordPress installs whatever it has on offer.
	 *
	 * @since 20.0.0
	 * @param string $file Plugin file.
	 * @return string
	 */
	public static function upgrade_url( $file ) {
		$base = is_multisite() ? network_admin_url( '' ) : admin_url( '' );
		return self::nonce_url( $base . 'update.php?action=upgrade-plugin&plugin=' . rawurlencode( $file ), 'upgrade-plugin_' . $file );
	}

	/**
	 * Case A's update button: WordPress' own update when it knows an offer of the required
	 * version, otherwise update_paid(), which asks again first. The paid plugin only answers
	 * update checks of people who manage the site (WPRMP_License::edd_plugin_updater()), so
	 * anyone else goes to the Updates screen.
	 *
	 * @since 20.0.0
	 * @param array $versions versions().
	 * @return string
	 */
	public static function paid_update_url( $versions ) {
		if ( self::offer_meets( $versions['paid_file'], $versions['paid_required'] ) ) {
			return self::upgrade_url( $versions['paid_file'] );
		}
		if ( ! current_user_can( 'manage_options' ) ) {
			return self::updates_url();
		}
		return self::nonce_url( admin_url( 'admin-post.php?action=' . self::UPDATE_ACTION ), self::UPDATE_ACTION );
	}

	/**
	 * Whether plugins can't be changed from inside WordPress on this site (DISALLOW_FILE_MODS).
	 * WordPress then denies update_plugins to everyone (map_meta_cap()).
	 *
	 * @since 20.0.0
	 * @return bool
	 */
	public static function files_locked() {
		return ! wp_is_file_mod_allowed( 'capability_update_core' );
	}

	/**
	 * Whether the current person gets the notices: who may update plugins, or, where nobody may,
	 * who manages the site.
	 *
	 * @since 20.0.0
	 * @return bool
	 */
	public static function sees_notice() {
		return current_user_can( 'update_plugins' ) || ( self::files_locked() && current_user_can( 'manage_options' ) );
	}

	/**
	 * The update button of case A, when WordPress doesn't know an offer that is new enough: forget
	 * what the paid plugin's updater and WordPress stored about it, let WordPress check again, then
	 * go to WordPress' own update, or back with a sentence of notice_html() when there is still
	 * no such offer, or one without a download.
	 *
	 * @since 20.0.0
	 */
	public static function update_paid() {
		check_admin_referer( self::UPDATE_ACTION );
		if ( ! current_user_can( 'update_plugins' ) ) {
			wp_die( esc_html__( 'Sorry, you are not allowed to update plugins for this site.', 'wp-recipe-maker' ), 403 );
		}
		$back = wp_get_referer();
		wp_safe_redirect( self::update_paid_destination( $back ? $back : admin_url() ) );
		exit;
	}

	/**
	 * Where update_paid() goes.
	 *
	 * @since 20.0.0
	 * @param string $back The page the button was on.
	 * @return string
	 */
	public static function update_paid_destination( $back ) {
		$back = remove_query_arg( 'wprm-rollout-update', $back );
		$versions = self::versions();
		if ( 'A' !== self::notice_case( $versions ) ) {
			return $back;
		}
		if ( self::offer_meets( $versions['paid_file'], $versions['paid_required'] ) ) {
			return self::upgrade_url( $versions['paid_file'] );
		}
		if ( ! current_user_can( 'manage_options' ) ) {
			// The paid plugin wouldn't answer this person's check: nothing is cleared for them.
			return self::updates_url();
		}
		self::refresh_paid_offer( $versions );
		if ( self::offer_meets( $versions['paid_file'], $versions['paid_required'] ) ) {
			return self::upgrade_url( $versions['paid_file'] );
		}
		$known = self::known_update( $versions['paid_file'] );
		if ( $known && version_compare( $known, $versions['paid_required'], '>=' ) ) {
			// The version is out, the shop withholds the download.
			return add_query_arg( 'wprm-rollout-update', 'no-package', $back );
		}
		return add_query_arg( 'wprm-rollout-update', 'none', $back );
	}

	/**
	 * Ask again for the paid plugin's update. The paid plugin's updater (EDD_SL_Plugin_Updater)
	 * keeps the shop's answer for three hours in its own option, which WordPress' fresh check
	 * doesn't clear (the paid plugin clears it itself on update-core.php?force-check=1 since
	 * 10.7.1, not before). The option's name is the updater's get_cache_key(): the folder name and
	 * the licence key, beta off.
	 *
	 * @since 20.0.0
	 * @param array $versions versions().
	 */
	public static function refresh_paid_offer( $versions ) {
		$slug = dirname( $versions['paid_file'] );
		$keys = array( $versions['licence_key'] );
		if ( ! empty( $versions['edition'] ) ) {
			$keys[] = WPRM_Settings::get( 'license_' . $versions['edition'] );
		}
		foreach ( array_unique( array_filter( $keys, 'is_string' ) ) as $key ) {
			delete_option( 'edd_sl_' . md5( serialize( $slug . $key ) ) ); // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.serialize_serialize -- The updater's own key.
		}
		// The updater stops asking for an hour after a failed request.
		delete_option( 'edd_sl_failed_http_' . md5( trailingslashit( self::STORE_URL ) ) );

		// WordPress' own check, as update-core.php?force-check=1 does it. The updater adds the
		// paid plugin's offer while WordPress stores the result.
		delete_site_transient( 'update_plugins' );
		wp_update_plugins();
	}

	/**
	 * What the site's visitors miss while the paid plugin is off, by edition.
	 *
	 * @since 20.0.0
	 * @param string $edition premium, pro or elite.
	 * @return string
	 */
	private static function missing_features( $edition ) {
		switch ( $edition ) {
			case 'elite':
				return __( 'adjustable servings, the nutrition label, user ratings or collections', 'wp-recipe-maker' );
			case 'pro':
				return __( 'adjustable servings, the nutrition label, user ratings or unit conversion', 'wp-recipe-maker' );
			case 'premium':
				return __( 'adjustable servings, the nutrition label or user ratings', 'wp-recipe-maker' );
		}
		return __( 'your paid recipe features', 'wp-recipe-maker' );
	}

	/**
	 * Where "Renew licence" goes: the shop's renewal with the key, or the account page. The link
	 * carries the key, so only for people who may see it in the settings.
	 *
	 * @since 20.0.0
	 * @param array $versions versions().
	 * @return string
	 */
	public static function renew_url( $versions ) {
		$edition = isset( $versions['edition'] ) ? $versions['edition'] : '';
		// The key only for who may open the licence settings (WPRM_Api_Settings::api_required_permissions()).
		if ( ! empty( $versions['licence_key'] ) && isset( self::ITEM_IDS[ $edition ] ) && current_user_can( 'manage_options' ) ) {
			return add_query_arg( array(
				'edd_license_key' => rawurlencode( $versions['licence_key'] ),
				'download_id' => self::ITEM_IDS[ $edition ],
			), 'https://bootstrapped.ventures/checkout/' );
		}
		return self::RENEW_URL;
	}

	/**
	 * The notice of case A or B (mockup m3), as HTML. Self-contained: it shows on every admin
	 * page, where the plugin's stylesheets don't load.
	 *
	 * @since 20.0.0
	 * @param string $case     'A' or 'B'.
	 * @param array  $versions versions().
	 * @return string
	 */
	public static function notice_html( $case, $versions ) {
		// Versions in full, as the Plugins page and the changelog show them: "20.0.0", not "20".
		$required = $versions['paid_required'];
		$free = $versions['free'];
		$known = self::known_update( $versions['paid_file'] );
		$target = $known && version_compare( $known, $versions['paid_required'], '>=' ) ? $known : $versions['paid_required'];

		$text = sprintf(
			/* translators: 1: installed version of WP Recipe Maker, like 20.0.0. 2: required version of WP Recipe Maker Premium, like 20.0.0. 3: installed version of WP Recipe Maker Premium, like 10.9.3. */
			__( 'WP Recipe Maker %1$s needs WP Recipe Maker Premium %2$s or newer. This site has Premium %3$s.', 'wp-recipe-maker' ),
			$free,
			$required,
			$versions['paid']
		);
		if ( 'B' === $case ) {
			$text = sprintf(
				/* translators: 1: installed version of WP Recipe Maker, like 20.0.0. 2: required version of WP Recipe Maker Premium, like 20.0.0. 3: installed version of WP Recipe Maker Premium, like 10.9.3. */
				__( 'WP Recipe Maker %1$s needs WP Recipe Maker Premium %2$s or newer. This site has Premium %3$s, and its licence key is not active, so the update can\'t be downloaded.', 'wp-recipe-maker' ),
				$free,
				$required,
				$versions['paid']
			);
			/* translators: %s: features, like "adjustable servings, the nutrition label or user ratings". */
			$text .= ' ' . sprintf( __( 'Until then, visitors don\'t get %s.', 'wp-recipe-maker' ), self::missing_features( $versions['edition'] ) );
		} else {
			/* translators: %s: features, like "adjustable servings, the nutrition label or user ratings". */
			$text .= ' ' . sprintf( __( 'Until it is updated, visitors don\'t get %s.', 'wp-recipe-maker' ), self::missing_features( $versions['edition'] ) );
		}

		$actions = '';
		$message = '';
		if ( 'A' === $case ) {
			if ( self::files_locked() ) {
				$message = sprintf(
					/* translators: %s: required version of WP Recipe Maker Premium, like 20.0.0. */
					__( 'Plugins can\'t be updated from inside WordPress on this site. Ask whoever manages this site\'s files to update WP Recipe Maker Premium to %s.', 'wp-recipe-maker' ),
					$required
				);
			} else {
				$actions .= '<a class="button button-primary" href="' . esc_url( self::paid_update_url( $versions ) ) . '">'
					/* translators: %s: version, like 20.0.0. */
					. esc_html( sprintf( __( 'Update Premium to %s', 'wp-recipe-maker' ), $target ) ) . '</a>';
				// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Only picks a sentence.
				$asked = isset( $_GET['wprm-rollout-update'] ) ? sanitize_key( wp_unslash( $_GET['wprm-rollout-update'] ) ) : '';
				if ( 'none' === $asked ) {
					$message = sprintf(
						/* translators: %s: required version of WP Recipe Maker Premium, like 20.0.0. */
						__( 'WordPress asked again, but WP Recipe Maker Premium %s is not offered to this site yet. Try again in a few minutes. If it stays like this, contact support@bootstrapped.ventures.', 'wp-recipe-maker' ),
						$required
					);
				} elseif ( 'no-package' === $asked ) {
					$message = sprintf(
						/* translators: %s: required version of WP Recipe Maker Premium, like 20.0.0. */
						__( 'WP Recipe Maker Premium %s is out, but the shop doesn\'t hand out the download for this site\'s licence. Check the licence key in the WP Recipe Maker settings (it may have expired or not be activated for this site), or contact support@bootstrapped.ventures.', 'wp-recipe-maker' ),
						$required
					);
				}
			}
			$actions .= '<a href="' . esc_url( WPRM_Whats_New::whats_new_url() ) . '">'
				/* translators: %s: installed version of WP Recipe Maker, like 20.0.0. */
				. esc_html( sprintf( __( 'What changed in %s', 'wp-recipe-maker' ), $free ) ) . '</a>';
		} else {
			$actions .= '<a class="button button-primary" href="' . esc_url( admin_url( 'admin.php?page=wprm_settings#license-key' ) ) . '">' . esc_html__( 'Enter licence key', 'wp-recipe-maker' ) . '</a>';
			$actions .= '<a class="button wprm-icon-link" href="' . esc_url( self::renew_url( $versions ) ) . '" target="_blank" rel="noopener noreferrer">' . esc_html__( 'Renew licence', 'wp-recipe-maker' ) . ' <span class="dashicons dashicons-external" aria-hidden="true"></span><span class="screen-reader-text">' . esc_html__( '(opens in a new tab)', 'wp-recipe-maker' ) . '</span></a>';
			if ( WPRM_Go_Back::is_offered() ) {
				$actions .= '<span class="wprm-rollout-notice-or">' . esc_html__( 'or', 'wp-recipe-maker' ) . '</span>';
				$actions .= '<a href="' . esc_url( WPRM_Go_Back::page_url() ) . '" data-wprm-go-back="1">' . esc_html( WPRM_Go_Back::link_label() ) . '</a>';
			}
		}

		return self::notice_frame( 'wprm-rollout-notice-' . strtolower( $case ), __( 'Your paid recipe features are switched off', 'wp-recipe-maker' ), $text, $actions, $message );
	}

	/**
	 * The notice's frame and its styles (mockup m3).
	 *
	 * @since 20.0.0
	 * @param string $id      Element id.
	 * @param string $title   Title.
	 * @param string $text    Text.
	 * @param string $actions HTML of the actions.
	 * @param string $message A sentence under the text (why the update can't run yet, …).
	 * @return string
	 */
	public static function notice_frame( $id, $title, $text, $actions, $message = '' ) {
		$html = '<style>'
			// WPRM's full-page apps (Settings, Home) hide everything else in #wpbody-content.
			. '#wpwrap #wpbody-content>.wprm-rollout-notice{display:flex!important}'
			. '.wprm-rollout-notice{display:flex;gap:12px;padding:16px 20px!important;border:1px solid #d63638!important;border-left-width:1px!important;border-radius:2px}'
			. '.wprm-rollout-notice-icon{flex:none;color:#d63638;margin-top:1px}'
			. '.wprm-rollout-notice h2{margin:0 0 4px;font-size:14px;line-height:1.4}'
			. '.wprm-rollout-notice p{margin:0;max-width:62em}'
			. '.wprm-rollout-notice p.wprm-rollout-notice-message{margin-top:8px;font-weight:600}'
			. '.wprm-rollout-notice-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin-top:12px}'
			// This notice can also appear on screens without the WPRM admin stylesheet.
			. '.wprm-rollout-notice-actions a.wprm-icon-link{display:inline-flex;align-items:center;gap:4px}'
			. '.wprm-rollout-notice-actions a.wprm-icon-link .dashicons{font-size:16px;width:1em;height:1em;line-height:1}'
			. '</style>';
		// "inline": WordPress' common.js leaves it where it is printed, at the top of the page,
		// instead of moving it under the first heading it finds, which is inside the app on
		// WPRM's full-page screens.
		$html .= '<div class="notice notice-error inline wprm-rollout-notice" id="' . esc_attr( $id ) . '" role="region" aria-labelledby="' . esc_attr( $id ) . '-title">';
		$html .= '<svg class="wprm-rollout-notice-icon" aria-hidden="true" focusable="false" width="20" height="20" viewBox="0 0 20 20"><path d="M10 2.5 18 17H2z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M10 8v4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="10" cy="14.5" r="1" fill="currentColor"/></svg>';
		$html .= '<div><h2 id="' . esc_attr( $id ) . '-title">' . esc_html( $title ) . '</h2>';
		$html .= '<p>' . esc_html( $text ) . '</p>';
		if ( $message ) {
			$html .= '<p class="wprm-rollout-notice-message" role="status">' . esc_html( $message ) . '</p>';
		}
		if ( $actions ) {
			$html .= '<div class="wprm-rollout-notice-actions">' . $actions . '</div>';
		}
		$html .= '</div></div>';
		return $html;
	}

	/**
	 * Cases A and B on every admin page (Network Admin too), for people who may update plugins
	 * (sees_notice()). It can't be put away while it applies.
	 *
	 * @since 20.0.0
	 */
	public static function admin_notice() {
		if ( ! self::sees_notice() ) {
			return;
		}
		$versions = self::versions();
		$case = self::notice_case( $versions );
		if ( $case ) {
			echo self::notice_html( $case, $versions ); // phpcs:ignore WordPress.Security.EscapeOutput -- Escaped in notice_html().
		}
	}

	/**
	 * What the admin scripts need: the editor line, the line for writers when paid features are
	 * off, and whether the way back is offered.
	 *
	 * @since 20.0.0
	 * @param array $data wprm_admin.
	 * @return array
	 */
	public static function localize_admin( $data ) {
		$data['rollout'] = array(
			'editorLine' => WPRM_Whats_New::editor_line(),
			'featuresOff' => ! self::sees_notice() && false !== self::notice_case(),
			'goBack' => WPRM_Go_Back::is_offered() ? array(
				'label' => WPRM_Go_Back::link_label(),
				'url' => WPRM_Go_Back::page_url(),
			) : false,
		);
		return $data;
	}
}

WPRM_Rollout::init();
