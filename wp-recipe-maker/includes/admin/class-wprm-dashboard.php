<?php
/**
 * Handle the Home page ("Dashboard" before 20.0.0, same address).
 *
 * @link       https://bootstrapped.ventures
 * @since      7.4.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin/modal
 */

/**
 * Handle the dashboard page.
 *
 * @since      7.4.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin/modal
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Dashboard {

	/**
	 * Register actions and filters.
	 *
	 * @since    7.4.0
	 */
	public static function init() {
		add_action( 'admin_menu', array( __CLASS__, 'add_dashboard_page' ) );
		add_action( 'admin_enqueue_scripts', array( __CLASS__, 'enqueue' ) );
	}

	/**
	 * Add the dashboard submenu to the WPRM menu.
	 *
	 * @since	7.4.0
	 */
	public static function add_dashboard_page() {
		// Writers (who may create recipes but not use all of Home) get the short Home, without news.
		$news_label = WPRM_Onboarding::can_use_home() ? self::get_news_label() : '';
		add_submenu_page( 'wprecipemaker', __( 'Home', 'wp-recipe-maker' ), __( 'Home', 'wp-recipe-maker' ) . $news_label, WPRM_Onboarding::menu_capability( 'features_dashboard_access' ), 'wprecipemaker', array( __CLASS__, 'page_template' ) );
	}

	/**
	 * Get the template for this submenu.
	 *
	 * @since    7.4.0
	 */
	public static function page_template() {
		// The header end marker makes WordPress put admin notices above the app, not inside its header.
		echo '<div class="wrap wprm-wrap"><hr class="wp-header-end"><div id="wprm-admin-dashboard">' . esc_html__( 'Loading...', 'wp-recipe-maker' ) . '</div></div>';
	}

	/**
	 * Enqueue stylesheets and scripts.
	 *
	 * @since    7.4.0
	 */
	public static function enqueue() {
		$screen = get_current_screen();

		// Only load on dashboard page.
		if ( 'toplevel_page_wprecipemaker' === $screen->id ) {
			wp_enqueue_style( 'wprm-admin-dashboard', WPRM_URL . 'dist/admin-dashboard.css', array(), WPRM_VERSION, 'all' );
			wp_enqueue_script( 'wprm-admin-dashboard', WPRM_URL . 'dist/admin-dashboard.js', array( 'wprm-admin', 'wprm-admin-modal' ), WPRM_VERSION, true );

			// The news counts as read once its list is on the screen (the news-read event of
			// WPRM_Onboarding::record()), not when the page loads.
			$news = self::get_news();

			$datetime = new DateTime();
			$today_formatted = $datetime->format( 'M j' );

			// The short Home for writers: their own recipes and the guide. Nothing about the site's
			// settings, plan, news or other people's recipes, and no add-on data (the filter).
			if ( ! WPRM_Onboarding::can_use_home() ) {
				wp_localize_script( 'wprm-admin-dashboard', 'wprm_admin_dashboard', array(
					'home' => WPRM_Onboarding_Home::get_writer_data(),
					'news' => array(),
					'marketing' => false,
					'feedback' => false,
				) );
				return;
			}

			// Home (docs/plans/archive/20.0.0-onboarding.md): the start or the overview, the feature list, the
			// news and the analytics card. The Health Check moved to Help.
			$localize_data = apply_filters( 'wprm_admin_dashboard_localize', array(
				'settings' => array(
					'analytics_enabled' => WPRM_Settings::get( 'analytics_enabled' ),
					'reports_url' => current_user_can( WPRM_Settings::get( 'features_reports_access' ) ) ? admin_url( 'admin.php?page=wprm_reports' ) : '',
				),
				'home' => WPRM_Onboarding_Home::get_data(),
				'news' => $news['items'],
				'today_formatted' => $today_formatted,
				'marketing' => false,
				// Also in home.feedback, which is up to date after each refresh of Home.
				'feedback' => self::show_feedback_request(),
			) );
			wp_localize_script( 'wprm-admin-dashboard', 'wprm_admin_dashboard', $localize_data );
		}
	}

	/**
	 * How many days a news item can count as new.
	 *
	 * @since 20.0.0
	 */
	const NEWS_NEW_DAYS = 60;

	/**
	 * Get news to display on the dashboard.
	 *
	 * @since    7.4.0
	 */
	public static function get_news() {
		$news = array();

		// Sources to get the news from, filterable.
		$sources = apply_filters( 'wprm_dashboard_news_sources', array( WPRM_DIR . 'news.json' ) );

		foreach ( $sources as $source ) {
			if ( file_exists( $source ) ) {
				$str = file_get_contents(
					$source,
					false,
					stream_context_create( array(
						'http' => array(
							'ignore_errors' => true,
						),
					))
				);
				if ( $str ) {
					$json = json_decode( $str, true );

					if ( $json && is_array( $json ) && isset( $json['news'] ) ) {
						$news = array_merge( $news, $json['news'] );
					}
				}
			}
		}

		// Allow filtering to add in news directly as well.
		$news = apply_filters( 'wprm_dashboard_news', $news );

		// Date and title need to be set.
		$news = array_filter( $news, function( $a ) { return isset( $a['date'] ) && $a['date'] && isset( $a['title'] ) && $a['title']; } );

		// Remove exact duplicates.
		$news = array_map( 'unserialize', array_unique( array_map( 'serialize', $news ) ) );

		// Format date & label key and indicate new.
		$latest_date = '';
		$last_read_date = self::get_last_news_read();

		// On a site that started on 20.0.0 or later, news from before the install is never new.
		if ( WPRM_Onboarding::is_new_site() ) {
			$decision = WPRM_Onboarding::get_site_decision();
			$installed = isset( $decision['time'] ) ? gmdate( 'Y-m-d', $decision['time'] ) : '';
			if ( $installed && ( ! $last_read_date || $last_read_date < $installed ) ) {
				$last_read_date = $installed;
			}
		}
		// Only recent news counts as new: someone who never opened the news is not told about
		// years of items, only the last 60 days.
		$new_after = gmdate( 'Y-m-d', time() - self::NEWS_NEW_DAYS * DAY_IN_SECONDS );
		if ( $last_read_date && $last_read_date > $new_after ) {
			$new_after = $last_read_date;
		}
		$new_news_count = 0;

		$news = array_map( function( $a ) use ( &$latest_date, $new_after, &$new_news_count ) {
			$datetime = new DateTime( $a['date'] );
			$a['date_formatted'] = $datetime->format( 'M j' );

			if ( isset( $a['label'] ) ) {
				$a['label_key'] = sanitize_key( $a['label'] );
			}

			// Keep track of latest date.
			if ( ! $latest_date || $latest_date < $a['date'] ) {
				$latest_date = $a['date'];
			}

			// Check if new.
			if ( $new_after < $a['date'] ) {
				$a['new'] = true;
				$new_news_count++;
			} else {
				$a['new'] = false;
			}

			return $a;
		}, $news );

		// Order news by date, descending.
		usort( $news, function($a, $b) {
			if ( $a['date'] == $b['date'] ) {
				return 0;
			}
			return $a['date'] > $b['date'] ? -1 : 1;
		} );

		return array(
			'items' => $news,
			'latest_date' => $latest_date,
			'last_read_date' => $last_read_date,
			'new_news_count' => $new_news_count,
		);
	}

	/**
	 * The feedback request, not in the first two weeks of a new site or while its Getting started
	 * list is open.
	 *
	 * @since 20.0.0
	 * @return bool
	 */
	public static function show_feedback_request() {
		if ( ! WPRM_Feedback::show_feedback_request() ) {
			return false;
		}
		if ( WPRM_Onboarding::is_new_site() ) {
			$decision = WPRM_Onboarding::get_site_decision();
			if ( isset( $decision['time'] ) && time() - $decision['time'] < 2 * WEEK_IN_SECONDS ) {
				return false;
			}
			if ( WPRM_Onboarding_Home::get_checklist() ) {
				return false;
			}
		}
		return true;
	}

	/**
	 * Update latest news date read.
	 *
	 * @since    7.4.0
	 */
	public static function update_last_news_read( $date ) {
		update_user_meta( get_current_user_id(), 'wprm_last_news_read', $date );
	}

	/**
	 * Get latest news date read.
	 *
	 * @since    7.4.0
	 */
	public static function get_last_news_read() {
		return get_user_meta( get_current_user_id(), 'wprm_last_news_read', true );
	}

	/**
	 * Get news count.
	 *
	 * @since    7.4.0
	 */
	public static function get_news_count() {
		if ( isset( $_GET['page'] ) && 'wprecipemaker' === $_GET['page'] ) {
			return 0;
		}

		$news = self::get_news();
		return $news['new_news_count'];
	}

	/**
	 * Get news label for menu.
	 *
	 * @since    7.4.0
	 */
	public static function get_news_label() {
		$news_count = self::get_news_count();
		
		$label = '';
		if ( 0 < $news_count ) {
			// translators: %s: the number of new news items.
			$news = sprintf( _n( '%s new news item', '%s new news items', $news_count, 'wp-recipe-maker' ), number_format_i18n( $news_count ) );
			$label = ' ' . sprintf( '<span style="float:right" class="update-plugins count-%1$d"><span class="plugin-count" aria-hidden="true">%1$d</span><span class="screen-reader-text">%2$s</span></span>', $news_count, $news );
		}

		return $label;
	}
}

WPRM_Dashboard::init();
