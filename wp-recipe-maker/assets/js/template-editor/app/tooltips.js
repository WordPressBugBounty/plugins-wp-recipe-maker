/**
 * Tooltips for the Template Editor's icon buttons and icons: the plugin's tooltip (tippy, with the
 * options of shared/Tooltip.js), shown at once on hover and keyboard focus, instead of the
 * browser's slow title. An element asks for one with data-wprm-te-tip; its accessible name stays
 * in aria-label (or its text). Every icon button (.wprm-te-icon-button) with a name gets one too,
 * saying its name, so no icon-only control is left without.
 *
 * One delegate on the page covers every screen, window and popover, also ones that open later.
 */
import { useEffect } from 'react';
import { delegate } from 'tippy.js';
import 'tippy.js/dist/tippy.css';

import { hideOnEscape, tooltipPopperOptions } from 'Shared/Tooltip';

export const TIP = 'data-wprm-te-tip';

// What gets a tooltip.
export const TIP_TARGETS = `[${ TIP }], .wprm-te-icon-button[aria-label]`;

/**
 * The text a tooltip shows for an element: none when the element already shows that text.
 *
 * @param {Element} element Element.
 * @return {string} Text, or '' for no tooltip.
 */
export function tipText( element ) {
	const text = ( element.getAttribute( TIP ) || element.getAttribute( 'aria-label' ) || '' ).trim();
	if ( ! text ) {
		return '';
	}
	// A button that shows its name already needs no tooltip saying it again.
	const visible = ( element.innerText || '' ).replace( /\s+/g, ' ' ).trim();
	return visible === text ? '' : text;
}

/**
 * Turn the tooltips on for the page while the app is shown.
 *
 * @param {Document} root Document (or element) to cover.
 */
export default function useTooltips( root = null ) {
	useEffect( () => {
		const target = root || document.body;
		const instances = delegate( target, {
			target: TIP_TARGETS,
			content: ( reference ) => tipText( reference ),
			placement: 'top',
			plugins: [ hideOnEscape ],
			popperOptions: tooltipPopperOptions,
			appendTo: () => document.body,
			// Not on touch: a tap is a click.
			touch: false,
			onShow( instance ) {
				const text = tipText( instance.reference );
				if ( ! text ) {
					return false;
				}
				instance.setContent( text );
				return undefined;
			},
			// A control that goes away (another screen, a panel closing) takes its tooltip with
			// it: tippy itself keeps it shown.
			onShown( instance ) {
				const check = () => {
					if ( ! instance.state.isShown ) {
						return;
					}
					if ( ! instance.reference.isConnected ) {
						instance.hide();
						return;
					}
					instance.wprmTeGone = setTimeout( check, 250 );
				};
				check();
			},
			onHidden( instance ) {
				clearTimeout( instance.wprmTeGone );
			},
		} );
		return () => {
			( Array.isArray( instances ) ? instances : [ instances ] ).forEach( ( instance ) => instance.destroy() );
		};
	}, [ root ] );
}
