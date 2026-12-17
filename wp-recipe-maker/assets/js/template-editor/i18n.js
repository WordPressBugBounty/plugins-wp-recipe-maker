/**
 * Translated text for the Template Editor.
 *
 * Every text the editor shows goes through t() with the English text as key. PHP gives the
 * translations in wprm_admin_template.translations (includes/public/template-editor/
 * template-editor-strings.php, generated and checked by
 * tests/checks/template-editor-strings.test.cjs, so a text without a translation entry fails a
 * test instead of staying English).
 */
import { __wprm } from 'Shared/Translations';

const own = () => ( 'undefined' !== typeof window && window.wprm_admin_template && window.wprm_admin_template.translations ) || {};

/**
 * Translate a text and fill in its %name% placeholders.
 *
 * @param {string} text English text.
 * @param {object} values Values by placeholder name.
 * @return {string} Text.
 */
export function t( text, values = null ) {
	const translations = own();
	const translated = Object.prototype.hasOwnProperty.call( translations, text ) ? translations[ text ] : __wprm( text );
	return values ? fill( translated, values ) : translated;
}

/**
 * Fill in the %name% placeholders of a text.
 *
 * @param {string} text Text.
 * @param {object} values Values by placeholder name.
 * @return {string} Text.
 */
function fill( text, values ) {
	return text.replace( /%([a-zA-Z_]+)%/g, ( match, name ) => ( Object.prototype.hasOwnProperty.call( values, name ) ? String( values[ name ] ) : match ) );
}

/**
 * Translate a text with a count, in the plural form the site's language uses for that count. PHP
 * sends every form of each text and which form each count takes (wprm_admin_template.plurals,
 * from template-editor-plurals.php); without them it is the first text for 1, the second otherwise.
 *
 * @param {number} count Count, also available as %count%.
 * @param {string} one English text for one.
 * @param {string} more English text for more or none.
 * @param {object} values Other values.
 * @return {string} Text.
 */
export function tn( count, one, more, values = {} ) {
	const all = { count, ...values };
	const plurals = 'undefined' !== typeof window && window.wprm_admin_template && window.wprm_admin_template.plurals;
	const forms = plurals && plurals.forms && plurals.forms[ one ];
	if ( forms && Array.isArray( plurals.index ) ) {
		const number = Math.abs( Math.floor( Number( count ) || 0 ) );
		const form = plurals.index[ number < 200 ? number : 100 + ( number % 100 ) ];
		const text = forms[ form ] ?? forms[ forms.length - 1 ];
		if ( 'string' === typeof text ) {
			return fill( text, all );
		}
	}
	return fill( t( 1 === count ? one : more ), all );
}

/**
 * Marks a string for translation where it is stored (in a list or map) and translated later with
 * t(). The strings generator picks up both t( '…' ) and T( '…' ).
 *
 * @param {string} text English text.
 * @return {string} The same text.
 */
export const T = ( text ) => text;
