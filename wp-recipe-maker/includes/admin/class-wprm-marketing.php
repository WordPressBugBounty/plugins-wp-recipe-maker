<?php
/**
 * Responsible for promoting the plugin.
 *
 * @link       https://bootstrapped.ventures
 * @since      5.8.1
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin
 */

/**
 * Responsible for promoting the plugin.
 *
 * @since      5.8.1
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Marketing {

	private static $campaign = false;

	/**
	 * Register actions and filters.
	 *
	 * @since    5.8.1
	 */
	public static function init() {
		$campaigns = array(
			'black-friday-2025' => array(
				'start' => new DateTime( '2025-11-24 10:00:00', new DateTimeZone( 'Europe/Brussels' ) ),
				'end' => new DateTime( '2025-12-02 10:00:00', new DateTimeZone( 'Europe/Brussels' ) ),
				'url' => 'https://bootstrapped.ventures/black-friday/',
			),
			'birthday-2026' => array(
				'start' => new DateTime( '2026-01-24 10:00:00', new DateTimeZone( 'Europe/Brussels' ) ),
				'end' => new DateTime( '2026-01-31 10:00:00', new DateTimeZone( 'Europe/Brussels' ) ),
				'url' => 'https://bootstrapped.ventures/birthday-discount/',
			),
			'black-friday-2026' => array(
				'start' => new DateTime( '2026-11-23 10:00:00', new DateTimeZone( 'Europe/Brussels' ) ),
				'end' => new DateTime( '2026-12-01 10:00:00', new DateTimeZone( 'Europe/Brussels' ) ),
				'url' => 'https://bootstrapped.ventures/black-friday/',
			),
			'birthday-2027' => array(
				'start' => new DateTime( '2027-01-24 10:00:00', new DateTimeZone( 'Europe/Brussels' ) ),
				'end' => new DateTime( '2027-01-31 10:00:00', new DateTimeZone( 'Europe/Brussels' ) ),
				'url' => 'https://bootstrapped.ventures/birthday-discount/',
			),
			'black-friday-2027' => array(
				'start' => new DateTime( '2027-11-22 10:00:00', new DateTimeZone( 'Europe/Brussels' ) ),
				'end' => new DateTime( '2027-11-30 10:00:00', new DateTimeZone( 'Europe/Brussels' ) ),
				'url' => 'https://bootstrapped.ventures/black-friday/',
			),
			'birthday-2028' => array(
				'start' => new DateTime( '2028-01-24 10:00:00', new DateTimeZone( 'Europe/Brussels' ) ),
				'end' => new DateTime( '2028-01-31 10:00:00', new DateTimeZone( 'Europe/Brussels' ) ),
				'url' => 'https://bootstrapped.ventures/birthday-discount/',
			),
		);

		$now = new DateTime();

		foreach ( $campaigns as $id => $campaign ) {
			if ( $campaign['start'] < $now && $now < $campaign['end'] ) {
				$campaign['id'] = $id;

				// Add parameters to URL.
				$campaign['url'] .= '?utm_source=wprm&utm_medium=plugin&utm_campaign=' . urlencode( $id );

				// Get countdown interval.
				$now = new DateTime();
				$interval = $now->diff( $campaign['end'] );

				$campaign['countdown'] = array(
					'days' => $interval->days,
					'hours' => $interval->h,
					'minutes' => $interval->i,
					'seconds' => $interval->s,
				);

				self::$campaign = $campaign;
				break;
			}
		}

		if ( false !== self::$campaign ) {
			add_action( 'admin_menu', array( __CLASS__, 'add_submenu_page' ), 99 );
			add_filter( 'wprm_admin_dashboard_localize', array( __CLASS__, 'dashboard_marketing' ) );
			add_filter( 'wprm_admin_notices', array( __CLASS__, 'marketing_notice' ) );
			add_filter( 'wprm_dismissible_notice_ids', array( __CLASS__, 'dismissible_notice_ids' ) );
		}
	}

	/**
	 * Translate the offer when it is displayed, after WordPress has loaded the text domain.
	 */
	private static function get_offer() {
		$offer = self::$campaign;
		$birthday = 0 === strpos( $offer['id'], 'birthday-' );
		$offer['page_title'] = $birthday ? __( 'Birthday discount', 'wp-recipe-maker' ) : __( 'Black Friday & Cyber Monday', 'wp-recipe-maker' );
		$offer['page_text'] = wp_kses_post( $birthday
			? __( 'I’m celebrating my birthday with <strong>30% off any of our plugins</strong>.', 'wp-recipe-maker' )
			: __( 'Save <strong>30% on any of our plugins</strong>.', 'wp-recipe-maker' )
		);
		$offer['notice_title'] = $offer['page_title'];
		$offer['notice_text'] = __( 'Save 30% on any of our plugins', 'wp-recipe-maker' );
		return $offer;
	}

	/**
	 * Register the finite set of active campaign dismissal IDs.
	 *
	 * @param array $ids Known IDs.
	 * @return array
	 */
	public static function dismissible_notice_ids( $ids ) {
		if ( current_user_can( 'manage_options' ) && false !== self::$campaign ) {
			$ids[] = 'menu_' . self::$campaign['id'];
			$ids[] = 'dashboard_' . self::$campaign['id'];
		}
		return $ids;
	}

	/**
	 * Add the marketing menu page.
	 *
	 * @since    5.8.1
	 */
	public static function add_submenu_page() {
		$dismissed = WPRM_Notices::is_dismissed( 'menu_' . self::$campaign['id'] );

		if ( ! WPRM_Addons::is_active( 'elite' ) && ! $dismissed ) {
			add_submenu_page( 'wprecipemaker', __( 'WPRM discount', 'wp-recipe-maker' ), __( '30% discount', 'wp-recipe-maker' ), 'manage_options', 'wprm_marketing', array( __CLASS__, 'page_template' ) );
		}
	}

	/**
	 * Template for the marketing page.
	 *
	 * @since    5.8.1
	 */
	public static function page_template() {
		$campaign = self::get_offer();
		$time = $campaign['countdown'];
		$dismiss_url = wp_nonce_url( admin_url( 'admin.php?page=wprecipemaker&wprm_dismiss=menu_' . $campaign['id'] ), 'wprm_dismiss_menu_' . $campaign['id'] );
		?>
		<div class="wrap wprm-offer-page">
			<h1><?php echo esc_html( $campaign['page_title'] ); ?></h1>
			<div class="wprm-admin-dashboard-marketing">
				<div>
					<p><?php echo wp_kses_post( $campaign['page_text'] ); ?></p>
					<div class="wprm-admin-dashboard-marketing-countdown">
						<span class="dashicons dashicons-clock" aria-hidden="true"></span>
						<strong><?php esc_html_e( 'Time left', 'wp-recipe-maker' ); ?></strong>
						<?php
						/* translators: %s: days left in the sale. */
						printf( '<span>' . esc_html( _n( '%s day', '%s days', $time['days'], 'wp-recipe-maker' ) ) . '</span>', esc_html( number_format_i18n( $time['days'] ) ) );
						/* translators: %s: hours left in the sale. */
						printf( '<span>' . esc_html( _n( '%s hour', '%s hours', $time['hours'], 'wp-recipe-maker' ) ) . '</span>', esc_html( number_format_i18n( $time['hours'] ) ) );
						/* translators: %s: minutes left in the sale. */
						printf( '<span>' . esc_html( _n( '%s minute', '%s minutes', $time['minutes'], 'wp-recipe-maker' ) ) . '</span>', esc_html( number_format_i18n( $time['minutes'] ) ) );
						?>
					</div>
				</div>
				<div class="wprm-admin-dashboard-marketing-actions">
					<a href="<?php echo esc_url( $campaign['url'] ); ?>" target="_blank" rel="noopener" class="button button-primary button-compact"><?php esc_html_e( 'Learn more about the sale', 'wp-recipe-maker' ); ?></a>
					<a href="<?php echo esc_url( $dismiss_url ); ?>" class="wprm-admin-dashboard-marketing-actions-remove"><?php esc_html_e( 'Remove from my menu', 'wp-recipe-maker' ); ?></a>
				</div>
			</div>
		</div>
		<?php
	}

	/**
	 * Add marketing to the dashboard page.
	 *
	 * @since   7.6.0
	 * @param	array $dashboard Data passed along to the dashboard.
	 */
	public static function dashboard_marketing( $dashboard ) {
		$dashboard['marketing'] = false;

		if ( false !== self::$campaign ) {
			if ( ! WPRM_Notices::is_dismissed( 'dashboard_' . self::$campaign['id'] ) ) {
				$dashboard['marketing'] = self::get_offer();
			}
		}

		return $dashboard;
	}

	/**
	 * Show the marketing notice.
	 *
	 * @since    5.8.1
	 * @param	array $notices Existing notices.
	 */
	public static function marketing_notice( $notices ) {
		if ( ! WPRM_Addons::is_active( 'elite' ) ) {
			$campaign = self::get_offer();
			$notices[] = array(
				'id' => 'marketing_' . $campaign['id'],
				'title' => $campaign['notice_title'],
				'text' => '<p><a href="' . esc_url( $campaign['url'] ) . '" target="_blank" rel="noopener">' . esc_html( $campaign['notice_text'] ) . '</a></p>',
			);
		}

		return $notices;
	}
}

WPRM_Marketing::init();
