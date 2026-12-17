/**
 * Places where templates are used (WPRM_Template_Places), in plain words. No React.
 */
import { t, T, tn } from '../i18n';

const TYPE_WORDS = {
	food: T( 'food recipes' ),
	howto: T( 'how-to instructions' ),
	other: T( 'other recipes' ),
};

// Setting values that follow another place (WPRM_Template_Places::FOLLOWS): the place kind they follow.
export const FOLLOW_VALUES = {
	default_recipe_template: 'recipe',
	default_print_template: 'print',
};

/**
 * The place a value follows, or false.
 *
 * @param {object} place Place.
 * @param {string} value Setting value.
 * @return {string|false} Followed place id.
 */
export function followedPlace( place, value ) {
	return 'string' === typeof value && FOLLOW_VALUES[ value ] && ( place.options || [] ).includes( value ) ? `${ FOLLOW_VALUES[ value ] }:${ place.recipeType }` : false;
}

/**
 * Words for a recipe type.
 *
 * @param {string} type Recipe type.
 * @return {string} Words.
 */
export const recipeTypeWords = ( type ) => t( TYPE_WORDS[ type ] || type );

/**
 * Name of a place, like "Recipe card · food recipes".
 *
 * @param {object} place Place.
 * @param {boolean} withType Add the recipe type.
 * @return {string} Name.
 */
export function placeName( place, withType = true ) {
	return withType ? t( '%place% · %type%', { place: place.label, type: recipeTypeWords( place.recipeType ) } ) : place.label;
}

/**
 * Template a place shows once the pending changes are published: follows are followed.
 *
 * @param {Array} places Places.
 * @param {object} pending Pending changes: place id => value ('@template' for this template).
 * @param {string} slug This template's slug.
 * @return {object} Place id => template slug.
 */
export function resolvePlaces( places, pending = {}, slug = '' ) {
	const byId = Object.fromEntries( places.map( ( place ) => [ place.id, place ] ) );
	const result = {};
	const resolve = ( id, depth = 0 ) => {
		if ( Object.prototype.hasOwnProperty.call( result, id ) ) {
			return result[ id ];
		}
		const place = byId[ id ];
		if ( ! place || depth > 10 ) {
			return null;
		}
		let value = Object.prototype.hasOwnProperty.call( pending, id ) ? pending[ id ] : place.value;
		if ( '@template' === value ) {
			value = slug;
		}
		let template;
		const follows = followedPlace( place, value ) || ( Object.prototype.hasOwnProperty.call( pending, id ) ? false : place.follows );
		if ( follows ) {
			template = resolve( follows, depth + 1 );
		} else if ( Object.prototype.hasOwnProperty.call( pending, id ) ) {
			template = value;
		} else {
			template = place.template;
		}
		result[ id ] = template;
		return template;
	};
	places.forEach( ( place ) => resolve( place.id ) );
	return result;
}

/**
 * Places that show a template (after the pending changes).
 *
 * @param {Array} places Places.
 * @param {string} slug Template slug.
 * @param {object} pending Pending changes.
 * @return {Array} Places.
 */
export function placesShowing( places, slug, pending = {} ) {
	const resolved = resolvePlaces( places, pending, slug );
	return places.filter( ( place ) => resolved[ place.id ] === slug );
}

/**
 * Short summary of places: "Food recipe cards, Print".
 *
 * @param {Array} places Places.
 * @param {number} limit Most names to show (0: all); the rest are counted.
 * @return {string} Summary.
 */
export function summarizePlaces( places, limit = 0 ) {
	const names = [];
	for ( const place of places ) {
		const kind = place.kind || String( place.id || '' ).split( ':' )[ 0 ];
		const name = 'recipe' === kind ? t( { food: T( 'Food recipe cards' ), howto: T( 'How-to cards' ), other: T( 'Other recipe cards' ) }[ place.recipeType ] || T( 'Recipe cards' ) ) : place.label;
		if ( ! names.includes( name ) ) {
			names.push( name );
		}
	}
	if ( limit && names.length > limit ) {
		return t( '%places% and %count% more', { places: names.slice( 0, limit ).join( ', ' ), count: names.length - limit } );
	}
	return names.join( ', ' );
}

/**
 * What an undone publication put back, in words, with the server's explanation when a copy it
 * made stays because something still uses it (a post, a saved roundup list, a place, a draft).
 *
 * @param {object} data Undo result ({ publication, keptTemplate }).
 * @param {Array} places Places as they are now ({ setting, ... }).
 * @return {object} { message, kept: whether some readers may still see the publication }.
 */
export function undoneMessage( data, places = [] ) {
	const publication = ( data && data.publication ) || {};
	const kept = data && data.keptTemplate ? data.keptTemplate : null;
	const parts = [ kept ? t( 'The publication is undone.' ) : t( 'The publication is undone. Readers see what they saw before.' ) ];
	const settings = Object.keys( ( publication.places && publication.places.before ) || {} );
	const back = places.filter( ( place ) => settings.includes( place.setting ) ).map( ( place ) => placeName( place ) );
	if ( back.length ) {
		parts.push( t( 'Back as before: %places%.', { places: back.join( ', ' ) } ) );
	}
	if ( publication.siteStyles ) {
		parts.push( t( 'The site styles are back as they were.' ) );
	}
	if ( kept ) {
		parts.push( kept.message || t( '"%name%" was kept, because it is still used.', { name: kept.name } ) );
	} else if ( publication.createdTemplate ) {
		parts.push( t( 'The copy "%name%" is removed.', { name: publication.name } ) );
	} else if ( publication.slug ) {
		parts.push( t( '"%name%" is back to the version before.', { name: publication.name } ) );
	}
	return { message: parts.join( ' ' ), kept: !! kept };
}

/**
 * Recipe type a template is shown with: of the recipe card places it is used for (with pending
 * changes), food first, then how-to, then other; food when it is used for none.
 *
 * @param {Array} places Places.
 * @param {string} slug Template slug.
 * @param {object} pending Pending changes.
 * @return {string} Recipe type.
 */
export function exampleType( places, slug, pending = {} ) {
	const types = placesShowing( places || [], slug, pending ).map( ( place ) => place.recipeType );
	return [ 'food', 'howto', 'other' ].find( ( type ) => types.includes( type ) ) || 'food';
}

/**
 * Example recipes for places of one recipe type: the chosen one only counts for its own type.
 *
 * @param {object} recipes Example recipes from the server ({ chosen, usual, long, noPhoto, byType, names, hasRecipes }).
 * @param {string} type Recipe type.
 * @return {object} Example recipes of that type, with recipeType.
 */
export function exampleRecipes( recipes, type = 'food' ) {
	const own = recipes && recipes.byType && recipes.byType[ type ];
	return { ...( recipes || {} ), ...( own || {} ), recipeType: type };
}

/**
 * Example recipes after choosing one for places of a recipe type.
 *
 * @param {object} recipes Example recipes from the server.
 * @param {string} type Recipe type.
 * @param {number|string} recipeId Recipe id or 'demo'.
 * @return {object} Example recipes.
 */
export function chooseExample( recipes, type, recipeId ) {
	const byType = { ...( ( recipes && recipes.byType ) || {} ) };
	byType[ type ] = { ...( byType[ type ] || {} ), chosen: recipeId };
	return { ...recipes, ...( 'food' === type ? { chosen: recipeId } : {} ), byType };
}

// The places most templates are made for: shown first. The rest wait behind "More places".
const MAIN_KINDS = [ 'recipe', 'print', 'snippet', 'roundup', 'favorites' ];

/**
 * Whether a place is listed first: a recipe card, print, snippet, roundup or favorites place for
 * food recipes or showing this template, any place with a change, and any other place that shows
 * this template itself. Places that only follow the recipe card wait behind "More places".
 *
 * @param {object} place Place.
 * @param {object} state { on: shows this template, follows: follows another place, changed }.
 * @return {boolean} Main.
 */
export function isMainPlace( place, { on, follows, changed } ) {
	if ( changed || ( on && ! follows ) ) {
		return true;
	}
	return MAIN_KINDS.includes( place.kind ) && ( on || 'food' === place.recipeType );
}

// Places that show their template for every recipe of their type: the review says how many.
const PER_RECIPE = [ 'recipe', 'print', 'snippet', 'pdf' ];

/**
 * A place's name with how many recipes it shows the template for: "Recipe card · food recipes ·
 * 12 recipes".
 *
 * @param {object} place Place or effect ({ id: kind:type, label, recipeType }).
 * @param {object} counts Recipe type => number of recipes (from the review).
 * @return {string} Name.
 */
export function placeWithCount( place, counts ) {
	const name = placeName( place );
	const kind = String( place.id || '' ).split( ':' )[ 0 ];
	if ( ! counts || ! PER_RECIPE.includes( kind ) || ! Object.prototype.hasOwnProperty.call( counts, place.recipeType ) ) {
		return name;
	}
	return t( '%place% · %recipes%', { place: name, recipes: tn( counts[ place.recipeType ], '%count% recipe', '%count% recipes' ) } );
}

/**
 * A name inside a sentence: words that start with a capital and go on in lower case get a lower
 * case first letter ("Recipe card" becomes "recipe card"); words in capitals stay ("AMP pages",
 * "RSS feed", "PDF download").
 *
 * @param {string} text Name.
 * @return {string} Name for inside a sentence.
 */
export function inSentence( text ) {
	return String( text || '' ).replace( /(^|[\s(,·-])(\p{Lu})(?=\p{Ll})/gu, ( match, before, letter ) => before + letter.toLowerCase() );
}
