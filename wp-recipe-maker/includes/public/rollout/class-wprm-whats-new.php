<?php
/**
 * What changed in a release, told once per person: the splash after a major update, the line in
 * the recipe editor, the strip on Home and Help › What's new.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/rollout
 */

/**
 * docs/plans/archive/20.0.0-rollout.md, parts 1 to 4.
 *
 * - The releases come from one data file, whats-new.php.
 * - Who saw what is stored per person in the onboarding state (WPRM_Onboarding, key "seen"):
 *   splash-<version>, line-<version> and strip-<version>, with the version's dot as a dash.
 *   The splash counts as seen when the person presses its "Continue", not when it shows.
 * - Only a site that had the plugin before a release hears about it (site_had_plugin_before()).
 * - The installed version comes from WPRM_Rollout::versions(), so checks can pass any version.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/rollout
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Whats_New {

	/**
	 * The blog post about 20.0.0.
	 *
	 * @since 20.0.0
	 */
	const POST_URL_20 = 'https://bootstrapped.ventures/wp-recipe-maker-20-0-0/';

	/**
	 * Where every earlier change is listed.
	 *
	 * @since 20.0.0
	 */
	const CHANGELOG_URL = 'https://wordpress.org/plugins/wp-recipe-maker/#developers';

	/**
	 * The hidden page that shows a release's splash again (from Help, the editor line, a notice).
	 *
	 * @since 20.0.0
	 */
	const PAGE = 'wprm_whats_new';

	/**
	 * What the splash's "Continue" adds to the address of the page that was asked for, with a
	 * nonce of the same name: the person has dealt with the splash.
	 *
	 * @since 20.0.0
	 */
	const DONE_ARG = 'wprm_whats_new_done';

	/**
	 * The data file, read once per request.
	 *
	 * @since 20.0.0
	 * @var array|null
	 */
	private static $data = null;

	/**
	 * The release whose splash replaces the page in this request.
	 *
	 * @since 20.0.0
	 * @var array|null
	 */
	private static $takeover = null;

	/**
	 * Register actions and filters.
	 *
	 * @since 20.0.0
	 */
	public static function init() {
		// After WPRM_Admin_Menu::reorder_submenu_items (999): the menu as people see it.
		add_action( 'admin_menu', array( __CLASS__, 'admin_menu' ), 1000 );
		add_filter( 'admin_body_class', array( __CLASS__, 'admin_body_class' ) );
	}

	/*
	 * ---------------------------------------------------------------------------------------
	 * The releases.
	 * ---------------------------------------------------------------------------------------
	 */

	/**
	 * The data file: { entries, earlier }.
	 *
	 * @since 20.0.0
	 * @return array
	 */
	private static function data() {
		if ( null === self::$data ) {
			$data = include WPRM_DIR . 'includes/public/rollout/whats-new.php';
			self::$data = is_array( $data ) ? $data : array();
		}
		return self::$data;
	}

	/**
	 * Forget the data read in this request (checks change the filter).
	 *
	 * @since 20.0.0
	 */
	public static function reset() {
		self::$data = null;
		self::$takeover = null;
	}

	/**
	 * Every release with something to tell, newest first, cleaned. The filter lets checks and
	 * add-ons give other entries.
	 *
	 * @since 20.0.0
	 * @return array
	 */
	public static function entries() {
		$data = self::data();
		$entries = apply_filters( 'wprm_whats_new_entries', isset( $data['entries'] ) ? $data['entries'] : array() );
		$clean = array();

		foreach ( is_array( $entries ) ? $entries : array() as $entry ) {
			if ( ! is_array( $entry ) || empty( $entry['version'] ) || ! preg_match( '/^\d+\.\d+$/', $entry['version'] ) ) {
				continue;
			}
			$kind = isset( $entry['kind'] ) && 'major' === $entry['kind'] ? 'major' : 'minor';
			$clean[] = array_merge( $entry, array(
				'kind' => $kind,
				'title' => isset( $entry['title'] ) ? (string) $entry['title'] : '',
				'lines' => array_slice( isset( $entry['lines'] ) && is_array( $entry['lines'] ) ? array_values( $entry['lines'] ) : array(), 0, 3 ),
				'url' => isset( $entry['url'] ) ? (string) $entry['url'] : '',
				'date' => isset( $entry['date'] ) ? (string) $entry['date'] : '',
				'screens' => 'major' === $kind && isset( $entry['screens'] ) && is_array( $entry['screens'] ) ? array_values( $entry['screens'] ) : array(),
			) );
		}

		usort( $clean, function( $a, $b ) {
			return version_compare( self::full_version( $b['version'] ), self::full_version( $a['version'] ) );
		} );

		return $clean;
	}

	/**
	 * One entry by version.
	 *
	 * @since 20.0.0
	 * @param string $version Like "20.0".
	 * @return array|false
	 */
	public static function get_entry( $version ) {
		foreach ( self::entries() as $entry ) {
			if ( $entry['version'] === $version ) {
				return $entry;
			}
		}
		return false;
	}

	/**
	 * "20.0" as "20.0.0", for version_compare().
	 *
	 * @since 20.0.0
	 * @param string $version Version.
	 * @return string
	 */
	public static function full_version( $version ) {
		$parts = explode( '.', (string) $version );
		while ( count( $parts ) < 3 ) {
			$parts[] = '0';
		}
		return implode( '.', $parts );
	}

	/**
	 * The major number of a version: "20" of "20.1.3".
	 *
	 * @since 20.0.0
	 * @param string $version Version.
	 * @return string
	 */
	public static function major( $version ) {
		$parts = explode( '.', (string) $version );
		return $parts[0];
	}

	/**
	 * The installed version of WP Recipe Maker.
	 *
	 * @since 20.0.0
	 * @return string
	 */
	public static function installed_version() {
		$versions = WPRM_Rollout::versions();
		return $versions['free'];
	}

	/**
	 * Whether a release is installed: the entry's version or a later one of the same major.
	 *
	 * @since 20.0.0
	 * @param array $entry Entry.
	 * @return bool
	 */
	private static function is_installed( $entry ) {
		$installed = self::installed_version();
		return self::major( $installed ) === self::major( $entry['version'] )
			&& version_compare( self::full_version( $entry['version'] ), $installed, '<=' );
	}

	/**
	 * Whether this site had WP Recipe Maker before a version (WPRM_Onboarding's site decision):
	 * an existing site always, a site that started on 20.0.0 or later only when it started on an
	 * older version than this one. An undecided site counts as existing, as everywhere else.
	 *
	 * @since 20.0.0
	 * @param string $version Like "20.0".
	 * @return bool
	 */
	public static function site_had_plugin_before( $version ) {
		$decision = WPRM_Onboarding::get_site_decision();
		if ( ! $decision || 'new' !== $decision['start'] ) {
			return true;
		}
		$started = isset( $decision['version'] ) ? (string) $decision['version'] : '';
		if ( '' === $started ) {
			return false;
		}
		return version_compare( $started, self::full_version( $version ), '<' );
	}

	/**
	 * Every id a person's "seen" state may hold.
	 *
	 * @since 20.0.0
	 * @return array
	 */
	public static function seen_ids() {
		$ids = array();
		foreach ( self::entries() as $entry ) {
			foreach ( array( 'splash', 'line', 'strip', 'help' ) as $what ) {
				$ids[] = self::seen_id( $what, $entry['version'] );
			}
		}
		return $ids;
	}

	/**
	 * The id of what was seen: splash-20-0.
	 *
	 * @since 20.0.0
	 * @param string $what    splash, line, strip or help.
	 * @param string $version Like "20.0".
	 * @return string
	 */
	public static function seen_id( $what, $version ) {
		return $what . '-' . str_replace( '.', '-', $version );
	}

	/**
	 * Whether the current person saw something.
	 *
	 * @since 20.0.0
	 * @param string $id Seen id.
	 * @return bool
	 */
	public static function has_seen( $id ) {
		$state = WPRM_Onboarding::get_user_state();
		return isset( $state['seen'][ $id ] );
	}

	/**
	 * Record for the current person.
	 *
	 * @since 20.0.0
	 * @param string $id Seen id.
	 * @return array|WP_Error The person's state.
	 */
	public static function mark_seen( $id ) {
		$state = WPRM_Onboarding::record( 'seen', $id );
		// record() answers with the state it wanted to save. When the site could not save it,
		// say so: the splash's "Continue" then shows the page instead of the splash again.
		if ( ! is_wp_error( $state ) && ! self::has_seen( $id ) ) {
			return new WP_Error( 'wprm_whats_new_not_saved', __( 'This could not be saved.', 'wp-recipe-maker' ), array( 'status' => 500 ) );
		}
		return $state;
	}

	/*
	 * ---------------------------------------------------------------------------------------
	 * Who sees what.
	 * ---------------------------------------------------------------------------------------
	 */

	/**
	 * The major release whose splash belongs to the installed version: 20.0 on 20.0.x and 20.3.
	 *
	 * @since 20.0.0
	 * @return array|false
	 */
	public static function splash_entry() {
		foreach ( self::entries() as $entry ) {
			if ( 'major' === $entry['kind'] && $entry['screens'] && self::is_installed( $entry ) ) {
				return $entry;
			}
		}
		return false;
	}

	/**
	 * Whether a new version announces itself: the splash in place of the first plugin page and
	 * the line on top of the recipe editor. A site switches both off with
	 * define( 'WPRM_WHATS_NEW_ANNOUNCE', false ); in wp-config.php or with the filter. Help ›
	 * What's new, the notice on Help and the strip on Home stay: they wait until someone opens
	 * those pages. The automated tests switch it off, so a test gets the page it asks for.
	 *
	 * @since 20.0.0
	 * @return bool
	 */
	public static function announces() {
		$announces = ! defined( 'WPRM_WHATS_NEW_ANNOUNCE' ) || WPRM_WHATS_NEW_ANNOUNCE;

		/**
		 * Whether a new version shows its splash and its line in the recipe editor.
		 *
		 * @since 20.0.0
		 * @param bool $announces False when WPRM_WHATS_NEW_ANNOUNCE is defined as false.
		 */
		return (bool) apply_filters( 'wprm_whats_new_announce', $announces );
	}

	/**
	 * Whether the current person gets the splash on the plugin page they open now: a site that
	 * had the plugin before this major version, a person who has not seen it, and not while the
	 * onboarding start shows. The page itself (a plugin page they may open) is checked by the
	 * caller.
	 *
	 * @since 20.0.0
	 * @return array|false The entry.
	 */
	public static function shows_splash() {
		if ( ! is_user_logged_in() || ! self::announces() ) {
			return false;
		}
		$entry = self::splash_entry();
		if ( ! $entry || ! self::site_had_plugin_before( $entry['version'] ) ) {
			return false;
		}
		if ( self::has_seen( self::seen_id( 'splash', $entry['version'] ) ) ) {
			return false;
		}
		if ( WPRM_Onboarding::shows_start() ) {
			return false;
		}
		return $entry;
	}

	/**
	 * The line on top of the recipe editor (mockup m4) for someone who did not see the splash:
	 * once per person who may create recipes, until they close it or follow its link.
	 *
	 * @since 20.0.0
	 * @return array|false { id, title, text, url }.
	 */
	public static function editor_line() {
		if ( ! is_user_logged_in() || ! self::announces() || ! WPRM_Onboarding::can( 'create_recipes' ) ) {
			return false;
		}
		$entry = self::splash_entry();
		if ( ! $entry || empty( $entry['editor'] ) || ! self::site_had_plugin_before( $entry['version'] ) ) {
			return false;
		}
		$line = self::seen_id( 'line', $entry['version'] );
		if ( self::has_seen( $line ) || self::has_seen( self::seen_id( 'splash', $entry['version'] ) ) ) {
			return false;
		}
		return array(
			'id' => $line,
			'title' => isset( $entry['editor']['title'] ) ? $entry['editor']['title'] : '',
			'text' => isset( $entry['editor']['text'] ) ? $entry['editor']['text'] : '',
			'url' => self::whats_new_url(),
		);
	}

	/**
	 * The strip on Home (mockup m5): the newest minor release of the installed major the person
	 * has not closed, on a site that had the plugin before it.
	 *
	 * @since 20.0.0
	 * @return array|false { id, version, title, lines, url, allUrl }.
	 */
	public static function home_strip() {
		if ( ! is_user_logged_in() ) {
			return false;
		}
		foreach ( self::entries() as $entry ) {
			if ( 'minor' !== $entry['kind'] || ! self::is_installed( $entry ) ) {
				continue;
			}
			// Only the newest one counts: closing it never brings an older one back.
			$id = self::seen_id( 'strip', $entry['version'] );
			if ( ! self::site_had_plugin_before( $entry['version'] ) || self::has_seen( $id ) ) {
				return false;
			}
			return array(
				'id' => $id,
				'version' => $entry['version'],
				'title' => $entry['title'],
				'lines' => $entry['lines'],
				'url' => $entry['url'],
				'allUrl' => self::whats_new_url(),
			);
		}
		return false;
	}

	/**
	 * Help › What's new (mockup m6): every entry, newest first, with the 20.0 actions. The before
	 * and after and the way back are only for a site that had the plugin before that release.
	 *
	 * @since 20.0.0
	 * @return array { entries, earlier, changelogUrl }.
	 */
	public static function help_data() {
		$splash = self::splash_entry();
		$go_back = WPRM_Go_Back::is_offered();
		$entries = array();

		foreach ( self::entries() as $entry ) {
			if ( version_compare( self::full_version( $entry['version'] ), self::installed_version(), '>' ) ) {
				continue;
			}
			$item = array(
				'version' => $entry['version'],
				'date' => self::date_label( $entry['date'] ),
				'kind' => $entry['kind'],
				'title' => $entry['title'],
				'lines' => $entry['lines'],
				'url' => $entry['url'],
				'pictures' => array(),
				'beforeAfterUrl' => '',
				'goBack' => false,
			);
			if ( $entry['screens'] ) {
				// A site that started on this version never saw the old screens: no before and
				// after, and no way back to a version it never had.
				$had_before = self::site_had_plugin_before( $entry['version'] );
				$item['beforeAfterUrl'] = $had_before ? self::page_url( $entry['version'] ) : '';
				foreach ( $entry['screens'] as $screen ) {
					$item['pictures'][] = array(
						'url' => self::image_url( $entry['version'], $screen['after'] ),
						'alt' => isset( $screen['afterAlt'] ) ? $screen['afterAlt'] : '',
					);
				}
				$item['goBack'] = $had_before && $go_back && $splash && $splash['version'] === $entry['version'];
			}
			$entries[] = $item;
		}

		$data = self::data();
		$earlier = isset( $data['earlier'] ) ? $data['earlier'] : array();

		return array(
			'entries' => $entries,
			'earlier' => array(
				'version' => isset( $earlier['version'] ) ? $earlier['version'] : '',
				'date' => isset( $earlier['date'] ) ? self::date_label( $earlier['date'] ) : '',
			),
			'changelogUrl' => self::CHANGELOG_URL,
			'goBackUrl' => WPRM_Go_Back::page_url(),
			'notice' => self::help_notice(),
		);
	}

	/**
	 * The notice on top of Help: the place people look once the splash is behind them and the
	 * new screens turn out to come at a bad moment. For who may go back (WPRM_Go_Back::is_offered())
	 * on a site that had the plugin before this major version, until they close it.
	 *
	 * @since 20.0.0
	 * @return array|false { id, version, beforeAfterUrl, goBackUrl, goBackLabel }.
	 */
	public static function help_notice() {
		$entry = self::splash_entry();
		if ( ! $entry || ! self::site_had_plugin_before( $entry['version'] ) || ! WPRM_Go_Back::is_offered() ) {
			return false;
		}
		$id = self::seen_id( 'help', $entry['version'] );
		if ( self::has_seen( $id ) ) {
			return false;
		}
		return array(
			'id' => $id,
			'version' => self::full_version( $entry['version'] ),
			'beforeAfterUrl' => self::page_url( $entry['version'] ),
			'goBackUrl' => WPRM_Go_Back::page_url(),
			'goBackLabel' => WPRM_Go_Back::link_label(),
		);
	}

	/**
	 * "December 2026" for a release date.
	 *
	 * @since 20.0.0
	 * @param string $date Y-m-d.
	 * @return string
	 */
	private static function date_label( $date ) {
		$time = $date ? strtotime( $date . ' 12:00:00' ) : false;
		return $time ? date_i18n( 'F Y', $time ) : '';
	}

	/**
	 * A picture of an entry.
	 *
	 * @since 20.0.0
	 * @param string $version Like "20.0".
	 * @param string $file    File name.
	 * @return string
	 */
	public static function image_url( $version, $file ) {
		return WPRM_URL . 'assets/images/whats-new/' . rawurlencode( $version ) . '/' . rawurlencode( basename( (string) $file ) );
	}

	/**
	 * Where "See what's new" and "All changes" go: Help › What's new for people who may open
	 * Help, the splash page for the others.
	 *
	 * @since 20.0.0
	 * @return string
	 */
	public static function whats_new_url() {
		if ( current_user_can( WPRM_Settings::get( 'features_faq_access' ) ) ) {
			return admin_url( 'admin.php?page=wprm_faq#/whats-new' );
		}
		$entry = self::splash_entry();
		return $entry ? self::page_url( $entry['version'] ) : admin_url();
	}

	/**
	 * The page that shows a release's splash again.
	 *
	 * @since 20.0.0
	 * @param string $version Like "20.0".
	 * @return string
	 */
	public static function page_url( $version ) {
		return admin_url( 'admin.php?page=' . self::PAGE . '&release=' . rawurlencode( $version ) );
	}

	/**
	 * Whether the current person may look at what changed: someone who may open a page of the
	 * plugin's menu, or write recipes.
	 *
	 * @since 20.0.0
	 * @return bool
	 */
	public static function can_view() {
		if ( WPRM_Onboarding::can( 'create_recipes' ) ) {
			return true;
		}
		global $submenu;
		if ( isset( $submenu['wprecipemaker'] ) && is_array( $submenu['wprecipemaker'] ) ) {
			foreach ( $submenu['wprecipemaker'] as $item ) {
				if ( isset( $item[1] ) && current_user_can( $item[1] ) ) {
					return true;
				}
			}
		}
		return current_user_can( WPRM_Settings::get( 'features_dashboard_access' ) );
	}

	/*
	 * ---------------------------------------------------------------------------------------
	 * The splash.
	 * ---------------------------------------------------------------------------------------
	 */

	/**
	 * The hidden splash page, and the splash on each page of the plugin's menu.
	 *
	 * @since 20.0.0
	 */
	public static function admin_menu() {
		// A page outside any menu. WordPress files it under an empty parent, which would also make
		// that empty parent the open menu (get_admin_page_parent()); without that entry the
		// parent_file filter of load_page() decides, and the plugin's menu stays open.
		$page_hook = add_submenu_page( '', __( 'What\'s new', 'wp-recipe-maker' ), '', 'read', self::PAGE, array( __CLASS__, 'page_template' ) );
		remove_submenu_page( '', self::PAGE );
		if ( $page_hook ) {
			add_action( 'load-' . $page_hook, array( __CLASS__, 'load_page' ) );
		}

		foreach ( self::menu_pages() as $slug => $title ) {
			$hook = get_plugin_page_hookname( $slug, 'wprecipemaker' );
			if ( $hook ) {
				add_action( 'load-' . $hook, array( __CLASS__, 'maybe_take_over' ) );
			}
		}
	}

	/**
	 * On the load of the hidden page: give it a title (a page that is not in the menu has none,
	 * which WordPress warns about in the header) and keep the plugin's menu open.
	 *
	 * @since 20.0.0
	 */
	public static function load_page() {
		global $title;
		$title = __( 'What\'s new', 'wp-recipe-maker' ); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
		add_filter( 'parent_file', array( __CLASS__, 'parent_file' ) );
	}

	/**
	 * Keep the plugin's menu open on the hidden page.
	 *
	 * @since 20.0.0
	 * @param string $parent_file Menu to open.
	 * @return string
	 */
	public static function parent_file( $parent_file ) {
		return 'wprecipemaker';
	}

	/**
	 * The pages of the plugin's menu: slug => name as the menu shows it. Hidden pages (the editor
	 * page of the front-end frame, running imports, this page) are not in the menu.
	 *
	 * @since 20.0.0
	 * @return array
	 */
	public static function menu_pages() {
		global $submenu;
		$pages = array();
		if ( isset( $submenu['wprecipemaker'] ) && is_array( $submenu['wprecipemaker'] ) ) {
			foreach ( $submenu['wprecipemaker'] as $item ) {
				if ( empty( $item[2] ) || false !== strpos( $item[2], '.php' ) || false !== strpos( $item[2], '://' ) ) {
					continue;
				}
				// "Home <span class=…>3</span>": the name without its count.
				$name = isset( $item[0] ) ? preg_replace( '/<span.*$/s', '', $item[0] ) : '';
				$pages[ $item[2] ] = trim( wp_strip_all_tags( $name ) );
			}
		}
		return $pages;
	}

	/**
	 * On the load of a plugin page: show the splash in place of the page when it is due. The
	 * person asked for this page, so "Continue" goes to the same address. The splash keeps showing
	 * on every plugin page until the person presses "Continue": leaving it through the menu, a
	 * reload or a closed tab doesn't count as having seen it (Brecht, 2026-12-08).
	 *
	 * @since 20.0.0
	 */
	public static function maybe_take_over() {
		if ( ! isset( $_SERVER['REQUEST_METHOD'] ) || 'GET' !== $_SERVER['REQUEST_METHOD'] || wp_doing_ajax() || isset( $_GET['noheader'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification
			return;
		}
		// "Continue" was pressed: record it and go to the page that was asked for, at its own address.
		// Also when the splash is no longer due (pressed in a second tab): the address is cleaned.
		if ( isset( $_GET[ self::DONE_ARG ] ) ) { // phpcs:ignore WordPress.Security.NonceVerification
			$entry = self::shows_splash();
			$nonce = isset( $_GET['_wpnonce'] ) ? sanitize_text_field( wp_unslash( $_GET['_wpnonce'] ) ) : '';
			if ( $entry && wp_verify_nonce( $nonce, self::DONE_ARG ) ) {
				$recorded = self::mark_seen( self::seen_id( 'splash', $entry['version'] ) );
				if ( is_wp_error( $recorded ) ) {
					// It can't be recorded: the page shows, or the splash could never be left.
					return;
				}
			}
			// With a link that is no longer valid nothing is recorded and the splash shows again.
			// Without the host name: WordPress only trusts the site's own host in a redirect, and
			// an admin on another host name would land on the Dashboard instead.
			wp_safe_redirect( wp_make_link_relative( self::current_url() ) );
			exit;
		}

		$entry = self::shows_splash();
		if ( ! $entry ) {
			return;
		}

		$hook = substr( current_filter(), strlen( 'load-' ) );
		$page = isset( $_GET['page'] ) ? sanitize_key( wp_unslash( $_GET['page'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification
		$pages = self::menu_pages();

		self::$takeover = array(
			'entry' => $entry,
			'continueUrl' => add_query_arg(
				array(
					self::DONE_ARG => '1',
					'_wpnonce' => wp_create_nonce( self::DONE_ARG ),
				),
				self::current_url()
			),
			'continueName' => isset( $pages[ $page ] ) ? $pages[ $page ] : '',
		);

		// The page's own output gives way to the splash.
		remove_all_actions( $hook );
		add_action( $hook, array( __CLASS__, 'render_takeover' ) );
	}

	/**
	 * The address of this request, on admin.php with the same query string, without what the
	 * splash's "Continue" adds.
	 *
	 * @since 20.0.0
	 * @return string
	 */
	private static function current_url() {
		$query = isset( $_SERVER['QUERY_STRING'] ) ? wp_unslash( $_SERVER['QUERY_STRING'] ) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput
		$url = admin_url( 'admin.php' . ( '' !== $query ? '?' . $query : '' ) );
		if ( isset( $_GET[ self::DONE_ARG ] ) ) { // phpcs:ignore WordPress.Security.NonceVerification
			$url = remove_query_arg( array( self::DONE_ARG, '_wpnonce' ), $url );
		}
		return $url;
	}

	/**
	 * Whether this request shows the splash.
	 *
	 * @since 20.0.0
	 * @return bool
	 */
	public static function is_taking_over() {
		return null !== self::$takeover;
	}

	/**
	 * Body class for the splash, on the page it replaced and on its own page.
	 *
	 * @since 20.0.0
	 * @param string $classes Classes.
	 * @return string
	 */
	public static function admin_body_class( $classes ) {
		global $plugin_page;
		if ( self::is_taking_over() || self::PAGE === $plugin_page ) {
			$classes .= ' wprm-whats-new-page';
		}
		return $classes;
	}

	/**
	 * Output of a plugin page that the splash replaced.
	 *
	 * @since 20.0.0
	 */
	public static function render_takeover() {
		if ( ! self::$takeover ) {
			return;
		}
		$name = self::$takeover['continueName'];
		self::render( self::$takeover['entry'], array(
			'url' => self::$takeover['continueUrl'],
			/* translators: %s: name of the plugin page the person opened, like Manage. */
			'label' => $name ? sprintf( __( 'Continue to %s', 'wp-recipe-maker' ), $name ) : __( 'Continue', 'wp-recipe-maker' ),
			'keepHash' => true,
		) );
	}

	/**
	 * The splash page (admin.php?page=wprm_whats_new&release=20.0): the splash again, without
	 * marking anything.
	 *
	 * @since 20.0.0
	 */
	public static function page_template() {
		if ( ! self::can_view() ) {
			wp_die( esc_html__( 'Sorry, you are not allowed to access this page.', 'wp-recipe-maker' ), 403 );
		}
		$version = isset( $_GET['release'] ) ? sanitize_text_field( wp_unslash( $_GET['release'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification
		$entry = $version ? self::get_entry( $version ) : self::splash_entry();
		if ( ! $entry || ! $entry['screens'] ) {
			$entry = self::splash_entry();
		}
		if ( ! $entry ) {
			echo '<div class="wrap"><h1>' . esc_html__( 'What\'s new', 'wp-recipe-maker' ) . '</h1><p>' . esc_html__( 'There is nothing new to show for this version.', 'wp-recipe-maker' ) . '</p></div>';
			return;
		}

		if ( current_user_can( WPRM_Settings::get( 'features_faq_access' ) ) ) {
			$continue = array( 'url' => admin_url( 'admin.php?page=wprm_faq#/whats-new' ), 'label' => __( 'Back to What\'s new', 'wp-recipe-maker' ) );
		} elseif ( current_user_can( WPRM_Settings::get( 'features_dashboard_access' ) ) ) {
			$continue = array( 'url' => admin_url( 'admin.php?page=wprecipemaker' ), 'label' => __( 'Continue to Home', 'wp-recipe-maker' ) );
		} else {
			$continue = array( 'url' => admin_url(), 'label' => __( 'Continue', 'wp-recipe-maker' ) );
		}
		$continue['keepHash'] = false;
		$continue['again'] = true;

		self::render( $entry, $continue );
	}

	/**
	 * The splash (mockup m1). Works without JavaScript: every screen shows one under the other,
	 * the script turns them into tabs.
	 *
	 * @since 20.0.0
	 * @param array $entry    Entry.
	 * @param array $continue { url, label, keepHash, again }.
	 */
	public static function render( $entry, $continue ) {
		$splash = isset( $entry['splash'] ) && is_array( $entry['splash'] ) ? $entry['splash'] : array();
		$title = isset( $splash['title'] ) ? $splash['title'] : $entry['title'];
		$text = isset( $splash['text'] ) ? $splash['text'] : '';
		$kept = isset( $splash['kept'] ) && is_array( $splash['kept'] ) ? $splash['kept'] : array();
		// The release by its full name, "20.0.0": that is what the blog post and the changelog call it.
		$release = self::full_version( $entry['version'] );
		$current = self::splash_entry();
		$go_back = WPRM_Go_Back::is_offered() && $current && $current['version'] === $entry['version'];
		?>
		<div class="wrap wprm-whats-new-splash" id="wprm-whats-new-splash" data-keep-hash="<?php echo ! empty( $continue['keepHash'] ) ? '1' : '0'; ?>">
			<?php // WordPress moves admin notices here, above the splash, instead of under its heading. ?>
			<hr class="wp-header-end">
			<p class="wprm-whats-new-eyebrow">
				<?php
				/* translators: %s: version number, like 20.0.0. */
				echo esc_html( sprintf( __( 'WP Recipe Maker %s', 'wp-recipe-maker' ), $release ) );
				?>
			</p>
			<h1 id="wprm-whats-new-title" tabindex="-1"><?php echo esc_html( $title ); ?></h1>
			<?php if ( $text ) : ?>
				<p class="wprm-whats-new-intro"><?php echo esc_html( $text ); ?></p>
			<?php endif; ?>
			<?php if ( $kept ) : ?>
				<ul class="wprm-whats-new-kept">
					<?php foreach ( $kept as $line ) : ?>
						<li><svg aria-hidden="true" focusable="false" width="14" height="14" viewBox="0 0 16 16"><path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><?php echo esc_html( $line ); ?></li>
					<?php endforeach; ?>
				</ul>
			<?php endif; ?>

			<div class="wprm-whats-new-tabs" role="tablist" aria-label="<?php esc_attr_e( 'Rebuilt screens', 'wp-recipe-maker' ); ?>" hidden>
				<?php foreach ( $entry['screens'] as $index => $screen ) : ?>
					<button type="button" role="tab" id="wprm-whats-new-tab-<?php echo esc_attr( $screen['id'] ); ?>" aria-controls="wprm-whats-new-panel-<?php echo esc_attr( $screen['id'] ); ?>" aria-selected="<?php echo 0 === $index ? 'true' : 'false'; ?>" tabindex="<?php echo 0 === $index ? '0' : '-1'; ?>"><?php echo esc_html( $screen['label'] ); ?></button>
				<?php endforeach; ?>
			</div>

			<?php foreach ( $entry['screens'] as $index => $screen ) : ?>
				<section class="wprm-whats-new-panel" id="wprm-whats-new-panel-<?php echo esc_attr( $screen['id'] ); ?>" aria-labelledby="wprm-whats-new-heading-<?php echo esc_attr( $screen['id'] ); ?>">
					<h2 class="wprm-whats-new-panel-heading" id="wprm-whats-new-heading-<?php echo esc_attr( $screen['id'] ); ?>"><?php echo esc_html( $screen['label'] ); ?></h2>
					<div class="wprm-whats-new-pictures">
						<figure>
							<span class="wprm-whats-new-badge"><?php esc_html_e( 'Before', 'wp-recipe-maker' ); ?></span>
							<img src="<?php echo esc_url( self::image_url( $entry['version'], $screen['before'] ) ); ?>" alt="<?php echo esc_attr( isset( $screen['beforeAlt'] ) ? $screen['beforeAlt'] : '' ); ?>" width="1280" height="800" <?php echo 0 === $index ? '' : 'loading="lazy"'; ?>>
						</figure>
						<figure>
							<span class="wprm-whats-new-badge wprm-whats-new-badge-now"><?php esc_html_e( 'Now', 'wp-recipe-maker' ); ?></span>
							<img src="<?php echo esc_url( self::image_url( $entry['version'], $screen['after'] ) ); ?>" alt="<?php echo esc_attr( isset( $screen['afterAlt'] ) ? $screen['afterAlt'] : '' ); ?>" width="1280" height="800" <?php echo 0 === $index ? '' : 'loading="lazy"'; ?>>
						</figure>
					</div>
					<?php if ( ! empty( $screen['highlights'] ) ) : ?>
						<ul class="wprm-whats-new-highlights">
							<?php foreach ( array_slice( $screen['highlights'], 0, 3 ) as $pair ) : ?>
								<li><strong><?php echo esc_html( $pair['title'] ); ?></strong><span><?php echo esc_html( $pair['text'] ); ?></span></li>
							<?php endforeach; ?>
						</ul>
					<?php endif; ?>
				</section>
			<?php endforeach; ?>

			<?php if ( ! empty( $splash['templates'] ) ) : ?>
				<?php self::render_templates( $splash['templates'] ); ?>
			<?php endif; ?>

			<div class="wprm-whats-new-actions">
				<div class="wprm-whats-new-buttons">
					<a class="button button-primary wprm-whats-new-continue" href="<?php echo esc_url( $continue['url'] ); ?>"><?php echo esc_html( $continue['label'] ); ?></a>
					<?php if ( $entry['url'] ) : ?>
						<a class="button wprm-whats-new-post wprm-icon-link" href="<?php echo esc_url( $entry['url'] ); ?>" target="_blank" rel="noopener noreferrer">
							<?php
							/* translators: %s: version number, like 20.0.0. */
							echo esc_html( sprintf( __( 'Read what\'s new in %s', 'wp-recipe-maker' ), $release ) );
							?>
							<span class="dashicons dashicons-external" aria-hidden="true"></span><span class="screen-reader-text"><?php esc_html_e( '(opens in a new tab)', 'wp-recipe-maker' ); ?></span>
						</a>
					<?php endif; ?>
				</div>
				<?php if ( $go_back ) : ?>
					<p class="wprm-whats-new-go-back">
						<?php esc_html_e( 'Not a good moment to switch?', 'wp-recipe-maker' ); ?>
						<a href="<?php echo esc_url( WPRM_Go_Back::page_url() ); ?>" data-wprm-go-back="1"><?php echo esc_html( WPRM_Go_Back::link_label() ); ?></a>
					</p>
				<?php endif; ?>
			</div>
			<?php if ( empty( $continue['again'] ) && current_user_can( WPRM_Settings::get( 'features_faq_access' ) ) ) : ?>
				<p class="wprm-whats-new-again"><?php esc_html_e( 'You can open this again under Help › What\'s new.', 'wp-recipe-maker' ); ?></p>
			<?php endif; ?>
		</div>
		<?php
	}

	/**
	 * Show the release's designs without making a request to Kitchen.
	 *
	 * @since 20.0.0
	 * @param array $templates Each preview has a name, local filename, Premium flag and alt text.
	 */
	private static function render_templates( $templates ) {
		$origin = WPRM_Kitchen_Client::get_origin();
		if ( is_wp_error( $origin ) ) {
			return;
		}

		$admin = current_user_can( 'manage_options' );
		$connected = $admin && WPRM_Api_App_Kitchen::get_connection_id();
		$browse = $origin . ( $connected ? '/app/templates?view=discover' : '/templates' );
		?>
		<section class="wprm-whats-new-templates" aria-labelledby="wprm-whats-new-templates-title">
			<h2 id="wprm-whats-new-templates-title"><?php esc_html_e( 'New recipe card templates in WPRM Kitchen', 'wp-recipe-maker' ); ?></h2>
			<ul>
				<?php foreach ( $templates as list( $name, $file, $premium, $alt ) ) : ?>
					<li>
						<img src="<?php echo esc_url( WPRM_URL . 'assets/images/kitchen/' . rawurlencode( basename( $file ) ) ); ?>" alt="<?php echo esc_attr( $alt ); ?>" width="360" height="450" loading="lazy">
						<strong><?php echo esc_html( $name ); ?></strong>
						<span><?php echo $premium ? esc_html__( 'Premium', 'wp-recipe-maker' ) : esc_html__( 'Free', 'wp-recipe-maker' ); ?></span>
					</li>
				<?php endforeach; ?>
			</ul>
			<div class="wprm-whats-new-browse">
				<a class="button wprm-icon-link" href="<?php echo esc_url( $browse ); ?>" target="_blank" rel="noopener noreferrer">
					<?php esc_html_e( 'Browse templates in WPRM Kitchen', 'wp-recipe-maker' ); ?>
					<span class="dashicons dashicons-external" aria-hidden="true"></span><span class="screen-reader-text"><?php esc_html_e( '(opens in a new tab)', 'wp-recipe-maker' ); ?></span>
				</a>
				<?php if ( $admin && apply_filters( 'wprm_kitchen_personalized_templates', true ) ) : ?>
					<p>
						<?php if ( WPRM_Addons::is_active( 'premium' ) ) : ?>
							<?php esc_html_e( 'Your Premium plan includes three personalized designs for your site. Request them in the Template Editor.', 'wp-recipe-maker' ); ?>
						<?php else : ?>
							<?php esc_html_e( 'With WP Recipe Maker Premium, you can also request three designs tailored to your site.', 'wp-recipe-maker' ); ?>
						<?php endif; ?>
					</p>
				<?php endif; ?>
			</div>
		</section>
		<?php
	}
}

WPRM_Whats_New::init();
