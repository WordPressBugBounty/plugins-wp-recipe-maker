/**
 * Fill in the %name% placeholders of a translated text, so translators get whole
 * sentences and can put the values where their language needs them.
 *
 * @param {string} text   Translated text, like "Recipe %number% of %total%".
 * @param {Object} values Values by placeholder name, like { number: 2, total: 5 }.
 * @return {string} The text with every known placeholder filled in.
 */
export const formatText = ( text, values ) => text.replace( /%([a-z_]+)%/g, ( match, name ) => Object.prototype.hasOwnProperty.call( values, name ) ? String( values[ name ] ) : match );
