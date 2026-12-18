import React from 'react';

import { __wprm } from 'Shared/Translations';
import Tooltip from 'Shared/Tooltip';

// Reserve room for the largest possible fraction with this total, including on the first lookup.
export const lookupCount = ( count, total, known ) => total ? (
    <span className="wprm-recipe-editor-lookup-count" data-count-size={ `${ total }/${ total }` }>
        { known ? <span>{ `${ count }/${ total }` }</span> : <>
            <span className="wprm-recipe-editor-count-spinner" role="img" aria-label={ __wprm( 'Loading…' ) } />
            <span className="wprm-recipe-editor-count-unavailable" role="img" aria-label={ __wprm( 'Unavailable' ) }>–</span>
        </> }
    </span>
) : '';

/**
 * What a section's view tab shows (docs/plans/archive/20.0.0-recipe-modal.md, section 20, items 22
 * and 26): the view's name, how many rows have something in it ("Links 3/9"), and a dot
 * when Checks has something about it.
 *
 * @param {string}  name   Name of the view.
 * @param {Node}    count  Like "3/9"; left out when empty.
 * @param {boolean} marked Whether Checks has a card about this view.
 * @return {Node|string}
 */
export const viewTab = ( name, count = '', marked = false ) => {
    if ( ! count && ! marked ) {
        return name;
    }

    return (
        <span className="wprm-recipe-editor-view-marked">
            { name }
            { count && <span className="wprm-recipe-editor-view-count">{ count }</span> }
            {
                marked
                &&
                <Tooltip content={ __wprm( 'Something to look at in Checks' ) }><span className="wprm-recipe-editor-view-mark" role="img" aria-label={ __wprm( 'Something to look at in Checks' ) }></span></Tooltip>
            }
        </span>
    );
};
