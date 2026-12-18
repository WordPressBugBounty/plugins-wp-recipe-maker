/**
 * Templates: one page for every template (the site's own, the built-in ones, the ones from the
 * theme and from WPRM Kitchen) and the Kitchen designs this site has not installed yet. It took the
 * place of the gallery ("Browse other templates") and the Library.
 *
 * Cards in one grid, filtered by kind (recipe card, top-of-post buttons, …), by where they come
 * from, and by name. The chosen card shows on the right: what uses it, what can be done with it
 * (use it for a place, customize, full preview, duplicate, rename, export, save to Kitchen,
 * delete), and the template drawn with one of the site's recipes.
 *
 * Opened from a place of the first screen ("Browse other templates"), the page chooses for that
 * place: its kind is preselected and "Use for …" uses it there, through a review. Browsing never
 * changes the site.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';

import Api from '../../api';
import { t, T, tn } from '../../i18n';
import { exampleRecipes, inSentence, placeName, placesShowing, summarizePlaces } from '../../schema/places';
import PlacesReviewDialog from '../dialogs/PlacesReviewDialog';
import { useScreenState } from '../historyState';
import Icon from '../Icon';
import usePopover from '../popovers';
import { planUseFor } from '../editor/Editor';
import { groupOf, GROUPS, Page, PLACE_TITLES, PlanBadge, PreviewScale, PublicationNotice, RecipePicker, TemplatePreview, placeForType, usePreviewScale } from './common';
import ImportDialog from './ImportDialog';
import { kitchenData, kitchenDesignCards, KitchenDesignActions, KitchenLinks, KitchenRelease } from './Kitchen';
import { DeleteDialog, DuplicateDialog, ExportDialog, NewTemplateDialog, RenameDialog, TYPE_NAMES } from './LibraryDialogs';
import PreviewWindow from './PreviewWindow';
import Thumbnail from './Thumbnail';

const KIND_FILTERS = [ 'all', 'recipe', 'snippet', 'roundup', 'favorites' ];

const SOURCE_FILTERS = [
	{ id: 'all', label: T( 'All' ) },
	{ id: 'own', label: T( 'Yours' ) },
	{ id: 'builtin', label: T( 'Built-in' ) },
	{ id: 'theme', label: T( 'From your theme' ) },
	{ id: 'kitchen', label: T( 'WPRM Kitchen' ) },
];

/**
 * The place a template of a type is first used for.
 *
 * @param {string} type Template type.
 * @return {string} Place id.
 */
const mainPlace = ( type ) => `${ placeForType( type ) }:food`;

/**
 * What uses a template: the places that show it, and the posts and saved roundup lists that name it
 * themselves. "Not used anywhere" only when both are known to be empty.
 *
 * @param {Array} used Places that show the template.
 * @param {object|undefined} references { posts, lists, postsPartial } or undefined while looking.
 * @return {JSX.Element|string} Text.
 */
export function usageText( used, references ) {
	const chosen = references ? references.posts.length + references.lists.length : 0;
	const posts = references ? references.posts.length : 0;
	const lists = references ? references.lists.length : 0;
	const parts = [];
	if ( posts ) {
		parts.push( tn( posts, '%count% post chooses it', '%count% posts choose it' ) );
	}
	if ( lists ) {
		parts.push( tn( lists, '%count% saved roundup list chooses it', '%count% saved roundup lists choose it' ) );
	}
	if ( references && references.postsPartial ) {
		parts.push( t( 'more posts may choose it (there are too many to check them all)' ) );
	}
	if ( used.length ) {
		return <><strong>{ t( 'Used for:' ) }</strong> { summarizePlaces( used ) }{ parts.length ? `; ${ parts.join( ', ' ) }` : '' }</>;
	}
	if ( ! references ) {
		return t( 'No place uses it by default. Looking for posts that choose it…' );
	}
	if ( ! chosen && ! references.postsPartial ) {
		return t( 'Not used anywhere on your site.' );
	}
	return t( 'No place uses it by default; %uses%.', { uses: parts.join( ', ' ) } );
}

/**
 * Free or Premium, for a Kitchen design (which can be either) or a template (Premium only).
 *
 * @param {object} props { item }.
 * @return {JSX.Element|null} Label.
 */
function ItemPlan( { item } ) {
	if ( item.design ) {
		return <PlanBadge plan={ item.premium ? 'premium' : 'free' } showFree />;
	}
	return item.premium ? <PlanBadge plan="premium" /> : null;
}

/**
 * The page.
 *
 * @param {object} props { overview, navigate, back, route, onOverviewChanged }.
 * @return {JSX.Element} Screen.
 */
export default function Templates( { overview, navigate, back, route, onOverviewChanged } ) {
	const templates = overview.templates || [];
	const allPlaces = overview.places || [];
	const drafts = overview.drafts || {};
	const { kitchen } = kitchenData();

	// Choosing for a place: the place, and the kind of template it shows.
	const place = route.place ? ( allPlaces.find( ( entry ) => entry.id === route.place ) || allPlaces.find( ( entry ) => entry.id === `${ route.place }:food` ) || null ) : null;
	const opened = route.slug ? templates.find( ( template ) => template.slug === route.slug ) : null;
	const kind = place ? place.templateType : ( route.kind || ( opened ? opened.type : 'all' ) );
	const recipeType = ( place && place.recipeType ) || 'food';
	const placeTitle = ( entry ) => inSentence( t( PLACE_TITLES[ entry.id ] || entry.label ) );

	// Kept in the page's history entry: back from the editor, the filter and the search are as they
	// were. A new visit (from the first screen, for a place) starts with "All" and no search.
	const [ source, setSource ] = useScreenState( 'source', 'all' );
	const [ query, setQuery ] = useScreenState( 'query', '' );
	// A template just made here (a copy, an import, a new blank one) to show and select once the
	// overview has it, also after the editor it opened in.
	const [ reveal, setReveal ] = useScreenState( 'reveal', null );
	const [ recipes, setRecipes ] = useState( overview.recipes || { chosen: 'demo', names: {} } );
	const [ scale, onScale ] = usePreviewScale();
	const [ details, setDetails ] = useState( false );
	const [ dialog, setDialog ] = useState( route.importing ? { name: 'import' } : null );
	const [ previewing, setPreviewing ] = useState( null );
	const [ published, setPublished ] = useState( null );
	const [ toast, setToast ] = useState( null );

	useEffect( () => {
		if ( route.importing ) {
			setDialog( { name: 'import' } );
		}
	}, [ route.importing ] );

	const names = Object.fromEntries( templates.map( ( template ) => [ template.slug, template.name ] ) );
	// The designs: the page's list at once, then Kitchen's catalog as the server has it (a copy,
	// fetched again when old). Without an answer the page's list stays, silently.
	const [ designList, setDesignList ] = useState( null );
	useEffect( () => {
		let stopped = false;
		Api.kitchenDesigns().then( ( result ) => {
			if ( ! stopped && result.ok && result.data && Array.isArray( result.data.designs ) ) {
				setDesignList( result.data.designs );
			}
		} );
		return () => {
			stopped = true;
		};
	}, [] );
	// Counts the designs added here: an added design leaves the list (kitchenDesignCards() reads the
	// page's templates, which adding updates).
	const [ added, setAdded ] = useState( 0 );
	// The template a design became, to bring into view once the list shows it.
	const addedSlug = useRef( null );
	const designs = useMemo( () => kitchenDesignCards( designList ), [ designList, added ] );
	const hasTheme = templates.some( ( template ) => 'theme' === groupOf( template ) );
	const words = query.trim().toLowerCase();
	const matches = ( item ) => ( 'all' === kind || item.type === kind ) && ( ! words || item.name.toLowerCase().includes( words ) );

	// Cards in groups: the site's own, from Kitchen, the theme's, built-in, and last the Kitchen
	// designs that are not on the site yet (shown with "All" and "WPRM Kitchen").
	const groups = GROUPS.map( ( group ) => ( { ...group, items: templates.filter( ( template ) => groupOf( template ) === group.id && matches( template ) ) } ) )
		.concat( [ { id: 'designs', title: T( 'More designs in WPRM Kitchen' ), items: designs.filter( matches ) } ] )
		.filter( ( group ) => group.items.length && ( 'all' === source || source === group.id || ( 'kitchen' === source && 'designs' === group.id ) ) );
	const items = groups.reduce( ( list, group ) => list.concat( group.items ), [] );
	const [ group ] = groups;
	const ordered = items.filter( ( item ) => ! item.design );

	// What the place (or the template's first place) shows now.
	const currentFor = ( template ) => {
		const shownIn = place || allPlaces.find( ( entry ) => entry.id === mainPlace( template.type ) );
		return shownIn ? templates.find( ( entry ) => entry.slug === shownIn.template ) || null : null;
	};
	const placeTemplate = place ? templates.find( ( template ) => template.slug === place.template ) || null : null;
	const selected = items.find( ( item ) => item.slug === route.slug ) ||
		( placeTemplate && items.find( ( item ) => item.slug === placeTemplate.slug ) ) ||
		ordered[ 0 ] || items[ 0 ] || null;

	// Full preview shows the card as the list has it now: when Kitchen's answer replaces the page's
	// list, the same design (same slug) with its live drawing.
	const previewItem = previewing ? items.find( ( item ) => item.slug === previewing.slug ) || previewing : null;

	const routeWith = ( changes ) => ( { name: 'templates', kind: route.kind, place: route.place, slug: route.slug, ...changes } );
	const select = ( item ) => navigate( routeWith( { slug: item.slug } ), { replace: true } );
	const chooseKind = ( next ) => navigate( { name: 'templates', kind: next, place: null, slug: null }, { replace: true } );
	const changed = ( message, nextSlug = null ) => {
		setDialog( null );
		setToast( message );
		if ( nextSlug ) {
			setReveal( nextSlug );
		}
		onOverviewChanged();
	};

	// Show the new template: drop a source filter, search or kind that would hide it, and select it.
	useEffect( () => {
		const made = reveal ? templates.find( ( template ) => template.slug === reveal ) : null;
		if ( ! made ) {
			return;
		}
		if ( 'all' !== source && groupOf( made ) !== source ) {
			setSource( 'all' );
		}
		if ( words && ! made.name.toLowerCase().includes( words ) ) {
			setQuery( '' );
		}
		setReveal( null );
		const kindShows = 'all' === kind || made.type === kind;
		navigate( kindShows ? routeWith( { slug: made.slug } ) : { name: 'templates', kind: 'all', place: null, slug: made.slug }, { replace: true } );
	}, [ reveal, templates ] );
	// An address that names a template (typed, or a link) shows that template: a source filter or
	// a search that would hide it is dropped.
	useEffect( () => {
		const named = route.slug ? templates.find( ( template ) => template.slug === route.slug ) || designs.find( ( design ) => design.slug === route.slug ) : null;
		if ( ! named || items.some( ( item ) => item.slug === named.slug ) ) {
			return;
		}
		const sourceShows = 'all' === source || ( named.design ? 'kitchen' === source : groupOf( named ) === source );
		if ( ! sourceShows ) {
			setSource( 'all' );
		}
		if ( words && ! named.name.toLowerCase().includes( words ) ) {
			setQuery( '' );
		}
	}, [ route.slug ] );
	// A design added to the site: it shows among the site's templates, selected.
	const designAdded = ( answer ) => {
		setPreviewing( null );
		setAdded( ( count ) => count + 1 );
		addedSlug.current = answer.slug;
		changed( answer.added ? t( '%name% is added to your site. Use it or customize it like any other template.', { name: answer.name } ) : t( '%name% is already on your site.', { name: answer.name } ), answer.slug );
	};
	const customize = ( template ) => {
		setPreviewing( null );
		if ( place && template.slug !== place.template ) {
			planUseFor( template.slug, place.id );
		}
		navigate( { name: 'editor', slug: template.slug } );
	};
	const useFor = ( template ) => {
		const usePlace = place || allPlaces.find( ( entry ) => entry.id === mainPlace( template.type ) );
		if ( usePlace ) {
			setDialog( { name: 'use', template, place: usePlace } );
		}
	};

	// Posts and saved roundup lists that name the selected template themselves (read from post
	// content, one template at a time), so "not used" is only said when that is true.
	const [ references, setReferences ] = useState( {} );
	const selectedSlug = selected && ! selected.design ? selected.slug : null;
	// The template the preview shows: while a Kitchen design is selected, the last template stays
	// drawn (hidden), so going back to it needs no new frame.
	// A design of Kitchen's catalog is drawn live in the same frame.
	const previewed = useRef( null );
	const live = ( item ) => !! item && ( ! item.design || !! item.reference );
	if ( live( selected ) ) {
		previewed.current = selected;
	} else if ( previewed.current && ! templates.concat( designs ).some( ( item ) => item.slug === previewed.current.slug ) ) {
		previewed.current = null;
	}
	useEffect( () => {
		if ( ! details || ! selectedSlug ) {
			return undefined;
		}
		let stopped = false;
		Api.places( { template: selectedSlug } ).then( ( result ) => {
			if ( ! stopped && result.ok && result.data.references ) {
				setReferences( ( all ) => ( { ...all, [ selectedSlug ]: result.data.references } ) );
			}
		} );
		return () => {
			stopped = true;
		};
	}, [ details, selectedSlug, overview ] );

	// Only the gallery scrolls independently. Keep its position when returning to the
	// top of a new preview, without jumping past the filters when already at the top.
	const side = useRef( null );
	const grid = useRef( null );
	const templateDialog = ( name ) => setDialog( { name, template: selected } );
	const previewTop = ( selecting = true ) => {
		const panel = side.current;
		const gallery = grid.current;
		const stacked = 'sticky' !== getComputedStyle( gallery ).position;
		if ( ( selecting && stacked ) || panel.getBoundingClientRect().top < gallery.getBoundingClientRect().top ) {
			panel.scrollIntoView( { block: 'start' } );
		}
	};

	// The grid's selected card stays in view when the page opens on it.
	useEffect( () => {
		const card = grid.current ? grid.current.querySelector( '.wprm-te-tcard.is-on' ) : null;
		if ( card && card.scrollIntoView ) {
			card.scrollIntoView( { block: 'nearest' } );
		}
	}, [] );
	// A design just added: its card, now among the site's templates.
	useEffect( () => {
		if ( ! addedSlug.current || route.slug !== addedSlug.current ) {
			return;
		}
		const card = grid.current ? grid.current.querySelector( '.wprm-te-tcard.is-on' ) : null;
		if ( card && card.scrollIntoView ) {
			card.scrollIntoView( { block: 'nearest' } );
			addedSlug.current = null;
		}
	}, [ route.slug, templates ] );

	const kindTitle = place ? placeName( place ) : '';
	const go = ( target ) => ( event ) => {
		event.preventDefault();
		navigate( target );
	};

	return (
		<Page
			className="wprm-te-templates"
			title={ t( 'Templates' ) }
			subtitle={ place ? t( 'For: %place%', { place: kindTitle } ) : t( 'Every template on your site, and more in WPRM Kitchen' ) }
			back={ { label: back.label, onClick: back.go } }
			actions={ (
				<>
					<a href="#/where-used" onClick={ go( { name: 'whereUsed' } ) }>{ t( 'Where templates are used' ) }</a>
					<button type="button" className="button" onClick={ () => setDialog( { name: 'import' } ) }><Icon name="upload" size={ 16 } /> { t( 'Import' ) }</button>
					<button type="button" className="button" onClick={ () => setDialog( { name: 'new' } ) }><Icon name="plus" size={ 16 } /> { t( 'Start from a blank template' ) }</button>
				</>
			) }
		>
			{ published && (
				<PublicationNotice
					publication={ published.publication }
					message={ published.message }
					onUndone={ () => onOverviewChanged() }
					onDismiss={ () => setPublished( null ) }
				/>
			) }
			{ toast && (
				<div className="wprm-te-notice is-success" role="status">
					<Icon name="check" />
					<span>{ toast }</span>
					<button type="button" className="wprm-te-icon-button" aria-label={ t( 'Dismiss' ) } onClick={ () => setToast( null ) }><Icon name="close" size={ 14 } /></button>
				</div>
			) }
			{ place && (
				<div className="wprm-te-notice is-info wprm-te-choosing" role="status">
					<Icon name="info" />
					<span>
						<strong>{ t( 'Choosing a template for: %place%.', { place: kindTitle } ) }</strong>{ ' ' }
						{ placeTemplate ? t( 'It uses %name% now.', { name: placeTemplate.name } ) + ' ' : '' }
						{ t( 'Browsing changes nothing on your site: a template is only used after you review and publish it.' ) }
					</span>
					<button type="button" className="button button-compact" onClick={ () => chooseKind( 'all' ) }>{ t( 'Show all templates' ) }</button>
				</div>
			) }
			<div className="wprm-te-templates-toolbar">
				<div className="wprm-te-segmented" role="group" aria-label={ t( 'Kind of template' ) }>
					{ KIND_FILTERS.map( ( id ) => (
						<button key={ id } type="button" aria-pressed={ kind === id } className={ kind === id ? 'is-on' : '' } onClick={ () => chooseKind( id ) }>
							{ 'all' === id ? t( 'All kinds' ) : t( TYPE_NAMES[ id ] ) }
						</button>
					) ) }
				</div>
				<div className="wprm-te-segmented" role="group" aria-label={ t( 'Where they come from' ) }>
					{ SOURCE_FILTERS.filter( ( filter ) => 'theme' !== filter.id || hasTheme ).map( ( filter ) => (
						<button key={ filter.id } type="button" aria-pressed={ source === filter.id } className={ source === filter.id ? 'is-on' : '' } onClick={ () => setSource( filter.id ) }>
							{ t( filter.label ) }
						</button>
					) ) }
				</div>
			</div>
			<div className="wprm-te-templates-body">
				<div className="wprm-te-templates-gallery" ref={ grid }>
					<div className="wprm-te-gallery-heading">
						<h2>{ 1 === groups.length ? t( group.title ) : t( 'Templates' ) } <span className="wprm-te-muted">{ items.length }</span></h2>
						<div className="wprm-te-search">
							<Icon name="search" size={ 14 } />
							<input type="search" placeholder={ t( 'Search templates' ) } aria-label={ t( 'Search templates' ) } value={ query } onChange={ ( event ) => { setQuery( event.target.value ); previewTop( false ); } } />
						</div>
					</div>
					<div className="wprm-te-templates-grid-wrap">
						{ ! items.length && <p className="wprm-te-muted">{ t( 'No template found.' ) }</p> }
						{ groups.map( ( group ) => (
							<section key={ group.id } className="wprm-te-templates-group">
								{ groups.length > 1 && <h2>{ t( group.title ) } <span className="wprm-te-muted">{ group.items.length }</span></h2> }
								<ul className="wprm-te-templates-grid">
									{ group.items.map( ( item ) => (
										<li key={ item.slug }>
											<TemplateCard
												item={ item }
												on={ !! selected && selected.slug === item.slug }
												kind={ kind }
												place={ place }
												allPlaces={ allPlaces }
												drafts={ drafts }
												recipeId={ exampleRecipes( recipes, recipeType ).chosen }
												onSelect={ () => { select( item ); previewTop(); } }
												onOpen={ () => live( item ) && setPreviewing( item ) }
											/>
										</li>
									) ) }
								</ul>
								{ 'designs' === group.id && (
									<p className="wprm-te-templates-kitchen-note">{ t( 'These designs are not on this site yet. Add one and it shows here like your other templates.' ) }</p>
								) }
							</section>
						) ) }
						<p className="wprm-te-templates-kitchen"><KitchenLinks /></p>
					</div>
				</div>
				<aside ref={ side } tabIndex={ -1 } className="wprm-te-templates-side" aria-label={ selected ? selected.name : t( 'Template' ) }>
					{ selected && selected.design && <DesignDetails item={ selected } onPreview={ selected.reference ? () => setPreviewing( selected ) : null } onAdded={ designAdded } /> }
					{ selected && ! selected.design && (
						<TemplateDetails
							key={ selected.slug }
							template={ selected }
							place={ place }
							allPlaces={ allPlaces }
							drafts={ drafts }
							kitchen={ kitchen }
							placeTitle={ placeTitle }
							onUse={ useFor }
							onCustomize={ customize }
							onPreview={ () => setPreviewing( selected ) }
							onDialog={ templateDialog }
						/>
					) }
					{ selected && selected.design && ! selected.reference && <DesignInfo item={ selected } /> }
					{ /* One preview for every template: choosing another one draws it into the same frame. */ }
					{ ( ordered.length > 0 || previewed.current ) && (
						<div className={ `wprm-te-templates-preview${ ! live( selected ) ? ' is-hidden' : '' }` }>
							<div className="wprm-te-home-preview-bar">
								<button type="button" className="button-link wprm-te-details-toggle" aria-expanded={ details } onClick={ () => setDetails( ! details ) }>
									<Icon name="info" size={ 15 } /> { t( 'Template details' ) }
								</button>
								<span className="wprm-te-push" />
								<PreviewScale scale={ scale } />
								<RecipePicker recipes={ recipes } recipeType={ recipeType } onRecipes={ setRecipes } />
							</div>
							{ selected && ! selected.design && (
								<TemplateInfo
									template={ selected }
									place={ place }
									allPlaces={ allPlaces }
									references={ references[ selected.slug ] }
									open={ details }
									onDialog={ templateDialog }
									onWhereUsed={ () => navigate( { name: 'whereUsed' } ) }
								/>
							) }
							{ selected && selected.design && selected.reference && details && <DesignInfo item={ selected } /> }
							<div className="wprm-te-home-canvas">
								{ previewed.current && (
									<TemplatePreview fullHeight slug={ previewed.current.slug } place={ placeForType( previewed.current.type ) } recipeId={ exampleRecipes( recipes, recipeType ).chosen } title={ previewed.current.name } onScale={ onScale } />
								) }
							</div>
							{ selected && selected.design && selected.needsPremium && (
								<p className="wprm-te-templates-preview-note">{ t( 'This design uses WP Recipe Maker Premium features, which this preview leaves out.' ) }</p>
							) }
							<button type="button" className="button-link wprm-te-preview-top" onClick={ () => { previewTop(); side.current.focus( { preventScroll: true } ); } }><Icon name="chevronUp" size={ 16 } /> { t( 'Back to preview top' ) }</button>
						</div>
					) }
				</aside>
			</div>
			{ previewItem && (
				<PreviewWindow
					template={ previewItem }
					templates={ previewItem.design ? items.filter( live ).filter( ( item ) => item.design ) : ordered }
					current={ currentFor( previewItem ) }
					recipes={ exampleRecipes( recipes, recipeType ) }
					onClose={ () => setPreviewing( null ) }
					onUse={ ( template ) => {
						setPreviewing( null );
						useFor( template );
					} }
					onCustomize={ customize }
					onAdded={ designAdded }
					onOther={ ( template ) => {
						select( template );
						setPreviewing( template );
					} }
				/>
			) }
			{ dialog && 'use' === dialog.name && (
				<PlacesReviewDialog
					title={ t( 'Use %name% for %place%', { name: dialog.template.name, place: placeTitle( dialog.place ) } ) }
					places={ { [ dialog.place.id ]: dialog.template.slug } }
					names={ names }
					allPlaces={ allPlaces }
					description={ t( '%name% used for %place%', { name: dialog.template.name, place: placeName( dialog.place ) } ) }
					onClose={ () => setDialog( null ) }
					onPublished={ ( data ) => {
						setPublished( { publication: data.publication, message: t( 'Published. Readers now see %name% on your %place%.', { name: dialog.template.name, place: placeTitle( dialog.place ) } ) } );
						setDialog( null );
						onOverviewChanged();
					} }
				/>
			) }
			{ dialog && 'import' === dialog.name && (
				<ImportDialog
					overview={ overview }
					onClose={ () => {
						setDialog( null );
						if ( route.importing ) {
							navigate( { name: 'templates', kind: 'all' }, { replace: true } );
						}
					} }
					onAdded={ ( added ) => changed( t( 'Imported. The template is in your templates and used nowhere yet.' ), added ) }
				/>
			) }
			{ dialog && 'new' === dialog.name && <NewTemplateDialog type={ 'all' === kind ? 'recipe' : kind } onClose={ () => setDialog( null ) } onCreated={ ( created ) => { setReveal( created ); onOverviewChanged(); navigate( { name: 'editor', slug: created } ); } } /> }
			{ dialog && 'duplicate' === dialog.name && <DuplicateDialog template={ dialog.template } onClose={ () => setDialog( null ) } onDuplicated={ ( copy ) => changed( t( 'Duplicated. The copy is used nowhere yet.' ), copy ) } /> }
			{ dialog && 'rename' === dialog.name && <RenameDialog template={ dialog.template } onClose={ () => setDialog( null ) } onRenamed={ ( result ) => changed( result.draft ? t( 'The new name is in your draft. It is used once you publish.' ) : t( 'Renamed.' ) ) } /> }
			{ dialog && 'export' === dialog.name && <ExportDialog template={ dialog.template } onClose={ () => setDialog( null ) } /> }
			{ dialog && 'delete' === dialog.name && (
				<DeleteDialog
					template={ dialog.template }
					overview={ overview }
					onClose={ () => setDialog( null ) }
					onDeleted={ () => {
						changed( t( '%name% was deleted.', { name: dialog.template.name } ) );
						navigate( routeWith( { slug: null } ), { replace: true } );
					} }
				/>
			) }
		</Page>
	);
}

/**
 * A card in the grid: the template's picture (or a Kitchen design's catalog picture), its name
 * with a Free or Premium label beside it, and a line about it.
 *
 * @param {object} props { item, on, kind, place, allPlaces, drafts, recipeId, onSelect, onOpen }.
 * @return {JSX.Element} Card.
 */
function TemplateCard( { item, on, kind, place, allPlaces, drafts, recipeId, onSelect, onOpen } ) {
	const picturePlace = placeForType( item.type );
	const isRecipe = 'recipe' === picturePlace;
	const picture = useRef( null );
	useEffect( () => {
		picture.current.scrollTop = 0;
	}, [ on, recipeId ] );

	// The button keeps keyboard focus, including while its selected picture scrolls.
	const scrollPicture = ( event ) => {
		if ( event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ) {
			return;
		}
		const box = picture.current;
		const steps = { ArrowUp: -40, ArrowDown: 40, PageUp: -box.clientHeight, PageDown: box.clientHeight, Home: -box.scrollHeight, End: box.scrollHeight };
		const before = box.scrollTop;
		if ( steps[ event.key ] ) {
			box.scrollTop += steps[ event.key ];
			if ( before !== box.scrollTop ) {
				event.preventDefault();
			}
		}
	};
	let about = '';
	if ( item.design ) {
		about = t( 'In WPRM Kitchen' );
	} else if ( place && item.slug === place.template ) {
		about = t( 'Used here now' );
	} else {
		const used = placesShowing( allPlaces, item.slug ).filter( ( entry ) => entry.available );
		if ( used.length ) {
			about = t( 'Used for %places%', { places: summarizePlaces( used, 1 ) } );
		} else if ( 'all' === kind ) {
			about = t( TYPE_NAMES[ item.type ] || item.type );
		}
	}
	return (
		<button
			type="button"
			className={ `wprm-te-tcard${ on ? ' is-on' : '' }${ item.design ? ' is-design' : '' }` }
			aria-pressed={ on }
			aria-label={ item.name }
			aria-description={ [ item.design ? ( item.premium ? t( 'Premium' ) : t( 'Free' ) ) : ( item.premium ? t( 'Premium' ) : '' ), about ].filter( Boolean ).join( ', ' ) || undefined }
			onClick={ onSelect }
			onDoubleClick={ onOpen }
			onKeyDown={ on && isRecipe ? scrollPicture : undefined }
		>
			<span ref={ picture } className={ `wprm-te-tcard-picture${ isRecipe ? ' is-recipe' : '' }` }>
				{ item.design && ! item.reference && <img src={ item.image } alt="" loading="lazy" /> }
				{ item.design && item.reference && <Thumbnail template={ { slug: item.reference, name: item.name, revision: item.release } } place={ picturePlace } fullCard={ isRecipe } recipeId={ recipeId } fallback={ item.image } failedNote={ false } /> }
				{ ! item.design && <Thumbnail template={ item } place={ picturePlace } fullCard={ isRecipe } recipeId={ recipeId } /> }
			</span>
			{ on && <span className="wprm-te-tcard-check"><Icon name="check" size={ 14 } /></span> }
			<span className="wprm-te-tcard-text">
				<span className="wprm-te-tcard-title">
					<span className="wprm-te-tcard-name">{ item.name }</span>
					<ItemPlan item={ item } />
				</span>
				<span className="wprm-te-tcard-about">
					{ ! item.design && drafts[ item.slug ] && <span className="wprm-te-badge-draft">{ t( 'Draft' ) }</span> }
					{ ! item.design && item.brokenSlug && <Icon name="warning" size={ 14 } label={ t( 'Needs a fix' ) } /> }
					{ about && <span>{ about }</span> }
				</span>
			</span>
		</button>
	);
}

// Keep the name and primary actions visible while reading the recipe.
function TemplateDetails( { template, place, allPlaces, drafts, kitchen, placeTitle, onUse, onCustomize, onPreview, onDialog } ) {
	const [ menu, setMenu ] = useState( false );
	const trigger = useRef( null );
	const menuBox = usePopover( menu, () => setMenu( false ) );
	const openDialog = ( name ) => {
		setMenu( false );
		trigger.current.focus();
		onDialog( name );
	};
	const own = 'database' === template.location;
	const draft = drafts[ template.slug ];
	const usePlace = place || allPlaces.find( ( entry ) => entry.id === mainPlace( template.type ) );
	const canUse = template.available && usePlace && usePlace.available && usePlace.template !== template.slug && ( ! place || place.templateType === template.type );
	return (
		<section className="wprm-te-templates-details">
			<header className="wprm-te-library-details-header">
				<h2>{ template.name }</h2>
				<PlanBadge plan={ template.premium ? 'premium' : null } />
				{ draft && <span className="wprm-te-badge-draft">{ t( 'Draft' ) }</span> }
			</header>
			<div className="wprm-te-templates-actions">
				{ canUse && (
					<button type="button" className="button button-primary" onClick={ () => onUse( template ) }>{ t( 'Use for %place%', { place: placeTitle( usePlace ) } ) }</button>
				) }
				{ template.available && (
					<button type="button" className={ `button${ canUse ? '' : ' button-primary' }` } onClick={ () => onCustomize( template ) }>
						{ draft ? t( 'Resume your draft' ) : ( canUse && place ? t( 'Customize first' ) : t( 'Customize' ) ) }
					</button>
				) }
				<button type="button" className="button wprm-te-full-preview" aria-label={ t( 'Full preview' ) } onClick={ onPreview }><Icon name="eye" size={ 16 } /> <span>{ t( 'Full preview' ) }</span></button>
				{ ( template.available || own ) && (
					<div
						className="wprm-te-menu-wrap"
						ref={ menuBox }
						onBlur={ ( event ) => {
							if ( event.relatedTarget && ! event.currentTarget.contains( event.relatedTarget ) ) {
								setMenu( false );
							}
						} }
						onKeyDown={ ( event ) => {
							if ( 'Escape' === event.key ) {
								trigger.current.focus();
							}
						} }
					>
						<button type="button" className="button" ref={ trigger } aria-label={ t( 'More for this template' ) } aria-expanded={ menu } onClick={ () => setMenu( ! menu ) }>
							<Icon name="more" size={ 18 } />
						</button>
						{ menu && (
							<ul className="wprm-te-menu">
								{ template.available && <li><button type="button" onClick={ () => openDialog( 'duplicate' ) }><Icon name="duplicate" size={ 14 } /> { t( 'Duplicate' ) }</button></li> }
								{ own && <li><button type="button" onClick={ () => openDialog( 'rename' ) }><Icon name="pencil" size={ 14 } /> { t( 'Rename' ) }</button></li> }
								{ template.available && <li><button type="button" onClick={ () => openDialog( 'export' ) }><Icon name="download" size={ 14 } /> { t( 'Export' ) }</button></li> }
								{ own && kitchen.url && kitchen.connected && (
									<li><a href={ `${ kitchen.url }/app/templates?view=sites&site=${ encodeURIComponent( kitchen.connection_id ) }&slug=${ encodeURIComponent( template.slug ) }#template-${ encodeURIComponent( template.slug ) }` } target="_blank" rel="noopener noreferrer">
										{ t( 'Save to Kitchen' ) } <Icon name="external" size={ 12 } />
									</a></li>
								) }
								{ own && <li><button type="button" className="wprm-te-button-danger" onClick={ () => openDialog( 'delete' ) }><Icon name="trash" size={ 14 } /> { t( 'Delete' ) }</button></li> }
							</ul>
						) }
					</div>
				) }
			</div>
		</section>
	);
}

function TemplateInfo( { template, place, allPlaces, references, open, onDialog, onWhereUsed } ) {
	const used = placesShowing( allPlaces, template.slug ).filter( ( entry ) => entry.available );
	const group = GROUPS.find( ( entry ) => entry.id === groupOf( template ) ) || GROUPS[ 3 ];
	return (
		<div className={ `wprm-te-template-info${ open ? ' is-open' : '' }` }>
			{ open && (
				<>
					<p className="wprm-te-templates-facts">
						<span>{ t( TYPE_NAMES[ template.type ] || template.type ) }</span>
						<span aria-hidden="true"> · </span>
						<span>{ t( group.title ) }</span>
						<span aria-hidden="true"> · </span>
						<code className="wprm-te-slug" data-wprm-te-tip={ t( 'Template slug, for shortcodes and code' ) }>{ template.slug }</code>
					</p>
					<p className="wprm-te-library-used">{ usageText( used, references ) }</p>
					{ ! place && (
						<p className="wprm-te-templates-where">
							<button type="button" className="button-link" onClick={ onWhereUsed }>{ t( 'Choose the places it is used for' ) }</button>
						</p>
					) }
				</>
			) }
			{ ! template.available && (
				<div className="wprm-te-notice is-warning" role="status">
					<Icon name="lock" />
					<span>{ t( 'This template comes with WP Recipe Maker Premium.' ) }</span>
					<a href="https://bootstrapped.ventures/wp-recipe-maker/get-the-plugin/" target="_blank" rel="noopener noreferrer">{ t( 'See the plans' ) } <Icon name="external" size={ 12 } /></a>
				</div>
			) }
			{ template.brokenSlug && (
				<div className="wprm-te-notice is-warning" role="status">
					<Icon name="warning" />
					<span>{ t( 'This template was made by an older version with a name that can break its styling. Duplicate it and use the copy instead.' ) }</span>
					<button type="button" className="button button-compact" onClick={ () => onDialog( 'duplicate' ) }>{ t( 'Duplicate to fix' ) }</button>
				</div>
			) }
			{ template.kitchen && <KitchenRelease key={ template.slug } slug={ template.slug } /> }
		</div>
	);
}

/**
 * A Kitchen design that is not on this site: what it is, and "Add to my site". A design of
 * Kitchen's catalog is drawn live in the preview below (and in Full preview); one without shows
 * its picture.
 *
 * @param {object} props { item, onPreview (null when it is not drawn live), onAdded }.
 * @return {JSX.Element} Details.
 */
function DesignDetails( { item, onPreview, onAdded } ) {
	return (
		<section className="wprm-te-templates-details is-design">
			<header className="wprm-te-library-details-header">
				<h2>{ item.name }</h2>
				<ItemPlan item={ item } />
			</header>
			<div className="wprm-te-templates-actions">
				<KitchenDesignActions item={ item } onAdded={ onAdded } />
				{ onPreview && <button type="button" className="button wprm-te-full-preview" aria-label={ t( 'Full preview' ) } onClick={ onPreview }><Icon name="eye" size={ 16 } /> <span>{ t( 'Full preview' ) }</span></button> }
			</div>
		</section>
	);
}

function DesignInfo( { item } ) {
	let about;
	if ( item.needsPremium ) {
		about = t( 'A premium design from WPRM Kitchen. It needs WP Recipe Maker Premium.' );
	} else if ( ! item.installable ) {
		about = t( 'A design from WPRM Kitchen. Once it can be added, it shows here, ready to use and customize like any other template.' );
	} else if ( item.connected ) {
		about = t( 'A design from WPRM Kitchen. Add it to your site and it shows here, ready to use and customize like any other template.' );
	} else {
		about = t( 'A design from WPRM Kitchen. To add it, connect this site to WPRM Kitchen once; it then shows here, ready to use and customize like any other template.' );
	}
	return (
		<div className="wprm-te-template-info is-open">
			<p className="wprm-te-templates-facts">
				<span>{ t( TYPE_NAMES[ item.type ] || 'Recipe card' ) }</span>
				<span aria-hidden="true"> · </span>
				<span>{ t( 'In WPRM Kitchen, not on this site yet' ) }</span>
			</p>
			{ item.description && <p className="wprm-te-templates-description">{ item.description }</p> }
			<p>{ about }</p>
			{ ! item.reference && (
				<div className="wprm-te-templates-design-picture">
					<img src={ item.image } alt={ t( 'Picture of %name%', { name: item.name } ) } />
				</div>
			) }
		</div>
	);
}
