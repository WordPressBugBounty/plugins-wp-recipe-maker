/**
 * The full-screen editor (mockups d2c and d3a): top bar, the outline on the left, the canvas in the
 * middle, the inspector or another panel on the right, and the code drawer below. Blocks are added
 * from the Add window (AddWindow.js) and moved anywhere with "Move to…" (MoveWindow below).
 */
import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';

import Api from '../../api';
import { t } from '../../i18n';
import { blockChildren, canHoldChildren, encodeAttributeValue, serialize } from '../../source';
import { contentFrom, contentPayload, initialState, reducer, signature, unsaved } from '../../state/editor';
import { sameContent, stepLabels } from '../../state/history';
import useDraftSync, { newSession } from '../../state/useDraftSync';
import { describeNode, outlineChildren } from '../../schema/describe';
import { blockText, singleBlock } from '../../schema/catalog';
import { neighbourStyle } from '../../schema/properties';
import { describeSpot, findSpot, moveToSpot, spotAfter, spotList } from '../../schema/spots';
import { chooseExample, exampleRecipes, exampleType, summarizePlaces, undoneMessage } from '../../schema/places';
import Canvas from '../canvas/Canvas';
import { markRect } from '../canvas/marks';
import { tryTip } from '../canvas/trying';
import Icon from '../Icon';
import Dialog from '../Dialog';
import useLatest from '../latest';
import EditorContext from './context';
import AddWindow from './AddWindow';
import PlacePicker, { STAY } from './PlacePicker';
import AiPanel from './AiPanel';
import CodeDrawer from './CodeDrawer';
import Outline, { blockIndex, moveOperation } from './Outline';
import HistoryPanel from './HistoryPanel';
import ChecksPanel, { canvasChecks } from './ChecksPanel';
import Inspector from './Inspector';
import PrintView from './PrintView';
import SiteStylesPanel from './SiteStylesPanel';
import TopBar, { downloadWork } from './TopBar';
import CanvasToolbar, { EditBlockButton, FoldButton } from './CanvasToolbar';
import useWidth from './useWidth';
import ConflictDialog from '../dialogs/ConflictDialog';
import ReviewDialog from '../dialogs/ReviewDialog';
import { readTheme } from './theme';
import { groupOf, useDesktopWidth } from '../home/common';

const session = newSession();

// What was just published, shown by the editor that opens next (the same template reopened, or
// the new one an own version or separate copy made).
let publishedNotice = null;
const leavePublishedNotice = ( notice ) => {
	publishedNotice = notice;
};
// "Customize first" in the gallery: the editor that opens next adds the place to "Used for".
let pendingUse = null;
export const planUseFor = ( slug, place ) => {
	pendingUse = { slug, place, at: Date.now() };
};

let pendingToast = null;
const leaveToast = ( toast ) => {
	pendingToast = toast;
};
// Kept for a few seconds: the editor can mount more than once while the overview reloads.
const takeToast = () => ( pendingToast && Date.now() - pendingToast.at < 5000 ? pendingToast : null );
const takePublishedNotice = ( slug ) => ( publishedNotice && publishedNotice.slug === slug && Date.now() - publishedNotice.at < 10000 ? publishedNotice : null );

// Below this window width both side panels start folded away, so the canvas keeps its room.
const NARROW = 1100;

/**
 * The side panels (the outline on the left, properties and the other panels on the right),
 * each folded away or not. Remembered for this person; in a narrow window they start folded and
 * opening one there is not remembered.
 *
 * @return {object} { folded: { left, right }, toggle( side ), open( side ) }.
 */
function usePanels() {
	const stored = ( window.wprm_admin_template && window.wprm_admin_template.panels ) || {};
	const [ saved, setSaved ] = useState( { left: !! stored.left, right: !! stored.right } );
	const [ narrow, setNarrow ] = useState( () => window.innerWidth < NARROW );
	const [ openedNarrow, setOpenedNarrow ] = useState( { left: false, right: false } );
	useEffect( () => {
		const resize = () => setNarrow( window.innerWidth < NARROW );
		window.addEventListener( 'resize', resize );
		return () => window.removeEventListener( 'resize', resize );
	}, [] );
	useEffect( () => {
		setOpenedNarrow( { left: false, right: false } );
	}, [ narrow ] );
	const folded = narrow ? { left: ! openedNarrow.left, right: ! openedNarrow.right } : saved;
	const set = ( side, fold ) => {
		if ( narrow ) {
			setOpenedNarrow( { ...openedNarrow, [ side ]: ! fold } );
			return;
		}
		const next = { ...saved, [ side ]: fold };
		setSaved( next );
		if ( window.wprm_admin_template ) {
			window.wprm_admin_template.panels = next;
		}
		Api.savePanels( next );
	};
	return {
		folded,
		toggle: ( side ) => set( side, ! folded[ side ] ),
		open: ( side ) => folded[ side ] && set( side, false ),
	};
}

/**
 * Loads the template, then shows the editor.
 *
 * @param {object} props { slug, panel, overview, navigate, onOverviewChanged }.
 * @return {JSX.Element} Editor.
 */
export default function EditorScreen( props ) {
	const [ loaded, setLoaded ] = useState( null ); // { data, slug, version }
	const [ error, setError ] = useState( null );
	const [ version, setVersion ] = useState( 0 );
	// Only what was loaded for this address and this reopening: right after a reopen the answer
	// of the opening before it is still here, and an editor started from it would see the draft
	// that was just published and take the "Published" notice down with it.
	const opened = loaded && loaded.slug === props.slug && loaded.version === version ? loaded.data : null;

	useEffect( () => {
		let stopped = false;
		setLoaded( null );
		setError( null );
		Api.open( props.slug ).then( ( result ) => {
			if ( stopped ) {
				return;
			}
			if ( result.ok ) {
				setLoaded( { data: result.data, slug: props.slug, version } );
			} else {
				setError( result );
			}
		} );
		return () => {
			stopped = true;
		};
	}, [ props.slug, version ] );

	if ( error ) {
		return (
			<div className="wprm-te-app wprm-te-fullscreen wprm-te-message-screen">
				<p role="alert">{ 'wprm_template_missing' === error.code ? t( 'This template no longer exists.' ) : ( error.message || t( 'The template could not be opened.' ) ) }</p>
				<button type="button" className="button button-primary" onClick={ () => props.navigate( { name: 'home' } ) }>{ t( 'Back to the Template Editor' ) }</button>
			</div>
		);
	}
	if ( ! opened ) {
		return <div className="wprm-te-app wprm-te-fullscreen wprm-te-message-screen" role="status">{ t( 'Opening the template…' ) }</div>;
	}
	// A template this site's plan does not have: the same locked state as in the gallery.
	const listed = ( props.overview.templates || [] ).find( ( template ) => template.slug === opened.template.slug );
	if ( listed && false === listed.available ) {
		return (
			<div className="wprm-te-app wprm-te-fullscreen wprm-te-message-screen wprm-te-locked">
				<p role="alert">
					{ t( '%name% comes with WP Recipe Maker Premium, so it cannot be used or changed on this site.', { name: listed.name } ) }{ ' ' }
					<a href="https://bootstrapped.ventures/wp-recipe-maker/get-the-plugin/" target="_blank" rel="noopener noreferrer">{ t( 'See the plans' ) }</a>
				</p>
				<button type="button" className="button button-primary" onClick={ () => props.navigate( { name: 'templates', place: `${ opened.template.type || 'recipe' }:food` } ) }>{ t( 'Browse other templates' ) }</button>
				<button type="button" className="button" onClick={ () => props.navigate( { name: 'home' } ) }>{ t( 'Back to the Template Editor' ) }</button>
			</div>
		);
	}
	return <Editor key={ opened.template.localTemplateId + opened.template.slug + version } { ...props } opened={ opened } reopen={ () => setVersion( version + 1 ) } />;
}

/**
 * The editor for an opened template.
 *
 * @param {object} props Props.
 * @return {JSX.Element} Editor.
 */
function Editor( { opened, overview, panel, navigate, back, onOverviewChanged, reopen, setLeaveGuard } ) {
	const shortcodes = overview.shortcodes || null;
	const [ state, dispatch ] = useReducer( reducer, null, () => initialState( opened, shortcodes ) );
	const sync = useDraftSync( state, dispatch, session );
	const stateRef = useRef( state );
	stateRef.current = state;
	const content = state.history.present;
	const doc = content.doc;

	// The Add window: { spotKey, guessed, group, feature }, or null when it is closed. The editor's
	// addresses for adding (…/add, …/features) open it.
	const [ adding, setAdding ] = useState( () => ( 'add' === panel || 'features' === panel ? { spotKey: null, guessed: true, group: 'features' === panel ? 'features' : null, feature: null } : null ) );
	// "Move to…": the id of the block being moved, or null.
	const [ moving, setMoving ] = useState( null );
	const [ right, setRight ] = useState( [ 'history', 'ai', 'site-styles', 'checks' ].includes( panel ) ? panel : 'inspector' );
	const rightRef = useRef( right );
	rightRef.current = right;
	const [ inspectorTab, setInspectorTab ] = useState( 'template' === panel ? 'template' : 'block' );
	const [ code, setCode ] = useState( 'code-html' === panel ? 'html' : ( 'code-css' === panel ? 'css' : null ) );
	const [ codeTarget, setCodeTarget ] = useState( null );
	const [ view, setView ] = useState( { mode: 'desktop', width: null } );
	// The width the recipe card has on the canvas now (its column, inside the padding).
	const [ cardRoom, setCardRoom ] = useState( null );
	const stage = useRef( null );
	const stageWidth = useWidth( stage );
	const [ desktopWidth, onDesktopCardRoom ] = useDesktopWidth( stageWidth > 0 ? Math.floor( stageWidth - 48 ) : null );
	const [ allRecipes, setRecipes ] = useState( overview.recipes || { chosen: 'demo', names: {} } );
	const [ theme, setTheme ] = useState( {} );
	const [ empty, setEmpty ] = useState( {} );
	const [ toast, setToast ] = useState( takeToast );
	const [ dialog, setDialog ] = useState( null );
	const folding = usePanels();
	const [ preview, setPreview ] = useState( null ); // { kind: version|proposal|published, content, label }
	const [ rendered, setRendered ] = useState( null ); // { win, marks } of the canvas's last render, for the checks.
	const [ panelChecks, setPanelChecks ] = useState( 0 );
	const [ reviewing, setReviewing ] = useState( false );
	const [ published, setPublished ] = useState( () => takePublishedNotice( opened.template.slug ) );
	// Leaving, the review or the real-post check waits for the draft to be saved; when that fails
	// the editor stays open and says so: { what: leave|review|realPost, then, target }.
	const [ blocked, setBlocked ] = useState( null );
	const canvasUrl = opened.canvasUrl;
	const place = [ 'snippet', 'roundup', 'favorites' ].includes( opened.template.type ) ? opened.template.type : 'recipe';
	// The example recipe is of the recipe type of the places this template is used for: a how-to
	// card shows a how-to, and a recipe chosen for one type is not used for another.
	const recipeType = exampleType( overview.places, opened.template.slug, content.places );
	const recipes = useMemo( () => exampleRecipes( allRecipes, recipeType ), [ allRecipes, recipeType ] );

	const apply = useCallback( ( op, options = {} ) => dispatch( { type: 'operation', op, ...options } ), [] );
	const change = useCallback( ( changed, options = {} ) => dispatch( { type: 'change', content: changed, ...options } ), [] );
	const select = useCallback( ( id, meta = {} ) => {
		dispatch( { type: 'select', id } );
		// The code follows the selection again.
		setCodeTarget( null );
		// Ask AI stays open: a selected block is what the next question is about.
		if ( id && 'ai' !== rightRef.current ) {
			setInspectorTab( 'block' );
			setRight( 'inspector' );
		}
		if ( [ 'canvas', 'keyboard' ].includes( meta.from ) && id ) {
			// Keep the outline row in view.
			setTimeout( () => {
				const row = document.querySelector( '.wprm-te-outline-row.is-selected' );
				if ( row && row.scrollIntoView ) {
					row.scrollIntoView( { block: 'nearest' } );
				}
			}, 0 );
		}
	}, [] );
	const hover = useCallback( ( id ) => dispatch( { type: 'hover', id } ), [] );
	// Blocks picked in a list of the panel (Copy style): marked on the card, which scrolls to the
	// one just picked once when it is out of view (round 6; several at once since round 7).
	const [ marked, setMarked ] = useState( { ids: [], scroll: null, at: 0 } );

	const showToast = ( message, kind = 'info' ) => {
		setToast( { message, kind, at: Date.now() } );
	};
	useEffect( () => {
		if ( ! toast ) {
			return undefined;
		}
		if ( toast.sticky ) {
			return undefined;
		}
		if ( toast.held ) {
			return undefined;
		}
		const timer = setTimeout( () => setToast( null ), toast.actions ? 12000 : ( 'error' === toast.kind ? 8000 : 4000 ) );
		return () => clearTimeout( timer );
	}, [ toast ] );
	// A message with an Undo is about the last change: any other change makes it old news. Compared
	// by content: React can apply a queued change again when another update comes in between (a
	// save), which gives the same content as a new object (round 6).
	useEffect( () => {
		if ( toast && toast.present && ! sameContent( toast.present, state.history.present ) ) {
			setToast( null );
		}
	}, [ state.history.present ] );

	const copyText = ( text, done ) => {
		const fail = () => setDialog( { kind: 'copy', text } );
		if ( navigator.clipboard && navigator.clipboard.writeText ) {
			navigator.clipboard.writeText( text ).then( () => showToast( done ), fail );
		} else {
			fail();
		}
	};

	// A container with blocks in it asks first: keep what is inside, or remove everything.
	const remove = ( id, choice = null ) => {
		const node = doc.html.nodes[ id ];
		if ( ! node ) {
			return;
		}
		const name = describeNode( doc.html, id ).name;
		const holds = canHoldChildren( node ) && blockChildren( doc.html, id ).length > 0;
		if ( holds && ! choice ) {
			setDialog( { kind: 'removeContainer', id, name } );
			return;
		}
		setDialog( null );
		if ( 'keep' === choice ) {
			apply( { type: 'unwrapBlock', id }, { label: t( 'Removed %name%, kept what was inside', { name } ), select: null } );
			showToast( t( '%name% removed; what was inside stays. Undo brings it back.', { name } ) );
			return;
		}
		apply( { type: 'removeBlock', id }, { label: holds ? t( 'Removed %name% and what was inside', { name } ) : t( 'Removed %name%', { name } ), select: null } );
		showToast( t( '%name% removed. Undo brings it back.', { name } ) );
	};

	const wrap = ( id ) => {
		const name = describeNode( doc.html, id ).name;
		apply( { type: 'wrapBlock', id }, { label: t( 'Put %name% in a container', { name } ), selectNew: true } );
	};

	// What happens right after a change is in (the message after adding or moving): run by the
	// effect below once the document has changed, dropped when the change was refused.
	const afterChange = useRef( null );
	useEffect( () => {
		const pending = afterChange.current;
		if ( pending && pending.from !== doc ) {
			afterChange.current = null;
			pending.run( stateRef.current );
		}
	}, [ doc ] );
	useEffect( () => {
		if ( state.notice && 'info' !== state.notice.kind ) {
			afterChange.current = null;
		}
	}, [ state.notice ] );

	/**
	 * Add a block from the Add window at a place, as one undo step, and select it.
	 *
	 * @param {object} spot Place (schema/spots.js).
	 * @param {object} item Catalog item (schema/catalog.js) whose action is block or html.
	 */
	const insertAt = ( spot, item ) => {
		const part = doc.html;
		const action = item.action;
		let text = 'block' === action.kind ? action.text || blockText( action.id ) : action.html;
		// A button-like block next to others of its kind takes their style.
		// The settings it is added with (its icon) stay, next to the style it takes.
		const single = singleBlock( text );
		const siblings = single ? outlineChildren( part, spot.parent ) : [];
		const before = siblings.filter( ( id ) => blockIndex( part, spot.parent, id ) < spot.index ).length;
		const styled = single ? neighbourStyle( part, siblings, before, single.name, undefined, ( overview.siteStyles && overview.siteStyles.roles ) || {} ) : null;
		if ( styled ) {
			// The values it takes, and the lists of the ones that follow a site style there.
			const taken = { ...styled.values, ...styled.follow };
			const own = single.attributes.filter( ( [ key ] ) => ! Object.prototype.hasOwnProperty.call( taken, key ) ).map( ( [ key, value ] ) => ` ${ key }="${ value }"` );
			text = `[${ single.name }${ own.join( '' ) }${ Object.entries( taken ).map( ( [ key, value ] ) => ` ${ key }="${ encodeAttributeValue( value ) }"` ).join( '' ) }]`;
		}
		const ops = [ { type: 'insertBlock', parent: spot.parent, index: spot.index, text } ];
		if ( action.css ) {
			ops.push( { type: 'appendCss', text: action.css.replace( /%template%/g, `.wprm-recipe-template-${ opened.template.slug }` ) } );
		}
		const where = describeSpot( part, spot ).text;
		const name = item.name;
		afterChange.current = {
			from: doc,
			run: ( latest ) => {
				const id = latest.selection;
				setToast( {
					kind: 'success',
					message: styled
						? t( '%name% added %place%. It takes the style of %other% next to it.', { name, place: where, other: describeNode( part, styled.from ).name } )
						: t( '%name% added %place%.', { name, place: where } ),
					at: Date.now(),
					present: latest.history.present,
					actions: [
						{ label: t( 'Undo' ), run: () => dispatch( { type: 'undo' } ) },
						...( id ? [ { label: t( 'Move to…' ), run: () => setMoving( id ) } ] : [] ),
					],
				} );
			},
		};
		apply( ops, { label: t( 'Added %name%', { name } ), selectNew: true } );
		setInspectorTab( 'block' );
		setRight( 'inspector' );
	};

	/**
	 * Move a block to a place of the list made while moving it, as one undo step.
	 *
	 * @param {string} id Block id.
	 * @param {string} key Spot key.
	 */
	const moveTo = ( id, key ) => {
		const part = doc.html;
		const spot = findSpot( part, key, { moving: id } );
		const op = moveToSpot( part, id, spot );
		setMoving( null );
		if ( ! op ) {
			return;
		}
		const name = describeNode( part, id ).name;
		const where = describeSpot( part, spot ).text;
		afterChange.current = {
			from: doc,
			run: ( latest ) => setToast( {
				kind: 'success',
				message: t( '%name% moved %place%.', { name, place: where } ),
				at: Date.now(),
				present: latest.history.present,
				actions: [ { label: t( 'Undo' ), run: () => dispatch( { type: 'undo' } ) } ],
			} ),
		};
		apply( op, { label: t( 'Moved %name%', { name } ), select: id } );
	};

	// Closing the Add window or Move to: focus goes back where it came from; when that is gone (the
	// plus on the canvas), to the selected block's row in the outline.
	const afterWindow = () => setTimeout( () => {
		if ( document.activeElement && document.activeElement !== document.body ) {
			return;
		}
		const row = document.querySelector( '.wprm-te-outline-row.is-selected .wprm-te-outline-name' );
		if ( row ) {
			row.focus();
		}
	}, 50 );

	const showCode = ( id ) => {
		setCodeTarget( { id, at: Date.now() } );
		setCode( 'css' === code || ! code ? 'both' : code );
	};

	const openPanel = ( which ) => {
		// A panel asked for from the top bar shows, also when the right column is folded away.
		if ( folding.folded.right ) {
			folding.open( 'right' );
			setRight( which );
			return;
		}
		setRight( right === which ? 'inspector' : which );
	};

	// Keyboard: undo and redo everywhere in the editor except in fields with their own undo.
	useEffect( () => {
		const keydown = ( event ) => {
			const mod = event.metaKey || event.ctrlKey;
			if ( ! mod ) {
				return;
			}
			const target = event.target;
			// The code editors have no undo of their own: they share the editor's.
			const inCode = target && target.closest && target.closest( '.wprm-te-code' );
			const field = target && ! inCode && ( 'INPUT' === target.tagName || 'TEXTAREA' === target.tagName || target.isContentEditable );
			const key = event.key.toLowerCase();
			if ( 'z' === key && ! field ) {
				event.preventDefault();
				dispatch( { type: event.shiftKey ? 'redo' : 'undo' } );
			} else if ( 'y' === key && ! field && event.ctrlKey ) {
				event.preventDefault();
				dispatch( { type: 'redo' } );
			}
		};
		window.addEventListener( 'keydown', keydown );
		return () => window.removeEventListener( 'keydown', keydown );
	}, [] );

	// "Customize first": the place it was chosen for goes into "Used for", as a pending change.
	useEffect( () => {
		if ( pendingUse && pendingUse.slug === opened.template.slug && Date.now() - pendingUse.at < 60000 ) {
			const { place: usePlace } = pendingUse;
			pendingUse = null;
			if ( ! ( opened.places || [] ).includes( usePlace ) ) {
				change( { places: { ...content.places, [ usePlace ]: '@template' } }, { label: t( 'Used for another place' ) } );
			}
		}
	}, [] );

	// The first real edit of a built-in template, without a draft yet: say once that the original
	// stays as it is. Choosing places alone is no edit of the template.
	const ownVersionSaid = useRef( !! state.draft || 'builtin' !== groupOf( opened.template ) );
	const firstSource = useRef( doc.html.source + '\n' + doc.css.source );
	useEffect( () => {
		if ( ownVersionSaid.current || doc.html.source + '\n' + doc.css.source === firstSource.current ) {
			return;
		}
		ownVersionSaid.current = true;
		const said = t( 'You are editing your own version of %name%. The original stays as it is.', { name: opened.template.name } );
		// A message about this change (with its Undo) keeps its buttons and says it too.
		setToast( ( shown ) => ( shown && shown.actions && sameContent( shown.present, state.history.present ) ? { ...shown, message: `${ shown.message } ${ said }` } : { message: said, kind: 'info', at: Date.now() } ) );
	}, [ doc ] );

	// The page title says which template is open.
	useEffect( () => {
		const before = document.title;
		document.title = t( '%name% · Template Editor', { name: content.name || opened.template.name } );
		return () => {
			document.title = before;
		};
	}, [ content.name ] );

	const latestRecipe = useLatest();
	const chooseRecipe = ( recipeId ) => {
		setRecipes( chooseExample( allRecipes, recipes.recipeType, recipeId ) );
		latestRecipe( Api.chooseRecipe( recipeId, recipes.recipeType ) ).then( ( result ) => {
			if ( result.ok ) {
				setRecipes( result.data );
			}
		} );
	};

	const onRendered = useCallback( ( win, marks ) => {
		setTheme( readTheme( win ) );
		// Blocks that show nothing with this recipe.
		const found = {};
		Object.entries( marks || {} ).forEach( ( [ id, mark ] ) => {
			if ( ! markRect( mark ) ) {
				found[ id ] = true;
			}
		} );
		setEmpty( found );
		setRendered( { win, marks } );
	}, [] );
	const quickChecks = useMemo( () => ( 'checks' === right ? [] : canvasChecks( rendered, doc ) ), [ rendered, right ] );
	const checksCount = 'checks' === right ? panelChecks : quickChecks.filter( ( check ) => 'warn' === check.status ).length;

	const labels = stepLabels( state.history );
	const selectedInfo = state.selection && doc.html.nodes[ state.selection ] ? describeNode( doc.html, state.selection ) : null;

	// Whether the selected block can move up or down: its buttons are off when not.
	const moves = useMemo( () => ( selectedInfo && ! selectedInfo.codeOnly ? { up: moveOperation( doc, state.selection, -1 ), down: moveOperation( doc, state.selection, 1 ) } : {} ), [ doc, state.selection ] );
	const afterSelected = useMemo( () => ( selectedInfo && ! selectedInfo.codeOnly ? spotAfter( doc.html, state.selection ) : null ), [ doc, state.selection ] );
	// Every place between blocks, for the plus on the canvas.
	const spots = useMemo( () => spotList( doc.html ), [ doc ] );
	const blockToolbar = selectedInfo && ! preview ? (
		<BlockToolbar
			name={ selectedInfo.name }
			codeOnly={ !! selectedInfo.codeOnly }
			onAddAfter={ afterSelected ? () => setAdding( { spotKey: afterSelected.key, guessed: false } ) : null }
			onMoveTo={ () => setMoving( state.selection ) }
			canUp={ !! moves.up }
			canDown={ !! moves.down }
			onUp={ () => moveSelected( -1 ) }
			onDown={ () => moveSelected( 1 ) }
			onDuplicate={ () => apply( { type: 'duplicateBlock', id: state.selection }, { label: t( 'Duplicated %name%', { name: selectedInfo.name } ) } ) }
			onCode={ () => showCode( state.selection ) }
			onRemove={ () => remove( state.selection ) }
			onWrap={ () => wrap( state.selection ) }
		/>
	) : null;

	function moveSelected( direction ) {
		const op = moveOperation( doc, state.selection, direction );
		if ( op ) {
			apply( op, { label: t( 'Moved %name%', { name: selectedInfo.name } ), select: state.selection } );
		}
	}

	// After publishing: the template may be a new one (an own version or a separate copy).
	const onPublished = ( data, info ) => {
		setReviewing( false );
		const live = ( info.places || [] ).filter( ( effect ) => '@template' === effect.after.template || data.template.slug === effect.after.template );
		const notice = { publication: data.publication, slug: data.template.slug, places: live, recipeType: live.length ? live[ 0 ].recipeType : 'food', at: Date.now() };
		onOverviewChanged();
		if ( data.template.slug !== opened.template.slug ) {
			leavePublishedNotice( notice );
			navigate( { name: 'editor', slug: data.template.slug }, { replace: true, force: true } );
		} else {
			leavePublishedNotice( notice );
			reopen();
		}
	};

	const onDiscarded = () => {
		setReviewing( false );
		leaveToast( { message: t( 'The draft is discarded. This is what readers see.' ), kind: 'info', at: Date.now() } );
		onOverviewChanged();
		reopen();
	};

	const viewRecipePost = ( notice ) => {
		Api.realPost( notice.slug, { place: 'recipe' === editor.place ? 'recipe' : editor.place, recipeType: notice.recipeType } ).then( ( result ) => {
			// The post's ordinary address, as readers open it: what was published is live there.
			if ( result.ok && result.data.permalink ) {
				window.open( result.data.permalink, '_blank', 'noopener' );
			} else {
				showToast( t( 'No published post shows this template yet.' ), 'error' );
			}
		} );
	};

	const undoPublication = ( notice ) => {
		Api.undo( notice.publication.id ).then( ( result ) => {
			if ( ! result.ok ) {
				setPublished( { ...notice, undoFailure: result } );
				return;
			}
			onOverviewChanged();
			const back = result.data.publication && result.data.publication.createdTemplate && ! result.data.keptTemplate ? result.data.publication.sourceSlug : notice.slug;
			// What was put back, and what happened to a copy the publication made: a notice in the
			// editor that opens next, which takes focus and stays until dismissed or a new change.
			const undone = undoneMessage( result.data, result.data.places || overview.places || [] );
			const next = { kind: 'undone', slug: back, message: undone.message, kept: undone.kept, at: Date.now() };
			leavePublishedNotice( next );
			setPublished( next );
			if ( back !== opened.template.slug ) {
				navigate( { name: 'editor', slug: back }, { replace: true, force: true } );
			} else {
				reopen();
			}
		} );
	};

	// A draft whose every change was taken back changes nothing: the same as what readers see.
	const hasChanges = signature( content ) !== state.published;
	// "Published" or "undone" is about the template as it is now: a new change, a new draft or a
	// restored version makes it old news.
	useEffect( () => {
		if ( hasChanges && published ) {
			leavePublishedNotice( null );
			setPublished( null );
		}
	}, [ hasChanges ] );

	/**
	 * Do something once everything is saved; when saving fails, stay and say so.
	 *
	 * @param {string} what leave, review or realPost.
	 * @param {Function} then What to do once saved.
	 * @return {Promise<boolean>} Whether it was saved.
	 */
	const whenSaved = ( what, then ) => sync.flush().then( ( ok ) => {
		if ( ok ) {
			setBlocked( null );
			then();
		} else {
			setBlocked( { what, then } );
		}
		return ok;
	} );

	// Every way out of the editor (Back, the browser's Back, another address) waits for the save.
	useEffect( () => {
		if ( ! setLeaveGuard ) {
			return undefined;
		}
		setLeaveGuard( ( target ) => whenSaved( 'leave', () => {} ).then( ( ok ) => {
			if ( ! ok ) {
				setBlocked( { what: 'leave', then: () => navigate( target, { force: true } ), target } );
			}
			return ok;
		} ) );
		return () => setLeaveGuard( null );
	}, [] );

	const editor = {
		state,
		openAdd: ( start = {} ) => setAdding( { spotKey: null, guessed: ! start.spotKey, ...start } ),
		openMove: ( id ) => setMoving( id ),
		cardWidth: null,
		dispatch,
		content,
		doc,
		overview,
		opened,
		apply,
		change,
		select,
		remove,
		wrap,
		showCode,
		copyText,
		openPanel,
		sync,
		siteStyles: overview.siteStyles,
		showToast,
		/**
		 * Apply a change and say what happened in a message with Undo, as adding and moving do.
		 *
		 * @param {Array|object} ops Operations.
		 * @param {object} options apply() options.
		 * @param {string} message The message.
		 */
		applyWithToast: ( ops, options, message ) => {
			afterChange.current = {
				from: doc,
				run: ( latest ) => setToast( {
					kind: 'success',
					message,
					at: Date.now(),
					present: latest.history.present,
					actions: [ { label: t( 'Undo' ), run: () => dispatch( { type: 'undo' } ) } ],
				} ),
			};
			apply( ops, options );
		},
		// mark( id ) marks one block and brings it into view; mark( [ ids ], id ) marks several and
		// brings only id into view (null: none).
		mark: ( ids, scrollTo ) => setMarked( ( previous ) => {
			const list = ( Array.isArray( ids ) ? ids : [ ids ] ).filter( Boolean );
			return { ids: list, scroll: undefined === scrollTo ? ( Array.isArray( ids ) ? null : ids || null ) : scrollTo, at: previous.at + 1 };
		} ),
		folding,
		// "What is this?" in the block settings: the feature's card in the Add window.
		explainFeature: ( id ) => setAdding( { spotKey: null, guessed: true, group: 'features', feature: id } ),
		navigate,
		recipes,
		place,
		setPreview,
		preview,
		session,
		onOverviewChanged,
		whenSaved,
		// The draft as the latest state has it (for callbacks that run after a save).
		latestDraft: () => stateRef.current.draft,
		showInspector: () => {
			folding.open( 'right' );
			setInspectorTab( 'block' );
			setRight( 'inspector' );
			// The pencil disappears when the panel opens. Keep keyboard focus in the editor.
			requestAnimationFrame( () => document.querySelector( '.wprm-te-inspector [role="tab"][aria-selected="true"]' )?.focus() );
		},
	};

	// The room for an asked width: the stage inside its padding. Wider is scaled down to fit.
	const room = stageWidth > 0 ? Math.floor( stageWidth - 48 ) : null;
	// Desktop draws the card exactly as wide as the theme's column; with less room the picture is
	// scaled down, not squeezed.
	const askedWidth = 'phone' === view.mode ? 375 : ( 'width' === view.mode && view.width ? view.width : null );
	const canvasWidth = 'desktop' === view.mode ? desktopWidth : askedWidth;
	// Drawn wider than the room: scaled down to fit, and the toolbar says how much.
	const scale = canvasWidth && room && canvasWidth > room && 'print' !== view.mode ? { scale: room / canvasWidth, width: canvasWidth } : null;
	// The place picker draws the card as wide as the canvas does on desktop.
	editor.cardWidth = desktopWidth || cardRoom || null;

	return (
		<EditorContext.Provider value={ editor }>
			<div className="wprm-te-app wprm-te-fullscreen wprm-te-editor">
				<TopBar
					labels={ labels }
					checksCount={ checksCount }
					code={ code }
					onCode={ () => setCode( code ? null : 'both' ) }
					right={ right }
					onPanel={ openPanel }
					onBack={ back.go }
					backLabel={ t( 'Back to %screen%', { screen: back.label } ) }
					onReview={ hasChanges ? () => whenSaved( 'review', () => setReviewing( true ) ) : null }
					reviewLabel={ hasChanges ? t( 'Review changes' ) : t( 'Published' ) }
					setDialog={ setDialog }
				/>
				<div className="wprm-te-workspace">
					{ ! folding.folded.left && (
					<div className="wprm-te-left" id="wprm-te-left">
						<div className="wprm-te-panel-head wprm-te-outline-head">
							<h2 className="wprm-te-outline-title"><Icon name="layers" /> { t( 'Outline' ) }</h2>
							<button type="button" className="button button-compact wprm-te-add-block" aria-haspopup="dialog" onClick={ () => setAdding( { spotKey: null, guessed: true } ) }>
								<Icon name="plus" size={ 14 } /> { t( 'Add block' ) }
							</button>
							<FoldButton folding={ folding } side="left" />
						</div>
						<div className="wprm-te-left-body">
							<Outline empty={ empty } />
						</div>
					</div>
					) }
					<div className="wprm-te-center">
						<CanvasToolbar view={ view } onView={ setView } recipes={ recipes } onRecipe={ chooseRecipe } folding={ folding } scale={ scale } inUse={ 'print' === view.mode ? 820 : ( askedWidth || cardRoom || ( stageWidth > 0 ? Math.round( stageWidth ) : null ) ) } />
						{ published && 'undone' === published.kind && <UndoneNotice notice={ published } onDismiss={ () => {
							leavePublishedNotice( null );
							setPublished( null );
						} } /> }
						{ published && 'undone' !== published.kind && <PublishedNotice notice={ published } onView={ () => viewRecipePost( published ) } onUndo={ () => undoPublication( published ) } onDismiss={ () => {
							leavePublishedNotice( null );
							setPublished( null );
						} } /> }
						{ state.baseChanged && ! published && (
							<div className="wprm-te-notice is-warning" role="status">
								<Icon name="warning" />
								<span>{ t( 'Someone published this template after you started this draft. The review shows what publishing yours would do.' ) }</span>
								<button type="button" className="button button-compact" onClick={ () => setReviewing( true ) }>{ t( 'Review changes' ) }</button>
							</div>
						) }
						{ preview && 'version' === preview.kind && (
							<div className="wprm-te-preview-banner" role="status">
								<span className="wprm-te-badge-draft">{ t( 'You are looking at the version of %when%', { when: preview.label } ) }</span>
								<span className="wprm-te-muted">{ t( 'Your draft is not changed.' ) }</span>
								<span className="wprm-te-push" />
								<button type="button" className="button button-compact" onClick={ preview.onRestore }>{ t( 'Restore this version' ) }</button>
								<button type="button" className="button button-compact" onClick={ () => setPreview( null ) }>{ t( 'Back to my draft' ) }</button>
							</div>
						) }
						{ preview && 'ai' === preview.kind && (
							<div className="wprm-te-preview-banner is-ai" role="status">
								<span className="wprm-te-badge-draft">{ 'after' === preview.side ? t( 'The AI\'s proposal: not saved anywhere yet' ) : t( 'Your draft, before the AI\'s change' ) }</span>
								<div className="wprm-te-segmented" role="group" aria-label={ t( 'Show on the canvas' ) }>
									<button type="button" aria-pressed={ 'before' === preview.side } className={ 'before' === preview.side ? 'is-on' : '' } onClick={ () => preview.onSide( 'before' ) }>{ t( 'Before' ) }</button>
									<button type="button" aria-pressed={ 'after' === preview.side } className={ 'after' === preview.side ? 'is-on' : '' } onClick={ () => preview.onSide( 'after' ) }>{ t( 'After' ) }</button>
								</div>
								<span className="wprm-te-muted">{ t( 'Keep or discard it in Ask AI.' ) }</span>
							</div>
						) }
						{ blocked && <SaveBlocked blocked={ blocked } conflict={ 'conflict' === state.save.status } onRetry={ () => whenSaved( blocked.what, blocked.then ) } onDownload={ () => downloadWork( editor ) } onLeave={ blocked.target ? () => navigate( blocked.target, { force: true } ) : null } onDismiss={ () => setBlocked( null ) } /> }
						{ state.notice && <EditorNotice notice={ state.notice } onCode={ showCode } onDismiss={ () => dispatch( { type: 'notice', notice: null } ) } /> }
						{ 'print' === view.mode && <PrintView recipeId={ recipes.chosen } /> }
						<div className={ `wprm-te-stage wprm-te-stage-${ view.mode }` } ref={ stage }>
							<Canvas
								slug={ opened.template.slug }
								canvasUrl={ canvasUrl }
								doc={ preview && preview.content ? preview.content.doc : doc }
								content={ preview && preview.content ? preview.content : content }
								siteStyles={ content.siteStyles }
								recipeId={ recipes.chosen }
								place={ place }
								width={ canvasWidth }
								fitTo={ 'print' === view.mode ? null : room }
								wide={ 'width' === view.mode }
								onCardRoom={ ( cardWidth, frameWidth ) => {
									setCardRoom( cardWidth );
									if ( 'desktop' === view.mode ) {
										onDesktopCardRoom( cardWidth, frameWidth );
									}
								} }
								editable={ ! preview }
								selection={ state.selection }
								hover={ state.hover }
								marked={ marked.ids.filter( ( id ) => doc.html.nodes[ id ] ) }
								markedScroll={ marked.scroll && doc.html.nodes[ marked.scroll ] ? { id: marked.scroll, at: marked.at } : null }
								spots={ preview ? null : spots }
								spotMode="add"
								onSpot={ ( key ) => setAdding( { spotKey: key, guessed: false } ) }
								onSelect={ select }
								onHover={ hover }
								onRendered={ onRendered }
								toolbar={ blockToolbar }
								onTryHeld={ ( kind ) => showToast( tryTip( kind ), 'info' ) }
								className={ 'phone' === view.mode ? 'is-phone' : '' }
							/>
						</div>
						{ code && <CodeDrawer mode={ code } onMode={ setCode } onClose={ () => setCode( null ) } target={ codeTarget } /> }
					</div>
					{ ! folding.folded.right && 'inspector' === right && <Inspector theme={ theme } tab={ inspectorTab } onTab={ setInspectorTab } /> }
					{ ! folding.folded.right && 'history' === right && <HistoryPanel hasChanges={ hasChanges } onClose={ () => setRight( 'inspector' ) } /> }
					{ ! folding.folded.right && 'ai' === right && <AiPanel onClose={ () => setRight( 'inspector' ) } /> }
					{ ! folding.folded.right && 'site-styles' === right && <SiteStylesPanel theme={ theme } onClose={ () => setRight( 'inspector' ) } /> }
					{ ! folding.folded.right && 'checks' === right && (
						<ChecksPanel
							rendered={ rendered }
							onClose={ () => setRight( 'inspector' ) }
							onCount={ setPanelChecks }
							onShow={ ( show ) => {
								if ( show.recipeId ) {
									chooseRecipe( show.recipeId );
								}
								if ( show.view ) {
									setView( show.view );
								}
							} }
						/>
					) }
				</div>
				{ toast && (
					<div
						className={ `wprm-te-toast is-${ toast.kind }${ toast.actions ? ' has-actions' : '' }` }
						role="status"
						onMouseEnter={ () => toast.actions && setToast( { ...toast, held: true } ) }
						onMouseLeave={ () => toast.held && setToast( { ...toast, held: false } ) }
						onFocus={ () => toast.actions && ! toast.held && setToast( { ...toast, held: true } ) }
					>
						{ 'success' === toast.kind && toast.actions && <Icon name="check" size={ 14 } /> }
						{ 'warning' === toast.kind && <Icon name="warning" size={ 14 } className="is-warning-icon" /> }
						<span>{ toast.message }</span>
						{ ( toast.actions || [] ).map( ( action ) => (
							<button key={ action.label } type="button" className="button-link wprm-te-toast-action" onClick={ () => {
								setToast( null );
								action.run();
							} }>{ action.label }</button>
						) ) }
						<button type="button" className="wprm-te-icon-button" aria-label={ t( 'Dismiss' ) } onClick={ () => setToast( null ) }><Icon name="close" size={ 14 } /></button>
					</div>
				) }
				{ adding && (
					<AddWindow
						start={ adding }
						onAdd={ insertAt }
						onShow={ ( id ) => select( id, { from: 'add' } ) }
						onClose={ () => {
							setAdding( null );
							afterWindow();
						} }
					/>
				) }
				{ moving && doc.html.nodes[ moving ] && (
					<MoveWindow
						id={ moving }
						onMove={ ( key ) => {
							moveTo( moving, key );
							afterWindow();
						} }
						onClose={ () => {
							setMoving( null );
							afterWindow();
						} }
					/>
				) }
				{ 'conflict' === state.save.status && <ConflictDialog /> }
				{ reviewing && <ReviewDialog onClose={ () => setReviewing( false ) } onPublished={ onPublished } onDiscarded={ onDiscarded } /> }
				{ dialog && 'copy' === dialog.kind && <CopyFallback text={ dialog.text } onClose={ () => setDialog( null ) } /> }
				{ dialog && 'removeContainer' === dialog.kind && <RemoveContainer name={ dialog.name } onChoose={ ( choice ) => remove( dialog.id, choice ) } onClose={ () => setDialog( null ) } /> }
			</div>
		</EditorContext.Provider>
	);
}

/**
 * Floating toolbar above the selected block.
 *
 * @param {object} props Props.
 * @return {JSX.Element} Toolbar.
 */
function BlockToolbar( { name, codeOnly, canUp, canDown, onUp, onDown, onAddAfter, onMoveTo, onDuplicate, onCode, onRemove, onWrap, tryIt = null } ) {
	return (
		<div className="wprm-te-block-toolbar" role="toolbar" aria-label={ t( 'Selected block: %name%', { name } ) }>
			<span className="wprm-te-block-toolbar-name">{ name }</span>
			{ ! codeOnly && <EditBlockButton /> }
			{ /* Round 8: does what a visitor's click on the block does (the canvas adds tryIt). */ }
			{ tryIt && (
				<button
					type="button"
					className={ `wprm-te-block-toolbar-try${ tryIt.held ? ' is-held' : '' }` }
					onClick={ tryIt.onTry }
					aria-label={ tryIt.held ? t( 'Try it (not here)' ) : t( 'Try it' ) }
					data-wprm-te-tip={ tryTip( tryIt.kind ) }
				>
					<Icon name="pointer" />
				</button>
			) }
			{ ! codeOnly && <button type="button" onClick={ onUp } disabled={ ! canUp } aria-label={ t( 'Move up' ) } data-wprm-te-tip={ t( 'Move up' ) }><Icon name="up" /></button> }
			{ ! codeOnly && <button type="button" onClick={ onDown } disabled={ ! canDown } aria-label={ t( 'Move down' ) } data-wprm-te-tip={ t( 'Move down' ) }><Icon name="down" /></button> }
			{ ! codeOnly && <button type="button" onClick={ onMoveTo } aria-haspopup="dialog" aria-label={ t( 'Move to…' ) } data-wprm-te-tip={ t( 'Move to another place' ) }><Icon name="move" /></button> }
			{ ! codeOnly && onAddAfter && <button type="button" className="wprm-te-block-toolbar-add" onClick={ onAddAfter } aria-haspopup="dialog" aria-label={ t( 'Add after' ) } data-wprm-te-tip={ t( 'Add a block after this one' ) }><Icon name="plus" /></button> }
			{ ! codeOnly && <button type="button" onClick={ onDuplicate } aria-label={ t( 'Duplicate' ) } data-wprm-te-tip={ t( 'Duplicate' ) }><Icon name="duplicate" /></button> }
			{ ! codeOnly && <button type="button" onClick={ onWrap } aria-label={ t( 'Wrap in a container' ) } data-wprm-te-tip={ t( 'Wrap in a container' ) }><Icon name="wrap" /></button> }
			<button type="button" onClick={ onCode } aria-label={ t( 'Edit in code' ) } data-wprm-te-tip={ t( 'Edit in code' ) }><Icon name="code" /></button>
			{ ! codeOnly && <button type="button" onClick={ onRemove } aria-label={ t( 'Remove' ) } data-wprm-te-tip={ t( 'Remove' ) }><Icon name="trash" /></button> }
		</div>
	);
}

/**
 * After publishing: where readers now see it, "View recipe post" and "Undo this publication".
 *
 * @param {object} props { notice, onView, onUndo, onDismiss }.
 * @return {JSX.Element} Notice.
 */
function PublishedNotice( { notice, onView, onUndo, onDismiss } ) {
	const box = useFocusOnArrival( notice.at );
	const places = notice.places || [];
	const direct = places.filter( ( place ) => ! place.after || ! place.after.follows );
	const where = summarizePlaces( direct );
	const followers = places.some( ( place ) => place.after && place.after.follows );
	return (
		<div ref={ box } tabIndex={ -1 } className="wprm-te-notice is-success" role="status">
			<Icon name="check" />
			<span>
				{ where && followers && ( 1 === direct.length
					? t( 'Published. Readers now see this on %places% and the places that follow it.', { places: where } )
					: t( 'Published. Readers now see this on %places% and the places that follow them.', { places: where } ) ) }
				{ where && ! followers && t( 'Published. Readers now see this on %places%.', { places: where } ) }
				{ ! where && t( 'Published.' ) }
				{ notice.undoFailure && <><br />{ notice.undoFailure.message || t( 'The publication could not be undone.' ) }</> }
			</span>
			<button type="button" className="button button-compact" onClick={ onView }>{ t( 'View recipe post' ) }</button>
			{ ! notice.undoFailure && <button type="button" className="button button-compact" onClick={ onUndo }>{ t( 'Undo this publication' ) }</button> }
			<button type="button" className="wprm-te-icon-button" aria-label={ t( 'Dismiss' ) } onClick={ onDismiss }><Icon name="close" size={ 14 } /></button>
		</div>
	);
}

/**
 * A notice that has just appeared takes focus, so the next Tab reaches its buttons (the window
 * that led to it has closed and would otherwise leave focus on the page).
 *
 * @param {*} key Changes when another notice arrives.
 * @return {object} Ref for the notice.
 */
function useFocusOnArrival( key ) {
	const box = useRef( null );
	useEffect( () => {
		const timer = setTimeout( () => box.current && box.current.focus(), 60 );
		return () => clearTimeout( timer );
	}, [ key ] );
	return box;
}

/**
 * After "Undo this publication": what was put back and what happened to a copy it made.
 *
 * @param {object} props { notice: { message, kept }, onDismiss }.
 * @return {JSX.Element} Notice.
 */
function UndoneNotice( { notice, onDismiss } ) {
	const box = useFocusOnArrival( notice.at );
	return (
		<div ref={ box } tabIndex={ -1 } className={ `wprm-te-notice ${ notice.kept ? 'is-warning' : 'is-success' }` } role="status">
			<Icon name={ notice.kept ? 'warning' : 'check' } />
			<span>{ notice.message }</span>
			<button type="button" className="wprm-te-icon-button" aria-label={ t( 'Dismiss' ) } onClick={ onDismiss }><Icon name="close" size={ 14 } /></button>
		</div>
	);
}

/**
 * The draft could not be saved, so the editor stays open: try again, download the work, or (when
 * leaving) leave without it.
 *
 * @param {object} props { blocked, conflict, onRetry, onDownload, onLeave, onDismiss }.
 * @return {JSX.Element} Notice.
 */
function SaveBlocked( { blocked, conflict, onRetry, onDownload, onLeave, onDismiss } ) {
	let message;
	if ( conflict ) {
		message = t( 'This draft was changed somewhere else. Choose which version to keep first.' );
	} else if ( 'leave' === blocked.what ) {
		message = t( 'Your last changes could not be saved, so the editor stays open. Nothing is lost yet.' );
	} else if ( 'review' === blocked.what ) {
		message = t( 'Your last changes could not be saved, so they cannot be reviewed yet.' );
	} else {
		message = t( 'Your last changes could not be saved, so they cannot be checked in a real post yet.' );
	}
	return (
		<div className="wprm-te-notice is-warning wprm-te-save-blocked" role="alert">
			<Icon name="warning" />
			<span>{ message }</span>
			{ ! conflict && <button type="button" className="button button-compact" onClick={ onRetry }>{ t( 'Try again' ) }</button> }
			<button type="button" className="button button-compact" onClick={ onDownload }>{ t( 'Download your work' ) }</button>
			{ onLeave && ! conflict && <button type="button" className="button-link wprm-te-discard-link" onClick={ onLeave }>{ t( 'Leave without saving' ) }</button> }
			<button type="button" className="wprm-te-icon-button" aria-label={ t( 'Dismiss' ) } onClick={ onDismiss }><Icon name="close" size={ 14 } /></button>
		</div>
	);
}

/**
 * A notice about the last edit: refused because it cannot be placed safely, or another message.
 *
 * @param {object} props { notice, onCode, onDismiss }.
 * @return {JSX.Element} Notice.
 */
function EditorNotice( { notice, onCode, onDismiss } ) {
	let message = notice.message || '';
	if ( 'editInCode' === notice.kind ) {
		message = t( 'This change cannot be made here without risking the rest of the template, because that part is written in a way only the code shows exactly. Make it in the code instead.' );
	} else if ( 'invalid' === notice.reason ) {
		message = t( 'This change could not be made: %reason%', { reason: notice.message || t( 'unknown reason' ) } );
	}
	return (
		<div className={ `wprm-te-notice is-${ [ 'info', 'success' ].includes( notice.kind ) ? notice.kind : 'warning' }` } role={ [ 'info', 'success' ].includes( notice.kind ) ? 'status' : 'alert' }>
			<Icon name={ { info: 'info', success: 'check' }[ notice.kind ] || 'warning' } />
			<span>{ message }</span>
			{ 'editInCode' === notice.kind && <button type="button" className="button button-compact" onClick={ () => { onCode( notice.id ); onDismiss(); } }>{ t( 'Open the code at this spot' ) }</button> }
			<button type="button" className="wprm-te-icon-button" aria-label={ t( 'Dismiss' ) } onClick={ onDismiss }><Icon name="close" size={ 14 } /></button>
		</div>
	);
}

/**
 * Removing a container with blocks in it: keep them, or remove them too.
 *
 * @param {object} props { name, onChoose ( 'keep' or 'all' ), onClose }.
 * @return {JSX.Element} Dialog.
 */
function RemoveContainer( { name, onChoose, onClose } ) {
	return (
		<Dialog
			title={ t( 'Remove %name%', { name } ) }
			onClose={ onClose }
			size="small"
			actions={ (
				<>
					<button type="button" className="button button-primary" onClick={ () => onChoose( 'keep' ) }>{ t( 'Remove container, keep contents' ) }</button>
					<button type="button" className="button wprm-te-danger" onClick={ () => onChoose( 'all' ) }>{ t( 'Remove container and contents' ) }</button>
					<button type="button" className="button" onClick={ onClose }>{ t( 'Cancel' ) }</button>
				</>
			) }
		>
			<p>{ t( '%name% has blocks inside it. Keep them where the container was, or remove them too? Undo brings back either.', { name } ) }</p>
		</Dialog>
	);
}

/**
 * "Move to…": the place picker for one block, with its place now marked. Picking a place moves it
 * there (one undo step) and closes the window.
 *
 * @param {object} props { id, onMove( spotKey ), onClose }.
 * @return {JSX.Element} Dialog.
 */
function MoveWindow( { id, onMove, onClose } ) {
	const editor = React.useContext( EditorContext );
	// The place selected in the list or on the card; at first the block's own row.
	const [ choice, setChoice ] = useState( STAY );
	const part = editor.doc.html;
	// An undo while the window is open can take the block away.
	const gone = ! part.nodes[ id ];
	useEffect( () => {
		if ( gone ) {
			onClose();
		}
	}, [ gone ] );
	if ( gone ) {
		return null;
	}
	const name = describeNode( part, id ).name;
	// Applying the block's own row ("Now here") leaves it where it is.
	const apply = ( key ) => {
		if ( key && STAY !== key ) {
			onMove( key );
		}
	};
	return (
		<Dialog
			title={ t( 'Move %name% to…', { name } ) }
			onClose={ onClose }
			className="wprm-te-add-dialog wprm-te-move-dialog"
			actions={ (
				<>
					<span className="wprm-te-push" />
					<button type="button" className="button" onClick={ onClose }>{ t( 'Cancel' ) }</button>
					<button type="button" className="button button-primary wprm-te-place-use" disabled={ STAY === choice } onClick={ () => apply( choice ) }>{ t( 'Move here' ) }</button>
				</>
			) }
		>
			<div className="wprm-te-add-place">
				<div className="wprm-te-add-place-head">
					<h3>{ t( 'Where should %name% go?', { name } ) }</h3>
					<p>{ t( 'Click a line or a place on the card, then "Move here". "Now here" marks where it is. It keeps its settings.' ) }</p>
				</div>
				<PlacePicker
					spotKey={ null }
					moving={ id }
					selected={ choice }
					onSelect={ setChoice }
					onConfirm={ apply }
					selectLabel={ t( 'Moves here' ) }
					label={ t( 'Places for %name%', { name } ) }
					onEscape={ onClose }
				/>
			</div>
		</Dialog>
	);
}

/**
 * When the browser does not let us copy: the text selected in a field to copy by hand.
 *
 * @param {object} props { text, onClose }.
 * @return {JSX.Element} Dialog.
 */
function CopyFallback( { text, onClose } ) {
	return (
		<Dialog title={ t( 'Copy this text' ) } onClose={ onClose } size="small" actions={ <button type="button" className="button button-primary button-compact" onClick={ onClose }>{ t( 'Done' ) }</button> }>
			<p>{ t( 'Your browser did not let us copy it. The text is selected below: press Ctrl+C or Cmd+C.' ) }</p>
			<textarea className="wprm-te-input wprm-te-code-text" readOnly value={ text } rows={ 4 } ref={ ( node ) => node && node.select() } />
		</Dialog>
	);
}

export { contentFrom, contentPayload, serialize, unsaved };
