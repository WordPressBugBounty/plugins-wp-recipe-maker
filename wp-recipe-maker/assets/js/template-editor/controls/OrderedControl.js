/**
 * The control for an ordered choice (round 7): the chosen items as rows in their order, each with
 * the outline's grip (drag to reorder, a line shows where it lands), its plain name and a small
 * remove button; under the list an "Add…" control with the options not chosen yet (a dropdown for
 * a short fixed set, a searchable list in groups for a long one).
 *
 * Keyboard: the list is one tab stop. The arrow keys go from row to row; Alt with an arrow key
 * moves the row (its move buttons show on hover for the mouse); Delete removes it. Every move is
 * announced. What is stored stays the comma-separated text of schema/ordered.js; nothing is written
 * until something changes.
 *
 * An item that is always last (the share popup's "All other options", round 8) is shown at the end
 * whatever the stored text says, has a pin where the grip is, does not move and lets nothing be put
 * below it; an added item goes above it. The stored text takes that order at the first change.
 */
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';

import { t } from '../i18n';
import Icon from '../app/Icon';
import { addItem, addableOptions, allowedGap, describeOrderedChange, dropIndex, itemName, movableCount, moveItem, newItem, orderedSpec, parseOrdered, pinLast, writeOrdered } from '../schema/ordered';

/**
 * The control.
 *
 * @param {object} props { id, property ({ value, default, set, ordered, name }), onChange( value, meta ), labelledBy }.
 *                       meta.ordered = { kind, name } says what changed, for the History line.
 * @return {JSX.Element} Control.
 */
export default function OrderedControl( { id, property, onChange, labelledBy } ) {
	const spec = useMemo( () => orderedSpec( property ), [ property.ordered ] );
	const items = useMemo( () => pinLast( parseOrdered( property.value, spec ) ), [ property.value, spec ] );
	const movable = movableCount( items );
	const hintId = useId();
	const list = useRef( null );
	const root = useRef( null );
	const [ focusIndex, setFocusIndex ] = useState( 0 );
	const [ announce, setAnnounce ] = useState( '' );
	const [ dragging, setDragging ] = useState( null );
	const [ gap, setGap ] = useState( null );
	// After a move or a removal, the row that should have focus once the list is drawn again with
	// the new value ({ at, value }); a drawing with the old value in between leaves it waiting.
	const refocus = useRef( null );

	useEffect( () => {
		if ( ! refocus.current || writeOrdered( items, spec ) !== refocus.current.value ) {
			return;
		}
		const rows = list.current ? list.current.querySelectorAll( '.wprm-te-ordered-row' ) : [];
		// The last row gone: the focus goes to the control that adds one.
		const row = rows.length ? rows[ Math.min( refocus.current.at, rows.length - 1 ) ] : root.current && root.current.querySelector( '.wprm-te-ordered-add, .wprm-te-ordered-empty button' );
		if ( row ) {
			row.focus();
		}
		refocus.current = null;
	} );

	const commit = ( next, focusAfter = null ) => {
		const change = describeOrderedChange( items, next, spec );
		const value = writeOrdered( next, spec );
		if ( null !== focusAfter ) {
			refocus.current = { at: focusAfter, value };
			setFocusIndex( focusAfter );
		}
		onChange( value, { ordered: change } );
	};
	const move = ( from, to ) => {
		const next = moveItem( items, from, to );
		if ( next === items ) {
			// Moving an item that is always last, or one past it: say why nothing moved.
			if ( from < items.length && ( items[ from ].last || ( from === movable - 1 && to > from ) ) ) {
				setAnnounce( t( '%name% always stays last.', { name: itemName( items[ movable < items.length ? movable : from ], spec ) } ) );
			}
			return;
		}
		const target = next.indexOf( items[ from ] );
		setAnnounce( t( '%name% moved to %position% of %count%.', { name: itemName( items[ from ], spec ), position: target + 1, count: next.length } ) );
		commit( next, target );
	};
	const remove = ( index ) => {
		const name = itemName( items[ index ], spec );
		const next = items.slice( 0, index ).concat( items.slice( index + 1 ) );
		setAnnounce( t( '%name% removed.', { name } ) );
		commit( next, Math.max( 0, Math.min( index, next.length - 1 ) ) );
	};
	const add = ( key ) => {
		const item = newItem( key, spec );
		const next = addItem( items, item );
		setAnnounce( next[ next.length - 1 ] === item ? t( '%name% added at the end.', { name: spec.options[ key ] } ) : t( '%name% added above %last%.', { name: spec.options[ key ], last: itemName( next[ next.length - 1 ], spec ) } ) );
		commit( next );
	};

	const keyDown = ( event, index ) => {
		const rows = list.current ? Array.from( list.current.querySelectorAll( '.wprm-te-ordered-row' ) ) : [];
		const focusRow = ( at ) => {
			const row = rows[ Math.max( 0, Math.min( rows.length - 1, at ) ) ];
			if ( row ) {
				setFocusIndex( rows.indexOf( row ) );
				row.focus();
			}
		};
		if ( event.altKey && ( 'ArrowUp' === event.key || 'ArrowDown' === event.key ) ) {
			event.preventDefault();
			move( index, index + ( 'ArrowUp' === event.key ? -1 : 1 ) );
			return;
		}
		const keys = { ArrowUp: index - 1, ArrowDown: index + 1, Home: 0, End: rows.length - 1 };
		if ( event.key in keys ) {
			event.preventDefault();
			focusRow( keys[ event.key ] );
			return;
		}
		if ( 'Delete' === event.key || 'Backspace' === event.key ) {
			event.preventDefault();
			remove( index );
		}
	};

	const tabStop = Math.min( focusIndex, items.length - 1 );
	const defaultItems = parseOrdered( property.default, spec );
	const empty = ! items.length;
	return (
		<div className="wprm-te-ordered" ref={ root }>
			{ ! empty && (
				<ul
					ref={ list }
					className={ `wprm-te-ordered-list${ null !== dragging ? ' is-dragging' : '' }` }
					aria-labelledby={ labelledBy }
					onDragOver={ ( event ) => {
						if ( null === dragging ) {
							return;
						}
						event.preventDefault();
						// The gap nearest to the pointer: before the first row whose middle is below it.
						const rows = Array.from( event.currentTarget.querySelectorAll( '.wprm-te-ordered-row' ) );
						let at = rows.length;
						for ( let index = 0; index < rows.length; index++ ) {
							const box = rows[ index ].getBoundingClientRect();
							if ( event.clientY < box.top + ( box.height / 2 ) ) {
								at = index;
								break;
							}
						}
						// None below the rows that are always last; a gap next to the dragged row does not
						// move it: no line there.
						at = allowedGap( items, at );
						const shown = at === dragging || at === dragging + 1 ? null : at;
						if ( shown !== gap ) {
							setGap( shown );
						}
					} }
					onDragLeave={ ( event ) => {
						if ( ! event.currentTarget.contains( event.relatedTarget ) ) {
							setGap( null );
						}
					} }
					onDrop={ ( event ) => {
						event.preventDefault();
						if ( null !== dragging && null !== gap ) {
							move( dragging, dropIndex( dragging, gap ) );
						}
						setDragging( null );
						setGap( null );
					} }
				>
					{ items.map( ( item, index ) => {
						const name = itemName( item, spec );
						const special = item.special ? spec.special[ item.key ] : null;
						const pinned = index >= movable;
						let drop = '';
						if ( gap === index ) {
							drop = ' is-drop-before';
						} else if ( gap === items.length && index === items.length - 1 ) {
							drop = ' is-drop-after';
						}
						return (
							<li
								key={ `${ index }:${ item.raw }` }
								className={ `wprm-te-ordered-row${ item.known ? '' : ' is-unknown' }${ pinned ? ' is-pinned' : '' }${ dragging === index ? ' is-dragged' : '' }${ drop }` }
								tabIndex={ index === tabStop ? 0 : -1 }
								aria-label={ pinned
									? t( '%name%, always last', { name } )
									: t( '%name%, %position% of %count%', { name: item.known ? name : t( '%key% (not found on this site)', { key: name } ), position: index + 1, count: items.length } ) }
								aria-describedby={ hintId }
								draggable={ ! pinned }
								onFocus={ () => setFocusIndex( index ) }
								onKeyDown={ ( event ) => keyDown( event, index ) }
								onDragStart={ ( event ) => {
									if ( pinned ) {
										event.preventDefault();
										return;
									}
									setDragging( index );
									event.dataTransfer.effectAllowed = 'move';
									event.dataTransfer.setData( 'text/plain', name );
								} }
								onDragEnd={ () => {
									setDragging( null );
									setGap( null );
								} }
							>
								{ pinned ? (
									<span className="wprm-te-outline-grip is-pin" aria-hidden="true" data-wprm-te-tip={ t( 'Always last: the popup shows it at the end' ) }><Icon name="pin" size={ 14 } /></span>
								) : (
									<span className="wprm-te-outline-grip" aria-hidden="true" data-wprm-te-tip={ t( 'Drag to move' ) }><Icon name="grip" size={ 14 } /></span>
								) }
								<span className="wprm-te-ordered-text">
									<span className={ item.known ? 'wprm-te-ordered-name' : 'wprm-te-ordered-name is-key' }>{ name }</span>
									{ ! item.known && <span className="wprm-te-ordered-note">{ t( 'Not found on this site' ) }</span> }
									{ special && special.note && <span className="wprm-te-ordered-note">{ special.note }</span> }
								</span>
								<span className="wprm-te-ordered-actions">
									{ ! pinned && (
										<>
											<button type="button" className="wprm-te-ordered-move" tabIndex={ -1 } aria-label={ t( 'Move %name% up', { name } ) } data-wprm-te-tip={ t( 'Move up (Alt + ↑)' ) } disabled={ 0 === index } onClick={ () => move( index, index - 1 ) }>
												<Icon name="chevronUp" size={ 14 } />
											</button>
											<button type="button" className="wprm-te-ordered-move" tabIndex={ -1 } aria-label={ t( 'Move %name% down', { name } ) } data-wprm-te-tip={ index === movable - 1 && movable < items.length ? t( '%name% always stays last', { name: itemName( items[ movable ], spec ) } ) : t( 'Move down (Alt + ↓)' ) } disabled={ index >= movable - 1 } onClick={ () => move( index, index + 1 ) }>
												<Icon name="chevronDown" size={ 14 } />
											</button>
										</>
									) }
									<button type="button" className="wprm-te-remove-value" tabIndex={ -1 } aria-label={ t( 'Remove %name%', { name } ) } data-wprm-te-tip={ t( 'Remove %name%', { name } ) } onClick={ () => remove( index ) }>
										<Icon name="close" size={ 14 } />
									</button>
								</span>
							</li>
						);
					} ) }
				</ul>
			) }
			{ empty && (
				<p className="wprm-te-ordered-empty">
					{ property.ordered.emptyText || t( 'Nothing chosen: this block shows nothing.' ) }
					{ property.set && defaultItems.length > 0 && (
						<>
							{ ' ' }
							<button type="button" className="button-link" onClick={ () => onChange( null, { ordered: { kind: 'default', name: '' } } ) }>
								{ t( 'Use the default list' ) }
							</button>
						</>
					) }
				</p>
			) }
			<AddControl id={ id } spec={ spec } items={ items } onAdd={ add } />
			<p id={ hintId } className="wprm-te-ordered-keys">{ t( 'Alt + ↑ or ↓ moves the row. Delete removes it.' ) }</p>
			<div className="screen-reader-text" role="status" aria-live="polite">{ announce }</div>
		</div>
	);
}

/**
 * "Add…": a dropdown with the options not chosen yet, or, for a long set (Meta Container's fields),
 * a field that searches a list in groups. The control stays ready for the next one.
 *
 * @param {object} props { id, spec, items, onAdd( key ) }.
 * @return {JSX.Element|null} Control.
 */
function AddControl( { id, spec, items, onAdd } ) {
	const groups = addableOptions( items, spec );
	if ( spec.search ) {
		return <SearchAdd id={ id } spec={ spec } items={ items } onAdd={ onAdd } />;
	}
	if ( ! groups.length ) {
		return <p className="wprm-te-ordered-all">{ t( 'Everything is in the list.' ) }</p>;
	}
	return (
		<select
			id={ id }
			className="wprm-te-select wprm-te-ordered-add"
			value=""
			aria-label={ t( 'Add to the list' ) }
			onChange={ ( event ) => {
				if ( event.target.value ) {
					onAdd( event.target.value );
				}
			} }
		>
			<option value="">{ t( 'Add…' ) }</option>
			{ groups.map( ( group ) => ( group.name ? (
				<optgroup key={ group.name } label={ group.name }>
					{ group.options.map( ( option ) => <option key={ option.key } value={ option.key }>{ option.name }</option> ) }
				</optgroup>
			) : group.options.map( ( option ) => <option key={ option.key } value={ option.key }>{ option.name }</option> ) ) ) }
		</select>
	);
}

/**
 * A search field with a list of the options in groups under it (a combobox): typing filters, the
 * arrow keys move, Enter or a click adds, Escape closes. After adding, the field is empty and the
 * list stays open for the next one.
 *
 * @param {object} props { id, spec, items, onAdd( key ) }.
 * @return {JSX.Element} Control.
 */
function SearchAdd( { id, spec, items, onAdd } ) {
	const [ open, setOpen ] = useState( false );
	const [ search, setSearch ] = useState( '' );
	const [ active, setActive ] = useState( 0 );
	const listId = useId();
	const box = useRef( null );
	const groups = addableOptions( items, spec, search );
	const flat = groups.flatMap( ( group ) => group.options );
	const at = Math.min( active, flat.length - 1 );

	useEffect( () => {
		if ( ! open ) {
			return undefined;
		}
		const close = ( event ) => {
			if ( box.current && ! box.current.contains( event.target ) ) {
				setOpen( false );
			}
		};
		document.addEventListener( 'mousedown', close );
		return () => document.removeEventListener( 'mousedown', close );
	}, [ open ] );
	useEffect( () => {
		const option = open && box.current ? box.current.querySelector( '.wprm-te-ordered-option.is-active' ) : null;
		if ( option && option.scrollIntoView ) {
			option.scrollIntoView( { block: 'nearest' } );
		}
	}, [ at, open ] );

	const choose = ( key ) => {
		onAdd( key );
		setSearch( '' );
		setActive( 0 );
	};
	let index = -1;
	return (
		<div className="wprm-te-ordered-search" ref={ box }>
			<input
				id={ id }
				type="text"
				className="wprm-te-input wprm-te-ordered-add"
				role="combobox"
				aria-expanded={ open }
				aria-controls={ listId }
				aria-autocomplete="list"
				aria-activedescendant={ open && flat[ at ] ? `${ listId }-${ flat[ at ].key }` : undefined }
				aria-label={ t( 'Add a field' ) }
				placeholder={ t( 'Add a field…' ) }
				value={ search }
				onFocus={ () => setOpen( true ) }
				onClick={ () => setOpen( true ) }
				onChange={ ( event ) => {
					setSearch( event.target.value );
					setActive( 0 );
					setOpen( true );
				} }
				onKeyDown={ ( event ) => {
					if ( 'ArrowDown' === event.key || 'ArrowUp' === event.key ) {
						event.preventDefault();
						setOpen( true );
						setActive( Math.max( 0, Math.min( flat.length - 1, at + ( 'ArrowDown' === event.key ? 1 : -1 ) ) ) );
					} else if ( 'Enter' === event.key ) {
						event.preventDefault();
						if ( open && flat[ at ] ) {
							choose( flat[ at ].key );
						}
					} else if ( 'Escape' === event.key && open ) {
						event.preventDefault();
						event.stopPropagation();
						setOpen( false );
					}
				} }
			/>
			{ open && (
				<div className="wprm-te-ordered-options" id={ listId } role="listbox" aria-label={ t( 'Fields to add' ) }>
					{ ! flat.length && <p className="wprm-te-ordered-none">{ search ? t( 'No field matches.' ) : t( 'Everything is in the list.' ) }</p> }
					{ groups.map( ( group ) => (
						<div key={ group.name || 'other' } role="group" aria-label={ group.name || t( 'Other' ) }>
							{ group.name && <p className="wprm-te-ordered-group" aria-hidden="true">{ group.name }</p> }
							{ group.options.map( ( option ) => {
								index++;
								const on = index === at;
								const mine = index;
								return (
									<div
										key={ option.key }
										id={ `${ listId }-${ option.key }` }
										role="option"
										aria-selected={ on }
										className={ `wprm-te-ordered-option${ on ? ' is-active' : '' }` }
										onMouseEnter={ () => setActive( mine ) }
										onMouseDown={ ( event ) => event.preventDefault() }
										onClick={ () => choose( option.key ) }
									>
										{ option.name }
									</div>
								);
							} ) }
						</div>
					) ) }
				</div>
			) }
		</div>
	);
}
