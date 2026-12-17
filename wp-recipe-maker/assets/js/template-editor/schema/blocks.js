/**
 * The shared description of template blocks (includes/public/template-editor/blocks.json),
 * read the same way PHP reads it (WPRM_Template_Blocks). Names, descriptions, groups, plans,
 * "new" badges, enclosing shortcodes and layout elements live there; shortcode attributes stay
 * in the PHP shortcode classes and reach the editor through wprm_admin_template.shortcodes.
 *
 * No React, no DOM.
 */
import description from '../../../../includes/public/template-editor/blocks.json';

const blocks = description.blocks;
const layout = description.layout;

/**
 * Shortcode ids that always wrap content ([name]...[/name]). With optional, also the ones that
 * can be used either way, such as [wprm-tip text="..."] and [wprm-tip]...[/wprm-tip].
 *
 * @param {boolean} optional Include shortcodes whose content is optional.
 * @return {Array} Ids.
 */
const enclosingShortcodes = ( optional = false ) => Object.keys( blocks ).filter( ( id ) => true === blocks[ id ].encloses || ( optional && 'optional' === blocks[ id ].encloses ) );

/**
 * Shortcode ids that still render but cannot be added.
 *
 * @return {Array} Ids.
 */
const hiddenShortcodes = () => Object.keys( blocks ).filter( ( id ) => blocks[ id ].hidden );

/**
 * Shortcode ids with a "New" badge.
 *
 * @return {Array} Ids.
 */
const newShortcodes = () => Object.keys( blocks ).filter( ( id ) => blocks[ id ].new );

/**
 * Groups for the add panel in the shape the old editor uses:
 * { key: { group, description, shortcodes: [ { id, name?, description } ] } }.
 *
 * @param {Array} layoutEntries Layout element entries to list after the expandable block.
 * @return {object} Groups.
 */
const addBlockGroups = ( layoutEntries = [] ) => {
	const groups = {};
	for ( const group of description.groups ) {
		const entries = [];
		for ( const [ id, block ] of Object.entries( blocks ) ) {
			if ( block.group !== group.id || block.hidden || false === block.templateShortcode ) {
				continue;
			}
			const entry = { id, description: block.description };
			if ( block.name ) {
				entry.name = block.name;
			}
			entries.push( entry );
			if ( 'wprm-expandable' === id ) {
				entries.push( ...layoutEntries );
			}
		}
		if ( entries.length ) {
			groups[ group.id ] = { group: group.name, description: group.description, shortcodes: entries };
		}
	}
	return groups;
};

/**
 * Value of a class-stored layout property for a list of class names.
 *
 * @param {object} property Layout property description.
 * @param {Array} classes Class names.
 * @return {string} Value.
 */
const classesToValue = ( property, classes ) => {
	const option = property.options.find( ( candidate ) => candidate.class && classes.includes( candidate.class ) );
	if ( option ) {
		return option.value;
	}
	// Hand-written classes with a known prefix, like wprm-padding-15, keep their value.
	const prefixed = property.prefix ? classes.find( ( name ) => name.startsWith( property.prefix ) ) : false;
	return prefixed ? prefixed.slice( property.prefix.length ) : property.default;
};

/**
 * Class names for a value of a class-stored layout property.
 *
 * @param {object} property Layout property description.
 * @param {string} value Value.
 * @return {Array} Class names (empty for the default).
 */
const valueToClasses = ( property, value ) => {
	const option = property.options.find( ( candidate ) => candidate.value === value );
	if ( option ) {
		return option.class ? [ option.class ] : [];
	}
	return property.prefix && value ? [ property.prefix + value ] : [];
};

/**
 * Every class name a layout property can write.
 *
 * @param {object} property Layout property description.
 * @return {Array} Class names.
 */
const propertyClasses = ( property ) => ( property.options || [] ).map( ( option ) => option.class ).filter( Boolean );

export default {
	description,
	blocks,
	groups: description.groups,
	layout,
	enclosingShortcodes,
	hiddenShortcodes,
	newShortcodes,
	addBlockGroups,
	classesToValue,
	valueToClasses,
	propertyClasses,
};
