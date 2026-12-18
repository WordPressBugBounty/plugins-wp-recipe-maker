import React from 'react';

import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';

import { formatAgo } from './time';

/**
 * Offers unsaved changes from earlier, kept on this device
 * (docs/plans/archive/20.0.0-recipe-modal.md, section 8.3). Never applied automatically.
 *
 * @param {Object}   props
 * @param {Object}   props.recovery      { backup, others, changedSince }.
 * @param {boolean}  props.isNewRecipe   Whether the open recipe is new.
 * @param {Function} props.onRestore     Put the backup in the editor.
 * @param {Function} props.onDiscard     Remove the backup.
 * @param {Function} props.onOpenAsNew   Open the backup as a new recipe.
 */
const RecoveryBanner = ( { recovery, isNewRecipe, onRestore, onDiscard, onOpenAsNew } ) => {
    const { backup, others, changedSince } = recovery;
    const ago = formatAgo( backup.savedAt );
    const name = backup.recipe && backup.recipe.name ? backup.recipe.name : '';

    let message;
    if ( changedSince ) {
        message = formatText( __wprm( 'You have unsaved changes from %time%, but this recipe was changed after that.' ), { time: ago } );
    } else if ( isNewRecipe ) {
        message = name
            ? formatText( __wprm( 'You have an unsaved new recipe from %time%: %name%.' ), { time: ago, name } )
            : formatText( __wprm( 'You have an unsaved new recipe from %time%.' ), { time: ago } );
    } else {
        message = formatText( __wprm( 'You have unsaved changes from %time%.' ), { time: ago } );
    }

    return (
        <div className="wprm-recipe-editor-banner" role="region" aria-label={ __wprm( 'Unsaved changes on this device' ) }>
            <p>
                { message }
                {
                    0 < others.length
                    &&
                    <span className="wprm-recipe-editor-banner-more"> { formatText( __wprm( '(%count% more)' ), { count: others.length } ) }</span>
                }
            </p>
            { /* Primary action last, on the right, like the modal's dialogs. */ }
            <div className="wprm-recipe-editor-banner-actions">
                <button type="button" className="button button-compact" onClick={ onDiscard }>{ __wprm( 'Discard' ) }</button>
                {
                    changedSince
                    ?
                    <>
                        <button type="button" className="button button-compact" onClick={ onRestore }>{ __wprm( 'Replace with backup' ) }</button>
                        <button type="button" className="button button-primary button-compact" onClick={ onOpenAsNew }>{ __wprm( 'Open backup as a new recipe' ) }</button>
                    </>
                    :
                    <button type="button" className="button button-primary button-compact" onClick={ onRestore }>{ __wprm( 'Restore' ) }</button>
                }
            </div>
        </div>
    );
};
export default RecoveryBanner;
