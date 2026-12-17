/**
 * Import and export: reading exported JSON, writing it, and adding an imported template.
 */
import Api from './index';
import { t } from '../i18n';

/**
 * Replace the class of a template's own slug with another one, in HTML and CSS.
 *
 * @param {string} text HTML or CSS.
 * @param {string} from Old slug.
 * @param {string} to New slug.
 * @return {string} Text.
 */
export function renameTemplateClass( text, from, to ) {
	if ( ! from || from === to ) {
		return text;
	}
	const escaped = from.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' );
	return String( text || '' ).replace( new RegExp( `wprm-recipe-template-${ escaped }(?![\\w-])`, 'g' ), `wprm-recipe-template-${ to }` );
}

/**
 * Read a template from exported JSON (the old Export and the new one write the same shape).
 *
 * @param {string} text JSON.
 * @return {object} { template } or { error }.
 */
export function readExport( text ) {
	let data;
	try {
		data = JSON.parse( text );
	} catch ( e ) {
		return { error: t( 'This is not a template: it could not be read as an exported template.' ) };
	}
	if ( ! data || 'object' !== typeof data || Array.isArray( data ) ) {
		return { error: t( 'This is not a template: it could not be read as an exported template.' ) };
	}
	const html = 'string' === typeof data.html ? data.html : '';
	const css = data.style && 'string' === typeof data.style.css ? data.style.css : ( 'string' === typeof data.css ? data.css : '' );
	// A blank template the plugin exported (it names its type and mode) imports as a blank template.
	const exported = 'string' === typeof data.type && ( 'modern' === data.mode || 'legacy' === data.mode || 'string' === typeof data.html );
	if ( ! html.trim() && ! css.trim() && ! exported ) {
		return { error: t( 'This template has no HTML or CSS, so there is nothing to add.' ) };
	}
	const type = [ 'recipe', 'snippet', 'roundup', 'favorites' ].includes( data.type ) ? data.type : 'recipe';
	const warnings = [];
	if ( ! html.trim() && ! css.trim() ) {
		warnings.push( t( 'This template is empty: it is added as a blank template.' ) );
	}
	if ( data.type && type !== data.type ) {
		warnings.push( t( 'Its type "%type%" is not known here, so it is added as a recipe card.', { type: String( data.type ) } ) );
	}
	if ( 'legacy' === data.mode ) {
		warnings.push( t( 'It is a legacy template. Legacy templates cannot be edited in the Template Editor.' ) );
	}
	return {
		template: {
			name: 'string' === typeof data.name && data.name.trim() ? data.name.trim() : t( 'Imported template' ),
			slug: 'string' === typeof data.slug ? data.slug : '',
			type,
			html,
			css,
			fonts: Array.isArray( data.fonts ) ? data.fonts.filter( ( font ) => 'string' === typeof font ) : [],
			premium: !! data.premium,
		},
		warnings,
	};
}

/**
 * The JSON to export a template as: the shape the old Export wrote, which both editors import.
 *
 * @param {object} template Opened template ({ slug, name, type, html, css, fonts, premium }).
 * @return {string} JSON.
 */
export function exportJson( template ) {
	return JSON.stringify( {
		name: template.name,
		slug: template.slug,
		type: template.type,
		mode: 'modern',
		premium: !! template.premium,
		html: template.html,
		css: template.css,
		style: { css: template.css },
		fonts: template.fonts || [],
	} );
}

/**
 * Add a template with content (import): one request, so the server makes the template, its
 * content and its first saved version together, or nothing at all. Its classes and selectors are
 * rewritten from the slug they were written for to the new template's own.
 *
 * @param {object} template { name, type, html, css, fonts, slug (the old one, for its class) }.
 * @param {string} request  Id of this attempt, the same for its retries: when the answer to an
 *                          earlier try was lost after the server made the template, the server
 *                          gives that template back instead of making a second one.
 * @return {Promise} Resolves to { ok, slug } or a failed result.
 */
export async function addTemplate( template, request = '' ) {
	const created = await Api.create( template.name, template.type, {
		slug: template.slug || '',
		html: template.html || '',
		css: template.css || '',
		fonts: template.fonts || [],
	}, request );
	if ( ! created.ok ) {
		return created;
	}
	return { ok: true, slug: created.data.slug };
}
