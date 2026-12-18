<?php
/**
 * Go back to version 10.9: one window that puts the last 10.9 release of both plugins back.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/rollout
 */

/**
 * docs/plans/archive/20.0.0-rollout.md, part 5.
 *
 * - plan() says what would happen, without changing anything: what goes back, from where, what
 *   blocks it, and what on this site 10.9 can't keep.
 * - run() does it: the paid plugin first, Free last (the running code replaces itself), with
 *   WordPress' own upgrader through WPRM_Go_Back_Installer. Both plugins stay active and their
 *   automatic updates are switched off.
 * - Only the fixed version from the two fixed sources can be installed: wordpress.org for Free,
 *   the shop's answer for the paid plugin (an https link on bootstrapped.ventures, for exactly
 *   that version).
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/rollout
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Go_Back {

	/**
	 * The version people go back to. A later 20.0.x can point this at a newer 10.9.x.
	 *
	 * @since 20.0.0
	 */
	const TARGET = '10.9.3';

	/**
	 * The shop that hands out the paid plugin's package.
	 *
	 * @since 20.0.0
	 */
	const SHOP_URL = 'https://bootstrapped.ventures/';

	/**
	 * The host every paid package must come from (or a subdomain of it).
	 *
	 * @since 20.0.0
	 */
	const SHOP_HOST = 'bootstrapped.ventures';

	/**
	 * Tip styles 10.9.3 knows (WPRM_Tip::get_styles() in 10.9.3). Others are dropped when a
	 * recipe is saved there.
	 *
	 * @since 20.0.0
	 */
	const TARGET_TIP_STYLES = array( 'left-border-straight', 'left-border-rounded', 'filled', 'outline', 'banner' );

	/**
	 * The lock one go-back holds while it runs (WP_Upgrader::create_lock(), option "wprm_go_back.lock").
	 *
	 * @since 20.0.0
	 */
	const LOCK = 'wprm_go_back';

	/**
	 * How long a lock of a request that died is respected: as long as WordPress lets one install
	 * run (set_time_limit( 300 ) in WP_Upgrader::install_package()).
	 *
	 * @since 20.0.0
	 */
	const LOCK_TIMEOUT = 300;

	/**
	 * The lock of WordPress' automatic updater (option "auto_updater.lock"), held here as well so
	 * it doesn't start while plugins are being replaced: both use the same working folders.
	 *
	 * @since 20.0.0
	 */
	const UPDATER_LOCK = 'auto_updater';

	/**
	 * Recipes listed by name under "Show them".
	 *
	 * @since 20.0.0
	 */
	const LIST_LIMIT = 20;

	/**
	 * Transient that remembers the reason that was sent, so a second try sends it once.
	 *
	 * @since 20.0.0
	 * @var string
	 */
	const REASON_SENT = 'wprm_go_back_reason_sent';

	/**
	 * Free's package on wordpress.org.
	 *
	 * @since 20.0.0
	 * @return string
	 */
	public static function free_package() {
		return 'https://downloads.wordpress.org/plugin/wp-recipe-maker.' . self::TARGET . '.zip';
	}

	/**
	 * "10.9" of the target.
	 *
	 * @since 20.0.0
	 * @return string
	 */
	public static function target_short() {
		$parts = explode( '.', self::TARGET );
		return $parts[0] . '.' . ( isset( $parts[1] ) ? $parts[1] : '0' );
	}

	/**
	 * "Go back to version 10.9".
	 *
	 * @since 20.0.0
	 * @return string
	 */
	public static function link_label() {
		/* translators: %s: version, like 10.9. */
		return sprintf( __( 'Go back to version %s', 'wp-recipe-maker' ), self::target_short() );
	}

	/**
	 * Whether the way back is offered to the current person: they may update plugins and WP
	 * Recipe Maker is newer than the target. Whether it can be done is plan()'s answer.
	 *
	 * @since 20.0.0
	 * @return bool
	 */
	public static function is_offered() {
		if ( ! current_user_can( 'update_plugins' ) ) {
			return false;
		}
		$versions = WPRM_Rollout::versions();
		return version_compare( WPRM_Whats_New::major( $versions['free'] ), WPRM_Whats_New::major( self::TARGET ), '>' );
	}

	/**
	 * A page that opens the window, for links on pages without the plugin's scripts.
	 *
	 * @since 20.0.0
	 * @return string
	 */
	public static function page_url() {
		$entry = WPRM_Whats_New::splash_entry();
		$url = $entry ? WPRM_Whats_New::page_url( $entry['version'] ) : admin_url( 'admin.php?page=' . WPRM_Whats_New::PAGE );
		return add_query_arg( 'go-back', '1', $url );
	}

	/**
	 * The installer: WordPress' upgrader, or what a check put in its place.
	 *
	 * @since 20.0.0
	 * @return object With install( $file, $package ), restore( $file ), begin(), end().
	 */
	public static function installer() {
		$installer = apply_filters( 'wprm_go_back_installer', null );
		if ( ! is_object( $installer ) || ! method_exists( $installer, 'install' ) || ! method_exists( $installer, 'restore' ) ) {
			$installer = new WPRM_Go_Back_Installer();
		}
		return $installer;
	}

	/**
	 * Why going back can't be done on this site at all, false when it can.
	 *
	 * @since 20.0.0
	 * @param array  $versions  WPRM_Rollout::versions().
	 * @param object $installer installer().
	 * @return WP_Error|false
	 */
	public static function refusal( $versions, $installer ) {
		if ( ! current_user_can( 'update_plugins' ) ) {
			return new WP_Error( 'wprm_go_back_forbidden', __( 'Only people who may update plugins on this site can go back to an earlier version.', 'wp-recipe-maker' ), array( 'status' => 403 ) );
		}
		// The plugin folders are shared by every site of a network; this window only sees one.
		// (The filter lets checks and a test site show this answer on a single site.)
		if ( apply_filters( 'wprm_go_back_network', is_multisite() ) ) {
			return new WP_Error( 'wprm_go_back_network', sprintf(
				/* translators: %s: version, like 10.9.3. */
				__( 'On a network, the plugins are shared by every site, so this window can\'t do it. The network\'s administrator can install version %s of both plugins from Network Admin › Plugins › Add New › Upload Plugin. Earlier versions of WP Recipe Maker are on wordpress.org, under "Advanced View"; for WP Recipe Maker Premium, ask support@bootstrapped.ventures for the ZIP.', 'wp-recipe-maker' ),
				self::TARGET
			), array( 'status' => 409 ) );
		}
		if ( version_compare( $versions['free'], self::TARGET, '<=' ) ) {
			/* translators: %s: version, like 10.9.3. */
			return new WP_Error( 'wprm_go_back_not_needed', sprintf( __( 'This site already has WP Recipe Maker %s.', 'wp-recipe-maker' ), $versions['free'] ), array( 'status' => 409 ) );
		}
		if ( ! wp_is_file_mod_allowed( 'wprm_go_back' ) ) {
			return new WP_Error( 'wprm_go_back_file_mods', sprintf(
				/* translators: %s: version, like 10.9.3. */
				__( 'This site doesn\'t allow plugins to be changed from inside WordPress, so this window can\'t do it. Ask whoever manages the site\'s files to install version %s of WP Recipe Maker (and WP Recipe Maker Premium).', 'wp-recipe-maker' ),
				self::TARGET
			), array( 'status' => 409 ) );
		}
		if ( $installer instanceof WPRM_Go_Back_Installer ) {
			if ( ! $installer->can_write() ) {
				return new WP_Error( 'wprm_go_back_credentials', sprintf(
					/* translators: %s: version, like 10.9.3. */
					__( 'WordPress needs FTP details to change plugins on this site, and this window can\'t ask for them. Install version %s from the Plugins page instead, with "Upload Plugin".', 'wp-recipe-maker' ),
					self::TARGET
				), array( 'status' => 409 ) );
			}
			// A development copy: on these sites the plugin folders are often a working copy of the code.
			if ( in_array( wp_get_environment_type(), array( 'local', 'development' ), true ) && ! apply_filters( 'wprm_go_back_allow_on_development', false ) ) {
				return new WP_Error( 'wprm_go_back_development', __( 'This is a development site, where the plugin folders may be a working copy of the code. Going back is switched off here.', 'wp-recipe-maker' ), array( 'status' => 409 ) );
			}
		}
		return false;
	}

	/**
	 * Whether the paid plugin goes back too: it is installed and newer than the target.
	 *
	 * @since 20.0.0
	 * @param array $versions WPRM_Rollout::versions().
	 * @return bool
	 */
	private static function paid_goes_back( $versions ) {
		return ! empty( $versions['paid'] ) && ! empty( $versions['paid_file'] ) && version_compare( $versions['paid'], self::TARGET, '>' );
	}

	/**
	 * What going back would do, without changing anything.
	 *
	 * @since 20.0.0
	 * @return array {
	 *     target, refusal { code, message } | null, paid: 'back'|'stays'|'none',
	 *     steps [ { plugin, name, from, source } ], problem { code, message, actions } | null,
	 *     paidVersion, onSite { tips, templates, siteStyles }, reason { enabled, recipient, email },
	 * }
	 */
	public static function plan() {
		$versions = WPRM_Rollout::versions();
		$installer = self::installer();
		$plan = array(
			'target' => self::TARGET,
			// The version this site is on now, in full ("20.0.0"): the window names it.
			'current' => isset( $versions['free'] ) ? $versions['free'] : '',
			'refusal' => null,
			'paid' => 'none',
			'paidVersion' => '',
			'steps' => array(),
			'problem' => null,
			'onSite' => array(
				'tips' => array( 'count' => 0, 'recipes' => array() ),
				'templates' => array( 'count' => 0, 'names' => array() ),
				'siteStyles' => false,
			),
			'reason' => array(
				'enabled' => '' !== self::reason_url(),
				// Who gets the answer, as the window says it.
				'recipient' => self::reason_recipient(),
				// Fills the field behind "You may contact me about this"; only sent when that is ticked.
				'email' => self::contact_email(),
			),
			'manageUrl' => admin_url( 'admin.php?page=wprm_manage' ),
		);

		$refusal = self::refusal( $versions, $installer );
		if ( $refusal ) {
			$plan['refusal'] = array( 'code' => $refusal->get_error_code(), 'message' => $refusal->get_error_message() );
			return $plan;
		}

		if ( ! empty( $versions['paid'] ) ) {
			// 'stays' also after a go-back that died halfway: the paid plugin is on 10.9.3 already.
			$plan['paid'] = self::paid_goes_back( $versions ) ? 'back' : 'stays';
			$plan['paidVersion'] = $versions['paid'];
		}

		if ( 'back' === $plan['paid'] ) {
			$plan['steps'][] = array(
				'plugin' => 'paid',
				'name' => 'WP Recipe Maker Premium',
				'from' => $versions['paid'],
				'source' => 'shop',
			);
			$package = self::paid_package( $versions );
			if ( is_wp_error( $package ) ) {
				$plan['problem'] = self::shop_problem( $package, $versions );
			}
		}
		$plan['steps'][] = array(
			'plugin' => 'free',
			'name' => 'WP Recipe Maker',
			'from' => $versions['free'],
			'source' => 'wordpress.org',
		);

		$plan['onSite'] = self::on_site();

		return $plan;
	}

	/**
	 * What the window says when the shop refuses the paid package (mockup m2, last case): what is
	 * wrong and what to do, per the shop's error codes (output/20-rollout/shop-endpoint.md). Free
	 * does not go back alone: that would switch the paid features off.
	 *
	 * @since 20.0.0
	 * @param WP_Error $error    paid_package()'s error.
	 * @param array    $versions WPRM_Rollout::versions().
	 * @return array { code, message, actions [ { label, url, external } | { label, retry } ] }
	 */
	private static function shop_problem( $error, $versions ) {
		$code = $error->get_error_code();
		$shop_code = substr( $code, strlen( 'wprm_go_back_shop_' ) );

		$enter_key = array( 'label' => __( 'Enter licence key', 'wp-recipe-maker' ), 'url' => admin_url( 'admin.php?page=wprm_settings#license-key' ), 'external' => false );
		$activate = array( 'label' => __( 'Activate licence', 'wp-recipe-maker' ), 'url' => admin_url( 'admin.php?page=wprm_settings#license-key' ), 'external' => false );
		$renew = array( 'label' => __( 'Renew licence', 'wp-recipe-maker' ), 'url' => WPRM_Rollout::renew_url( $versions ), 'external' => true );
		$retry = array( 'label' => __( 'Try again', 'wp-recipe-maker' ), 'retry' => true );
		$support = array( 'label' => __( 'Contact support', 'wp-recipe-maker' ), 'url' => 'mailto:support@bootstrapped.ventures', 'external' => false );

		if ( 'wprm_go_back_no_key' === $code ) {
			$shop_code = 'missing_license';
		}
		switch ( $shop_code ) {
			case 'missing_license':
				$actions = array( $enter_key );
				break;
			case 'invalid_license':
				$actions = array( $enter_key, $support );
				break;
			case 'expired':
				$actions = array( $renew, $support );
				break;
			case 'site_inactive':
				$actions = array( $activate, $support );
				break;
			case 'file_missing':
			case 'download_failed':
				$actions = array( $retry, $support );
				break;
			case 'unreachable':
				$actions = array( $retry );
				break;
			default:
				// wrong_item, disabled, invalid_item, version_not_offered, invalid_request and
				// codes this version doesn't know.
				$actions = array( $support );
		}

		$message = sprintf(
			/* translators: %s: why the shop refused, one or two sentences. */
			__( 'WP Recipe Maker Premium can\'t be put back right now. %s Nothing was changed. Going back with only the free plugin would switch your paid recipe features off, so both stay on 20 for now.', 'wp-recipe-maker' ),
			rtrim( $error->get_error_message(), '.' ) . '.'
		);

		return array(
			'code' => $code,
			'message' => $message,
			'actions' => $actions,
		);
	}

	/**
	 * What the shop's error codes mean, in this site's language. The shop's own message (English)
	 * is used for a code this version doesn't know.
	 *
	 * @since 20.0.0
	 * @param string $code Shop's code.
	 * @return string Empty for an unknown code.
	 */
	private static function shop_message( $code ) {
		switch ( $code ) {
			case 'missing_license':
				return __( 'There is no licence key on this site. Enter your licence key in the WP Recipe Maker settings first.', 'wp-recipe-maker' );
			case 'invalid_license':
				return __( 'This licence key is not valid. Check that it was copied correctly.', 'wp-recipe-maker' );
			case 'wrong_item':
				return __( 'This licence key belongs to a different WP Recipe Maker edition.', 'wp-recipe-maker' );
			case 'expired':
				return __( 'Your licence key has expired. Renew it to download earlier versions.', 'wp-recipe-maker' );
			case 'disabled':
				return __( 'This licence key has been disabled. Please contact support.', 'wp-recipe-maker' );
			case 'site_inactive':
				return __( 'Your licence is not activated for this site. Activate it in the WP Recipe Maker settings first.', 'wp-recipe-maker' );
			case 'invalid_item':
				return __( 'Earlier versions are not available for this product.', 'wp-recipe-maker' );
			case 'version_not_offered':
				/* translators: %s: version, like 10.9.3. */
				return sprintf( __( 'Version %s is not available for download.', 'wp-recipe-maker' ), self::TARGET );
			case 'file_missing':
				return __( 'This version is temporarily unavailable. Please try again later or contact support.', 'wp-recipe-maker' );
			case 'invalid_request':
				return __( 'The request could not be understood. Please update WP Recipe Maker and try again.', 'wp-recipe-maker' );
		}
		return '';
	}

	/**
	 * The site address the licence is activated for: the one the paid plugin sends when it
	 * activates and checks the licence (the stored home address). home_url() can differ from it,
	 * for example with a translation plugin that adds the language to it, and the shop would then
	 * answer that the licence is not activated for this site.
	 *
	 * @since 20.0.0
	 * @return string
	 */
	public static function licence_site_url() {
		if ( class_exists( 'WPRMP_License' ) && method_exists( 'WPRMP_License', 'get_license_site_url' ) ) {
			return WPRMP_License::get_license_site_url();
		}
		return home_url();
	}

	/**
	 * Ask the shop for a link to the paid plugin's package of the target version
	 * (output/20-rollout/shop-endpoint.md). The request carries the licence key, the edition's
	 * item, this site's address and the version, nothing else. The link is valid for an hour and
	 * works for anyone who has it: never log, store or show it.
	 *
	 * @since 20.0.0
	 * @param array $versions WPRM_Rollout::versions().
	 * @return string|WP_Error The package's address, or wprm_go_back_no_key,
	 *                         wprm_go_back_shop_unreachable or wprm_go_back_shop_{shop's code}.
	 */
	public static function paid_package( $versions ) {
		$edition = isset( $versions['edition'] ) ? $versions['edition'] : '';
		if ( empty( $versions['licence_key'] ) || ! isset( WPRM_Rollout::ITEM_IDS[ $edition ] ) ) {
			return new WP_Error( 'wprm_go_back_no_key', self::shop_message( 'missing_license' ) );
		}

		$response = wp_remote_post( self::SHOP_URL, array(
			'timeout' => 15,
			'body' => array(
				'edd_action' => 'bv_get_previous_version',
				'license' => $versions['licence_key'],
				'item_id' => WPRM_Rollout::ITEM_IDS[ $edition ],
				'url' => self::licence_site_url(),
				'version' => self::TARGET,
			),
		) );

		$unreachable = new WP_Error( 'wprm_go_back_shop_unreachable', __( 'Could not reach bootstrapped.ventures. Please try again in a few minutes.', 'wp-recipe-maker' ) );
		if ( is_wp_error( $response ) || 200 !== (int) wp_remote_retrieve_response_code( $response ) ) {
			return $unreachable;
		}
		$answer = json_decode( wp_remote_retrieve_body( $response ), true );
		if ( ! is_array( $answer ) || ! array_key_exists( 'success', $answer ) ) {
			return $unreachable;
		}

		if ( true !== $answer['success'] ) {
			$code = isset( $answer['code'] ) && is_string( $answer['code'] ) ? sanitize_key( $answer['code'] ) : '';
			$message = self::shop_message( $code );
			if ( '' === $message ) {
				$message = isset( $answer['message'] ) && is_string( $answer['message'] ) ? trim( wp_strip_all_tags( $answer['message'] ) ) : '';
			}
			if ( '' === $message ) {
				$message = __( 'The shop did not hand out the download.', 'wp-recipe-maker' );
			}
			return new WP_Error( 'wprm_go_back_shop_' . ( $code ? $code : 'refused' ), $message );
		}

		$package = isset( $answer['package'] ) && is_string( $answer['package'] ) ? $answer['package'] : '';
		if ( ! self::is_shop_package( $package ) || ! isset( $answer['version'] ) || self::TARGET !== $answer['version'] ) {
			return new WP_Error( 'wprm_go_back_shop_refused', __( 'The shop answered with a download this site does not accept.', 'wp-recipe-maker' ) );
		}

		return $package;
	}

	/**
	 * Whether an address is an https link on the shop.
	 *
	 * @since 20.0.0
	 * @param string $url Address.
	 * @return bool
	 */
	public static function is_shop_package( $url ) {
		$parts = wp_parse_url( $url );
		if ( ! is_array( $parts ) || empty( $parts['scheme'] ) || 'https' !== strtolower( $parts['scheme'] ) || empty( $parts['host'] ) ) {
			return false;
		}
		$host = strtolower( $parts['host'] );
		return self::SHOP_HOST === $host || substr( $host, -strlen( '.' . self::SHOP_HOST ) ) === '.' . self::SHOP_HOST;
	}

	/**
	 * What 10.9 can't keep on this site (mockup m2, "On this site"): recipes with tip labels or
	 * tip styles 10.9 doesn't know, templates saved by the new Template Editor, and site styles
	 * (fonts and colours set for the whole site in the Template Editor, which 10.9.3 doesn't apply:
	 * its WPRM_Template_Manager::get_template_css() has no site styles). One query on the
	 * instructions of recipes for the count, one for the first names; only recipes the person may
	 * edit are named, the count is the site's.
	 *
	 * @since 20.0.0
	 * @return array { tips { count, recipes [ { id, name, url } ] }, multipleTimes, templates { count, names }, siteStyles }
	 */
	public static function on_site() {
		global $wpdb;

		$conditions = array( "pm.meta_value REGEXP 'tip_label\";s:[1-9]'" );
		foreach ( array_diff( WPRM_Tip::get_styles(), self::TARGET_TIP_STYLES ) as $style ) {
			$conditions[] = $wpdb->prepare( 'pm.meta_value LIKE %s', '%' . $wpdb->esc_like( 'tip_style";s:' . strlen( $style ) . ':"' . $style . '"' ) . '%' );
		}
		$where = $wpdb->prepare( "pm.meta_key = 'wprm_instructions' AND p.post_type = %s AND p.post_status NOT IN ( 'trash', 'auto-draft', 'inherit' )", WPRM_POST_TYPE )
			. ' AND ( ' . implode( ' OR ', $conditions ) . ' )';
		$from = "{$wpdb->postmeta} pm INNER JOIN {$wpdb->posts} p ON p.ID = pm.post_id";

		// phpcs:disable WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Prepared above.
		$count = (int) $wpdb->get_var( "SELECT COUNT( DISTINCT p.ID ) FROM {$from} WHERE {$where}" );
		// 10.9 reads only the first time. Match the size of the outer serialized list.
		$multiple_times = (int) $wpdb->get_var( $wpdb->prepare(
			"SELECT COUNT(DISTINCT p.ID) FROM {$from}
			WHERE pm.meta_key = 'wprm_custom_times' AND p.post_type = %s
			AND p.post_status NOT IN ('trash', 'auto-draft', 'inherit')
			AND pm.meta_value REGEXP '^a:([2-9]|[1-9][0-9]+):'",
			WPRM_POST_TYPE
		) );
		$rows = $count ? $wpdb->get_results( "SELECT DISTINCT p.ID, p.post_title FROM {$from} WHERE {$where} ORDER BY p.post_title ASC LIMIT " . (int) self::LIST_LIMIT ) : array();
		// phpcs:enable

		$recipes = array();
		foreach ( $rows as $row ) {
			if ( ! current_user_can( 'edit_post', (int) $row->ID ) ) {
				continue;
			}
			$recipes[] = array(
				'id' => (int) $row->ID,
				'name' => '' !== $row->post_title ? $row->post_title : '#' . $row->ID,
				'url' => admin_url( 'admin.php?page=wprm_manage&action=edit&recipe_id=' . (int) $row->ID ),
			);
		}

		$templates = array();
		$all = WPRM_Template_Manager::get_templates();
		foreach ( isset( $all['modern'] ) ? $all['modern'] : array() as $template ) {
			if ( isset( $template['location'], $template['formatVersion'] ) && 'database' === $template['location'] && 2 <= (int) $template['formatVersion'] ) {
				$templates[] = isset( $template['name'] ) ? $template['name'] : $template['slug'];
			}
		}

		return array(
			'tips' => array(
				'count' => $count,
				'recipes' => $recipes,
			),
			'multipleTimes' => $multiple_times,
			'templates' => array(
				'count' => count( $templates ),
				'names' => $templates,
			),
			'siteStyles' => class_exists( 'WPRM_Template_Site_Styles' ) && ! empty( WPRM_Template_Site_Styles::get() ),
		);
	}

	/**
	 * Where a reason for going back is sent: the developer's shop
	 * (output/20-rollout/reason-endpoint.md). A site can name another https address, or switch the
	 * question off with an empty string: without a destination, the window doesn't ask.
	 *
	 * @since 20.0.0
	 * @return string
	 */
	public static function reason_url() {
		$url = apply_filters( 'wprm_go_back_reason_url', self::SHOP_URL );
		// An https address; no DNS lookup here, the plan is read every time the window opens.
		if ( ! is_string( $url ) || '' === $url || esc_url_raw( $url, array( 'https' ) ) !== $url ) {
			return '';
		}
		return $url;
	}

	/**
	 * Who gets the reason, for the window's line about what is sent: the host of reason_url(),
	 * so the line stays true on a site that sends the answers somewhere else.
	 *
	 * @since 20.0.0
	 * @return string
	 */
	public static function reason_recipient() {
		$host = strtolower( (string) wp_parse_url( self::reason_url(), PHP_URL_HOST ) );
		if ( self::SHOP_HOST === $host ) {
			// translators: %s: bootstrapped.ventures.
			return sprintf( __( '%s, the makers of WP Recipe Maker', 'wp-recipe-maker' ), $host );
		}
		return $host;
	}

	/**
	 * The reasons the window offers.
	 *
	 * @since 20.0.0
	 * @return array Key => label.
	 */
	public static function reasons() {
		return array(
			'not_now' => __( 'Not a good moment', 'wp-recipe-maker' ),
			'missing' => __( 'Something I need is missing', 'wp-recipe-maker' ),
			'broken' => __( 'Something is broken', 'wp-recipe-maker' ),
			'look' => __( 'I don\'t like the new look', 'wp-recipe-maker' ),
		);
	}

	/**
	 * The address the "You may contact me about this" field starts with: the person's own.
	 *
	 * @since 20.0.0
	 * @return string
	 */
	public static function contact_email() {
		$user = wp_get_current_user();
		return $user && $user->exists() && is_email( $user->user_email ) ? $user->user_email : '';
	}

	/**
	 * What is sent with a reason (output/20-rollout/reason-endpoint.md): the answer, the versions
	 * of WordPress, PHP and the plugins, the paid edition and the site's language. An email
	 * address only when the person ticked "You may contact me about this". Never the site's
	 * address, its name or the licence key.
	 *
	 * @since 20.0.0
	 * @param string $reason   Key of reasons().
	 * @param string $text     What they typed.
	 * @param array  $versions WPRM_Rollout::versions().
	 * @param string $email    Where they may be contacted; empty when they didn't tick the box.
	 * @return array|false The request's body, false when there is no answer to send.
	 */
	public static function reason_body( $reason, $text, $versions, $email = '' ) {
		$reason = array_key_exists( $reason, self::reasons() ) ? $reason : '';
		$text = trim( mb_substr( sanitize_textarea_field( (string) $text ), 0, 1000 ) );
		if ( '' === $reason && '' === $text ) {
			return false;
		}

		$paid = ! empty( $versions['paid'] ) ? (string) $versions['paid'] : '';
		$body = array(
			'edd_action' => 'bv_go_back_reason',
			'reason' => $reason,
			'text' => $text,
			'wordpress' => get_bloginfo( 'version' ),
			// Without what a host adds after the number ("8.2.27-1+ubuntu…").
			'php' => PHP_MAJOR_VERSION . '.' . PHP_MINOR_VERSION . '.' . PHP_RELEASE_VERSION,
			'locale' => get_locale(),
			'free' => isset( $versions['free'] ) ? (string) $versions['free'] : '',
			'paid' => $paid,
			'edition' => '' !== $paid && ! empty( $versions['edition'] ) ? (string) $versions['edition'] : '',
			'target' => self::TARGET,
		);

		$email = trim( (string) $email );
		if ( '' !== $email && 100 >= strlen( $email ) && is_email( $email ) ) {
			$body['contact'] = '1';
			$body['email'] = $email;
		}
		return $body;
	}

	/**
	 * Send the reason, only when the person picked one or typed something. Not waited for: going
	 * back doesn't depend on it. The same answer is sent once, also when going back is tried again
	 * after something went wrong. WordPress' own user agent names the site's address, so the
	 * request gets one that doesn't.
	 *
	 * @since 20.0.0
	 * @param string $reason   Key of reasons().
	 * @param string $text     What they typed.
	 * @param array  $versions WPRM_Rollout::versions().
	 * @param string $email    Where they may be contacted; empty when they didn't tick the box.
	 * @return bool Whether it was sent.
	 */
	public static function send_reason( $reason, $text, $versions, $email = '' ) {
		$url = self::reason_url();
		$body = $url ? self::reason_body( $reason, $text, $versions, $email ) : false;
		if ( ! $body ) {
			return false;
		}

		$sent = md5( $url . wp_json_encode( $body ) );
		if ( get_transient( self::REASON_SENT ) === $sent ) {
			return true;
		}

		$response = wp_remote_post( $url, array(
			'timeout' => 3,
			'blocking' => false,
			'user-agent' => 'WP Recipe Maker/' . WPRM_VERSION,
			'body' => $body,
		) );
		if ( is_wp_error( $response ) ) {
			return false;
		}
		set_transient( self::REASON_SENT, $sent, HOUR_IN_SECONDS );
		return true;
	}

	/**
	 * Go back. One at a time: a second request while one runs, or while WordPress updates plugins
	 * by itself, gets a plain answer. The lock is taken before anything is read and released on
	 * every way out, before the answer is sent.
	 *
	 * @since 20.0.0
	 * @param string $reason Key of reasons(), optional.
	 * @param string $text   Free text, optional.
	 * @param string $email  Where the person may be contacted about their reason, optional.
	 * @return array|WP_Error { done: true, redirect, reasonSent } or what went wrong, with the
	 *                        site's state in its message.
	 */
	public static function run( $reason = '', $text = '', $email = '' ) {
		require_once ABSPATH . 'wp-admin/includes/file.php';
		require_once ABSPATH . 'wp-admin/includes/plugin.php';
		require_once ABSPATH . 'wp-admin/includes/misc.php';
		require_once ABSPATH . 'wp-admin/includes/class-wp-upgrader.php';

		if ( ! WP_Upgrader::create_lock( self::LOCK, self::LOCK_TIMEOUT ) ) {
			return new WP_Error( 'wprm_go_back_running', __( 'Going back is already running on this site. Wait a few minutes, then reload this page.', 'wp-recipe-maker' ), array( 'status' => 409 ) );
		}
		// WordPress' automatic updater takes this lock before it does anything and skips its run
		// when it is taken (WP_Automatic_Updater::run()).
		if ( ! WP_Upgrader::create_lock( self::UPDATER_LOCK ) ) {
			WP_Upgrader::release_lock( self::LOCK );
			return new WP_Error( 'wprm_go_back_updater_running', __( 'WordPress is updating plugins by itself right now. Wait a few minutes, then try again.', 'wp-recipe-maker' ), array( 'status' => 409 ) );
		}
		try {
			return self::run_locked( $reason, $text, $email );
		} finally {
			WP_Upgrader::release_lock( self::UPDATER_LOCK );
			WP_Upgrader::release_lock( self::LOCK );
		}
	}

	/**
	 * Go back, with the lock held. The paid plugin first, Free last: once Free's files are
	 * replaced, nothing of this plugin runs any more, so the caller sends the answer and stops.
	 * After a failure, the answer and the automatic-update setting follow what is on disk then
	 * (settle()).
	 *
	 * @since 20.0.0
	 * @param string $reason Key of reasons(), optional.
	 * @param string $text   Free text, optional.
	 * @param string $email  Where the person may be contacted about their reason, optional.
	 * @return array|WP_Error
	 */
	private static function run_locked( $reason, $text, $email = '' ) {
		$versions = WPRM_Rollout::versions();
		$installer = self::installer();

		$refusal = self::refusal( $versions, $installer );
		if ( $refusal ) {
			return $refusal;
		}

		$paid_back = self::paid_goes_back( $versions );
		$paid_package = false;
		if ( $paid_back ) {
			$paid_package = self::paid_package( $versions );
			if ( is_wp_error( $paid_package ) ) {
				$problem = self::shop_problem( $paid_package, $versions );
				return new WP_Error( $problem['code'], $problem['message'], array( 'status' => 409, 'actions' => $problem['actions'] ) );
			}
		}

		$reason_sent = self::send_reason( $reason, $text, $versions, $email );

		// Automatic updates off for both, so they stay on the target. Put back when nothing changed.
		$auto_updates = (array) get_site_option( 'auto_update_plugins', array() );
		$off = array_values( array_diff( $auto_updates, array_filter( array( $versions['free_file'], $versions['paid_file'] ) ) ) );
		update_site_option( 'auto_update_plugins', $off );

		if ( method_exists( $installer, 'begin' ) ) {
			$installer->begin();
		}

		if ( $paid_back ) {
			$result = $installer->install( $versions['paid_file'], $paid_package );
			if ( is_wp_error( $result ) && 'download_failed' === $result->get_error_code() ) {
				// The link expired or the licence changed since: ask for a fresh link, once.
				$paid_package = self::paid_package( $versions );
				if ( is_wp_error( $paid_package ) ) {
					$problem = self::shop_problem( $paid_package, $versions );
					return self::failed( $installer, $versions, $auto_updates, new WP_Error( $problem['code'], $problem['message'], array( 'status' => 409, 'actions' => $problem['actions'] ) ), $result );
				}
				$result = $installer->install( $versions['paid_file'], $paid_package );
				if ( is_wp_error( $result ) && 'download_failed' === $result->get_error_code() ) {
					$problem = self::shop_problem( new WP_Error( 'wprm_go_back_shop_download_failed', __( 'The download failed. Please try again later or contact support.', 'wp-recipe-maker' ) ), $versions );
					return self::failed( $installer, $versions, $auto_updates, new WP_Error( $problem['code'], $problem['message'], array( 'status' => 409, 'actions' => $problem['actions'] ) ), $result );
				}
			}
			if ( true !== $result ) {
				return self::failed( $installer, $versions, $auto_updates, new WP_Error( 'wprm_go_back_paid_failed', sprintf(
					/* translators: 1: what WordPress said. 2: installed version, like 20.0.0. */
					__( 'WP Recipe Maker Premium could not be put back: %1$s Nothing was changed: both plugins are still on %2$s.', 'wp-recipe-maker' ),
					self::error_text( $result ),
					$versions['free']
				), array( 'status' => 500 ) ), $result );
			}
		}

		$result = $installer->install( $versions['free_file'], self::free_package() );
		if ( true !== $result ) {
			$why = self::error_text( $result );
			if ( $paid_back ) {
				// Premium back on the new version as well, before maintenance mode ends.
				$installer->restore( $versions['paid_file'] );
				$nothing = sprintf(
					/* translators: 1: what WordPress said. 2: installed version, like 20.0.0. */
					__( 'WP Recipe Maker could not be put back: %1$s WP Recipe Maker Premium was put back on %2$s too, so nothing changed: both plugins are still on %2$s.', 'wp-recipe-maker' ),
					$why,
					$versions['free']
				);
			} else {
				$nothing = sprintf(
					/* translators: 1: what WordPress said. 2: installed version, like 20.0.0. */
					__( 'WP Recipe Maker could not be put back: %1$s Nothing was changed: it is still on %2$s.', 'wp-recipe-maker' ),
					$why,
					$versions['free']
				);
			}
			return self::failed( $installer, $versions, $auto_updates, new WP_Error( 'wprm_go_back_free_failed', $nothing, array( 'status' => 500 ) ), $result );
		}

		self::finish( $installer );

		return array(
			'done' => true,
			'redirect' => admin_url( 'admin.php?page=wprm_manage' ),
			'reasonSent' => $reason_sent,
		);
	}

	/**
	 * The versions in both plugins' main files on disk now (plugin cache cleared): false for a
	 * missing or unreadable file, null for a plugin this site doesn't have.
	 *
	 * @since 20.0.0
	 * @param object $installer installer().
	 * @param array  $versions  WPRM_Rollout::versions().
	 * @return array { free, paid }
	 */
	public static function on_disk( $installer, $versions ) {
		$reader = method_exists( $installer, 'version_on_disk' ) ? $installer : new WPRM_Go_Back_Installer();
		return array(
			'free' => $reader->version_on_disk( $versions['free_file'] ),
			'paid' => empty( $versions['paid_file'] ) ? null : $reader->version_on_disk( $versions['paid_file'] ),
		);
	}

	/**
	 * End a run that failed, and say what the site has now. Reads the disk (on_disk()):
	 * - both plugins as before: $nothing, the answer for "nothing changed", and the automatic
	 *   updates as they were;
	 * - Premium on the target and WP Recipe Maker as before: the two don't go together;
	 * - a main file missing: that plugin's files are incomplete, and how to put it back;
	 * - anything else: the versions there are now.
	 * Except for the first, automatic updates stay off: the site is not as it was.
	 *
	 * @since 20.0.0
	 * @param object   $installer    installer().
	 * @param array    $versions     WPRM_Rollout::versions() before the run.
	 * @param array    $auto_updates The automatic-update setting before the run.
	 * @param WP_Error $nothing      The answer when nothing changed.
	 * @param mixed    $result       What the failed step answered.
	 * @return WP_Error
	 */
	private static function failed( $installer, $versions, $auto_updates, $nothing, $result ) {
		$disk = self::on_disk( $installer, $versions );
		self::finish( $installer );

		$why = self::error_text( $result );
		$has_paid = null !== $disk['paid'];

		$missing = array();
		if ( false === $disk['free'] ) {
			$missing[] = 'WP Recipe Maker';
		}
		if ( $has_paid && false === $disk['paid'] ) {
			$missing[] = 'WP Recipe Maker Premium';
		}
		if ( $missing ) {
			return new WP_Error( 'wprm_go_back_incomplete', sprintf(
				/* translators: 1: what WordPress said. 2: plugin name(s), like "WP Recipe Maker Premium". */
				__( 'Going back stopped halfway: %1$s The files of %2$s on this site are incomplete, so it can\'t run. Put it back from Plugins › Add New › Upload Plugin, with the ZIP of the version you want, or contact support@bootstrapped.ventures. Automatic updates of both plugins are switched off.', 'wp-recipe-maker' ),
				$why,
				implode( ' ' . __( 'and', 'wp-recipe-maker' ) . ' ', $missing )
			), array( 'status' => 500 ) );
		}

		$free_same = $disk['free'] === $versions['free'];
		$paid_same = ! $has_paid || $disk['paid'] === $versions['paid'];
		if ( $free_same && $paid_same ) {
			update_site_option( 'auto_update_plugins', $auto_updates );
			return $nothing;
		}

		if ( $free_same && $has_paid && self::TARGET === $disk['paid'] ) {
			return new WP_Error( 'wprm_go_back_split', sprintf(
				/* translators: 1: what WordPress said. 2: version, like 10.9.3. 3: installed version of WP Recipe Maker, like 20.0.0. */
				__( 'WP Recipe Maker could not be put back: %1$s This site now has WP Recipe Maker Premium %2$s and WP Recipe Maker %3$s, so the paid recipe features are off. Update WP Recipe Maker Premium to %3$s from the Plugins page, or contact support@bootstrapped.ventures. Automatic updates of both plugins are switched off.', 'wp-recipe-maker' ),
				$why,
				self::TARGET,
				$versions['free']
			), array( 'status' => 500 ) );
		}

		$now = $has_paid
			/* translators: 1: version of WP Recipe Maker. 2: version of WP Recipe Maker Premium. */
			? sprintf( __( 'This site now has WP Recipe Maker %1$s and WP Recipe Maker Premium %2$s.', 'wp-recipe-maker' ), $disk['free'], $disk['paid'] )
			/* translators: %s: version of WP Recipe Maker. */
			: sprintf( __( 'This site now has WP Recipe Maker %s.', 'wp-recipe-maker' ), $disk['free'] );
		return new WP_Error( 'wprm_go_back_state', sprintf(
			/* translators: 1: what WordPress said. 2: the versions on the site now, one sentence. */
			__( 'Going back did not finish: %1$s %2$s Reload this page to continue from there, or contact support@bootstrapped.ventures. Automatic updates of both plugins are switched off.', 'wp-recipe-maker' ),
			$why,
			$now
		), array( 'status' => 500 ) );
	}

	/**
	 * End the installer's work (maintenance mode off).
	 *
	 * @since 20.0.0
	 * @param object $installer installer().
	 */
	private static function finish( $installer ) {
		if ( method_exists( $installer, 'end' ) ) {
			$installer->end();
		}
	}

	/**
	 * One sentence from what the upgrader answered.
	 *
	 * @since 20.0.0
	 * @param mixed $result WP_Error or anything else.
	 * @return string
	 */
	private static function error_text( $result ) {
		if ( is_wp_error( $result ) ) {
			$message = trim( wp_strip_all_tags( $result->get_error_message() ) );
			if ( '' !== $message ) {
				return rtrim( $message, '.' ) . '.';
			}
		}
		return __( 'the update did not finish.', 'wp-recipe-maker' );
	}
}
