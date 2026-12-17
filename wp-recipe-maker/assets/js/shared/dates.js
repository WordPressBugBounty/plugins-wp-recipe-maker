// Dates in the site's own format (Settings > General), as PHP's date() writes them. The format, the
// names of months and days in the site's language and the site's time zone come from
// wprm_admin_modal.date (WPRM_Modal::get_date_settings()).

const pad = ( number ) => `${ number < 10 ? '0' : '' }${ number }`;

// English ordinal suffixes, as PHP's "S" gives them.
const suffix = ( day ) => {
    if ( 11 <= day % 100 && day % 100 <= 13 ) {
        return 'th';
    }
    return { 1: 'st', 2: 'nd', 3: 'rd' }[ day % 10 ] || 'th';
};

/**
 * A date in a PHP date format: the day, month and year letters (d D j l N S w F m M n Y y), with a
 * backslash for a letter as it is. Other letters, like the time ones, are left out: a date format has
 * no use for them.
 *
 * @param {Date}   date     Date, read in UTC: shift it to the site's time first.
 * @param {string} format   PHP date format.
 * @param {Object} names    months, monthsShort, weekdays, weekdaysShort (Sunday first).
 * @return {string}
 */
export function formatPhpDate( date, format, names = {} ) {
    const day = date.getUTCDate();
    const weekday = date.getUTCDay();
    const month = date.getUTCMonth();
    const year = date.getUTCFullYear();
    const name = ( list, index, fallback ) => ( Array.isArray( list ) && list[ index ] ) || fallback;
    const letters = {
        d: () => pad( day ),
        D: () => name( names.weekdaysShort, weekday, [ 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat' ][ weekday ] ),
        j: () => `${ day }`,
        l: () => name( names.weekdays, weekday, [ 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday' ][ weekday ] ),
        N: () => `${ 0 === weekday ? 7 : weekday }`,
        S: () => suffix( day ),
        w: () => `${ weekday }`,
        F: () => name( names.months, month, [ 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December' ][ month ] ),
        m: () => pad( month + 1 ),
        M: () => name( names.monthsShort, month, [ 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec' ][ month ] ),
        n: () => `${ month + 1 }`,
        Y: () => `${ year }`,
        y: () => pad( year % 100 ),
    };

    let text = '';
    for ( let i = 0; i < format.length; i++ ) {
        const letter = format[ i ];

        if ( '\\' === letter ) {
            i++;
            text += i < format.length ? format[ i ] : '';
        } else if ( letters[ letter ] ) {
            text += letters[ letter ]();
        } else if ( ! /[a-zA-Z]/.test( letter ) ) {
            text += letter;
        }
    }

    return text.replace( /\s+/g, ' ' ).trim();
}

/**
 * The site's offset from UTC at a moment, in seconds: worked out from the name of its time zone for
 * that moment, so a date from the summer has summer time, also when it is read in the winter. A time
 * zone that is a fixed offset ("+02:00") is that offset; without a time zone the browser can use, the
 * offset of the site when the editor was opened.
 *
 * @param {number} time     Milliseconds since 1970 (UTC).
 * @param {Object} settings timezone, offset (see WPRM_Modal::get_date_settings()).
 * @return {number}
 */
export function getSiteOffset( time, settings = {} ) {
    const zone = 'string' === typeof settings.timezone ? settings.timezone.trim() : '';
    const fallback = Number.isFinite( settings.offset ) ? settings.offset : 0;
    const fixed = /^([+-])(\d{1,2}):?(\d{2})$/.exec( zone );

    if ( fixed ) {
        return ( '-' === fixed[ 1 ] ? -1 : 1 ) * ( parseInt( fixed[ 2 ], 10 ) * 3600 + parseInt( fixed[ 3 ], 10 ) * 60 );
    }
    if ( 'UTC' === zone ) {
        return 0;
    }
    if ( ! zone || 'undefined' === typeof Intl || ! Intl.DateTimeFormat ) {
        return fallback;
    }

    try {
        const parts = {};
        new Intl.DateTimeFormat( 'en-US', {
            timeZone: zone,
            hourCycle: 'h23',
            year: 'numeric',
            month: 'numeric',
            day: 'numeric',
            hour: 'numeric',
            minute: 'numeric',
            second: 'numeric',
        } ).formatToParts( new Date( time ) ).forEach( ( part ) => {
            parts[ part.type ] = parseInt( part.value, 10 );
        } );

        // The wall clock of the site at that moment, read as if it were UTC, less the moment itself.
        const wall = Date.UTC( parts.year, parts.month - 1, parts.day, 24 === parts.hour ? 0 : parts.hour, parts.minute, parts.second );
        const offset = Math.round( ( wall - Math.floor( time / 1000 ) * 1000 ) / 1000 );

        return Number.isFinite( offset ) ? offset : fallback;
    } catch ( error ) {
        // A name this browser doesn't know.
        return fallback;
    }
}

/**
 * A moment as the site writes a date, in the site's time zone as it was at that moment.
 *
 * @param {number} time     Milliseconds since 1970 (UTC).
 * @param {Object} settings For tests; wprm_admin_modal.date by default.
 * @return {string} '' when it isn't a time.
 */
export function formatSiteDate( time, settings = null ) {
    if ( ! Number.isFinite( time ) ) {
        return '';
    }

    const site = settings || ( 'undefined' !== typeof window && window.wprm_admin_modal && window.wprm_admin_modal.date ) || {};
    const date = new Date( time + getSiteOffset( time, site ) * 1000 );

    if ( isNaN( date.getTime() ) ) {
        return '';
    }

    return formatPhpDate( date, 'string' === typeof site.format && site.format ? site.format : 'F j, Y', site );
}
