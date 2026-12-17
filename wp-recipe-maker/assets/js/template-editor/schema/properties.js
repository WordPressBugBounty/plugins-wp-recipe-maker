/**
 * Properties the inspector shows: shortcode attributes (described by the PHP shortcode classes,
 * wprm_admin_template.shortcodes) and template properties (property comments in the CSS), with
 * the old editor's rules for dependencies, color icons, value aliases and copying styles.
 * No React, no DOM.
 */
import { decodeAttributeValue } from '../source';
import { T } from '../i18n';
import { hasFixedColors } from './icons';
import { listHas, orderedSpec } from './ordered';
import { attributeRoles, followListOps, followListsToCopy } from './site-styles';

// Fixed option lists of template property types (old TemplateProperties.js).
export const TYPE_OPTIONS = {
	align: { left: 'Left', center: 'Center', right: 'Right' },
	float: { left: 'Left', none: 'None', right: 'Right' },
	border: { solid: 'Solid', dashed: 'Dashed', dotted: 'Dotted', double: 'Double', groove: 'Groove', ridge: 'Ridge', inset: 'Inset', outset: 'Outset' },
};

// Color properties that do nothing when their icon is a multicolor keyword icon.
const COLOR_TO_ICON = {
	icon_color: [ 'icon' ],
	header_icon_color: [ 'header_icon' ],
	link_icon_color: [ 'link_icon' ],
	cook_mode_icon_color: [ 'cook_mode_icon' ],
	products_icon_color: [ 'products_icon' ],
	header_collapsible_icon_color: [ 'header_icon_collapsed', 'header_icon_expanded' ],
	container_icon_color: [ 'container_icon_collapsed', 'container_icon_expanded' ],
};

const shortcodeData = () => ( window.wprm_admin_template && window.wprm_admin_template.shortcodes ) || {};
const icons = () => ( window.wprm_admin_template && window.wprm_admin_template.icons ) || {};

/**
 * Name of a property from its id: "text_style" → "Text Style".
 *
 * @param {string} id Id.
 * @return {string} Name.
 */
export const nameFromId = ( id ) => id.replace( /_/g, ' ' ).toLowerCase().replace( /\b[a-z]/g, ( letter ) => letter.toUpperCase() );

/**
 * Attribute values of a shortcode node, decoded, by name.
 *
 * @param {object} node Shortcode node.
 * @return {object} name => value.
 */
export function attributeValues( node ) {
	const values = {};
	for ( const attribute of node.attributes || [] ) {
		if ( attribute.name ) {
			values[ attribute.name ] = decodeAttributeValue( attribute.value );
		}
	}
	return values;
}

/**
 * The properties of a shortcode block, in the order the shortcode class lists them.
 *
 * @param {object} node Shortcode node.
 * @param {object} data Shortcode descriptions (defaults to wprm_admin_template.shortcodes).
 * @return {Array} { id, name, type, value, default, options, dependency, ... }.
 */
export function shortcodeProperties( node, data = shortcodeData() ) {
	const structure = data[ node.name ];
	if ( ! structure ) {
		return [];
	}
	const values = attributeValues( node );
	const properties = [];
	for ( const [ id, options ] of Object.entries( structure ) ) {
		if ( ! options.type ) {
			continue;
		}
		// An unset icon tint can follow the block accent without writing a fixed color to the template.
		const fallback = options.default_from ? values[ options.default_from ] ?? structure[ options.default_from ]?.default : options.default;
		let value = Object.prototype.hasOwnProperty.call( values, id ) ? values[ id ] : String( fallback ?? '' );
		if ( options.value_aliases && Object.prototype.hasOwnProperty.call( options.value_aliases, value ) ) {
			value = options.value_aliases[ value ];
		}
		// A header's text is its default ("Container Style"), already translated by PHP.
		const name = options.name || ( 'header' === options.type && 'string' === typeof options.default && options.default ? options.default : nameFromId( id ) );
		properties.push( { ...options, id, name, value, set: Object.prototype.hasOwnProperty.call( values, id ) } );
	}
	return properties;
}

/**
 * Whether a property's dependencies are met (match, inverse, includes; AND or OR).
 *
 * @param {object} property Property.
 * @param {object} byId Properties by id.
 * @return {boolean} Whether to show it.
 */
export function dependencyMet( property, byId ) {
	if ( ! property.dependency ) {
		return true;
	}
	const dependencies = Array.isArray( property.dependency ) ? property.dependency : [ property.dependency ];
	const or = 'OR' === property.dependency_compare;
	let met = ! or;
	for ( const dependency of dependencies ) {
		if ( ! byId[ dependency.id ] ) {
			continue;
		}
		const value = byId[ dependency.id ].value;
		const type = dependency.type || 'match';
		let ok;
		if ( 'inverse' === type ) {
			// eslint-disable-next-line eqeqeq
			ok = Array.isArray( dependency.value ) ? ! dependency.value.includes( value ) : value != dependency.value;
		} else if ( 'includes' === type ) {
			// An ordered choice is asked as its front end reads it (capitals, wprm_ taxonomies, an
			// item that is only part of another one's key: review 17); any other text as before.
			const spec = orderedSpec( byId[ dependency.id ] );
			ok = spec ? listHas( value, spec, dependency.value ) : String( value ).includes( dependency.value );
		} else {
			// eslint-disable-next-line eqeqeq
			ok = Array.isArray( dependency.value ) ? dependency.value.includes( value ) : value == dependency.value;
		}
		met = or ? met || ok : met && ok;
	}
	return met;
}

/**
 * Whether a color property does nothing because its icon is a multicolor icon.
 *
 * @param {object} property Property.
 * @param {object} byId Properties by id.
 * @return {boolean} Whether to hide it.
 */
export function hideColorProperty( property, byId ) {
	if ( 'color' !== property.type || ! COLOR_TO_ICON[ property.id ] ) {
		return false;
	}
	return COLOR_TO_ICON[ property.id ].every( ( iconId ) => {
		const icon = byId[ iconId ] && byId[ iconId ].value;
		return !! icon && 'string' === typeof icon && Object.prototype.hasOwnProperty.call( icons(), icon ) && hasFixedColors( icon );
	} );
}

/**
 * Visible properties grouped under their headers.
 *
 * @param {Array} properties Properties.
 * @return {Array} { header: property|null, properties }.
 */
export function groupProperties( properties ) {
	const byId = Object.fromEntries( properties.map( ( property ) => [ property.id, property ] ) );
	const groups = [];
	let current = { header: null, properties: [] };
	for ( const property of properties ) {
		if ( 'header' === property.type ) {
			if ( current.properties.length ) {
				groups.push( current );
			}
			current = { header: property, properties: [] };
			continue;
		}
		if ( dependencyMet( property, byId ) && ! hideColorProperty( property, byId ) ) {
			current.properties.push( property );
		}
	}
	if ( current.properties.length ) {
		groups.push( current );
	}
	return groups;
}

/**
 * Values to copy from one block's style to another (old "Copy styles to"): properties with the
 * same id and type, not icon, text, label or header, and only dropdown values the target offers.
 *
 * @param {Array} from Properties of the source block.
 * @param {Array} to Properties of the target block.
 * @return {object} id => value to set on the target.
 */
export function styleToCopy( from, to ) {
	return copyableStyle( from, to, true );
}

/**
 * Whether a block's style can be copied to another at all (the same rule as styleToCopy, values
 * aside): "Copy style to…" lists only these blocks.
 *
 * @param {Array} from Properties of the source block.
 * @param {Array} to Properties of the target block.
 * @return {boolean} Whether they share a style setting.
 */
export function sharesStyle( from, to ) {
	// A block with a Style setting (a button, a list…) copies to blocks that can take that style:
	// a button's style means nothing to an image or a heading that happen to share a color.
	const style = from.find( ( property ) => 'style' === property.id && 'dropdown' === property.type );
	if ( style ) {
		const theirs = to.find( ( property ) => 'style' === property.id && 'dropdown' === property.type );
		if ( ! theirs || ! theirs.options || ! Object.prototype.hasOwnProperty.call( theirs.options, style.value ) ) {
			return false;
		}
	}
	return Object.keys( copyableStyle( from, to, false ) ).length > 0;
}

/**
 * The ids of the style settings a target shares with a source, whatever their values (Copy style
 * also carries whether they follow a site style).
 *
 * @param {Array} from Properties of the source block.
 * @param {Array} to Properties of the target block.
 * @return {Array} Ids.
 */
export function sharedStyleIds( from, to ) {
	return Object.keys( copyableStyle( from, to, false ) );
}

/**
 * The operations that copy one block's style to one or more blocks (round 7: Copy style to several
 * blocks at once), to be applied as one step. Each target gets what it shares with the source, as
 * a single copy does (styleToCopy), and the source's site style following for those settings
 * (round 6, review 16); never its words, icons or pictures.
 *
 * @param {object} part HTML part.
 * @param {string} fromId The source block.
 * @param {Array} toIds The blocks that get the style.
 * @param {object} data Shortcode descriptions (shortcodeData()).
 * @param {object} roles Site style roles.
 * @return {object} { ops, changed: [ { id, count } ] } with count the number of settings copied.
 */
export function styleCopyOps( part, fromId, toIds, data = shortcodeData(), roles = {} ) {
	const from = part.nodes[ fromId ];
	const fromProperties = shortcodeProperties( from, data );
	const fromRoles = attributeRoles( attributeValues( from ), roles, data[ from.name ] );
	const ops = [];
	const changed = [];
	for ( const toId of toIds ) {
		const to = part.nodes[ toId ];
		if ( ! to || toId === fromId ) {
			continue;
		}
		const toProperties = shortcodeProperties( to, data );
		const values = styleToCopy( fromProperties, toProperties );
		const own = Object.entries( values ).map( ( [ name, value ] ) => ( { type: 'setAttribute', id: toId, name, value } ) );
		const follow = Object.fromEntries( sharedStyleIds( fromProperties, toProperties ).map( ( name ) => [ name, fromRoles[ name ] || null ] ) );
		own.push( ...followListOps( to, attributeValues( to ), follow, roles, data[ to.name ] ) );
		if ( own.length ) {
			ops.push( ...own );
			changed.push( { id: toId, count: Object.keys( values ).length } );
		}
	}
	return { ops, changed };
}

// Settings that say what a block shows, not how it looks: never copied as style. Round 6 added
// the fields of a Meta Container, the field, key or time of a block and its own text: copying
// them made the other block show the same thing.
const WHAT_IT_SHOWS = [ 'icon', 'text', 'label', 'header', 'fields', 'selected_fields', 'field', 'key', 'type', 'custom_text' ];
// A text setting that is a way of writing, not words of the block: these are style.
const TEXT_AS_STYLE = /separator$|aspect_ratio$|^date_format$|^average_decimals$/;
// The icons that say a part is open or closed belong to the look.
const ICON_AS_STYLE = /_(collapsed|expanded)$/;

/**
 * Whether a setting says what its block shows: one of the names above, or any words, icon or
 * picture of the block (the labels and icons of a Jump To Section, the texts of a button for each
 * of its states), which the Inspector lists under Content too.
 *
 * @param {object} property Property.
 * @return {boolean} Whether it does.
 */
export function saysWhatItShows( property ) {
	const id = String( property.id || '' );
	if ( WHAT_IT_SHOWS.includes( id ) ) {
		return true;
	}
	if ( 'text' === property.type || 'image' === property.type ) {
		return ! TEXT_AS_STYLE.test( id );
	}
	if ( 'icon' === property.type ) {
		return ! ICON_AS_STYLE.test( id );
	}
	return false;
}

/**
 * The style settings the target shares with the source.
 *
 * @param {Array} from Properties of the source block.
 * @param {Array} to Properties of the target block.
 * @param {boolean} changedOnly Only the ones whose value differs.
 * @return {object} id => source value.
 */
function copyableStyle( from, to, changedOnly ) {
	const source = Object.fromEntries( from.map( ( property ) => [ property.id, property ] ) );
	const changes = {};
	for ( const property of to ) {
		const other = source[ property.id ];
		if (
			other
			&& ( ! changedOnly || other.value !== property.value )
			&& ! saysWhatItShows( property )
			&& 'template' !== property.type
			&& other.type === property.type
			&& ( 'dropdown' !== property.type || ( property.options && Object.prototype.hasOwnProperty.call( property.options, other.value ) ) )
		) {
			changes[ property.id ] = other.value;
		}
	}
	return changes;
}

/**
 * Template properties with the options of their type.
 *
 * @param {Array} properties From source getProperties().
 * @return {Array} Properties for the inspector.
 */
export function templateProperties( properties ) {
	return properties.map( ( property ) => {
		const copy = { ...property };
		if ( TYPE_OPTIONS[ property.type ] ) {
			copy.options = TYPE_OPTIONS[ property.type ];
			copy.type = 'dropdown';
			copy.originalType = property.type;
		}
		if ( 'percentage' === property.type ) {
			copy.type = 'number';
			copy.suffix = '%';
		}
		if ( property.fields && property.fields.name ) {
			copy.name = property.fields.name;
		}
		return copy;
	} );
}

/**
 * A button-like block (one with a Style setting) added next to blocks of the same kind takes the
 * style of the nearest one (Neon 1.5): Cook Mode added after a pill-shaped Print button is a pill
 * too, not plain text. Only settings the new block has, with values it offers (styleToCopy). The
 * settings that follow a site style on that block follow it on the new one too.
 *
 * @param {object} part HTML part.
 * @param {Array} siblings Ids of the blocks in the spot's parent, in order.
 * @param {number} index Where the new block goes among them.
 * @param {string} name Shortcode name of the new block.
 * @param {object} data Shortcode descriptions (shortcodeData()).
 * @param {object} roles Site style roles (overview.siteStyles.roles).
 * @return {object|null} { from: id of the block copied, values: attribute => value, follow: site_<role> => list } or null.
 */
export function neighbourStyle( part, siblings, index, name, data = shortcodeData(), roles = {} ) {
	const own = data[ name ];
	if ( ! own || ! own.style || 'dropdown' !== own.style.type ) {
		return null;
	}
	const at = Math.min( index, siblings.length );
	const candidates = [ siblings[ at - 1 ], siblings[ at ] ].filter( Boolean );
	for ( const id of candidates ) {
		const node = part.nodes[ id ];
		if ( ! node || 'shortcode' !== node.kind || node.name === name || ! data[ node.name ] || ! data[ node.name ].style ) {
			continue;
		}
		const from = shortcodeProperties( node, data );
		const style = from.find( ( property ) => 'style' === property.id );
		if ( ! style || ! own.style.options || ! Object.prototype.hasOwnProperty.call( own.style.options, style.value ) ) {
			continue;
		}
		const to = shortcodeProperties( { name, attributes: [] }, data );
		const values = styleToCopy( from, to );
		const follow = followListsToCopy( attributeValues( node ), sharedStyleIds( from, to ), roles, data[ node.name ], own );
		if ( Object.keys( values ).length || Object.keys( follow ).length ) {
			return { from: id, values, follow };
		}
	}
	return null;
}

const KIND_TITLES = {
	content: T( 'Content' ),
	style: T( 'Style' ),
	colors: T( 'Colors' ),
	spacing: T( 'Spacing' ),
	more: T( 'More' ),
};

/**
 * The kind of a block setting, for blocks whose settings have no headers of their own (Neon 2.2):
 * what it shows, how it looks, its colors, its spacing, and the rarely needed rest.
 *
 * @param {object} property Property.
 * @return {string} content, style, colors, spacing or more.
 */
export function settingKind( property ) {
	const id = String( property.id || '' );
	if ( 'template' === property.type || /(^|_)template$/.test( id ) ) {
		return 'more';
	}
	if ( 'color' === property.type ) {
		return 'colors';
	}
	if ( /padding|margin|gap|spacing|offset/.test( id ) ) {
		return 'spacing';
	}
	if ( [ 'text', 'icon', 'image', 'toggle' ].includes( property.type ) || [ 'text', 'label', 'header', 'tag' ].includes( id ) ) {
		return 'content';
	}
	return 'style';
}

/**
 * Settings in sections: the ones before any header are sorted into Content, Style, Colors and
 * Spacing; sections with a header of their own follow as they are; "More" comes last.
 *
 * @param {Array} groups From groupProperties().
 * @return {Array} { key, title, properties, open }.
 */
export function settingSections( groups ) {
	const sections = [];
	const kinds = { content: [], style: [], colors: [], spacing: [], more: [] };
	const headed = [];
	for ( const group of groups ) {
		if ( group.header ) {
			headed.push( { key: group.header.id, title: group.header.name, properties: group.properties.filter( ( property ) => 'more' !== settingKind( property ) ), open: false } );
			group.properties.filter( ( property ) => 'more' === settingKind( property ) ).forEach( ( property ) => kinds.more.push( property ) );
		} else {
			group.properties.forEach( ( property ) => kinds[ settingKind( property ) ].push( property ) );
		}
	}
	for ( const kind of [ 'content', 'style', 'colors', 'spacing' ] ) {
		if ( kinds[ kind ].length ) {
			sections.push( { key: kind, title: KIND_TITLES[ kind ], properties: kinds[ kind ], open: 'spacing' !== kind } );
		}
	}
	sections.push( ...headed.filter( ( section ) => section.properties.length ) );
	if ( kinds.more.length ) {
		sections.push( { key: 'more', title: KIND_TITLES.more, properties: kinds.more, open: false } );
	}
	// The first section is open whatever it is.
	if ( sections.length && ! sections.some( ( section ) => section.open ) ) {
		sections[ 0 ].open = true;
	}
	return sections;
}

/**
 * Settings per item (round 6): runs of settings that repeat one set of names for several items,
 * like ingredients_text + ingredients_icon, equipment_text + equipment_icon (Jump To Section) or
 * switch_off + switch_off_knob + switch_off_text, switch_on + … (Media Toggle). Read from the
 * attribute list alone, so every block with such sets gets them grouped. A set needs at least two
 * settings and at least two items in a row; anything else stays a plain row.
 *
 * The other way round (round 7): a block whose list of items is an ordered choice may name the
 * settings of an item after it, like icon_pinterest + text_pinterest, icon_facebook + … (Share
 * Options Popup). These are grouped per item of that list, and only for the list's own items, so
 * icon_color + text_color never become an item called "Color".
 *
 * @param {Array}  properties Properties in their order (one section).
 * @param {object} items      The items of the block's ordered choice: key → name (optional).
 * @return {Array} Entries: { property } or { item: { key, name, rows: [ { property, label } ] } }.
 */
export function itemGroups( properties, items = {} ) {
	const ids = properties.map( ( property ) => property.id );
	const keys = Object.keys( items || {} );
	// The settings named after items of the list, from this place on: one block per item, each with
	// the same names in the same order. Two items or more, as above: one item alone is a section of
	// its own already (Meta Container's "Calories": label_calories, icon_calories).
	const itemOf = ( id ) => keys.filter( ( candidate ) => id.endsWith( `_${ candidate }` ) && id.length > candidate.length + 1 ).sort( ( a, b ) => b.length - a.length )[ 0 ];
	const namedAfter = ( start ) => {
		const blocks = [];
		let prefixes = null;
		let at = start;
		while ( at < ids.length ) {
			const key = itemOf( ids[ at ] );
			if ( ! key || blocks.some( ( block ) => block.key === key ) ) {
				break;
			}
			const found = [];
			let end = at;
			while ( end < ids.length && ids[ end ].endsWith( `_${ key }` ) && itemOf( ids[ end ] ) === key ) {
				found.push( ids[ end ].slice( 0, ids[ end ].length - key.length - 1 ) );
				end++;
			}
			if ( 2 > found.length || ( prefixes && prefixes.join( '\n' ) !== found.join( '\n' ) ) ) {
				break;
			}
			prefixes = found;
			blocks.push( { key, start: at, end } );
			at = end;
		}
		return 2 <= blocks.length ? { prefixes, blocks } : null;
	};
	const has = ( id, prefix ) => id === prefix || id.startsWith( `${ prefix }_` );
	const suffixOf = ( id, prefix ) => ( id === prefix ? '' : id.slice( prefix.length + 1 ) );
	const entries = [];
	let index = 0;
	while ( index < ids.length ) {
		let best = null;
		const parts = ids[ index ].split( '_' );
		for ( let split = 1; split <= parts.length; split++ ) {
			const prefix = parts.slice( 0, split ).join( '_' );
			let end = index;
			const suffixes = [];
			while ( end < ids.length && has( ids[ end ], prefix ) ) {
				suffixes.push( suffixOf( ids[ end ], prefix ) );
				end++;
			}
			if ( 2 > suffixes.length ) {
				continue;
			}
			const blocks = [ { prefix, start: index, end } ];
			while ( end + suffixes.length <= ids.length ) {
				const first = ids[ end ];
				const tail = suffixes[ 0 ] ? `_${ suffixes[ 0 ] }` : '';
				if ( tail && ! first.endsWith( tail ) ) {
					break;
				}
				const next = tail ? first.slice( 0, first.length - tail.length ) : first;
				const same = suffixes.every( ( suffix, n ) => ids[ end + n ] === ( suffix ? `${ next }_${ suffix }` : next ) );
				const runsOn = end + suffixes.length < ids.length && has( ids[ end + suffixes.length ], next );
				if ( ! same || runsOn || ! next ) {
					break;
				}
				blocks.push( { prefix: next, start: end, end: end + suffixes.length } );
				end += suffixes.length;
			}
			if ( 2 <= blocks.length && ( ! best || blocks.length > best.blocks.length ) ) {
				best = { suffixes, blocks };
			}
		}
		if ( ! best ) {
			const named = namedAfter( index );
			if ( named ) {
				for ( const block of named.blocks ) {
					entries.push( { item: {
						key: block.key,
						name: 'string' === typeof items[ block.key ] && items[ block.key ] ? items[ block.key ] : nameFromId( block.key ),
						rows: properties.slice( block.start, block.end ).map( ( property, n ) => ( { property, label: nameFromId( named.prefixes[ n ] ) } ) ),
					} } );
				}
				index = named.blocks[ named.blocks.length - 1 ].end;
				continue;
			}
			entries.push( { property: properties[ index ] } );
			index++;
			continue;
		}
		for ( const block of best.blocks ) {
			entries.push( { item: {
				key: block.prefix,
				name: nameFromId( block.prefix ),
				rows: properties.slice( block.start, block.end ).map( ( property, n ) => ( {
					property,
					label: best.suffixes[ n ] ? nameFromId( best.suffixes[ n ] ) : nameFromId( property.type ),
				} ) ),
			} } );
		}
		index = best.blocks[ best.blocks.length - 1 ].end;
	}
	return entries;
}
