/**
 * What the Add window offers, by group: recipe fields, the fields of the template's own type,
 * layout, ready-made sections, features (what the Feature Explorer showed), sharing buttons and
 * other services. No React: the window attaches what a click does.
 *
 * An item is { key, group, name, text, code, icon, plan, isNew, onCard, status, action, show,
 * picture, feature }:
 * - status: add (Add puts it in), show (a feature that works inside a block the card has: Show
 *   selects that block), example (a feature with a template of its own), locked (another plan),
 *   none (nothing to do here);
 * - action: { kind: 'block', id, text } | { kind: 'html', html, css } | { kind: 'show', id } |
 *   { kind: 'example', feature } | { kind: 'locked', plan };
 * - show: the id of the block on the card, for a feature whose block is there already: its card
 *   keeps Add (a second Print elsewhere is a normal wish) and links to the one there;
 * - picture: { kind: 'live', html, css, shape, empty, focus, sketch } (drawn by WordPress with the
 *   site's recipe and the template's styles; html is the text Add puts in) or { kind: 'sketch',
 *   sketch } (a fixed drawing, see app/editor/CardSketches.js). sketch is { id } of the block or
 *   feature; a live picture falls back to it when the block shows nothing.
 */
import { t } from '../i18n';
import Blocks from './blocks';
import { blockInfo, iconFor, shortcodeName } from './describe';
import { allFeatures, FEATURE_GROUPS, FIRST_FIELDS, LAYOUT_ITEMS, PATTERNS } from './features';

/**
 * Text for a shortcode block as it is added.
 *
 * @param {string} id Shortcode name.
 * @return {string} Text.
 */
export function blockText( id ) {
	return true === blockInfo( id ).encloses ? `[${ id }]\n[/${ id }]` : `[${ id }]`;
}

// Settings a block gets when it is added from the window, and its picture is drawn with: blocks
// that show nothing without them (a time needs its type, a tag its taxonomy, a nutrient its field,
// a text its text), fields that say what they are only with their label (round 5: servings, cost,
// author, analytics), and buttons with the icon of their service or action, as the built-in
// templates have them.
const ADD_SETTINGS = {
	'wprm-recipe-time': () => ( { type: 'total', label_container: '1', label: t( 'Total Time' ) } ),
	'wprm-recipe-tag': () => ( { key: 'course', label_container: '1', label: t( 'Course' ) } ),
	'wprm-recipe-nutrition': () => ( { field: 'calories', unit: '1', label_container: '1', label: t( 'Calories' ) } ),
	'wprm-recipe-servings': () => ( { label_container: '1', label: t( 'Servings' ) } ),
	'wprm-recipe-cost': () => ( { label_container: '1', label: t( 'Cost' ) } ),
	'wprm-recipe-author': () => ( { label_container: '1', label: t( 'Author' ) } ),
	'wprm-recipe-analytics': () => ( { text: t( 'Printed %count% times' ) } ),
	'wprm-text': () => ( { text: t( 'Your text here' ) } ),
	'wprm-tip': () => ( { text: t( 'Your tip here' ) } ),
	'wprm-icon': () => ( { icon: 'cutlery' } ),
	'wprm-recipe-print': () => ( { icon: 'printer' } ),
	'wprm-recipe-cook-mode': () => ( { icon: 'chef-hat' } ),
	'wprm-recipe-download-pdf': () => ( { icon: 'download' } ),
	'wprm-recipe-email-me': () => ( { icon: 'email' } ),
	'wprm-recipe-add-to-collection': () => ( { icon: 'bookmark' } ),
	'wprm-recipe-add-to-shopping-list': () => ( { icon: 'cart-alt' } ),
	'wprm-recipe-share-options-popup': () => ( { icon: 'share' } ),
	'wprm-recipe-email-share': () => ( { icon: 'email' } ),
	'wprm-recipe-text-share': () => ( { icon: 'chat' } ),
	'wprm-recipe-pin': () => ( { icon: 'pinterest' } ),
	'wprm-recipe-facebook-share': () => ( { icon: 'facebook' } ),
	'wprm-recipe-whatsapp-share': () => ( { icon: 'whatsapp' } ),
	'wprm-recipe-messenger-share': () => ( { icon: 'messenger' } ),
	'wprm-recipe-twitter-share': () => ( { icon: 'x' } ),
	'wprm-recipe-bluesky-share': () => ( { icon: 'bluesky' } ),
	'wprm-recipe-mastodon-share': () => ( { icon: 'mastodon' } ),
	'wprm-recipe-tumblr-share': () => ( { icon: 'tumblr' } ),
	'wprm-recipe-jump': () => ( { icon: 'arrow-down' } ),
	'wprm-recipe-jump-video': () => ( { icon: 'movie' } ),
	'wprm-recipe-jump-to-comments': () => ( { icon: 'star-empty' } ),
	'wprm-recipe-grow.me': () => ( { icon: 'heart-empty' } ),
	'wprm-recipe-slickstream-favorites': () => ( { icon: 'heart-empty' } ),
};

/**
 * The settings a block is added with (ADD_SETTINGS), for the tests.
 *
 * @param {string} id Shortcode name.
 * @return {object|null} Settings.
 */
export const addSettings = ( id ) => ( ADD_SETTINGS[ id ] ? ADD_SETTINGS[ id ]() : null );

/**
 * Text for a shortcode block as the Add window adds it: with the settings it needs to show
 * something.
 *
 * @param {string} id Shortcode name.
 * @return {string} Text.
 */
export function addText( id ) {
	// Translated labels go in as attribute values, without the characters that would end them.
	const settings = ADD_SETTINGS[ id ] ? Object.entries( ADD_SETTINGS[ id ]() ).map( ( [ key, value ] ) => ` ${ key }="${ String( value ).replace( /["[\]]/g, '' ) }"` ).join( '' ) : '';
	if ( ! settings ) {
		return blockText( id );
	}
	return true === blockInfo( id ).encloses ? `[${ id }${ settings }]\n[/${ id }]` : `[${ id }${ settings }]`;
}

/**
 * A text that is one shortcode block without content, as the Add window adds it: its name and
 * its settings as written. Null for anything else (a section, a block that encloses others).
 *
 * @param {string} text Text.
 * @return {object|null} { name, attributes: [ [ key, raw value ] ] }.
 */
export function singleBlock( text ) {
	const found = /^\[([a-z0-9.-]+)((?:\s+[a-z0-9_-]+="[^"\]]*")*)\]$/.exec( text );
	if ( ! found ) {
		return null;
	}
	const attributes = [];
	found[ 2 ].replace( /([a-z0-9_-]+)="([^"\]]*)"/g, ( all, key, value ) => attributes.push( [ key, value ] ) );
	return { name: found[ 1 ], attributes };
}

/**
 * Ids of the shortcode blocks with a name in the document, in order.
 *
 * @param {object} part HTML part.
 * @param {string} name Shortcode name.
 * @return {Array} Ids.
 */
export function findBlocks( part, name ) {
	return part.order.filter( ( id ) => 'shortcode' === part.nodes[ id ].kind && name === part.nodes[ id ].name );
}

/**
 * The icon of a feature: its block's, or a general one when that says nothing.
 *
 * @param {object} feature Feature.
 * @return {string} Icon name.
 */
export function featureIcon( feature ) {
	const icon = iconFor( feature.block || feature.within || feature.id );
	return 'text' === icon ? 'sparkles' : icon;
}

// Blocks that are always a fixed drawing: they show nothing by themselves (an image needs its
// picture, a link its address, a spacer is empty), only through their script (a video player,
// Chicory's button, the rating pop-up), so a still of them would be empty.
const ALWAYS_SKETCH = new Set( [ 'columns', 'section', 'wprm-image', 'wprm-link', 'wprm-spacer', 'wprm-recipe-video', 'wprm-recipe-user-ratings-modal', 'wprm-recipe-chicory' ] );

// Pictures drawn differently from the text that is added. Servings Unit is the word after the
// servings: drawn with a faded number before it, so the picture reads "4 servings".
const PICTURE_TEXT = {
	'wprm-recipe-servings-unit': {
		html: '<span class="wprm-te-sample-context">[wprm-recipe-servings]</span> [wprm-recipe-servings-unit]',
		css: '.wprm-te-sample-context { opacity: 0.35; }',
	},
};

// Recipe fields: when they show nothing, it is because of the recipe. So for these blocks.
const FIELD_GROUPS = [ 'fields', 'type', 'other', 'elsewhere' ];
const NEEDS_RECIPE = [ 'wprm-recipe-rating', 'wprm-recipe-media-toggle', 'wprm-recipe-advanced-adjustable-servings' ];

/**
 * The picture of a block: drawn with the recipe when it can be, a fixed drawing otherwise.
 *
 * @param {string}  id        Shortcode name or layout item id.
 * @param {string}  group     Group key.
 * @param {boolean} available Whether the site has the block.
 * @return {object} Picture.
 */
export function pictureFor( id, group, available = true ) {
	const sketch = { id };
	if ( ! available || ALWAYS_SKETCH.has( id ) ) {
		return { kind: 'sketch', sketch };
	}
	return {
		kind: 'live',
		html: addText( id ),
		css: '',
		shape: 'block',
		empty: FIELD_GROUPS.includes( group ) || NEEDS_RECIPE.includes( id ) ? 'recipe' : 'other',
		sketch,
		...( PICTURE_TEXT[ id ] || {} ),
	};
}

// Features inside another block: the element that shows the feature, and the part of the block
// around it that the picture keeps (the step, the ingredient). Drawn live when the recipe has it.
const FOCUS = {
	'kitchen-timer': { marker: '.wprm-recipe-instruction-text .wprm-timer', around: '.wprm-recipe-instruction' },
	temperatures: { marker: '.wprm-temperature-container', around: '.wprm-recipe-instruction' },
	'associated-ingredients': { marker: '.wprm-recipe-instruction-ingredients', around: '.wprm-recipe-instruction' },
	'inline-ingredients': { marker: '.wprm-inline-ingredient', around: '.wprm-recipe-instruction' },
	'instruction-tips': { marker: '.wprm-recipe-instruction-tip', around: '.wprm-recipe-instruction-tip' },
	'glossary-terms': { marker: '.wprm-glossary-term', around: '.wprm-recipe-instruction' },
	'ingredient-links': { marker: 'a.wprm-recipe-ingredient-link', around: '.wprm-recipe-ingredient' },
	'equipment-links': { marker: 'a.wprm-recipe-equipment-link', around: '.wprm-recipe-equipment-item' },
	'taxonomy-term-images': { marker: '.wprm-recipe-term-image, .wprm-recipe-tag-image, .wprm-recipe-tag-term-image', around: '.wprm-recipe-block-container' },
};

/**
 * The picture of a feature that works inside another block: that block drawn live with the
 * feature in view when the recipe has it, the feature's own drawing otherwise.
 *
 * @param {object}  feature   Feature.
 * @param {boolean} available Whether the site has the carrying block and the feature's plan.
 * @return {object} Picture.
 */
export function withinPicture( feature, available ) {
	const sketch = { id: feature.id };
	if ( ! available || ! FOCUS[ feature.id ] ) {
		return { kind: 'sketch', sketch };
	}
	return { kind: 'live', html: withinText( feature ), css: '', shape: 'block', empty: 'feature', focus: FOCUS[ feature.id ], sketch };
}

// Settings the carrying block needs before it shows the feature at all (a Tag shows text only
// until it is told to show the terms' images).
const WITHIN_SETTINGS = {
	'taxonomy-term-images': ' display_style="text_images"',
};

/**
 * Text of the block that carries a feature, as its card draws and adds it.
 *
 * @param {object} feature Feature with `within`.
 * @return {string} Text.
 */
export function withinText( feature ) {
	const text = addText( feature.within );
	const settings = WITHIN_SETTINGS[ feature.id ];
	return settings && singleBlock( text ) ? text.replace( /\]$/, `${ settings }]` ) : text;
}

/**
 * Shortcode blocks of a group that can be added.
 *
 * @param {string} group Group in blocks.json.
 * @return {Array} Ids.
 */
export function groupBlocks( group ) {
	return Object.keys( Blocks.blocks ).filter( ( id ) => {
		const block = Blocks.blocks[ id ];
		return block.group === group && ! block.hidden && false !== block.templateShortcode;
	} );
}

/**
 * Every group of the Add window.
 *
 * @param {object} context { part, registered: Set of shortcode names, plans: { premium, pro,
 *                         elite }, templateType, live: whether recipe fields are drawn with the
 *                         recipe }.
 * @return {Array} Groups [ { key, name, items, hidden?, note?, sections?: [ { name, keys } ] } ]. A hidden
 *                 group is not listed at the left; the search finds its items.
 */
export function catalogGroups( { part, registered, plans = {}, templateType = 'recipe' } ) {
	const isAvailable = ( id ) => registered.has( id ) && false !== blockInfo( id ).available;
	const planOf = ( id ) => blockInfo( id ).plan || 'free';
	const isNew = ( id ) => !! ( Blocks.blocks[ id ] && Blocks.blocks[ id ].new );
	const count = ( name ) => findBlocks( part, name ).length;

	const blockItem = ( id, group, extra = {} ) => {
		const available = isAvailable( id );
		return {
			key: id,
			group,
			// Found by its shortcode name too.
			code: `${ id } ${ id.replace( 'wprm-', '' ) }`,
			name: shortcodeName( id ),
			text: blockInfo( id ).description || '',
			icon: extra.icon || iconFor( id ),
			plan: available ? null : planOf( id ),
			isNew: isNew( id ),
			onCard: count( id ),
			status: available ? 'add' : 'locked',
			action: available ? { kind: 'block', id, text: addText( id ) } : { kind: 'locked', plan: planOf( id ) },
			picture: pictureFor( id, group, available ),
		};
	};

	const featureItem = ( feature ) => {
		const item = {
			key: `feature-${ feature.id }`,
			group: 'features',
			// Found by the shortcode name of its block too.
			code: [ feature.block, feature.within ].filter( Boolean ).map( ( id ) => `${ id } ${ id.replace( 'wprm-', '' ) }` ).join( ' ' ),
			name: t( feature.name ),
			text: t( feature.text ),
			icon: featureIcon( feature ),
			plan: null,
			isNew: isNew( feature.block || '' ),
			onCard: 0,
			status: 'none',
			action: null,
			feature,
			picture: feature.block ? pictureFor( feature.block, 'features', isAvailable( feature.block ) ) : { kind: 'sketch', sketch: { id: feature.id } },
		};
		const lock = ( plan ) => ( { ...item, plan, status: 'locked', action: { kind: 'locked', plan } } );
		if ( feature.block ) {
			const found = findBlocks( part, feature.block );
			if ( ! isAvailable( feature.block ) ) {
				return { ...lock( planOf( feature.block ) ), onCard: found.length };
			}
			// On the card already: still Add (one more elsewhere), with a link to the one there.
			return { ...item, onCard: found.length, status: 'add', action: { kind: 'block', id: feature.block, text: addText( feature.block ) }, show: found.length ? found[ 0 ] : null };
		}
		if ( feature.within ) {
			const found = findBlocks( part, feature.within );
			const carrier = shortcodeName( feature.within );
			const within = { ...item, carrier, picture: withinPicture( feature, isAvailable( feature.within ) && ( ! feature.plan || !! plans[ feature.plan ] ) ) };
			if ( feature.plan && ! plans[ feature.plan ] ) {
				return { ...lock( feature.plan ), carrier };
			}
			if ( found.length ) {
				return { ...within, onCard: found.length, status: 'show', action: { kind: 'show', id: found[ 0 ] } };
			}
			return isAvailable( feature.within ) ? { ...within, status: 'add', action: { kind: 'block', id: feature.within, text: withinText( feature ) } } : within;
		}
		if ( feature.templateType ) {
			return { ...item, status: 'example', action: { kind: 'example', feature } };
		}
		return item;
	};

	const featureBlocks = new Set( allFeatures().map( ( feature ) => feature.block ).filter( Boolean ) );
	// Interaction blocks the feature list does not describe still belong under Features.
	const moreButtons = groupBlocks( 'interaction' ).filter( ( id ) => ! featureBlocks.has( id ) );

	const recipeFields = groupBlocks( 'recipe' );
	const firstFields = FIRST_FIELDS.filter( ( id ) => recipeFields.includes( id ) );
	const type = 'snippet' === templateType || 'roundup' === templateType ? templateType : null;

	const features = [ ...allFeatures().map( featureItem ), ...moreButtons.map( ( id ) => blockItem( id, 'features' ) ) ];
	return [
		...( type ? [ { key: 'type', name: 'snippet' === type ? t( 'Snippet fields' ) : t( 'Roundup fields' ), items: groupBlocks( type ).map( ( id ) => blockItem( id, 'type' ) ) } ] : [] ),
		{ key: 'fields', name: t( 'Recipe fields' ), items: [ ...firstFields, ...recipeFields.filter( ( id ) => ! firstFields.includes( id ) ) ].map( ( id ) => blockItem( id, 'fields' ) ) },
		{ key: 'layout', name: t( 'Layout' ), items: LAYOUT_ITEMS.map( ( item ) => ( item.html
			? { key: item.id, group: 'layout', code: item.id, name: t( item.name ), text: t( item.text ), icon: item.icon, plan: null, isNew: false, onCard: 0, status: 'add', action: { kind: 'html', html: item.html }, picture: pictureFor( item.id, 'layout' ) }
			: blockItem( item.id, 'layout', { icon: item.icon } ) ) ) },
		{ key: 'patterns', name: t( 'Ready-made sections' ), items: PATTERNS.map( ( pattern ) => {
			const available = ! pattern.needs || isAvailable( pattern.needs );
			return {
				key: `pattern-${ pattern.id }`,
				group: 'patterns',
				code: pattern.id,
				name: t( pattern.name ),
				text: t( pattern.text ),
				icon: 'section',
				plan: available ? null : planOf( pattern.needs ),
				isNew: false,
				onCard: 0,
				status: available ? 'add' : 'locked',
				action: available ? { kind: 'html', html: pattern.html, css: pattern.css || '' } : { kind: 'locked', plan: planOf( pattern.needs ) },
				// Drawn at a card's width and scaled down, so it shows the desktop layout.
				picture: available ? { kind: 'live', html: pattern.html, css: pattern.css || '', shape: pattern.width || pattern.html.includes( '<' ) ? 'wide' : 'block', width: pattern.width || null, empty: 'other', thumb: pattern.thumb, sketch: { id: pattern.needs || `pattern-${ pattern.id }` } } : { kind: 'sketch', sketch: { id: pattern.needs || `pattern-${ pattern.id }` } },
			};
		} ) },
		{
			key: 'features',
			name: t( 'Features' ),
			items: features,
			// Shown under headings, as the Feature Explorer did.
			sections: [
				...FEATURE_GROUPS.map( ( group ) => ( { name: t( group.name ), keys: group.features.map( ( feature ) => `feature-${ feature.id }` ) } ) ),
				...( moreButtons.length ? [ { name: t( 'More buttons' ), keys: moreButtons } ] : [] ),
			],
		},
		{ key: 'sharing', name: t( 'Sharing buttons' ), items: groupBlocks( 'sharing' ).map( ( id ) => blockItem( id, 'sharing' ) ) },
		{ key: 'services', name: t( 'Other services' ), items: groupBlocks( 'integration' ).map( ( id ) => blockItem( id, 'services' ) ) },
		...( type ? [] : [ { key: 'other', name: t( 'Snippet and roundup fields' ), items: [ ...groupBlocks( 'snippet' ), ...groupBlocks( 'roundup' ) ].map( ( id ) => blockItem( id, 'other' ) ) } ] ),
		// The fields of the other kind of template: not a group of their own here, but found by
		// the search, under their own heading.
		...( type ? [ { key: 'elsewhere', hidden: true, name: 'snippet' === type ? t( 'Roundup fields' ) : t( 'Snippet fields' ), note: 'snippet' === type ? t( 'Made for roundup templates.' ) : t( 'Made for snippet templates.' ), items: groupBlocks( 'snippet' === type ? 'roundup' : 'snippet' ).map( ( id ) => blockItem( id, 'elsewhere' ) ) } ] : [] ),
	].filter( ( group ) => group.items.length );
}

/**
 * Items of the groups that match a search, by group (shortcode names match too).
 *
 * @param {Array} groups Groups.
 * @param {string} query Search.
 * @return {Array} Groups with the matching items only.
 */
export function searchCatalog( groups, query ) {
	const words = query.trim().toLowerCase();
	if ( ! words ) {
		return groups;
	}
	return groups.map( ( group ) => ( { ...group, sections: null, items: group.items.filter( ( item ) => `${ item.name } ${ item.text } ${ item.code || '' }`.toLowerCase().includes( words ) ) } ) ).filter( ( group ) => group.items.length );
}
