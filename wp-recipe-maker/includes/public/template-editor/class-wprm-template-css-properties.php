<?php
/**
 * Template properties in CSS, read the same way as the editor reads them.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/template-editor
 */

/**
 * A template property is a declaration followed by a comment that starts with "wprm_":
 *
 *     color: #747B2D; /* wprm_accent_color type=color site=accent *\/
 *
 * This reader follows the same rules as the JavaScript parser
 * (assets/js/template-editor/source/css.js): comments, strings, parentheses and nested blocks are
 * skipped the same way, and the comment binds when only whitespace separates it from the
 * declaration's semicolon. tests/fixtures/template-source/css-properties.json holds the expected
 * result for every shipped template and for hand-written cases; both the PHP and the JavaScript
 * tests compare against it.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/template-editor
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Template_Css_Properties {

	/**
	 * Every property declaration with its comment.
	 *
	 * @since 20.0.0
	 * @param string $css CSS.
	 * @return array List of { id, value, value_start, value_end, fields }. Offsets are bytes.
	 */
	public static function parse( $css ) {
		$found = array();
		if ( false === strpos( $css, 'wprm_' ) ) {
			return $found;
		}
		self::parse_items( $css, 0, strlen( $css ), $found );
		return $found;
	}

	/**
	 * Replace the values of some properties, leaving every other byte as it is.
	 *
	 * @since 20.0.0
	 * @param string   $css      CSS.
	 * @param callable $callback Receives a property ( id, value, fields ) and returns the new value
	 *                           or null to keep it.
	 * @return string CSS.
	 */
	public static function replace_values( $css, $callback ) {
		$properties = self::parse( $css );
		for ( $i = count( $properties ) - 1; $i >= 0; $i-- ) {
			$property = $properties[ $i ];
			$value = call_user_func( $callback, $property );
			if ( null !== $value && $value !== $property['value'] ) {
				$css = substr( $css, 0, $property['value_start'] ) . $value . substr( $css, $property['value_end'] );
			}
		}
		return $css;
	}

	/**
	 * Skip a string starting at $i.
	 *
	 * @param string $css CSS.
	 * @param int    $i   Offset of the quote.
	 * @return int Offset after it.
	 */
	private static function skip_string( $css, $i ) {
		$quote = $css[ $i ];
		$length = strlen( $css );
		$pos = $i + 1;
		while ( $pos < $length ) {
			$pos += strcspn( $css, '\\' . $quote . "\n", $pos );
			if ( $pos >= $length ) {
				return $length;
			}
			if ( '\\' === $css[ $pos ] ) {
				$pos += 2;
				continue;
			}
			return $pos + 1;
		}
		return $length;
	}

	/**
	 * Skip a comment starting at $i.
	 *
	 * @param string $css CSS.
	 * @param int    $i   Offset of "/*".
	 * @return int Offset after it.
	 */
	private static function skip_comment( $css, $i ) {
		$close = strpos( $css, '*/', $i + 2 );
		return false === $close ? strlen( $css ) : $close + 2;
	}

	/**
	 * First ";", "{" or "}" outside strings, comments and brackets.
	 *
	 * @param string $css   CSS.
	 * @param int    $i     Start.
	 * @param int    $limit End.
	 * @return array { pos, char }.
	 */
	private static function scan_prelude( $css, $i, $limit ) {
		$pos = $i;
		$depth = 0;
		while ( $pos < $limit ) {
			$pos += strcspn( $css, "\"'/([)];{}", $pos, $limit - $pos );
			if ( $pos >= $limit ) {
				break;
			}
			$ch = $css[ $pos ];
			if ( '"' === $ch || "'" === $ch ) {
				$pos = self::skip_string( $css, $pos );
				continue;
			}
			if ( '/' === $ch ) {
				if ( isset( $css[ $pos + 1 ] ) && '*' === $css[ $pos + 1 ] ) {
					$pos = self::skip_comment( $css, $pos );
					continue;
				}
			} elseif ( '(' === $ch || '[' === $ch ) {
				$depth++;
			} elseif ( ( ')' === $ch || ']' === $ch ) && $depth ) {
				$depth--;
			} elseif ( ! $depth && ( ';' === $ch || '{' === $ch || '}' === $ch ) ) {
				return array( 'pos' => $pos, 'char' => $ch );
			}
			$pos++;
		}
		return array( 'pos' => min( $pos, $limit ), 'char' => '' );
	}

	/**
	 * The "}" closing the block opened at $i.
	 *
	 * @param string $css   CSS.
	 * @param int    $i     Offset of "{".
	 * @param int    $limit End.
	 * @return int Offset or -1.
	 */
	private static function find_block_end( $css, $i, $limit ) {
		$depth = 0;
		$pos = $i;
		while ( $pos < $limit ) {
			$pos += strcspn( $css, "\"'/{}", $pos, $limit - $pos );
			if ( $pos >= $limit ) {
				break;
			}
			$ch = $css[ $pos ];
			if ( '"' === $ch || "'" === $ch ) {
				$pos = self::skip_string( $css, $pos );
				continue;
			}
			if ( '/' === $ch ) {
				if ( isset( $css[ $pos + 1 ] ) && '*' === $css[ $pos + 1 ] ) {
					$pos = self::skip_comment( $css, $pos );
					continue;
				}
			} elseif ( '{' === $ch ) {
				$depth++;
			} elseif ( '}' === $ch ) {
				$depth--;
				if ( 0 === $depth ) {
					return $pos;
				}
			}
			$pos++;
		}
		return -1;
	}

	/**
	 * Read the items of a block and collect bound properties.
	 *
	 * @param string $css   CSS.
	 * @param int    $from  Start.
	 * @param int    $to    End.
	 * @param array  $found Collected properties.
	 */
	private static function parse_items( $css, $from, $to, &$found ) {
		$pos = $from;
		// Last declaration that ended with a semicolon, waiting for a property comment.
		$waiting = null;

		while ( $pos < $to ) {
			$pos += strspn( $css, " \t\n\r\f\v", $pos, $to - $pos );
			if ( $pos >= $to ) {
				break;
			}
			$ch = $css[ $pos ];

			if ( '/' === $ch && isset( $css[ $pos + 1 ] ) && '*' === $css[ $pos + 1 ] ) {
				$end = min( self::skip_comment( $css, $pos ), $to );
				if ( $waiting && '*/' === substr( $css, $end - 2, 2 ) ) {
					$comment = self::parse_comment( $css, $pos, $end );
					if ( $comment ) {
						$found[] = array(
							'id' => $comment['id'],
							'value' => substr( $css, $waiting['value_start'], $waiting['value_end'] - $waiting['value_start'] ),
							'value_start' => $waiting['value_start'],
							'value_end' => $waiting['value_end'],
							'fields' => $comment['fields'],
						);
					}
				}
				$waiting = null;
				$pos = $end;
				continue;
			}
			$waiting = null;

			if ( '}' === $ch ) {
				$pos++;
				continue;
			}

			$prelude = self::scan_prelude( $css, $pos, $to );
			$prelude_text = substr( $css, $pos, $prelude['pos'] - $pos );
			$trimmed_end = $pos + strlen( rtrim( $prelude_text, " \t\n\r\f\v" ) );

			if ( '{' === $prelude['char'] ) {
				$close = self::find_block_end( $css, $prelude['pos'], $to );
				if ( -1 === $close ) {
					return;
				}
				self::parse_items( $css, $prelude['pos'] + 1, $close, $found );
				$pos = $close + 1;
				continue;
			}

			$has_semicolon = ';' === $prelude['char'];
			$end = $has_semicolon ? $prelude['pos'] + 1 : $trimmed_end;
			if ( '@' !== $ch && $has_semicolon ) {
				$declaration = self::parse_declaration( $css, $pos, $trimmed_end );
				if ( $declaration ) {
					$waiting = $declaration;
				}
			}
			$pos = $end;
		}
	}

	/**
	 * Value range of a declaration.
	 *
	 * @param string $css      CSS.
	 * @param int    $start    Start.
	 * @param int    $text_end End without the semicolon.
	 * @return array|null { value_start, value_end }.
	 */
	private static function parse_declaration( $css, $start, $text_end ) {
		$text = substr( $css, $start, $text_end - $start );
		$colon = self::index_outside_comments( $text, ':' );
		if ( -1 === $colon ) {
			return null;
		}
		$property = trim( substr( $text, 0, $colon ) );
		if ( '' === $property || preg_match( '/[\s{}]/', $property ) ) {
			return null;
		}
		$value_start = $start + $colon + 1;
		$value_start += strspn( $css, " \t\n\r\f\v", $value_start, max( 0, $text_end - $value_start ) );
		$value_end = $text_end;
		if ( preg_match( '/!\s*important\s*$/i', substr( $css, $value_start, $text_end - $value_start ), $match, PREG_OFFSET_CAPTURE ) ) {
			$value_end = $value_start + $match[0][1];
			while ( $value_end > $value_start && ctype_space( $css[ $value_end - 1 ] ) ) {
				$value_end--;
			}
		}
		return array(
			'value_start' => $value_start,
			'value_end' => $value_end,
		);
	}

	/**
	 * Index of a character outside comments.
	 *
	 * @param string $text Text.
	 * @param string $char Character.
	 * @return int Index or -1.
	 */
	private static function index_outside_comments( $text, $char ) {
		$length = strlen( $text );
		for ( $i = 0; $i < $length; $i++ ) {
			if ( '/' === $text[ $i ] && isset( $text[ $i + 1 ] ) && '*' === $text[ $i + 1 ] ) {
				$close = strpos( $text, '*/', $i + 2 );
				if ( false === $close ) {
					return -1;
				}
				$i = $close + 1;
				continue;
			}
			if ( $text[ $i ] === $char ) {
				return $i;
			}
		}
		return -1;
	}

	/**
	 * Parse "wprm_<id> key=value key=value".
	 *
	 * @param string $css   CSS.
	 * @param int    $start Comment start.
	 * @param int    $end   Comment end.
	 * @return array|null { id, fields }.
	 */
	private static function parse_comment( $css, $start, $end ) {
		$inner = trim( substr( $css, $start + 2, $end - $start - 4 ) );
		if ( 0 !== strpos( $inner, 'wprm_' ) ) {
			return null;
		}
		$tokens = preg_split( '/\s+/', $inner );
		$id = substr( $tokens[0], 5 );
		if ( false === $id || '' === $id ) {
			return null;
		}
		$fields = array();
		foreach ( array_slice( $tokens, 1 ) as $token ) {
			$pieces = explode( '=', $token );
			if ( 2 !== count( $pieces ) ) {
				continue;
			}
			if ( ! array_key_exists( $pieces[0], $fields ) && ! in_array( $pieces[0], array( 'id', 'name', 'default', 'value' ), true ) ) {
				$fields[ $pieces[0] ] = $pieces[1];
			}
		}
		return array(
			'id' => $id,
			'fields' => $fields,
		);
	}
}
