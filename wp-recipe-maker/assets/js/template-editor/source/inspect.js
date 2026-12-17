/**
 * Read-only views of template documents: the template properties declared in the CSS and a
 * structured description of what changed between two documents of the same session.
 */

import { decodeAttributeValue } from './shortcode';
import { isBlock } from './document';

/**
 * Template properties: declarations named by a property comment (/* wprm_accent_color
 * type=color *\/). One property can name several declarations; they share one value.
 *
 * @param {object} css CSS document part.
 * @return {Array} { id, name, type, fields, value, consistent, declarations }.
 */
export function getProperties( css ) {
	const properties = new Map();
	for ( const id of css.order ) {
		const node = css.nodes[ id ];
		if ( 'declaration' !== node.kind || ! node.propertyComment ) {
			continue;
		}
		const comment = css.nodes[ node.propertyComment ].property;
		let property = properties.get( comment.id );
		if ( ! property ) {
			const fields = {};
			for ( const field of comment.fields ) {
				// Same rule as PHP: the first occurrence of a key wins and these keys are reserved.
				if ( ! ( field.key in fields ) && ! [ 'id', 'name', 'default', 'value' ].includes( field.key ) ) {
					fields[ field.key ] = field.value;
				}
			}
			property = {
				id: comment.id,
				name: comment.id.replace( /_/g, ' ' ).replace( /\b[a-z]/g, ( letter ) => letter.toUpperCase() ),
				type: fields.type || 'text',
				fields,
				value: node.value,
				consistent: true,
				declarations: [],
			};
			properties.set( comment.id, property );
		} else if ( property.value !== node.value ) {
			property.consistent = false;
		}
		property.declarations.push( id );
	}
	return Array.from( properties.values() );
}

/**
 * Short label of a block for change lists.
 *
 * @param {object} node Node.
 * @return {string} Label.
 */
function label( node ) {
	if ( 'shortcode' === node.kind ) {
		return node.name;
	}
	if ( 'layout' === node.kind ) {
		return 'wprm-layout-' + node.layout;
	}
	if ( 'element' === node.kind ) {
		return node.tagName;
	}
	return node.kind;
}

/**
 * Attribute values of a shortcode, last occurrence winning like WordPress.
 *
 * @param {object} node Shortcode node.
 * @return {object} Name to decoded value.
 */
function attributeMap( node ) {
	const map = {};
	for ( const attribute of node.attributes ) {
		if ( attribute.name ) {
			map[ attribute.name ] = decodeAttributeValue( attribute.value );
		}
	}
	return map;
}

/**
 * Blocks that kept their parent but changed place among the siblings that also stayed: the ones
 * outside the longest run that kept its order (longest common subsequence of the old and new
 * order). That is the smallest set of blocks that moved: one move by the person is one block,
 * also when the text of its neighbours moved with it. When two runs are as long (two swapped
 * neighbours), the block that comes first in the old order is the one that moved.
 *
 * @param {object} before HTML part before.
 * @param {object} after HTML part after.
 * @param {Map} toBefore Id after => the same block's id before (the same id, or the block it was
 *                       paired with when its text moved in a way the ids could not follow).
 * @return {Set} Ids before.
 */
function reorderedIds( before, after, toBefore ) {
	const toAfter = new Map( Array.from( toBefore, ( [ afterId, beforeId ] ) => [ beforeId, afterId ] ) );
	const result = new Set();
	const parents = [ null, ...before.order.filter( ( id ) => before.nodes[ id ].children && toAfter.has( id ) ) ];
	for ( const parent of parents ) {
		const afterParent = null === parent ? null : toAfter.get( parent );
		const childrenOf = ( part, id ) => ( null === id ? part.roots : part.nodes[ id ].children || [] );
		// The blocks under this parent on both sides, as ids before.
		const a = childrenOf( before, parent ).filter( ( id ) => 'text' !== before.nodes[ id ].kind && toAfter.has( id ) && after.nodes[ toAfter.get( id ) ].parent === afterParent );
		const b = childrenOf( after, afterParent ).filter( ( id ) => 'text' !== after.nodes[ id ].kind && toBefore.has( id ) && before.nodes[ toBefore.get( id ) ].parent === parent ).map( ( id ) => toBefore.get( id ) );
		if ( a.join() === b.join() ) {
			continue;
		}
		// Longest common subsequence.
		const table = Array.from( { length: a.length + 1 }, () => new Array( b.length + 1 ).fill( 0 ) );
		for ( let i = a.length - 1; i >= 0; i-- ) {
			for ( let j = b.length - 1; j >= 0; j-- ) {
				table[ i ][ j ] = a[ i ] === b[ j ] ? table[ i + 1 ][ j + 1 ] + 1 : Math.max( table[ i + 1 ][ j ], table[ i ][ j + 1 ] );
			}
		}
		const common = new Set();
		for ( let i = 0, j = 0; i < a.length && j < b.length; ) {
			if ( a[ i ] === b[ j ] ) {
				common.add( a[ i ] );
				i++;
				j++;
			} else if ( table[ i + 1 ][ j ] >= table[ i ][ j + 1 ] ) {
				// On a tie the earlier old block is left out of the run: it is the one that moved.
				i++;
			} else {
				j++;
			}
		}
		a.filter( ( id ) => ! common.has( id ) ).forEach( ( id ) => result.add( id ) );
	}
	return result;
}

/**
 * What changed between two documents of one editing session (ids must come from the same
 * session). Used for "Review changes" and for the description of a saved version.
 *
 * @param {object} before Document before.
 * @param {object} after Document after.
 * @return {object} { properties, fields, added, removed, moved, attributes, htmlChanged, cssChanged,
 *                  otherHtml, otherCss, counterparts: id after => id before of the blocks that are on
 *                  both sides (the same id, or the block a moved text was paired with) }.
 */
export function describeChanges( before, after ) {
	const changes = {
		properties: [],
		fields: [],
		added: [],
		removed: [],
		moved: [],
		attributes: [],
		htmlChanged: before.html.source !== after.html.source,
		cssChanged: before.css.source !== after.css.source,
		otherHtml: false,
		otherCss: false,
	};

	// Properties.
	const beforeProperties = new Map( getProperties( before.css ).map( ( property ) => [ property.id, property ] ) );
	const afterProperties = new Map( getProperties( after.css ).map( ( property ) => [ property.id, property ] ) );
	for ( const [ id, property ] of afterProperties ) {
		const old = beforeProperties.get( id );
		if ( old && old.value !== property.value ) {
			changes.properties.push( { id, name: property.name, type: property.type, from: old.value, to: property.value } );
		}
		if ( old ) {
			for ( const key of new Set( [ ...Object.keys( old.fields ), ...Object.keys( property.fields ) ] ) ) {
				if ( old.fields[ key ] !== property.fields[ key ] ) {
					changes.fields.push( { id, key, from: old.fields[ key ] ?? null, to: property.fields[ key ] ?? null } );
				}
			}
		}
	}

	// Blocks.
	const blocks = ( part ) => part.order.filter( ( id ) => isBlock( part, part.nodes[ id ] ) && 'text' !== part.nodes[ id ].kind );
	const beforeBlocks = blocks( before.html );
	const afterBlocks = new Set( blocks( after.html ) );
	for ( const id of afterBlocks ) {
		const node = after.html.nodes[ id ];
		const old = before.html.nodes[ id ];
		if ( ! old ) {
			if ( null === node.parent || before.html.nodes[ node.parent ] ) {
				changes.added.push( { id, label: label( node ) } );
			}
			continue;
		}
		if ( 'shortcode' === node.kind ) {
			const from = attributeMap( old );
			const to = attributeMap( node );
			for ( const name of new Set( [ ...Object.keys( from ), ...Object.keys( to ) ] ) ) {
				if ( from[ name ] !== to[ name ] ) {
					changes.attributes.push( { id, label: label( node ), name, from: from[ name ] ?? null, to: to[ name ] ?? null } );
				}
			}
		} else if ( 'layout' === node.kind || 'element' === node.kind ) {
			const oldTag = before.html.source.slice( old.startTag.start, old.startTag.end );
			const newTag = after.html.source.slice( node.startTag.start, node.startTag.end );
			if ( oldTag !== newTag ) {
				changes.attributes.push( { id, label: label( node ), name: null, from: oldTag, to: newTag } );
			}
		}
	}
	for ( const id of beforeBlocks ) {
		const node = before.html.nodes[ id ];
		if ( ! after.html.nodes[ id ] && ( null === node.parent || after.html.nodes[ node.parent ] ) ) {
			changes.removed.push( { id, label: label( node ) } );
		}
	}

	// A block that was moved by hand in the code, or whose text moved in a way the ids could not
	// follow, reads as removed in one spot and added in another. Pair those: the same text is a
	// move; the same shortcode (the only one of its name on both sides) is a move with its
	// changed settings. Nothing that still exists is called removed.
	const textOf = ( part, id ) => part.source.slice( part.nodes[ id ].start, part.nodes[ id ].end ).trim();
	// Blocks inside an added block count too: a block moved into a new container is moved, not
	// removed.
	const addedIds = new Set( changes.added.map( ( entry ) => entry.id ) );
	const insideAdded = ( id ) => {
		for ( let parent = after.html.nodes[ id ].parent; parent; parent = after.html.nodes[ parent ].parent ) {
			if ( addedIds.has( parent ) ) {
				return true;
			}
		}
		return false;
	};
	const nested = blocks( after.html ).filter( ( id ) => ! before.html.nodes[ id ] && ! addedIds.has( id ) && insideAdded( id ) ).map( ( id ) => ( { id, nested: true } ) );
	const paired = new Map(); // Id after => id before.
	const pair = ( match ) => {
		for ( const added of [ ...changes.added, ...nested ] ) {
			const node = after.html.nodes[ added.id ];
			if ( added.paired ) {
				continue;
			}
			const removed = changes.removed.find( ( entry ) => match( before.html.nodes[ entry.id ], node, entry.id, added.id ) );
			if ( ! removed ) {
				continue;
			}
			added.paired = true;
			if ( ! added.nested ) {
				changes.added.splice( changes.added.indexOf( added ), 1 );
			}
			changes.removed.splice( changes.removed.indexOf( removed ), 1 );
			paired.set( added.id, removed.id );
			if ( 'shortcode' === node.kind ) {
				const from = attributeMap( before.html.nodes[ removed.id ] );
				const to = attributeMap( node );
				for ( const name of new Set( [ ...Object.keys( from ), ...Object.keys( to ) ] ) ) {
					if ( from[ name ] !== to[ name ] ) {
						changes.attributes.push( { id: added.id, label: label( node ), name, from: from[ name ] ?? null, to: to[ name ] ?? null } );
					}
				}
			}
		}
	};
	pair( ( old, node, oldId, newId ) => old.kind === node.kind && textOf( before.html, oldId ) === textOf( after.html, newId ) );
	const unique = ( list, part, node ) => 1 === list.filter( ( entry ) => 'shortcode' === part.nodes[ entry.id ].kind && part.nodes[ entry.id ].name === node.name ).length;
	pair( ( old, node ) => 'shortcode' === node.kind && 'shortcode' === old.kind && old.name === node.name && unique( [ ...changes.added, ...nested.filter( ( entry ) => ! entry.paired ) ], after.html, node ) && unique( changes.removed, before.html, old ) );

	// Moved: under another parent, or out of the longest run of its siblings that kept its order.
	// A block whose text moved in a way the ids could not follow counts by the block it was paired
	// with, so its neighbours are not called moved too.
	const toBefore = new Map();
	for ( const id of after.html.order ) {
		if ( paired.has( id ) ) {
			toBefore.set( id, paired.get( id ) );
		} else if ( before.html.nodes[ id ] ) {
			toBefore.set( id, id );
		}
	}
	changes.counterparts = toBefore;
	const reordered = reorderedIds( before.html, after.html, toBefore );
	for ( const id of blocks( after.html ) ) {
		if ( ! toBefore.has( id ) ) {
			continue;
		}
		const from = toBefore.get( id );
		const node = after.html.nodes[ id ];
		const parentNow = null === node.parent ? null : toBefore.get( node.parent );
		if ( before.html.nodes[ from ].parent !== parentNow || reordered.has( from ) ) {
			changes.moved.push( from === id ? { id, label: label( node ) } : { id, label: label( node ), from } );
		}
	}

	// Anything else in the CSS: compare with property values put back.
	if ( changes.cssChanged ) {
		const strip = ( part ) => part.order
			.map( ( id ) => part.nodes[ id ] )
			.filter( ( node ) => ! node.children )
			.map( ( node ) => ( 'declaration' === node.kind && node.propertyComment ? 'property:' + part.nodes[ node.propertyComment ].property.id : part.source.slice( node.start, node.end ) ) )
			.join( '' );
		changes.otherCss = strip( before.css ) !== strip( after.css ) && ! changes.fields.length;
	}
	changes.otherHtml = changes.htmlChanged && ! changes.added.length && ! changes.removed.length && ! changes.moved.length && ! changes.attributes.length;
	return changes;
}
