/**
 * The outline: the template's blocks as a tree. Rows are buttons; arrow keys move between them,
 * Enter selects, Alt+Up/Down moves the block, Delete removes it (undo brings it back). Rows can
 * be dragged before, after or into another block: each has a grip (round 6), a line shows where it
 * lands between rows, and a container it goes into is tinted and says so. The selected row has "Move to…" and "Add after"
 * (both reached with Tab), which open the place picker and the Add window.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';

import { t } from '../../i18n';
import { blockChildren, canHoldChildren, contains, sharesLine, tryOperation } from '../../source';
import { containerSummary, describeNode, outlineChildren } from '../../schema/describe';
import { spotAfter } from '../../schema/spots';
import Icon from '../Icon';
import { EditBlockButton } from './CanvasToolbar';
import { useEditor } from './context';

/**
 * Rows of the tree in order, with depth.
 *
 * @param {object} part HTML part.
 * @return {Array} { id, depth }.
 */
function flatten( part ) {
	const rows = [];
	const visit = ( parent, depth ) => {
		for ( const id of outlineChildren( part, parent ) ) {
			rows.push( { id, depth } );
			if ( part.nodes[ id ].children ) {
				visit( id, depth + 1 );
			}
		}
	};
	visit( null, 0 );
	return rows;
}

// Blocks that never show recipe data: a spacer with nothing in it is working as meant, not
// "empty in this recipe".
const SHOWS_NO_DATA = [ 'wprm-spacer' ];

export default function Outline( { empty = {}, onFocusRow } ) {
	const editor = useEditor();
	const { doc, state } = editor;
	const part = doc.html;
	const [ search, setSearch ] = useState( '' );
	const [ drop, setDrop ] = useState( null );
	const dragged = useRef( null );
	// The row being dragged, faded while it is (round 6).
	const [ dragging, setDragging ] = useState( null );
	const list = useRef( null );

	const rows = useMemo( () => flatten( part ), [ part ] );
	// Containers say what they hold ("Container · Print, Pinterest, Add to Collection").
	const summaries = useMemo( () => Object.fromEntries( rows.map( ( row ) => [ row.id, containerSummary( part, row.id ) ] ) ), [ rows, part ] );
	const needle = search.trim().toLowerCase();
	const visible = useMemo( () => {
		if ( ! needle ) {
			return rows;
		}
		const keep = new Set();
		rows.forEach( ( row ) => {
			if ( describeNode( part, row.id ).name.toLowerCase().includes( needle ) ) {
				let current = row.id;
				while ( current ) {
					keep.add( current );
					current = part.nodes[ current ].parent;
				}
			}
		} );
		return rows.filter( ( row ) => keep.has( row.id ) );
	}, [ rows, needle, part ] );

	// The selected block's row is in view (a block just added or picked on the canvas).
	useEffect( () => {
		const row = state.selection && list.current ? list.current.querySelector( '.wprm-te-outline-row.is-selected' ) : null;
		if ( row && row.scrollIntoView ) {
			row.scrollIntoView( { block: 'nearest' } );
		}
	}, [ state.selection ] );

	const focusRow = ( index ) => {
		const buttons = list.current ? list.current.querySelectorAll( '.wprm-te-outline-row > button.wprm-te-outline-name' ) : [];
		if ( buttons[ index ] ) {
			buttons[ index ].focus();
		}
	};

	const move = ( id, direction ) => {
		const op = moveOperation( editor.doc, id, direction );
		if ( op ) {
			editor.apply( op, { label: t( 'Moved %name%', { name: describeNode( part, id ).name } ), select: id } );
		}
	};
	// Whether the selected block can go up or down (its buttons are off when not).
	const canMove = useMemo( () => ( state.selection ? { up: !! moveOperation( editor.doc, state.selection, -1 ), down: !! moveOperation( editor.doc, state.selection, 1 ) } : { up: false, down: false } ), [ editor.doc, state.selection ] );

	// Alt+Right: into the container just above it (at its end). Alt+Left: out of its container,
	// right after it.
	const nest = ( id, into ) => {
		const node = part.nodes[ id ];
		const name = describeNode( part, id ).name;
		if ( into ) {
			const siblings = outlineChildren( part, node.parent );
			const above = siblings[ siblings.indexOf( id ) - 1 ];
			if ( ! above || ! canHoldChildren( part.nodes[ above ] ) || part.nodes[ above ].codeOnly ) {
				editor.showToast( t( 'There is no container just above %name%.', { name } ) );
				return;
			}
			editor.apply( { type: 'moveBlock', id, parent: above, index: Infinity }, { label: t( 'Moved %name% into %container%', { name, container: describeNode( part, above ).name } ), select: id } );
			return;
		}
		if ( ! node.parent || ! part.nodes[ node.parent ] || part.nodes[ node.parent ].codeOnly ) {
			editor.showToast( t( '%name% is not in a container.', { name } ) );
			return;
		}
		const parent = part.nodes[ node.parent ];
		editor.apply( { type: 'moveBlock', id, parent: parent.parent ?? null, index: blockIndex( part, parent.parent ?? null, parent.id ) + 1 }, { label: t( 'Moved %name% out of %container%', { name, container: describeNode( part, parent.id ).name } ), select: id } );
	};

	const keyDown = ( event, index, id ) => {
		if ( event.altKey && ( 'ArrowUp' === event.key || 'ArrowDown' === event.key ) ) {
			event.preventDefault();
			move( id, 'ArrowUp' === event.key ? -1 : 1 );
			return;
		}
		if ( event.altKey && ( 'ArrowRight' === event.key || 'ArrowLeft' === event.key ) ) {
			event.preventDefault();
			nest( id, 'ArrowRight' === event.key );
			return;
		}
		switch ( event.key ) {
			case 'ArrowDown':
				event.preventDefault();
				focusRow( Math.min( index + 1, visible.length - 1 ) );
				break;
			case 'ArrowUp':
				event.preventDefault();
				focusRow( Math.max( index - 1, 0 ) );
				break;
			case 'Home':
				event.preventDefault();
				focusRow( 0 );
				break;
			case 'End':
				event.preventDefault();
				focusRow( visible.length - 1 );
				break;
			case 'Delete':
			case 'Backspace':
				event.preventDefault();
				editor.remove( id );
				focusRow( Math.max( 0, index - 1 ) );
				break;
		}
	};

	const dropOn = ( event, id ) => {
		event.preventDefault();
		const from = dragged.current;
		setDrop( null );
		setDragging( null );
		dragged.current = null;
		if ( ! from || ! drop || from === id || contains( part, from, id ) ) {
			return;
		}
		const target = part.nodes[ id ];
		let parent = target.parent;
		let index = blockIndex( part, parent, id ) + ( 'after' === drop.where ? 1 : 0 );
		if ( 'inside' === drop.where ) {
			parent = id;
			index = Infinity;
		}
		editor.apply( { type: 'moveBlock', id: from, parent, index }, { label: t( 'Moved %name%', { name: describeNode( part, from ).name } ), select: from } );
	};

	return (
		<div className="wprm-te-outline">
			<label className="wprm-te-search">
				<Icon name="search" />
				<span className="screen-reader-text">{ t( 'Find a block' ) }</span>
				<input type="search" placeholder={ t( 'Find a block' ) } value={ search } onChange={ ( event ) => setSearch( event.target.value ) } />
			</label>
			<p className="screen-reader-text" id="wprm-te-outline-help">{ t( 'Arrow keys move between blocks. Alt with the up or down arrow moves the block; Alt with the right arrow puts it in the container above it, Alt with the left arrow takes it out of its container. Delete removes it; undo brings it back.' ) }</p>
			<ul className="wprm-te-outline-list" ref={ list } role="list" aria-label={ t( 'Blocks of the template' ) } aria-describedby="wprm-te-outline-help">
				{ visible.map( ( row, index ) => {
					const info = describeNode( part, row.id );
					const node = part.nodes[ row.id ];
					const selected = row.id === state.selection;
					const dropping = drop && drop.id === row.id ? ` is-drop-${ drop.where }` : '';
					return (
						<li
							key={ row.id }
							className={ `wprm-te-outline-row${ selected ? ' is-selected' : '' }${ row.id === state.hover ? ' is-hover' : '' }${ dropping }${ dragging === row.id ? ' is-dragged' : '' }` }
							style={ { paddingLeft: 4 + row.depth * 16 } }
							data-depth={ row.depth }
							draggable={ ! info.codeOnly }
							onDragStart={ ( event ) => {
								dragged.current = row.id;
								setDragging( row.id );
								event.dataTransfer.effectAllowed = 'move';
								event.dataTransfer.setData( 'text/plain', info.name );
							} }
							onDragOver={ ( event ) => {
								if ( ! dragged.current ) {
									return;
								}
								// A block never goes into itself: no mark, and the browser shows it can't drop.
								if ( dragged.current === row.id || contains( part, dragged.current, row.id ) ) {
									if ( drop ) {
										setDrop( null );
									}
									return;
								}
								event.preventDefault();
								const box = event.currentTarget.getBoundingClientRect();
								const y = ( event.clientY - box.top ) / box.height;
								const where = canHoldChildren( node ) && ! node.codeOnly && y > 0.3 && y < 0.7 ? 'inside' : ( y < 0.5 ? 'before' : 'after' );
								if ( ! drop || drop.id !== row.id || drop.where !== where ) {
									setDrop( { id: row.id, where } );
								}
							} }
							onDragLeave={ () => setDrop( null ) }
							onDrop={ ( event ) => dropOn( event, row.id ) }
							onDragEnd={ () => {
								dragged.current = null;
								setDrop( null );
								setDragging( null );
							} }
							onMouseEnter={ () => editor.dispatch( { type: 'hover', id: row.id } ) }
							onMouseLeave={ () => editor.dispatch( { type: 'hover', id: null } ) }
						>
							<button
								type="button"
								className="wprm-te-outline-name"
								aria-current={ selected ? 'true' : undefined }
								tabIndex={ selected || ( ! state.selection && 0 === index ) ? 0 : -1 }
								onClick={ () => editor.select( row.id, { from: 'outline' } ) }
								onFocus={ () => {
									editor.dispatch( { type: 'hover', id: row.id } );
									if ( onFocusRow ) {
										onFocusRow( row.id );
									}
								} }
								onKeyDown={ ( event ) => keyDown( event, index, row.id ) }
							>
								{ info.codeOnly
									? <span className="wprm-te-outline-grip is-none" aria-hidden="true" />
									: <span className="wprm-te-outline-grip" aria-hidden="true" data-wprm-te-tip={ t( 'Drag to move' ) }><Icon name="grip" size={ 14 } /></span> }
								<Icon name={ info.codeOnly ? 'lock' : info.icon } size={ 14 } />
								<span className="wprm-te-outline-label">{ info.name || t( '(empty)' ) }</span>
								{ summaries[ row.id ] && <span className="wprm-te-outline-summary"><span aria-hidden="true"> · </span><span className="screen-reader-text">{ t( 'with' ) } </span>{ summaries[ row.id ] }</span> }
								{ info.codeOnly && <span className="wprm-te-outline-hint">{ t( 'code' ) }</span> }
								{ ! info.codeOnly && empty[ row.id ] && ! SHOWS_NO_DATA.includes( info.shortcode ) && <span className="wprm-te-outline-hint">{ t( 'empty in this recipe' ) }</span> }
							</button>
							{ drop && drop.id === row.id && 'inside' === drop.where && <span className="wprm-te-outline-drop-tag" aria-hidden="true">{ t( 'Into %name%', { name: info.name } ) }</span> }
							{ selected && ! info.codeOnly && (
								<span className="wprm-te-outline-moves">
									<EditBlockButton outline />
									<button type="button" className="wprm-te-icon-button" tabIndex={ -1 } disabled={ ! canMove.up } onClick={ () => move( row.id, -1 ) } aria-label={ t( 'Move up' ) } data-wprm-te-tip={ t( 'Move up' ) }><Icon name="up" size={ 14 } /></button>
									<button type="button" className="wprm-te-icon-button" tabIndex={ -1 } disabled={ ! canMove.down } onClick={ () => move( row.id, 1 ) } aria-label={ t( 'Move down' ) } data-wprm-te-tip={ t( 'Move down' ) }><Icon name="down" size={ 14 } /></button>
									<button type="button" className="wprm-te-icon-button" aria-haspopup="dialog" onClick={ () => editor.openMove( row.id ) } aria-label={ t( 'Move %name% to…', { name: info.name } ) } data-wprm-te-tip={ t( 'Move to another place' ) }><Icon name="move" size={ 14 } /></button>
									{ spotAfter( part, row.id ) && <button type="button" className="wprm-te-icon-button" aria-haspopup="dialog" onClick={ () => editor.openAdd( { spotKey: spotAfter( part, row.id ).key } ) } aria-label={ t( 'Add a block after %name%', { name: info.name } ) } data-wprm-te-tip={ t( 'Add a block after this one' ) }><Icon name="plus" size={ 14 } /></button> }
								</span>
							) }
						</li>
					);
				} ) }
			</ul>
			{ ! visible.length && <p className="wprm-te-empty">{ needle ? t( 'No block matches.' ) : t( 'This template is empty. Add a block with "Add block" above.' ) }</p> }
		</div>
	);
}

/**
 * The operation that moves a block one place up or down among its siblings, or null when that
 * is not possible: it is the first or last, it is written in a way only the code can change, or
 * the move would change nothing. The move buttons are off exactly when this is null.
 *
 * @param {object} doc Document.
 * @param {string} id Block id.
 * @param {number} direction -1 up, 1 down.
 * @return {object|null} moveBlock operation.
 */
export function moveOperation( doc, id, direction ) {
	const part = doc.html;
	const node = id ? part.nodes[ id ] : null;
	if ( ! node || describeNode( part, id ).codeOnly ) {
		return null;
	}
	const siblings = outlineChildren( part, node.parent );
	const all = blockChildren( part, node.parent ?? null );
	let at = siblings.indexOf( id ) + direction;
	// Text on the same line between two blocks stays where it is and the blocks change places
	// around it (reorderAroundText), so a move steps over it, as Move to… does.
	const inline = ( other ) => {
		const from = all.indexOf( id );
		const to = all.indexOf( other );
		return sharesLine( part, all, Math.min( from, to ), Math.max( from, to ) );
	};
	while ( 'text' !== node.kind && siblings[ at ] && 'text' === part.nodes[ siblings[ at ] ].kind && inline( siblings[ at ] ) ) {
		at += direction;
	}
	const target = siblings[ at ];
	if ( ! target ) {
		return null;
	}
	// moveBlock counts places without the block itself: the target's own index among all children
	// is the place before it when it is above, and the place after it when it is below.
	const op = { type: 'moveBlock', id, parent: node.parent, index: blockIndex( part, node.parent, target ) };
	try {
		const result = tryOperation( doc, op );
		return result.ok && result.doc.html.source !== part.source ? op : null;
	} catch ( error ) {
		return null;
	}
}

/**
 * Index of a block among all block children of its parent (as moveBlock and insertBlock count).
 *
 * @param {object} part HTML part.
 * @param {string|null} parent Parent id.
 * @param {string} id Child id.
 * @return {number} Index.
 */
export function blockIndex( part, parent, id ) {
	const ids = null === parent ? part.roots : ( part.nodes[ parent ].children || [] );
	const blocks = ids.filter( ( child ) => {
		const node = part.nodes[ child ];
		return 'text' !== node.kind || '' !== part.source.slice( node.start, node.end ).trim();
	} );
	return blocks.indexOf( id );
}
