import { __wprm } from 'Shared/Translations';

/**
 * A save time in words: "Today 10:42", "Yesterday 18:05", or the date.
 *
 * @param {number} seconds Unix time.
 * @return {string}
 */
export const formatTime = ( seconds ) => {
    if ( ! seconds ) {
        return '';
    }
    const date = new Date( seconds * 1000 );
    const now = new Date();
    const time = date.toLocaleTimeString( undefined, { hour: '2-digit', minute: '2-digit' } );
    const startOfToday = new Date( now.getFullYear(), now.getMonth(), now.getDate() ).getTime();
    if ( date.getTime() >= startOfToday ) {
        return __wprm( 'Today %time%' ).replace( '%time%', time );
    }
    if ( date.getTime() >= startOfToday - 86400000 ) {
        return __wprm( 'Yesterday %time%' ).replace( '%time%', time );
    }
    return `${ date.toLocaleDateString( undefined, { day: 'numeric', month: 'short', year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric' } ) } ${ time }`;
};
