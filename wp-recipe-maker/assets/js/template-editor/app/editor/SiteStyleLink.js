/**
 * The link mark next to a template value that follows a site style: says what it follows and
 * opens the site styles panel.
 */
import React from 'react';

import { t } from '../../i18n';
import { serialize } from '../../source';
import { attributePossibleRoles, attributeRoles, followAttributeOp, isOptedOut, roleFor, effectiveValues } from '../../schema/site-styles';
import { attributeValues } from '../../schema/properties';
import { Row } from '../../controls';
import Icon from '../Icon';
import { useEditor } from './context';

export default function SiteStyleLink( { property } ) {
	const editor = useEditor();
	if ( ! editor || ! editor.siteStyles ) {
		return null;
	}
	const roles = editor.siteStyles.roles || {};
	const role = roleFor( property, roles );
	if ( ! role || isOptedOut( serialize( editor.doc ).css ) ) {
		return null;
	}
	const values = effectiveValues( editor.siteStyles.values, editor.content.siteStyles );
	const value = values[ role ];
	const name = roles[ role ].name;
	const label = value
		? t( 'Follows the site style "%name%": %value%. The value here is used where site styles are not set.', { name, value } )
		: t( 'Follows the site style "%name%" once you set one. Until then this value is used.', { name } );
	return (
		<button type="button" className={ `wprm-te-site-link${ value ? ' is-active' : '' }` } onClick={ () => editor.openPanel( 'site-styles' ) } aria-label={ label } data-wprm-te-tip={ label }>
			<Icon name="link" size={ 13 } />
		</button>
	);
}

/**
 * The site style a template value follows right now, or null: the value is set in the site styles
 * (saved or in this draft) and the template follows them.
 *
 * @param {object} editor Editor context.
 * @param {object} property Template property.
 * @return {object|null} { role, name, value }.
 */
export function followedSiteStyle( editor, property ) {
	if ( ! editor || ! editor.siteStyles ) {
		return null;
	}
	const roles = editor.siteStyles.roles || {};
	const role = roleFor( property, roles );
	if ( ! role || isOptedOut( serialize( editor.doc ).css ) ) {
		return null;
	}
	const value = effectiveValues( editor.siteStyles.values, editor.content.siteStyles )[ role ];
	return value ? { role, name: roles[ role ].name, value } : null;
}

/**
 * A template value that follows a site style that is set: what readers see (the site's value,
 * with its swatch), where it comes from, and a way to give the template its own value.
 *
 * @param {object} props { property, followed: { name, value } }.
 * @return {JSX.Element} Row.
 */
export function FollowedValue( { property, followed } ) {
	const editor = useEditor();
	const own = () => editor.apply( { type: 'setPropertyField', property: property.id, key: 'site', value: 'none' }, {
		label: t( '%name% keeps its own value', { name: property.name } ),
	} );
	return (
		<Row label={ property.name }>
			<div className="wprm-te-followed">
				<div className="wprm-te-followed-value">
					{ 'color' === property.type && <span className="wprm-te-followed-swatch" style={ { background: followed.value } } aria-hidden="true" /> }
					<span className="wprm-te-followed-text">{ followed.value }</span>
					<button type="button" className="wprm-te-badge-site" onClick={ () => editor.openPanel( 'site-styles' ) } data-wprm-te-tip={ t( 'Change it in the site styles' ) }>
						<Icon name="link" size={ 12 } /> { t( 'From site styles' ) }
					</button>
				</div>
				<button type="button" className="button-link wprm-te-followed-own" onClick={ own }>
					{ t( 'Give this template its own value' ) }
				</button>
			</div>
		</Row>
	);
}

const shortcodeData = () => ( window.wprm_admin_template && window.wprm_admin_template.shortcodes ) || {};

/**
 * The site style state of one shortcode attribute (round 6): which role it follows, the roles it
 * could follow, and the site's value when that role is set. Null when the site has no role of its
 * type or the template does not follow the site styles.
 *
 * @param {object} editor Editor context.
 * @param {object} node Shortcode node.
 * @param {object} property Shortcode property.
 * @return {object|null} { role, possible, value, name }.
 */
export function attributeSiteState( editor, node, property ) {
	if ( ! editor || ! editor.siteStyles || ! node || 'shortcode' !== node.kind ) {
		return null;
	}
	const roles = editor.siteStyles.roles || {};
	const possible = attributePossibleRoles( property, roles );
	if ( ! possible.length || isOptedOut( serialize( editor.doc ).css ) ) {
		return null;
	}
	const role = attributeRoles( attributeValues( node ), roles, shortcodeData()[ node.name ] )[ property.id ] || null;
	const value = role ? ( effectiveValues( editor.siteStyles.values, editor.content.siteStyles )[ role ] || '' ) : '';
	return { role, possible, value, name: role ? roles[ role ].name : '' };
}

/**
 * Make an attribute of a block follow a role, or keep its own value, as one undo step.
 *
 * @param {object} editor Editor context.
 * @param {object} node Shortcode node.
 * @param {object} property Shortcode property.
 * @param {string} role Role.
 * @param {boolean} follow Follow or leave.
 */
export function followAttribute( editor, node, property, role, follow ) {
	const roles = ( editor.siteStyles && editor.siteStyles.roles ) || {};
	const op = followAttributeOp( node, attributeValues( node ), property.id, role, follow );
	if ( ! op ) {
		return;
	}
	const definition = roles[ role ] || { name: role };
	const name = t( definition.name ).toLowerCase();
	editor.apply( op, {
		label: follow ? t( '%name% follows the site %style%', { name: property.name, style: name } ) : t( '%name% keeps its own value', { name: property.name } ),
	} );
}

/**
 * The mark after the label of a block setting that can follow a site style: the link (it follows;
 * the tooltip says which and opens the panel) or a quiet broken link that makes it follow.
 *
 * @param {object} props { node, property, state (attributeSiteState()) }.
 * @return {JSX.Element|null} Mark.
 */
export function AttributeSiteLink( { node, property, state } ) {
	const editor = useEditor();
	const [ open, setOpen ] = React.useState( false );
	if ( ! state ) {
		return null;
	}
	const roles = editor.siteStyles.roles || {};
	if ( state.role ) {
		const label = t( 'Follows the site style "%name%" once you set one. Until then this value is used.', { name: state.name } );
		return (
			<button type="button" className="wprm-te-site-link" onClick={ () => editor.openPanel( 'site-styles' ) } aria-label={ label } data-wprm-te-tip={ label }>
				<Icon name="link" size={ 13 } />
			</button>
		);
	}
	const join = ( role ) => {
		setOpen( false );
		followAttribute( editor, node, property, role, true );
	};
	if ( 1 === state.possible.length ) {
		const label = t( 'Follow the site style "%name%"', { name: roles[ state.possible[ 0 ] ].name } );
		return (
			<button type="button" className="wprm-te-site-link is-own" onClick={ () => join( state.possible[ 0 ] ) } aria-label={ label } data-wprm-te-tip={ label }>
				<Icon name="unlink" size={ 13 } />
			</button>
		);
	}
	return (
		<span className="wprm-te-site-join">
			<button type="button" className="wprm-te-site-link is-own" aria-haspopup="menu" aria-expanded={ open } onClick={ () => setOpen( ! open ) } aria-label={ t( 'Follow a site style' ) } data-wprm-te-tip={ t( 'Follow a site style' ) }>
				<Icon name="unlink" size={ 13 } />
			</button>
			{ open && (
				<span className="wprm-te-site-join-menu" role="menu" onKeyDown={ ( event ) => 'Escape' === event.key && setOpen( false ) }>
					{ state.possible.map( ( role, index ) => (
						<button key={ role } type="button" role="menuitem" autoFocus={ 0 === index } onClick={ () => join( role ) }>
							{ t( 'Follow the site style "%name%"', { name: roles[ role ].name } ) }
						</button>
					) ) }
				</span>
			) }
		</span>
	);
}

/**
 * A block setting that follows a site style that is set: what readers see, and a way to give
 * this block its own value again.
 *
 * @param {object} props { node, property, state }.
 * @return {JSX.Element} Row.
 */
export function FollowedAttribute( { node, property, state } ) {
	const editor = useEditor();
	return (
		<Row label={ property.name }>
			<div className="wprm-te-followed">
				<div className="wprm-te-followed-value">
					<span className="wprm-te-followed-swatch" style={ { background: state.value } } aria-hidden="true" />
					<span className="wprm-te-followed-text">{ state.value }</span>
					<button type="button" className="wprm-te-badge-site" onClick={ () => editor.openPanel( 'site-styles' ) } data-wprm-te-tip={ t( 'Change it in the site styles' ) }>
						<Icon name="link" size={ 12 } /> { t( 'From site styles' ) }
					</button>
				</div>
				<button type="button" className="button-link wprm-te-followed-own" onClick={ () => followAttribute( editor, node, property, state.role, false ) }>
					{ t( 'Give this block its own value' ) }
				</button>
			</div>
		</Row>
	);
}
