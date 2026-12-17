/**
 * What changes for readers when a draft is published, in plain words, for the review and for the
 * description of the saved version. No React.
 */
import { describeChanges, parseTemplate } from '../source';
import { editPart } from '../source/document';
import { diffReplacements } from '../source/text';
import { t, tn } from '../i18n';
import { describeNode } from './describe';
import { orderedDifference, orderedSpec, parseOrdered } from './ordered';
import { nameFromId } from './properties';

/**
 * The published document and the draft's document with the same ids, so they can be compared.
 *
 * @param {object} published { html, css } of the template.
 * @param {object} doc The draft's document.
 * @param {object} options Parser options ({ shortcodes }).
 * @return {object} { before, after }.
 */
export function comparableDocs( published, doc, options = {} ) {
	const before = parseTemplate( { html: published.html || '', css: published.css || '' }, options );
	// Several small replacements, not one from the first change to the last: blocks between two
	// changed blocks keep their ids, so they are not read as removed and added again.
	let after = editPart( before, 'html', diffReplacements( before.html.source, doc.html.source ) );
	after = editPart( after, 'css', diffReplacements( before.css.source, doc.css.source ) );
	return { before, after };
}

/**
 * A value as people read it.
 *
 * @param {*} value Value.
 * @return {string} Text.
 */
const shown = ( value, fallback = null ) => {
	if ( null === value || undefined === value || '' === value ) {
		return null === fallback ? t( 'nothing' ) : fallback;
	}
	return String( value ).length > 40 ? String( value ).slice( 0, 38 ) + '…' : String( value );
};

/**
 * The value a block setting has when the template does not set it: the shortcode's default, as
 * the PHP shortcode class describes it.
 *
 * @param {object} data Shortcode descriptions (wprm_admin_template.shortcodes).
 * @param {object} node Shortcode node.
 * @param {string} name Attribute name.
 * @return {object} { value, name } (value is '' when no default is known).
 */
function attributeDefault( data, node, name ) {
	const options = node && data && data[ node.name ] && data[ node.name ][ name ] ? data[ node.name ][ name ] : null;
	const value = options && null !== options.default && undefined !== options.default ? String( options.default ) : '';
	return { value, name: options && options.name ? options.name : '', options: options || {} };
}

/**
 * A setting that names a template, in words: the template's name, or what an empty value follows.
 *
 * @param {string} value Slug or ''.
 * @param {object} options The setting's description ({ follow }).
 * @return {string} Words.
 */
function templateShown( value, options ) {
	if ( ! value ) {
		return options.follow || t( 'Follow the setting' );
	}
	const templates = ( 'undefined' !== typeof window && window.wprm_admin_template && window.wprm_admin_template.templates ) || {};
	return templates[ value ] && templates[ value ].name ? templates[ value ].name : value;
}

/**
 * A block setting's value in words: a value that is not set reads as its default.
 *
 * @param {*} value Value or null when the template does not set it.
 * @param {object} fallback { value } from attributeDefault().
 * @return {string} Words.
 */
const settingShown = ( value, fallback ) => {
	if ( 'template' === ( fallback.options || {} ).type ) {
		return templateShown( null === value || undefined === value ? fallback.value : value, fallback.options );
	}
	if ( null !== value && undefined !== value ) {
		return shown( value, t( 'empty' ) );
	}
	return fallback.value ? shown( fallback.value ) : t( 'its default' );
};

/**
 * A change of an ordered choice (round 7) in the list's own words: "Video added; Notes removed;
 * order changed". A change in how the list is written only (spaces) says so.
 *
 * @param {object} spec From orderedSpec().
 * @param {string} from Value before.
 * @param {string} to Value after.
 * @return {string} Words.
 */
const orderedWords = ( spec, from, to ) => {
	const difference = orderedDifference( parseOrdered( from, spec ), parseOrdered( to, spec ), spec );
	const parts = [];
	if ( difference.added.length ) {
		parts.push( t( '%items% added', { items: difference.added.join( ', ' ) } ) );
	}
	if ( difference.removed.length ) {
		parts.push( t( '%items% removed', { items: difference.removed.join( ', ' ) } ) );
	}
	if ( difference.reordered ) {
		parts.push( parts.length ? t( 'order changed' ) : t( 'Order changed' ) );
	}
	return parts.length ? parts.join( '; ' ) : t( 'The same list, written differently' );
};

/**
 * Lines for the review: { title, detail, from?, to?, type?, ref }. `ref` says what the line is
 * about (schema/revert.js takes one line back with it): { kind: name|property|block|added|
 * removed|moved|otherHtml|otherCss, id?, ... }, ids of the published document as comparableDocs()
 * parses it.
 *
 * @param {object} published Template as published ({ name, html, css }).
 * @param {object} content Draft content ({ name, doc }).
 * @param {object} options Parser options.
 * @return {Array} Lines.
 */
export function readerChanges( published, content, options = {} ) {
	const lines = [];
	const data = options.data || ( 'undefined' !== typeof window && window.wprm_admin_template && window.wprm_admin_template.shortcodes ) || {};
	if ( ( published.name || '' ) !== ( content.name || '' ) ) {
		lines.push( { title: t( 'Name' ), detail: t( '%from% becomes %to%', { from: shown( published.name ), to: shown( content.name ) } ), ref: { kind: 'name' } } );
	}
	const { before, after } = comparableDocs( published, content.doc, options );
	const changes = describeChanges( before, after );
	const nameIn = ( part, id ) => ( part.nodes[ id ] ? describeNode( part, id ).name : '' );

	for ( const property of changes.properties ) {
		lines.push( {
			title: property.name || nameFromId( property.id ),
			detail: t( '%from% becomes %to%', { from: shown( property.from ), to: shown( property.to ) } ),
			type: property.type,
			from: property.from,
			to: property.to,
			ref: { kind: 'property', id: property.id, from: property.from },
		} );
	}

	// Block settings, one line per block.
	const byBlock = new Map();
	for ( const attribute of changes.attributes ) {
		if ( ! byBlock.has( attribute.id ) ) {
			byBlock.set( attribute.id, [] );
		}
		byBlock.get( attribute.id ).push( attribute );
	}
	for ( const [ id, attributes ] of byBlock ) {
		const title = nameIn( after.html, id );
		if ( 1 === attributes.length && attributes[ 0 ].name ) {
			const attribute = attributes[ 0 ];
			const node = after.html.nodes[ id ] || before.html.nodes[ id ];
			const fallback = attributeDefault( data, node, attribute.name );
			const spec = orderedSpec( fallback.options );
			const setting = fallback.name || nameFromId( attribute.name );
			lines.push( {
				title,
				detail: spec
					? t( '%setting%: %change%', { setting, change: orderedWords( spec, null === attribute.from ? fallback.value : attribute.from, null === attribute.to ? fallback.value : attribute.to ) } )
					: t( '%setting%: %from% becomes %to%', { setting, from: settingShown( attribute.from, fallback ), to: settingShown( attribute.to, fallback ) } ),
				from: null === attribute.from ? fallback.value : attribute.from,
				to: null === attribute.to ? fallback.value : attribute.to,
				type: /color/i.test( attribute.name ) ? 'color' : undefined,
				ref: { kind: 'block', id, attributes },
			} );
		} else if ( attributes.every( ( attribute ) => attribute.name ) ) {
			lines.push( { title, detail: tn( attributes.length, '%count% setting changed', '%count% settings changed', { count: attributes.length } ), ref: { kind: 'block', id, attributes } } );
		} else {
			lines.push( { title, detail: t( 'Its look or layout changed' ), ref: { kind: 'block', id, attributes } } );
		}
	}
	for ( const added of changes.added ) {
		lines.push( { title: nameIn( after.html, added.id ), detail: t( 'Added' ), ref: { kind: 'added', id: added.id } } );
	}
	for ( const removed of changes.removed ) {
		lines.push( { title: nameIn( before.html, removed.id ), detail: t( 'Removed' ), ref: { kind: 'removed', id: removed.id } } );
	}
	for ( const moved of changes.moved ) {
		lines.push( { title: nameIn( after.html, moved.id ), detail: t( 'Moved' ), ref: { kind: 'moved', id: moved.id, from: moved.from || moved.id } } );
	}
	if ( changes.otherHtml ) {
		lines.push( { title: t( 'HTML' ), detail: t( 'Other changes made in the code' ), ref: { kind: 'otherHtml' } } );
	}
	if ( changes.otherCss ) {
		lines.push( { title: t( 'CSS' ), detail: t( 'Other changes made in the code' ), ref: { kind: 'otherCss' } } );
	}
	return lines;
}

/**
 * The description stored with the saved version.
 *
 * @param {Array} lines Lines from readerChanges().
 * @return {object} { summary, changes }.
 */
export function publicationDescription( lines ) {
	const changes = lines.map( ( line ) => `${ line.title }: ${ line.detail }` );
	let summary = '';
	if ( 1 === lines.length ) {
		summary = changes[ 0 ];
	} else if ( lines.length ) {
		summary = tn( lines.length, '%count% change', '%count% changes', { count: lines.length } );
	}
	return { summary, changes };
}
