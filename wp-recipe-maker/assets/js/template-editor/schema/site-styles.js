/**
 * Site styles in the editor: which template properties follow which site value (the JS side of
 * WPRM_Template_Site_Styles::role_for_property), and the comments that opt out. No React.
 */

import { placesShowing } from './places';

export const OPT_OUT = 'wprm_site_styles=off';

/**
 * Whether a template's CSS opts out of site styles as a whole.
 *
 * @param {string} css CSS.
 * @return {boolean} Whether it does.
 */
export function isOptedOut( css ) {
	return /\/\*\s*wprm_site_styles=off\s*\*\//.test( css || '' );
}

/**
 * The role a property follows, or null.
 *
 * @param {object} property Property from getProperties().
 * @param {object} roles Role descriptions (overview.siteStyles.roles).
 * @return {string|null} Role.
 */
export function roleFor( property, roles ) {
	if ( ! roles ) {
		return null;
	}
	const fields = property.fields || {};
	if ( Object.prototype.hasOwnProperty.call( fields, 'site' ) ) {
		return roles[ fields.site ] ? fields.site : null;
	}
	const type = fields.type || 'text';
	for ( const [ role, definition ] of Object.entries( roles ) ) {
		if ( ( definition.properties || [] ).includes( property.id ) && ( definition.propertyTypes || [] ).includes( type ) ) {
			return role;
		}
	}
	return null;
}

/**
 * The mark that makes a property with its own value follow a role again: none (null) when it
 * follows that role by its name, the role itself for any other property (the link color of Chic
 * follows the accent by its mark only).
 *
 * @param {object} property Property from getProperties().
 * @param {string} role Role to follow.
 * @param {object} roles Role descriptions.
 * @return {string|null} Value of the property's "site" field.
 */
export function followAgainMark( property, role, roles ) {
	const fields = { ...( property.fields || {} ) };
	delete fields.site;
	return roleFor( { ...property, fields }, roles ) === role ? null : role;
}

/**
 * Whether a property could follow a role if it asked to (same type).
 *
 * @param {object} property Property.
 * @param {object} roles Roles.
 * @return {Array} Roles it could follow.
 */
export function possibleRoles( property, roles ) {
	const type = ( property.fields && property.fields.type ) || property.type || 'text';
	return Object.entries( roles || {} ).filter( ( [ , definition ] ) => ( definition.propertyTypes || [] ).includes( type ) ).map( ( [ role ] ) => role );
}

/**
 * Effective site values: stored values with the draft's pending changes on top ('' unsets).
 *
 * @param {object} stored Stored values.
 * @param {object} pending Pending changes.
 * @return {object} Values.
 */
export function effectiveValues( stored, pending ) {
	const values = { ...( stored || {} ) };
	for ( const [ role, value ] of Object.entries( pending || {} ) ) {
		if ( '' === value ) {
			delete values[ role ];
		} else {
			values[ role ] = value;
		}
	}
	return values;
}

/**
 * Whether a value can be stored for a role (WPRM_Template_Site_Styles::sanitize_value). '' unsets.
 *
 * @param {string} type Role type (color or font).
 * @param {string} value Value.
 * @return {boolean} Whether it is valid.
 */
export function isValidValue( type, value ) {
	const text = String( value || '' ).trim();
	if ( '' === text ) {
		return true;
	}
	if ( 'color' === type ) {
		return /^(#[0-9a-f]{3,8}|(rgb|rgba|hsl|hsla)\([0-9.,%\s/deg]+\)|[a-z]{3,30}|var\(--[a-z0-9_-]+\))$/i.test( text );
	}
	if ( 'font' === type ) {
		return text.length <= 200 && /^[a-z0-9\s,"'_-]+$/i.test( text ) && 0 === ( text.split( '"' ).length - 1 ) % 2 && 0 === ( text.split( "'" ).length - 1 ) % 2;
	}
	return false;
}

/**
 * The opt-out comment added to or taken from a template's CSS.
 *
 * @param {string} css CSS.
 * @param {boolean} follow Whether the template follows the site styles.
 * @return {string} CSS.
 */
export function withOptOut( css, follow ) {
	const text = css || '';
	if ( follow ) {
		return text.replace( /\/\*\s*wprm_site_styles=off\s*\*\/[ \t]*\n?/g, '' );
	}
	return isOptedOut( text ) ? text : `/* ${ OPT_OUT } */\n${ text }`;
}

/**
 * What the site styles reach, in words, templates the site uses first (Site styles panel): the
 * ones that change, then for every other template in use why it does not change, then a count of
 * the templates nobody uses that follow them too.
 *
 * @param {object} args { use: slug => { name, follows, declined }, places, roles, relevant: role
 *                      ids (the changed ones, or all), current: { slug, name, follows, declined } }.
 * @return {object} { changes: [ { slug, name, places, current } ], unchanged: [ { slug, name,
 *                  reason: 'opted-out'|'own-value'|'none', roles } ], unused: number }.
 */
export function siteStylesReach( { use = {}, places = [], roles = {}, relevant = [], current = null } ) {
	const all = { ...use };
	if ( current ) {
		all[ current.slug ] = { ...( all[ current.slug ] || {} ), ...current };
	}
	const result = { changes: [], unchanged: [], unused: 0 };
	for ( const [ slug, entry ] of Object.entries( all ) ) {
		const showing = placesShowing( places, slug ).filter( ( place ) => place.available );
		const follows = ( entry.follows || [] ).filter( ( role ) => relevant.includes( role ) );
		const isCurrent = !! current && current.slug === slug;
		if ( ! showing.length ) {
			if ( follows.length && ! isCurrent ) {
				result.unused++;
			}
			continue;
		}
		if ( follows.length ) {
			result.changes.push( { slug, name: entry.name, places: showing, current: isCurrent } );
			continue;
		}
		const declined = entry.declined || {};
		const reasons = relevant.map( ( role ) => declined[ role ] || 'none' );
		const reason = reasons.includes( 'opted-out' ) ? 'opted-out' : ( reasons.includes( 'own-value' ) ? 'own-value' : 'none' );
		result.unchanged.push( {
			slug,
			name: entry.name,
			reason,
			roles: relevant.filter( ( role, index ) => 'opted-out' === reason || reasons[ index ] === reason ).filter( ( role ) => roles[ role ] ),
		} );
	}
	const first = ( a, b ) => ( b.current ? 1 : 0 ) - ( a.current ? 1 : 0 ) || a.name.localeCompare( b.name );
	result.changes.sort( first );
	result.unchanged.sort( first );
	return result;
}

/**
 * Start of the shortcode attribute that names the attributes following a role: site_accent
 * (WPRM_Template_Site_Styles::ATTRIBUTE_PREFIX).
 */
export const ATTRIBUTE_PREFIX = 'site_';

/**
 * Whether an attribute name is a site_<role> list, which the editor never shows as a setting.
 *
 * @param {string} name Attribute name.
 * @param {object} roles Roles.
 * @return {boolean} Whether it is.
 */
export function isFollowAttribute( name, roles ) {
	return 'string' === typeof name && name.startsWith( ATTRIBUTE_PREFIX ) && !! ( roles && roles[ name.slice( ATTRIBUTE_PREFIX.length ) ] );
}

/**
 * Attribute names in a site_<role> list: "button_color, border_color"
 * (WPRM_Template_Site_Styles::parse_follow_list).
 *
 * @param {string} value Attribute value.
 * @return {Array} Names.
 */
export function parseFollowList( value ) {
	const names = [];
	for ( const part of String( 'string' === typeof value ? value : '' ).split( ',' ) ) {
		const name = part.trim().toLowerCase();
		if ( /^[a-z0-9_]+$/.test( name ) && ! names.includes( name ) ) {
			names.push( name );
		}
	}
	return names;
}

/**
 * The attributes of a shortcode that follow a role (WPRM_Template_Site_Styles::attribute_roles):
 * the ones its site_<role> attributes name, when the shortcode has them and their type matches.
 *
 * @param {object} atts Attribute values as written (name => value).
 * @param {object} roles Roles.
 * @param {object} structure The shortcode's attribute descriptions.
 * @return {object} Attribute => role.
 */
export function attributeRoles( atts, roles, structure ) {
	const followed = {};
	for ( const [ role, definition ] of Object.entries( roles || {} ) ) {
		const key = ATTRIBUTE_PREFIX + role;
		if ( ! atts || ! Object.prototype.hasOwnProperty.call( atts, key ) ) {
			continue;
		}
		for ( const name of parseFollowList( atts[ key ] ) ) {
			const type = structure && structure[ name ] ? structure[ name ].type : '';
			if ( ! Object.prototype.hasOwnProperty.call( followed, name ) && ( definition.propertyTypes || [] ).includes( type ) ) {
				followed[ name ] = role;
			}
		}
	}
	return followed;
}

/**
 * The roles a shortcode attribute could follow: the ones of its type.
 *
 * @param {object} property Shortcode property (shortcodeProperties()).
 * @param {object} roles Roles.
 * @return {Array} Roles.
 */
export function attributePossibleRoles( property, roles ) {
	return Object.entries( roles || {} ).filter( ( [ , definition ] ) => ( definition.propertyTypes || [] ).includes( property.type ) ).map( ( [ role ] ) => role );
}

/**
 * Attributes with the site's values in the ones that follow a role, as a template shortcode reads
 * them (WPRM_Template_Site_Styles::apply_to_attributes). Shared fixture:
 * tests/fixtures/template-source/site-attributes.json.
 *
 * @param {object} raw Attributes as written.
 * @param {object} atts Attributes with their defaults.
 * @param {object} values Site values (role => value).
 * @param {object} roles Roles.
 * @param {object} structure The shortcode's attribute descriptions.
 * @param {boolean} optedOut Whether the template opts out as a whole.
 * @return {object} Attributes.
 */
export function resolveAttributes( raw, atts, values, roles, structure, optedOut = false ) {
	const result = { ...atts };
	if ( optedOut || ! values || ! Object.keys( values ).length ) {
		return result;
	}
	for ( const [ name, role ] of Object.entries( attributeRoles( raw, roles, structure ) ) ) {
		if ( values[ role ] && Object.prototype.hasOwnProperty.call( result, name ) ) {
			result[ name ] = values[ role ];
		}
	}
	return result;
}

/**
 * The operation that makes one attribute of a block follow a role or leave it: its name added to
 * or taken from the site_<role> list (the list goes when it is empty).
 *
 * @param {object} node Shortcode node.
 * @param {object} atts Its attribute values (attributeValues()).
 * @param {string} name Attribute.
 * @param {string} role Role.
 * @param {boolean} follow Follow (true) or keep its own value (false).
 * @return {object|null} setAttribute or removeAttribute operation, null when nothing changes.
 */
export function followAttributeOp( node, atts, name, role, follow ) {
	const key = ATTRIBUTE_PREFIX + role;
	const list = parseFollowList( atts[ key ] );
	const has = list.includes( name );
	if ( follow === has ) {
		return null;
	}
	const next = follow ? [ ...list, name ] : list.filter( ( entry ) => entry !== name );
	if ( ! next.length ) {
		return { type: 'removeAttribute', id: node.id, name: key };
	}
	return { type: 'setAttribute', id: node.id, name: key, value: next.join( ',' ) };
}

/**
 * Every shortcode attribute of a template that follows a role: [ { id, shortcode, name, role } ].
 *
 * @param {object} part HTML part.
 * @param {object} roles Roles.
 * @param {object} data Shortcode descriptions (wprm_admin_template.shortcodes).
 * @param {Function} valuesOf node => attribute values.
 * @return {Array} Followers.
 */
export function attributeFollowers( part, roles, data, valuesOf ) {
	const followers = [];
	for ( const id of part.order || Object.keys( part.nodes ) ) {
		const node = part.nodes[ id ];
		if ( ! node || 'shortcode' !== node.kind || ! ( node.attributes || [] ).some( ( attribute ) => attribute.name && attribute.name.startsWith( ATTRIBUTE_PREFIX ) ) ) {
			continue;
		}
		for ( const [ name, role ] of Object.entries( attributeRoles( valuesOf( node ), roles, data[ node.name ] ) ) ) {
			followers.push( { id, shortcode: node.name, name, role } );
		}
	}
	return followers;
}

/**
 * The operations that set which attributes of a block follow which role, for several attributes
 * at once (Copy style): name => role to follow, or null to keep its own value. Each site_<role>
 * list is written once.
 *
 * @param {object} node Shortcode node.
 * @param {object} atts Its attribute values.
 * @param {object} wanted Attribute => role or null.
 * @param {object} roles Roles.
 * @param {object} structure The shortcode's attribute descriptions.
 * @return {Array} Operations.
 */
export function followListOps( node, atts, wanted, roles, structure ) {
	const ops = [];
	for ( const [ role, definition ] of Object.entries( roles || {} ) ) {
		const key = ATTRIBUTE_PREFIX + role;
		const list = parseFollowList( atts[ key ] );
		let next = list.filter( ( name ) => ! Object.prototype.hasOwnProperty.call( wanted, name ) || wanted[ name ] === role );
		for ( const [ name, want ] of Object.entries( wanted ) ) {
			const type = structure && structure[ name ] ? structure[ name ].type : '';
			if ( want === role && ! next.includes( name ) && ( definition.propertyTypes || [] ).includes( type ) ) {
				next = [ ...next, name ];
			}
		}
		if ( next.join( ',' ) === list.join( ',' ) ) {
			continue;
		}
		ops.push( next.length ? { type: 'setAttribute', id: node.id, name: key, value: next.join( ',' ) } : { type: 'removeAttribute', id: node.id, name: key } );
	}
	return ops;
}

/**
 * The site_<role> lists for a new block that takes the style of a neighbour: the settings both
 * have that follow a role on the neighbour follow it on the new block too, so a Cook Mode button
 * added next to a Print button in the site's accent has that accent as well.
 *
 * @param {object} fromAtts Attribute values of the neighbour, as written.
 * @param {Array} names The settings the new block shares with it.
 * @param {object} roles Roles.
 * @param {object} fromStructure Attribute descriptions of the neighbour's shortcode.
 * @param {object} toStructure Attribute descriptions of the new block's shortcode.
 * @return {object} site_<role> => "name,name".
 */
export function followListsToCopy( fromAtts, names, roles, fromStructure, toStructure ) {
	const fromRoles = attributeRoles( fromAtts, roles, fromStructure );
	const lists = {};
	for ( const name of names ) {
		const role = fromRoles[ name ];
		const type = toStructure && toStructure[ name ] ? toStructure[ name ].type : '';
		if ( role && ( roles[ role ].propertyTypes || [] ).includes( type ) ) {
			lists[ ATTRIBUTE_PREFIX + role ] = [ ...( lists[ ATTRIBUTE_PREFIX + role ] || [] ), name ];
		}
	}
	return Object.fromEntries( Object.entries( lists ).map( ( [ key, list ] ) => [ key, list.join( ',' ) ] ) );
}
