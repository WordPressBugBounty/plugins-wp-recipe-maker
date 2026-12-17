/**
 * "Where should it go?" (mockup A4): every place a block can go as a list, indented like the
 * outline, with the card next to it showing the same places.
 *
 * Round 5: choosing is two steps. A click on a line in the list or on a place on the card selects
 * that place: the row is tinted with a tag ("Goes here" while adding, "Moves here" while moving)
 * and the card marks it; each side scrolls to it only when it is not comfortably in view, and never
 * back. The window's primary button ("Use this place", "Move here") applies it; a double-click on
 * a row or on the card does at once. Pointing never scrolls anything: a row the pointer is on only
 * marks its place on the card. The list is a radio group: the arrow keys, Home and End move the
 * selection, Enter applies it.
 *
 * Used by the Add window ("Change place") and by "Move to…". While a block is moved, its own row
 * is marked "Now here" (selecting it means staying), and the places that would not move it and the
 * places inside it are left out.
 *
 * The card next to the list is not a tab stop: every place on it is in the list. Escape closes
 * the window also when the card has focus after a click on it.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';

import { t } from '../../i18n';
import { describeNode } from '../../schema/describe';
import { describeSpot, spotEntries } from '../../schema/spots';
import Canvas from '../canvas/Canvas';
import { focusWhenOpen } from '../Dialog';
import Icon from '../Icon';
import { useEditor } from './context';
import useWidth from './useWidth';

// The key of the moved block's own row.
export const STAY = 'here';
// Room kept above and below a row before it counts as out of view.
const COMFORT = 36;

/**
 * Scroll a row of a list into view when it is not comfortably in it.
 *
 * @param {Element} list Scrolling list.
 * @param {Element} row Row.
 * @param {string} behavior 'smooth' or 'auto'.
 */
export function bringIntoView( list, row, behavior ) {
	if ( ! list || ! row ) {
		return;
	}
	const box = list.getBoundingClientRect();
	const rect = row.getBoundingClientRect();
	const top = rect.top - box.top;
	if ( top >= COMFORT && top + rect.height <= list.clientHeight - COMFORT ) {
		return;
	}
	const target = Math.max( 0, list.scrollTop + top - ( list.clientHeight / 3 ) );
	if ( list.scrollTo ) {
		list.scrollTo( { top: target, behavior } );
	} else {
		list.scrollTop = target;
	}
}

/**
 * The keys of a list that is a radio group (the place picker, the "Copy style" list): the arrow
 * keys, Home and End move the selection, Enter applies the selected row.
 *
 * @param {Event} event Key event.
 * @param {string} key The row's key.
 * @param {Array} stops Keys in list order.
 * @param {Function} select Select a key.
 * @param {Function} confirm Apply a key.
 */
export function radioKeyDown( event, key, stops, select, confirm ) {
	const at = stops.indexOf( key );
	const moves = { ArrowDown: at + 1, ArrowRight: at + 1, ArrowUp: at - 1, ArrowLeft: at - 1, Home: 0, End: stops.length - 1 };
	if ( event.key in moves ) {
		event.preventDefault();
		const next = stops[ Math.max( 0, Math.min( stops.length - 1, moves[ event.key ] ) ) ];
		if ( undefined !== next ) {
			select( next );
		}
		return;
	}
	if ( 'Enter' === event.key ) {
		event.preventDefault();
		confirm( key );
	}
}

/**
 * The picker.
 *
 * @param {object} props { spotKey (the place the block goes now, or null while moving), moving
 *                       (id of a block being moved, or null), selected (the selected place, or
 *                       STAY), onSelect( key ), onConfirm( key ) (apply at once: a double-click or
 *                       Enter), onEscape, label (the list's name), selectLabel ("Goes here" or
 *                       "Moves here") }.
 * @return {JSX.Element} Picker.
 */
export default function PlacePicker( { spotKey, moving = null, selected, onSelect, onConfirm, onEscape = null, label, selectLabel } ) {
	const editor = useEditor();
	const { doc, content } = editor;
	const part = doc.html;
	const entries = useMemo( () => spotEntries( part, { moving } ), [ part, moving ] );
	const spots = useMemo( () => entries.filter( ( entry ) => 'spot' === entry.type ), [ entries ] );
	// The keys the selection moves through, in list order.
	const stops = useMemo( () => entries.filter( ( entry ) => 'spot' === entry.type || 'here' === entry.type ).map( ( entry ) => ( 'here' === entry.type ? STAY : entry.key ) ), [ entries ] );
	const [ pointed, setPointed ] = useState( null );
	const list = useRef( null );
	const pane = useRef( null );
	const paneWidth = useWidth( pane );
	const opened = useRef( false );

	const rowOf = ( key ) => {
		if ( ! list.current || null === key || undefined === key ) {
			return null;
		}
		return Array.from( list.current.querySelectorAll( '[data-place]' ) ).find( ( row ) => row.getAttribute( 'data-place' ) === key ) || null;
	};

	// The list opens with the selected place (the place now, or the moved block's own row) in view
	// and focused.
	useEffect( () => {
		const row = () => rowOf( selected ) || ( list.current ? list.current.querySelector( '[role="radio"]' ) : null );
		const first = row();
		if ( first && list.current ) {
			bringIntoView( list.current, first, 'auto' );
		}
		opened.current = true;
		return focusWhenOpen( row );
	}, [] );

	// A new selection (from the card, the keyboard or a click) comes into view in the list,
	// smoothly and only when it is not in view already.
	useEffect( () => {
		if ( opened.current ) {
			bringIntoView( list.current, rowOf( selected ), 'smooth' );
		}
	}, [ selected ] );

	const select = ( key ) => {
		onSelect( key );
		const row = rowOf( key );
		if ( row && document.activeElement !== row ) {
			row.focus( { preventScroll: true } );
		}
	};
	const keyDown = ( event, key ) => radioKeyDown( event, key, stops, select, onConfirm );

	// One tab stop: the selected row, or the first one.
	const tabStop = stops.includes( selected ) ? selected : stops[ 0 ];
	const room = paneWidth > 0 ? Math.floor( paneWidth - 32 ) : null;
	return (
		<div className="wprm-te-place-picker">
			<div className="wprm-te-place-list" ref={ list } role="radiogroup" aria-label={ label } onMouseLeave={ () => setPointed( null ) }>
				{ ! spots.length && <p className="wprm-te-place-none">{ t( 'There is no other place for it.' ) }</p> }
				{ entries.map( ( entry ) => {
					if ( 'here' === entry.type ) {
						const info = describeNode( part, entry.id );
						const on = STAY === selected;
						return (
							<button
								key={ `here-${ entry.id }` }
								type="button"
								role="radio"
								aria-checked={ on }
								data-place={ STAY }
								className={ `wprm-te-place-now${ on ? ' is-selected' : '' }` }
								style={ { paddingLeft: 10 + ( entry.depth * 16 ) } }
								tabIndex={ STAY === tabStop ? 0 : -1 }
								aria-label={ t( '%name% is here now', { name: info.name } ) }
								onClick={ () => select( STAY ) }
								onDoubleClick={ () => onConfirm( STAY ) }
								onKeyDown={ ( event ) => keyDown( event, STAY ) }
								onMouseEnter={ () => setPointed( null ) }
							>
								<Icon name={ info.icon } size={ 14 } />
								<span className="wprm-te-place-now-name">{ info.name }</span>
								<span className="wprm-te-place-now-tag">{ t( 'Now here' ) }</span>
							</button>
						);
					}
					if ( 'row' === entry.type ) {
						const info = describeNode( part, entry.id );
						return (
							<div key={ `row-${ entry.id }` } className="wprm-te-place-row" style={ { paddingLeft: 10 + ( entry.depth * 16 ) } } aria-hidden="true">
								<Icon name={ info.icon } size={ 14 } />
								<span>{ info.name }</span>
							</div>
						);
					}
					const current = entry.key === spotKey;
					const on = entry.key === selected;
					const words = describeSpot( part, entry );
					const name = `${ words.text.charAt( 0 ).toUpperCase() }${ words.text.slice( 1 ) }. ${ words.detail }${ current ? `. ${ t( 'It goes here now.' ) }` : '' }`;
					let tag = null;
					if ( on ) {
						tag = <span className="wprm-te-place-tag is-selected">{ current ? t( 'Here' ) : selectLabel }</span>;
					} else if ( current ) {
						tag = <span className="wprm-te-place-tag is-current">{ t( 'Here now' ) }</span>;
					}
					return (
						<button
							key={ `spot-${ entry.key }` }
							type="button"
							role="radio"
							aria-checked={ on }
							data-place={ entry.key }
							className={ `wprm-te-place-spot${ current ? ' is-current' : '' }${ on ? ' is-selected' : '' }${ pointed === entry.key ? ' is-pointed' : '' }` }
							style={ { paddingLeft: 10 + ( entry.depth * 16 ) } }
							tabIndex={ entry.key === tabStop ? 0 : -1 }
							aria-label={ name }
							onClick={ () => select( entry.key ) }
							onDoubleClick={ () => onConfirm( entry.key ) }
							onKeyDown={ ( event ) => keyDown( event, entry.key ) }
							onMouseEnter={ () => setPointed( entry.key ) }
						>
							<span className="wprm-te-place-line" />
							{ tag }
						</button>
					);
				} ) }
			</div>
			<div className="wprm-te-place-card" ref={ pane }>
				<Canvas
					slug={ editor.opened.template.slug }
					canvasUrl={ editor.opened.canvasUrl }
					doc={ doc }
					content={ content }
					siteStyles={ content.siteStyles }
					recipeId={ editor.recipes.chosen }
					place={ editor.place }
					width={ editor.cardWidth || null }
					fitTo={ room }
					editable
					selection={ moving }
					hover={ null }
					spots={ spots }
					spotMode="pick"
					currentSpot={ moving ? null : spotKey }
					selectedSpot={ STAY === selected ? null : selected }
					selectLabel={ selectLabel }
					highlightSpot={ pointed }
					onSpot={ select }
					onSpotConfirm={ onConfirm }
					onEscape={ onEscape }
					onSelect={ noop }
					onHover={ noop }
					frameLabel={ t( 'Your card. Click where the block should go.' ) }
				/>
			</div>
		</div>
	);
}

const noop = () => {};
