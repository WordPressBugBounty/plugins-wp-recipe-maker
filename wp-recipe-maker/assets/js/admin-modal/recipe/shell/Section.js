import React, { memo } from 'react';

import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';
import Tooltip from 'Shared/Tooltip';

import { getSectionElementId } from '../registry/aliases';
import { getUnreadableSectionNote } from './UnreadableFieldsBanner';

/**
 * One section of the editor with its header: the label and the views of the section's
 * tools as text tabs, only when there are two or more (docs/plans/archive/20.0.0-recipe-modal.md,
 * section 4.4). Tools are switched in Editor preferences (section 20, item 30); a view that
 * is off there and shows because the recipe uses it says so, with "Turn on".
 *
 * Memoized so scroll-spy (`activeSection`) and shell UI toggles (Checks, Preview,
 * Preferences, Upgrades, notices) never re-render the form sections. When `recipe` is
 * provided, builds the render context and invokes `section.headerActions` / `section.render`
 * inside the memo boundary so those calls are skipped as well.
 *
 * @param {Object}   props
 * @param {Object}   props.section                  Registry section.
 * @param {number}   props.count                    Number of rows, for a list.
 * @param {Array}    props.views                    Views to offer: { id, label, labelClass, help, tool }.
 * @param {string}   props.view                     Active view id.
 * @param {Function} props.onViewChange             Switch view: ( viewId ) (direct mode).
 * @param {Function} props.onSectionViewChange      Switch view: ( sectionId, viewId ) (memoized Shell mode).
 * @param {Array}    props.tools                    Tools with their resolution: { id, label, configured, visible, reason }.
 * @param {Object}   props.toolsMap                 Tools indexed by id for render context.
 * @param {Object}   props.fields                   Resolved fields indexed by id for render context.
 * @param {Function} props.onToggleTool             Turn a tool on or off: ( toolId, on ).
 * @param {Function} props.onOpenRow                Open a view scrolled to a row: ( sectionId, viewId, uid ).
 * @param {Object}   props.tip                      A tip about this section, as { id, text }, or null.
 * @param {Function} props.onDismissTip             Never show the tip again: ( tipId ).
 */
const Section = ( props ) => {
    const { section, views, view, tools } = props;
    const activeView = views.find( ( option ) => option.id === view ) || views[ 0 ];
    const activeTool = activeView && activeView.tool ? tools.find( ( tool ) => tool.id === activeView.tool ) : null;
    const offButShown = activeTool && false === activeTool.configured && 'content' === activeTool.reason;

    const handleViewChange = ( viewId ) => (
        props.onSectionViewChange
            ? props.onSectionViewChange( section.id, viewId )
            : props.onViewChange( viewId )
    );

    // A list whose stored value the site couldn't read (UnreadableFieldsBanner).
    const unreadableNote = props.recipe ? getUnreadableSectionNote( props.recipe, section.id ) : false;
    let headerActions = props.headerActions;
    let body = props.children;

    if ( props.recipe ) {
        const context = {
            recipe: props.recipe,
            props: { ...props.editorProps, recipe: props.recipe },
            config: props.config,
            contentContext: props.contentContext,
            hasVideo: props.hasVideo,
            nutritionBaseline: props.nutritionBaseline,
            onNutritionBaselineChange: props.onNutritionBaselineChange,
            dismissed: props.dismissed,
            dismiss: props.dismiss,
            mentionUpgrades: props.mentionUpgrades,
            view,
            onViewChange: handleViewChange,
            openRow: ( viewId, uid ) => props.onOpenRow( section.id, viewId, uid ),
            tools: props.toolsMap,
            fields: props.fields,
            revealField: props.revealField,
            startFrom: props.startFrom,
            separateFields: props.separateFields,
        };

        headerActions = section.headerActions ? section.headerActions( context ) : null;
        body = section.render( context );
    }

    return (
        <section
            id={ getSectionElementId( section.id ) }
            className={ `wprm-admin-modal-fields-group wprm-recipe-editor-section wprm-recipe-editor-section-${ section.id }` }
            aria-labelledby={ `${ getSectionElementId( section.id ) }-label` }
            data-section={ section.id }
        >
            <div className="wprm-recipe-editor-section-header">
                <div className="wprm-recipe-editor-section-title">
                    <h3 id={ `${ getSectionElementId( section.id ) }-label` } className="wprm-admin-modal-fields-group-header">{ section.label }</h3>
                    {
                        // How many rows a list has, as in the rail.
                        'number' === typeof props.count && 0 < props.count
                        &&
                        <span className="wprm-recipe-editor-section-count" aria-hidden="true">{ props.count }</span>
                    }
                </div>
                {
                    1 < views.length
                    &&
                    <div className="wprm-recipe-editor-views" role="group" aria-label={ formatText( __wprm( '%section%: views' ), { section: section.label } ) }>
                        {
                            views.map( ( option ) => {
                                const tab = (
                                    <button
                                        key={ option.id }
                                        type="button"
                                        className={ `wprm-recipe-editor-view${ option.id === activeView.id ? ' wprm-recipe-editor-view-active' : '' }${ option.labelClass ? ` ${ option.labelClass }` : '' }` }
                                        aria-pressed={ option.id === activeView.id }
                                        onClick={ () => handleViewChange( option.id ) }
                                    >
                                        { option.label }
                                        { option.help && <span className="wprm-recipe-editor-view-help" aria-hidden="true">?</span> }
                                    </button>
                                );

                                // Help on the tab itself shows on hover and on focus, so it
                                // works by keyboard and touch without a control inside a control.
                                return option.help ? <Tooltip key={ option.id } content={ option.help }>{ tab }</Tooltip> : tab;
                            } )
                        }
                    </div>
                }
                { headerActions }
            </div>
            {
                offButShown
                &&
                <p className="wprm-recipe-editor-section-note">
                    { __wprm( 'Off in your preferences, shown because this recipe uses it.' ) }{ ' ' }
                    <button
                        type="button"
                        className="button-link"
                        onClick={ () => props.onToggleTool( activeTool.id, true ) }
                    >{ __wprm( 'Turn on' ) }</button>
                </p>
            }
            {
                unreadableNote
                &&
                <p className="wprm-recipe-editor-section-note wprm-recipe-editor-section-unreadable" role="note">{ unreadableNote }</p>
            }
            {
                props.tip
                &&
                <p className="wprm-recipe-editor-section-tip" role="note">
                    <span>{ props.tip.text }</span>{ ' ' }
                    <button type="button" className="button-link" onClick={ () => props.onDismissTip( props.tip.id ) }>{ __wprm( 'Got it' ) }</button>
                </p>
            }
            <div className="wprm-admin-modal-fields">
                { body }
            </div>
        </section>
    );
};

export default memo( Section );
