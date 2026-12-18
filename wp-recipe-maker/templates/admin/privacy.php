<?php
/**
 * Template for the privacy policy.
 *
 * @link       https://bootstrapped.ventures
 * @since      2.5.2
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/templates/admin
 */

?>
<?php esc_html_e( 'Use the sections that apply to your website. Check your settings and describe any connected services separately.', 'wp-recipe-maker' ); ?>
<h2><?php esc_html_e( 'What personal data we collect and why we collect it', 'wp-recipe-maker' ); ?></h2>
<h3><?php esc_html_e( 'Embedded recipe videos', 'wp-recipe-maker' ); ?></h3>
<p><?php esc_html_e( 'Some recipes include videos from providers such as YouTube or Vimeo. When your browser loads a video player or preview image, the provider receives your IP address and may use cookies or record how you interact with the video. Even when the player loads only after you click, the preview image may load directly from the provider before you click.', 'wp-recipe-maker' ); ?></p>
<p><?php esc_html_e( 'When YouTube metadata lookups are enabled, our server requests video details for recipe search results. If we select the free service, Bootstrapped Ventures receives the video ID, plugin version and server IP address and retrieves the details from YouTube. If we use our own API key, our server contacts Google directly instead.', 'wp-recipe-maker' ); ?></p>
<h3><?php esc_html_e( 'Sharing recipes on Pinterest', 'wp-recipe-maker' ); ?></h3>
<p><?php
$wprm_pin_method = WPRM_Settings::get( 'pinterest_pin_method' );
if ( 'pinitjs' === $wprm_pin_method ) {
	esc_html_e( 'When you open a page with a Pin Recipe button, your browser may load a script from Pinterest. Pinterest receives your IP address when the script loads, even if you never click the button.', 'wp-recipe-maker' );
} elseif ( 'pinitjs_lazy' === $wprm_pin_method ) {
	esc_html_e( 'When you hover over, focus on or touch the Pin Recipe button, your browser may load a script from Pinterest before you click. Pinterest receives your IP address when the script loads.', 'wp-recipe-maker' );
} else {
	esc_html_e( 'The Pin Recipe button links to Pinterest without loading a Pinterest script on our site. If you follow the link, your browser connects to Pinterest.', 'wp-recipe-maker' );
}
?></p>
<h3><?php esc_html_e( 'Local recipe analytics', 'wp-recipe-maker' ); ?></h3>
<p><?php esc_html_e( 'When local analytics is enabled, we record how visitors use recipes, for example when they print a recipe, follow a link or submit a rating. We store the time, action, recipe and post IDs, visitor ID, and any available IP address, browser user agent and logged-in WordPress user ID in this website’s database. Depending on the action, we may also store details such as the link URL, comment ID or rating. IP addresses and user agents are not anonymised or hashed.', 'wp-recipe-maker' ); ?></p>
<p><?php
/* translators: %s: lifetime of the analytics visitor cookie, e.g. 90 days. */
printf( esc_html__( 'To count unique browsers, we use the wprm_analytics_visitor cookie. It contains a generated identifier and its issue time. It expires after %s. Further interactions do not extend its lifetime.', 'wp-recipe-maker' ), esc_html( WPRM_Analytics::format_cookie_lifetime( WPRM_Analytics::get_cookie_lifetime() ) ) );
?> <?php esc_html_e( 'When the WP Consent API is active, we check statistics consent before setting this cookie or recording local interactions. Whether prior approval is required depends on the consent manager’s configuration. Without the API, WP Recipe Maker does not wait for consent.', 'wp-recipe-maker' ); ?></p>
<p><?php
$wprm_analytics_days = WPRM_Analytics::get_retention_days();
if ( $wprm_analytics_days ) {
	/* translators: %d: number of whole days of local analytics records retained. */
	printf( esc_html( _n( 'Daily cleanup removes local interactions older than %d full day, even after tracking is turned off.', 'Daily cleanup removes local interactions older than %d full days, even after tracking is turned off.', $wprm_analytics_days, 'wp-recipe-maker' ) ), $wprm_analytics_days );
	esc_html_e( ' When upgrading to WP Recipe Maker 20.0.0, sites with tracking off and overdue records have a one-time delay of one month before cleanup resumes, provided tracking stays off.', 'wp-recipe-maker' );
} else {
	esc_html_e( 'We keep local analytics records until we delete them, even after tracking is turned off.', 'wp-recipe-maker' );
}
?></p>
<h3><?php esc_html_e( 'Recipe ratings and comments', 'wp-recipe-maker' ); ?></h3>
<p><?php esc_html_e( 'We store recipe ratings with WordPress comments, even when you submit only a star rating through the User Ratings form. WordPress normally records the commenter’s IP address. WP Recipe Maker copies that address and, for logged-in users, the WordPress user ID into its ratings table. We may use these details to check for duplicate ratings. They have no automatic expiry. Deleting analytics records or letting the rating cookie expire does not remove them.', 'wp-recipe-maker' ); ?></p>
<p><?php esc_html_e( 'When you submit a rating through the User Ratings form, we remember your rating for 30 days in a cookie named WPRM_User_Voted_ followed by the recipe ID. This helps prevent repeat votes.', 'wp-recipe-maker' ); ?></p>
<h3><?php esc_html_e( 'Their own manually input information', 'wp-recipe-maker' ); ?></h3>
<?php esc_html_e( 'With the Recipe Submission feature personal data can be collected, depending on the fields that were added to the form. This can include the user email and name. When using the reCAPTCHA feature you will be agreeing to their terms of use and privacy policy.', 'wp-recipe-maker' ); ?>
<h3><?php esc_html_e( 'Newsletter signup requests', 'wp-recipe-maker' ); ?></h3>
<?php esc_html_e( 'When the optional newsletter signup prompt is enabled, readers can enter their email address before printing a recipe, downloading it or printing a recipe collection, or tick the newsletter box when they ask for a recipe by email. We store the email address, the date and time of the request, the recipe and page it was made on, and the exact wording of the form that was shown, in this website\'s database. IP addresses and browser details are not stored with these requests. The address is not verified, and WP Recipe Maker does not send newsletters to it or share it with other services. Site administrators can view, download, exclude and delete these requests. The prompt does not use cookies or browser storage to remember readers.', 'wp-recipe-maker' ); ?>
<h3><?php esc_html_e( 'Recipes sent by email', 'wp-recipe-maker' ); ?></h3>
<?php esc_html_e( 'When the optional "Email me this recipe" button is enabled, readers can enter an email address to have a recipe sent to it. This website sends that one email to the address, through the mail service this website uses. The address is not stored for this, unless the reader also ticks the newsletter box: then it is stored as a newsletter signup request, as described above. To limit misuse we count the recipe emails sent to an address for about one day. That count is kept under a scrambled value that cannot be turned back into the address, and is deleted afterwards.', 'wp-recipe-maker' ); ?> <?php esc_html_e( 'Every recipe email has a link the recipient can use to stop further recipe emails to that address. This website then keeps a scrambled value that cannot be turned back into the address, so it can recognise the address without storing it, until you ask us to delete your data or use the link again to allow recipe emails.', 'wp-recipe-maker' ); ?>
<h2><?php esc_html_e( 'How long we retain your data', 'wp-recipe-maker' ); ?></h2>
<?php esc_html_e( 'We keep submitted recipes, comments and ratings in this website’s database until they are deleted.', 'wp-recipe-maker' ); ?>
<?php
$wprm_email_retention_days = class_exists( 'WPRM_Email_Collection' ) ? WPRM_Email_Collection::retention_days() : 90;
if ( $wprm_email_retention_days ) {
	/* translators: %d: number of days newsletter signup requests are kept. */
	printf( esc_html__( 'Newsletter signup requests are deleted from this website %d days after the latest request, or sooner when you ask us to delete them. If you ask us to stop sending you our newsletter, we keep your address marked as excluded so we can respect that choice until you ask us to delete it.', 'wp-recipe-maker' ), intval( $wprm_email_retention_days ) );
} else {
	esc_html_e( 'Newsletter signup requests are kept on this website until we delete them or you ask us to delete them.', 'wp-recipe-maker' );
}
?> <?php esc_html_e( 'Copies already exported to an email provider follow that provider\'s retention.', 'wp-recipe-maker' ); ?>
