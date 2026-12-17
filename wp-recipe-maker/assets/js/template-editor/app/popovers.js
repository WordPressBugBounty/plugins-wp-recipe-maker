/**
 * Menus and popovers that open from a button (More, Find a recipe, Used for): one open at a time,
 * and a click outside or Escape closes it.
 */
import { useEffect, useRef } from 'react';

const EVENT = 'wprm-te-popover-open';
let counter = 0;

/**
 * Keep a popover in the group.
 *
 * @param {boolean} open Whether it is open.
 * @param {Function} close Closes it.
 * @return {object} Ref for the element that holds the button and the popover (clicks inside it do not close it).
 */
export default function usePopover( open, close ) {
	const box = useRef( null );
	const id = useRef( null );
	if ( null === id.current ) {
		counter += 1;
		id.current = counter;
	}
	const closeRef = useRef( close );
	closeRef.current = close;

	// Opening this one closes the others.
	useEffect( () => {
		if ( open ) {
			window.dispatchEvent( new window.CustomEvent( EVENT, { detail: id.current } ) );
		}
	}, [ open ] );

	useEffect( () => {
		if ( ! open ) {
			return undefined;
		}
		const other = ( event ) => {
			if ( event.detail !== id.current ) {
				closeRef.current();
			}
		};
		const outside = ( event ) => {
			if ( box.current && ! box.current.contains( event.target ) ) {
				closeRef.current();
			}
		};
		const escape = ( event ) => {
			if ( 'Escape' === event.key ) {
				closeRef.current();
			}
		};
		window.addEventListener( EVENT, other );
		document.addEventListener( 'mousedown', outside );
		document.addEventListener( 'keydown', escape );
		return () => {
			window.removeEventListener( EVENT, other );
			document.removeEventListener( 'mousedown', outside );
			document.removeEventListener( 'keydown', escape );
		};
	}, [ open ] );

	return box;
}
