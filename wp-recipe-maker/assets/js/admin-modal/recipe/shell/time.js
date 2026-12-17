import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';

/**
 * How long ago something happened, in words: "just now", "5 minutes ago", "3 hours ago".
 *
 * @param {number} timestamp Time in milliseconds.
 * @param {number} now       Current time, for tests.
 * @return {string}
 */
export const formatAgo = ( timestamp, now = Date.now() ) => {
    const minutes = Math.floor( Math.max( 0, now - timestamp ) / 60000 );

    if ( minutes < 1 ) {
        return __wprm( 'just now' );
    }
    if ( minutes < 60 ) {
        return 1 === minutes ? __wprm( '1 minute ago' ) : formatText( __wprm( '%count% minutes ago' ), { count: minutes } );
    }

    const hours = Math.floor( minutes / 60 );
    if ( hours < 24 ) {
        return 1 === hours ? __wprm( '1 hour ago' ) : formatText( __wprm( '%count% hours ago' ), { count: hours } );
    }

    const days = Math.floor( hours / 24 );
    return 1 === days ? __wprm( '1 day ago' ) : formatText( __wprm( '%count% days ago' ), { count: days } );
};
