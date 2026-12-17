/**
 * Which one a block is, in words (round 6, note A1): when a list names blocks among each other
 * ("Copy style to…", the review), two blocks of the same kind are told apart by what they show
 * ("Prep time, Cook time, Total time", "“Print Recipe”") and, when that is not enough, by where
 * they are ("in the column with Image and Name", "2nd of 3 on your card"). No React, no DOM.
 */
import { t } from '../i18n';
import { containerSummary, describeNode, outlineChildren } from './describe';
import { attributeValues, nameFromId } from './properties';
import { insidePhrase, outerBlock } from './spots';

// Meta container fields that stand for a set ("times" shows every time).
const FIELD_SETS = {
	times: () => t( 'Prep time, Cook time, Total time' ),
	tags: () => t( 'Course, Cuisine, Keyword' ),
};

/**
 * "prep_time" → "Prep time".
 *
 * @param {string} id Field id.
 * @return {string} Words.
 */
const fieldName = ( id ) => {
	const name = nameFromId( String( id ).trim() ).toLowerCase();
	return name.charAt( 0 ).toUpperCase() + name.slice( 1 );
};

/**
 * Text cut to a few words, in quotes.
 *
 * @param {string} text Text.
 * @param {number} max Most characters.
 * @return {string} Quoted text.
 */
const quoted = ( text, max = 28 ) => {
	const clean = String( text ).replace( /<[^>]*>/g, '' ).replace( /\s+/g, ' ' ).trim();
	return clean ? `“${ clean.length > max ? clean.slice( 0, max - 1 ).trim() + '…' : clean }”` : '';
};

/**
 * What a block shows, in a few words: the fields of a meta container, the text or label of a
 * button or a field, the header of a list, the icon of an icon, what a container holds, the first
 * words of a text ('' when there is nothing that tells it apart).
 *
 * @param {object} part HTML part.
 * @param {string} id Block id.
 * @return {string} Words.
 */
export function blockShows( part, id ) {
	const node = part.nodes[ id ];
	if ( ! node ) {
		return '';
	}
	if ( 'shortcode' !== node.kind ) {
		if ( 'text' === node.kind ) {
			return '';
		}
		return containerSummary( part, id );
	}
	const values = attributeValues( node );
	if ( 'wprm-recipe-meta-container' === node.name ) {
		const fields = values.fields || 'times';
		if ( 'custom' === fields ) {
			return String( values.selected_fields || '' ).split( /[,;]/ ).filter( ( entry ) => entry.trim() ).map( fieldName ).join( ', ' );
		}
		return FIELD_SETS[ fields ] ? FIELD_SETS[ fields ]() : fieldName( fields );
	}
	for ( const key of [ 'text', 'label', 'header', 'custom_text' ] ) {
		if ( values[ key ] && values[ key ].trim() ) {
			return quoted( values[ key ] );
		}
	}
	if ( values.field ) {
		return fieldName( values.field );
	}
	if ( values.key ) {
		return fieldName( values.key );
	}
	if ( values.type && /time/.test( node.name ) ) {
		return fieldName( `${ values.type }_time` );
	}
	// Only an Icon block is told apart by its icon; a button or a rating is not known by it.
	if ( values.icon && 'wprm-icon' === node.name ) {
		return t( '%icon% icon', { icon: fieldName( values.icon.replace( /-\d+$/, '' ) ) } );
	}
	if ( 'wprm-spacer' === node.name ) {
		return values.size ? t( '%size% of space', { size: values.size } ) : '';
	}
	if ( values.style && values.style.trim() ) {
		return t( '%style% style', { style: fieldName( values.style.replace( /-/g, '_' ) ) } );
	}
	return '';
}

/**
 * Where a block is, in words: "in the column with Image and Name", "inside Expandable", or "on
 * your card" for a block directly on it.
 *
 * @param {object} part HTML part.
 * @param {string} id Block id.
 * @return {string} Words, starting with a small letter.
 */
export function blockWhere( part, id ) {
	const node = part.nodes[ id ];
	const parent = node ? node.parent ?? null : null;
	if ( ! parent || parent === outerBlock( part ) ) {
		return t( 'on your card' );
	}
	return insidePhrase( part, parent ) || t( 'inside %name%', { name: describeNode( part, parent ).name } );
}

/**
 * An ordinal in words: 1st, 2nd, 3rd, 4th.
 *
 * @param {number} number Number.
 * @return {string} Ordinal.
 */
export function ordinal( number ) {
	const words = [ t( '1st' ), t( '2nd' ), t( '3rd' ), t( '4th' ), t( '5th' ), t( '6th' ), t( '7th' ), t( '8th' ), t( '9th' ), t( '10th' ) ];
	return words[ number - 1 ] || t( 'number %number%', { number } );
}

/**
 * A second line for each block of a list, so no two rows read the same: what it shows; where it
 * is when blocks of the same name show the same; and, when even that is the same, which one it
 * is in reading order ("2nd of 3 on your card").
 *
 * @param {object} part HTML part.
 * @param {Array} ids Blocks of the list (any order).
 * @param {Array} others Blocks the list is read next to (the block the panel is about), whose
 *                       names count as repeats too.
 * @return {object} id => second line ('' when the name alone is clear).
 */
export function blockDetails( part, ids, others = [] ) {
	const all = [ ...ids, ...others ];
	const name = ( id ) => describeNode( part, id ).name;
	const shows = Object.fromEntries( all.map( ( id ) => [ id, blockShows( part, id ) ] ) );
	const details = {};
	for ( const id of ids ) {
		const same = all.filter( ( other ) => name( other ) === name( id ) );
		if ( same.length < 2 ) {
			details[ id ] = shows[ id ];
			continue;
		}
		const sameShows = same.filter( ( other ) => shows[ other ] === shows[ id ] );
		if ( sameShows.length < 2 ) {
			details[ id ] = shows[ id ];
			continue;
		}
		const where = blockWhere( part, id );
		const sameWhere = sameShows.filter( ( other ) => blockWhere( part, other ) === where );
		let text = where;
		if ( sameWhere.length > 1 ) {
			const order = readingOrder( part );
			const ranked = [ ...sameWhere ].sort( ( a, b ) => order.indexOf( a ) - order.indexOf( b ) );
			text = t( '%nth% of %count% %where%', { nth: ordinal( ranked.indexOf( id ) + 1 ), count: ranked.length, where } );
		}
		details[ id ] = [ shows[ id ], text ].filter( Boolean ).join( ' · ' );
	}
	return details;
}

/**
 * Every block in reading order, as the outline lists them.
 *
 * @param {object} part HTML part.
 * @return {Array} Ids.
 */
function readingOrder( part ) {
	const ids = [];
	const visit = ( parent ) => {
		for ( const id of outlineChildren( part, parent ) ) {
			ids.push( id );
			if ( part.nodes[ id ].children ) {
				visit( id );
			}
		}
	};
	visit( null );
	return ids;
}

/**
 * A block's name with what tells it apart, on one line: "Meta Container (Prep time, Cook time,
 * Total time)". For messages: toasts, History and the review.
 *
 * @param {object} part HTML part.
 * @param {string} id Block id.
 * @param {object} details From blockDetails().
 * @return {string} Name.
 */
export function nameWithDetail( part, id, details ) {
	const name = describeNode( part, id ).name;
	return details[ id ] ? t( '%name% (%detail%)', { name, detail: details[ id ] } ) : name;
}
