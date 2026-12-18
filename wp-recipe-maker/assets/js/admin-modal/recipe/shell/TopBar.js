import React from 'react';

import { __wprm } from 'Shared/Translations';
import Icon from 'Shared/Icon';
import Tooltip from 'Shared/Tooltip';

import RowMenu from '../../general/RowMenu';
import { focusTrigger } from './layers';
import { redoIcon, undoIcon } from './BottomBar';
import HistoryMenu from './HistoryMenu';

// Chevron for the split button's menu, from WordPress's icon library (GPL-2.0-or-later).
const chevronDown = (
    <svg className="wprm-recipe-editor-split-icon" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M17.5 11.6 12 16l-5.5-4.4.9-1.2L12 14l4.5-3.6 1 1.2z" />
    </svg>
);

/**
 * The editor's quiet top bar (docs/plans/archive/20.0.0-recipe-modal.md, section 5 as changed by
 * section 20, item 25): the recipe's name and save status, then Undo, the History list and
 * Redo, Checks, Preview, the secondary save action, Save, a "⋯" menu and close. Save is the only primary
 * button. There is no footer; phones have a bottom bar instead (BottomBar). Checks and Preview,
 * and the two saves, sit in groups so the space between groups can be wider than inside them.
 *
 * @param {Object}   props
 * @param {string}   props.title           Recipe name or "New recipe".
 * @param {string}   props.typeLabel       Recipe type when it isn't Food.
 * @param {Object}   props.secondaryAction { label, onClick, disabled } or a node, for example
 *                                         Save & next in a refresh queue.
 * @param {Function} props.onSave          Save.
 * @param {boolean}  props.canSave         Whether there is something to save.
 * @param {boolean}  props.busy            Saving or loading.
 * @param {Function} props.onPreview       Open the preview, or close it when it is open.
 * @param {boolean}  props.previewOpen     Whether the preview is open.
 * @param {Function} props.onClose         Close the modal (asks first when there are changes).
 * @param {Node}     props.extraActions    Actions before Preview, like Checks.
 * @param {Node}     props.titleExtra      Shown after the title, like a queue's "3 of 24".
 * @param {Node}     props.status          The save status, next to the title.
 * @param {Object}   props.history         Undo, Redo and the History list: { canUndo, canRedo,
 *                                         undoCount, redoCount, onUndo, onRedo, disabled } and
 *                                         for the list { past, future, recipe, saved, saves,
 *                                         truncated, onJump }, or null when history is off.
 * @param {string}   props.layout          'desktop', 'tablet' or 'phone' (plan section 14).
 * @param {boolean}  props.compact         A short screen: one row with Sections, Save and "⋯".
 * @param {Function} props.onOpenSections  Open the Sections sheet, when sections are in one.
 * @param {Array}    props.moreActions     Entries of the "⋯" menu.
 */
const TopBar = ( props ) => {
    const secondary = props.secondaryAction;

    // Phones save from the bottom bar; short screens have no bottom bar and save from here.
    const showSave = 'phone' !== props.layout || props.compact;
    const showSecondary = ! props.compact && 'phone' !== props.layout;
    // Phones have Undo, Redo and "⋯" in their bottom bar; short screens keep them in "⋯".
    const showHistory = showSecondary && props.history;
    const showMore = props.moreActions && ( props.compact || 'phone' !== props.layout );
    const showPreview = showSecondary && props.onPreview;
    const showSecondaryAction = showSecondary && !! secondary;

    return (
        <div className="wprm-recipe-editor-topbar">
            <div className="wprm-recipe-editor-title">
                <h2>{ props.title }</h2>
                {
                    props.typeLabel
                    &&
                    <span className="wprm-recipe-editor-chip">{ props.typeLabel }</span>
                }
                { props.titleExtra }
            </div>
            { showSecondary && props.status }
            <div className="wprm-recipe-editor-actions">
                {
                    props.compact && props.onOpenSections
                    &&
                    <button
                        type="button"
                        className="button button-compact wprm-recipe-editor-sections-button"
                        aria-haspopup="dialog"
                        onClick={ ( e ) => { focusTrigger( e ); props.onOpenSections(); } }
                    >{ __wprm( 'Sections' ) }</button>
                }
                {
                    showHistory
                    &&
                    <span className="wprm-admin-modal-recipe-history-controls">
                        <Tooltip content={ `${ __wprm( 'Undo' ) } (${ props.history.undoCount || 0 })` }>
                            <span className="wprm-recipe-editor-tooltip-target">
                                <button
                                    type="button"
                                    className="button button-compact wprm-recipe-editor-quiet-button wprm-recipe-editor-history-button"
                                    disabled={ props.history.disabled || ! props.history.canUndo }
                                    aria-label={ __wprm( 'Undo last recipe change' ) }
                                    data-steps={ props.history.undoCount || 0 }
                                    onClick={ props.history.onUndo }
                                >{ undoIcon }</button>
                            </span>
                        </Tooltip>
                        <HistoryMenu
                            past={ props.history.past }
                            future={ props.history.future }
                            recipe={ props.history.recipe }
                            saved={ props.history.saved }
                            saves={ props.history.saves }
                            truncated={ props.history.truncated }
                            disabled={ props.history.disabled }
                            onJump={ props.history.onJump }
                            onRevisions={ props.history.onRevisions }
                        />
                        <Tooltip content={ `${ __wprm( 'Redo' ) } (${ props.history.redoCount || 0 })` }>
                            <span className="wprm-recipe-editor-tooltip-target">
                                <button
                                    type="button"
                                    className="button button-compact wprm-recipe-editor-quiet-button wprm-recipe-editor-history-button"
                                    disabled={ props.history.disabled || ! props.history.canRedo }
                                    aria-label={ __wprm( 'Redo recipe change' ) }
                                    data-steps={ props.history.redoCount || 0 }
                                    onClick={ props.history.onRedo }
                                >{ redoIcon }</button>
                            </span>
                        </Tooltip>
                    </span>
                }
                {
                    ( props.extraActions || showPreview )
                    &&
                    <span className="wprm-recipe-editor-actions-group wprm-recipe-editor-view-actions">
                        { props.extraActions }
                        {
                            showPreview
                            &&
                            <button
                                type="button"
                                className={ `button button-compact wprm-recipe-editor-quiet-button${ props.previewOpen ? ' wprm-recipe-editor-quiet-button-open' : '' }` }
                                aria-expanded={ !! props.previewOpen }
                                onClick={ ( e ) => { focusTrigger( e ); props.onPreview(); } }
                                disabled={ props.busy }
                            >{ __wprm( 'Preview' ) }</button>
                        }
                    </span>
                }
                {
                    ( showSecondaryAction || showSave )
                    &&
                    <span className="wprm-recipe-editor-actions-group wprm-recipe-editor-save-actions">
                        {
                            ! showSecondaryAction
                            ? null
                            : React.isValidElement( secondary )
                            ? secondary
                            : <span className={ `wprm-recipe-editor-queue-actions${ secondary.items ? ' wprm-recipe-editor-split-button' : '' }` }>
                                <button
                                    type="button"
                                    className="button button-compact"
                                    onClick={ secondary.onClick }
                                    disabled={ props.busy || secondary.disabled }
                                >{ secondary.label }</button>
                                {
                                    secondary.items
                                    &&
                                    <RowMenu
                                        label={ __wprm( 'Queue actions' ) }
                                        buttonContent={ chevronDown }
                                        buttonLabel={ __wprm( 'Queue actions' ) }
                                        buttonClassName="button button-compact wprm-recipe-editor-split-toggle"
                                        items={ secondary.items }
                                    />
                                }
                            </span>
                        }
                        {
                            showSave
                            &&
                            <button
                                type="button"
                                className="button button-primary button-compact"
                                onClick={ props.onSave }
                                disabled={ props.busy || ! props.canSave }
                            >{ props.saveLabel || __wprm( 'Save' ) }</button>
                        }
                    </span>
                }
                {
                    showMore
                    &&
                    <RowMenu
                        label={ __wprm( 'More actions' ) }
                        buttonClassName={ `button button-compact wprm-recipe-editor-more-button${ props.compact ? '' : ' wprm-recipe-editor-quiet-button' }` }
                        items={ props.moreActions }
                    />
                }
                <button
                    type="button"
                    className="wprm-recipe-editor-close wprm-admin-modal-close"
                    onClick={ props.onClose }
                    aria-label={ __wprm( 'Close' ) }
                >
                    <Icon type="close" title={ __wprm( 'Close' ) } />
                </button>
            </div>
        </div>
    );
};
export default TopBar;
