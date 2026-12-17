/**
 * Plain names for the nodes of a template document, for the outline, the inspector and the
 * canvas toolbar. No React, no DOM.
 */
import { blockChildren, canHoldChildren, isBlock, nodeText } from '../source';
import { t, T } from '../i18n';
import Blocks from './blocks';

const TAG_NAMES = {
	h1: T( 'Heading' ), h2: T( 'Heading' ), h3: T( 'Heading' ), h4: T( 'Heading' ), h5: T( 'Heading' ), h6: T( 'Heading' ),
	p: T( 'Paragraph' ), span: T( 'Text' ), strong: T( 'Bold text' ), em: T( 'Italic text' ), b: T( 'Bold text' ), i: T( 'Italic text' ),
	img: T( 'Image' ), a: T( 'Link' ), ul: T( 'List' ), ol: T( 'Numbered list' ), li: T( 'List item' ), div: T( 'Box' ), section: T( 'Section' ),
	hr: T( 'Line' ), br: T( 'Line break' ), table: T( 'Table' ), figure: T( 'Figure' ), svg: T( 'Icon' ), button: T( 'Button' ),
};

let editorBlocks = null;

/**
 * The block descriptions with translated names and plans, from the overview route.
 *
 * @param {object} blocks overview.blocks.
 */
export function setEditorBlocks( blocks ) {
	editorBlocks = blocks;
}

/**
 * Description of a shortcode block: { name, description, group, plan, available, encloses }.
 *
 * @param {string} id Shortcode name.
 * @return {object} Description (empty object for unknown shortcodes).
 */
export function blockInfo( id ) {
	const source = editorBlocks && editorBlocks.blocks ? editorBlocks.blocks : Blocks.blocks;
	return source[ id ] || {};
}

/**
 * Name of a shortcode, as the old editor named it.
 *
 * @param {string} id Shortcode name.
 * @return {string} Name.
 */
export function shortcodeName( id ) {
	const info = blockInfo( id );
	if ( info.name ) {
		return info.name;
	}
	const name = id.replace( 'wprm-layout-', '' ).replace( 'wprm-recipe-', '' ).replace( 'wprm-', '' ).replace( /-/g, ' ' );
	return name.toLowerCase().replace( /\b[a-z]/g, ( letter ) => letter.toUpperCase() );
}

/**
 * Layout element description by layout type.
 *
 * @param {string} layout Layout type (container, column-container, column).
 * @return {object} Description.
 */
export function layoutInfo( layout ) {
	const source = editorBlocks && editorBlocks.layout ? editorBlocks.layout : Blocks.layout;
	return source.elements[ layout ] || {};
}

/**
 * Name of a class like wprm-meadow-header: "Header".
 *
 * @param {Array} classes Class entries.
 * @return {string|null} Name.
 */
function nameFromClasses( classes ) {
	const utility = /^wprm-(layout|align|padding|column|row|container|max|min|block|template|recipe|hide|show|spacer|header-|expandable|toggle|condition|float|border|shadow|clip|rotate|overlay)/;
	for ( const entry of classes || [] ) {
		if ( ! /^wprm-[a-z0-9-]+$/.test( entry.name ) || utility.test( entry.name ) ) {
			continue;
		}
		// wprm-meadow-header: drop "wprm-" and the template's own word.
		const words = entry.name.slice( 5 ).split( '-' );
		const rest = words.length > 1 ? words.slice( 1 ) : words;
		const name = rest.join( ' ' );
		if ( name.length > 2 ) {
			return name.charAt( 0 ).toUpperCase() + name.slice( 1 );
		}
	}
	return null;
}

/**
 * Plain description of a node.
 *
 * @param {object} part HTML document part.
 * @param {string} id Node id.
 * @return {object} { name, kind: shortcode|layout|element|text|code, icon, shortcode? }.
 */
export function describeNode( part, id ) {
	const node = part.nodes[ id ];
	if ( ! node ) {
		return { name: '', kind: 'code', icon: 'code' };
	}
	if ( 'shortcode' === node.kind ) {
		return { name: shortcodeName( node.name ), kind: 'shortcode', icon: iconFor( node.name ), shortcode: node.name, codeOnly: node.codeOnly || null };
	}
	if ( 'layout' === node.kind ) {
		const info = layoutInfo( node.layout );
		return { name: nameFromClasses( node.classes ) || info.name || t( 'Container' ), kind: 'layout', icon: 'column-container' === node.layout ? 'columns' : 'box', layout: node.layout, codeOnly: node.codeOnly || null };
	}
	if ( 'element' === node.kind ) {
		const fromClass = nameFromClasses( node.classes );
		const tag = TAG_NAMES[ node.tagName.toLowerCase() ];
		return { name: fromClass || ( tag ? t( tag ) : `<${ node.tagName }>` ), kind: 'element', icon: /^h[1-6]$/.test( node.tagName ) || 'p' === node.tagName || 'span' === node.tagName ? 'text' : 'box', codeOnly: node.codeOnly || null };
	}
	if ( 'text' === node.kind ) {
		const text = nodeText( part, id ).replace( /\s+/g, ' ' ).trim();
		return { name: text.length > 32 ? text.slice( 0, 30 ) + '…' : text, kind: 'text', icon: 'text' };
	}
	return { name: t( 'Code' ), kind: 'code', icon: 'code', codeOnly: node.codeOnly || node.kind };
}

/**
 * Icon name for a shortcode, for the outline.
 *
 * @param {string} name Shortcode name.
 * @return {string} Icon name.
 */
export function iconFor( name ) {
	if ( /image|photo|video|media/.test( name ) ) {
		return 'image';
	}
	if ( /author/.test( name ) ) {
		return 'person';
	}
	if ( /rating|stars/.test( name ) ) {
		return 'star';
	}
	if ( /time/.test( name ) ) {
		return 'clock';
	}
	if ( /print/.test( name ) ) {
		return 'print';
	}
	if ( /pin/.test( name ) ) {
		return 'pin';
	}
	if ( /ingredients|instructions|equipment|tags|meta|list/.test( name ) ) {
		return 'list';
	}
	if ( /nutrition/.test( name ) ) {
		return 'chart';
	}
	if ( /condition|expandable|toggle/.test( name ) ) {
		return 'eye';
	}
	return 'text';
}

/**
 * Nodes the outline shows under a parent: blocks, without comments and whitespace.
 *
 * @param {object} part HTML document part.
 * @param {string|null} parentId Parent id.
 * @return {Array} Ids.
 */
export function outlineChildren( part, parentId ) {
	return blockChildren( part, parentId ).filter( ( id ) => {
		const node = part.nodes[ id ];
		return 'comment' !== node.kind && isBlock( part, node );
	} );
}

/**
 * What a container holds, in a few words, so containers in the outline can be told apart:
 * "Print, Pinterest, Add to Collection". Containers inside it are looked into; their own name
 * is not repeated.
 *
 * @param {object} part HTML document part.
 * @param {string} id Container id.
 * @param {number} max Most names.
 * @return {string} Summary ('' for a block that is not a container or holds nothing).
 */
export function containerSummary( part, id, max = 3 ) {
	const node = part.nodes[ id ];
	if ( ! node || 'shortcode' === node.kind || ! canHoldChildren( node ) ) {
		return '';
	}
	const names = [];
	let more = false;
	const visit = ( parent ) => {
		for ( const child of outlineChildren( part, parent ) ) {
			if ( names.length >= max ) {
				more = true;
				return;
			}
			const childNode = part.nodes[ child ];
			if ( 'shortcode' !== childNode.kind && canHoldChildren( childNode ) && outlineChildren( part, child ).length ) {
				visit( child );
				continue;
			}
			// Spacers say nothing about what a container is for.
			if ( 'shortcode' === childNode.kind && 'wprm-spacer' === childNode.name ) {
				continue;
			}
			const name = describeNode( part, child ).name;
			if ( name && ! names.includes( name ) ) {
				names.push( name );
			}
		}
	};
	visit( id );
	return names.length ? names.join( ', ' ) + ( more ? ', …' : '' ) : '';
}

/**
 * Path from the root to a node, for the breadcrumb.
 *
 * @param {object} part HTML document part.
 * @param {string} id Node id.
 * @return {Array} Ids, outermost first.
 */
export function pathTo( part, id ) {
	const path = [];
	let current = id;
	while ( current && part.nodes[ current ] ) {
		path.unshift( current );
		current = part.nodes[ current ].parent;
	}
	return path;
}

/**
 * Nesting depth of a node.
 *
 * @param {object} part HTML document part.
 * @param {string} id Node id.
 * @return {number} Depth.
 */
export function depthOf( part, id ) {
	let depth = 0;
	let current = part.nodes[ id ] ? part.nodes[ id ].parent : null;
	while ( current ) {
		depth++;
		current = part.nodes[ current ].parent;
	}
	return depth;
}
