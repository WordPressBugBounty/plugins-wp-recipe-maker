// The denominators fractions are shown in: halves, thirds, quarters, sixths and eighths, and with a
// higher Max Denominator twelfths, sixteenths and so on (2, 4, 8, ... and 3, 6, 12, ...). Nobody
// measures in fifths, sevenths or ninths, so an amount goes to the nearest of these instead.
// Should match WPRM_Recipe_Parser::fraction_denominators().
function fractionDenominators( maxDenominator ) {
	const D = Math.max( 1, parseInt( maxDenominator, 10 ) || 1 );
	const denominators = [];

	for ( let power = 1; power <= D; power *= 2 ) {
		if ( 1 < power ) {
			denominators.push( power );
		}
		if ( 3 * power <= D ) {
			denominators.push( 3 * power );
		}
	}

	return denominators.sort( ( a, b ) => a - b );
}

// Convert a decimal quantity to the nearest fraction with one of the denominators above.
// Should match WPRM_Recipe_Parser::frac().
function toFraction( x, maxDenominator, mixed ) {
	x = Number( x );

	if ( ! Number.isFinite( x ) ) {
		return null;
	}

	let whole = Math.floor( x );
	const f = x - whole;
	let n = 0;
	let d = 1;

	if ( 0 < f ) {
		// The nearest whole number first, then every denominator from small to large. An exact tie
		// goes to the larger amount, and the same amount keeps the smaller denominator (1/2, not 2/4).
		n = Math.floor( f + 0.5 );
		let error = Math.abs( f - n );

		for ( const denominator of fractionDenominators( maxDenominator ) ) {
			const numerator = Math.floor( f * denominator + 0.5 );
			const numeratorError = Math.abs( f - numerator / denominator );

			if ( numeratorError < error || ( numeratorError === error && numerator / denominator > n / d ) ) {
				n = numerator;
				d = denominator;
				error = numeratorError;
			}
		}

		if ( n === d ) {
			whole += 1;
			n = 0;
			d = 1;
		}
	}

	if ( ! mixed ) {
		return [ 0, whole * d + n, d ];
	}

	return [ whole, n, d ];
}

const fractionSymbolsMap = {
	'\u00BC': '1/4', '\u00BD': '1/2', '\u00BE': '3/4', '\u2150': '1/7',
	'\u2151': '1/9', '\u2152': '1/10', '\u2153': '1/3', '\u2154': '2/3',
	'\u2155': '1/5', '\u2156': '2/5', '\u2157': '3/5', '\u2158': '4/5',
	'\u2159': '1/6', '\u215A': '5/6', '\u215B': '1/8', '\u215C': '3/8',
	'\u215D': '5/8', '\u215E': '7/8'
};

function getQuantitySettings() {
	if ( 'undefined' === typeof window ) {
		return {};
	}

	const settingsObjects = [
		window.wprmp_public,
		window.wprmprc_public,
		window.wprm_public,
		window.wprmp_admin,
		window.wprm_admin,
	];

	// Earlier objects win, but a setting they don't include, like range_keyword, still comes from a later one.
	const settings = {};
	for ( const settingsObject of settingsObjects.reverse() ) {
		if ( settingsObject && settingsObject.settings ) {
			Object.assign( settings, settingsObject.settings );
		}
	}

	return settings;
}

// The settings come from the page's settings objects. The Settings page passes its unsaved values
// instead, to show what visitors would get with them.
export function formatQuantity( quantity, decimals = 2, allowFractions = false, settings = getQuantitySettings() ) {
	const decimalSeparator = settings.decimal_separator;
	const decimalSymbol = 'comma' === decimalSeparator ? ',' : '.';
	const thousandsSymbol = 'comma' === decimalSeparator ? '.' : ',';

	let formattedQuantity = quantity;
	let displayAsFraction = false;

	// Check if fractions are enabled.
	if ( allowFractions ) {
		const fractionsEnabled = settings.fractions_enabled;

		if ( fractionsEnabled ) {
			const useMixed = settings.fractions_use_mixed;
			const useSymbols = settings.fractions_use_symbols;
			let maxDenominator = parseInt( settings.fractions_max_denominator );
			maxDenominator = maxDenominator > 1 ? maxDenominator : 8;

			const fractionParts = toFraction( quantity, maxDenominator, useMixed );

			if ( fractionParts && 3 === fractionParts.length && ! isNaN( fractionParts[0] ) && ! isNaN( fractionParts[1] ) && ! isNaN( fractionParts[2] ) ) {
				let formattedFraction = '';

				if ( 0 < fractionParts[0] ) {
					formattedFraction += `${fractionParts[0]} `;

					// Add thousands separator if needed.
					formattedFraction = formattedFraction.replace( /\B(?=(\d{3})+(?!\d))/g, thousandsSymbol );
				}

				if ( 0 < fractionParts[1] ) {
					if ( 0 < fractionParts[2] ) {
						formattedFraction += 1 === fractionParts[2] ? fractionParts[1] : `${fractionParts[1]}/${fractionParts[2]}`;
					}
				} else {
					// End result should not be 0.
					if ( 0 === fractionParts[0] ) {
						formattedFraction += `1/${ fractionDenominators( maxDenominator ).pop() }`;
					}
				}

				if ( formattedFraction ) {
					if ( useSymbols ) {
						formattedFraction = ' ' + formattedFraction + ' ';

						for ( let symbol of Object.keys( fractionSymbolsMap ) ) {
							const fraction = fractionSymbolsMap[ symbol ];

							formattedFraction = formattedFraction.replace( ` ${fraction} `, ` ${symbol} ` );
						}
					}

					formattedQuantity = formattedFraction.trim();
					displayAsFraction = true;
				}
			}
		}
	}

	// Not using fractions, round to x decimals.
	if ( ! displayAsFraction ) {
		decimals = parseInt( decimals );

		// Make sure it's a number and at least 0.
		if ( isNaN( decimals ) || decimals < 0 ) {
			decimals = 0;
		}

		// Keep tiny converted portions positive and in decimal notation, as in PHP.
		const value = parseFloat( quantity );
		if ( value > 0 && value < 0.001 ) {
			decimals = Math.max( decimals, 6 );
		}
		formattedQuantity = value.toFixed( decimals );
		while ( value && 0 === Number( formattedQuantity ) && decimals < 10 ) {
			decimals = decimals < 3 ? decimals + 1 : decimals < 6 ? 6 : 10;
			formattedQuantity = value.toFixed( decimals );
		}
		if ( formattedQuantity.includes( '.' ) ) {
			formattedQuantity = formattedQuantity.replace( /0+$/, '' ).replace( /\.$/, '' );
		}

		// Optionally use comma as decimal separator (point is default).
		if ( 'comma' === decimalSeparator ) {
			formattedQuantity = formattedQuantity.replace('.', ',');
		}

		// Add thousands separator.
		const parts = formattedQuantity.split( decimalSymbol );
		parts[0] = parts[0].replace( /\B(?=(\d{3})+(?!\d))/g, thousandsSymbol );
		formattedQuantity = parts.join( decimalSymbol );
	}

	return formattedQuantity;
}

// Format both ends together so a real range survives rounding. Match format_split_quantity() in PHP.
export function formatQuantityRange( low, high, decimals, allowFractions, settings = getQuantitySettings() ) {
	const pair = ( precision, fractions, options ) => [ low, high ].map( value => formatQuantity( value, precision, fractions, options ) );
	let parts = pair( decimals, allowFractions, settings );
	if ( high <= low || parts[0] !== parts[1] ) {
		return parts;
	}

	// A quarter of ¼–½ needs sixteenths. Only extend the denominator for an exact pair.
	if ( allowFractions && settings.fractions_enabled && Number.isInteger( low * 16 ) && Number.isInteger( high * 16 ) ) {
		return pair( decimals, true, { ...settings, fractions_max_denominator: 16 } );
	}
	for ( let precision = 3; precision <= 10 && parts[0] === parts[1]; precision++ ) {
		parts = pair( precision, false, settings );
	}
	return parts;
}

// Reading amounts takes the settings too (decimal separator, range keyword): the page's settings by
// default, or the unsaved values of the Settings page's "Try an amount".
export function parseQuantity(sQuantity, settings = getQuantitySettings()) {
	// Make sure to ignore decimal separator if the variable is already a number.
	const ignoreDecimalSeparator = typeof sQuantity === 'number';

	// Read "1 / 2" and mixed numbers with tabs or thin spaces before splitting on spaces.
	if ( typeof sQuantity === 'string' && /[\/\u2044]|&frasl;/.test( sQuantity ) ) {
		const fraction = parseFraction( normalizeAmount( sQuantity, settings ) );
		if ( false !== fraction ) {
			return fraction;
		}
	}

	// A strict range uses its low end. Parsing it as one number below would add both ends together,
	// so "½ to 1" became -0.5. Typed ranges like "1-2" already resulted in their low end.
	// Should match WPRM_Recipe_Parser::parse_quantity().
	if ( ! ignoreDecimalSeparator ) {
		const range = getQuantityRange( sQuantity, settings );

		if ( range ) {
			return range[0];
		}
	}

	// Make sure sQuantity is a string.
	sQuantity = '' + sQuantity;

	if ( ! ignoreDecimalSeparator ) {
		// Ignore thousands seperators to make sure it's not interpreted as decimal separator.
		const decimalSeparator = settings.decimal_separator;

		if ( 'comma' === decimalSeparator ) {
			// Find . and see if it's used as a thousands separator (more than 3 numbers after it).
			const thousandsPos = sQuantity.indexOf('.');
			if ( -1 !== thousandsPos && sQuantity.length - thousandsPos > 3 ) {
				// A thousands separator needs a nonzero whole part. Both .125 and 0.125 are decimals.
				if ( parseInt( sQuantity.slice( 0, thousandsPos ), 10 ) ) {
					sQuantity = sQuantity.replace( /\./g, '' );
				}
			}
		} else {
			const thousandsPos = sQuantity.indexOf(',');
			if ( -1 !== thousandsPos && sQuantity.length - thousandsPos > 3 ) {
				if ( parseInt( sQuantity.slice( 0, thousandsPos ), 10 ) ) {
					sQuantity = sQuantity.replace( /,/g, '' );
				}
			}
		}
	}

	// Use . for decimals
	sQuantity = sQuantity.replace( /,/g, '.' );

	// Replace range keywords, en dashes and em dashes by a dash. Should match WPRM_Recipe_Parser::parse_quantity().
	for ( const keyword of getRangeKeywords( settings ) ) {
		sQuantity = sQuantity.split( ` ${ keyword } ` ).join( '-' );
	}
	sQuantity = sQuantity.replace( /[\u2013\u2014]/g, '-' ).split( ' - ' ).join( '-' );

	// Replace fraction characters with equivalent
	var fractionsRegex = /(\u00BC|\u00BD|\u00BE|\u2150|\u2151|\u2152|\u2153|\u2154|\u2155|\u2156|\u2157|\u2158|\u2159|\u215A|\u215B|\u215C|\u215D|\u215E)/g;
	sQuantity = (sQuantity + '').replace(fractionsRegex, function(m, vf) {
		return ' ' + fractionSymbolsMap[vf] + ' ';
	});

	// Strip HTML tags.
	sQuantity = sQuantity.replace( /(<([^>]+)>)/ig, '' );

	// Strip shortcodes.
	sQuantity = sQuantity.replace( /(\[([^\]]+)\])/ig, '' );

	// Replace leftover characters we're not expecting by spaces.
	sQuantity = sQuantity.replace( /[^\d\s\.\/-]/ig, '' );

	// Split by spaces
	sQuantity = sQuantity.trim();
	var parts = sQuantity.split(' ');

	var quantity = false;

	if(sQuantity !== '') {
		quantity = 0;

		// Loop over parts and add values
		for(var i = 0; i < parts.length; i++) {
			if(parts[i].trim() !== '') {
				var division_parts = parts[i].split('/', 2);
				var part_quantity = parseFloat(division_parts[0]);

				if(division_parts[1] !== undefined) {
					var divisor = parseFloat(division_parts[1]);

					if(divisor !== 0) {
						part_quantity /= divisor;
					}
				}

				if ( ! isNaN( part_quantity ) ) {
					quantity += part_quantity;
				}
			}			
		}
	}

	return quantity;
}

// Words that separate the two ends of a range, besides dashes. Should match WPRM_Recipe_Parser::get_range_keywords().
export function getRangeKeywords( settings = getQuantitySettings() ) {
	const keywords = [ 'to' ];
	const rangeKeyword = settings.range_keyword ? `${ settings.range_keyword }`.replace( /\s+/g, ' ' ).trim() : '';

	if ( rangeKeyword && ! keywords.includes( rangeKeyword ) ) {
		keywords.push( rangeKeyword );
	}

	return keywords;
}

// Named entities that can appear around numbers in a stored amount. Numeric entities are decoded generically.
const amountEntities = {
	amp: '&', nbsp: ' ', ensp: ' ', emsp: ' ', thinsp: ' ', ndash: '\u2013', mdash: '\u2014', frasl: '/',
	frac12: '\u00BD', frac14: '\u00BC', frac34: '\u00BE',
};

// Decode the entities that can appear around numbers in a stored amount and use regular spaces.
function decodeAmountEntities( text ) {
	return `${ text }`
		.replace( /&(?:#(\d+)|#[xX]([0-9a-fA-F]+)|([a-zA-Z0-9]+));/g, ( entity, decimal, hex, name ) => {
			if ( name ) {
				return Object.prototype.hasOwnProperty.call( amountEntities, name ) ? amountEntities[ name ] : entity;
			}

			const codePoint = decimal ? parseInt( decimal, 10 ) : parseInt( hex, 16 );
			return 0x20 <= codePoint && codePoint < 0xD800 ? String.fromCodePoint( codePoint ) : entity;
		} )
		.replace( /[\u00A0\u2002\u2003\u2009\u202F]/g, ' ' );
}

// Check if the text between two numbers makes them a range, like "1-2", "1 – 2" or "1 to 2".
export function isRangeSeparator( text, settings = getQuantitySettings() ) {
	text = decodeAmountEntities( text );

	if ( /^\s*[-\u2013\u2014]\s*$/.test( text ) ) {
		return true;
	}

	// Range keywords need spaces around them.
	if ( ! /^\s+\S/.test( text ) || ! /\S\s+$/.test( text ) ) {
		return false;
	}

	const separator = text.trim().replace( /\s+/g, ' ' ).toLowerCase();
	return getRangeKeywords( settings ).some( ( keyword ) => keyword.toLowerCase() === separator );
}

// Normalize a stored amount before parsing it strictly. Should match WPRM_Recipe_Parser::normalize_form_amount() for
// numbers and ranges, which is what amounts are expected to contain.
function normalizeAmount( text, settings ) {
	if ( 'string' !== typeof text && 'number' !== typeof text ) {
		return false;
	}

	// Strip HTML and shortcode tags, but keep enclosed content like [adjustable]2[/adjustable].
	let amount = `${ text }`.replace( /<[^>]*>/g, '' ).replace( /\[\/?[a-z0-9_-]+[^\]]*\]/gi, '' );
	amount = decodeAmountEntities( amount );

	// Fraction symbols, optionally attached to a whole number like 1¼.
	for ( const symbol of Object.keys( fractionSymbolsMap ) ) {
		amount = amount.split( symbol ).join( ` ${ fractionSymbolsMap[ symbol ] }` );
	}

	amount = amount.replace( /\s*[\/\u2044]\s*/g, '/' ).replace( /\s+/g, ' ' ).trim();

	// Strip grouping only from a complete, correctly grouped number in this locale.
	// A servings change can produce either "2,365.5" or "2,365 1/2".
	const comma = 'comma' === settings.decimal_separator;
	const grouped = comma ? /^[1-9]\d{0,2}(?:\.\d{3})+(?:,\d+| \d+\/\d+)?$/ : /^[1-9]\d{0,2}(?:,\d{3})+(?:\.\d+| \d+\/\d+)?$/;
	return grouped.test( amount ) ? amount.replace( comma ? /\./g : /,/g, '' ) : amount;
}

// Read a normalized fraction or mixed number, including a zero numerator.
function parseFraction( amount ) {
	const match = amount.match( /^(?:(\d+) )?(\d+)\/(\d+)$/ );
	if ( ! match || 0 === Number( match[3] ) ) {
		return false;
	}

	return Number( match[1] || 0 ) + Number( match[2] ) / Number( match[3] );
}

// Get the value of one positive number: integer, decimal, fraction, mixed number or fraction symbol.
// Anything else, like ranges, text or zero, returns false. Should match WPRM_Recipe_Parser::get_unit_form_quantity().
export function getSingleQuantity( text, settings = getQuantitySettings() ) {
	const amount = normalizeAmount( text, settings );

	if ( false === amount || '' === amount ) {
		return false;
	}

	let quantity = false;
	let match;

	if ( amount.includes( '/' ) ) {
		quantity = parseFraction( amount );
	} else if ( ( match = amount.match( /^(\d*)([.,])(\d+)$/ ) ) ) {
		// Single separator: decimal, or thousands when it is not the configured decimal symbol.
		const decimalSymbol = 'comma' === settings.decimal_separator ? ',' : '.';
		const isThousands = decimalSymbol !== match[2] && 3 === match[3].length && 0 !== parseInt( match[1] || '0', 10 );

		quantity = isThousands ? parseFloat( match[1] + match[3] ) : parseFloat( `${ match[1] }.${ match[3] }` );
	} else if ( /^\d+$/.test( amount ) ) {
		quantity = parseFloat( amount );
	}

	return false !== quantity && 0 < quantity ? quantity : false;
}

// Check if text is one positive number. Should match WPRM_Recipe_Parser::get_unit_form_quantity().
export function isSingleQuantity( text, settings = getQuantitySettings() ) {
	return false !== getSingleQuantity( text, settings );
}

// Get both ends of a range amount like "1-2", "1 to 2" or "½–1", or false when the amount is not a strict range.
// Both ends must be single positive numbers and the range must go up. Should match WPRM_Recipe_Parser::get_unit_form_range().
export function getQuantityRange( text, settings = getQuantitySettings() ) {
	const amount = normalizeAmount( text, settings );

	if ( false === amount || '' === amount ) {
		return false;
	}

	const keywords = getRangeKeywords( settings ).map( ( keyword ) => keyword.replace( /[.*+?^${}()|[\]\\\/-]/g, '\\$&' ) );
	const match = amount.match( new RegExp( `^(.+?)(?:\\s*[-\\u2013\\u2014]\\s*|\\s+(?:${ keywords.join( '|' ) })\\s+)(.+)$`, 'i' ) );

	if ( ! match ) {
		return false;
	}

	const low = getSingleQuantity( match[1], settings );
	const high = getSingleQuantity( match[2], settings );

	if ( false === low || false === high || high <= low ) {
		return false;
	}

	return [ low, high ];
}

// The quantity that decides between the singular and plural form of an amount: a single positive number as is,
// the high end of a range ("½-1 cup" but "1-2 cups"), or false when the amount is anything else.
// Should match WPRM_Recipe_Parser::get_form_quantity().
export function getFormQuantity( text ) {
	const quantity = getSingleQuantity( text );

	if ( false !== quantity ) {
		return quantity;
	}

	const range = getQuantityRange( text );

	return range ? range[1] : false;
}

// Servings unit to display for a number of servings. Same rule as ingredients: singular up to 1, plural above 1.
// Should match WPRM_Recipe_Parser::get_servings_unit_form().
export function getServingsUnitForm( servings, singular, plural ) {
	if ( ! singular || ! plural ) {
		return singular;
	}

	const quantity = parseQuantity( servings );

	return false !== quantity && ! isNaN( quantity ) && 1 < quantity ? plural : singular;
}

// Match each number in an ingredient or adjustable shortcode, including the decimal
// separator on either end of a range like ".25–.5". Keep mixed fractions together.
export function getAmountNumberPattern() {
	const digits = '\\d' + Object.keys( fractionSymbolsMap ).join( '' );
	return new RegExp( `(?:[.,]\\d|[${ digits }])(?:[${ digits }.,/\u2044\\s]*[${ digits }])?`, 'g' );
}

// Split an ingredient amount into its numbers, for a servings change: "1-2" has two numbers, each
// scaled on its own, "1 1/2" one. Each number gets its value per serving. Used by the recipe card's
// servings changer (manager-premium-ingredients.js) and the Settings page's "Try an amount".
// Returns { amountString: the amount with %wprm0%, %wprm1%... for the numbers, amountParts }.
// The settings default to the page's; "Try an amount" passes the unsaved ones.
export function parseAmountString( amountString, servings, settings = getQuantitySettings() ) {
	// Replace HTML entities added by wp_json_encode.
	amountString = amountString.replace( /&quot;/g, '"' );
	amountString = amountString.replace( /&#39;/g, "'" );
	amountString = amountString.replace( /&amp;/g, '&' );

	const numbers = amountString.match( getAmountNumberPattern() );
	let amountParts = [];

	// Replace parts with placeholders.
	if ( numbers ) {
		for ( let i = 0; i < numbers.length; i++ ) {
			const number = numbers[ i ];
			amountString = amountString.replace( number, `%wprmtemporaryplaceholder%` ); // Only replaces first occurrence. Don't use numbers in this placeholder to prevent issues with next replacements.

			const numberParsed = parseQuantity( number, settings );
			amountParts.push(
				{
					number,
					numberParsed,
					numberUnitQuantity: numberParsed / servings,
				}
			);
		}

		// Now replace %wprmtemporaryplaceholder% with %wprm0%, %wprm1%, etc.
		for ( let i = 0; i < numbers.length; i++ ) {
			amountString = amountString.replace( '%wprmtemporaryplaceholder%', `%wprm${i}%` ); // Only replaces first occurrence.
		}
	}

	return {
		amountString,
		amountParts,
	};
}

// Whether a split amount is a range like "1-2", "1 to 2" or "½–1": two single numbers with a
// range separator between them. Should match the PHP range check.
export function isRangeAmountString( amountString, amountParts, settings = getQuantitySettings() ) {
	if ( ! amountParts || 2 !== amountParts.length || ! amountString ) {
		return false;
	}

	// Both ends need to be a single valid number, like the PHP range check.
	if ( ! isSingleQuantity( amountParts[0].number, settings ) || ! isSingleQuantity( amountParts[1].number, settings ) ) {
		return false;
	}

	// Ignore HTML and shortcode tags around the numbers.
	const template = `${ amountString }`.replace( /<[^>]+>/g, '' ).replace( /\[\/?[a-z0-9_-]+[^\]]*\]/gi, '' );
	const match = template.match( /^\s*%wprm0%([\s\S]*)%wprm1%\s*$/ );

	return match ? isRangeSeparator( match[1], settings ) : false;
}
