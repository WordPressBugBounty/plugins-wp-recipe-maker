/**
 * "Copy style to…" and "Paste style from…" (round 6, note A1): the blocks that share a style
 * setting with the selected one, as rows like the outline's (icon, name, and a quieter line that
 * says which one it is). Pointing at a row marks its block on the card, without scrolling anything.
 *
 * Copy style to… (round 7) takes several blocks at once: the rows are a group of checkboxes. A
 * click, Space or Enter turns a row on or off; the arrow keys, Home and End move between rows.
 * Every block that is on is marked on the card; the card scrolls only for the row just turned on,
 * and only when that block is out of view. With more than three rows, "Select all", "Clear" and
 * (when blocks of the source's own kind sit among others) "Every <kind>" choose quickly. The button
 * says what will happen ("Copy style to 3 blocks").
 *
 * Paste style from… stays one choice: a radio group whose arrow keys move the choice; a click
 * selects, a double-click or Enter pastes at once.
 *
 * Cancel and Escape leave everything as it was and put focus back where it came from.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';

import { t, tn } from '../../i18n';
import { describeNode } from '../../schema/describe';
import { blockDetails } from '../../schema/identity';
import Icon from '../Icon';
import { bringIntoView, radioKeyDown } from './PlacePicker';
import { useEditor } from './context';

// More rows than this get "Select all" and "Clear".
const QUICK_FROM = 3;

/**
 * The list.
 *
 * @param {object} props { mode ('copy' or 'paste'), id (the selected block), targets (ids),
 *                       onApply( ids ) for copy, onApply( id ) for paste, onCancel }.
 * @return {JSX.Element} List.
 */
export default function StylePicker( { mode, id, targets, onApply, onCancel } ) {
	const editor = useEditor();
	const part = editor.doc.html;
	const many = 'copy' === mode;
	// Paste: the one selected block. Copy: the blocks turned on, in list order.
	// What was picked is read against the blocks that are there now: a block that an Undo took away
	// while the list is open no longer counts (review 17).
	const [ pickedOne, setSelected ] = useState( null );
	const [ picked, setChosen ] = useState( [] );
	const selected = targets.includes( pickedOne ) ? pickedOne : null;
	const chosen = picked.filter( ( key ) => targets.includes( key ) );
	const [ focusKey, setFocusKey ] = useState( targets[ 0 ] );
	const list = useRef( null );
	const own = describeNode( part, id );
	const details = useMemo( () => blockDetails( part, targets, [ id ] ), [ part, targets, id ] );

	const rowOf = ( key ) => ( list.current && key ? list.current.querySelector( `[data-block="${ key }"]` ) : null );

	// The first row has focus when the list opens; nothing is selected or marked yet.
	useEffect( () => {
		const first = list.current ? list.current.querySelector( '[role="radio"], [role="checkbox"]' ) : null;
		if ( first ) {
			first.focus( { preventScroll: true } );
		}
		return () => {
			editor.dispatch( { type: 'hover', id: null } );
			editor.mark( null );
		};
	}, [] );

	const focusRow = ( key ) => {
		setFocusKey( key );
		const row = rowOf( key );
		if ( row ) {
			bringIntoView( list.current, row, 'smooth' );
			if ( document.activeElement !== row ) {
				row.focus( { preventScroll: true } );
			}
		}
	};

	// Paste: one choice.
	const select = ( key ) => {
		setSelected( key );
		editor.mark( key );
		focusRow( key );
	};
	const confirm = ( key ) => {
		if ( key ) {
			onApply( key );
		}
	};

	// Copy: several. The card scrolls only for a block just turned on.
	const ordered = ( keys ) => targets.filter( ( key ) => keys.includes( key ) );
	const setMany = ( keys, scrollTo = null ) => {
		const next = ordered( keys );
		setChosen( next );
		editor.mark( next, scrollTo );
	};
	const toggle = ( key ) => {
		const on = ! chosen.includes( key );
		setMany( on ? [ ...chosen, key ] : chosen.filter( ( other ) => other !== key ), on ? key : null );
		focusRow( key );
	};
	const apply = () => {
		if ( chosen.length ) {
			onApply( chosen );
		}
	};

	const keyDown = ( event, key ) => {
		if ( 'Escape' === event.key ) {
			event.preventDefault();
			event.stopPropagation();
			onCancel();
			return;
		}
		if ( ! many ) {
			radioKeyDown( event, key, targets, select, confirm );
			return;
		}
		const at = targets.indexOf( key );
		const moves = { ArrowDown: at + 1, ArrowRight: at + 1, ArrowUp: at - 1, ArrowLeft: at - 1, Home: 0, End: targets.length - 1 };
		if ( event.key in moves ) {
			event.preventDefault();
			focusRow( targets[ Math.max( 0, Math.min( targets.length - 1, moves[ event.key ] ) ) ] );
		}
	};

	// "Every Meta Container": the blocks of the source's own kind, when other kinds are listed too.
	const sameKind = targets.filter( ( key ) => part.nodes[ key ] && part.nodes[ key ].name === part.nodes[ id ].name );
	const offerKind = many && sameKind.length > 1 && sameKind.length < targets.length;
	const kindChosen = sameKind.length === chosen.length && sameKind.every( ( key ) => chosen.includes( key ) );

	const tabStop = many ? ( targets.includes( focusKey ) ? focusKey : targets[ 0 ] ) : ( targets.includes( selected ) ? selected : targets[ 0 ] );
	const tag = t( 'Style from here' );
	let applyLabel = t( 'Paste style' );
	if ( many ) {
		applyLabel = chosen.length ? tn( chosen.length, 'Copy style to %count% block', 'Copy style to %count% blocks' ) : t( 'Copy style' );
	}
	const ready = many ? chosen.length > 0 : !! selected;
	return (
		<div className="wprm-te-copy-style" onKeyDown={ ( event ) => {
			if ( 'Escape' === event.key ) {
				event.preventDefault();
				event.stopPropagation();
				onCancel();
			}
		} }>
			<p className="wprm-te-copy-style-head">{ many ? t( 'Copy the style of %name% to:', { name: own.name } ) : t( 'Paste a style into %name% from:', { name: own.name } ) }</p>
			<p className="wprm-te-copy-style-help">{ many ? t( 'Choose the blocks that get this style, then copy.' ) : t( 'Click a block, then "Paste style". A double-click pastes at once.' ) }</p>
			{ many && targets.length > QUICK_FROM && (
				<div className="wprm-te-copy-style-quick" role="group" aria-label={ t( 'Choose quickly' ) }>
					<button type="button" className="button-link" disabled={ chosen.length === targets.length } onClick={ () => setMany( targets ) }>{ t( 'Select all' ) }</button>
					{ offerKind && <button type="button" className="button-link" disabled={ kindChosen } onClick={ () => setMany( sameKind ) }>{ t( 'Every %kind%', { kind: own.name } ) }</button> }
					<button type="button" className="button-link" disabled={ ! chosen.length } onClick={ () => setMany( [] ) }>{ t( 'Clear' ) }</button>
				</div>
			) }
			{ targets.length ? (
				<div
					className="wprm-te-pick-list"
					ref={ list }
					role={ many ? 'group' : 'radiogroup' }
					aria-label={ many ? t( 'Blocks to copy the style to' ) : t( 'Blocks to paste the style from' ) }
					onMouseLeave={ () => editor.dispatch( { type: 'hover', id: null } ) }
				>
					{ targets.map( ( other ) => {
						const info = describeNode( part, other );
						const on = many ? chosen.includes( other ) : other === selected;
						const detail = details[ other ];
						return (
							<button
								key={ other }
								type="button"
								role={ many ? 'checkbox' : 'radio' }
								aria-checked={ on }
								data-block={ other }
								className={ `wprm-te-place-now wprm-te-pick-row${ on ? ' is-selected' : '' }${ many ? ' is-check' : '' }` }
								tabIndex={ other === tabStop ? 0 : -1 }
								aria-label={ detail ? `${ info.name }, ${ detail }` : info.name }
								onClick={ () => ( many ? toggle( other ) : select( other ) ) }
								onDoubleClick={ many ? undefined : () => confirm( other ) }
								onFocus={ () => setFocusKey( other ) }
								onKeyDown={ ( event ) => keyDown( event, other ) }
								onMouseEnter={ () => editor.dispatch( { type: 'hover', id: other } ) }
							>
								{ many && <span className={ `wprm-te-pick-check${ on ? ' is-on' : '' }` } aria-hidden="true">{ on && <Icon name="check" size={ 12 } /> }</span> }
								<Icon name={ info.icon } size={ 14 } />
								<span className="wprm-te-pick-row-text">
									<span className="wprm-te-pick-row-name">{ info.name }</span>
									{ detail && <span className="wprm-te-pick-row-detail">{ detail }</span> }
								</span>
								{ ! many && on && <span className="wprm-te-place-now-tag">{ tag }</span> }
							</button>
						);
					} ) }
				</div>
			) : <p className="wprm-te-muted">{ t( 'No other block in this template shares a style setting with this one.' ) }</p> }
			<div className="wprm-te-copy-style-actions">
				<button
					type="button"
					className="button button-primary button-compact wprm-te-copy-style-apply"
					aria-disabled={ ready ? undefined : 'true' }
					data-wprm-te-tip={ ready ? undefined : ( many ? t( 'Choose a block first' ) : t( 'Click a block first' ) ) }
					onClick={ () => ( many ? apply() : confirm( selected ) ) }
				>
					{ applyLabel }
				</button>
				<button type="button" className="button button-compact" onClick={ onCancel }>{ t( 'Cancel' ) }</button>
			</div>
		</div>
	);
}
