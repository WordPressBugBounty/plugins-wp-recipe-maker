/**
 * Site styles (mockup d6a): a few values every template can follow (accent color, text color,
 * heading font, body font). Changing one here is part of this template's draft and goes live
 * through its review, which lists every other template and place that changes with it. A template
 * can stop following the site styles as a whole, and a single value can keep its own.
 */
import React, { useEffect, useState } from 'react';

import Api from '../../api';
import { t, tn } from '../../i18n';
import { getProperties, serialize } from '../../source';
import { attributeValues, nameFromId, templateProperties } from '../../schema/properties';
import { attributeFollowers, effectiveValues, followAgainMark, followAttributeOp, isOptedOut, isValidValue, possibleRoles, roleFor, siteStylesReach, withOptOut } from '../../schema/site-styles';
import { describeNode } from '../../schema/describe';
import { inSentence, summarizePlaces } from '../../schema/places';
import { accentOnWhite, parseColor } from '../../schema/checks';
import { PropertyControl } from '../../controls';
import Icon from '../Icon';
import { useEditor } from './context';
import { controlContext } from './Inspector';

/**
 * A CSS color as the browser computes it, or null when it cannot be known here: a theme variable
 * the canvas did not resolve, currentColor, or not a color at all. A theme color is read from
 * the canvas (the swatches of the color control know what it shows).
 *
 * @param {string} value CSS color.
 * @param {Array} themeColors { value, shown } of the theme, from the canvas.
 * @return {object|null} Color, as parseColor() gives it.
 */
export function resolveColor( value, themeColors = [] ) {
	let clean = String( value || '' ).trim();
	if ( ! clean ) {
		return null;
	}
	if ( /var\(/i.test( clean ) ) {
		const theme = themeColors.find( ( entry ) => entry.value === clean );
		if ( ! theme || ! theme.shown || /var\(/i.test( theme.shown ) ) {
			return null;
		}
		clean = theme.shown;
	}
	if ( /^(currentcolor|inherit|initial|unset|revert|transparent)$/i.test( clean ) || 'undefined' === typeof document || ! document.body ) {
		return null;
	}
	const probe = document.createElement( 'span' );
	probe.style.color = clean;
	if ( ! probe.style.color ) {
		return null;
	}
	probe.hidden = true;
	document.body.appendChild( probe );
	const computed = window.getComputedStyle( probe ).color;
	probe.remove();
	return parseColor( computed );
}

/**
 * Under the accent color: a warning while the chosen color is hard to read as links on white or
 * behind white button text (round 7). The same sum and aim as the Checks panel. A polite status
 * region that is always there, so the warning is announced when it appears.
 *
 * @param {object} props { value, themeColors }.
 * @return {JSX.Element} Region.
 */
function AccentWarning( { value, themeColors } ) {
	const result = accentOnWhite( resolveColor( value, themeColors ) );
	return (
		<div className="wprm-te-accent-warning" role="status">
			{ result && result.hard && (
				<div className="wprm-te-notice is-warning">
					<Icon name="warning" size={ 16 } />
					<span>
						{ t( 'Links and white button text in this color will be hard to read.' ) }
						{ ' ' }
						<span className="wprm-te-muted">{ t( 'Try a darker shade.' ) }</span>
					</span>
				</div>
			) }
		</div>
	);
}

/**
 * The panel.
 *
 * @param {object} props { onClose, theme }.
 * @return {JSX.Element} Panel.
 */
export default function SiteStylesPanel( { onClose, theme = {} } ) {
	const editor = useEditor();
	const { doc, content, apply, change, opened } = editor;
	const roles = ( editor.siteStyles && editor.siteStyles.roles ) || {};
	const stored = ( editor.siteStyles && editor.siteStyles.values ) || {};
	const pending = content.siteStyles || {};
	const values = effectiveValues( stored, pending );
	const css = serialize( doc ).css;
	const optedOut = isOptedOut( css );
	const properties = templateProperties( getProperties( doc.css ) );
	// Block settings that follow a role (site_accent="button_color,…" on a shortcode, round 6).
	const data = ( window.wprm_admin_template && window.wprm_admin_template.shortcodes ) || {};
	const settingName = ( entry ) => {
		const options = data[ entry.shortcode ] && data[ entry.shortcode ][ entry.name ] ? data[ entry.shortcode ][ entry.name ] : {};
		return options.name || nameFromId( entry.name );
	};
	// The section a setting is in ("Adjustable Servings"): its header in the attribute list.
	const sectionOf = ( entry ) => {
		let header = '';
		for ( const [ name, options ] of Object.entries( data[ entry.shortcode ] || {} ) ) {
			if ( name === entry.name ) {
				break;
			}
			if ( options && 'header' === options.type ) {
				header = 'string' === typeof options.default ? options.default : nameFromId( name );
			}
		}
		return header;
	};
	const followers = attributeFollowers( doc.html, roles, data, attributeValues );
	const attributes = followers.map( ( entry ) => {
		let setting = settingName( entry );
		// Two settings of one block with one name (Ingredients: Button Accent of the servings and of
		// the unit conversion) say their section.
		const twin = followers.some( ( other ) => other !== entry && other.id === entry.id && settingName( other ) === setting );
		if ( twin && sectionOf( entry ) ) {
			setting = t( '%section%: %setting%', { section: sectionOf( entry ), setting } );
		}
		return { ...entry, label: t( '%block%, %setting%', { block: describeNode( doc.html, entry.id ).name, setting } ) };
	} );
	const context = controlContext( doc, theme );
	const [ use, setUse ] = useState( null );
	const [ invalid, setInvalid ] = useState( {} );

	useEffect( () => {
		Api.places( { followers: 1 } ).then( ( result ) => {
			if ( result.ok ) {
				setUse( result.data.siteStyleUse || {} );
			}
		} );
	}, [] );

	const setValue = ( role, value, meta = {} ) => {
		const definition = roles[ role ];
		if ( ! isValidValue( definition.type, value ) ) {
			setInvalid( { ...invalid, [ role ]: true } );
			return;
		}
		setInvalid( { ...invalid, [ role ]: false } );
		const next = { ...pending };
		const clean = String( value ).trim();
		if ( clean === ( stored[ role ] || '' ) ) {
			delete next[ role ];
		} else {
			next[ role ] = clean;
		}
		change( { siteStyles: next }, { label: t( 'Changed the site style %name%', { name: definition.name } ), mergeKey: `site:${ role }${ meta.typing ? ':typing' : '' }` } );
	};
	const takeBack = ( role ) => {
		const next = { ...pending };
		delete next[ role ];
		change( { siteStyles: next }, { label: t( 'Took back the change of %name%', { name: roles[ role ].name } ) } );
	};
	const follow = ( on ) => {
		apply( { type: 'setCss', text: withOptOut( css, on ) }, { label: on ? t( 'Follows the site styles again' ) : t( 'Stopped following the site styles' ) } );
	};
	const ownAttribute = ( entry ) => {
		const op = followAttributeOp( doc.html.nodes[ entry.id ], attributeValues( doc.html.nodes[ entry.id ] ), entry.name, entry.role, false );
		if ( op ) {
			apply( op, { label: t( '%name% keeps its own value', { name: entry.label } ) } );
		}
	};
	const ownValue = ( property, own, role ) => {
		apply( { type: 'setPropertyField', property: property.id, key: 'site', value: own ? 'none' : followAgainMark( property, role, roles ) }, {
			label: own ? t( '%name% keeps its own value', { name: property.name } ) : t( '%name% follows the site style', { name: property.name } ),
		} );
	};

	// What the site styles reach: the templates the site uses first, with why the others in use
	// do not change, then how many unused templates follow them too.
	const changedRoles = Object.keys( pending );
	const relevant = changedRoles.length ? changedRoles : Object.keys( roles );
	const current = {
		slug: opened.template.slug,
		name: opened.template.name,
		follows: optedOut ? [] : Object.keys( roles ).filter( ( role ) => properties.some( ( property ) => roleFor( property, roles ) === role ) || attributes.some( ( entry ) => entry.role === role ) ),
		declined: Object.fromEntries( Object.keys( roles ).map( ( role ) => [ role, optedOut ? 'opted-out' : ( properties.some( ( property ) => property.fields && 'none' === property.fields.site && possibleRoles( property, roles ).includes( role ) ) ? 'own-value' : null ) ] ).filter( ( [ , reason ] ) => reason ) ),
	};
	const reach = use ? siteStylesReach( { use, places: editor.overview.places || [], roles, relevant, current } ) : null;
	const styleNames = ( list ) => {
		const names = list.map( ( role ) => { const definition = roles[ role ]; return t( definition.name ).toLowerCase(); } );
		return names.length > 1 ? t( '%list% or %last%', { list: names.slice( 0, -1 ).join( ', ' ), last: names[ names.length - 1 ] } ) : names.join( '' );
	};
	const where = ( places ) => inSentence( summarizePlaces( places, 2 ) );
	const listNames = ( names ) => ( names.length > 1 ? t( '%list% and %last%', { list: names.slice( 0, -1 ).join( ', ' ), last: names[ names.length - 1 ] } ) : names.join( '' ) );
	// Templates that do not change for the same reason, in one line.
	const groupUnchanged = ( list ) => {
		const groups = [];
		for ( const entry of list ) {
			const key = entry.reason + '|' + entry.roles.join( ',' );
			const group = groups.find( ( item ) => item.key === key );
			if ( group ) {
				group.names.push( entry.name );
			} else {
				groups.push( { key, reason: entry.reason, roles: entry.roles, names: [ entry.name ] } );
			}
		}
		return groups;
	};

	return (
		<aside className="wprm-te-side wprm-te-site-styles" aria-label={ t( 'Site styles' ) }>
			<div className="wprm-te-side-header">
				<Icon name="palette" />
				<h2>{ t( 'Site styles' ) }</h2>
				<button type="button" className="wprm-te-icon-button" aria-label={ t( 'Close the site styles' ) } onClick={ onClose }><Icon name="close" /></button>
			</div>
			<div className="wprm-te-side-body">
				<p className="wprm-te-muted">
					{ t( 'Colors and fonts your templates can share, so they look like one site.' ) }
				</p>
				<div className="wprm-te-site-others" role="status">
					<strong>{ changedRoles.length ? t( 'What your change reaches' ) : t( 'Where the site styles show' ) }</strong>
					{ ! reach && <p>{ t( 'Looking at the templates your site uses…' ) }</p> }
					{ reach && (
						<ul>
							{ reach.changes.map( ( entry ) => (
								<li key={ entry.slug }>
									{ entry.current
										? t( 'Changes %name% (this template), used for %places%.', { name: entry.name, places: where( entry.places ) } )
										: t( 'Changes %name%, used for %places%.', { name: entry.name, places: where( entry.places ) } ) }
								</li>
							) ) }
							{ groupUnchanged( reach.unchanged ).map( ( group ) => (
								<li key={ group.key } className="wprm-te-muted">
									{ 'opted-out' === group.reason && tn( group.names.length, '%names% does not change: it does not follow the site styles.', '%names% do not change: they do not follow the site styles.', { names: listNames( group.names ) } ) }
									{ 'own-value' === group.reason && tn( group.names.length, '%names% does not change: it keeps its own %styles%.', '%names% do not change: they keep their own %styles%.', { names: listNames( group.names ), styles: styleNames( group.roles ) } ) }
									{ 'none' === group.reason && tn( group.names.length, '%names% does not change: it has no %styles% to follow.', '%names% do not change: they have no %styles% to follow.', { names: listNames( group.names ), styles: styleNames( group.roles ) } ) }
								</li>
							) ) }
							{ ! reach.changes.length && ! reach.unchanged.length && <li>{ t( 'No template your site uses follows them.' ) }</li> }
							{ reach.unused > 0 && <li className="wprm-te-muted">{ tn( reach.unused, 'And %count% template you do not use follows them too.', 'And %count% templates you do not use follow them too.' ) }</li> }
						</ul>
					) }
					{ changedRoles.length > 0 && <p className="wprm-te-muted">{ t( 'It goes live when you publish this template. The review lists every place that changes.' ) }</p> }
				</div>
				{ Object.entries( roles ).map( ( [ role, definition ] ) => {
					const here = properties.filter( ( property ) => roleFor( property, roles ) === role );
					const hereBlocks = attributes.filter( ( entry ) => entry.role === role );
					const own = properties.filter( ( property ) => property.fields && 'none' === property.fields.site && possibleRoles( property, roles ).includes( role ) );
					const isPending = Object.prototype.hasOwnProperty.call( pending, role );
					return (
						<div key={ role } className={ `wprm-te-site-role${ isPending ? ' is-changed' : '' }` }>
							<PropertyControl
								property={ { id: `site-style-${ role }`, name: t( definition.name ), type: definition.type, value: values[ role ] || '' } }
								context={ context }
								onChange={ ( value, meta ) => setValue( role, value, meta ) }
							/>
							{ 'accent' === role && 'color' === definition.type && <AccentWarning value={ invalid[ role ] ? '' : values[ role ] } themeColors={ context.themeColors } /> }
							{ invalid[ role ] && <p className="wprm-te-row-help is-error">{ 'color' === definition.type ? t( 'Not a color yet. Use a value like #7A2E1D.' ) : t( 'Use font names separated by commas.' ) }</p> }
							<p className="wprm-te-site-role-state">
								{ ! values[ role ] && t( 'Not set: each template uses its own value.' ) }
								{ isPending && (
									<>
										<span className="wprm-te-badge-draft">{ '' === pending[ role ] ? t( 'Cleared, not live yet' ) : t( 'Changed, not live yet' ) }</span>
										{ ' ' }<button type="button" className="button-link" onClick={ () => takeBack( role ) }>{ t( 'Undo' ) }</button>
									</>
								) }
								{ ! isPending && stored[ role ] && <button type="button" className="button-link" onClick={ () => setValue( role, '' ) }>{ t( 'Clear: let each template use its own value' ) }</button> }
							</p>
							{ ! optedOut && ( here.length > 0 || hereBlocks.length > 0 || own.length > 0 ) && (
								<div className="wprm-te-site-here">
									<p className="wprm-te-site-here-title">{ t( 'In this template' ) }</p>
									<ul>
										{ here.map( ( property ) => (
											<li key={ property.id }>
												<Icon name="link" size={ 12 } />
												<span>{ property.name }</span>
												<button type="button" className="button button-small" onClick={ () => ownValue( property, true ) }>{ t( 'Keep its own value' ) }</button>
											</li>
										) ) }
										{ hereBlocks.map( ( entry ) => (
											<li key={ `${ entry.id }:${ entry.name }` }>
												<Icon name="link" size={ 12 } />
												<span>{ entry.label }</span>
												<button type="button" className="button button-small" onClick={ () => ownAttribute( entry ) }>{ t( 'Keep its own value' ) }</button>
											</li>
										) ) }
										{ own.map( ( property ) => (
											<li key={ property.id } className="is-own">
												<Icon name="unlink" size={ 12 } />
												<span>{ property.name }</span>
												<button type="button" className="button button-small" onClick={ () => ownValue( property, false, role ) }>{ t( 'Follow the site style' ) }</button>
											</li>
										) ) }
									</ul>
								</div>
							) }
							{ ! optedOut && ! here.length && ! hereBlocks.length && ! own.length && <p className="wprm-te-site-role-here wprm-te-muted">{ t( 'Nothing in this template follows it.' ) }</p> }
						</div>
					);
				} ) }
				<label className="wprm-te-site-follow">
					<input type="checkbox" checked={ ! optedOut } onChange={ ( event ) => follow( event.target.checked ) } />
					<span>
						<strong>{ t( 'This template follows the site styles' ) }</strong>
						<span className="wprm-te-muted">{ optedOut ? t( 'It uses its own colors and fonts, whatever the site styles are.' ) : t( 'Switch off to keep all of its own colors and fonts.' ) }</span>
					</span>
				</label>
			</div>
		</aside>
	);
}
