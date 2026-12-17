/**
 * The template's font list after a font property changes, as the old editor kept it: the chosen
 * bundled font is added, the old one is dropped only when nothing else uses it.
 */
import { getFontNames, getFontsAfterChange, getFontsInCss, getMissingFonts } from '../../schema/template-fonts';
import { getProperties, serialize } from '../../source';
import { fontFamilies } from '../../controls/fonts';

/**
 * CSS of the template without the declarations of one property.
 *
 * @param {object} doc Document.
 * @param {string} propertyId Property id.
 * @return {string} CSS.
 */
export function getCssWithoutPropertyValues( doc, propertyId ) {
	const css = doc.css;
	const property = getProperties( css ).find( ( entry ) => entry.id === propertyId );
	if ( ! property ) {
		return css.source;
	}
	const ranges = property.declarations.map( ( id ) => css.nodes[ id ] ).sort( ( a, b ) => b.start - a.start );
	let text = css.source;
	for ( const node of ranges ) {
		text = text.slice( 0, node.start ) + text.slice( node.end );
	}
	return text;
}

/**
 * Font list after a change.
 *
 * @param {Array} fonts Current list.
 * @param {string} oldValue Value before.
 * @param {string} newValue Value after.
 * @param {string} usedElsewhere CSS of the rest of the template.
 * @return {Array} New list.
 */
export function fontsAfterChange( fonts, oldValue, newValue, usedElsewhere ) {
	return getFontsAfterChange( { fonts, oldValue, newValue, usedElsewhere, families: fontFamilies() } );
}

/**
 * True when the template loads every bundled font its CSS uses without a list: a built-in
 * template while "Load fonts of built-in templates" is on.
 *
 * @param {object} template Opened template.
 * @return {boolean} Loads its fonts by itself.
 */
export function loadsBundledFonts( template ) {
	const fontsData = ( window.wprm_admin_template && window.wprm_admin_template.fonts ) || {};
	return !! template && 'file' === template.location && ! template.custom && !! fontsData.builtin_enabled;
}

/**
 * The font list a font change starts from. A built-in template that loads its bundled fonts by
 * itself has no list (or one an earlier change left with only that font): start from every
 * bundled font its CSS uses, so the others keep loading next to the new one.
 *
 * @param {object} content Content.
 * @param {object} template Opened template.
 * @return {Array} Font keys.
 */
export function loadedFonts( content, template ) {
	const list = Array.isArray( content.fonts ) ? content.fonts : [];
	if ( ! loadsBundledFonts( template ) ) {
		return list;
	}
	const used = getFontsInCss( serialize( content.doc ).css, fontFamilies() );
	return [ ...list, ...used.filter( ( font ) => ! list.includes( font ) ) ];
}

/**
 * Bundled fonts the template uses that it does not load.
 *
 * @param {object} content Content.
 * @return {Array} Font keys.
 */
export function missingFonts( content ) {
	return getMissingFonts( serialize( content.doc ).css, content.fonts, fontFamilies() );
}

/**
 * Font names for people, like "Inter and Gloock".
 *
 * @param {Array} fonts Font keys.
 * @param {string} pattern Translated "%list% and %last%".
 * @return {string} Names.
 */
export function fontNames( fonts, pattern ) {
	return getFontNames( fonts, fontFamilies(), pattern );
}
