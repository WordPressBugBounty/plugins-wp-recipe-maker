/**
 * Inner links in registered descriptions. Descriptions are plain text from PHP, so a sentence
 * like "see the Email Collection settings" cannot carry a link itself: the words are found in the
 * text and drawn as a link to that chapter. Each link belongs to one known description (a
 * setting's, or the section's that holds a setting), so the same words elsewhere stay text. When
 * a translation words them differently, the text stays as it is (no link, nothing wrong).
 */
import { __wprm } from 'Shared/Translations';

/**
 * Words in descriptions that name another chapter, with the description they belong to: the
 * setting's (setting), or the section's that holds that setting (section).
 *
 * @return {Array} [ { words, chapter, setting } | { words, chapter, section } ]
 */
export const getTextLinks = () => [
    // Print Version › Printing (the section's description).
    { words: __wprm( 'Email Collection settings' ), chapter: 'email-collection', section: 'print_access' },
    // Adjustable Servings › Use Fractions.
    { words: __wprm( 'Unit Conversion settings' ), chapter: 'unit-conversion', setting: 'fractions_enabled' },
];

/**
 * The links that belong to a description.
 *
 * @param {Array}  links  From getTextLinks().
 * @param {Object} source { setting: id } for a setting's description, { section } for a section's.
 * @return {Array} The links of that description.
 */
export const linksFor = ( links, source = {} ) => links.filter( ( link ) => {
    if ( link.setting ) {
        return link.setting === source.setting;
    }
    if ( link.section ) {
        const rows = source.section && Array.isArray( source.section.rows ) ? source.section.rows : [];
        return rows.some( ( row ) => row && row.id === link.section );
    }
    return false;
} );

/**
 * A text split into plain parts and links: the first place each link's words occur.
 *
 * @param {string}   text      Description.
 * @param {Array}    links     From getTextLinks().
 * @param {Function} available chapter slug => whether the page has that chapter.
 * @return {Array} [ string | { text, chapter } ]
 */
export const splitLinks = ( text, links, available = () => true ) => {
    let parts = text ? [ String( text ) ] : [];
    links.forEach( ( link ) => {
        if ( ! link.words || ! available( link.chapter ) ) {
            return;
        }
        let done = false;
        parts = parts.flatMap( ( part ) => {
            if ( done || 'string' !== typeof part ) {
                return [ part ];
            }
            const at = part.indexOf( link.words );
            if ( -1 === at ) {
                return [ part ];
            }
            done = true;
            return [ part.slice( 0, at ), { text: link.words, chapter: link.chapter }, part.slice( at + link.words.length ) ].filter( ( piece ) => '' !== piece );
        } );
    } );
    return parts;
};
