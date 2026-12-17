<?php
/**
 * The date filter of the Manage tables.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * A date column of a Manage table filters on a period ("period:last_30_days") or on a range
 * of days ("range:2026-09-01..2026-11-30", either side may be left out). The period is stored
 * as the choice, so a saved view "Last 30 days" moves along with the calendar: the days it
 * stands for are worked out here, in the time zone of the site, which is also the time the
 * dates are stored in. Any other value is text typed in the filter of before 20.0.0 and is
 * matched against the stored date, as it was.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Manage_Date_Filter {

	/**
	 * First and last moment a filter value stands for, in the site's time.
	 *
	 * @since    20.0.0
	 * @param    mixed $value Filter value.
	 * @param    DateTimeImmutable|null $now Site-local reference time for a saved report.
	 * @return   array|false array( 'from' => 'Y-m-d H:i:s' or null, 'to' => 'Y-m-d H:i:s' or null ), with
	 *                       `to` the first moment after the period. False for a value that is no period or range.
	 */
	public static function bounds( $value, $now = null ) {
		$value = is_scalar( $value ) ? trim( (string) $value ) : '';
		$from = null;
		$to = null;

		if ( 0 === strpos( $value, 'period:' ) ) {
			$today = ( $now ?: current_datetime() )->setTime( 0, 0, 0 );
			$tomorrow = $today->modify( '+1 day' );

			switch ( substr( $value, 7 ) ) {
				case 'today':
					$from = $today;
					$to = $tomorrow;
					break;
				case 'last_7_days':
					// Today and the six days before it.
					$from = $today->modify( '-6 days' );
					$to = $tomorrow;
					break;
				case 'last_30_days':
					$from = $today->modify( '-29 days' );
					$to = $tomorrow;
					break;
				case 'this_month':
					$from = $today->modify( 'first day of this month' );
					$to = $today->modify( 'first day of next month' );
					break;
				case 'last_month':
					$from = $today->modify( 'first day of last month' );
					$to = $today->modify( 'first day of this month' );
					break;
				case 'this_year':
					$from = $today->setDate( (int) $today->format( 'Y' ), 1, 1 );
					$to = $today->setDate( (int) $today->format( 'Y' ) + 1, 1, 1 );
					break;
				case 'last_year':
					$from = $today->setDate( (int) $today->format( 'Y' ) - 1, 1, 1 );
					$to = $today->setDate( (int) $today->format( 'Y' ), 1, 1 );
					break;
				default:
					return false;
			}
		} elseif ( preg_match( '/^range:(\d{4}-\d{2}-\d{2})?\.\.(\d{4}-\d{2}-\d{2})?$/', $value, $match ) ) {
			$first = isset( $match[1] ) && '' !== $match[1] ? self::day( $match[1] ) : null;
			$last = isset( $match[2] ) && '' !== $match[2] ? self::day( $match[2] ) : null;

			if ( false === $first || false === $last ) {
				return false;
			}
			$from = $first;
			$to = $last ? $last->modify( '+1 day' ) : null;
		} else {
			return false;
		}

		return array(
			'from' => $from ? $from->format( 'Y-m-d H:i:s' ) : null,
			'to' => $to ? $to->format( 'Y-m-d H:i:s' ) : null,
		);
	}

	/**
	 * The start of a day typed as 2026-09-01.
	 *
	 * @since    20.0.0
	 * @param    string $day Day as Y-m-d.
	 * @return   DateTimeImmutable|false False when there is no such day.
	 */
	private static function day( $day ) {
		$parts = array_map( 'intval', explode( '-', $day ) );
		if ( ! checkdate( $parts[1], $parts[2], $parts[0] ) ) {
			return false;
		}
		return current_datetime()->setDate( $parts[0], $parts[1], $parts[2] )->setTime( 0, 0, 0 );
	}

	/**
	 * The condition of a date filter, for a WHERE clause.
	 *
	 * @since    20.0.0
	 * @param    string $column Column that holds the date, as the query names it. Never from a request.
	 * @param    mixed  $value  Filter value.
	 * @return   string SQL condition.
	 */
	public static function where( $column, $value ) {
		global $wpdb;

		$bounds = self::bounds( $value );

		if ( false === $bounds ) {
			// Text typed in the filter of before 20.0.0, like "2026-11".
			$text = is_scalar( $value ) ? (string) $value : '';
			return 'DATE_FORMAT(' . $column . ', \'%Y-%m-%d %T\') LIKE \'%' . esc_sql( $wpdb->esc_like( $text ) ) . '%\'';
		}

		$conditions = array();
		if ( $bounds['from'] ) {
			$conditions[] = $column . ' >= \'' . esc_sql( $bounds['from'] ) . '\'';
		}
		if ( $bounds['to'] ) {
			$conditions[] = $column . ' < \'' . esc_sql( $bounds['to'] ) . '\'';
		}

		return $conditions ? '( ' . implode( ' AND ', $conditions ) . ' )' : '1 = 1';
	}
}
