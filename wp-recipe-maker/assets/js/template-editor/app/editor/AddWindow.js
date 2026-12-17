/**
 * "Add to your template" (mockups A2, A4, A5): the window every block is added from.
 *
 * It opens for a place: the line between two blocks the plus on the canvas was on, the place after
 * the selected block ("Add after" in its toolbar and the outline), or, from "Add block", after the
 * selected block or at the end of the card. The place bar at the top says where the block goes in
 * the names of the blocks around it, stays in view while the cards scroll, and has "Change place"
 * (the list of places with the card next to it, PlacePicker.js). A block added from "Add block"
 * without choosing a place first can be moved afterwards: the bar says so.
 *
 * Groups at the left, a search, and cards: recipe fields and ready-made sections drawn with the
 * site's recipe, the rest with small fixed drawings (CardPicture.js). Round 6: the cards are one
 * list with every group under its heading, in the menu's order. Scrolling moves the mark in the
 * menu to the group in view; a click in the menu scrolls the list to that group's heading. Features keep their links to
 * the demo site and the documentation. One click on Add adds the block and closes the window,
 * unless "Keep open to add more" is on: then the next block goes right after the one just added
 * and that card says "Added", with an undo.
 */
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { t, T } from '../../i18n';
import { catalogGroups, searchCatalog } from '../../schema/catalog';
import { defaultSpot, describeSpot, findSpot, resolveSpot, spotAfter, spotAnchor } from '../../schema/spots';
import Icon from '../Icon';
import Dialog, { focusWhenOpen } from '../Dialog';
import { PLACE_TITLES, PlanBadge, TemplatePreview } from '../home/common';
import CardPicture, { pictureContext } from './CardPicture';
import PlacePicker from './PlacePicker';
import { useEditor } from './context';
import { sameContent } from '../../state/history';

const UPGRADE_URL = 'https://bootstrapped.ventures/wp-recipe-maker/get-the-plugin/';
const KEEP_OPEN = 'wprm-te-add-keep-open';

/**
 * "Keep open to add more", remembered in this browser.
 *
 * @return {Array} [ on, set ].
 */
function useKeepOpen() {
	const [ on, setOn ] = useState( () => {
		try {
			return '1' === window.localStorage.getItem( KEEP_OPEN );
		} catch ( error ) {
			return false;
		}
	} );
	const set = ( value ) => {
		setOn( value );
		try {
			window.localStorage.setItem( KEEP_OPEN, value ? '1' : '0' );
		} catch ( error ) {
			// Remembered for this window only.
		}
	};
	return [ on, set ];
}

/**
 * The place bar's sentence, with the block names in bold.
 *
 * @param {object} props { words: describeSpot() }.
 * @return {JSX.Element} Sentence.
 */
export function PlaceSentence( { words } ) {
	const bold = ( text ) => <b>{ text }</b>;
	switch ( words.kind ) {
		case 'between':
			return <>{ t( 'Goes between' ) } { bold( words.first ) } { t( 'and' ) } { bold( words.second ) }</>;
		case 'after':
			return <>{ t( 'Goes after' ) } { bold( words.first ) }</>;
		case 'before':
			return <>{ t( 'Goes before' ) } { bold( words.second ) }</>;
		case 'end':
			return <>{ t( 'Goes at the end of your card' ) }</>;
		case 'start':
			return <>{ t( 'Goes at the start of your card' ) }</>;
		case 'inside':
			return <>{ t( 'Goes %where%', { where: words.inside } ) }</>;
		default:
			return <>{ t( 'Goes on your card' ) }</>;
	}
}

/**
 * The window.
 *
 * @param {object} props { start: { spotKey, guessed, group, feature }, onClose( added ), onAdd(
 *                       spot, entry ) adds and returns nothing, onShow( id ) }.
 * @return {JSX.Element} Dialog.
 */
export default function AddWindow( { start, onClose, onAdd, onShow } ) {
	const editor = useEditor();
	const { doc, state, overview, opened, content } = editor;
	const part = doc.html;
	const registered = useMemo( () => new Set( overview.shortcodes || [] ), [ overview.shortcodes ] );
	const plans = ( overview.blocks && overview.blocks.plans ) || {};

	const [ view, setView ] = useState( 'blocks' );
	// Change place: the place selected in the list or on the card, applied with "Use this place".
	const [ choice, setChoice ] = useState( null );
	// The place, by the blocks around it (schema/spots.js resolveSpot): it stays after the same
	// block whatever an undo, a redo or another add changes elsewhere.
	const [ anchor, setAnchor ] = useState( () => spotAnchor( ( start.spotKey && findSpot( part, start.spotKey ) ) || defaultSpot( part, state.selection ) ) );
	// The blocks the place was anchored to are gone: it went back to the default place.
	const [ lost, setLost ] = useState( false );
	// Opened from "Add block" without pointing at a place: the bar says the place is a suggestion.
	const [ guessed, setGuessed ] = useState( !! start.guessed );
	const [ group, setGroup ] = useState( start.group || null );
	const [ query, setQuery ] = useState( '' );
	const [ newOnly, setNewOnly ] = useState( false );
	const [ keepOpen, setKeepOpen ] = useKeepOpen();
	const [ example, setExample ] = useState( null );
	// The block just added while the window stays open: { key, name, anchor, present }.
	const [ added, setAdded ] = useState( null );
	// Whether a block was added while the window stayed open (the button then says Done).
	const [ addedSome, setAddedSome ] = useState( false );
	const follow = useRef( null );
	const main = useRef( null );
	const search = useRef( null );
	// A control to focus once the cards changed: { key, target: 'undo' | 'add' }.
	const refocus = useRef( null );
	const [ highlighted, setHighlighted ] = useState( start.feature ? `feature-${ start.feature }` : null );

	const resolved = resolveSpot( part, anchor );
	const spot = resolved || defaultSpot( part, state.selection );
	const words = describeSpot( part, spot );
	useEffect( () => {
		if ( ! resolved ) {
			setAnchor( spotAnchor( spot ) );
			setLost( true );
		}
	}, [ resolved ? resolved.key : null, spot.key ] );

	const groups = useMemo( () => catalogGroups( { part, registered, plans, templateType: opened.template.type } ), [ part, registered ] );
	const listed = groups.filter( ( entry ) => ! entry.hidden );
	// The filter shows only when it has something to show.
	const hasNew = groups.some( ( entry ) => entry.items.some( ( item ) => item.isNew ) );

	// Drawn with the recipe the editor shows and the template's styles as they are now.
	const context = useMemo( () => pictureContext( {
		slug: opened.template.slug,
		place: editor.place,
		recipeId: editor.recipes.chosen,
		name: content.name,
		css: doc.css.source,
		fonts: content.fonts,
		siteStyles: content.siteStyles,
		cardWidth: editor.cardWidth,
	} ), [ editor.recipes.chosen, doc.css, content.fonts, content.siteStyles, editor.cardWidth ] );

	// After an add with the window kept open: the next block goes after the one just added.
	useEffect( () => {
		if ( ! follow.current || ! state.selection ) {
			return;
		}
		const { item, at } = follow.current;
		follow.current = null;
		const next = spotAfter( part, state.selection );
		if ( next ) {
			setAnchor( spotAnchor( next ) );
			setGuessed( false );
			setLost( false );
		}
		setAdded( { key: item.key, name: item.name, anchor: at, present: state.history.present } );
		setAddedSome( true );
		// The card's button went away: focus its Undo.
		refocus.current = { key: item.key, target: 'undo' };
	}, [ doc ] );

	// Focus on the card that changed (Added · Undo, or Add again after its Undo).
	useEffect( () => {
		const wanted = refocus.current;
		if ( ! wanted ) {
			return undefined;
		}
		const find = () => {
			const card = document.getElementById( `wprm-te-add-card-${ wanted.key }` );
			return card ? card.querySelector( 'undo' === wanted.target ? '.wprm-te-add-card-undo' : '.wprm-te-add-card-button' ) : null;
		};
		const target = find();
		if ( ! target ) {
			return undefined;
		}
		refocus.current = null;
		target.focus();
		// The editor selects and scrolls to the new block right after: keep focus here.
		const again = setTimeout( () => {
			const active = document.activeElement;
			if ( ! active || active === document.body || ! active.closest( '.wprm-te-add-dialog' ) ) {
				const now = find();
				if ( now ) {
					now.focus();
				}
			}
		}, 150 );
		return () => clearTimeout( again );
	} );

	// "What is this?": the feature's card in view, marked for a moment.
	useEffect( () => {
		if ( ! start.feature ) {
			return undefined;
		}
		const card = () => document.getElementById( `wprm-te-add-card-feature-${ start.feature }` );
		const scroll = setTimeout( () => card() && card().scrollIntoView && card().scrollIntoView( { block: 'center' } ), 60 );
		// Keyboard users land on the card: its button, or its first link.
		const stopFocus = focusWhenOpen( () => ( card() ? card().querySelector( '.wprm-te-add-card-action button, .wprm-te-add-card-action a' ) || card().querySelector( 'a, button' ) : null ) );
		const fade = setTimeout( () => setHighlighted( null ), 2500 );
		return () => {
			clearTimeout( scroll );
			clearTimeout( fade );
			stopFocus();
		};
	}, [] );

	// Search first: open, type, Tab to a card.
	// After the dialog frame has put focus on itself when it opens.
	useEffect( () => {
		if ( 'blocks' !== view || start.feature ) {
			return undefined;
		}
		return focusWhenOpen( () => search.current );
	}, [ view ] );

	// Back from choosing a place: focus goes to the search, never to the footer button that
	// took the place of "Use this place" (Enter there would close the window).
	const wasPlace = useRef( false );
	useEffect( () => {
		if ( 'blocks' === view && wasPlace.current && search.current ) {
			search.current.focus( { preventScroll: true } );
			// The list is back where it was: at the group marked in the menu.
			if ( group ) {
				jumpTo( group, { smooth: false } );
			}
		}
		wasPlace.current = 'place' === view;
	}, [ view ] );

	const run = ( item ) => {
		const action = item.action;
		if ( ! action ) {
			return;
		}
		if ( 'show' === action.kind ) {
			onShow( action.id );
			onClose( false );
			return;
		}
		if ( 'example' === action.kind ) {
			setExample( action.feature );
			return;
		}
		if ( 'block' !== action.kind && 'html' !== action.kind ) {
			return;
		}
		if ( keepOpen ) {
			follow.current = { item, at: spotAnchor( spot ) };
		}
		onAdd( spot, item );
		if ( ! keepOpen ) {
			onClose( true );
		}
	};

	const undoAdded = () => {
		if ( added && sameContent( state.history.present, added.present ) ) {
			editor.dispatch( { type: 'undo' } );
			setAnchor( added.anchor );
			setLost( false );
			refocus.current = { key: added.key, target: 'add' };
		}
		setAdded( null );
	};
	const addedCurrent = added && sameContent( state.history.present, added.present ) ? added : null;

	const shown = ( () => {
		let list = query.trim() ? searchCatalog( groups, query ) : listed;
		if ( newOnly ) {
			list = groups.map( ( entry ) => ( { ...entry, sections: null, items: entry.items.filter( ( item ) => item.isNew ) } ) ).filter( ( entry ) => entry.items.length );
			if ( query.trim() ) {
				list = searchCatalog( list, query );
			}
		}
		return list;
	} )();
	const searching = !! query.trim() || newOnly;
	// The group in view, marked in the menu.
	const groupKey = shown.some( ( entry ) => entry.key === group ) ? group : ( shown[ 0 ] ? shown[ 0 ].key : null );
	const sectionRefs = useRef( {} );
	// While a click in the menu scrolls the list, the mark stays on the group clicked: true until
	// the scrolling stops.
	const jumping = useRef( false );
	const jumpTimer = useRef( null );
	const shownKeys = shown.map( ( entry ) => entry.key ).join( '|' );

	const reducedMotion = () => !! ( window.matchMedia && window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches );
	// Where a group's heading sits when the list is scrolled to it: under the search bar.
	const topRoom = () => {
		const top = main.current ? main.current.querySelector( '.wprm-te-add-top' ) : null;
		return top ? top.offsetHeight : 0;
	};
	// The group in view: the last one whose heading reached the top; the last group once the list
	// is at its end, also when that group is too short to reach the top.
	const spy = () => {
		const box = main.current;
		if ( ! box || jumping.current || ! shown.length ) {
			return;
		}
		const line = box.getBoundingClientRect().top + topRoom() + 12;
		let key = shown[ 0 ].key;
		for ( const entry of shown ) {
			const element = sectionRefs.current[ entry.key ];
			if ( element && element.getBoundingClientRect().top <= line ) {
				key = entry.key;
			}
		}
		if ( box.scrollTop > 0 && box.scrollTop + box.clientHeight >= box.scrollHeight - 2 ) {
			key = shown[ shown.length - 1 ].key;
		}
		if ( key !== group ) {
			setGroup( key );
		}
	};
	// The latest spy, for the end of a jump: a scroll that took the list somewhere else while it
	// ran (a wheel right after a choice) moves the mark once the jump is over.
	const latestSpy = useRef( spy );
	latestSpy.current = spy;
	const jumpTarget = useRef( null );
	const settleJump = () => {
		clearTimeout( jumpTimer.current );
		jumpTimer.current = setTimeout( () => {
			jumping.current = false;
			const box = main.current;
			if ( box && null !== jumpTarget.current ) {
				const reachable = Math.min( jumpTarget.current, box.scrollHeight - box.clientHeight );
				if ( 4 < Math.abs( box.scrollTop - reachable ) ) {
					latestSpy.current();
				}
			}
		}, 150 );
	};
	const onListScroll = () => {
		if ( jumping.current ) {
			settleJump();
			return;
		}
		spy();
	};
	useEffect( () => () => clearTimeout( jumpTimer.current ), [] );
	// The menu's current group stays in view where the menu scrolls sideways (phones).
	const navRef = useRef( null );
	useEffect( () => {
		const button = navRef.current ? navRef.current.querySelector( 'button[aria-current="true"]' ) : null;
		const menu = navRef.current;
		if ( button && menu && menu.scrollWidth > menu.clientWidth ) {
			const left = button.getBoundingClientRect().left - menu.getBoundingClientRect().left + menu.scrollLeft;
			if ( left < menu.scrollLeft || left + button.offsetWidth > menu.scrollLeft + menu.clientWidth ) {
				menu.scrollLeft = Math.max( 0, left - 16 );
			}
		}
	}, [ groupKey ] );
	// Group headings stay in view under the search bar while their cards scroll by.
	const [ topHeight, setTopHeight ] = useState( 0 );
	// Measured when the search bar itself arrives: the window's content mounts after this
	// component's first effects, so an effect here would find nothing to measure.
	const topObserver = useRef( null );
	const measureTop = useCallback( ( node ) => {
		if ( topObserver.current ) {
			topObserver.current.disconnect();
			topObserver.current = null;
		}
		if ( ! node ) {
			return;
		}
		setTopHeight( node.offsetHeight );
		if ( 'undefined' !== typeof ResizeObserver ) {
			topObserver.current = new ResizeObserver( () => setTopHeight( node.offsetHeight ) );
			topObserver.current.observe( node );
		}
	}, [] );
	/**
	 * Scroll the list to a group's heading.
	 *
	 * @param {string} key Group.
	 * @param {object} options { smooth, focus (the heading, after a choice made with the keyboard) }.
	 */
	const jumpTo = ( key, { smooth = true, focus = false } = {} ) => {
		const box = main.current;
		const element = sectionRefs.current[ key ];
		setGroup( key );
		if ( ! box || ! element ) {
			return;
		}
		const target = Math.max( 0, element.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - topRoom() );
		jumping.current = true;
		jumpTarget.current = target;
		settleJump();
		if ( box.scrollTo ) {
			box.scrollTo( { top: target, behavior: smooth && ! reducedMotion() ? 'smooth' : 'auto' } );
		} else {
			box.scrollTop = target;
		}
		if ( focus ) {
			const heading = element.querySelector( 'h3' );
			if ( heading ) {
				heading.focus( { preventScroll: true } );
			}
		}
	};
	// Opened on a group (old links to Features, "What is this?"): that group's heading at the top.
	// The window's content mounts after this component does, so the jump waits for the search bar
	// to be measured (topHeight): from then on the list and its groups are there.
	const startJumped = useRef( false );
	useLayoutEffect( () => {
		if ( startJumped.current || ! topHeight || ! start.group || start.feature || ! sectionRefs.current[ start.group ] ) {
			return;
		}
		startJumped.current = true;
		jumpTo( start.group, { smooth: false } );
	}, [ topHeight ] );
	// A new search or filter starts at the top of its results.
	const firstSearch = useRef( true );
	useEffect( () => {
		if ( firstSearch.current ) {
			firstSearch.current = false;
			return;
		}
		if ( main.current ) {
			main.current.scrollTop = 0;
		}
		jumping.current = false;
		setGroup( null );
	}, [ query, newOnly ] );
	// The list's height or content changed (pictures came in): the group in view may be another.
	useEffect( () => {
		spy();
	}, [ shownKeys ] );

	const card = ( item ) => {
		const isAdded = addedCurrent && addedCurrent.key === item.key;
		let action = null;
		if ( isAdded ) {
			action = (
				<span className="wprm-te-add-card-added" role="status">
					<Icon name="check" size={ 14 } /> { t( 'Added' ) }
					<button type="button" className="button-link wprm-te-add-card-undo" aria-label={ t( 'Undo adding %name%', { name: item.name } ) } onClick={ undoAdded }>{ t( 'Undo' ) }</button>
				</span>
			);
		} else if ( 'add' === item.status ) {
			action = <button type="button" className="button button-compact wprm-te-add-card-button" aria-label={ t( 'Add %name%', { name: item.name } ) } onClick={ () => run( item ) }>{ t( 'Add' ) }</button>;
		} else if ( 'show' === item.status ) {
			action = <button type="button" className="button button-compact" aria-label={ t( 'Show %name% on your card', { name: item.name } ) } onClick={ () => run( item ) }>{ t( 'Show' ) }</button>;
		} else if ( 'example' === item.status ) {
			action = <button type="button" className="button button-compact" onClick={ () => run( item ) }>{ t( 'See an example' ) }</button>;
		} else if ( 'locked' === item.status ) {
			action = <a className="button button-compact" href={ UPGRADE_URL } target="_blank" rel="noopener noreferrer" aria-label={ t( '%name% comes with the %plan% plan. See the plans', { name: item.name, plan: t( PLAN_NAMES[ item.plan ] || item.plan ) } ) }>{ t( 'See the plans' ) }</a>;
		}
		const feature = item.feature;
		const showLabel = item.show && t( 'Show %name% on your card', { name: item.name } );
		// What the card says under its name. With several lines, the last one shares its line with
		// the button, so the others have the card's full width.
		const lines = [
			item.text && <span key="about" className="wprm-te-add-card-about">{ item.text }</span>,
			item.carrier && <span key="carrier" className="wprm-te-add-card-note">{ t( 'Works inside %block%. You set it up per recipe.', { block: item.carrier } ) }</span>,
			feature && feature.templateType && (
				<span key="templates" className="wprm-te-add-card-note">
					{ t( 'Uses a template of its own.' ) }{ ' ' }
					<button type="button" className="button-link" onClick={ () => editor.sync.flush().then( () => editor.navigate( { name: 'templates', kind: feature.templateType } ) ) }>{ t( 'Its templates' ) }</button>
				</span>
			),
			feature && ( feature.demo || feature.docs ) && (
				<span key="links" className="wprm-te-add-card-links">
					{ feature.demo && <a href={ feature.demo } target="_blank" rel="noopener noreferrer">
						{ t( 'Demo' ) }<Icon name="external" size={ 12 } />
						<span className="screen-reader-text"> { item.name } { t( '(opens in a new tab)' ) }</span>
					</a> }
					{ feature.docs && <a href={ feature.docs } target="_blank" rel="noopener noreferrer">
						{ t( 'Docs' ) }<Icon name="external" size={ 12 } />
						<span className="screen-reader-text"> { item.name } { t( '(opens in a new tab)' ) }</span>
					</a> }
				</span>
			),
		].filter( Boolean );
		// A card with one line of text keeps it beside the button.
		const simple = lines.length < 2;
		const last = simple ? null : lines.pop();
		return (
			<li key={ item.key } id={ `wprm-te-add-card-${ item.key }` } className={ `wprm-te-add-card${ 'locked' === item.status ? ' is-locked' : '' }${ isAdded ? ' is-added' : '' }${ highlighted === item.key ? ' is-highlighted' : '' }` }>
				<CardPicture item={ item } context={ context } />
				<div className={ `wprm-te-add-card-main${ simple ? ' is-simple' : '' }` }>
					<div className="wprm-te-add-card-text">
						<span className="wprm-te-add-card-name">
							<b>{ item.name }</b>
							{ item.show ? (
								<button
									type="button"
									className="wprm-te-on-card"
									aria-label={ showLabel }
									data-wprm-te-tip={ showLabel }
									onClick={ () => {
										onShow( item.show );
										onClose( false );
									} }
								>
									<Icon name="eye" size={ 13 } /> { t( 'On your card' ) }
								</button>
							) : item.onCard > 0 && <span className="wprm-te-on-card">{ t( 'On your card' ) }</span> }
							{ item.isNew && <span className="wprm-te-new-badge">{ t( 'New' ) }</span> }
							{ item.plan && <PlanBadge plan={ item.plan } /> }
						</span>
						{ lines }
					</div>
					{ simple && action && <div className="wprm-te-add-card-action">{ action }</div> }
					{ ! simple && (
						<div className="wprm-te-add-card-foot">
							<div className="wprm-te-add-card-text">{ last }</div>
							{ action && <div className="wprm-te-add-card-action">{ action }</div> }
						</div>
					) }
				</div>
			</li>
		);
	};

	const section = ( entry ) => {
		if ( entry.sections && ! searching ) {
			const byKey = Object.fromEntries( entry.items.map( ( item ) => [ item.key, item ] ) );
			return (
				<section key={ entry.key } ref={ ( element ) => { sectionRefs.current[ entry.key ] = element; } } data-group={ entry.key } className="wprm-te-add-group" aria-labelledby={ `wprm-te-add-group-${ entry.key }` }>
					<h3 id={ `wprm-te-add-group-${ entry.key }` } tabIndex={ -1 }>{ entry.name }</h3>
					{ entry.sections.map( ( part ) => (
						<div key={ part.name } className="wprm-te-add-subgroup">
							<h4>{ part.name }</h4>
							<ul className="wprm-te-add-cards">{ part.keys.map( ( key ) => byKey[ key ] ).filter( Boolean ).map( card ) }</ul>
						</div>
					) ) }
				</section>
			);
		}
		return (
			<section key={ entry.key } ref={ ( element ) => { sectionRefs.current[ entry.key ] = element; } } data-group={ entry.key } className={ `wprm-te-add-group${ entry.hidden ? ' is-elsewhere' : '' }${ 'patterns' === entry.key ? ' is-sections' : '' }` } aria-labelledby={ `wprm-te-add-group-${ entry.key }` }>
				<h3 id={ `wprm-te-add-group-${ entry.key }` } tabIndex={ -1 }>{ entry.name }</h3>
				{ entry.note && <p className="wprm-te-add-group-note">{ entry.note }</p> }
				<ul className="wprm-te-add-cards">{ entry.items.map( card ) }</ul>
			</section>
		);
	};

	const openPlaces = () => {
		setChoice( spot.key );
		setView( 'place' );
	};
	// "Use this place" (or a double-click, or Enter): back to the blocks, with the bar saying where.
	const usePlace = ( key ) => {
		const picked = key ? findSpot( part, key ) : null;
		if ( picked && picked.key !== spot.key ) {
			setAnchor( spotAnchor( picked ) );
			setGuessed( false );
			setLost( false );
		}
		if ( picked ) {
			setView( 'blocks' );
		}
	};

	// While a place is being chosen, the bar says the place selected in the list, so it never
	// names another place than the one marked "Goes here".
	const chosen = 'place' === view && choice && choice !== spot.key ? findSpot( part, choice ) : null;
	const barWords = chosen ? describeSpot( part, chosen ) : words;
	const placeBar = (
		<div className="wprm-te-place-bar" role="status">
			<span className="wprm-te-place-bar-icon" aria-hidden="true"><Icon name="down" size={ 16 } /></span>
			<span className="wprm-te-place-bar-text">
				<span className="wprm-te-place-bar-where"><PlaceSentence words={ barWords } /></span>
				<span className="wprm-te-place-bar-detail">
					{ lost && ! chosen ? t( 'The place you chose is gone, so it goes here now.' ) : barWords.detail }
					{ guessed && ! lost && 'blocks' === view && <> · { t( 'Not sure yet? Add it here and move it later.' ) }</> }
				</span>
			</span>
			{ 'blocks' === view && <button type="button" className="button button-compact" onClick={ openPlaces }>{ t( 'Change place' ) }</button> }
		</div>
	);

	const footer = 'place' === view ? (
		<>
			<span className="wprm-te-push" />
			<button key="back" type="button" className="button" onClick={ () => setView( 'blocks' ) }>{ t( 'Back to the blocks' ) }</button>
			<button key="use" type="button" className="button button-primary wprm-te-place-use" disabled={ ! choice || choice === spot.key } onClick={ () => usePlace( choice ) }>{ t( 'Use this place' ) }</button>
		</>
	) : (
		<>
			<label className="wprm-te-keep-open">
				<input type="checkbox" checked={ keepOpen } onChange={ ( event ) => setKeepOpen( event.target.checked ) } />
				<span>{ t( 'Keep open to add more' ) }</span>
			</label>
			<span className="wprm-te-push" />
			<button key="close" type="button" className="button" onClick={ () => onClose( !! addedCurrent ) }>{ addedSome ? t( 'Done' ) : t( 'Close' ) }</button>
		</>
	);

	return (
		<>
			<Dialog title={ t( 'Add to your template' ) } onClose={ () => onClose( !! addedCurrent ) } className="wprm-te-add-dialog" actions={ footer }>
				{ placeBar }
				{ 'place' === view ? (
					<div className="wprm-te-add-place">
						<div className="wprm-te-add-place-head">
							<h3>{ t( 'Where should it go?' ) }</h3>
							<p>{ t( 'Click a line or a place on the card, then "Use this place". A double-click uses it at once.' ) }</p>
						</div>
						<PlacePicker
							spotKey={ spot.key }
							selected={ choice || spot.key }
							onSelect={ setChoice }
							onConfirm={ usePlace }
							selectLabel={ t( 'Goes here' ) }
							label={ t( 'Places on your card' ) }
							onEscape={ () => onClose( !! addedCurrent ) }
						/>
					</div>
				) : (
					<div className="wprm-te-add-browse">
						<nav className="wprm-te-add-nav" ref={ navRef } aria-label={ t( 'Groups' ) }>
							{ shown.map( ( entry ) => (
								<button
									key={ entry.key }
									type="button"
									className={ entry.key === groupKey ? 'is-on' : '' }
									aria-current={ entry.key === groupKey ? 'true' : undefined }
									data-group={ entry.key }
									onClick={ ( event ) => jumpTo( entry.key, { focus: 0 === event.detail } ) }
								>
									<span>{ entry.name }</span>
									<span className="wprm-te-add-count">{ entry.items.length }</span>
								</button>
							) ) }
						</nav>
						<div className="wprm-te-add-main" ref={ main } onScroll={ onListScroll } style={ { '--wprm-te-add-top': `${ topHeight }px` } }>
							<div className="wprm-te-add-top" ref={ measureTop }>
								<div className="wprm-te-search">
									<Icon name="search" size={ 14 } />
									<input ref={ search } type="search" className="wprm-te-input" placeholder={ t( 'Search blocks and features' ) } aria-label={ t( 'Search blocks and features' ) } value={ query } onChange={ ( event ) => setQuery( event.target.value ) } />
								</div>
								{ /* A quiet filter: only when this version of WP Recipe Maker added blocks. */ }
								{ hasNew && (
									<button type="button" className={ `wprm-te-add-filter${ newOnly ? ' is-on' : '' }` } aria-pressed={ newOnly } onClick={ () => setNewOnly( ! newOnly ) }>
										{ newOnly && <Icon name="check" size={ 12 } /> }
										{ t( 'Recently added' ) }
									</button>
								) }
							</div>
							{ ! shown.length && <p className="wprm-te-add-empty">{ newOnly && ! query.trim() ? t( 'No new blocks match.' ) : t( 'Nothing found for "%query%".', { query: query.trim() } ) }</p> }
							{ shown.map( section ) }
						</div>
					</div>
				) }
			</Dialog>
			{ example && <FeatureExample feature={ example } overview={ overview } recipeId={ editor.recipes.chosen } onClose={ () => setExample( null ) } /> }
		</>
	);
}

const PLAN_NAMES = { premium: T( 'Premium' ), pro: T( 'Pro' ), elite: T( 'Elite' ) };

/**
 * A feature that uses a template of its own (top-of-post buttons, roundup items): the template its
 * place uses, with the recipe the editor shows.
 *
 * @param {object} props { feature, overview, recipeId, onClose }.
 * @return {JSX.Element} Dialog.
 */
function FeatureExample( { feature, overview, recipeId, onClose } ) {
	const type = feature.templateType;
	const place = ( overview.places || [] ).find( ( entry ) => entry.id === `${ type }:food` );
	const templates = ( overview.templates || [] ).filter( ( entry ) => entry.type === type );
	const template = templates.find( ( entry ) => place && entry.slug === place.template ) || templates.find( ( entry ) => false !== entry.available ) || null;
	return (
		<Dialog title={ t( '%feature%: an example', { feature: t( feature.name ) } ) } onClose={ onClose } size="large" actions={ <button type="button" className="button" onClick={ onClose }>{ t( 'Close' ) }</button> }>
			<p>{ t( feature.text ) }</p>
			{ template ? (
				<>
					<p className="wprm-te-muted">{ t( '%place% with the template %name%, as it is published.', { place: t( PLACE_TITLES[ `${ type }:food` ] || type ), name: template.name } ) }</p>
					<div className="wprm-te-feature-example">
						<TemplatePreview slug={ template.slug } place={ type } recipeId={ recipeId } title={ template.name } />
					</div>
				</>
			) : <p>{ t( 'There is no template of this kind on this site yet.' ) }</p> }
		</Dialog>
	);
}
