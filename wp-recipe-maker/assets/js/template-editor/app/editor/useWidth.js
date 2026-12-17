/**
 * The width of an element, kept up to date (for "wider than this window" notes).
 */
import { useEffect, useState } from 'react';

/**
 * Width of the element in a ref, in CSS pixels.
 *
 * @param {object} ref React ref.
 * @return {number} Width (0 before it is measured).
 */
export default function useWidth( ref ) {
	const [ width, setWidth ] = useState( 0 );
	useEffect( () => {
		const element = ref.current;
		if ( ! element ) {
			return undefined;
		}
		const measure = () => setWidth( element.clientWidth );
		measure();
		if ( 'undefined' === typeof ResizeObserver ) {
			window.addEventListener( 'resize', measure );
			return () => window.removeEventListener( 'resize', measure );
		}
		const observer = new ResizeObserver( measure );
		observer.observe( element );
		return () => observer.disconnect();
	}, [ ref.current ] );
	return width;
}
