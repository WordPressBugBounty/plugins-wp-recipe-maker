import React, { useState } from 'react';

import Api from 'Shared/Api';
import { __wprm } from 'Shared/Translations';
import PanelCloseButton from './PanelCloseButton';
import '../../../../css/admin/modal/recipe/rollout-line.scss';

/**
 * One line on top of the editor's content (docs/plans/archive/20.0.0-rollout.md, parts 3 and 6):
 *
 * - "The recipe editor has a new layout" (mockup m4), once per person who did not see the splash,
 *   for example someone who opens a recipe from a post. Closing it or following its link records
 *   it (WPRM_Whats_New::editor_line()).
 * - For people who can't update plugins, while the paid plugin is too old: why features are off.
 *
 * @return {JSX.Element|null}
 */
const RolloutLine = () => {
    const rollout = ( window.wprm_admin && window.wprm_admin.rollout ) || {};
    const [ line, setLine ] = useState( rollout.editorLine || false );

    const close = () => {
        Api.rollout.seen( line.id );
        // Not again in this page's other editors.
        window.wprm_admin.rollout.editorLine = false;
        setLine( false );
    };

    if ( ! line && ! rollout.featuresOff ) {
        return null;
    }

    return (
        <div className="wprm-recipe-editor-rollout">
            {
                rollout.featuresOff
                &&
                <div className="wprm-recipe-editor-rollout-line wprm-recipe-editor-rollout-warning" role="note">
                    <svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 20 20"><path d="M10 2.5 18 17H2z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /><path d="M10 8v4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /><circle cx="10" cy="14.5" r="1" fill="currentColor" /></svg>
                    <p>{ __wprm( 'Some recipe features are off until an administrator updates WP Recipe Maker Premium.' ) }</p>
                </div>
            }
            {
                line
                &&
                <div className="wprm-recipe-editor-rollout-line" role="note">
                    <svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16"><path d="M8 1.5l1.4 3.6L13 6.5 9.4 7.9 8 11.5 6.6 7.9 3 6.5l3.6-1.4zM12.5 10.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z" fill="currentColor" /></svg>
                    <p>
                        <strong>{ line.title }</strong> { line.text }{ ' ' }
                        <a href={ line.url } target="_blank" rel="noopener noreferrer" onClick={ close }>
                            { __wprm( 'See what\'s new' ) }<span className="screen-reader-text"> { __wprm( '(opens in a new tab)' ) }</span>
                        </a>
                    </p>
                    <PanelCloseButton className="wprm-recipe-editor-rollout-close" onClick={ close } />
                </div>
            }
        </div>
    );
};

export default RolloutLine;
