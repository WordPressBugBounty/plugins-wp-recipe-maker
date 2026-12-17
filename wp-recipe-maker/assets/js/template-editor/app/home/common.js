/**
 * Pieces the first screen, the gallery and the Library share: template groups, plan badges, the
 * page frame, and a read-only preview of a template with "Shown with".
 */
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import Api from '../../api';
import { parseTemplate } from '../../source';
import { t, T } from '../../i18n';
import { chooseExample, exampleRecipes, undoneMessage } from '../../schema/places';
import Canvas from '../canvas/Canvas';
import useFreshness from '../canvas/freshness';
import { ScaleNote, ShownWith } from '../editor/CanvasToolbar';
import Icon from '../Icon';
import useLatest from '../latest';

export const PLAN_NAMES = { premium: T( 'Premium' ), pro: T( 'Pro' ), elite: T( 'Elite' ) };

export const GROUPS = [
	{ id: 'own', title: T( 'Your own' ) },
	{ id: 'kitchen', title: T( 'From WPRM Kitchen' ) },
	{ id: 'theme', title: T( 'From your theme' ) },
	{ id: 'builtin', title: T( 'Built-in' ) },
];

/**
 * Which group a template belongs to.
 *
 * @param {object} template Template from the overview.
 * @return {string} Group id.
 */
export function groupOf( template ) {
	if ( template.kitchen ) {
		return 'kitchen';
	}
	if ( 'database' === template.location ) {
		return 'own';
	}
	if ( template.custom ) {
		return 'theme';
	}
	return 'builtin';
}

/**
 * The names people use for the places on the first screen.
 */
export const PLACE_TITLES = {
	'recipe:food': T( 'Recipe card' ),
	'recipe:howto': T( 'How-to card' ),
	'recipe:other': T( 'Card for other recipes' ),
	'print:food': T( 'Print' ),
	'print:howto': T( 'Print for how-to cards' ),
	'print:other': T( 'Print for other recipes' ),
	'snippet:food': T( 'Top-of-post buttons' ),
	'roundup:food': T( 'Roundup item' ),
	'favorites:food': T( 'Favorites card' ),
};

/**
 * The one Free / Premium / Pro / Elite label, shown beside a name (never on a picture).
 *
 * @param {object} props { plan, showFree }: "free" only shows with showFree (Kitchen designs,
 *                       which can be either), as most templates are free.
 * @return {JSX.Element|null} Label.
 */
export function PlanBadge( { plan, showFree = false } ) {
	if ( ! plan || ( 'free' === plan && ! showFree ) ) {
		return null;
	}
	return <span className={ `wprm-te-plan wprm-te-plan-${ plan }` }>{ 'free' === plan ? t( 'Free' ) : t( PLAN_NAMES[ plan ] || plan ) }</span>;
}

export const HELP_URL = 'https://help.bootstrapped.ventures/article/53-template-editor';

/**
 * Help with templates, opening in a new tab.
 *
 * @param {object} props { compact: icon only }.
 * @return {JSX.Element} Link.
 */
export function HelpLink( { compact = false } ) {
	return (
		<a className={ compact ? 'wprm-te-tool wprm-te-help-link' : 'wprm-te-help-link' } href={ HELP_URL } target="_blank" rel="noopener noreferrer" aria-label={ t( 'Help with templates (opens in a new tab)' ) } data-wprm-te-tip={ t( 'Help with templates (opens in a new tab)' ) }>
			<Icon name="help" size={ compact ? 18 : 16 } />
			<span className={ compact ? 'wprm-te-tool-label' : '' }>{ t( 'Help' ) }</span>
		</a>
	);
}

/**
 * Page frame for the screens outside the editor.
 *
 * @param {object} props { title, subtitle, back, actions, children, className, help (show Help) }.
 * @return {JSX.Element} Page.
 */
export function Page( { title, subtitle, back, actions, children, className = '', help = true } ) {
	return (
		<div className={ `wprm-te-app wprm-te-page ${ className }` }>
			<header className="wprm-te-page-header">
				{ back && (
					<button type="button" className="button wprm-te-page-back" onClick={ back.onClick }>
						<Icon name="back" size={ 16 } /> { back.label }
					</button>
				) }
				<h1>{ title }</h1>
				{ subtitle && <span className="wprm-te-page-subtitle">{ subtitle }</span> }
				<div className="wprm-te-page-actions">{ actions }{ help && <HelpLink /> }</div>
			</header>
			{ children }
		</div>
	);
}

/**
 * Give an element the room from where it starts down to the bottom of the window, above what
 * WordPress keeps under the page (the page's padding and the footer): as --wprm-te-fill on the
 * element, kept up to date when the window, the admin menu or anything above it changes.
 *
 * @param {object} ref Ref of the element.
 * @param {number} minimum Fewest pixels: below that the page scrolls instead.
 */
export function useFillHeight( ref, minimum = 360 ) {
	useLayoutEffect( () => {
		const element = ref.current;
		if ( ! element ) {
			return undefined;
		}
		const holder = document.getElementById( 'wpbody-content' );
		const measure = () => {
			const rect = element.getBoundingClientRect();
			// What is under the element does not depend on its height: padding and the footer's room.
			const below = holder ? Math.max( 0, holder.getBoundingClientRect().bottom - rect.bottom ) : 0;
			const height = Math.max( minimum, Math.floor( window.innerHeight - ( rect.top + window.scrollY ) - below ) );
			if ( element.style.getPropertyValue( '--wprm-te-fill' ) !== `${ height }px` ) {
				element.style.setProperty( '--wprm-te-fill', `${ height }px` );
			}
		};
		measure();
		window.addEventListener( 'resize', measure );
		let observer = null;
		let frame = null;
		if ( 'undefined' !== typeof ResizeObserver ) {
			// A new fill height can resize both observed parents. Write outside the delivery cycle.
			observer = new ResizeObserver( () => {
				if ( null === frame ) {
					frame = window.requestAnimationFrame( () => {
						frame = null;
						measure();
					} );
				}
			} );
			observer.observe( element.parentElement || element );
			if ( holder ) {
				observer.observe( holder );
			}
		}
		return () => {
			window.removeEventListener( 'resize', measure );
			if ( observer ) {
				observer.disconnect();
			}
			if ( null !== frame ) {
				window.cancelAnimationFrame( frame );
			}
		};
	}, [] );
}

/**
 * The template whose canvas address a preview loads: any template of the same kind of place will
 * do (the page is loaded empty and filled by rendering). A WPRM Kitchen design ("kitchen:<id>")
 * has no address of its own, so a template of the site of that kind lends its.
 *
 * @param {string} slug Template slug or design reference.
 * @param {string} place Kind of place.
 * @return {string} Slug of a template.
 */
export function addressSlug( slug, place ) {
	if ( 0 !== String( slug ).indexOf( 'kitchen:' ) ) {
		return slug;
	}
	const templates = Object.values( ( window.wprm_admin_template && window.wprm_admin_template.templates ) || {} );
	const type = 'recipe' === place ? 'recipe' : place;
	const found = templates.find( ( template ) => template.type === type && ! template.premium ) || templates.find( ( template ) => template.type === type ) || templates[ 0 ];
	return found ? found.slug : slug;
}

// One empty object for "no site styles", so a preview's render does not change with every screen render.
const NO_SITE_STYLES = Object.freeze( {} );

/**
 * The width of a post's content column in the theme (0 when it sets none).
 *
 * @return {number} Width in pixels.
 */
export function postWidth() {
	const data = window.wprm_admin_template || {};
	return parseInt( data.content_width, 10 ) || 0;
}

// The room the theme keeps beside a post's column (its page padding), once measured: the same
// on every preview of the page, so later ones are drawn at the right width at once.
let themeSides = null;

/**
 * The width to draw a desktop preview at, so the card is exactly as wide as the theme's content
 * column: null while the room is wide enough, otherwise the column plus the theme's padding
 * beside it (the picture is then scaled down to the room, never squeezed).
 *
 * @param {number|null} room Room for the frame.
 * @return {Array} [ width|null, onCardRoom( cardRoom, frameWidth ) for the Canvas ].
 */
export function useDesktopWidth( room ) {
	const post = postWidth();
	const [ sides, setSides ] = useState( themeSides );
	const onCardRoom = useCallback( ( cardRoom, frameWidth ) => {
		if ( ! post || ! frameWidth || cardRoom >= post ) {
			return;
		}
		// Squeezed: what the frame has beyond the card is the theme's padding at this width.
		const measured = Math.max( 0, Math.round( frameWidth - cardRoom ) );
		if ( null === themeSides || measured > themeSides ) {
			themeSides = measured;
			setSides( measured );
		}
	}, [ post ] );
	const needed = post ? post + ( sides || 0 ) : 0;
	return [ post && room && room < needed ? needed : null, onCardRoom ];
}

/**
 * A read-only preview of a template, published or draft, with a recipe.
 *
 * The frame is loaded once and kept: another template, recipe or source is drawn into it, and the
 * old picture stays until the new one is ready. The card is drawn exactly as wide as a post of the
 * theme shows it, and scaled down when the room is narrower, so it is never clipped and never
 * squeezed narrower than readers see it.
 *
 * "Your draft" is looked up each time it is chosen (and again after changes elsewhere): a draft
 * discarded in another tab is never shown, and a lookup that fails says so.
 *
 * @param {object} props { slug, place, recipeId, source: published|draft, width, title, onScale:
 *                       told { scale, width } while drawn smaller than its real width, else null }.
 * @return {JSX.Element} Preview.
 */
export function TemplatePreview( { slug, place, recipeId, source = 'published', width = null, title, onScale = null } ) {
	const [ address, setAddress ] = useState( null );
	// The draft shown: { slug, status: loading|ready|missing|failed, draft, failure }.
	const [ draftState, setDraftState ] = useState( null );
	const [ failure, setFailure ] = useState( null );
	const box = useRef( null );
	const [ room, setRoom ] = useState( 0 );
	const freshness = useFreshness();
	// What the frame was last asked to draw: kept while a draft is on its way.
	const last = useRef( null );
	const drawFreshness = useRef( freshness );
	const lastShown = useRef( {} ); // place => what that layer was last asked to draw.

	// Any template's canvas address will do: the page is loaded empty and filled by rendering. One
	// page per kind of place; another kind loads its page under the one shown, which stays on top
	// until the new one has its first picture.
	const [ layers, setLayers ] = useState( [] ); // [ { place, address } ], the last one is the newest.
	const [ drawnLayer, setDrawnLayer ] = useState( null ); // The layer whose picture is shown.
	const drawnRef = useRef( null );
	drawnRef.current = drawnLayer;
	// The newest page could not be drawn (its page did not load, or the render failed): its
	// message with Try again goes over the picture shown, not under it.
	const [ failedLayer, setFailedLayer ] = useState( null );
	useEffect( () => {
		if ( layers.length && layers[ layers.length - 1 ].place === place ) {
			return undefined;
		}
		// Back to the kind whose picture is shown: drop what was on its way.
		const shownLayer = drawnRef.current;
		if ( shownLayer && shownLayer.place === place && layers.includes( shownLayer ) ) {
			setLayers( [ shownLayer ] );
			return undefined;
		}
		let stopped = false;
		setFailure( null );
		Api.urls( addressSlug( slug, place ), { place } ).then( ( result ) => {
			if ( stopped ) {
				return;
			}
			if ( result.ok ) {
				setAddress( result.data.canvasUrl );
				// Keep only the layer that is shown under the new one: a layer that never drew
				// (A → B → C before B is in) would cover the picture with an empty page.
				setLayers( ( list ) => list.filter( ( layer ) => layer === drawnRef.current && layer.place !== place ).concat( [ { place, address: result.data.canvasUrl } ] ) );
			} else {
				setFailure( result );
			}
		} );
		return () => {
			stopped = true;
		};
	}, [ place ] );

	useEffect( () => {
		if ( 'draft' !== source ) {
			setDraftState( null );
			return undefined;
		}
		let stopped = false;
		// The same draft looked up again keeps its picture meanwhile; another one waits under the
		// picture that is shown.
		setDraftState( ( current ) => ( current && current.slug === slug && 'ready' === current.status ? current : { slug, status: 'loading' } ) );
		Api.open( slug ).then( ( result ) => {
			if ( stopped ) {
				return;
			}
			if ( result.ok && result.data.draft ) {
				const doc = parseTemplate( result.data.draft );
				setDraftState( { slug, status: 'ready', fresh: freshness, draft: { doc, content: { name: result.data.draft.name, fonts: result.data.draft.fonts || [] }, siteStyles: result.data.draft.siteStyles || NO_SITE_STYLES } } );
			} else if ( result.ok ) {
				setDraftState( { slug, status: 'missing' } );
			} else {
				setDraftState( { slug, status: 'failed', failure: result } );
			}
		} );
		return () => {
			stopped = true;
		};
	}, [ slug, source, freshness ] );

	useEffect( () => {
		const element = box.current;
		if ( ! element || 'undefined' === typeof ResizeObserver ) {
			return undefined;
		}
		const observer = new ResizeObserver( () => setRoom( element.clientWidth ) );
		observer.observe( element );
		setRoom( element.clientWidth );
		return () => observer.disconnect();
	}, [ !! address ] );

	const [ desktopWidth, onCardRoom ] = useDesktopWidth( room );
	// Drawn wider than the room and scaled down: the bar around the preview says so.
	const scaledWidth = ( width || desktopWidth ) && room && ( width || desktopWidth ) > room ? ( width || desktopWidth ) : null;
	useEffect( () => {
		if ( onScale ) {
			onScale( scaledWidth ? { scale: room / scaledWidth, width: scaledWidth } : null );
		}
	}, [ scaledWidth, room ] );

	if ( failure ) {
		return <p className="wprm-te-muted" role="alert">{ failure.message || t( 'The preview could not be shown.' ) }</p>;
	}
	if ( ! address ) {
		return <div className="wprm-te-preview-loading" role="status">{ t( 'Loading the preview…' ) }</div>;
	}
	const draftNow = 'draft' === source && draftState && draftState.slug === slug ? draftState : null;
	const draft = draftNow && 'ready' === draftNow.status ? draftNow.draft : null;
	// "Your draft" that is not there: said instead of showing another picture under that name.
	const draftProblem = 'draft' === source && draftNow && ( 'missing' === draftNow.status || 'failed' === draftNow.status ) ? draftNow : null;
	let shown = { slug, recipeId, place, draft };
	if ( 'draft' === source && ! draft && last.current ) {
		// The draft is on its way: keep the picture that is shown.
		shown = last.current;
	}
	last.current = shown;
	// When the canvas draws again after a change elsewhere: at once for what readers see; for a
	// draft once it has been looked up again, so a changed draft draws once, the new one.
	if ( 'draft' !== source ) {
		drawFreshness.current = freshness;
	} else if ( draft && 'number' === typeof draftNow.fresh ) {
		drawFreshness.current = draftNow.fresh;
	}

	const drawnWidth = width || desktopWidth;
	const newest = layers.length ? layers[ layers.length - 1 ] : null;
	// Each page draws only templates of its own kind of place: while the page for another kind
	// is on its way, the one shown keeps what it has.
	if ( newest && shown.place === newest.place ) {
		lastShown.current[ newest.place ] = shown;
	}
	return (
		<div className={ `wprm-te-preview-box${ draftProblem ? ' has-problem' : '' }` } ref={ box }>
			{ draftProblem && (
				<div className="wprm-te-preview-problem" role="alert">
					<Icon name="warning" />
					<span>{ 'missing' === draftProblem.status ? t( 'This template has no draft any more: it was published or discarded.' ) : ( draftProblem.failure && draftProblem.failure.message ) || t( 'Your draft could not be loaded.' ) }</span>
				</div>
			) }
			{ layers.map( ( layer ) => {
				const isNewest = layer === newest;
				const what = lastShown.current[ layer.place ];
				if ( ! what ) {
					return null;
				}
				// The shown page stays on top until the newest one has drawn its first picture.
				const onTop = ! isNewest && drawnLayer !== newest;
				if ( ! isNewest && ! onTop ) {
					return null;
				}
				return (
					<div key={ layer.place } className={ `wprm-te-preview-layer${ onTop ? ' is-old' : '' }${ isNewest && failedLayer === layer ? ' is-failed' : '' }` }>
						<Canvas
							slug={ what.slug }
							canvasUrl={ layer.address }
							doc={ what.draft ? what.draft.doc : null }
							content={ what.draft ? what.draft.content : null }
							siteStyles={ what.draft ? what.draft.siteStyles : NO_SITE_STYLES }
							recipeId={ what.recipeId }
							place={ layer.place }
							width={ drawnWidth }
							fitTo={ room || null }
							editable={ false }
							frameLabel={ title || t( 'Template preview' ) }
							onCardRoom={ width ? null : onCardRoom }
							freshness={ drawFreshness.current }
							onFailed={ isNewest ? () => setFailedLayer( layer ) : undefined }
							onRetry={ isNewest ? () => setFailedLayer( null ) : undefined }
							onRendered={ isNewest ? () => {
								setFailedLayer( null );
								setDrawnLayer( layer );
								setLayers( ( list ) => ( list.length > 1 && list[ list.length - 1 ] === layer ? [ layer ] : list ) );
							} : undefined }
						/>
					</div>
				);
			} ) }
		</div>
	);
}

/**
 * The scale of a preview, kept for its bar: [ scale or null, onScale for TemplatePreview ].
 *
 * @return {Array} State.
 */
export function usePreviewScale() {
	const [ scale, setScale ] = useState( null );
	const onScale = useCallback( ( next ) => setScale( ( current ) => ( next && current && Math.round( next.scale * 100 ) === Math.round( current.scale * 100 ) && next.width === current.width ? current : next ) ), [] );
	return [ scale, onScale ];
}

/**
 * "Shown at 84%" for a preview's bar, while it is drawn smaller than readers see it.
 *
 * @param {object} props { scale: from usePreviewScale() }.
 * @return {JSX.Element|null} Note.
 */
export function PreviewScale( { scale } ) {
	return scale ? <ScaleNote scale={ scale.scale } width={ scale.width } long /> : null;
}

/**
 * "Shown with" for the screens outside the editor: remembers the choice on the server.
 *
 * @param {object} props { recipes, recipeType (of the places shown), onRecipes }.
 * @return {JSX.Element} Picker.
 */
export function RecipePicker( { recipes, recipeType = 'food', onRecipes } ) {
	const latest = useLatest();
	const choose = ( recipeId ) => {
		onRecipes( chooseExample( recipes, recipeType, recipeId ) );
		latest( Api.chooseRecipe( recipeId, recipeType ) ).then( ( result ) => {
			if ( result.ok ) {
				onRecipes( result.data );
			}
		} );
	};
	return <ShownWith recipes={ exampleRecipes( recipes, recipeType ) } onRecipe={ choose } />;
}

/**
 * The place kind a template type is shown in.
 *
 * @param {string} type Template type.
 * @return {string} Place kind for the canvas.
 */
export const placeForType = ( type ) => ( [ 'snippet', 'roundup', 'favorites' ].includes( type ) ? type : 'recipe' );

/**
 * A notice after a publication from these screens, with "Undo this publication".
 *
 * @param {object} props { publication, message, onUndone, onDismiss }.
 * @return {JSX.Element} Notice.
 */
export function PublicationNotice( { publication, message, onUndone, onDismiss } ) {
	const [ failure, setFailure ] = useState( null );
	const [ busy, setBusy ] = useState( false );
	const [ undone, setUndone ] = useState( null );
	const box = useRef( null );
	// The window that published has closed and gives focus back to the button that opened it;
	// the notice takes it, so the next Tab reaches "Undo this publication".
	useEffect( () => {
		const timer = setTimeout( () => box.current && box.current.focus(), 60 );
		return () => clearTimeout( timer );
	}, [ publication && publication.id ] );
	const undo = () => {
		setBusy( true );
		Api.undo( publication.id ).then( ( result ) => {
			setBusy( false );
			if ( result.ok ) {
				setUndone( undoneMessage( result.data, result.data.places || [] ) );
				onUndone( result.data );
			} else {
				setFailure( result );
			}
		} );
	};
	return (
		<div ref={ box } tabIndex={ -1 } className={ `wprm-te-notice ${ undone && undone.kept ? 'is-warning' : 'is-success' }` } role="status">
			<Icon name={ undone && undone.kept ? 'warning' : 'check' } />
			<span>
				{ undone ? undone.message : message }
				{ failure && <><br />{ failure.message || t( 'The publication could not be undone.' ) }</> }
			</span>
			{ ! failure && ! undone && <button type="button" className="button button-compact" disabled={ busy } onClick={ undo }>{ t( 'Undo this publication' ) }</button> }
			<button type="button" className="wprm-te-icon-button" aria-label={ t( 'Dismiss' ) } onClick={ onDismiss }><Icon name="close" size={ 14 } /></button>
		</div>
	);
}
