import { useEffect, useState } from 'react';

/**
 * Whether a media query matches, following changes.
 *
 * @param {string} query Media query, like '(min-width: 1440px)'.
 * @return {boolean}
 */
const useMediaQuery = ( query ) => {
    const get = () => !! ( window.matchMedia && window.matchMedia( query ).matches );
    const [ matches, setMatches ] = useState( get );

    useEffect( () => {
        if ( ! window.matchMedia ) {
            return undefined;
        }

        const list = window.matchMedia( query );
        const onChange = () => setMatches( list.matches );
        onChange();
        list.addEventListener( 'change', onChange );

        return () => list.removeEventListener( 'change', onChange );
    }, [ query ] );

    return matches;
};

export default useMediaQuery;
