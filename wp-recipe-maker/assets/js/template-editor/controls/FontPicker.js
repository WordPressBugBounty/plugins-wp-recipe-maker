/**
 * The font picker: a button that shows the chosen font in that font, and a list where every font
 * is drawn in itself. Works with the keyboard like a select: arrows, Home, End, typing the first
 * letters, Enter to choose, Escape to close. "Type a font…" opens a field for any family.
 *
 * The bundled fonts are declared on the page (@font-face) but only downloaded when used, so the
 * first picker on the page asks the browser for all of them while it is idle: the list then opens
 * with every font already drawn.
 */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { t } from '../i18n';
import usePopover from '../app/popovers';

let warmed = false;

/**
 * Download the bundled fonts once, while the browser is idle.
 *
 * @param {Array} options Font options.
 */
function warmFonts( options ) {
	if ( warmed || ! document.fonts || ! document.fonts.load ) {
		return;
	}
	warmed = true;
	const idle = window.requestIdleCallback || ( ( callback ) => setTimeout( callback, 300 ) );
	idle( () => {
		options.filter( ( option ) => option.loadFont ).forEach( ( option ) => {
			document.fonts.load( `16px ${ option.value.split( ',' )[ 0 ] }` ).catch( () => {} );
		} );
	} );
}

/**
 * The picker.
 *
 * @param {object} props { id, value, groups: [ { label, options: [ { value, label, loadFont } ] } ], onChange( value ), onType() }.
 * @return {JSX.Element} Picker.
 */
export default function FontPicker( { id, value, groups, onChange, onType } ) {
	const [ open, setOpen ] = useState( false );
	const [ active, setActive ] = useState( 0 );
	// Opens upward when the window has no room for it below the button.
	const [ up, setUp ] = useState( false );
	const button = useRef( null );
	const list = useRef( null );
	const typed = useRef( { text: '', at: 0 } );
	const box = usePopover( open, () => setOpen( false ) );

	// Every choice in order, with the group it is in: "Not set" or a font typed before first,
	// "Type a font…" last.
	const items = useMemo( () => {
		const all = [];
		const listed = groups.some( ( group ) => group.options.some( ( option ) => option.value === value ) );
		if ( '' === value ) {
			all.push( { value: '', label: t( 'Not set' ), group: null } );
		} else if ( ! listed ) {
			all.push( { value, label: value, group: null, font: value } );
		}
		groups.forEach( ( group, index ) => group.options.forEach( ( option ) => all.push( { value: option.value, label: t( option.label ), group: index, font: option.value } ) ) );
		all.push( { value: 'custom', label: t( 'Type a font…' ), group: null, custom: true } );
		return all;
	}, [ groups, value ] );

	useEffect( () => warmFonts( groups.flatMap( ( group ) => group.options ) ), [] );

	const chosen = items.find( ( item ) => ! item.custom && item.value === value ) || items[ 0 ];
	const optionId = ( index ) => `${ id }-font-${ index }`;

	const show = () => {
		setActive( Math.max( 0, items.indexOf( chosen ) ) );
		const rect = button.current ? button.current.getBoundingClientRect() : null;
		setUp( !! rect && window.innerHeight - rect.bottom < 340 && rect.top > window.innerHeight - rect.bottom );
		setOpen( true );
	};
	const close = ( focusButton = true ) => {
		setOpen( false );
		if ( focusButton && button.current ) {
			button.current.focus();
		}
	};
	const choose = ( item ) => {
		close();
		if ( item.custom ) {
			onType();
		} else if ( item.value !== value ) {
			onChange( item.value );
		}
	};

	// The list takes the focus and shows the chosen font.
	useLayoutEffect( () => {
		if ( open && list.current ) {
			list.current.focus( { preventScroll: true } );
		}
	}, [ open ] );
	useEffect( () => {
		if ( ! open || ! list.current ) {
			return;
		}
		// Only the list scrolls (scrollIntoView would also move the panel it is in).
		const option = list.current.querySelector( `#${ CSS.escape( optionId( active ) ) }` );
		if ( option ) {
			const top = option.offsetTop;
			const bottom = top + option.offsetHeight;
			if ( top < list.current.scrollTop ) {
				list.current.scrollTop = top - 4;
			} else if ( bottom > list.current.scrollTop + list.current.clientHeight ) {
				list.current.scrollTop = bottom - list.current.clientHeight + 4;
			}
		}
	}, [ open, active ] );

	const onListKey = ( event ) => {
		const last = items.length - 1;
		const moves = { ArrowDown: Math.min( last, active + 1 ), ArrowUp: Math.max( 0, active - 1 ), Home: 0, End: last, PageDown: Math.min( last, active + 8 ), PageUp: Math.max( 0, active - 8 ) };
		if ( undefined !== moves[ event.key ] ) {
			event.preventDefault();
			setActive( moves[ event.key ] );
		} else if ( 'Enter' === event.key || ' ' === event.key ) {
			event.preventDefault();
			choose( items[ active ] );
		} else if ( 'Escape' === event.key ) {
			event.preventDefault();
			event.stopPropagation();
			close();
		} else if ( 'Tab' === event.key ) {
			close( false );
		} else if ( 1 === event.key.length && ! event.metaKey && ! event.ctrlKey && ! event.altKey ) {
			// Typing jumps to the first font that starts with what was typed.
			const now = Date.now();
			typed.current = { text: ( now - typed.current.at < 700 ? typed.current.text : '' ) + event.key.toLowerCase(), at: now };
			const found = items.findIndex( ( item ) => item.label.toLowerCase().startsWith( typed.current.text ) );
			if ( found >= 0 ) {
				setActive( found );
			}
		}
	};

	const onButtonKey = ( event ) => {
		if ( 'ArrowDown' === event.key || 'ArrowUp' === event.key ) {
			event.preventDefault();
			show();
		}
	};

	let lastGroup = null;
	return (
		<div className="wprm-te-font-picker" ref={ box }>
			<button
				ref={ button }
				id={ id }
				type="button"
				className="wprm-te-select wprm-te-font-button"
				aria-haspopup="listbox"
				aria-expanded={ open }
				style={ chosen && chosen.font ? { fontFamily: chosen.font } : undefined }
				onClick={ () => ( open ? close() : show() ) }
				onKeyDown={ onButtonKey }
			>
				<span>{ chosen ? chosen.label : t( 'Not set' ) }</span>
			</button>
			{ open && (
				<ul
					ref={ list }
					className={ `wprm-te-font-list${ up ? ' is-up' : '' }` }
					role="listbox"
					tabIndex="-1"
					aria-label={ t( 'Fonts' ) }
					aria-activedescendant={ optionId( active ) }
					onKeyDown={ onListKey }
				>
					{ items.map( ( item, index ) => {
						const group = null !== item.group && item.group !== lastGroup ? groups[ item.group ] : null;
						lastGroup = item.group;
						return (
							<React.Fragment key={ `${ index }-${ item.value }` }>
								{ group && <li className="wprm-te-font-group" role="presentation">{ t( group.label ) }</li> }
								<li
									id={ optionId( index ) }
									role="option"
									aria-selected={ item === chosen }
									className={ `wprm-te-font-option${ index === active ? ' is-active' : '' }${ item === chosen ? ' is-chosen' : '' }${ item.custom ? ' is-custom' : '' }` }
									style={ item.font ? { fontFamily: item.font } : undefined }
									onMouseMove={ () => index !== active && setActive( index ) }
									onMouseDown={ ( event ) => event.preventDefault() }
									onClick={ () => choose( item ) }
								>
									{ item.label }
								</li>
							</React.Fragment>
						);
					} ) }
				</ul>
			) }
		</div>
	);
}
