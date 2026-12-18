/**
 * The rules behind "Paste your recipe" (PasteRecipeDialog.js, docs/plans/archive/20.0.0-recipe-modal.md,
 * section 4.5): which parts of a pasted recipe go into which field, without AI.
 *
 * Pure functions: the translated names and the time parser are passed in. Turning the lines of
 * a list into rows is left to the paste dialog's rules (paste-list/lines.js).
 *
 * The rules:
 * - A section starts at a heading on a line of its own: Ingredients; Instructions, Directions,
 *   Method, Preparation or Steps; Notes or Tips; Equipment or Tools (see HEADINGS), in any case,
 *   with or without a trailing colon, a Markdown "#" or bold around it, plus the translated
 *   names the caller passes. Everything up to the next heading belongs to that section; a
 *   section that comes back adds to it.
 * - Only when at least one heading is found: the first line before it is the name, and the
 *   other lines before it are the summary. Without any heading nothing is guessed for these
 *   or for the lists: the text could be anything, like a list of ingredients on its own.
 * - Times and servings are read from lines of times and servings: "Prep time: 15 min", "Cook
 *   time", "Total time", "Serves 4", "Servings: 4 people", "Yield: 12 cookies", "Makes 2
 *   loaves", also several on one line split by "|", "•", "·", " / " or ", ". The short labels
 *   "Prep", "Cook" and "Total" need a colon, or a time with its unit right after them: "Prep 15
 *   min · Cook 15 min · Makes 2 pizzas". They are read before the first heading and in the
 *   ingredients and equipment, never in the steps or notes, where "Cook 10 minutes" is a step.
 * - Such a line is one when at least one part of it is a time or servings that can be read, or
 *   a label with a colon ("Prep time: overnight"). Every other part of the line, and every part
 *   that is not used (a second "Prep time", a second servings, a time of 0, a range like "4-6"
 *   after a colon, a unit that is not known), is "not sure" with its own wording.
 * - A side note in a list ("Tip: …", "Note: …", "Storage: …", see SIDE_NOTE), up to the next
 *   empty line, is not guessed into the list: it is "not sure" (unsure), and the person decides
 *   whether it goes in the notes or is left out. Nothing is dropped without asking.
 * - Without any heading but with a line of times or servings, something is used, so every other
 *   line is placed or asked about: the first line, when it comes before the times and reads like
 *   a name (no amount or bullet in front, not too long), is the name, and the other lines before
 *   the times are the summary. Every other line is "not sure" (kind 'line'), a paragraph at a
 *   time. findUnplaced() does the same for text chosen by hand in the paste window.
 */

const LINE_BREAK = /\r\n|\r|\n/;

// The fields a heading starts, in the order they are checked.
export const SECTION_FIELDS = [ 'ingredients', 'instructions', 'equipment', 'notes' ];

// Section names in English, next to the translated names the caller adds. The other languages
// are the list headers the entry line already knows (writing/quick-entry.js).
export const HEADINGS = {
    ingredients: [ 'ingredients', 'ingredient list', 'ingredients list', 'what you need', 'what you\'ll need', 'you will need', 'you\'ll need', 'ingrediënten', 'ingrédients', 'zutaten', 'ingredientes', 'ingredienti' ],
    instructions: [ 'instructions', 'directions', 'method', 'preparation', 'steps', 'how to make it' ],
    equipment: [ 'equipment', 'tools', 'kitchen tools', 'equipment needed', 'matériel', 'ausrüstung', 'equipamiento', 'attrezzatura' ],
    notes: [ 'notes', 'note', 'tips', 'recipe notes', 'notes and tips', 'tips and notes', 'notes & tips', 'tips & notes', 'cook\'s notes' ],
};

// A line in a list that starts a side note rather than an item or a step.
export const SIDE_NOTE = /^(?:[*_]{1,2})?(tips?|notes?|hint|variations?|storage|to store|make ahead|serving suggestions?|substitutions?|cook'?s note)(?:[*_]{1,2})?\s*[:\-–—]\s*\S/i;

// Labels of times and servings. `colon`: only followed by a colon.
export const META_LABELS = {
    prep_time: [ 'preparation time', 'prep time', { label: 'prep', colon: true } ],
    cook_time: [ 'cooking time', 'cook time', 'baking time', 'bake time', { label: 'cook', colon: true } ],
    total_time: [ 'total time', 'ready in', { label: 'total', colon: true } ],
    servings: [ 'servings', 'serves', 'yields', 'yield', 'makes' ],
};

/**
 * A line as it is compared with the section names: without Markdown "#" or bold, a trailing
 * colon, curly apostrophes and extra spaces, in lower case.
 *
 * @param {string} line
 * @return {string}
 */
export const headingKey = ( line ) => `${ line }`
    .trim()
    .replace( /^#{1,6}\s*/, '' )
    .replace( /^(\*\*|__)(.*)\1$/, '$2' )
    .replace( /^(\*\*|__)(.*)\1(\s*:+)$/, '$2' )
    .replace( /\s*:+$/, '' )
    .replace( /[’‘]/g, '\'' )
    .replace( /\s+/g, ' ' )
    .trim()
    .toLowerCase();

/**
 * The section names per field, the translated names added.
 *
 * @param {Object} extra { ingredients: [], ... } translated names.
 * @return {Object} field => Set of keys.
 */
const getHeadingSets = ( extra = {} ) => SECTION_FIELDS.reduce( ( sets, field ) => ( {
    ...sets,
    [ field ]: new Set( [ ...HEADINGS[ field ], ...( extra[ field ] || [] ) ].map( headingKey ).filter( Boolean ) ),
} ), {} );

/**
 * The field a line is the heading of.
 *
 * @param {string} line
 * @param {Object} sets From getHeadingSets().
 * @return {string|false}
 */
const getHeadingField = ( line, sets ) => {
    const key = headingKey( line );

    if ( ! key ) {
        return false;
    }

    return SECTION_FIELDS.find( ( field ) => sets[ field ].has( key ) ) || false;
};

/**
 * The labels of times and servings, longest first, the translated ones added.
 *
 * @param {Object} extra { prep_time: [], ... } translated labels.
 * @return {Array} { key, label, colon }.
 */
const getMetaLabels = ( extra = {} ) => {
    const labels = [];

    Object.keys( META_LABELS ).forEach( ( key ) => {
        [ ...META_LABELS[ key ], ...( extra[ key ] || [] ) ].forEach( ( entry ) => {
            const label = `${ 'string' === typeof entry ? entry : entry.label }`.toLowerCase().trim();

            if ( label ) {
                labels.push( { key, label, colon: 'object' === typeof entry && !! entry.colon } );
            }
        } );
    } );

    return labels.sort( ( a, b ) => b.label.length - a.label.length );
};

/**
 * Read one part of a line as a time or servings.
 *
 * @param {string}   part      Like "Prep time: 15 min" or "Serves 4".
 * @param {Array}    labels    From getMetaLabels().
 * @param {Function} parseTime ( text ) => minutes or null.
 * @return {Object|null} { key, value, colon } with value minutes, { servings, unit }, or null for
 *                       a label with a colon whose value cannot be read. Null when the part
 *                       does not start with a label.
 */
const readMetaPart = ( part, labels, parseTime ) => {
    const lower = part.toLowerCase().replace( /[’‘]/g, '\'' );

    for ( const { key, label, colon } of labels ) {
        if ( ! lower.startsWith( label ) ) {
            continue;
        }

        const rest = part.slice( label.length );
        const separator = rest.match( /^\s*[:：]\s*|^\s+[-–—]\s+|^\s+/ );
        if ( ! separator ) {
            continue;
        }
        const hasColon = /[:：]/.test( separator[0] );

        const value = rest.slice( separator[0].length ).trim().replace( /\.$/, '' );
        let read = null;

        if ( ! value ) {
            read = null;
        } else if ( 'servings' === key ) {
            const match = value.match( /^(\d+(?:[.,]\d+)?)(?:\s+(.*))?$/ );
            const unit = match && match[2] ? match[2].trim() : '';

            // A range like "4 to 6", "4 - 6" or "4 — 6" is not one number.
            if ( match && ! /^(?:[-–—]|to\b|or\b)/i.test( unit ) ) {
                read = { servings: match[1].replace( ',', '.' ), unit };
            }
        } else {
            const minutes = parseTime( value );
            read = null === minutes || undefined === minutes ? null : minutes;

            // A short label without a colon only counts with a time and its unit right after it:
            // "Prep 15 min", not "Cook 15" or "Cook the onions".
            if ( colon && ! hasColon && ( null === read || /^\d+(?:[.,]\d+)?$/.test( value ) ) ) {
                continue;
            }
        }

        if ( null === read && ! hasColon ) {
            // "Makes a great lunch": not a label after all.
            continue;
        }

        return { key, value: read, colon: hasColon, empty: ! value };
    }

    return null;
};

// What splits the parts of a line of times and servings: "|", "•", "·", " / ", or ", " before
// a word (not "1 hr, 15 min").
const META_SEPARATOR = /\s*[|•·]\s*|\s*,\s+(?=[^\d\s])|\s+\/\s+/g;

/**
 * Read a line of times and servings, part by part.
 *
 * @param {string}   line
 * @param {Array}    labels    From getMetaLabels().
 * @param {Function} parseTime ( text ) => minutes or null.
 * @return {Array|null} Per part { key, value, text, start, end }: key null for a part that is not
 *                      a time or servings, value null for one whose value cannot be read; start
 *                      and end in the line. Null when the line is not one of times and servings:
 *                      no part has a value that can be read, or a label with a colon.
 */
export const readMetaLine = ( line, labels, parseTime ) => {
    const source = `${ line }`;
    const bullet = source.match( /^\s*[-*•]\s+/ );
    const from = bullet ? bullet[0].length : 0;

    // The parts with where they are in the line.
    const pieces = [];
    let cursor = from;
    const body = source.slice( from );
    const separator = new RegExp( META_SEPARATOR.source, 'g' );
    let match;
    while ( null !== ( match = separator.exec( body ) ) ) {
        if ( ! match[0].length ) {
            separator.lastIndex++;
            continue;
        }
        pieces.push( { start: cursor, end: from + match.index } );
        cursor = from + match.index + match[0].length;
    }
    pieces.push( { start: cursor, end: source.length } );

    const found = [];
    const add = ( meta, start, end ) => {
        const raw = source.slice( start, end );
        const text = raw.trim();
        if ( text ) {
            const at = start + raw.indexOf( text );
            found.push( { key: meta ? meta.key : null, value: meta ? meta.value : null, colon: !! ( meta && meta.colon ), empty: false, text, start: at, end: at + text.length } );
        }
    };

    pieces.forEach( ( { start, end } ) => {
        // A tab is between two parts, or between a label and its value, as copied from a table.
        const cells = [];
        const cellPattern = /[^\t]+/g;
        const piece = source.slice( start, end );
        let cell;
        while ( null !== ( cell = cellPattern.exec( piece ) ) ) {
            if ( cell[0].trim() ) {
                cells.push( { text: cell[0].trim(), start: start + cell.index, end: start + cell.index + cell[0].length } );
            }
        }

        for ( let index = 0; index < cells.length; index++ ) {
            let meta = readMetaPart( cells[ index ].text, labels, parseTime );
            let last = index;

            // A label alone in its cell takes the next cell as its value.
            if ( ( ! meta || meta.empty ) && index + 1 < cells.length ) {
                const joined = readMetaPart( `${ cells[ index ].text } ${ cells[ index + 1 ].text }`, labels, parseTime );
                if ( joined && ( null !== joined.value || meta ) ) {
                    meta = joined;
                    last = index + 1;
                }
            }
            add( meta, cells[ index ].start, cells[ last ].end );
            index = last;
        }
    } );

    const isLine = found.some( ( part ) => part.key && ( null !== part.value || part.colon ) );
    return isLine ? found.map( ( { colon, empty, ...part } ) => part ) : null;
};

/**
 * A name or summary line without Markdown around it.
 *
 * @param {string} line
 * @return {string}
 */
const cleanTextLine = ( line ) => `${ line }`.trim().replace( /^#{1,6}\s+/, '' ).replace( /^(\*\*|__)(.+)\1$/, '$2' ).trim();

/**
 * Whether a line without headings around it can be taken for a recipe's name: not an amount, a
 * bullet or a step number in front, and short.
 *
 * @param {string} line Cleaned with cleanTextLine().
 * @return {boolean}
 */
const looksLikeName = ( line ) => !! line
    && line.length <= 100
    && /\p{L}/u.test( line )
    && ! /^[\d½¼¾⅓⅔⅛⅜⅝⅞\-*•–—(\[]/.test( line );

/**
 * The lines of a text that are not covered by any of the ranges, a paragraph (lines up to an
 * empty line) at a time, as "not sure" items of kind 'line'.
 *
 * @param {string} text
 * @param {Array}  ranges { start, end } that are placed or decided.
 * @return {Array} { text, start, end, kind: 'line' }, in the order of the text, without keys.
 */
export const findUnplaced = ( text, ranges = [] ) => {
    const source = `${ text || '' }`;
    const lines = source.split( LINE_BREAK );
    const breaks = source.match( /\r\n|\r|\n/g ) || [];
    const items = [];
    let paragraph = null;
    let offset = 0;

    lines.forEach( ( raw, index ) => {
        const line = raw.trim();
        const start = offset + raw.indexOf( line );
        const end = start + line.length;
        offset += raw.length + ( breaks[ index ] ? breaks[ index ].length : 0 );

        // A line that is placed in part counts as placed: what is around it in the line is
        // the same text.
        const placed = ! line || ranges.some( ( range ) => range.start < end && range.end > start );
        if ( placed ) {
            paragraph = null;
            return;
        }

        if ( paragraph ) {
            paragraph.text += `\n${ line }`;
            paragraph.end = end;
        } else {
            paragraph = { text: line, start, end, kind: 'line' };
            items.push( paragraph );
        }
    } );

    return items;
};

/**
 * Lines joined, without empty lines at the start and end.
 *
 * @param {Array} lines
 * @return {string}
 */
const trimBlankLines = ( lines ) => {
    let start = 0;
    let end = lines.length;

    while ( start < end && ! lines[ start ].trim() ) {
        start++;
    }
    while ( end > start && ! lines[ end - 1 ].trim() ) {
        end--;
    }

    return lines.slice( start, end ).join( '\n' );
};

/**
 * What a pasted recipe holds, field by field.
 *
 * @param {string} text    The pasted text.
 * @param {Object} options
 * @param {Object}   options.headings  Translated section names: { ingredients: [], ... }.
 * @param {Object}   options.labels    Translated time and servings labels: { prep_time: [], ... }.
 * @param {Function} options.parseTime ( text ) => minutes or null (editing/time-text.js).
 * @return {Object} {
 *     found:    whether any section heading was found,
 *     name:     string or null,
 *     summary:  string or null, its lines joined by "\n",
 *     sections: { ingredients, instructions, equipment, notes }: the lines under their
 *               headings joined by "\n", or null when not found,
 *     times:    { prep_time, cook_time, total_time } in minutes, only those found and above 0,
 *     servings: { servings, unit } or null,
 *     marks:    where each field's text is: { field, start, end } per line that was used, in
 *               the order of the text, with 'times' for the times and servings used (per part
 *               of a line) and 'unsure' for what is not sure. A section's heading counts as its
 *               field.
 *     unsure:   what the person decides about: the side notes in the lists and the parts of
 *               lines of times and servings that are not used, { text, start, end, kind:
 *               'note' | 'times', key }, in the order of the text. `key` is stable while the
 *               text changes elsewhere: the kind, the text and which time the same text comes
 *               back, so the same text in two places has two choices.
 * }
 */
export const recognizeRecipe = ( text, { headings = {}, labels = {}, parseTime = () => null } = {} ) => {
    const sets = getHeadingSets( headings );
    const metaLabels = getMetaLabels( labels );
    const source = `${ text || '' }`;
    const lines = source.split( LINE_BREAK );

    // Where each line starts in the text, for the marks.
    const breaks = source.match( /\r\n|\r|\n/g ) || [];
    const starts = [];
    lines.reduce( ( offset, line, index ) => {
        starts.push( offset );
        return offset + line.length + ( breaks[ index ] ? breaks[ index ].length : 0 );
    }, 0 );
    const marks = [];
    const mark = ( field, index ) => {
        const trimmed = lines[ index ].trim();
        if ( trimmed ) {
            const start = starts[ index ] + lines[ index ].indexOf( trimmed );
            marks.push( { field, start, end: start + trimmed.length } );
        }
    };

    const sections = { ingredients: null, instructions: null, equipment: null, notes: null };
    const collected = { ingredients: [], instructions: [], equipment: [], notes: [] };
    const preamble = [];
    const preambleIndexes = [];
    const times = {};
    let servings = null;
    let current = null;
    let found = false;
    // The first line of times and servings, and whether that was before any heading.
    let firstMeta = -1;
    // The side notes, and the one whose paragraph is still going on.
    const unsure = [];
    let note = null;

    lines.forEach( ( raw, index ) => {
        const line = raw.trim();
        const heading = line ? getHeadingField( line, sets ) : false;

        if ( ! line || heading ) {
            note = null;
        }

        if ( heading ) {
            found = true;
            current = heading;
            // A heading without lines under it still counts as found.
            if ( null === sections[ heading ] ) {
                sections[ heading ] = '';
            }
            mark( heading, index );
            return;
        }

        if ( line && 'instructions' !== current && 'notes' !== current ) {
            const meta = readMetaLine( raw, metaLabels, parseTime );

            if ( meta ) {
                note = null;
                if ( -1 === firstMeta ) {
                    firstMeta = index;
                }
                meta.forEach( ( part ) => {
                    const start = starts[ index ] + part.start;
                    const end = starts[ index ] + part.end;
                    let used = false;

                    if ( 'servings' === part.key && null !== part.value && ! servings ) {
                        servings = part.value;
                        used = true;
                    } else if ( part.key && 'servings' !== part.key && 0 < part.value && ! times.hasOwnProperty( part.key ) ) {
                        // "0 min" is no time to fill in: it would take the place of a time
                        // the recipe has without anything to show for it.
                        times[ part.key ] = part.value;
                        used = true;
                    }

                    if ( used ) {
                        marks.push( { field: 'times', start, end } );
                    } else {
                        // A second time, a time of 0, a value that cannot be read, or a part
                        // that is no time at all: the person decides, with its own wording.
                        unsure.push( { text: part.text, start, end, kind: 'times' } );
                        marks.push( { field: 'unsure', start, end } );
                    }
                } );
                return;
            }
        }

        // A side note in a list, and the lines of its paragraph after it.
        if ( line && current && 'notes' !== current && ( note || SIDE_NOTE.test( line ) ) ) {
            const start = starts[ index ] + raw.indexOf( line );
            if ( note ) {
                note.text += `\n${ line }`;
                note.end = start + line.length;
            } else {
                note = { text: line, start, end: start + line.length, kind: 'note' };
                unsure.push( note );
            }
            mark( 'unsure', index );
            return;
        }

        if ( current ) {
            collected[ current ].push( raw );
            mark( current, index );
        } else {
            preamble.push( raw );
            preambleIndexes.push( index );
        }
    } );

    SECTION_FIELDS.forEach( ( field ) => {
        if ( null !== sections[ field ] ) {
            sections[ field ] = trimBlankLines( collected[ field ] );
        }
    } );

    let name = null;
    let summary = null;

    if ( found ) {
        const filled = preamble.map( cleanTextLine ).filter( Boolean );

        if ( filled.length ) {
            name = filled[0];
        }
        if ( 1 < filled.length ) {
            summary = filled.slice( 1 ).join( '\n' );
        }

        preambleIndexes.filter( ( index ) => cleanTextLine( lines[ index ] ) ).forEach( ( index, position ) => mark( position ? 'summary' : 'name', index ) );
    } else if ( -1 !== firstMeta ) {
        // No headings, but times or servings are used: the other lines are placed or asked
        // about, never left behind without a word.
        const before = preambleIndexes.filter( ( index ) => index < firstMeta && cleanTextLine( lines[ index ] ) );
        const placed = [];

        if ( before.length && looksLikeName( cleanTextLine( lines[ before[0] ] ) ) ) {
            name = cleanTextLine( lines[ before[0] ] );
            mark( 'name', before[0] );
            placed.push( before[0] );

            if ( 1 < before.length ) {
                summary = before.slice( 1 ).map( ( index ) => cleanTextLine( lines[ index ] ) ).join( '\n' );
                before.slice( 1 ).forEach( ( index ) => {
                    mark( 'summary', index );
                    placed.push( index );
                } );
            }
        }

        // Everything that is not placed, a paragraph at a time; the lines of times are placed.
        const covered = lines.map( ( line, index ) => ( preambleIndexes.includes( index ) && ! placed.includes( index ) ? null : { start: starts[ index ], end: starts[ index ] + line.length + 1 } ) ).filter( Boolean );
        findUnplaced( source, covered ).forEach( ( item ) => {
            unsure.push( item );
            marks.push( { field: 'unsure', start: item.start, end: item.end } );
        } );
    }

    marks.sort( ( a, b ) => a.start - b.start );

    // Stable keys for the choices: the same text a second time is its own row.
    unsure.sort( ( a, b ) => a.start - b.start );
    const seen = {};
    unsure.forEach( ( item ) => {
        const base = `${ item.kind }:${ item.text }`;
        seen[ base ] = ( seen[ base ] || 0 ) + 1;
        item.key = `${ base }#${ seen[ base ] }`;
    } );

    return { found, name, summary, sections, times, servings, marks, unsure };
};
