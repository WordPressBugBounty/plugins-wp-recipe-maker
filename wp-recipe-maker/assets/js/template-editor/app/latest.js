/**
 * Only the latest answer counts (review 3, E5).
 *
 * Searches, example recipe choices and real-post checks can be asked again before the server has
 * answered; a slower, older answer must not replace the newer one on screen.
 */
import { useCallback, useRef } from 'react';

/**
 * A function that wraps a request: its promise resolves only when no newer request was wrapped
 * since. Calling it with null drops whatever is still on its way.
 *
 * @return {Function} ( promise|null ) => Promise.
 */
export default function useLatest() {
	const counter = useRef( 0 );
	return useCallback( ( promise ) => {
		counter.current += 1;
		const request = counter.current;
		return new Promise( ( resolve ) => {
			if ( ! promise ) {
				return;
			}
			Promise.resolve( promise ).then( ( value ) => {
				if ( request === counter.current ) {
					resolve( value );
				}
			} );
		} );
	}, [] );
}
