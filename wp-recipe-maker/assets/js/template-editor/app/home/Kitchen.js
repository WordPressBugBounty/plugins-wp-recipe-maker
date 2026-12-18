/**
 * WPRM Kitchen on the Templates page, as it works today: the designs (shipped
 * with the plugin, nothing is requested to show it), the links to Kitchen, and the release notice
 * of an installed Kitchen template (public catalog metadata only, requested without cookies).
 */
import React, { useEffect, useState } from 'react';
import { KitchenConnectPanel } from 'Shared/KitchenConnect';
import RequestFailureInline from 'Shared/RequestFailureInline';

import Api from '../../api';
import { t } from '../../i18n';
import Dialog from '../Dialog';
import Icon from '../Icon';
import { PlanBadge } from './common';

/**
 * Kitchen data from the page.
 *
 * @return {object} { kitchen, designs, templates }.
 */
export function kitchenData() {
	const data = window.wprm_admin_template || {};
	return { kitchen: data.kitchen || {}, designs: data.kitchen_designs || [], templates: data.templates || {} };
}

/**
 * Links to Kitchen: browse, restore, or the page about Kitchen when the site is not connected.
 *
 * @return {JSX.Element|null} Links.
 */
export function KitchenLinks() {
	const { kitchen } = kitchenData();
	if ( ! kitchen.url ) {
		return kitchen.page_url ? <a href={ kitchen.page_url }>{ t( 'Get more templates with WPRM Kitchen' ) }</a> : null;
	}
	if ( ! kitchen.connected ) {
		return <a href={ kitchen.page_url }>{ t( 'Get more templates with WPRM Kitchen' ) }</a>;
	}
	return (
		<>
			<a href={ `${ kitchen.url }/app/templates?view=discover` } target="_blank" rel="noopener noreferrer">{ t( 'Browse Kitchen' ) } <Icon name="external" size={ 12 } /></a>
			<a href={ `${ kitchen.url }/app/templates?view=mine` } target="_blank" rel="noopener noreferrer">{ t( 'Restore from Kitchen' ) } <Icon name="external" size={ 12 } /></a>
		</>
	);
}

/**
 * The Kitchen designs this site has not installed: cards that lead to Kitchen. A design of
 * Kitchen's catalog has a reference ("kitchen:<templateId>") and is drawn live with the site's
 * recipes; one without shows its picture.
 *
 * @param {Array|null} list Designs (from the kitchen-designs route), or null for the page's.
 * @return {Array} { design: true, slug, templateId, reference, name, type, premium, image, description, needsPremium, installable, linkProps, connected }.
 */
export function kitchenDesignCards( list = null ) {
	const { kitchen, templates } = kitchenData();
	const designs = list || kitchenData().designs;
	if ( ! kitchen.url ) {
		return [];
	}
	const installed = Object.values( templates )
		.map( ( template ) => ( template.kitchen && template.kitchen.template_id ? template.kitchen.template_id : false ) )
		.filter( Boolean );
	const discoverUrl = `${ kitchen.url }/app/templates?view=discover`;
	return designs
		.filter( ( design ) => ! design.template_id || ! installed.includes( design.template_id ) )
		.map( ( design ) => {
			const url = design.template_id ? `${ discoverUrl }&template=${ encodeURIComponent( design.template_id ) }` : discoverUrl;
			return {
				design: true,
				// One identity from the start: a shipped design and the same design in Kitchen's catalog
				// are both "kitchen:<templateId>", so the selection, Full preview and the address stay on
				// it when the catalog's answer replaces the page's list.
				slug: design.reference || `kitchen:${ design.template_id || design.slug }`,
				templateId: design.template_id || '',
				reference: design.reference || null,
				name: design.name,
				type: design.type || 'recipe',
				premium: !! design.premium,
				image: design.image,
				description: design.description || '',
				release: design.release || '',
				needsPremium: !! design.needsPremium,
				// The site holds a package it can add (a design of the catalog copy); a shipped design is a picture only.
				installable: !! design.installable,
				// Connected: the design in Kitchen, in a new tab. Not connected: the page about Kitchen.
				linkProps: kitchen.connected ? { href: url, target: '_blank', rel: 'noopener noreferrer' } : { href: kitchen.page_url },
				connected: !! kitchen.connected,
			};
		} );
}

/**
 * Release notice for an installed Kitchen template.
 *
 * @param {object} props { slug }.
 * @return {JSX.Element|null} Notice.
 */
export function KitchenRelease( { slug } ) {
	const { kitchen, templates } = kitchenData();
	const template = templates[ slug ];
	const [ state, setState ] = useState( { status: 'loading', releases: null } );
	const templateId = template && template.kitchen ? template.kitchen.template_id : null;
	const versionId = template && template.kitchen ? template.kitchen.version_id : null;

	useEffect( () => {
		if ( ! templateId || ! kitchen.url ) {
			return undefined;
		}
		const controller = new AbortController();
		let active = true;
		const timer = setTimeout( () => controller.abort(), 8000 );
		fetch( `${ kitchen.url }/api/catalog/templates/${ encodeURIComponent( templateId ) }/releases?installedVersionId=${ encodeURIComponent( versionId ) }`, {
			credentials: 'omit',
			signal: controller.signal,
		} ).then( async ( response ) => {
			if ( 404 === response.status ) {
				return { status: 'private', releases: null };
			}
			if ( ! response.ok ) {
				throw new Error( 'Release check failed.' );
			}
			const releases = await response.json();
			const valid = ( release ) => release && 'string' === typeof release.id &&
				( null === release.releaseVersion || 'string' === typeof release.releaseVersion ) &&
				'string' === typeof release.releaseNotes && 'string' === typeof release.releasedAt &&
				/^[a-f0-9]{64}$/.test( release.checksum ) && 'string' === typeof release.algorithm;
			if ( ! valid( releases.latest ) || ( releases.installed && ! valid( releases.installed ) ) ) {
				throw new Error( 'Invalid releases.' );
			}
			return { status: 'ready', releases };
		} ).then( ( result ) => {
			if ( active ) {
				setState( result );
			}
		} ).catch( () => {
			if ( active ) {
				setState( { status: 'error', releases: null } );
			}
		} ).finally( () => clearTimeout( timer ) );
		return () => {
			active = false;
			clearTimeout( timer );
			controller.abort();
		};
	}, [ templateId, versionId ] );

	if ( ! templateId || ! kitchen.url ) {
		return null;
	}
	const { latest, installed } = state.releases || {};
	const label = ( release ) => release.releaseVersion || t( 'Saved %date%', { date: release.releasedAt.slice( 0, 10 ) } );
	const changed = installed && ( template.kitchenChecksum !== installed.checksum || template.kitchenAlgorithm !== installed.algorithm );
	const update = latest && installed && latest.id !== installed.id;
	const href = `${ kitchen.url }/app/templates?view=sites&site=${ encodeURIComponent( kitchen.connection_id ) }&slug=${ encodeURIComponent( slug ) }`;
	let text;
	if ( installed ) {
		text = changed ? t( 'Based on %release%, changed on this site.', { release: label( installed ) } ) : t( 'Installed: %release%', { release: label( installed ) } );
	} else if ( 'loading' === state.status ) {
		text = t( 'Checking Kitchen for updates…' );
	} else if ( 'error' === state.status ) {
		text = t( 'Could not check for updates. Your template still works.' );
	} else {
		text = t( 'Saved in Kitchen.' );
	}
	return (
		<div className={ `wprm-te-notice ${ update ? 'is-warning' : 'is-info' } wprm-te-kitchen-release` } role="status">
			<Icon name="info" />
			<span>
				{ text }
				{ update && (
					<>
						<br /><strong>{ t( 'Update available: %release%', { release: label( latest ) } ) }</strong>
						{ latest.releaseNotes && <span className="wprm-te-release-notes">{ latest.releaseNotes }</span> }
						<br />{ changed ? t( 'Keep your version, or install the new release next to it and compare before using it.' ) : t( 'Updating in Kitchen keeps where this template is used and saves an undo version first.' ) }
					</>
				) }
			</span>
			<a href={ href } target="_blank" rel="noopener noreferrer">{ update ? t( 'Review the update in Kitchen' ) : t( 'View in Kitchen' ) } <Icon name="external" size={ 12 } /></a>
		</div>
	);
}

/**
 * A design added to the site: from now on it is one of the site's templates, so it leaves the
 * designs and the page knows the site is connected.
 *
 * @param {object} answer { slug, name, templateId }.
 */
function rememberAdded( answer ) {
	const data = window.wprm_admin_template;
	if ( ! data ) {
		return;
	}
	data.kitchen = { ...( data.kitchen || {} ), connected: true };
	data.templates = data.templates || {};
	const before = data.templates[ answer.slug ] || {};
	data.templates[ answer.slug ] = {
		type: 'recipe',
		...before,
		slug: answer.slug,
		name: answer.name || before.name || answer.slug,
		kitchen: { ...( before.kitchen || {} ), template_id: answer.templateId },
	};
}

/**
 * "Connect to WPRM Kitchen" in the Template Editor's dialog frame (Shared/KitchenConnect.js has
 * the steps; Home's look step shows the same in the recipe editor's frame). Closing it while
 * waiting for WPRM Kitchen cancels the pairing, as Cancel does.
 *
 * @param {object} props { designName, onConnected, onClose }.
 * @return {JSX.Element} Dialog.
 */
export function KitchenConnectDialog( { designName = '', onConnected, onClose } ) {
	return (
		<KitchenConnectPanel designName={ designName } entryPoint="template_editor" onConnected={ onConnected }>
			{ ( { title, content, actions, waiting, cancel } ) => (
				<Dialog
					title={ title }
					size="small"
					className="wprm-te-kitchen-connect"
					onClose={ () => {
						if ( waiting ) {
							cancel();
						}
						onClose();
					} }
					actions={ actions }
				>
					{ content }
				</Dialog>
			) }
		</KitchenConnectPanel>
	);
}

/**
 * What can be done with a design that is not on this site: "Add to my site" (after connecting
 * to WPRM Kitchen when the site is not connected) and, for a connected site, the design in
 * Kitchen. A Premium design on a site without Premium only links to Kitchen, as before. A design the
 * site has no package for (shown from the shipped list) says it cannot be added right now.
 *
 * @param {object} props { item, hero, onAdded( answer ) }.
 * @return {JSX.Element} Buttons.
 */
export function KitchenDesignActions( { item, hero = false, onAdded } ) {
	const [ busy, setBusy ] = useState( false );
	const [ failure, setFailure ] = useState( null );
	const [ connecting, setConnecting ] = useState( false );
	const size = hero ? ' button-hero' : '';

	if ( item.needsPremium ) {
		return (
			<a className={ `button button-primary${ size }` } { ...item.linkProps }>
				{ item.connected ? t( 'Get it in WPRM Kitchen' ) : t( 'About WPRM Kitchen' ) }
				{ item.connected && <> <Icon name="external" size={ 12 } /></> }
			</a>
		);
	}

	// No package to add right now (WPRM Kitchen's catalog did not answer): nothing to connect for.
	if ( ! item.installable ) {
		return (
			<>
				<p className="wprm-te-muted wprm-te-kitchen-unavailable">{ t( '%name% cannot be added right now, because WPRM Kitchen did not answer. Try again later.', { name: item.name } ) }</p>
				{ item.connected && (
					<a className={ `button${ size }` } { ...item.linkProps }>{ t( 'View in WPRM Kitchen' ) } <Icon name="external" size={ 12 } /></a>
				) }
			</>
		);
	}

	const add = () => {
		setBusy( true );
		setFailure( null );
		Api.installKitchenDesign( item.templateId ).then( ( result ) => {
			setBusy( false );
			if ( ! result.ok || ! result.data || ! result.data.slug ) {
				setFailure( result );
				return;
			}
			rememberAdded( { ...result.data, templateId: item.templateId } );
			onAdded( result.data );
		} );
	};
	const start = () => {
		if ( item.connected ) {
			add();
		} else {
			setConnecting( true );
		}
	};

	return (
		<>
			<button type="button" className={ `button button-primary${ size }` } onClick={ start } disabled={ busy }>
				{ busy ? t( 'Adding %name%…', { name: item.name } ) : t( 'Add to my site' ) }
			</button>
			{ item.connected && (
				<a className={ `button${ size }` } { ...item.linkProps }>{ t( 'View in WPRM Kitchen' ) } <Icon name="external" size={ 12 } /></a>
			) }
			{ failure && (
				<div className="wprm-te-kitchen-add-failure">
					<RequestFailureInline failure={ failure.failure || failure } />
				</div>
			) }
			{ connecting && (
				<KitchenConnectDialog
					designName={ item.name }
					onClose={ () => setConnecting( false ) }
					onConnected={ () => {
						setConnecting( false );
						add();
					} }
				/>
			) }
		</>
	);
}
