<?php
/**
 * Handle comment moderation.
 *
 * @link       https://bootstrapped.ventures
 * @since      9.6.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Handle comment moderation.
 *
 * @since      9.6.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Comment_Moderation {

	/**
	 * Register actions and filters.
	 *
	 * @since    9.6.0
	 */
	public static function init() {
		add_filter( 'admin_comment_types_dropdown', array( __CLASS__, 'comment_types_dropdown' ) );
		add_action( 'pre_get_comments', array( __CLASS__, 'comments_query' ) );
		add_filter( 'comments_clauses', array( __CLASS__, 'filter_comment_text' ), 10, 2 );
		add_action( 'manage_comments_custom_column', array( __CLASS__, 'comments_list_column' ), 15, 2 );
		add_filter( 'comment_status_links', array( __CLASS__, 'flagged_view' ) );
		add_action( 'wp_ajax_wprm_moderate_comment', array( __CLASS__, 'ajax_moderate_comment' ) );

		add_action( 'add_meta_boxes_comment', array( __CLASS__, 'add_meta_box' ) );

		add_action( 'edit_comment', array( __CLASS__, 'save_moderation' ) );
	}

	/**
	 * Add field to the admin comment form.
	 *
	 * @since	9.6.0
	 */
	public static function add_meta_box() {
		add_meta_box( 'wprm-comment-moderation', __( 'WP Recipe Maker moderation', 'wp-recipe-maker' ), array( __CLASS__, 'meta_box' ), 'comment', 'normal', 'core' );
	}

	/**
	 * Callback for the admin comments meta box.
	 *
	 * @since	9.6.0
	 * @param	object $comment Comment being edited.
	 */
	public static function meta_box( $comment ) {
		wp_nonce_field( 'wprm-comment-moderation-nonce', 'wprm-comment-moderation-nonce', false );
		require( WPRM_DIR . 'templates/admin/comment-moderation.php' );
	}

	/**
	 * Add flagged comments to comment types.
	 *
	 * @since	9.6.0
	 * @param	array $types Current comment types.
	 */
	public static function comment_types_dropdown( $types ) {
		global $comment_status;

		// Core checks each option with a count that omits the current status. Limit
		// this adjustment to those checks, before our type filters run at priority 10.
		if ( in_array( $comment_status, array( 'spam', 'trash' ), true ) ) {
			$use_status = static function( $query ) use ( $comment_status ) {
				$vars = $query->query_vars;
				if ( $vars['count'] && 'all' === $vars['status'] && is_string( $vars['type'] ) && 0 === strpos( $vars['type'], 'wprm_' ) ) {
					$query->query_vars['status'] = $comment_status;
				}
			};
			add_action( 'pre_get_comments', $use_status, 9 );
			add_action( 'restrict_manage_comments', static function() use ( $use_status ) {
				remove_action( 'pre_get_comments', $use_status, 9 );
			}, 0 );
		}

		$types['wprm_flagged'] = __( 'Flagged comments', 'wp-recipe-maker' );
		$types['wprm_with_comment_text'] = __( 'Comments with text', 'wp-recipe-maker' );
		$types['wprm_rating_with_comment_text'] = __( 'Comment ratings with text', 'wp-recipe-maker' );
		$types['wprm_rating_no_comment_text'] = __( 'Comment ratings without text', 'wp-recipe-maker' );

		return $types;
	}

	/**
	 * Check for flagged comments in the comments query.
	 *
	 * @since	9.5.0
	 */
	public static function comments_query( $wp_comment_query ) {
		$type = $wp_comment_query->query_vars['type'] ?? '';
		if ( ! in_array( $type, array( 'wprm_flagged', 'wprm_with_comment_text', 'wprm_rating_with_comment_text', 'wprm_rating_no_comment_text' ), true ) ) {
			return $wp_comment_query;
		}

		$wp_comment_query->query_vars['type'] = 'comment';
		if ( 'wprm_flagged' !== $type ) {
			// WordPress uses standard query variables for the cache key, before comments_clauses runs.
			$wp_comment_query->query_vars['cache_domain'] .= '_' . $type;
			$wp_comment_query->query_vars['wprm_comment_filter'] = $type;
		}

		// Apply the same constraints to rows and counts, preserving any other metadata filters.
		if ( 'wprm_with_comment_text' !== $type ) {
			$condition = 'wprm_flagged' === $type
				? array( 'key' => 'wprm_comment_moderation_flag', 'value' => '1' )
				: array( 'key' => 'wprm-comment-rating', 'value' => '0', 'compare' => '!=' );
			$existing = $wp_comment_query->query_vars['meta_query'];
			$wp_comment_query->query_vars['meta_query'] = $existing ? array( $existing, $condition ) : array( $condition );
		}

		return $wp_comment_query;
	}

	/**
	 * Limit text filters to the requested query, leaving the Flagged count and other views alone.
	 *
	 * @since 20.0.0
	 * @param array            $clauses Comment query clauses.
	 * @param WP_Comment_Query $query   Current comment query.
	 */
	public static function filter_comment_text( $clauses, $query ) {
		if ( ! empty( $query->query_vars['wprm_comment_filter'] ) ) {
			global $wpdb;
			$content = "$wpdb->comments.comment_content";
			if ( 'wprm_rating_no_comment_text' === $query->query_vars['wprm_comment_filter'] ) {
				$clauses['where'] .= " AND ($content = '' OR $content = ' ' OR $content IS NULL)";
			} else {
				$clauses['where'] .= " AND $content != '' AND $content != ' ' AND $content IS NOT NULL";
			}
		}

		return $clauses;
	}

	/**
	 * Count flagged comments in the same post context as the native views.
	 *
	 * @since 20.0.0
	 * @param int $post_id Post filter, or zero for all posts.
	 */
	private static function flagged_count( $post_id ) {
		return number_format_i18n( get_comments( array(
			'type' => 'wprm_flagged',
			'post_id' => absint( $post_id ),
			'count' => true,
			'orderby' => 'none',
		) ) );
	}

	/**
	 * Link directly to the existing flagged comment filter.
	 *
	 * @since 20.0.0
	 * @param array $links WordPress comment views.
	 */
	public static function flagged_view( $links ) {
		global $comment_type, $comment_status, $post_id;

		$current = 'wprm_flagged' === $comment_type && 'all' === $comment_status;
		if ( $current ) {
			// WordPress carries the type filter into every view, even All.
			foreach ( $links as $key => $html ) {
				$link = new WP_HTML_Tag_Processor( $html );
				if ( $link->next_tag( 'a' ) && false !== strpos( (string) $link->get_attribute( 'href' ), 'comment_type=wprm_flagged' ) ) {
					$link->set_attribute( 'href', remove_query_arg( 'comment_type', $link->get_attribute( 'href' ) ) );
					$link->remove_class( 'current' );
					$link->remove_attribute( 'aria-current' );
					$links[ $key ] = $link->get_updated_html();
				}
			}
		}

		$url = admin_url( 'edit-comments.php?comment_type=wprm_flagged' );
		if ( $post_id ) {
			$url = add_query_arg( 'p', absint( $post_id ), $url );
		}

		$links['wprm_flagged'] = sprintf(
			'<a href="%s" data-post-id="%d"%s>%s <span class="count">(<span class="wprm-flagged-count">%s</span>)</span></a>',
			esc_url( $url ),
			absint( $post_id ),
			$current ? ' class="current" aria-current="page"' : '',
			esc_html__( 'Flagged', 'wp-recipe-maker' ),
			esc_html( self::flagged_count( $post_id ) )
		);
		return $links;
	}

	/**
	 * Show moderation controls below the rating in the comments list.
	 *
	 * @since 9.6.0
	 * @param string $column Column key.
	 * @param int    $comment_id Comment ID.
	 */
	public static function comments_list_column( $column, $comment_id ) {
		if ( 'wprm_rating' !== $column ) {
			return;
		}

		$flagged = get_comment_meta( $comment_id, 'wprm_comment_moderation_flag', true );
		if ( ! current_user_can( 'edit_comment', $comment_id ) ) {
			// Keep the existing read-only indicator, without disclosing any notes.
			$alt = $flagged ? __( 'Comment flagged', 'wp-recipe-maker' ) : __( 'Comment not flagged', 'wp-recipe-maker' );
			$icon = $flagged ? 'flag' : 'unflag';
			echo '<img class="wprm-comment-flag" src="' . esc_url( WPRM_URL . 'assets/icons/comment-moderation/' . $icon . '.svg' ) . '" alt="' . esc_attr( $alt ) . '" />';
			return;
		}

		$notes = self::get_notes( $comment_id );
		require WPRM_DIR . 'templates/admin/comment-actions.php';
	}

	/**
	 * Only notes belong in the quick panel. Keep other events in the full history.
	 *
	 * @since 20.0.0
	 * @param int $comment_id Comment ID.
	 */
	private static function get_notes( $comment_id ) {
		$log = get_comment_meta( $comment_id, 'wprm_comment_moderation_log', true );
		return is_array( $log ) ? wp_list_filter( $log, array( 'type' => 'note' ) ) : array();
	}

	/**
	 * Apply a single list action, independently of the edit screen's email option.
	 *
	 * @since 20.0.0
	 */
	public static function ajax_moderate_comment() {
		check_ajax_referer( 'wprm', 'security' );
		$comment_id = isset( $_POST['comment_id'] ) ? absint( $_POST['comment_id'] ) : 0;
		if ( ! $comment_id || ! get_comment( $comment_id ) || ! current_user_can( 'edit_comment', $comment_id ) ) {
			wp_send_json_error( array( 'message' => __( 'You cannot edit this comment.', 'wp-recipe-maker' ) ), 403 );
		}

		$operation = isset( $_POST['operation'] ) ? sanitize_key( wp_unslash( $_POST['operation'] ) ) : '';
		$post_id = isset( $_POST['post_id'] ) ? absint( $_POST['post_id'] ) : 0;
		if ( 'count' === $operation ) {
			wp_send_json_success( array( 'count' => self::flagged_count( $post_id ) ) );
		}

		if ( 'flag' === $operation || 'unflag' === $operation ) {
			$flagged = 'flag' === $operation;
			self::maybe_flag( $comment_id, $flagged );
			if ( $flagged !== (bool) get_comment_meta( $comment_id, 'wprm_comment_moderation_flag', true ) ) {
				wp_send_json_error( array( 'message' => __( 'Could not update the flag.', 'wp-recipe-maker' ) ) );
			}
			wp_send_json_success( array( 'flagged' => $flagged, 'count' => self::flagged_count( $post_id ) ) );
		}

		if ( 'add_note' === $operation ) {
			$note = isset( $_POST['note'] ) ? trim( sanitize_textarea_field( wp_unslash( $_POST['note'] ) ) ) : '';
			if ( '' === $note || ! self::log_change( $comment_id, 'note', $note ) ) {
				wp_send_json_error( array( 'message' => __( 'Could not save the private note.', 'wp-recipe-maker' ) ) );
			}
		} elseif ( 'notes' !== $operation ) {
			wp_send_json_error( null, 400 );
		}

		$notes = self::get_notes( $comment_id );
		ob_start();
		require WPRM_DIR . 'templates/admin/comment-notes.php';
		wp_send_json_success( array( 'html' => ob_get_clean(), 'count' => count( $notes ) ) );
	}

	/**
	 * Save the moderation fields.
	 *
	 * @since	9.6.0
	 * @param	int $comment_id ID of the comment being saved.
	 */
	public static function save_moderation( $comment_id ) {
		if ( isset( $_POST['wprm-comment-moderation-nonce'] ) && wp_verify_nonce( sanitize_key( wp_unslash( $_POST['wprm-comment-moderation-nonce'] ) ), 'wprm-comment-moderation-nonce' ) ) {
			$note = isset( $_POST['wprm-comment-moderation-note'] ) ? trim( sanitize_textarea_field( wp_unslash( $_POST['wprm-comment-moderation-note'] ) ) ) : false;
			$flag = isset( $_POST['wprm-comment-moderation-flag'] ) && '1' === $_POST['wprm-comment-moderation-flag'] ? 1 : 0;
			$email = isset( $_POST['wprm-comment-moderation-email'] ) && '1' === $_POST['wprm-comment-moderation-email'] ? true : false;

			$changed_flag = self::maybe_flag( $comment_id, $flag );
			if ( $note ) {
				self::log_change( $comment_id, 'note', $note );
			}

			if ( $changed_flag || $note ) {
				if ( $email ) {
					$comment = get_comment( $comment_id );
					$comment_post = get_post( $comment->comment_post_ID );

					// translators: %s: title of the post the comment was given to.
					$subject = sprintf( __( 'WPRM Comment Moderation: %s', 'wp-recipe-maker' ), $comment_post->post_title );
					$message = __( 'Comment', 'wp-recipe-maker' );
					// Before WordPress 6.7 the link is always escaped for HTML.
					$message .= ': ' . wp_specialchars_decode( get_edit_comment_link( $comment_id, 'url' ) );
					$message .= "\n";
					$message .= "\n";

					if ( $changed_flag ) {
						$message .= $flag ? __( 'Flagged for moderation', 'wp-recipe-maker' ) : __( 'Unflagged for moderation', 'wp-recipe-maker' );
					}

					if ( $note ) {
						if ( $changed_flag ) {
							$message .= "\n";
							$message .= "\n";
						}

						$message .= __( 'Note added', 'wp-recipe-maker' );
						$message .= ":\n";
						$message .= $note;
					}
					
					

					$admin_email = self::get_admin_email();
					foreach ( $admin_email as $email ) {
						wp_mail( $email, $subject, $message );
					}
				}
			}
		}
	}

	/**
	 * Check if a comment should be flagged.
	 *
	 * @since	9.6.0
	 * @param	int $comment_id ID of the comment to flag.
	 * @param	boolean $flag Flag status.
	 */
	public static function maybe_flag( $comment_id, $flag ) {
		$flag = $flag ? 1 : 0;

		$current_flag = get_comment_meta( $comment_id, 'wprm_comment_moderation_flag', true );
		$current_flag = $current_flag ? 1 : 0;

		if ( $flag !== $current_flag ) {
			if ( $flag ) {
				$changed = update_comment_meta( $comment_id, 'wprm_comment_moderation_flag', '1' );
			} else {
				$changed = delete_comment_meta( $comment_id, 'wprm_comment_moderation_flag' );
			}

			if ( $changed ) {
				self::log_change( $comment_id, $flag ? 'flag' : 'unflag' );
			}
			return (bool) $changed;
		}

		return false;
	}

	/**
	 * Log a change for this comment.
	 *
	 * @since	9.6.0
	 * @param	int $comment_id ID of the comment to log the change for.
	 * @param	string $type Type of change.
	 * @param	string $text Text for the change.
	 * @return int|bool|null Result of saving the log, or null when nothing changed.
	 */
	public static function log_change( $comment_id, $type, $text = '' ) {
		if ( ! $comment_id ) {
			return;
		}

		$log = get_comment_meta( $comment_id, 'wprm_comment_moderation_log', true );

		if ( ! $log ) {
			$log = array();
		}

		// Check if we're logging the adding of stars.
		if ( 'stars-added' === $type ) {
			$new_rating = intval( $text );
			// translators: %d: number of stars for this recipe.
			$text = sprintf( esc_html( _n( '%d star', '%d stars', $new_rating, 'wp-recipe-maker' ) ), $new_rating );

			// Check if there was an old rating, if so, the stars changed.
			$old_rating = get_comment_meta( $comment_id, 'wprm-comment-rating', true );
			$old_rating = $old_rating ? intval( $old_rating ) : 0;
			if ( 0 < $old_rating ) {
				// Don't log if the rating didn't actually change.
				if ( $old_rating === $new_rating ) {
					return;
				}

				$type = 'stars-changed';
				// translators: %d: number of stars for this recipe.
				$text = sprintf( esc_html( _n( '%d star', '%d stars', $old_rating, 'wp-recipe-maker' ) ), $old_rating ) . ' &rArr; ' . $text;
			}
		}

		// Check if we're logging the removal of stars.
		if ( 'stars-removed' === $type ) {
			$old_rating = get_comment_meta( $comment_id, 'wprm-comment-rating', true );
			$old_rating = $old_rating ? intval( $old_rating ) : 0;

			if ( 0 < $old_rating ) {
				// translators: %d: number of stars for this recipe.
				$text = sprintf( esc_html( _n( '%d star', '%d stars', $old_rating, 'wp-recipe-maker' ) ), $old_rating );
			} else {
				return;
			}
		}

		// Add change to log.
		$log[] = array(
			'user' => get_current_user_id(),
			'datetime' => current_time( 'mysql' ),
			'type' => $type,
			'text' => $text,
		);

		return update_comment_meta( $comment_id, 'wprm_comment_moderation_log', wp_slash( $log ) );
	}

	/**
	 * Get the admin email.
	 */
	public static function get_admin_email() {
		$admin_email = apply_filters( 'wprm_comment_moderation_email', get_option( 'admin_email' ) );

		if ( ! is_array( $admin_email ) ) {
			$admin_email = array( $admin_email );
		}

		// Make sure these are all actual email addresses.
		$admin_email = array_filter( $admin_email, 'is_email' );

		return $admin_email;
	}
}

WPRM_Comment_Moderation::init();
