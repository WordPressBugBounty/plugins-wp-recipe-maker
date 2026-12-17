import { t, T } from '../i18n';

const CATEGORIES = [
	{ label: T( 'Cooking' ), icons: [ 'chef-hat', 'chef-hat-2', 'cutlery', 'cutlery-2', 'utensils', 'knife', 'grater', 'pan', 'pot', 'oven', 'oven-2', 'oven-mit', 'salt', 'stirring', 'cup', 'ingredients', 'ingredients-2', 'ingredients-bag', 'pear', 'carrot', 'flame', 'hot-pepper', 'scale', 'people', 'people-2' ] },
	{ label: T( 'Nutrition' ), icons: [ 'diet-apple', 'nutrition-chart', 'nutrition-flame', 'nutrition-wheat', 'nutrition-egg', 'nutrition-drop', 'nutrition-droplet' ] },
	{ label: T( 'Time' ), icons: [ 'clock', 'clock-2', 'hourglass', 'calendar', 'calendar-plus' ] },
	{ label: T( 'Ratings and favorites' ), icons: [ 'star-empty', 'star-full', 'star-alt-empty', 'star-alt-full', 'heart', 'heart-empty', 'heart-full', 'bookmark', 'bookmark-rounded' ] },
	{ label: T( 'Shopping' ), icons: [ 'cart', 'cart-alt', 'cart-simple-add', 'basket', 'basket-simple', 'dollar', 'money', 'tag' ] },
	{ label: T( 'Social' ), icons: [ 'facebook', 'instagram', 'pinterest', 'pinterest-2', 'bluesky', 'mastodon', 'tumblr', 'twitter', 'x', 'youtube', 'whatsapp', 'messenger', 'google', 'tiktok', 'reddit' ] },
	{ label: T( 'Media' ), icons: [ 'camera', 'camera-2', 'camera-no', 'video-camera', 'movie', 'media' ] },
	{ label: T( 'Contact' ), icons: [ 'airplane', 'email', 'mail', 'chat', 'call', 'contact', 'mobile', 'share', 'share-square' ] },
	{ label: T( 'Print and text' ), icons: [ 'printer', 'printer-2', 'printer-3', 'printer-rounded', 'article', 'book', 'book-open', 'clipboard', 'notes', 'text', 'pencil', 'pencil-2' ] },
	{ label: T( 'Actions' ), icons: [ 'search', 'plus', 'trash', 'eye', 'lightbulb', 'floppy-disk', 'checkbox-checked', 'checkbox-empty', 'checkmark', 'battery', 'info', 'globe', 'download', 'download-2' ] },
	{ label: T( 'Arrows' ), icons: [ 'arrow-down', 'arrow-small-down', 'arrow-small-left', 'arrow-small-right', 'arrow-small-up', 'arrows', 'arrows-2', 'square-chevron-down', 'square-chevron-up', 'triangle-down', 'triangle-left', 'triangle-right', 'triangle-up' ] },
];

const listed = new Set( CATEGORIES.flatMap( ( category ) => category.icons ) );

// WPRM_Icon::get preserves the original colors of these keyword icons.
export const hasFixedColors = ( id ) => id.toLowerCase().endsWith( '-color' );

export function iconGroups( icons, search ) {
	const needle = search.trim().toLowerCase();
	const matches = ( id ) => icons[ id ] && ( ! needle || id.includes( needle ) || ( icons[ id ].name || '' ).toLowerCase().includes( needle ) );
	const groups = CATEGORIES.map( ( category ) => ( { label: t( category.label ), icons: category.icons.filter( matches ) } ) );
	const remaining = Object.keys( icons ).sort().filter( ( id ) => ! listed.has( id ) && matches( id ) );
	groups.push( { label: t( 'Fixed colors' ), icons: remaining.filter( hasFixedColors ) } );
	groups.push( { label: t( 'Other' ), icons: remaining.filter( ( id ) => ! hasFixedColors( id ) ) } );
	return groups.filter( ( group ) => group.icons.length );
}
