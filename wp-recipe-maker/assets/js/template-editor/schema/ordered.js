/**
 * Ordered choices (round 7): a text setting that holds a comma-separated list of keys picked from
 * a known set (Jump To Section's Order, Meta Container's Selected Fields, Share Options Popup's
 * options). The shortcode describes the set with an "ordered" entry next to its text type, so PHP
 * stays the one source and anything that does not know the entry still sees a text setting:
 *
 *   'ordered' => {
 *     options: { key: name },            in the order they are offered
 *     groups: [ { name, keys } ],        optional: kinds of options (Meta Container)
 *     aliases: { other form: key },      optional: another name the front end reads as the key
 *     special: { key: { note, repeat, last } }, optional: keys with a note, repeatable ones ("line"),
 *                                        and ones that are always last ("others", round 8)
 *     separators: ',;',                  the characters the front end splits on
 *     spaces: 'trim' | 'remove',         trim each part, or take every space out first
 *     case: 'exact' | 'lower',           whether the front end lower-cases what it reads
 *     search: true,                      offer the options in a list with a search field
 *   }
 *
 * What is stored never changes shape: the same text the front end reads. Reading is as forgiving
 * as the front end is; writing is "a, b, c". A value the editor does not know stays in its place.
 * No React, no DOM.
 */

/**
 * The description of an ordered setting, with its defaults filled in; null for any other setting.
 *
 * @param {object} property Property (a shortcode attribute with an "ordered" entry).
 * @return {object|null} { options, order, groups, aliases, special, separators, spaces, lower, search }.
 */
export function orderedSpec( property ) {
	const ordered = property && property.ordered;
	if ( ! ordered || 'object' !== typeof ordered || ! ordered.options || 'object' !== typeof ordered.options ) {
		return null;
	}
	const options = {};
	const order = [];
	for ( const [ key, name ] of Object.entries( ordered.options ) ) {
		options[ key ] = String( name );
		order.push( key );
	}
	if ( ! order.length ) {
		return null;
	}
	const groups = Array.isArray( ordered.groups ) ? ordered.groups.map( ( group ) => ( {
		name: String( group.name || '' ),
		keys: ( Array.isArray( group.keys ) ? group.keys : [] ).filter( ( key ) => Object.prototype.hasOwnProperty.call( options, key ) ),
	} ) ).filter( ( group ) => group.keys.length ) : [];
	const aliases = {};
	if ( ordered.aliases && 'object' === typeof ordered.aliases && ! Array.isArray( ordered.aliases ) ) {
		for ( const [ alias, key ] of Object.entries( ordered.aliases ) ) {
			if ( Object.prototype.hasOwnProperty.call( options, key ) ) {
				aliases[ alias ] = key;
			}
		}
	}
	const special = {};
	if ( ordered.special && 'object' === typeof ordered.special && ! Array.isArray( ordered.special ) ) {
		for ( const [ key, entry ] of Object.entries( ordered.special ) ) {
			if ( Object.prototype.hasOwnProperty.call( options, key ) ) {
				special[ key ] = { note: String( ( entry && entry.note ) || '' ), repeat: !! ( entry && entry.repeat ), last: !! ( entry && entry.last ) };
			}
		}
	}
	return {
		options,
		order,
		groups,
		aliases,
		special,
		separators: 'string' === typeof ordered.separators && ordered.separators ? ordered.separators : ',',
		spaces: 'remove' === ordered.spaces ? 'remove' : 'trim',
		lower: 'lower' === ordered.case,
		search: !! ordered.search,
	};
}

const escape = ( text ) => text.replace( /[\\^$.*+?()[\]{}|/-]/g, '\\$&' );

/**
 * The items of a stored list, as the front end reads them: split on its separators, spaces taken
 * out or trimmed, empty parts left out (the front end shows nothing for them). Each item keeps the
 * text it was written as.
 *
 * @param {string} value Stored text.
 * @param {object} spec From orderedSpec().
 * @return {Array} [ { raw, key (null when not known), known, special } ].
 */
export function parseOrdered( value, spec ) {
	let text = String( value ?? '' );
	// "remove" is the share popup's str_replace( ' ', '' ): the space character only, and nothing is
	// trimmed after it, so an option after a tab or a line break is not one its front end reads
	// (review 17). The other lists are trimmed per item, as their front ends do.
	const removed = 'remove' === spec.spaces;
	if ( removed ) {
		text = text.replace( / /g, '' );
	}
	const splitter = new RegExp( `[${ escape( spec.separators ) }]` );
	return text.split( splitter ).map( ( part ) => ( removed ? part : part.trim() ) ).filter( ( part ) => '' !== part.trim() ).map( ( raw ) => {
		const read = spec.lower ? raw.toLowerCase() : raw;
		let key = null;
		if ( Object.prototype.hasOwnProperty.call( spec.options, read ) ) {
			key = read;
		} else if ( Object.prototype.hasOwnProperty.call( spec.aliases, read ) ) {
			key = spec.aliases[ read ];
		}
		const special = null !== key && Object.prototype.hasOwnProperty.call( spec.special, key );
		return { raw, key, known: null !== key, special, last: special && spec.special[ key ].last };
	} );
}

/**
 * The items as the list shows them (round 8): an item that is always last ("All other options")
 * goes to the end, the others keep their order. The front end reads it there wherever it is
 * written, so this is the same list; it is only written in this order once the list is changed.
 *
 * @param {Array} items Items from parseOrdered().
 * @return {Array} Items (the same array when nothing moves).
 */
export function pinLast( items ) {
	const last = items.filter( ( item ) => item.last );
	if ( ! last.length ) {
		return items;
	}
	const rest = items.filter( ( item ) => ! item.last );
	const next = rest.concat( last );
	return next.every( ( item, index ) => item === items[ index ] ) ? items : next;
}

/**
 * How many items of a shown list can be moved: the ones before the items that are always last.
 *
 * @param {Array} items Items from pinLast().
 * @return {number} Count.
 */
export function movableCount( items ) {
	let count = items.length;
	while ( count > 0 && items[ count - 1 ].last ) {
		count--;
	}
	return count;
}

/**
 * The list with an item added: at the end, or above the items that are always last.
 *
 * @param {Array} items Items from pinLast().
 * @param {object} item The new item.
 * @return {Array} Items.
 */
export function addItem( items, item ) {
	if ( item.last ) {
		return items.concat( [ item ] );
	}
	const at = movableCount( items );
	return items.slice( 0, at ).concat( [ item ], items.slice( at ) );
}

/**
 * Whether a stored list holds an item, as its front end reads it: by its key, whatever form it was
 * written in (capitals where the front end lowers them, wprm_course for course). For the settings
 * that only show when an item is in the list (a dependency of type "includes").
 *
 * @param {string} value Stored text.
 * @param {object} spec  From orderedSpec().
 * @param {string} key   The item asked for.
 * @return {boolean} Whether the list holds it.
 */
export function listHas( value, spec, key ) {
	const read = ( text ) => ( spec.lower ? String( text ).toLowerCase() : String( text ) );
	const wanted = read( key );
	const asKey = Object.prototype.hasOwnProperty.call( spec.aliases, wanted ) ? spec.aliases[ wanted ] : wanted;
	return parseOrdered( value, spec ).some( ( item ) => ( item.known ? item.key === asKey : read( item.raw ) === wanted ) );
}

/**
 * The stored text of a list of items: "a, b, c". A known item keeps the form it was written in
 * (wprm_course stays wprm_course), in lower case where the front end reads lower case; an item
 * the editor does not know is written as it was.
 *
 * @param {Array} items Items.
 * @param {object} spec From orderedSpec().
 * @return {string} Text.
 */
export function writeOrdered( items, spec ) {
	return items.map( ( item ) => ( item.known && spec.lower ? item.raw.toLowerCase() : item.raw ) ).join( ', ' );
}

/**
 * A new item for a key of the set.
 *
 * @param {string} key Key.
 * @param {object} spec From orderedSpec().
 * @return {object} Item.
 */
export function newItem( key, spec ) {
	const special = Object.prototype.hasOwnProperty.call( spec.special, key );
	return { raw: key, key, known: true, special, last: special && spec.special[ key ].last };
}

/**
 * The plain name of an item ("Prep Time"), or its key when the editor does not know it.
 *
 * @param {object} item Item.
 * @param {object} spec From orderedSpec().
 * @return {string} Name.
 */
export function itemName( item, spec ) {
	return item.known ? spec.options[ item.key ] : item.raw;
}

/**
 * The list with one item moved. Items that are always last do not move, and nothing is moved below
 * them.
 *
 * @param {Array} items Items.
 * @param {number} from Index of the item.
 * @param {number} to Index it gets in the new list.
 * @return {Array} Items.
 */
export function moveItem( items, from, to ) {
	// An item that is always last stays where it is, and nothing goes below it (round 8).
	const movable = movableCount( items );
	if ( from < 0 || from >= movable ) {
		return items;
	}
	const target = Math.max( 0, Math.min( movable - 1, to ) );
	if ( target === from ) {
		return items;
	}
	const next = items.slice();
	const [ item ] = next.splice( from, 1 );
	next.splice( target, 0, item );
	return next;
}

/**
 * Where an item dragged from one place lands when it is dropped in a gap: the gap is counted in
 * the list as it is (0 = before the first item, length = after the last).
 *
 * @param {number} from Index of the dragged item.
 * @param {number} gap Gap index.
 * @return {number} Index in the new list.
 */
export function dropIndex( from, gap ) {
	return gap > from ? gap - 1 : gap;
}

/**
 * The gap a drag can use: none past the items that are always last (round 8).
 *
 * @param {Array} items Items from pinLast().
 * @param {number} gap Gap index nearest to the pointer.
 * @return {number} Gap index.
 */
export function allowedGap( items, gap ) {
	return Math.min( gap, movableCount( items ) );
}

/**
 * The options that can still be added, in their groups ("Details", "Times", …) or as one list.
 * An option already in the list is left out, except a repeatable one ("line").
 *
 * @param {Array} items Items.
 * @param {object} spec From orderedSpec().
 * @param {string} search Words to look for in the names and keys.
 * @return {Array} [ { name (of the group, '' for one list), options: [ { key, name } ] } ].
 */
export function addableOptions( items, spec, search = '' ) {
	const chosen = new Set( items.filter( ( item ) => item.known ).map( ( item ) => item.key ) );
	const words = String( search || '' ).toLowerCase().split( /\s+/ ).filter( Boolean );
	const open = ( key ) => {
		if ( chosen.has( key ) && ! ( spec.special[ key ] && spec.special[ key ].repeat ) ) {
			return false;
		}
		const haystack = `${ spec.options[ key ] } ${ key.replace( /_/g, ' ' ) }`.toLowerCase();
		return words.every( ( word ) => haystack.includes( word ) );
	};
	const option = ( key ) => ( { key, name: spec.options[ key ] } );
	if ( ! spec.groups.length ) {
		const options = spec.order.filter( open ).map( option );
		return options.length ? [ { name: '', options } ] : [];
	}
	const grouped = new Set( spec.groups.flatMap( ( group ) => group.keys ) );
	const groups = spec.groups.map( ( group ) => ( { name: group.name, options: group.keys.filter( open ).map( option ) } ) );
	const rest = spec.order.filter( ( key ) => ! grouped.has( key ) && open( key ) ).map( option );
	if ( rest.length ) {
		groups.push( { name: '', options: rest } );
	}
	return groups.filter( ( group ) => group.options.length );
}

/**
 * What changed between two lists, for the History line: one item added or removed, or the order.
 *
 * @param {Array} before Items before.
 * @param {Array} after Items after.
 * @param {object} spec From orderedSpec().
 * @return {object} { kind: 'added' | 'removed' | 'moved' | 'changed', name }.
 */
export function describeOrderedChange( before, after, spec ) {
	before = pinLast( before );
	after = pinLast( after );
	const raws = ( list ) => list.map( ( item ) => item.raw );
	const a = raws( before );
	const b = raws( after );
	if ( b.length === a.length + 1 ) {
		for ( let index = 0; index < b.length; index++ ) {
			const without = b.slice( 0, index ).concat( b.slice( index + 1 ) );
			if ( without.join( '\n' ) === a.join( '\n' ) ) {
				return { kind: 'added', name: itemName( after[ index ], spec ) };
			}
		}
	}
	if ( a.length === b.length + 1 ) {
		for ( let index = 0; index < a.length; index++ ) {
			const without = a.slice( 0, index ).concat( a.slice( index + 1 ) );
			if ( without.join( '\n' ) === b.join( '\n' ) ) {
				return { kind: 'removed', name: itemName( before[ index ], spec ) };
			}
		}
	}
	if ( a.length === b.length && a.slice().sort().join( '\n' ) === b.slice().sort().join( '\n' ) ) {
		return { kind: 'moved', name: '' };
	}
	return { kind: 'changed', name: '' };
}

/**
 * What differs between two lists, for the History and the publish review: the names added, the
 * names removed and whether the items both lists have stand in another order. An item is the same
 * item when its key is (or, for a value the site does not know, its text); a line that is there
 * twice counts twice. Both are compared as shown, with the items that are always last at the end,
 * so "All other options" written in the middle is the same list as with it at the end.
 *
 * @param {Array} before Items from parseOrdered().
 * @param {Array} after Items from parseOrdered().
 * @param {object} spec From orderedSpec().
 * @return {object} { added: names, removed: names, reordered }.
 */
export function orderedDifference( before, after, spec ) {
	before = pinLast( before );
	after = pinLast( after );
	const id = ( item ) => ( item.known ? `key:${ item.key }` : `raw:${ item.raw }` );
	// Takes the items of one list that the other does not have, one for one.
	const without = ( list, other ) => {
		const left = other.map( id );
		const kept = [];
		const extra = [];
		for ( const item of list ) {
			const at = left.indexOf( id( item ) );
			if ( -1 === at ) {
				extra.push( item );
			} else {
				left.splice( at, 1 );
				kept.push( id( item ) );
			}
		}
		return { kept, extra };
	};
	const gone = without( before, after );
	const added = without( after, before );
	return {
		added: added.extra.map( ( item ) => itemName( item, spec ) ),
		removed: gone.extra.map( ( item ) => itemName( item, spec ) ),
		reordered: gone.kept.join( '\n' ) !== added.kept.join( '\n' ),
	};
}

/**
 * The settings of a section in the order of its ordered choice (round 7): the item groups whose
 * key is an option of the list (Jump To Section's Ingredients, Equipment, …) take the list's order,
 * and the ones not in the list come last, marked "off". Other entries keep their place.
 *
 * @param {Array} entries From itemGroups(): { property } or { item: { key, … } }.
 * @param {object} property The ordered setting of the section.
 * @return {Array} Entries; an item not in the list has off: true.
 */
export function followOrder( entries, property ) {
	const spec = orderedSpec( property );
	if ( ! spec ) {
		return entries;
	}
	const chosen = parseOrdered( property.value, spec ).filter( ( item ) => item.known ).map( ( item ) => item.key );
	const slots = [];
	const items = [];
	entries.forEach( ( entry, index ) => {
		if ( entry.item && Object.prototype.hasOwnProperty.call( spec.options, entry.item.key ) ) {
			slots.push( index );
			items.push( entry );
		}
	} );
	if ( items.length < 2 ) {
		return entries;
	}
	const position = ( entry ) => {
		const at = chosen.indexOf( entry.item.key );
		return -1 === at ? chosen.length + items.indexOf( entry ) : at;
	};
	const sorted = items.slice().sort( ( a, b ) => position( a ) - position( b ) );
	const result = entries.slice();
	slots.forEach( ( slot, index ) => {
		const entry = sorted[ index ];
		result[ slot ] = chosen.includes( entry.item.key ) ? entry : { ...entry, off: true };
	} );
	return result;
}
