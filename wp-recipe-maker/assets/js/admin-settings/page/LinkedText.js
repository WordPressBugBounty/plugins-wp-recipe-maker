import React from 'react';

import { getTextLinks, linksFor, splitLinks } from '../model/text-links';
import { usePage } from './context';

/**
 * A registered description as text, with the words that name another chapter as a link to it
 * inside the page (the hash route, no reload).
 *
 * Only the links of this description are drawn (a setting's, or a section's).
 *
 * @param {Object} props
 * @param {string} props.text    Description.
 * @param {string} props.setting Id of the setting it describes.
 * @param {Object} props.section Built section it describes.
 */
const LinkedText = ( { text, setting, section } ) => {
    const { built } = usePage();
    const parts = splitLinks( text, linksFor( getTextLinks(), { setting, section } ), ( slug ) => !! built.chapters[ slug ] );
    return parts.map( ( part, index ) => (
        'string' === typeof part
            ? <React.Fragment key={ index }>{ part }</React.Fragment>
            : <a key={ index } href={ `#${ part.chapter }` }>{ part.text }</a>
    ) );
};

export default LinkedText;
