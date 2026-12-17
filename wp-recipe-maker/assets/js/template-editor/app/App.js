/**
 * The Template Editor page: loads the overview, follows the hash route and shows the screen.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';

import Api from '../api';
import { t, T } from '../i18n';
import { setEditorBlocks } from '../schema/describe';
import { parseHash, routeHash } from './routes';
import { readEntry, readScreen, sameScreen, writeEntry } from './historyState';
import { useAdminInert } from './layers';
import { setReturnLoader } from './canvas/freshness';
import EditorScreen from './editor/Editor';
import Home from './home/Home';
import Templates from './home/Templates';
import WhereUsed from './home/WhereUsed';
import ShortcodeGenerator from './tools/ShortcodeGenerator';
import useTooltips from './tooltips';

import '../../../css/admin/template-editor/app.scss';

/**
 * Screens a Back button can lead to, by route name: what the button says.
 */
const BACK_LABELS = {
	home: T( 'Template Editor' ),
	templates: T( 'Templates' ),
	whereUsed: T( 'Where templates are used' ),
	shortcode: T( 'Shortcode Generator' ),
	editor: T( 'The editor' ),
};

/**
 * The current route, following the hash. A screen with work that is not saved yet (the editor)
 * can guard leaving: every way out (the in-app links, the browser's Back and Forward, a typed
 * address) waits for the guard, and stays when it says no.
 *
 * Back: every screen's Back button returns to the screen it was opened from (as that screen was,
 * with its choices), and to the first screen when the page was opened at that address directly.
 * The screens behind are kept in each history entry (history.state), so they survive the
 * browser's Back and Forward and a reload. When the screen to return to is an entry behind this
 * one, Back is the browser's own back to it: no new entry, and the browser's Forward returns.
 *
 * @return {Array} [ route, navigate( route, { replace, force } ), setGuard( guard|null ), back: { route, label, go() } ].
 */
function useRoute() {
	const [ route, setRoute ] = useState( () => parseHash( window.location.hash ) );
	const current = useRef( route );
	current.current = route;
	const guard = useRef( null );
	// This entry's position in the app's history, and the screens behind it ({ route, pos }).
	const [ entry, setEntry ] = useState( () => {
		const saved = readEntry();
		if ( saved ) {
			return saved;
		}
		const fresh = { pos: 0, trail: [] };
		writeEntry( fresh, 'replace', window.location.hash || '#/' );
		return fresh;
	} );
	const entryRef = useRef( entry );
	entryRef.current = entry;
	// A history move the app made itself: the popstate it causes is not a new way out.
	const ownMove = useRef( null );

	useEffect( () => {
		const arrive = ( next, saved ) => {
			let arrived = saved;
			if ( ! arrived ) {
				// A typed address (the app's own links all go through navigate): a new entry after
				// this one, opened directly, so its Back leads to the first screen. Another address
				// of the same screen keeps the screens behind it; the screen starts fresh.
				const here = entryRef.current;
				const same = sameScreen( next, current.current );
				arrived = {
					pos: here.pos + 1,
					trail: same ? here.trail : [],
					screen: {},
				};
				writeEntry( arrived, 'replace', window.location.hash );
			}
			entryRef.current = arrived;
			setEntry( arrived );
			setRoute( next );
		};
		const listen = () => {
			const next = parseHash( window.location.hash );
			const saved = readEntry();
			const own = ownMove.current;
			ownMove.current = null;
			if ( own && 'return' === own.kind ) {
				// Back on the guarded screen after a way out it has not agreed to yet: now ask.
				own.then();
				return;
			}
			const leaving = 'allowed' !== own && guard.current && ! sameScreen( next, current.current );
			if ( ! leaving ) {
				arrive( next, saved );
				return;
			}
			// Return to the guarded screen's entry while its work is saved; go on once it is.
			const delta = saved && 'number' === typeof saved.pos ? entryRef.current.pos - saved.pos : -1;
			if ( ! delta ) {
				arrive( next, saved );
				return;
			}
			// The guard is asked once the return has landed, so its own move never mixes with it.
			const ask = guard.current;
			ownMove.current = {
				kind: 'return',
				then: () => ask( next ).then( ( ok ) => {
					if ( ok ) {
						ownMove.current = 'allowed';
						window.history.go( -delta );
					}
				} ),
			};
			window.history.go( delta );
		};
		window.addEventListener( 'popstate', listen );
		return () => window.removeEventListener( 'popstate', listen );
	}, [] );

	const go = ( next, options ) => {
		const hash = routeHash( next );
		const here = entryRef.current;
		let moved;
		if ( options.replace ) {
			moved = { ...here, screen: readScreen() };
			writeEntry( moved, 'replace', hash );
		} else if ( window.location.hash !== hash ) {
			const same = sameScreen( next, current.current );
			moved = {
				pos: here.pos + 1,
				// Choices within a screen keep the screens behind it, and its own state.
				trail: same ? here.trail : here.trail.concat( [ { route: current.current, pos: here.pos } ] ).slice( -20 ),
				screen: same ? readScreen() : {},
			};
			writeEntry( moved, 'push', hash );
		}
		if ( moved ) {
			entryRef.current = moved;
			setEntry( moved );
		}
		setRoute( parseHash( hash ) );
	};

	const navigate = useCallback( ( next, options = {} ) => {
		if ( guard.current && ! options.force && ! sameScreen( next, current.current ) ) {
			return guard.current( next ).then( ( ok ) => {
				if ( ok ) {
					go( next, options );
				}
				return ok;
			} );
		}
		go( next, options );
		return Promise.resolve( true );
	}, [] );

	const setGuard = useCallback( ( next ) => {
		guard.current = next;
	}, [] );

	const top = entry.trail.length ? entry.trail[ entry.trail.length - 1 ] : null;
	const backTo = top ? top.route : { name: 'home', place: null };
	const goBack = () => {
		const here = entryRef.current;
		const behind = here.trail.length ? here.trail[ here.trail.length - 1 ] : null;
		const leave = () => {
			if ( behind && 'number' === typeof behind.pos && behind.pos < here.pos ) {
				// The browser's own back to that entry: it holds the screen as it was, with the
				// screens behind it.
				ownMove.current = 'allowed';
				window.history.go( behind.pos - here.pos );
				return;
			}
			// Nothing to go back to in this tab's history (opened at this address): this entry
			// becomes the screen behind, without a new entry.
			const target = behind ? behind.route : { name: 'home', place: null };
			const moved = { pos: here.pos, trail: here.trail.slice( 0, -1 ), screen: {} };
			writeEntry( moved, 'replace', routeHash( target ) );
			entryRef.current = moved;
			setEntry( moved );
			setRoute( parseHash( routeHash( target ) ) );
		};
		if ( guard.current && ! sameScreen( backTo, current.current ) ) {
			return guard.current( backTo ).then( ( ok ) => {
				if ( ok ) {
					leave();
				}
				return ok;
			} );
		}
		leave();
		return Promise.resolve( true );
	};
	const back = {
		route: backTo,
		label: t( BACK_LABELS[ backTo.name ] || BACK_LABELS.home ),
		go: goBack,
	};

	return [ route, navigate, setGuard, back ];
}

export default function App() {
	const [ route, navigate, setGuard, back ] = useRoute();
	const [ overview, setOverview ] = useState( null );
	const [ failure, setFailure ] = useState( null );
	useTooltips();

	// Only the latest request counts: an older, slower answer must not overwrite a newer one.
	// A quiet load (the window came back) keeps the screen as it is when it fails.
	const latest = useRef( 0 );
	const fetchOverview = useCallback( ( quiet ) => {
		latest.current += 1;
		const request = latest.current;
		// A quiet load says nothing when it fails: no error window over what the user is doing.
		return Api.overview( quiet ? { silent: true } : {} ).then( ( result ) => {
			if ( request !== latest.current ) {
				return result;
			}
			if ( result.ok ) {
				setEditorBlocks( result.data.blocks );
				setOverview( result.data );
				setFailure( null );
			} else if ( ! quiet ) {
				setFailure( result );
			}
			return result;
		} );
	}, [] );
	const load = useCallback( () => fetchOverview( false ), [] );

	useEffect( () => {
		load();
	}, [] );

	// Another tab may have published, undone or discarded a draft: when this window comes back,
	// every screen gets the overview again (which template each place uses, which have drafts)
	// before the previews draw again, so a place draws once, with the template it uses now.
	useEffect( () => setReturnLoader( () => fetchOverview( true ) ), [] );

	// Old addresses: show the new address for the same screen.
	useEffect( () => {
		if ( ! overview ) {
			return;
		}
		if ( 'explorer' === route.name ) {
			const card = ( overview.places || [] ).find( ( place ) => 'recipe:food' === place.id );
			const slug = card ? card.template : null;
			navigate( slug ? { name: 'editor', slug, panel: 'features' } : { name: 'home' }, { replace: true } );
		} else if ( route.legacy ) {
			navigate( route, { replace: true } );
		}
	}, [ overview, route ] );

	// The full-screen editor covers the admin: what is behind it cannot be reached either.
	useAdminInert( 'editor' === route.name );
	useEffect( () => {
		document.body.classList.toggle( 'wprm-te-editing', 'editor' === route.name );
		return () => document.body.classList.remove( 'wprm-te-editing' );
	}, [ route.name ] );

	// WordPress's "Skip to main content" link points at #wpbody-content: as an address it would
	// change the route. It moves to the screen's heading instead, and the route stays.
	useEffect( () => {
		const skip = ( event ) => {
			const link = event.target.closest && event.target.closest( 'a[href="#wpbody-content"]' );
			if ( ! link ) {
				return;
			}
			event.preventDefault();
			event.stopPropagation();
			const app = document.querySelector( '.wprm-te-app' );
			const target = app ? app.querySelector( 'h1' ) || app : document.getElementById( 'wpbody-content' );
			if ( target ) {
				if ( ! target.hasAttribute( 'tabindex' ) ) {
					target.setAttribute( 'tabindex', '-1' );
				}
				target.focus();
				target.scrollIntoView( { block: 'start' } );
			}
		};
		document.addEventListener( 'click', skip, true );
		return () => document.removeEventListener( 'click', skip, true );
	}, [] );

	// A new screen starts at its top, not at the place the last one was scrolled to. Choosing a
	// place on the first screen, a template in the Library or a panel in the editor stays put.
	const screen = route.name + ( 'editor' === route.name ? '/' + route.slug : '' );
	const firstScreen = useRef( true );
	useEffect( () => {
		if ( firstScreen.current ) {
			firstScreen.current = false;
			return;
		}
		window.scrollTo( 0, 0 );
		// The button that opened this screen is gone, so keyboard focus would fall back to the top
		// of the WordPress page. It goes to the new screen's heading instead (only when nothing else
		// took it), so the next Tab lands on the screen's first control.
		const active = document.activeElement;
		if ( active && active !== document.body && active !== document.documentElement ) {
			return;
		}
		const heading = document.querySelector( '.wprm-te-app h1' );
		if ( heading ) {
			if ( ! heading.hasAttribute( 'tabindex' ) ) {
				heading.setAttribute( 'tabindex', '-1' );
			}
			heading.focus( { preventScroll: true } );
		}
	}, [ screen ] );

	if ( failure ) {
		return (
			<div className="wprm-te-app wprm-te-message-screen">
				<p role="alert">{ failure.message || t( 'The Template Editor could not load.' ) }</p>
				<button type="button" className="button" onClick={ load }>{ t( 'Try again' ) }</button>
			</div>
		);
	}
	if ( ! overview ) {
		return <div className="wprm-te-app wprm-te-message-screen" role="status">{ t( 'Loading the Template Editor…' ) }</div>;
	}

	const props = { overview, navigate, back, reload: load, onOverviewChanged: load };
	switch ( route.name ) {
		case 'editor':
			return <EditorScreen { ...props } slug={ route.slug } panel={ route.panel } setLeaveGuard={ setGuard } />;
		case 'templates':
			return <Templates { ...props } route={ route } />;
		case 'whereUsed':
			return <WhereUsed { ...props } />;
		case 'shortcode':
			return <ShortcodeGenerator { ...props } id={ route.id } />;
		case 'explorer':
			return <div className="wprm-te-app wprm-te-message-screen" role="status">{ t( 'Opening the features…' ) }</div>;
		case 'home':
		default:
			return <Home { ...props } place={ route.place } />;
	}
}
