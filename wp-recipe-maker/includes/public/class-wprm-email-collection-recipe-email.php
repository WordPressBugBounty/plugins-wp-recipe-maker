<?php
/**
 * "Email me this recipe": readers ask for a recipe by email.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * "Email me this recipe": readers ask for a recipe by email.
 *
 * A place of the kind WPRM_Email_Collection::KIND_REQUEST. The reader enters
 * an address and the site emails them the recipe once. Only when they tick the
 * (never pre-ticked) newsletter checkbox is a signup request stored, through
 * the same path as any other signup. Otherwise nothing about the address is
 * kept apart from the hashed, expiring rate-limit counters.
 *
 * The answer never tells whether an address is known, excluded, blocked or stored.
 *
 * Every email carries a link the recipient can use to stop further recipe
 * emails to that address (WPRM_Email_Collection_Blocks), also as the
 * List-Unsubscribe header with one-click support (RFC 8058).
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Email_Collection_Recipe_Email {

	const PLACEMENT = 'email_recipe';

	/**
	 * Handle a public request to email a recipe.
	 *
	 * Order: shape (email) → place asks this visitor → recipe and page publicly
	 * printable by this visitor → per-client limit → honeypot → with subscribe,
	 * the revision → per-recipient limit → block list → with subscribe, the
	 * signup request → send.
	 *
	 * Callers must only expose the generic result to the reader.
	 *
	 * @since    20.0.0
	 * @param    array $input Validated request shape: email, revision, recipe_id, post_id, subscribe, submission_id, website.
	 * @return   array|WP_Error Internal result (sent, stored, reason), or error.
	 */
	public static function submit( $input ) {
		$email = WPRM_Email_Collection::validate_email( isset( $input['email'] ) ? $input['email'] : '' );
		if ( is_wp_error( $email ) ) {
			return $email;
		}

		if ( ! WPRM_Email_Collection::is_place_active( self::PLACEMENT ) ) {
			return WPRM_Email_Collection::error( 'unavailable' );
		}

		$recipe_id = isset( $input['recipe_id'] ) ? intval( $input['recipe_id'] ) : 0;
		if ( $recipe_id <= 0 ) {
			return WPRM_Email_Collection::error( 'invalid_request' );
		}
		$source = WPRM_Email_Collection::resolve_source( $recipe_id, isset( $input['post_id'] ) ? $input['post_id'] : 0 );
		if ( is_wp_error( $source ) ) {
			return $source;
		}

		// Without working counters there is no limit, so nothing is sent.
		$limited = WPRM_Email_Collection_Rate_Limit::hit();
		if ( is_wp_error( $limited ) ) {
			return WPRM_Email_Collection::error( 'temporarily_unavailable' );
		}
		if ( true !== $limited ) {
			return WPRM_Email_Collection::error( 'rate_limited', array( 'retry_after' => intval( $limited ) ) );
		}

		// Filled honeypot: same answer, nothing sent or stored, and no recipient counted.
		if ( isset( $input['website'] ) && '' !== $input['website'] ) {
			return array( 'sent' => false, 'stored' => false, 'reason' => 'honeypot' );
		}

		// Wording first: a request that cannot be accepted must not use up one of the
		// few emails this address can get.
		$subscribe = ! empty( $input['subscribe'] );
		$revision = null;
		if ( $subscribe ) {
			$revision = WPRM_Email_Collection::resolve_revision( isset( $input['revision'] ) ? $input['revision'] : '', self::PLACEMENT );
			if ( is_wp_error( $revision ) ) {
				return $revision;
			}
			// Wording shown in another place is not evidence for this one.
			if ( self::PLACEMENT !== $revision['placement'] ) {
				return WPRM_Email_Collection::error( 'invalid_request' );
			}
		}

		$limited = WPRM_Email_Collection_Rate_Limit::hit_recipient( $email );
		if ( is_wp_error( $limited ) ) {
			return WPRM_Email_Collection::error( 'temporarily_unavailable' );
		}
		if ( true !== $limited ) {
			return WPRM_Email_Collection::error( 'rate_limited', array( 'retry_after' => intval( $limited ) ) );
		}

		// An address whose owner asked not to get recipe emails (the link in an earlier
		// email): nothing is sent and, even with the box ticked, nothing is stored (the
		// person typing may not own the address). It went through every step above like
		// any other address (place, source, client limit, honeypot, wording, recipient
		// limit), so the answer is the same "sent", a 409 or a 429 is the same, and a
		// failing lookup is the same 503 as a failing counter: it fails closed. Two
		// differences cannot be avoided: there is no mail call (the answer comes a little
		// sooner), and while mail is failing every other address gets a 500. With the box
		// ticked it also skips storing: while that write fails, another address gets the
		// signup error, and a blocked one never opens the database transaction.
		// On a list whose earlier requests cannot be read (a lost secret or a recreated
		// table, see WPRM_Email_Collection_Blocks::state()) the lookup is an error too:
		// recipe emails pause until an administrator starts a new list.
		// This is separate from the owner's newsletter exclusion below: neither sets or
		// clears the other.
		$blocked = WPRM_Email_Collection_Blocks::is_blocked( $email );
		if ( is_wp_error( $blocked ) ) {
			return WPRM_Email_Collection::error( 'temporarily_unavailable' );
		}
		if ( $blocked ) {
			return array( 'sent' => false, 'stored' => false, 'reason' => 'blocked' );
		}

		// An address the owner excluded from the newsletter is treated like any other
		// address here: it gets the recipe it was asked for, within the same limit, and
		// its record does not change (store_request() leaves an excluded contact alone).
		// Answering or timing it differently would tell a stranger the address is on file.
		$stored = false;
		if ( $subscribe ) {
			$result = WPRM_Email_Collection::store_request( $email, $revision['id'], $source, isset( $input['submission_id'] ) ? $input['submission_id'] : '', self::PLACEMENT );
			if ( is_wp_error( $result ) ) {
				return WPRM_Email_Collection::error( 'storage_failed' );
			}
			$stored = empty( $result['suppressed'] );
		}

		$public_post_id = 0;
		$recipe = WPRM_Recipe_Manager::get_recipe_with_public_context( $source['recipe_id'], $source['post_id'] ? array( 'wprm_public_post' => (string) $source['post_id'] ) : array(), $public_post_id );
		if ( ! $recipe ) {
			return WPRM_Email_Collection::error( 'not_eligible' );
		}

		// A request stored just before stays stored; the reader can try the email again.
		if ( ! self::send( $email, $recipe, $source ) ) {
			return WPRM_Email_Collection::error( 'send_failed' );
		}

		return array( 'sent' => true, 'stored' => $stored );
	}

	/**
	 * Send the recipe email.
	 *
	 * @since    20.0.0
	 * @param    string $email  Validated recipient address.
	 * @param    mixed  $recipe Recipe.
	 * @param    array  $source Recipe and post IDs from resolve_source().
	 * @return   bool Whether wp_mail() reported success.
	 */
	public static function send( $email, $recipe, $source ) {
		// The link to stop recipe emails to this address: a token, never the address.
		$stop_url = WPRM_Email_Collection_Blocks::url( $email );
		if ( is_wp_error( $stop_url ) ) {
			return false;
		}
		$stop_url = esc_url_raw( $stop_url );
		if ( '' === $stop_url ) {
			return false;
		}
		$composed = self::compose( $recipe, $source, $stop_url );

		$headers = array( 'Content-Type: text/html; charset=UTF-8' );
		if ( 0 === strpos( $stop_url, 'https://' ) ) {
			// Mail providers show their own "unsubscribe" for these and POST
			// "List-Unsubscribe=One-Click" to the URL (RFC 8058), which the page accepts.
			// Only over https, as RFC 8058 asks. Providers only act on them when the
			// sending service signs both headers with DKIM, which the plugin does not
			// control: the visible link in the email is what always works.
			$headers[] = 'List-Unsubscribe: <' . $stop_url . '>';
			$headers[] = 'List-Unsubscribe-Post: List-Unsubscribe=One-Click';
		}

		/**
		 * Filter the recipe email a reader asked for, before it is sent.
		 *
		 * @since 20.0.0
		 * @param array $mail   subject, message (HTML), text (plain-text part, may be emptied), headers, attachments. to is the
		 *                      address the reader entered, for reference: the email always goes there, whatever is returned.
		 *                      On an https site, headers include List-Unsubscribe and List-Unsubscribe-Post (one click) for the stop link.
		 * @param mixed $recipe Recipe being sent.
		 * @param array $source Recipe and post IDs the email was asked for from.
		 */
		$mail = apply_filters( 'wprm_email_collection_recipe_email', array(
			'to' => $email,
			'subject' => $composed['subject'],
			'message' => $composed['html'],
			'text' => $composed['text'],
			'headers' => $headers,
			'attachments' => array(),
		), $recipe, $source );

		if ( ! is_array( $mail ) ) {
			return false;
		}

		// The plain-text part, for mail clients that do not show HTML.
		$text = isset( $mail['text'] ) ? (string) $mail['text'] : '';
		$alt_body = function( $phpmailer ) use ( $text ) {
			$phpmailer->AltBody = $text; // phpcs:ignore WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase
		};
		if ( '' !== $text ) {
			add_action( 'phpmailer_init', $alt_body );
		}

		try {
			$sent = wp_mail( $email, isset( $mail['subject'] ) ? $mail['subject'] : '', isset( $mail['message'] ) ? $mail['message'] : '', isset( $mail['headers'] ) ? $mail['headers'] : array(), isset( $mail['attachments'] ) ? $mail['attachments'] : array() );
		} finally {
			if ( '' !== $text ) {
				remove_action( 'phpmailer_init', $alt_body );
			}
		}

		return (bool) $sent;
	}

	/**
	 * Subject, HTML and plain text of the recipe email.
	 *
	 * Built from the recipe and the settings only: nothing the requester typed.
	 * Every value is escaped for HTML.
	 *
	 * @since    20.0.0
	 * @param    mixed  $recipe   Recipe.
	 * @param    array  $source   Recipe and post IDs.
	 * @param    string $stop_url Link to stop recipe emails to this address (carries a token, never the address).
	 * @return   array subject, html, text.
	 */
	public static function compose( $recipe, $source, $stop_url = '' ) {
		$site = self::plain( get_bloginfo( 'name' ) );
		$name = self::plain( $recipe->name() );
		$replace = array(
			'%recipe_name%' => $name,
			'%site_name%' => $site,
		);

		$subject = strtr( (string) WPRM_Settings::get( 'email_collection_recipe_email_subject' ), $replace );
		$subject = trim( preg_replace( '/\s+/u', ' ', $subject ) );
		if ( '' === $subject ) {
			$subject = $name;
		}
		$intro = strtr( (string) WPRM_Settings::get( 'email_collection_recipe_email_intro' ), $replace );
		$url = self::link( $recipe, $source );
		$full = 'summary' !== WPRM_Settings::get( 'email_collection_recipe_email_content' );

		$sections = self::sections( $recipe, $full );

		$html = array();
		$text = array();
		$h2 = 'font-size:18px;margin:24px 0 8px;';

		if ( '' !== trim( $intro ) ) {
			$html[] = '<p>' . esc_html( $intro ) . '</p>';
			$text[] = $intro;
			$text[] = '';
		}
		$html[] = '<h1 style="font-size:24px;margin:16px 0 8px;">' . esc_html( $name ) . '</h1>';
		$text[] = $name;
		$text[] = str_repeat( '=', min( 60, max( 3, mb_strlen( $name ) ) ) );

		if ( $sections['summary'] ) {
			$html[] = '<p>' . nl2br( esc_html( $sections['summary'] ) ) . '</p>';
			$text[] = $sections['summary'];
		}
		if ( $sections['details'] ) {
			$html[] = '<p>' . implode( '<br>', array_map( 'esc_html', $sections['details'] ) ) . '</p>';
			$text[] = '';
			$text = array_merge( $text, $sections['details'] );
		}

		foreach ( array( 'ingredients' => 'ul', 'instructions' => 'ol' ) as $key => $list ) {
			if ( ! $sections[ $key ] ) {
				continue;
			}
			$title = 'ingredients' === $key ? __( 'Ingredients', 'wp-recipe-maker' ) : __( 'Instructions', 'wp-recipe-maker' );
			$html[] = '<h2 style="' . esc_attr( $h2 ) . '">' . esc_html( $title ) . '</h2>';
			$text[] = '';
			$text[] = $title;
			foreach ( $sections[ $key ] as $group ) {
				if ( '' !== $group['name'] ) {
					$html[] = '<h3 style="font-size:16px;margin:16px 0 4px;">' . esc_html( $group['name'] ) . '</h3>';
					$text[] = '';
					$text[] = $group['name'];
				}
				$items = array();
				foreach ( $group['items'] as $index => $item ) {
					$items[] = '<li>' . esc_html( $item ) . '</li>';
					$text[] = ( 'ol' === $list ? ( $index + 1 ) . '. ' : '- ' ) . $item;
				}
				$html[] = '<' . $list . '>' . implode( '', $items ) . '</' . $list . '>';
			}
		}

		if ( $sections['notes'] ) {
			$title = __( 'Notes', 'wp-recipe-maker' );
			$html[] = '<h2 style="' . esc_attr( $h2 ) . '">' . esc_html( $title ) . '</h2>';
			$html[] = '<p>' . nl2br( esc_html( $sections['notes'] ) ) . '</p>';
			$text[] = '';
			$text[] = $title;
			$text[] = $sections['notes'];
		}

		/* translators: %s: name of the website. */
		$link_text = sprintf( __( 'View this recipe on %s', 'wp-recipe-maker' ), $site );
		$html[] = '<p style="margin-top:24px;"><a href="' . esc_url( $url ) . '">' . esc_html( $link_text ) . '</a></p>';
		$text[] = '';
		$text[] = $link_text . ': ' . $url;

		/* translators: %s: name of the website. */
		$footer = sprintf( __( 'You received this email because this address was entered on a recipe page of %s. If that was not you, you can ignore this email.', 'wp-recipe-maker' ), $site );
		$html[] = '<hr style="border:0;border-top:1px solid #d1d5db;margin:24px 0 12px;"><p style="font-size:12px;color:#6b7280;">' . esc_html( $footer ) . '</p>';
		$text[] = '';
		$text[] = '--';
		$text[] = $footer;
		if ( '' !== $stop_url ) {
			$stop_text = __( "Don't send recipes from this site to this address again", 'wp-recipe-maker' );
			$html[] = '<p style="font-size:12px;color:#6b7280;"><a href="' . esc_url( $stop_url ) . '" style="color:#1d4ed8;">' . esc_html( $stop_text ) . '</a></p>';
			$text[] = $stop_text . ': ' . $stop_url;
		}

		$lang = function_exists( 'get_bloginfo' ) ? get_bloginfo( 'language' ) : '';
		$html = '<!DOCTYPE html><html' . ( $lang ? ' lang="' . esc_attr( $lang ) . '"' : '' ) . '><head><meta charset="UTF-8"><title>' . esc_html( $subject ) . '</title></head>'
			. '<body style="margin:0;padding:24px;background:#ffffff;color:#1f2937;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,Arial,sans-serif;font-size:16px;line-height:1.5;">'
			. '<div style="max-width:600px;margin:0 auto;">' . implode( "\n", $html ) . '</div></body></html>';

		return array(
			'subject' => $subject,
			'html' => $html,
			'text' => implode( "\n", $text ) . "\n",
		);
	}

	/**
	 * Recipe content for the email, as plain text.
	 *
	 * @since    20.0.0
	 * @param    mixed $recipe Recipe.
	 * @param    bool  $full   The full recipe, or only name and summary.
	 */
	private static function sections( $recipe, $full ) {
		$sections = array(
			'summary' => self::plain( $recipe->summary(), true ),
			'details' => array(),
			'ingredients' => array(),
			'instructions' => array(),
			'notes' => '',
		);

		if ( ! $full ) {
			return $sections;
		}

		$servings = self::plain( $recipe->servings() );
		if ( '' !== $servings && '0' !== $servings ) {
			$sections['details'][] = __( 'Servings', 'wp-recipe-maker' ) . ': ' . trim( $servings . ' ' . self::plain( $recipe->servings_unit() ) );
		}
		$times = array(
			'prep' => array( __( 'Prep Time', 'wp-recipe-maker' ), $recipe->prep_time() ),
			'cook' => array( __( 'Cook Time', 'wp-recipe-maker' ), $recipe->cook_time() ),
			'total' => array( __( 'Total Time', 'wp-recipe-maker' ), $recipe->total_time() ),
		);
		foreach ( $times as $time ) {
			$minutes = intval( $time[1] );
			if ( $minutes > 0 ) {
				$sections['details'][] = $time[0] . ': ' . self::duration( $minutes );
			}
		}

		foreach ( (array) $recipe->ingredients() as $group ) {
			$items = array();
			foreach ( isset( $group['ingredients'] ) ? (array) $group['ingredients'] : array() as $ingredient ) {
				$line = self::plain( trim( ( isset( $ingredient['amount'] ) ? $ingredient['amount'] : '' ) . ' ' . ( isset( $ingredient['unit'] ) ? $ingredient['unit'] : '' ) . ' ' . ( isset( $ingredient['name'] ) ? $ingredient['name'] : '' ) ) );
				$notes = self::plain( isset( $ingredient['notes'] ) ? $ingredient['notes'] : '' );
				if ( '' !== $notes ) {
					$line .= ' (' . $notes . ')';
				}
				if ( '' !== $line ) {
					$items[] = $line;
				}
			}
			if ( $items ) {
				$sections['ingredients'][] = array( 'name' => self::plain( isset( $group['name'] ) ? $group['name'] : '' ), 'items' => $items );
			}
		}

		foreach ( (array) $recipe->instructions() as $group ) {
			$items = array();
			foreach ( isset( $group['instructions'] ) ? (array) $group['instructions'] : array() as $instruction ) {
				// Ingredient, temperature and pan size references become their text, as in the recipe metadata.
				$line = self::plain( WPRM_Metadata::expand_instruction_metadata_shortcodes( isset( $instruction['text'] ) ? $instruction['text'] : '', $recipe ) );
				if ( '' !== $line ) {
					$items[] = $line;
				}
			}
			if ( $items ) {
				$sections['instructions'][] = array( 'name' => self::plain( isset( $group['name'] ) ? $group['name'] : '' ), 'items' => $items );
			}
		}

		$sections['notes'] = self::plain( $recipe->notes(), true );

		return $sections;
	}

	/**
	 * Link to the page the recipe was asked for from.
	 *
	 * @since    20.0.0
	 * @param    mixed $recipe Recipe.
	 * @param    array $source Recipe and post IDs.
	 */
	private static function link( $recipe, $source ) {
		$url = $source['post_id'] ? get_permalink( $source['post_id'] ) : '';
		if ( ! $url ) {
			$url = $recipe->permalink();
		}
		return $url ? $url : home_url( '/' );
	}

	/**
	 * A duration in words, like "1 hour 30 minutes".
	 *
	 * @since    20.0.0
	 * @param    int $minutes Minutes.
	 */
	private static function duration( $minutes ) {
		$hours = intval( floor( $minutes / 60 ) );
		$minutes = $minutes % 60;
		$parts = array();
		if ( $hours ) {
			/* translators: %d: number of hours. */
			$parts[] = sprintf( _n( '%d hour', '%d hours', $hours, 'wp-recipe-maker' ), $hours );
		}
		if ( $minutes ) {
			/* translators: %d: number of minutes. */
			$parts[] = sprintf( _n( '%d minute', '%d minutes', $minutes, 'wp-recipe-maker' ), $minutes );
		}
		return implode( ' ', $parts );
	}

	/**
	 * Plain text of a recipe value (which may hold HTML or shortcodes).
	 *
	 * @since    20.0.0
	 * @param    mixed $value     Value.
	 * @param    bool  $multiline Keep paragraphs and line breaks.
	 */
	private static function plain( $value, $multiline = false ) {
		$value = is_scalar( $value ) ? (string) $value : '';
		// Shortcodes are never run. The recipe's formatting shortcodes (a timer, an
		// adjustable amount, a glossary term) keep the text they enclose. Any other
		// shortcode goes together with what it encloses, [wprm-condition] included: it
		// may be there to hide that text from some readers, and running it is the only
		// way to know.
		$value = preg_replace( '/\[\/?(?:adjustable|timer|recipe-timer|wprm-glossary)(?![a-z0-9_-])[^\]]*\]/i', '', $value );
		// Registered shortcodes, parsed the way WordPress parses them on the page (nesting
		// and escaped brackets included), so what the page would hide is left out here.
		$value = strip_shortcodes( (string) $value );
		// A pair that is not registered in this request is left out too. Brackets without
		// a closing tag, like "[optional]", are ordinary text and stay.
		$value = preg_replace( '/\[([a-z0-9_-]+)(?![a-z0-9_-])[^\]]*\].*?\[\/\1\]/is', '', (string) $value );
		// What is left of the plugin's own tags (one that is not registered here) is never text.
		$value = null === $value ? null : preg_replace( '/\[\/?wprm-[a-z0-9_-]+(?![a-z0-9_-])[^\]]*\]/i', '', $value );
		if ( null === $value ) {
			// The pattern gave up on this text: leave the field out rather than guess.
			return '';
		}
		if ( $multiline ) {
			$value = preg_replace( '#<br\s*/?>|</p>|</li>|</div>#i', "\n", $value );
		}
		$value = html_entity_decode( wp_strip_all_tags( $value ), ENT_QUOTES, 'UTF-8' );

		if ( $multiline ) {
			$lines = array_map( 'trim', explode( "\n", preg_replace( '/[^\S\n]+/u', ' ', str_replace( array( "\r\n", "\r" ), "\n", $value ) ) ) );
			return trim( preg_replace( "/\n{3,}/", "\n\n", implode( "\n", $lines ) ) );
		}

		return trim( preg_replace( '/\s+/u', ' ', $value ) );
	}
}
