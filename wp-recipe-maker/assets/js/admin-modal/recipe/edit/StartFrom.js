import React from 'react';

import { __wprm } from 'Shared/Translations';

import { getModalConfig } from '../../config';
import { focusTrigger } from '../shell/layers';

/**
 * Fast paths for a new recipe (docs/plans/archive/20.0.0-recipe-modal.md, section 4.5 as changed by
 * section 20, item 19): a strip across the top of the Recipe section with "Already written
 * it?" followed by every way to start this site has, each as a link. Never a choice to make
 * before typing, and no menu to open.
 *
 * It stays while the recipe gets content: pasting a recipe can fill in fields that are still
 * empty, and nothing above the fields moves while typing.
 *
 * @param {Object}   props
 * @param {Function} props.onStartFrom Called with 'paste', 'ai', 'clone' or 'restore'.
 */
const StartFrom = ( props ) => {
    // Paid features aren't offered here when the site doesn't own them (plan 4.3).
    const { aiAvailable } = getModalConfig();
    const options = [
        { id: 'paste', label: __wprm( 'Paste your recipe' ) },
        aiAvailable ? { id: 'ai', label: __wprm( 'Import with AI' ) } : null,
        // Creating a recipe from an existing one is a Premium feature in the editor's blocks too.
        wprm_admin.addons && wprm_admin.addons.premium ? { id: 'clone', label: __wprm( 'Duplicate a recipe' ) } : null,
        { id: 'restore', label: __wprm( 'Restore a backup' ) },
    ].filter( Boolean );

    return (
        <div className="wprm-recipe-details-start">
            <span className="wprm-recipe-details-start-item">{ __wprm( 'Already written it?' ) }</span>
            {
                // Each link is one piece with the separator after it, glued by a
                // non-breaking space, so a line never starts or ends with a lone dot.
                options.map( ( option, index ) => (
                    <React.Fragment key={ option.id }>
                        { ' ' }
                        <span className="wprm-recipe-details-start-item">
                            <button
                                type="button"
                                className="button-link"
                                onClick={ ( event ) => {
                                    // Safari doesn't focus a clicked button: what opens gives focus back to it.
                                    focusTrigger( event );
                                    props.onStartFrom( option.id );
                                } }
                            >{ option.label }</button>
                            { index < options.length - 1 && <span aria-hidden="true">{ '\u00a0·' }</span> }
                        </span>
                    </React.Fragment>
                ) )
            }
        </div>
    );
};
export default StartFrom;
