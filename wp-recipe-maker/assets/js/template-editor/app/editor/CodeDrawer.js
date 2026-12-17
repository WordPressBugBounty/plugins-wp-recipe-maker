/**
 * The code drawer under the canvas: the template's HTML and CSS exactly as written. Typing changes
 * the document through the same undo history as the canvas; the selected block is followed in
 * both editors, and moving the cursor in the HTML selects the block on the canvas.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { html as htmlLanguage } from '@codemirror/lang-html';
import { css as cssLanguage } from '@codemirror/lang-css';
import { EditorView, Decoration } from '@codemirror/view';
import { StateEffect, StateField } from '@codemirror/state';

import { nodesAt, isBlock } from '../../source';
import { t } from '../../i18n';
import { describeNode } from '../../schema/describe';
import Icon from '../Icon';
import { useEditor } from './context';

const HEIGHT_KEY = 'wprm-te-code-height';

// The range of the followed block, marked in the code.
const setFollow = StateEffect.define();
const followMark = Decoration.mark( { class: 'wprm-te-code-follow' } );
const followField = StateField.define( {
	create: () => Decoration.none,
	update( value, transaction ) {
		let next = value.map( transaction.changes );
		for ( const effect of transaction.effects ) {
			if ( effect.is( setFollow ) ) {
				const { from, to } = effect.value || {};
				next = effect.value && to > from ? Decoration.set( [ followMark.range( from, Math.min( to, transaction.state.doc.length ) ) ] ) : Decoration.none;
			}
		}
		return next;
	},
	provide: ( field ) => EditorView.decorations.from( field ),
} );

/**
 * Where the CSS for a block is: the first rule whose selector names one of its classes.
 *
 * @param {string} css CSS source.
 * @param {object} node HTML node.
 * @return {object|null} { from, to }.
 */
export function cssRangeFor( css, node ) {
	const names = [];
	if ( 'shortcode' === node.kind ) {
		names.push( node.name );
	}
	( node.classes || [] ).forEach( ( entry ) => {
		if ( ! /^wprm-(layout|column|align|padding|max|min)/.test( entry.name ) ) {
			names.unshift( entry.name );
		}
	} );
	for ( const name of names ) {
		const pattern = new RegExp( `\\.${ name.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' ) }(?![\\w-])[^{}]*\\{`, 'g' );
		const match = pattern.exec( css );
		if ( match ) {
			const close = css.indexOf( '}', match.index );
			const lineStart = css.lastIndexOf( '\n', match.index ) + 1;
			return { from: lineStart, to: close >= 0 ? close + 1 : match.index + match[ 0 ].length };
		}
	}
	return null;
}

/**
 * Line number of an offset.
 *
 * @param {string} text Text.
 * @param {number} offset Offset.
 * @return {number} Line, from 1.
 */
const lineOf = ( text, offset ) => text.slice( 0, offset ).split( '\n' ).length;

/**
 * The drawer.
 *
 * @param {object} props { mode: html|css|both, onMode, onClose, target }.
 * @return {JSX.Element} Drawer.
 */
export default function CodeDrawer( { mode, onMode, onClose, target } ) {
	const editor = useEditor();
	const { doc, state } = editor;
	const htmlView = useRef( null );
	const cssView = useRef( null );
	// The code editors are made after the drawer opens: the selected block is followed once they are.
	const [ views, setViews ] = useState( 0 );
	// "Edit in code" asked for this block: selected and scrolled to once, then the code has focus.
	const handledTarget = useRef( null );
	const [ height, setHeight ] = useState( () => {
		const stored = parseInt( window.localStorage ? window.localStorage.getItem( HEIGHT_KEY ) : '', 10 );
		return stored >= 160 ? stored : 300;
	} );
	const htmlSource = doc.html.source;
	const cssSource = doc.css.source;
	const selection = state.selection && doc.html.nodes[ state.selection ] ? state.selection : null;
	const node = selection ? doc.html.nodes[ selection ] : null;
	const info = node ? describeNode( doc.html, selection ) : null;

	const htmlExtensions = useMemo( () => [ htmlLanguage(), followField, EditorView.lineWrapping, EditorView.contentAttributes.of( { 'aria-label': t( 'Template HTML' ) } ) ], [] );
	const cssExtensions = useMemo( () => [ cssLanguage(), followField, EditorView.lineWrapping, EditorView.contentAttributes.of( { 'aria-label': t( 'Template CSS' ) } ) ], [] );
	const setup = { history: false, historyKeymap: false, foldGutter: false, highlightActiveLine: false };

	// Follow the selected block (or the block "Open the code at this spot" asked for).
	const followId = target && target.id && doc.html.nodes[ target.id ] ? target.id : selection;
	useEffect( () => {
		const follow = ( view, range, scroll ) => {
			if ( ! view ) {
				return;
			}
			view.dispatch( {
				effects: [ setFollow.of( range ), ...( range && scroll ? [ EditorView.scrollIntoView( range.from, { y: 'center' } ) ] : [] ) ],
			} );
		};
		const followed = followId ? doc.html.nodes[ followId ] : null;
		const htmlRange = followed ? { from: followed.start, to: followed.end } : null;
		const cssRange = followed ? cssRangeFor( cssSource, followed ) : null;
		// "Edit in code": select the block's code, scroll to it and put the cursor there.
		const asked = target && target.at && target.at !== handledTarget.current && followed;
		const view = htmlView.current;
		if ( asked && view ) {
			handledTarget.current = target.at;
			view.dispatch( {
				selection: { anchor: htmlRange.from, head: Math.min( htmlRange.to, view.state.doc.length ) },
				effects: [ setFollow.of( htmlRange ), EditorView.scrollIntoView( htmlRange.from, { y: 'center' } ) ],
			} );
			view.focus();
			follow( cssView.current, cssRange, true );
			return;
		}
		// Do not move the code someone is typing in.
		const typingIn = ( editorView ) => editorView && editorView.hasFocus;
		follow( htmlView.current, htmlRange, ! typingIn( htmlView.current ) );
		follow( cssView.current, cssRange, ! typingIn( cssView.current ) );
	}, [ followId, target && target.at, mode, htmlSource, cssSource, views ] );

	// The cursor in the HTML selects the block it is in.
	const htmlUpdate = ( update ) => {
		if ( ! update.view.hasFocus || ! update.selectionSet ) {
			return;
		}
		const userMove = update.transactions.some( ( transaction ) => transaction.isUserEvent( 'select' ) );
		if ( ! userMove ) {
			return;
		}
		const part = doc.html;
		const path = nodesAt( part, update.state.selection.main.head ).filter( ( id ) => {
			const candidate = part.nodes[ id ];
			return candidate && 'text' !== candidate.kind && 'comment' !== candidate.kind && isBlock( part, candidate );
		} );
		const id = path.length ? path[ path.length - 1 ] : null;
		if ( id && id !== state.selection ) {
			editor.select( id, { from: 'code' } );
		}
	};

	const changeHtml = ( value ) => {
		if ( value !== doc.html.source ) {
			editor.apply( { type: 'setHtml', text: value }, { label: t( 'Edited the HTML' ), mergeKey: 'code:html' } );
		}
	};
	const changeCss = ( value ) => {
		if ( value !== doc.css.source ) {
			editor.apply( { type: 'setCss', text: value }, { label: t( 'Edited the CSS' ), mergeKey: 'code:css' } );
		}
	};

	// Drag or use the arrow keys on the handle to change the height.
	const resize = ( next ) => {
		const clamped = Math.max( 160, Math.min( window.innerHeight - 220, next ) );
		setHeight( clamped );
		try {
			window.localStorage.setItem( HEIGHT_KEY, String( clamped ) );
		} catch ( e ) {
			// Height is not kept.
		}
	};
	const startDrag = ( event ) => {
		event.preventDefault();
		const startY = event.clientY;
		const startHeight = height;
		const move = ( moveEvent ) => resize( startHeight + ( startY - moveEvent.clientY ) );
		const up = () => {
			window.removeEventListener( 'mousemove', move );
			window.removeEventListener( 'mouseup', up );
		};
		window.addEventListener( 'mousemove', move );
		window.addEventListener( 'mouseup', up );
	};

	// Panes that are not shown have no editor.
	if ( 'css' === mode ) {
		htmlView.current = null;
	}
	if ( 'html' === mode ) {
		cssView.current = null;
	}

	const followText = node ? t( 'Following the selected block: %name%, line %line%', { name: info.name, line: lineOf( htmlSource, node.start ) } ) : t( 'Select a block to find it in the code.' );
	const modes = [
		{ id: 'both', label: t( 'Side by side' ) },
		{ id: 'html', label: t( 'HTML' ) },
		{ id: 'css', label: t( 'CSS' ) },
	];

	return (
		<section className="wprm-te-code" style={ { height } } aria-label={ t( 'Code' ) }>
			<div
				className="wprm-te-code-handle"
				role="separator"
				aria-orientation="horizontal"
				aria-label={ t( 'Height of the code' ) }
				aria-valuenow={ height }
				aria-valuemin={ 160 }
				tabIndex={ 0 }
				onMouseDown={ startDrag }
				onKeyDown={ ( event ) => {
					if ( 'ArrowUp' === event.key ) {
						event.preventDefault();
						resize( height + 40 );
					} else if ( 'ArrowDown' === event.key ) {
						event.preventDefault();
						resize( height - 40 );
					}
				} }
			/>
			<div className="wprm-te-code-bar">
				<strong>{ t( 'Code' ) }</strong>
				<div className="wprm-te-segmented" role="group" aria-label={ t( 'Show' ) }>
					{ modes.map( ( entry ) => (
						<button key={ entry.id } type="button" aria-pressed={ entry.id === mode } className={ entry.id === mode ? 'is-on' : '' } onClick={ () => onMode( entry.id ) }>{ entry.label }</button>
					) ) }
				</div>
				<span className="wprm-te-code-follow-text">{ followText }</span>
				<button type="button" className="wprm-te-icon-button" onClick={ onClose } aria-label={ t( 'Close the code' ) } data-wprm-te-tip={ t( 'Close the code' ) }><Icon name="close" /></button>
			</div>
			<div className={ `wprm-te-code-panes is-${ mode }` }>
				{ 'css' !== mode && (
					<div className="wprm-te-code-pane">
						<h3>{ t( 'HTML and shortcodes' ) }</h3>
						<CodeMirror
							value={ htmlSource }
							basicSetup={ setup }
							extensions={ htmlExtensions }
							onChange={ changeHtml }
							onUpdate={ htmlUpdate }
							onCreateEditor={ ( view ) => {
								htmlView.current = view;
								setViews( ( count ) => count + 1 );
							} }
							height="100%"
						/>
					</div>
				) }
				{ 'html' !== mode && (
					<div className="wprm-te-code-pane">
						<h3>{ t( 'CSS' ) }</h3>
						<CodeMirror
							value={ cssSource }
							basicSetup={ setup }
							extensions={ cssExtensions }
							onChange={ changeCss }
							onCreateEditor={ ( view ) => {
								cssView.current = view;
								setViews( ( count ) => count + 1 );
							} }
							height="100%"
						/>
					</div>
				) }
			</div>
		</section>
	);
}
