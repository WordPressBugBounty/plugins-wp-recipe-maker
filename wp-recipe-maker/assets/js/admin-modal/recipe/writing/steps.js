/**
 * Rules behind the write flow in Instructions (docs/plans/archive/20.0.0-recipe-modal.md, section
 * 10.3): steps keep their own editors but behave like one document.
 */

import { textToHtml } from './html';

/**
 * Whether a step holds anything besides its text: a name, media or associations. Such a
 * step is never removed by Backspace, and never reused as "the next empty step".
 *
 * @param {Object} row Instruction or tip row.
 * @return {bool}
 */
export const hasStepExtras = ( row ) => {
    if ( ! row ) {
        return false;
    }

    const video = row.video || {};
    const hasVideo = !! ( video.embed || video.id || ( video.type && 'none' !== video.type ) );

    return !! (
        ( row.name && '' !== `${ row.name }`.trim() )
        || ( row.image && 0 < parseInt( row.image, 10 ) )
        || row.image_url
        || hasVideo
        || ( Array.isArray( row.ingredients ) && row.ingredients.length )
        || ( Array.isArray( row.equipment ) && row.equipment.length )
    );
};

/**
 * Whether a row is a step or tip with an editor: groups only have a name.
 *
 * @param {Object} row Instructions row.
 * @return {bool}
 */
export const isTextRow = ( row ) => !! row && 'group' !== row.type;


/**
 * Split a step's HTML into its paragraphs, for "Split into steps".
 *
 * @param {string}   html  Step text.
 * @param {Function} parse Parses HTML into a document; DOMParser by default.
 * @return {Array} HTML per paragraph, without empty ones.
 */
export const splitParagraphs = ( html, parse = ( value ) => new DOMParser().parseFromString( value, 'text/html' ) ) => {
    const body = parse( `${ html || '' }` ).body;
    const parts = [];
    let loose = '';

    const flushLoose = () => {
        if ( '' !== loose.trim() ) {
            parts.push( `<p>${ loose.trim() }</p>` );
        }
        loose = '';
    };

    Array.from( body.childNodes ).forEach( ( node ) => {
        // Text and inline elements outside a paragraph belong together.
        if ( 3 === node.nodeType || ( 1 === node.nodeType && ! [ 'P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'BLOCKQUOTE' ].includes( node.nodeName ) ) ) {
            loose += 3 === node.nodeType ? textToHtml( node.textContent ) : node.outerHTML;
            return;
        }

        flushLoose();
        if ( 1 === node.nodeType && '' !== node.textContent.trim() ) {
            parts.push( node.outerHTML );
        }
    } );
    flushLoose();

    return parts;
};

// "Step" in the languages recipes are most often pasted in.
const STEP_WORDS = 'step|stap|stage|étape|etape|schritt|paso|passo|passaggio|etapa|krok|steg|trin';

/**
 * A list label at the start of a pasted line: "1.", "2)", "3:", "Step 4", "Step 5:", "•", "-".
 * The space after it is part of the label. "2-3 minutes" and "10 minutes" have none.
 */
const LIST_LABEL = new RegExp( `^\\s*(?:(?:${ STEP_WORDS })\\s*\\d{1,3}\\s*[.):\\-–—]?|\\d{1,3}\\s*[.):\\-–—]|[•·▪◦‣*\\-–—])(?:\\s+|$)`, 'i' );

/**
 * Length of the list label a line starts with, 0 for none.
 *
 * @param {string} text Plain text of a line.
 * @return {number}
 */
export const listLabelLength = ( text ) => {
    const match = `${ text }`.match( LIST_LABEL );
    return match ? match[0].length : 0;
};

/**
 * Which pasted paragraphs become steps, and how much list label to remove from each. When
 * every paragraph starts with a label like "1." or "Step 2:", or follows a label on its own
 * line, the paragraphs are a numbered or bulleted list: labels on their own line go and
 * labels before text are removed, since steps are numbered already. Otherwise every paragraph
 * becomes a step as it is.
 *
 * @param {Array} texts Plain text per paragraph, without empty ones.
 * @return {Array} { index, strip } per step to create.
 */
export const listSteps = ( texts ) => {
    const lines = texts.map( ( text, index ) => {
        const strip = listLabelLength( text );
        return { index, strip, labelOnly: 0 < strip && '' === `${ text }`.slice( strip ).trim() };
    } );

    const isList = 2 <= lines.length
        && lines.some( ( line ) => ! line.labelOnly )
        && lines.every( ( line, i ) => line.labelOnly || 0 < line.strip || ( 0 < i && lines[ i - 1 ].labelOnly ) );

    if ( ! isList ) {
        return lines.map( ( { index } ) => ( { index, strip: 0 } ) );
    }

    return lines.filter( ( line ) => ! line.labelOnly ).map( ( { index, strip } ) => ( { index, strip } ) );
};

// A first line that heads the whole pasted list, like "Instructions:", not a group in it.
const LIST_HEADER = /^(?:instructions|directions|method|preparation|steps|how to make it|instructies|bereiding|bereidingswijze|werkwijze|préparation|zubereitung|anleitung|preparación|instrucciones|elaboración|preparazione|procedimento|modo de preparo|modo de preparação)$/i;

// Longer lines ending in a colon are sentences leading into the next line, not group names.
const MAX_GROUP_NAME = 60;

/**
 * The group name a line stands for: a short line ending in a colon, like "For the sauce:",
 * the same rule as the entry line in Ingredients, or a heading pasted from a web page. A
 * list label like "Step 2:" is not a group.
 *
 * @param {string} text    Plain text of the line.
 * @param {bool}   heading Whether the line is a heading.
 * @return {string|false} Group name without the colon, or false.
 */
export const getGroupLineName = ( text, heading = false ) => {
    const line = `${ text }`.replace( /\s+/g, ' ' ).trim();
    const label = listLabelLength( line );

    if ( '' === line || ( 0 < label && '' === line.slice( label ).trim() ) ) {
        return false;
    }

    let name = false;
    if ( heading ) {
        name = line.replace( /\s*:+$/, '' );
    } else {
        const match = line.match( /^(.*[^:\s])\s*:+$/ );
        name = match ? match[1].trim() : false;
    }

    // "Then mix. Add the following:" is a sentence.
    if ( ! name || MAX_GROUP_NAME < name.length || /[.!?]\s/.test( name ) ) {
        return false;
    }

    return name;
};

/**
 * The rows pasted paragraphs become, each with the index of the paragraph it comes from. A
 * first line like "Instructions:" goes. Group lines (see getGroupLineName()) become groups
 * when a step follows them. The rest become steps, without list labels when they form a
 * numbered or bulleted list (see listSteps()). planSplit() is the same without the groups'
 * index; the paste dialog (recipe/paste-list) needs it to keep rows with their lines.
 *
 * @param {Array} blocks { text, heading } per paragraph, without empty ones.
 * @return {Array} { type: 'group', name, index } or { type: 'step', index, strip } per row.
 */
export const planPastedRows = ( blocks ) => {
    let items = blocks.map( ( block, index ) => ( {
        index,
        text: `${ block.text }`,
        group: getGroupLineName( block.text, !! block.heading ),
    } ) );

    if ( 1 < items.length && LIST_HEADER.test( items[0].text.trim().replace( /\s*:+$/, '' ) ) ) {
        items = items.slice( 1 );
    }

    // A group needs a step after it.
    items.forEach( ( item, i ) => {
        const next = items[ i + 1 ];
        if ( false !== item.group && ( ! next || false !== next.group ) ) {
            item.group = false;
        }
    } );

    const stepItems = items.filter( ( item ) => false === item.group );
    const strips = new Map( listSteps( stepItems.map( ( item ) => item.text ) ).map( ( { index, strip } ) => [ stepItems[ index ].index, strip ] ) );

    const rows = [];
    items.forEach( ( item ) => {
        if ( false !== item.group ) {
            rows.push( { type: 'group', name: item.group, index: item.index } );
        } else if ( strips.has( item.index ) ) {
            rows.push( { type: 'step', index: item.index, strip: strips.get( item.index ) } );
        }
    } );

    // Labels on their own line are gone: a group can have lost its steps.
    return rows.filter( ( row, i ) => 'step' === row.type || ( rows[ i + 1 ] && 'step' === rows[ i + 1 ].type ) );
};

/**
 * What "Split into steps" makes of pasted paragraphs: groups and steps, in order, as
 * planPastedRows() plans them.
 *
 * @param {Array} blocks { text, heading } per paragraph, without empty ones.
 * @return {Array} { type: 'group', name } or { type: 'step', index, strip } per row.
 */
export const planSplit = ( blocks ) => planPastedRows( blocks ).map( ( row ) => ( 'group' === row.type ? { type: 'group', name: row.name } : row ) );

/**
 * Whether a split plan is worth offering: it makes more than the one step there is now.
 *
 * @param {Array} plan From planSplit().
 * @return {Object|false} { steps, groups } or false.
 */
export const splitOfferFor = ( plan ) => {
    const steps = plan.filter( ( row ) => 'step' === row.type ).length;
    const groups = plan.length - steps;

    return 2 <= plan.length && 1 <= steps ? { steps, groups } : false;
};

/**
 * Remove the first characters of an element's text, across inline elements, and drop inline
 * elements that end up empty, like the <strong> around "Step 1:".
 *
 * @param {Element} element Block element.
 * @param {number}  length  Characters to remove.
 */
const removeLeadingText = ( element, length ) => {
    const doc = element.ownerDocument;
    const walker = doc.createTreeWalker( element, 4 ); // NodeFilter.SHOW_TEXT
    let remaining = length;
    let node = walker.nextNode();

    while ( node && 0 < remaining ) {
        const take = Math.min( node.textContent.length, remaining );
        node.textContent = node.textContent.slice( take );
        remaining -= take;
        node = walker.nextNode();
    }

    Array.from( element.querySelectorAll( 'strong, b, em, i, u, span' ) ).reverse().forEach( ( inline ) => {
        if ( '' === inline.textContent && ! inline.querySelector( '*' ) ) {
            inline.remove();
        }
    } );
};

/**
 * A step's HTML split into the rows "Split into steps" creates: groups and steps, as
 * planSplit() plans them, with list labels removed.
 *
 * @param {string}   html  Step text.
 * @param {Function} parse Parses HTML into a document; DOMParser by default.
 * @return {Array} { type: 'group', name } or { type: 'step', text } per row; names are plain text.
 */
export const splitIntoSteps = ( html, parse = ( value ) => new DOMParser().parseFromString( value, 'text/html' ) ) => {
    const parts = splitParagraphs( html, parse );
    const elements = parts.map( ( part ) => parse( part ).body.firstElementChild );
    const blocks = elements.map( ( element ) => ( {
        text: element ? element.textContent : '',
        heading: !! element && /^H[1-6]$/.test( element.nodeName ),
    } ) );

    return planSplit( blocks ).map( ( row ) => {
        if ( 'group' === row.type ) {
            return row;
        }

        const element = elements[ row.index ];
        if ( ! row.strip || ! element ) {
            return { type: 'step', text: parts[ row.index ] };
        }

        removeLeadingText( element, row.strip );
        return { type: 'step', text: element.outerHTML };
    } );
};

/**
 * The group name a step stands for while typing: a step that only holds a short line
 * ending in a colon, like "For the sauce:".
 *
 * @param {string}   html  Step text.
 * @param {Function} parse Parses HTML into a document; DOMParser by default.
 * @return {string|false} Group name, or false.
 */
export const getTypedGroupName = ( html, parse = ( value ) => new DOMParser().parseFromString( value, 'text/html' ) ) => {
    // Most steps don't end in a colon: no parsing for them, with hundreds of steps.
    if ( ! /:(?:\s|&nbsp;)*(?:<\/p>)?\s*$/.test( `${ html || '' }` ) ) {
        return false;
    }

    const parts = splitParagraphs( html, parse );
    if ( 1 !== parts.length ) {
        return false;
    }

    const element = parse( parts[0] ).body.firstElementChild;
    return element ? getGroupLineName( element.textContent ) : false;
};

/**
 * Text for a group name, from plain text.
 *
 * @param {string} text
 * @return {string}
 */
export const groupNameHtml = ( text ) => textToHtml( text );

/**
 * The group name a step becomes through "Convert to group" in its menu: its name and all of
 * its text on one line, so nothing typed is lost. Formatting goes, as group names have none.
 *
 * @param {string}   name  Step name, HTML.
 * @param {string}   html  Step text.
 * @param {Function} parse Parses HTML into a document; DOMParser by default.
 * @return {string} Group name, HTML.
 */
export const stepToGroupName = ( name, html, parse = ( value ) => new DOMParser().parseFromString( value, 'text/html' ) ) => {
    const text = [ name, ...splitParagraphs( html, parse ) ]
        // List items and line breaks are words apart, not run together.
        .map( ( part ) => parse( `${ part || '' }`.replace( /<\/(?:li|p|div|h[1-6])>|<br\s*\/?>/gi, '$& ' ) ).body.textContent.replace( /\s+/g, ' ' ).trim() )
        .filter( Boolean )
        .join( ' ' );

    return groupNameHtml( text );
};
