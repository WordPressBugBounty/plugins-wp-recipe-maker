/**
 * The rules behind the paste dialog (index.js): which rows the pasted text becomes, with the
 * entry line's rules (writing/quick-entry.js, writing/steps.js), and how the rows follow the
 * text when it is edited, so what was corrected in a row stays with its line.
 */
import { dropListHeader, getRowsForLines, lineKey, splitLines } from '../writing/quick-entry';
import { listLabelLength, planPastedRows } from '../writing/steps';
import { textToHtml, textToParagraphs } from '../writing/html';

const LINE_BREAK = /\r\n|\r|\n/;

/**
 * The pieces of a line when instructions are split at the end of each sentence, as the
 * import_instructions_split setting says: after ".", "!" or "?" followed by a space, so
 * "1.5 hrs" stays whole.
 *
 * @param {string} line Cleaned line.
 * @return {Array} Sentences, trimmed, without empty ones.
 */
export const splitSentences = ( line ) => `${ line }`
    .replace( /([!.?]+)\s+/g, '$1\n' )
    .split( '\n' )
    .map( ( part ) => part.trim() )
    .filter( Boolean );

// A number that counts a step inside a line, like the "2." in "Whisk. 2. Let it rest.".
const INLINE_NUMBER = /^\d{1,3}[.)]$/;

/**
 * Where a line of instructions could be split into a step per sentence: the white space
 * after ".", "!" or "?" where a new sentence starts. This is a suggestion for one line (the
 * "Split into … steps" link of the paste dialogs), so it is more careful than the setting
 * above: "1 tbsp. sugar" and "approx. 30 min" stay whole, as the next word starts with a
 * small letter or is a number. A number that counts a step, like the "2." in "Whisk. 2. Let
 * it rest.", starts a step and stays with its sentence. The line's own list label is left
 * alone.
 *
 * @param {string} raw A line as it is in the textarea.
 * @return {Array} `{ start, end }` in the line per stretch of white space to make a line break of.
 */
export const getSentenceBreaks = ( raw ) => {
    const line = `${ raw }`;
    const offset = line.length - line.trimStart().length;
    const from = offset + listLabelLength( line.slice( offset ) );
    const pattern = /[!.?]+([^\S\r\n]+)(?=\S)/g;
    const breaks = [];
    let sentence = from;
    let match;

    pattern.lastIndex = from;
    while ( ( match = pattern.exec( line ) ) ) {
        const start = match.index + match[0].length - match[1].length;
        const end = match.index + match[0].length;
        const next = line.slice( end );

        // "2." on its own is the number of the sentence after it.
        if ( INLINE_NUMBER.test( line.slice( sentence, start ).trim() ) ) {
            continue;
        }
        if ( /^\p{Ll}/u.test( next ) || ( /^\d/.test( next ) && ! /^\d{1,3}[.)]\s+\S/.test( next ) ) ) {
            continue;
        }

        breaks.push( { start, end } );
        sentence = end;
    }

    return breaks;
};

/**
 * The texts on the way to a line split at its sentences, one line break at a time, so what is
 * marked in the text can follow each of them (paste-recipe/marks.js). The last one is the
 * result.
 *
 * @param {string} text   The text of the textarea.
 * @param {number} offset Where the line starts in the text.
 * @param {Array}  breaks From getSentenceBreaks() for that line.
 * @return {Array} Texts, each with one line break more than the one before.
 */
export const splitAtBreaks = ( text, offset, breaks ) => {
    const texts = [];
    let value = `${ text }`;

    // From the last one, so the places of the ones before stay as they are.
    [ ...breaks ].reverse().forEach( ( { start, end } ) => {
        value = `${ value.slice( 0, offset + start ) }\n${ value.slice( offset + end ) }`;
        texts.push( value );
    } );

    return texts;
};

/**
 * Where a line of a field's text is in the text it was taken from: a recognized section or a
 * selection holds lines of the textarea, without the white space around them.
 *
 * @param {string} text   The text of the textarea.
 * @param {string} source The field's text.
 * @param {number} index  The line of the field's text.
 * @param {Object} within `{ start, end }` in the text where the field's text is, or null.
 * @return {Object|null} `{ start, end }` of the line in the text, without white space around it.
 */
export const locateLine = ( text, source, index, within = null ) => {
    const wanted = `${ source }`.split( LINE_BREAK ).map( ( line ) => line.trim() );
    const target = wanted[ index ];

    if ( ! target ) {
        return null;
    }

    // The same line more than once: the one in the same place among them.
    let before = wanted.slice( 0, index ).filter( ( line ) => line === target ).length;
    const from = within ? Math.max( 0, within.start ) : 0;
    const to = within ? Math.min( text.length, within.end ) : text.length;
    let offset = from;

    for ( const raw of text.slice( from, to ).split( '\n' ) ) {
        const trimmed = raw.trim();

        if ( trimmed === target && 0 === before-- ) {
            const start = offset + raw.indexOf( trimmed );
            return { start, end: start + trimmed.length };
        }
        offset += raw.length + 1;
    }

    return null;
};

/**
 * The lines of the textarea that hold something, cleaned like a pasted list (list markers,
 * HTML tags and entities go), with the index of their line in the textarea.
 *
 * @param {string} text The text of the textarea.
 * @return {Array} { text, source } per line.
 */
export const getLines = ( text ) => {
    const lines = [];

    `${ text }`.split( LINE_BREAK ).forEach( ( raw, source ) => {
        const cleaned = splitLines( raw, { pasted: true } );

        if ( cleaned.length ) {
            lines.push( { text: cleaned[0], source } );
        }
    } );

    return lines;
};

/**
 * Which lines are headings of the page or document they were pasted from. A line keeps what
 * it was while it stays in the textarea; a new line is a heading only when the paste that
 * brought it said so. Clearing the textarea forgets everything.
 *
 * @param {Array} previous { key, heading } per line, from the last time.
 * @param {Array} keys     The cleaned lines now (getLines()).
 * @param {Array} pasted   { key, heading } per cleaned line of the paste that brought the
 *                         new lines, matched in order, or null.
 * @return {Array} { key, heading } per line now.
 */
export const carryHeadings = ( previous, keys, pasted = null ) => {
    const kept = new Map( matchTexts( previous.map( ( line ) => line.key ), keys ).map( ( [ i, j ] ) => [ j, previous[ i ].heading ] ) );
    let cursor = 0;

    return keys.map( ( key, index ) => {
        if ( kept.has( index ) ) {
            return { key, heading: kept.get( index ) };
        }

        if ( pasted ) {
            for ( let i = cursor; i < pasted.length; i++ ) {
                if ( key === pasted[ i ].key ) {
                    cursor = i + 1;
                    return { key, heading: !! pasted[ i ].heading };
                }
            }
        }

        return { key, heading: false };
    } );
};

/**
 * The rows pasted text stands for, before anything is corrected.
 *
 * @param {string} text    The text of the textarea.
 * @param {Object} options
 * @param {string}   options.field          'ingredients', 'instructions' or 'equipment'.
 * @param {Array}    options.headings       Whether each line of getLines() is a heading of
 *                                          a pasted page (carryHeadings()), or null.
 * @param {bool}     options.sentences      Split instructions at the end of each sentence.
 * @param {Function} options.parseEquipment Equipment parser, editing/parse-equipment.js.
 * @return {Array} Items in order: { key, text, source, auto, fields }. `key` is what a row is
 *                 matched on (the cleaned line, or for a sentence the sentence without a list
 *                 label), `text` what the row starts with (without a list label like "Step
 *                 1:" when the lines form a list), `source` the index of the textarea line it
 *                 comes from, `auto` its group name when the rules make it a group (or false)
 *                 and `fields` the fields an equipment line is parsed into.
 */
export const getItems = ( text, { field, headings = null, sentences = false, parseEquipment = null } ) => {
    let lines = getLines( text );
    const isHeading = ( index ) => !! ( headings && headings[ index ] );

    if ( 'instructions' === field ) {
        // List labels and groups are worked out per line, before a line is split up.
        const items = [];

        planPastedRows( lines.map( ( line, index ) => ( { text: line.text, heading: isHeading( index ) } ) ) ).forEach( ( row ) => {
            const line = lines[ row.index ];

            if ( 'group' === row.type ) {
                items.push( { key: line.text, text: line.text, source: line.source, auto: row.name } );
            } else if ( ! sentences ) {
                items.push( { key: line.text, text: line.text.slice( row.strip ).trim(), source: line.source, auto: false } );
            } else {
                const label = listLabelLength( line.text );
                const prefix = row.strip ? '' : line.text.slice( 0, label );

                splitSentences( line.text.slice( label ) ).forEach( ( part, index ) => {
                    items.push( { key: part, text: 0 === index ? `${ prefix }${ part }` : part, source: line.source, auto: false } );
                } );
            }
        } );

        return items;
    }

    // A first line like "Ingredients:" goes.
    const flags = lines.map( ( line, index ) => isHeading( index ) );
    const kept = dropListHeader( lines.map( ( line ) => line.text ) );
    const dropped = lines.length - kept.length;
    lines = lines.slice( dropped );

    // The headings as pasted lines, one per line, so the entry line's rules decide.
    const pastedLines = headings ? kept.map( ( line, index ) => ( { key: lineKey( line ), heading: flags[ index + dropped ] } ) ) : null;

    return getRowsForLines( kept, { field, parseEquipment, pastedLines } ).map( ( { row }, index ) => ( {
        key: lines[ index ].text,
        text: lines[ index ].text,
        source: lines[ index ].source,
        auto: 'group' === row.type ? row.name : false,
        ...( 'equipment' === field && { fields: row } ),
    } ) );
};

/**
 * Pairs of indexes of the longest common subsequence of two lists of texts: the items that
 * stayed when text was edited, in order. Duplicate lines pair up in order too.
 *
 * @param {Array} a Texts before.
 * @param {Array} b Texts after.
 * @return {Array} [ indexInA, indexInB ] pairs.
 */
export const matchTexts = ( a, b ) => {
    const lengths = Array.from( { length: a.length + 1 }, () => new Array( b.length + 1 ).fill( 0 ) );

    for ( let i = a.length - 1; 0 <= i; i-- ) {
        for ( let j = b.length - 1; 0 <= j; j-- ) {
            lengths[ i ][ j ] = a[ i ] === b[ j ] ? lengths[ i + 1 ][ j + 1 ] + 1 : Math.max( lengths[ i + 1 ][ j ], lengths[ i ][ j + 1 ] );
        }
    }

    const pairs = [];
    let i = 0;
    let j = 0;
    while ( i < a.length && j < b.length ) {
        if ( a[ i ] === b[ j ] ) {
            pairs.push( [ i, j ] );
            i++;
            j++;
        } else if ( lengths[ i + 1 ][ j ] >= lengths[ i ][ j + 1 ] ) {
            i++;
        } else {
            j++;
        }
    }

    return pairs;
};

/**
 * A new row for an item.
 *
 * @param {Object} item  From getItems().
 * @param {string} field 'ingredients', 'instructions' or 'equipment'.
 * @param {number} id    Id of the row in the dialog.
 * @return {Object} Row.
 */
export const createRow = ( item, field, id ) => {
    let fields;

    if ( 'equipment' === field ) {
        fields = { amount: '', name: item.text, notes: '', ...item.fields };
    } else if ( 'ingredients' === field ) {
        // The line is the name until the parser answers, as in the entry line.
        fields = { amount: '', unit: '', name: item.text, notes: '' };
    } else {
        fields = { text: item.text };
    }

    return {
        id,
        key: item.key,
        text: item.text,
        source: item.source,
        auto: item.auto,
        // What the person set: null until they tick or untick, or rename the group.
        group: null,
        groupName: null,
        fields,
        // Whether a field was changed by hand; a parse result never overwrites it.
        edited: false,
        // Ingredients: 'none', 'waiting', 'done' or 'failed'.
        parse: 'ingredients' === field ? 'none' : 'done',
    };
};

/**
 * The rows after the text changed: a row whose line is still there keeps everything set in
 * it, also when lines around it were added, removed or changed. Rows of lines that changed
 * or are new start over. Only `source` and what the rules say (`auto`) follow the text.
 *
 * @param {Array}    rows   Rows now.
 * @param {Array}    items  From getItems() for the new text.
 * @param {Function} create ( item ) => new row.
 * @return {Array} Rows.
 */
export const reconcileRows = ( rows, items, create ) => {
    const pairs = matchTexts( rows.map( ( row ) => row.key ), items.map( ( item ) => item.key ) );
    const kept = new Map( pairs.map( ( [ i, j ] ) => [ j, rows[ i ] ] ) );

    return items.map( ( item, index ) => {
        const row = kept.get( index );

        if ( ! row ) {
            return create( item );
        }

        if ( row.source === item.source && row.auto === item.auto && row.text === item.text ) {
            return row;
        }

        // A step's text follows what the rules make of its line, like a "Step 1:" label that
        // goes once "Step 2:" is there, unless it was edited.
        const followsText = row.text !== item.text && ! row.edited && row.fields.hasOwnProperty( 'text' );

        return {
            ...row,
            source: item.source,
            auto: item.auto,
            text: item.text,
            ...( followsText && { fields: { ...row.fields, text: item.text } } ),
        };
    } );
};

/**
 * Whether a row is a group heading: as ticked, or as the rules say.
 *
 * @param {Object} row
 * @return {bool}
 */
export const isGroupRow = ( row ) => ( null === row.group ? false !== row.auto : row.group );

/**
 * The name of a group row.
 *
 * @param {Object} row
 * @return {string}
 */
export const getGroupName = ( row ) => {
    if ( null !== row.groupName ) {
        return row.groupName;
    }

    return false !== row.auto ? row.auto : row.text.replace( /\s*:+$/, '' );
};

/**
 * Whether a line of the textarea is only a list label, like "Step 2:" above its step.
 *
 * @param {string} raw Line of the textarea.
 * @return {bool}
 */
const isLabelOnly = ( raw ) => {
    const cleaned = splitLines( raw || '', { pasted: true } );
    const label = cleaned.length ? listLabelLength( cleaned[0] ) : 0;

    return 0 < label && '' === cleaned[0].slice( label ).trim();
};

/**
 * The text without a row's line: the line goes, or, when the line holds more rows (sentences
 * split into steps), what the other rows of the line say stays on it. A list label on its own
 * line above it goes too, and so does a line that only stops being left out without it, like
 * a first line "Ingredients:" once the last ingredient under it is gone.
 *
 * @param {string}   text     Text of the textarea.
 * @param {Array}    rows     Rows now.
 * @param {number}   id       Id of the row to remove.
 * @param {Function} itemsFor ( text ) => getItems() for a text, to find such lines.
 * @return {string} New text.
 */
export const removeRowFromText = ( text, rows, id, itemsFor = null ) => {
    const row = rows.find( ( candidate ) => id === candidate.id );

    if ( ! row ) {
        return text;
    }

    const others = rows.filter( ( candidate ) => candidate.id !== id );
    if ( ! others.length ) {
        return '';
    }

    const lines = `${ text }`.split( LINE_BREAK );
    const sameLine = others.filter( ( candidate ) => candidate.source === row.source );

    if ( sameLine.length ) {
        // The line keeps its list label, like "Step 1:".
        const cleaned = splitLines( lines[ row.source ], { pasted: true } );
        const label = cleaned.length ? cleaned[0].slice( 0, listLabelLength( cleaned[0] ) ) : '';
        lines[ row.source ] = `${ label }${ sameLine.map( ( candidate ) => candidate.key ).join( ' ' ) }`;
    } else {
        lines[ row.source ] = null;

        const above = row.source - 1;
        if ( 0 <= above && isLabelOnly( lines[ above ] ) && ! others.some( ( candidate ) => candidate.source === above ) ) {
            lines[ above ] = null;
        }
    }

    let next = lines.filter( ( line ) => null !== line ).join( '\n' );

    for ( let round = 0; itemsFor && round < 3; round++ ) {
        const items = itemsFor( next );
        const matched = new Set( matchTexts( others.map( ( candidate ) => candidate.key ), items.map( ( item ) => item.key ) ).map( ( [ , j ] ) => j ) );
        const shown = new Set( items.filter( ( item, j ) => matched.has( j ) ).map( ( item ) => item.source ) );
        const ghosts = new Set( items.filter( ( item, j ) => ! matched.has( j ) && ! shown.has( item.source ) ).map( ( item ) => item.source ) );

        if ( ! ghosts.size ) {
            break;
        }
        next = next.split( LINE_BREAK ).filter( ( line, index ) => ! ghosts.has( index ) ).join( '\n' );
    }

    return next;
};

/**
 * The rows to add to the recipe, as ingredients_flat, instructions_flat or equipment rows,
 * with their text as the editor stores it: what a row shows is what the recipe gets.
 * Instruction rows only have their type and text; the list adds a new step's defaults.
 *
 * @param {Array}  rows  Rows of the dialog.
 * @param {string} field 'ingredients', 'instructions' or 'equipment'.
 * @return {Array}
 */
export const getRecipeRows = ( rows, field ) => rows.map( ( row, index ) => {
    const escaped = ( fields ) => Object.keys( fields ).reduce( ( result, key ) => ( { ...result, [ key ]: textToHtml( fields[ key ] ) } ), {} );

    if ( 'equipment' === field ) {
        return escaped( row.fields );
    }

    if ( isGroupRow( row ) ) {
        return { uid: index, type: 'group', name: textToHtml( getGroupName( row ) ) };
    }

    if ( 'instructions' === field ) {
        return { uid: index, type: 'instruction', text: textToParagraphs( row.fields.text ) };
    }

    return { uid: index, type: 'ingredient', ...escaped( row.fields ) };
} );

/**
 * What would be added: the rows that are not group headings.
 *
 * @param {Array}  rows  Rows of the dialog.
 * @param {string} field 'ingredients', 'instructions' or 'equipment'.
 * @return {number}
 */
export const countEntries = ( rows, field ) => ( 'equipment' === field ? rows.length : rows.filter( ( row ) => ! isGroupRow( row ) ).length );

/**
 * The group headings that would be added.
 *
 * @param {Array}  rows  Rows of the dialog.
 * @param {string} field 'ingredients', 'instructions' or 'equipment'.
 * @return {number}
 */
export const countGroups = ( rows, field ) => ( 'equipment' === field ? 0 : rows.filter( isGroupRow ).length );

/**
 * Whether something was corrected by hand in the list: a field, a check, a group's name, or
 * a removed row. What was pasted or typed in the textarea is not; neither is Replace.
 *
 * @param {Array}  rows    Rows of the dialog.
 * @param {number} removed Rows removed with their remove button.
 * @return {bool}
 */
export const hasCorrections = ( rows, removed = 0 ) => 0 < removed || rows.some( ( row ) => row.edited || null !== row.group || null !== row.groupName );
