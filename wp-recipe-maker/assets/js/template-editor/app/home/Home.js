/**
 * The first screen (mockup d1a): one large preview of the template readers see for a place, filled
 * with one of the site's recipes, "Customize" and "Browse other templates" under it, and the other
 * places in a short list beside it. Nothing here changes the site.
 */
import React, { useEffect, useState } from 'react';

import { t } from '../../i18n';
import { exampleRecipes, inSentence } from '../../schema/places';
import Icon from '../Icon';
import usePopover from '../popovers';
import { HELP_URL, Page, PLACE_TITLES, PlanBadge, PreviewScale, RecipePicker, TemplatePreview, placeForType, usePreviewScale } from './common';
import ImportDialog from './ImportDialog';
import { NewTemplateDialog } from './LibraryDialogs';
import Thumbnail from './Thumbnail';
import { KitchenConnectDialog } from './Kitchen';


/**
 * The places the first screen lists: the food recipe card, other recipe types and print where they
 * have a template of their own, and the other kinds of template.
 *
 * @param {Array} places Places from the overview.
 * @return {Array} Places.
 */
export function homePlaces( places ) {
	const byId = Object.fromEntries( places.map( ( place ) => [ place.id, place ] ) );
	const list = [];
	const add = ( id ) => byId[ id ] && list.push( byId[ id ] );
	add( 'recipe:food' );
	[ 'recipe:howto', 'recipe:other' ].forEach( ( id ) => {
		if ( byId[ id ] && byId[ id ].shownInSettings && byId[ 'recipe:food' ] && byId[ id ].template !== byId[ 'recipe:food' ].template ) {
			add( id );
		}
	} );
	[ 'print:food', 'print:howto', 'print:other' ].forEach( ( id ) => {
		if ( byId[ id ] && ! byId[ id ].follows && byId[ id ].shownInSettings ) {
			add( id );
		}
	} );
	[ 'snippet:food', 'roundup:food', 'favorites:food' ].forEach( add );
	return list;
}

// A Free user who upgrades gets the Premium invitation on their next visit.
function useKitchenInvitation( enabled, closeMenu ) {
	const { kitchen, personalized_templates: settings } = window.wprm_admin_template || {};
	const available = enabled && settings && kitchen && kitchen.url;
	const key = available && settings.notice_key + ( settings.premium ? '-premium' : '-free' );
	const [ connecting, setConnecting ] = useState( false );
	const [ visible, setVisible ] = useState( () => {
		try {
			return key && ! window.localStorage.getItem( key );
		} catch {
			return false;
		}
	} );
	useEffect( () => {
		if ( visible && key ) {
			try {
				window.localStorage.setItem( key, '1' );
			} catch {
				// Storage is optional. The More menu remains available.
			}
		}
	}, [ visible, key ] );
	if ( ! available ) {
		return {};
	}

	const { premium } = settings;
	const { url, connected, connection_id: id } = kitchen;
	const catalog = connected ? url + '/app/templates?view=discover' : url + '/templates';
	const browse = premium ? catalog : catalog + ( connected ? '&tier=free' : '?tier=free' );
	const request = url + '/app/templates/personalized' + ( id ? '?site=' + encodeURIComponent( id ) : '' );
	const connect = () => {
		closeMenu();
		setConnecting( true );
	};
	const onConnected = ( status ) => {
		kitchen.connected = true;
		kitchen.connection_id = status.connection?.id || '';
		setConnecting( false );
		setVisible( true );
	};

	return {
		menuItem: (
			<li>
				{ connected
					? <a href={ premium ? request : browse } target="_blank" rel="noopener noreferrer">{ premium ? t( 'Personalized templates' ) : t( 'Free templates in WPRM Kitchen' ) } <Icon name="external" size={ 12 } /></a>
					: <button type="button" onClick={ connect }>{ t( 'Connect to WPRM Kitchen' ) }</button> }
			</li>
		),
		notice: visible && (
			<div className="wprm-te-notice is-info wprm-te-kitchen-invitation">
				<Icon name="sparkles" />
				<span>
					<strong>{ premium ? t( 'Want a recipe card that matches your site?' ) : t( 'Try new free templates in WPRM Kitchen' ) }</strong>{ ' ' }
					{ premium
						? t( 'Pick your favorite layouts in WPRM Kitchen and get three personalized designs at no extra cost with Premium. Our team reviews each one.' )
						: t( 'Add a free recipe card and customize it here. With WP Recipe Maker Premium, you can also request three designs tailored to your site.' ) }
				</span>
				{ ! connected && <button type="button" className="button button-compact" onClick={ connect }>{ t( 'Connect to WPRM Kitchen' ) }</button> }
				{ connected && premium && <a className="button button-compact" href={ request } target="_blank" rel="noopener noreferrer">{ t( 'Request my designs' ) } <Icon name="external" size={ 12 } /></a> }
				<a className="button button-compact" href={ browse } target="_blank" rel="noopener noreferrer">{ premium ? t( 'Browse templates' ) : t( 'Browse free templates' ) } <Icon name="external" size={ 12 } /></a>
				<button type="button" className="button button-compact" onClick={ () => setVisible( false ) } aria-label={ t( 'Dismiss invitation' ) }><Icon name="close" size={ 14 } /></button>
			</div>
		),
		dialog: connecting && <KitchenConnectDialog onConnected={ onConnected } onClose={ () => setConnecting( false ) } />,
	};
}

/**
 * The first screen.
 *
 * @param {object} props { overview, navigate, place, onOverviewChanged }.
 * @return {JSX.Element} Screen.
 */
export default function Home( { overview, navigate, place: placeId, onOverviewChanged } ) {
	const places = homePlaces( overview.places || [] );
	const place = places.find( ( entry ) => entry.id === placeId ) || places[ 0 ];
	const [ recipes, setRecipes ] = useState( overview.recipes || { chosen: 'demo', names: {} } );
	const [ scale, onScale ] = usePreviewScale();
	const [ source, setSource ] = useState( 'published' );
	const [ menu, setMenu ] = useState( false );
	const [ dialog, setDialog ] = useState( null );
	const menuBox = usePopover( menu, () => setMenu( false ) );
	const templates = Object.fromEntries( ( overview.templates || [] ).map( ( template ) => [ template.slug, template ] ) );
	const legacy = 'legacy' === overview.templateMode;
	const invitation = useKitchenInvitation( ! legacy && !! place, () => setMenu( false ) );
	const go = ( route ) => ( event ) => {
		event.preventDefault();
		navigate( route );
	};

	if ( ! place ) {
		return <Page title={ t( 'Template Editor' ) }><p>{ t( 'No places to show templates in.' ) }</p></Page>;
	}

	const template = templates[ place.template ] || null;
	const hasDraft = template && overview.drafts && overview.drafts[ template.slug ];
	const title = t( PLACE_TITLES[ place.id ] || place.label );
	// A how-to card is shown with a how-to, as in the gallery and the editor.
	const recipeType = place.recipeType || 'food';
	const choose = ( id ) => {
		setSource( 'published' );
		navigate( { name: 'home', place: id }, { replace: true } );
	};
	const printPlace = ( overview.places || [] ).find( ( entry ) => 'print:food' === entry.id );
	const pdfPlace = ( overview.places || [] ).find( ( entry ) => 'pdf:food' === entry.id && entry.available && entry.shownInSettings );

	return (
		<Page
			help={ false }
			className="wprm-te-home"
			title={ t( 'Template Editor' ) }
			subtitle={ t( 'How your recipes look on your site' ) }
			actions={ (
				<>
					<a href="#/templates" onClick={ go( { name: 'templates', kind: 'all' } ) }>{ t( 'Templates' ) }</a>
					<a href="#/where-used" onClick={ go( { name: 'whereUsed' } ) }>{ t( 'Where templates are used' ) }</a>
					<button type="button" className="button" onClick={ () => setDialog( 'import' ) }><Icon name="upload" size={ 16 } /> { t( 'Import' ) }</button>
					<div className="wprm-te-menu-wrap" ref={ menuBox }>
						<button type="button" className="button" aria-expanded={ menu } aria-haspopup="true" onClick={ () => setMenu( ! menu ) }>{ t( 'More' ) } <Icon name="chevronDown" size={ 14 } /></button>
						{ menu && (
							<ul className="wprm-te-menu">
								<li><button type="button" onClick={ () => { setMenu( false ); setDialog( 'new' ); } }>{ t( 'Start from a blank template' ) }</button></li>
								<li><button type="button" onClick={ () => navigate( { name: 'shortcode' } ) }>{ t( 'Shortcode Generator' ) }</button></li>
								{ invitation.menuItem }
								<li><a href={ HELP_URL } target="_blank" rel="noopener noreferrer">{ t( 'Help with templates' ) } <Icon name="external" size={ 12 } /></a></li>
							</ul>
						) }
					</div>
				</>
			) }
		>
			{ invitation.notice }
			{ invitation.dialog }
			{ legacy && (
				<div className="wprm-te-notice is-warning" role="status">
					<Icon name="warning" />
					<span>{ t( 'Your site uses the legacy recipe templates (set in Settings), so readers do not see the templates below. You can still edit them.' ) }</span>
					<a className="button button-compact" href="admin.php?page=wprm_settings">{ t( 'Open the settings' ) }</a>
				</div>
			) }
			<div className="wprm-te-home-body">
				<nav className="wprm-te-home-places" aria-label={ t( 'Places' ) }>
					<ul>
						{ places.map( ( entry ) => {
							const entryTemplate = templates[ entry.template ];
							const off = ! entry.available;
							return (
								<li key={ entry.id }>
									<button type="button" className={ `wprm-te-home-place${ entry.id === place.id ? ' is-on' : '' }` } aria-current={ entry.id === place.id ? 'true' : undefined } onClick={ () => choose( entry.id ) }>
										{ entryTemplate && ! off ? (
											<Thumbnail className="wprm-te-home-place-icon" template={ entryTemplate } place={ placeForType( entryTemplate.type ) } recipeId={ exampleRecipes( recipes, entry.recipeType || 'food' ).chosen } />
										) : (
											<span className="wprm-te-home-place-icon" aria-hidden="true"><Icon name={ { recipe: 'text', print: 'print', snippet: 'link', roundup: 'list', favorites: 'star' }[ entry.kind ] || 'box' } /></span>
										) }
										<span className="wprm-te-home-place-text">
											<strong>{ t( PLACE_TITLES[ entry.id ] || entry.label ) }</strong>
											<span>{ off ? t( 'Needs another plan' ) : ( entryTemplate ? entryTemplate.name : entry.template || t( 'No template' ) ) }</span>
										</span>
										{ off && <PlanBadge plan={ entry.plan } /> }
										{ entryTemplate && overview.drafts && overview.drafts[ entryTemplate.slug ] && <span className="wprm-te-badge-draft">{ t( 'Draft' ) }</span> }
									</button>
								</li>
							);
						} ) }
					</ul>
					<p className="wprm-te-home-places-note">
						{ printPlace && printPlace.follows ? t( 'Print follows the recipe card.' ) + ' ' : '' }
						{ pdfPlace && templates[ pdfPlace.template ] ? t( 'PDF uses %name%.', { name: templates[ pdfPlace.template ].name } ) + ' ' : '' }
						<a href="#/where-used" onClick={ go( { name: 'whereUsed' } ) }>{ t( 'Where templates are used' ) }</a>
					</p>
				</nav>
				<section className="wprm-te-home-preview" aria-label={ t( 'Preview' ) }>
					<div className="wprm-te-home-preview-bar">
						<strong>{ title }</strong>
						<span>{ template ? template.name : place.template }</span>
						{ ! legacy && place.available && 'published' === source && <span className="wprm-te-badge-live">{ t( 'On your site' ) }</span> }
						{ /* A draft published or discarded in another tab: the choice stays until "What readers see" is chosen again. */ }
						{ ( hasDraft || 'draft' === source ) && (
							<div className="wprm-te-segmented" role="group" aria-label={ t( 'Show' ) }>
								<button type="button" aria-pressed={ 'published' === source } className={ 'published' === source ? 'is-on' : '' } onClick={ () => setSource( 'published' ) }>{ t( 'What readers see' ) }</button>
								<button type="button" aria-pressed={ 'draft' === source } className={ 'draft' === source ? 'is-on' : '' } onClick={ () => setSource( 'draft' ) }>{ t( 'Your draft' ) }</button>
							</div>
						) }
						<span className="wprm-te-push" />
						{ template && <PreviewScale scale={ scale } /> }
						<RecipePicker recipes={ recipes } recipeType={ recipeType } onRecipes={ setRecipes } />
					</div>
					<div className="wprm-te-home-canvas">
						{ template ? (
							<TemplatePreview slug={ template.slug } place={ placeForType( template.type ) } recipeId={ exampleRecipes( recipes, recipeType ).chosen } source={ source } title={ title } onScale={ onScale } />
						) : (
							<p className="wprm-te-muted">{ t( 'This place shows no template of the Template Editor.' ) }</p>
						) }
					</div>
					<div className="wprm-te-home-actions">
						{ template && (
							<button type="button" className="button button-primary" onClick={ () => navigate( { name: 'editor', slug: template.slug } ) }>
								{ hasDraft ? t( 'Resume your draft' ) : t( 'Customize %place%', { place: inSentence( title ) } ) }
							</button>
						) }
						<button type="button" className="button" onClick={ () => navigate( { name: 'templates', place: place.id } ) }>{ t( 'Browse other templates' ) }</button>
						<span className="wprm-te-home-actions-note">
							{ legacy
								? t( 'Readers see the legacy template now, not this one.' )
								: ( 'draft' === source ? t( 'This is your draft. Readers do not see it until you publish it.' ) : t( 'This is what readers see. Nothing changes for them until you publish.' ) ) }
						</span>
					</div>
				</section>
			</div>
			{ 'import' === dialog && <ImportDialog overview={ overview } onClose={ () => setDialog( null ) } onAdded={ ( slug ) => { onOverviewChanged(); navigate( { name: 'editor', slug } ); } } /> }
			{ 'new' === dialog && <NewTemplateDialog type={ template ? template.type : 'recipe' } onClose={ () => setDialog( null ) } onCreated={ ( slug ) => { onOverviewChanged(); navigate( { name: 'editor', slug } ); } } /> }
		</Page>
	);
}
