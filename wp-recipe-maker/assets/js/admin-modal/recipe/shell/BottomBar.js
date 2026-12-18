import React from 'react';

import { __wprm } from 'Shared/Translations';

import { focusTrigger } from './layers';
import SaveStatus from './SaveStatus';
import RowMenu from '../../general/RowMenu';

// Undo and Redo arrows, from WordPress's icon library (GPL-2.0-or-later).
const historyIcon = ( path ) => (
    <svg className="wprm-recipe-editor-history-icon" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d={ path } />
    </svg>
);
export const undoIcon = historyIcon( 'M18.3 11.7c-.6-.6-1.4-.9-2.3-.9H6.7l2.9-3.3-1.1-1-4.5 5L8.5 16l1-1-2.7-2.7H16c.5 0 .9.2 1.3.5 1 1 1 3.4 1 4.5v.3h1.5v-.2c0-1.5 0-4.3-1.5-5.7z' );
export const redoIcon = historyIcon( 'M15.6 6.5l-1.1 1 2.9 3.3H8c-.9 0-1.7.3-2.3.9-1.4 1.5-1.4 4.2-1.4 5.6v.2h1.5v-.3c0-1.1 0-3.5 1-4.5.3-.3.7-.5 1.3-.5h9.2L14.5 15l1.1 1.1 4.6-4.6-4.6-5z' );

/**
 * The phone's bottom bar (docs/plans/archive/20.0.0-recipe-modal.md, section 14): the save status,
 * then Sections, Undo, Redo, Save and "⋯". Undo and Redo are arrows, so translated labels
 * still fit. Wider screens have all of this in the top bar instead.
 */
const BottomBar = ( props ) => {
    const historyDisabled = props.loadingRecipe || props.savingChanges || props.nutritionWriting || 'waiting' === props.saveResult;

    return (
        <div className="wprm-recipe-editor-footer wprm-recipe-editor-bottombar">
            <SaveStatus { ...props } />
            <div className="wprm-recipe-editor-bottombar-actions">
                <button
                    type="button"
                    className="button wprm-recipe-editor-sections-button"
                    aria-haspopup="dialog"
                    onClick={ ( e ) => { focusTrigger( e ); props.onOpenSections(); } }
                >{ __wprm( 'Sections' ) }</button>
                {
                    props.historyEnabled
                    &&
                    <button
                        type="button"
                        className="button wprm-recipe-editor-history-button"
                        disabled={ historyDisabled || ! props.canUndo }
                        aria-label={ __wprm( 'Undo last recipe change' ) }
                        title={ __wprm( 'Undo' ) }
                        onClick={ props.onUndo }
                    >{ undoIcon }</button>
                }
                {
                    props.historyEnabled
                    &&
                    <button
                        type="button"
                        className="button wprm-recipe-editor-history-button"
                        disabled={ historyDisabled || ! props.canRedo }
                        aria-label={ __wprm( 'Redo recipe change' ) }
                        title={ __wprm( 'Redo' ) }
                        onClick={ props.onRedo }
                    >{ redoIcon }</button>
                }
                <button
                    type="button"
                    className="button button-primary"
                    onClick={ props.onSave }
                    disabled={ props.busy || ! props.canSave }
                >{ props.saveLabel || __wprm( 'Save' ) }</button>
                <RowMenu
                    label={ __wprm( 'More actions' ) }
                    buttonClassName="button wprm-recipe-editor-more-button"
                    items={ props.moreActions || [] }
                />
            </div>
        </div>
    );
};
export default BottomBar;
