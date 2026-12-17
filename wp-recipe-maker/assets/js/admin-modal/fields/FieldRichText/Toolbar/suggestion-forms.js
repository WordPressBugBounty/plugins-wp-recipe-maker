/**
 * Which form of a suggestion to offer for an amount.
 *
 * A unit or ingredient with a plural is found once for each of its forms ("cup" and "cups").
 * Next to an amount only one of them is right, by the rule used everywhere
 * (WPRM_Recipe_Parser::get_form_for_amount()): singular up to 1, plural above it.
 */

const same = ( a, b ) => `${ a }`.trim().toLowerCase() === `${ b }`.trim().toLowerCase();

/**
 * Suggestions in the form for an amount, each once.
 *
 * @param {Array}        suggestions Suggestions, most used first: { id, name, name_singular,
 *                                   name_plural } in plain text, the forms missing or empty for
 *                                   a name without a plural.
 * @param {number|false} quantity    The amount, or false when it isn't a number or a range (see
 *                                   getFormQuantity() in Shared/quantities): the forms then stay
 *                                   as they were found.
 * @return {Array} The suggestions to offer: `name` is the form to use, `found` the one that
 *                 was found.
 */
export const getFormsForAmount = ( suggestions, quantity = false ) => {
    const offered = [];

    suggestions.forEach( ( suggestion ) => {
        const found = `${ suggestion.name }`.trim();
        const singular = `${ suggestion.name_singular || '' }`.trim();
        const plural = `${ suggestion.name_plural || '' }`.trim();
        // The forms are of this name: an ingredient can have other names with their own.
        const hasForms = singular && plural && ( same( found, singular ) || same( found, plural ) );
        let name = found;

        if ( hasForms && 'number' === typeof quantity && ! isNaN( quantity ) ) {
            name = quantity <= 1 ? singular : plural;
        }

        if ( ! offered.some( ( other ) => other.id === suggestion.id && same( other.name, name ) ) ) {
            offered.push( { ...suggestion, name, found } );
        }
    } );

    return offered;
};
