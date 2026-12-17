<?php
/**
 * Template to be used for the print page.
 *
 * @link       https://bootstrapped.ventures
 * @since      4.0.3
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/templates/public
 */

// The Settings page's print proof can render this template more than once in one request.
if ( ! function_exists( 'wprm_maybe_redirect_to_parent_post' ) ) {
	function wprm_maybe_redirect_to_parent_post( $output ) {
		if ( WPRM_Settings::get( 'print_page_redirect' ) && isset( $output['url'] ) ) {
			// Use timeout to make sure args (set by clicking on print button in a parent post) are set.
			echo '<script>setTimeout( () => { window.WPRMPrint.maybeRedirect("' . esc_url( $output['url'] ) . '"); }, 100 );</script>';
		}
	}
}

?>
<!DOCTYPE html>
<html <?php echo wp_kses_post( get_language_attributes() ); ?>>
	<head>
		<title><?php echo esc_html( isset( $output['title'] ) && $output['title'] ? $output['title'] : get_bloginfo( 'name' ) ); ?></title>
		<meta http-equiv="Content-Type" content="text/html; charset=<?php echo esc_attr( get_bloginfo( 'charset' ) ); ?>" />
		<meta name="viewport" content="width=device-width, initial-scale=1"/>
		<meta name="robots" content="noindex">
		<?php if ( WPRM_Settings::get( 'metadata_pinterest_disable_print_page' ) ) : ?>
			<meta name="pinterest" content="nopin" />
		<?php endif; ?>
		<?php wp_site_icon(); ?>
		<?php
		if ( isset( $output['assets'] ) ) {
			$serialized = array_map( 'serialize', $output['assets'] );
			$unique = array_unique( $serialized );
			$assets = array_intersect_key( $output['assets'], $unique );
			
			foreach ( $output['assets'] as $asset ) {
				$asset_version = isset( $asset['version'] ) ? $asset['version'] : WPRM_VERSION;

				switch ( $asset['type'] ) {
					case 'css':
						echo '<link rel="stylesheet" type="text/css" href="' . esc_attr( $asset['url'] . '?ver=' . $asset_version ) . '"/>';
						break;
					case 'js':
						echo '<script src="' . esc_attr( $asset['url'] . '?ver=' . $asset_version ) . '"></script>';
						break;
					case 'custom':
						echo $asset['html'];
						break;
				}
			}
		}
		?>
		<?php do_action( 'wprm_print_head' ); ?>
	</head>
	<body class="wprm-print<?php echo esc_attr( is_rtl() ? ' rtl' : '' ); ?> wprm-print-<?php echo esc_attr( $output['type'] ); ?>">
		<?php do_action( 'wprm_print_body_open' ); ?>
		<div id="wprm-print-header">
			<div id="wprm-print-header-main">
				<?php
				$back_link = isset( $output['url'] ) ? $output['url'] : home_url();

				$http_referer = isset( $_SERVER['HTTP_REFERER'] ) ? sanitize_text_field( wp_unslash( $_SERVER['HTTP_REFERER'] ) ) : false;

				if ( $http_referer ) {
					$http_host = isset( $_SERVER['HTTP_HOST'] ) ? sanitize_text_field( wp_unslash( $_SERVER['HTTP_HOST'] ) ) : '';
					$host_parts = explode( ':', $http_host );
					$host_without_port = $host_parts[0];

					// Check if same domain.
					if ( $host_without_port === wp_parse_url( $http_referer, PHP_URL_HOST ) ) {
						$back_link = $http_referer;
					} else {
						wprm_maybe_redirect_to_parent_post( $output );
					}
				} else {
					// No referer. Redirect to parent post?
					wprm_maybe_redirect_to_parent_post( $output );
				}
				?>
				<a href="<?php echo esc_url( $back_link ); ?>" id="wprm-print-button-back" class="wprm-print-button"><?php esc_html_e( 'Go Back', 'wp-recipe-maker' );?></a>
				<?php
				// Email, PDF and buttons added by other code: beside Print on a wide screen, after the first line on a phone
				// (the print script moves Options and Print in front of them there). Direct children of this line, as before.
				$header_actions = '';
				if ( ! isset( $output['no-email'] ) && WPRM_Settings::get( 'print_email_link_button' ) ) {
					$email_subject = isset( $output['recipe'] ) && $output['recipe'] ? $output['recipe']->name() : ( isset( $output['title'] ) ? $output['title'] : '' );
					$email_subject = wp_strip_all_tags( $email_subject );
					$header_actions .= '<a href="' . esc_url( WPRM_Print::email_link( $email_subject ) ) . '" id="wprm-print-button-email" class="wprm-print-button" data-subject="' . esc_attr( $email_subject ) . '">' . esc_html( __( 'Email Link', 'wp-recipe-maker' ) ) . '</a>';
				}
				$header_actions .= WPRM_Print::email_me_button( $output );
				$header_actions .= apply_filters( 'wprm_print_header_buttons', '', $output );

				echo $header_actions; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped

				if ( isset( $output['header'] ) ) {
					echo '<button type="button" class="wprm-print-button wprm-print-options-button" aria-expanded="false" aria-controls="wprm-print-header-options">' . esc_html( __( 'Options', 'wp-recipe-maker' ) ) . '</button>';
				}
				?>
				<button id="wprm-print-button-print" class="wprm-print-button" type="button"><?php esc_html_e( 'Print', 'wp-recipe-maker' );?></button>
			</div>
			<div id="wprm-print-in-app-notice" hidden>
				<p class="wprm-print-in-app-notice-text"><?php esc_html_e( 'Printing may not work inside Facebook. Open this page in Safari or Chrome using Facebook’s browser menu, then tap Print again.', 'wp-recipe-maker' ); ?></p>
				<button id="wprm-print-button-copy-link" class="wprm-print-button" type="button" data-success="<?php echo esc_attr( __( 'Page link copied. Paste it into Safari or Chrome.', 'wp-recipe-maker' ) ); ?>" data-failure="<?php echo esc_attr( __( 'Could not copy automatically. Select and copy the link below.', 'wp-recipe-maker' ) ); ?>"><?php esc_html_e( 'Copy page link', 'wp-recipe-maker' ); ?></button>
				<p id="wprm-print-in-app-notice-status" class="wprm-print-in-app-notice-status" role="status" aria-live="polite"></p>
				<label for="wprm-print-in-app-notice-url" class="wprm-print-in-app-notice-url-label" hidden>
					<span class="wprm-screen-reader-text"><?php esc_html_e( 'Page link', 'wp-recipe-maker' ); ?></span>
					<input id="wprm-print-in-app-notice-url" class="wprm-print-in-app-notice-url" type="text" readonly />
				</label>
			</div>
			<div class="wprm-print-header-messages"></div>
			<?php if ( isset( $output['header'] ) ) : ?>
			<div id="wprm-print-header-options"><?php echo $output['header']; ?></div>
			<?php endif; ?>
		</div>
		<?php
		$classes = isset( $output['classes'] ) ? $output['classes'] : array();

		echo '<div id="wprm-print-content" class="' . esc_attr( implode( ' ', $classes ) ) . '">';

		$html = isset( $output['html'] ) ? do_shortcode( $output['html'] ) : '';
		echo apply_filters( 'wprm_print_output_html', $html );

		echo '</div>';

		// Recipes we need the data for.
		WPRM_Recipe_Manager::recipe_data_in_footer( $output['recipe_ids'], true );
		?>
		<?php
		$print_ad = trim( WPRM_Settings::get( 'print_footer_ad' ) );

		if ( $print_ad ) {
			echo '<div id="wprm-print-footer-ad">' . $print_ad . '</div>';
		}
		?>
		<div id="print-pdf"></div>
		<?php do_action( 'wprm_print_footer' ); ?>
	</body>
</html>
