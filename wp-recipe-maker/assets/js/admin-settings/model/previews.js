/**
 * Pure logic behind the section previews (page/previews.js): what a visitor gets with the current,
 * unsaved values. Each function follows a front-end function and says which; where the front end
 * is JavaScript, it is called directly instead of copied.
 */
import { formatQuantity, formatQuantityRange, isRangeAmountString, parseAmountString } from 'Shared/quantities';
import { getRatingDetailsText } from 'Shared/rating-details';

/**
 * Whether amounts calculated after a servings change use fractions, for the first unit system.
 * Same rule as WPRecipeMaker.managerPremiumIngredients (manager-premium-ingredients.js).
 *
 * @param {Object} values Setting values.
 * @return {boolean}
 */
export const scalingAllowsFractions = ( values ) => {
    if ( values.unit_conversion_enabled && undefined !== values.unit_conversion_system_1_fractions ) {
        return !! values.unit_conversion_system_1_fractions;
    }
    return !! values.fractions_enabled;
};

/**
 * An amount calculated after a servings change, as the recipe card shows it: formatQuantity() of
 * Shared/quantities with these values.
 *
 * @param {number} quantity Calculated amount.
 * @param {Object} values   Setting values.
 * @return {string}
 */
export const scaledAmount = ( quantity, values ) => String( formatQuantity( quantity, values.adjustable_servings_round_to_decimals, scalingAllowsFractions( values ), values ) );

/**
 * An amount as the author typed it (no fractions, no rounding), with the decimal separator.
 *
 * @param {number} quantity Amount.
 * @param {Object} values   Setting values.
 * @return {string}
 */
export const typedAmount = ( quantity, values ) => String( formatQuantity( quantity, 3, false, values ) );

/**
 * An ingredient amount after changing the servings: the front end multiplies the amount per
 * serving by the new servings.
 *
 * @param {number} amount   Amount in the recipe.
 * @param {number} servings Servings in the recipe.
 * @param {number} wanted   Servings the visitor picks.
 * @param {Object} values   Setting values.
 * @return {string}
 */
export const amountForServings = ( amount, servings, wanted, values ) => scaledAmount( ( amount / servings ) * wanted, values );

/**
 * A number of servings as typed in "Try an amount": a plain positive number ("4", "2.5", "2,5"),
 * or false for anything else ("1 1/2", "four").
 *
 * @param {*} text Typed servings.
 * @return {number|false}
 */
export const typedServings = ( text ) => {
    const typed = String( null === text || undefined === text ? '' : text ).trim();
    const value = /^\d+(?:[.,]\d+)?$/.test( typed ) ? parseFloat( typed.replace( ',', '.' ) ) : NaN;
    return Number.isFinite( value ) && 0 < value ? value : false;
};

/**
 * The settings the amount reader uses, from the values on the page: the recipe card gets the
 * decimal separator and the range keyword (Import's Range Keyword) as its public settings.
 *
 * @param {Object} values Setting values.
 * @return {Object}
 */
export const amountSettings = ( values ) => ( {
    ...values,
    range_keyword: String( values.import_range_keyword || '' ).trim(),
} );

/**
 * "Try an amount" (B4): an amount as the author writes it ("⅓", "1 1/2", "0.75", "2-3"), and what
 * a visitor sees after changing the servings, with these values. Read and written by the recipe
 * card's own functions: parseAmountString() splits the amount into its numbers as the servings
 * changer does (a range is two numbers, each scaled), and each is formatted with formatQuantity()
 * as manager-premium-ingredients.js does. Both use the values on the page, unsaved ones
 * included (decimal separator, range keyword). The same servings shows the amount as typed.
 *
 * @param {string} text     Amount as typed.
 * @param {*}      servings Servings of the recipe.
 * @param {*}      wanted   Servings the visitor picks.
 * @param {Object} values   Setting values.
 * @return {Object} { state: empty|servings|unreadable|ok, read: [ numbers as text ], range, result }
 */
export const tryAmount = ( text, servings, wanted, values ) => {
    const amount = String( text || '' ).trim();
    if ( ! amount ) {
        return { state: 'empty' };
    }
    const from = typedServings( servings );
    const to = typedServings( wanted );
    if ( ! from || ! to ) {
        return { state: 'servings' };
    }
    const reading = amountSettings( values );
    const { amountString, amountParts } = parseAmountString( amount, from, reading );
    if ( ! amountParts.length || amountParts.some( ( part ) => ! ( 0 < part.numberParsed ) ) ) {
        return { state: 'unreadable' };
    }

    let result = amountString;
    const range = isRangeAmountString( amountString, amountParts, reading );
    const pair = range && formatQuantityRange( amountParts[0].numberUnitQuantity * to, amountParts[1].numberUnitQuantity * to,
        values.adjustable_servings_round_to_decimals, scalingAllowsFractions( values ), values );
    amountParts.forEach( ( part, index ) => {
        const calculated = part.numberUnitQuantity * to;
        if ( ! isNaN( calculated ) && 0 < calculated ) {
            result = result.replace( `%wprm${ index }%`, pair ? pair[ index ] : scaledAmount( calculated, values ) );
        }
    } );

    return {
        state: 'ok',
        read: amountParts.map( ( part ) => typedAmount( part.numberParsed, values ) ),
        range,
        // Back at the recipe's own servings, the card shows the amount as typed.
        result: from === to ? amount : result,
    };
};

/**
 * Star classes for an average, as WPRM_SC_Rating::get_stars() gives them.
 *
 * @param {number} average Average rating.
 * @return {Array} Five of full, 33, 50, 66 or empty.
 */
export const starClasses = ( average ) => [ 1, 2, 3, 4, 5 ].map( ( i ) => {
    if ( i <= average ) {
        return 'full';
    }
    const difference = average - i + 1;
    if ( 0 < difference && difference <= 0.33 ) {
        return '33';
    }
    if ( 0 < difference && difference <= 0.5 ) {
        return '50';
    }
    if ( 0 < difference && difference <= 0.66 ) {
        return '66';
    }
    return 0 < difference && difference <= 1 ? 'full' : 'empty';
} );

/**
 * Example ratings on a recipe card for a visitor who has not voted, with the details text the
 * front end makes of them (getRatingDetailsText() of Shared/rating-details). Without votes the card
 * only shows stars when visitors can rate in the recipe (User Ratings).
 *
 * @param {Object} values Setting values.
 * @return {Array} { key, average, count, html }
 */
export const ratingSamples = ( values ) => {
    const samples = [
        { key: 'zero', average: 0, count: 0 },
        { key: 'one', average: 5, count: 1 },
        { key: 'multiple', average: 4.63, count: 8 },
    ].filter( ( sample ) => sample.count || values.features_user_ratings );

    // These texts are saved as plain text (tags are stripped), so what is typed is shown as text:
    // the only markup in the result is the spans the front end's function adds.
    const plain = ( text ) => String( text || '' ).replace( /&/g, '&amp;' ).replace( /</g, '&lt;' ).replace( />/g, '&gt;' ).replace( /"/g, '&quot;' );

    return samples.map( ( sample ) => ( {
        ...sample,
        // The average with 2 decimals, the default of the rating shortcode.
        html: getRatingDetailsText( { count: sample.count, user: 0, formattedAverage: String( formatQuantity( sample.average, 2, false, values ) ) }, {
            rating_details_zero: plain( values.rating_details_zero ),
            rating_details_one: plain( values.rating_details_one ),
            rating_details_multiple: plain( values.rating_details_multiple ),
            rating_details_user_voted: plain( values.rating_details_user_voted ),
            rating_details_user_not_voted: plain( values.rating_details_user_not_voted ),
        } ),
    } ) );
};

/**
 * What the comment stars look like with these values: the comment form
 * (templates/public/comment-rating-form.php) and a posted comment (templates/public/comment-rating.php
 * with the custom CSS of WPRM_Assets::get_custom_css()).
 *
 * @param {Object} values Setting values.
 * @return {Object}
 */
export const commentStars = ( values ) => {
    const customStyle = !! values.features_custom_style;
    let size = parseInt( values.comment_rating_star_size, 10 );
    size = 0 < size ? size : 16;
    let padding = parseInt( values.comment_rating_star_padding, 10 );
    padding = 0 < padding ? padding : 0;
    const color = customStyle ? safeColor( values.template_color_comment_rating, '#343434' ) : '#343434';
    const combined = !! values.performance_use_combined_stars;

    return {
        form: { size, padding, color },
        posted: {
            combined,
            // The size reaches posted comments through the custom CSS only.
            size: customStyle ? size : 16,
            // A combined image keeps the colour of its file and has no padding.
            padding: combined ? 0 : padding,
            color: combined ? '#343434' : color,
        },
    };
};

/**
 * A colour that can go into markup: what a CSS colour is written with (#hex, names, rgb(), hsl(),
 * var()), nothing that could end an attribute or start a tag. The same characters as the colour
 * sanitizer of WPRM_Settings keeps.
 *
 * @param {*}      color    Colour as typed.
 * @param {string} fallback Colour to use instead.
 * @return {string}
 */
export const safeColor = ( color, fallback ) => ( 'string' === typeof color && /^[#a-zA-Z0-9_(),.%\/ -]+$/.test( color.trim() ) ? color.trim() : fallback );

/**
 * The stars SVG of the comment form with the padding and colour of these values, as
 * comment-rating-form.php changes the file. Keep in line with that template.
 *
 * @param {string} svg     Contents of assets/icons/rating/stars-*.svg.
 * @param {number} size    Star size.
 * @param {number} padding Star padding.
 * @param {string} color   Star colour.
 * @return {string}
 */
export const commentFormSvg = ( svg, size, padding, color ) => {
    let result = svg;
    if ( padding ) {
        const viewboxPadding = padding * ( 120 / ( size * 5 ) );
        const viewboxWidth = 120 + ( 5 * 2 * viewboxPadding );
        const viewboxHeight = 24 + ( 2 * viewboxPadding );

        result = result.replace( 'viewBox="0 0 120 24"', `viewBox="0 0 ${ viewboxWidth } ${ viewboxHeight }"` );
        result = result.replace( 'width="80px"', `width="${ viewboxWidth / 6 * 4 }px"` );
        [ 4, 3, 2, 1, 0 ].forEach( ( i ) => {
            result = result.split( `x="${ i * 24 }"` ).join( `x="${ ( ( 2 * i ) + 1 ) * viewboxPadding + i * 24 }"` );
        } );
        result = result.split( 'y="0"' ).join( `y="${ viewboxPadding }"` );
    }
    return result.split( '#343434' ).join( safeColor( color, '#343434' ) );
};

/**
 * Where an automatic snippet goes in the example post of the preview (a paragraph, an image, a
 * paragraph and the recipe card), as WPRM_Shortcode_Snippets::automatically_add_recipe_snippets()
 * places it. "After the first div" looks for a closing div before the recipe card; the example has
 * none, so it goes at the start, like on a post without one.
 *
 * @param {Object} values Setting values.
 * @return {string|false} start, after_first_paragraph, after_first_image, or false when not added.
 */
export const snippetSpot = ( values ) => {
    if ( ! values.recipe_snippets_automatically_add_modern ) {
        return false;
    }
    const placement = values.recipe_snippets_automatically_add_placement || 'start';
    return [ 'after_first_paragraph', 'after_first_image' ].includes( placement ) ? placement : 'start';
};
