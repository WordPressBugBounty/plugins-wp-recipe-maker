/**
 * The preview window (mockup s-preview): a template on desktop, phone or print, with one or three
 * of the site's recipes (a usual one, a long title, one without a photo), next to the template the
 * place uses now if wanted. "Use this template" or "Customize first"; nothing changes on the site
 * until a review is published.
 */
import React, { useEffect, useState } from 'react';

import Api from '../../api';
import SwapFrame from '../canvas/SwapFrame';
import useFreshness from '../canvas/freshness';
import { t } from '../../i18n';
import Dialog from '../Dialog';
import Icon from '../Icon';
import { GROUPS, groupOf, PlanBadge, PreviewScale, TemplatePreview, placeForType, usePreviewScale } from './common';
import { KitchenDesignActions } from './Kitchen';
import { TYPE_NAMES } from './LibraryDialogs';

/**
 * The print page of a template with a recipe.
 *
 * @param {object} props { slug, recipeId, title }.
 * @return {JSX.Element} Frame.
 */
export function PrintPreview( { slug, recipeId, title } ) {
	const [ url, setUrl ] = useState( null );
	const [ none, setNone ] = useState( false );
	// A publication or Undo (here or in another tab) changes the print page: looked up and loaded
	// again, under the page shown, once per change.
	const freshness = useFreshness();
	useEffect( () => {
		// Only the answer for the template and recipe chosen last counts.
		let stopped = false;
		setNone( false );
		Api.urls( slug, { recipeId } ).then( ( result ) => {
			if ( stopped ) {
				return;
			}
			if ( result.ok && result.data.printUrl ) {
				// Appended as is: rewriting the query would encode the slash the print page reads.
				const found = result.data.printUrl;
				setUrl( freshness ? `${ found }${ -1 === found.indexOf( '?' ) ? '?' : '&' }wprm_fresh=${ freshness }` : found );
			} else {
				setNone( true );
			}
		} );
		return () => {
			stopped = true;
		};
	}, [ slug, recipeId, freshness ] );
	if ( none ) {
		return <p className="wprm-te-muted">{ t( 'This template has no print view.' ) }</p>;
	}
	// The page shown stays until the next one is in.
	return <SwapFrame src={ url } className="wprm-te-print-frame" title={ title } />;
}

/**
 * One column of the window: its name, "Shown at 84%" while the card is drawn smaller (print is
 * shown at its size), and the preview.
 *
 * @param {object} props { label, view, children: ( onScale ) => preview }.
 * @return {JSX.Element} Column.
 */
function PreviewColumn( { label, view, children } ) {
	const [ scale, onScale ] = usePreviewScale();
	return (
		<div className="wprm-te-preview-column">
			<h3>
				<span>{ label }</span>
				{ 'print' !== view && <PreviewScale scale={ scale } /> }
			</h3>
			<div className={ `wprm-te-preview-column-frame is-${ view }` }>
				{ children( onScale ) }
			</div>
		</div>
	);
}

/**
 * The window. For a WPRM Kitchen design (not on this site) its one action is the way to Kitchen,
 * and it has no print view: that comes with the template once it is installed.
 *
 * @param {object} props { template (or design), templates (to step through), current (template the place uses), recipes, onClose, onUse, onCustomize, onAdded (a design added to the site), onOther }.
 * @return {JSX.Element} Dialog.
 */
export default function PreviewWindow( { template, templates, current, recipes, onClose, onUse, onCustomize, onAdded, onOther } ) {
	const [ view, setView ] = useState( 'desktop' );
	const [ three, setThree ] = useState( false );
	const [ compare, setCompare ] = useState( false );
	const names = recipes.names || {};

	const recipeList = [];
	const add = ( id, label ) => {
		if ( id && ! recipeList.some( ( entry ) => String( entry.id ) === String( id ) ) ) {
			recipeList.push( { id, label } );
		}
	};
	add( recipes.chosen, names[ recipes.chosen ] || t( 'Demo recipe' ) );
	if ( three ) {
		if ( recipes.hasRecipes ) {
			add( recipes.usual, names[ recipes.usual ] );
			add( recipes.long, t( 'A long name' ) );
			add( recipes.noPhoto, t( 'A recipe without a photo' ) );
		}
		add( 'demo', t( 'Demo recipe' ) );
	}
	const shown = three ? recipeList.slice( 0, 3 ) : recipeList.slice( 0, 1 );
	const at = templates.findIndex( ( entry ) => entry.slug === template.slug );
	const previous = at > 0 ? templates[ at - 1 ] : null;
	const next = at >= 0 && at < templates.length - 1 ? templates[ at + 1 ] : null;
	// Phones are 375 wide; desktops next to each other are drawn at a usual content width and scaled down.
	const drawnWidth = 'phone' === view ? 375 : ( shown.length > 1 || ( compare && current && current.slug !== template.slug ) ? 760 : null );
	const comparing = compare && current && current.slug !== template.slug;
	const showingThree = three && ! comparing;
	const group = GROUPS.find( ( entry ) => entry.id === groupOf( template ) );

	// Columns are kept by their position, so stepping to another template or recipe draws into the
	// same frames. Print is a page of its own; the card stays loaded (hidden) under it.
	const column = ( slug, recipe, label, index ) => (
		<PreviewColumn key={ `column-${ index }` } label={ label } view={ view }>
			{ ( onScale ) => (
				<>
					<div className={ `wprm-te-preview-column-card${ 'print' === view ? ' is-hidden' : '' }` }>
						<TemplatePreview slug={ slug } place={ placeForType( template.type ) } recipeId={ recipe.id } title={ label } width={ drawnWidth } onScale={ onScale } />
					</div>
					{ 'print' === view && <PrintPreview slug={ slug } recipeId={ recipe.id } title={ label } /> }
				</>
			) }
		</PreviewColumn>
	);

	return (
		<Dialog
			title={ template.name }
			onClose={ onClose }
			size="full"
			className="wprm-te-preview-window"
		>
			<div className="wprm-te-preview-window-body">
				<div className="wprm-te-preview-stage">
					<div className="wprm-te-preview-toolbar">
						<div className="wprm-te-segmented" role="group" aria-label={ t( 'View' ) }>
							{ [ [ 'desktop', t( 'Desktop' ), 'desktop' ], [ 'phone', t( 'Phone' ), 'phone' ], [ 'print', t( 'Print' ), 'print' ] ]
								.filter( ( [ id ] ) => 'print' !== id || ( 'recipe' === template.type && ! template.design ) )
								.map( ( [ id, label, icon ] ) => (
									<button key={ id } type="button" aria-pressed={ view === id } className={ view === id ? 'is-on' : '' } onClick={ () => setView( id ) }><Icon name={ icon } /> { label }</button>
								) ) }
						</div>
						<div className="wprm-te-segmented" role="group" aria-label={ t( 'Recipes' ) }>
							{ /* Comparing shows one recipe in each card: the buttons say so, and three recipes stop the comparison. */ }
							<button type="button" aria-pressed={ ! showingThree } className={ ! showingThree ? 'is-on' : '' } onClick={ () => setThree( false ) }>{ t( 'One recipe' ) }</button>
							<button type="button" aria-pressed={ showingThree } className={ showingThree ? 'is-on' : '' } onClick={ () => {
								setThree( true );
								setCompare( false );
							} }>{ t( 'Three of your recipes' ) }</button>
						</div>
						<span className="wprm-te-push" />
						{ current && current.slug !== template.slug && (
							<button type="button" className={ `button button-compact wprm-te-toggle-button${ compare ? ' is-on' : '' }` } aria-pressed={ compare } onClick={ () => {
								setCompare( ! compare );
								setThree( false );
							} }>
								<Icon name="columns" size={ 14 } /> { compare ? t( 'Stop comparing' ) : t( 'Compare with %name%', { name: current.name } ) }
							</button>
						) }
					</div>
					<div className={ `wprm-te-preview-columns${ comparing ? ' is-comparing' : '' }` }>
						{ comparing
							? [ column( current.slug, shown[ 0 ], t( 'Now: %name%', { name: current.name } ), 0 ), column( template.slug, shown[ 0 ], template.name, 1 ) ]
							: shown.map( ( recipe, index ) => column( template.slug, recipe, recipe.label || t( 'Demo recipe' ), index ) ) }
					</div>
				</div>
				<aside className="wprm-te-preview-side">
					<p className="wprm-te-preview-badges">
						<span className="wprm-te-tag">{ template.design ? t( 'WPRM Kitchen' ) : t( group ? group.title : 'Built-in' ) }</span>
						<span className="wprm-te-tag">{ t( TYPE_NAMES[ template.type ] || template.type ) }</span>
						<PlanBadge plan={ template.premium ? 'premium' : null } />
					</p>
					{ template.design ? (
						<div className="wprm-te-preview-calm">
							<strong>{ t( 'In WPRM Kitchen, not on this site yet' ) }</strong>
							{ template.description && <p>{ template.description }</p> }
							{ template.needsPremium && <p>{ t( 'It needs WP Recipe Maker Premium.' ) }</p> }
							{ template.installable && ! template.needsPremium && <p>{ t( 'Add it to your site and it shows in your templates, ready to use and customize.' ) }</p> }
							{ template.needsPremium && <p>{ t( 'This design uses WP Recipe Maker Premium features, which this preview leaves out.' ) }</p> }
						</div>
					) : (
						<div className="wprm-te-preview-calm">
							<strong>{ t( 'Nothing changes on your site yet.' ) }</strong>
							<p>{ t( 'Use it as it is, or customize it first. Your current template stays in your library.' ) }</p>
						</div>
					) }
					<span className="wprm-te-push" />
					{ template.design && <KitchenDesignActions item={ template } hero onAdded={ onAdded } /> }
					{ template.design ? null : template.available ? (
						<>
							<button type="button" className="button button-primary button-hero" onClick={ () => onUse( template ) }>{ t( 'Use this template' ) }</button>
							<button type="button" className="button button-hero" onClick={ () => onCustomize( template ) }>{ t( 'Customize first' ) }</button>
						</>
					) : (
						<p>{ t( 'This template comes with WP Recipe Maker Premium.' ) } <a href="https://bootstrapped.ventures/wp-recipe-maker/get-the-plugin/" target="_blank" rel="noopener noreferrer">{ t( 'See the plans' ) }</a></p>
					) }
					<div className="wprm-te-preview-steps">
						{ previous ? <button type="button" className="button-link" onClick={ () => onOther( previous ) }>← { previous.name }</button> : <span /> }
						{ next && <button type="button" className="button-link" onClick={ () => onOther( next ) }>{ next.name } →</button> }
					</div>
				</aside>
			</div>
		</Dialog>
	);
}
