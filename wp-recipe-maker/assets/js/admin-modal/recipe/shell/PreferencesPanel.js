import React, { useRef } from 'react';

import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';

import { useLayer } from './layers';
import PanelCloseButton from './PanelCloseButton';

const Switch = ( { checked, disabled, label, labelId, onChange } ) => (
    <label className={ `wprm-recipe-editor-switch${ disabled ? ' wprm-recipe-editor-switch-fixed' : '' }` }>
        <input
            type="checkbox"
            role="switch"
            checked={ checked }
            disabled={ disabled }
            onChange={ ( e ) => onChange( e.target.checked ) }
        />
        <span className="wprm-recipe-editor-switch-track" aria-hidden="true"></span>
        <span id={ labelId } className="wprm-recipe-editor-preferences-name">{ label }</span>
    </label>
);

// Parts of the editor itself, stored as the tool "shell.<key>". The hint says what off takes away.
const getEditorSwitches = () => [
    { key: 'toolbar', label: __wprm( 'Text toolbar' ), hint: __wprm( 'The bar with bold, links and special characters. Shortcuts like Ctrl+B and "/" keep working without it.' ) },
    { key: 'preview', label: __wprm( 'Preview' ), hint: __wprm( 'The Preview button, which shows the recipe as your site will.' ) },
    { key: 'history', label: __wprm( 'Undo and redo' ), hint: __wprm( 'Undo, Redo and the list of changes. Without them, only Ctrl+Z inside a text field undoes your typing there.' ) },
    { key: 'checks', label: __wprm( 'Checks' ), hint: __wprm( 'The Checks button and the dots that point to it. Without it, nothing warns that nutrition facts, unit conversions or product amounts may be out of date.' ) },
    { key: 'rail', label: __wprm( 'Section list' ), hint: __wprm( 'The list of sections beside the fields, or above them on a tablet, with their counts. Phones and short screens keep their Sections button.' ) },
    { key: 'upgrades', label: __wprm( 'Mentions of paid features' ), hint: __wprm( 'The "More features with an upgrade" line and the notes about what a paid plan adds.' ) },
];

/**
 * Editor preferences (docs/plans/archive/20.0.0-recipe-modal.md, section 20, item 30): the one
 * place to switch off what a user never uses. Everything is on to start with. A switch
 * hides a section, a checkbox a field, a view or a line on the steps; anything a recipe
 * uses still shows for that recipe, which the panel notes. Parts of the editor itself, like
 * the toolbar and Checks, are a group of their own (item 37). For admins, the site default.
 *
 * @param {Object}   props
 * @param {Array}    props.items   Sections as { id, label, fixed, placement: { value },
 *                                 hasContent, tools: [ { id, label, viewLabel, view, value,
 *                                 hasContent } ], fields: [ { id, label, value, hasContent } ] }.
 * @param {Object}   props.editor  Parts of the editor by key (toolbar, preview, history, checks,
 *                                 rail, upgrades): whether each shows, or null when this site
 *                                 has nothing to switch off there.
 * @param {Function} props.onToggleEditor Show or hide a part of the editor: ( key, on ).
 * @param {boolean}  props.separateFields  Whether lists start with separate fields instead of
 *                                         the one-line entry.
 * @param {Function} props.onSetSeparateFields Choose between the two.
 */
const PreferencesPanel = ( props ) => {
    const panel = useRef( null );
    const editor = props.editor || {};

    useLayer( panel, {
        onDismiss: props.onClose,
        trapFocus: true,
        initialFocus: '.wprm-recipe-editor-panel-close',
    } );

    // The empty checkbox or switch already says it is off. Only say what the box can't: the
    // recipe that is open uses it, so it still shows there.
    const usedNote = () => (
        <span className="wprm-recipe-editor-preferences-used">{ __wprm( 'still shows in this recipe' ) }</span>
    );

    const option = ( id, label, on, used, onChange ) => (
        <label key={ id } className="wprm-recipe-editor-preferences-option">
            <input type="checkbox" checked={ on } onChange={ ( e ) => onChange( e.target.checked ) } />
            <span>{ label }</span>
            { ! on && used && usedNote() }
        </label>
    );

    return (
        <div className="wprm-recipe-editor-overlay wprm-recipe-editor-overlay-full">
            <div
                ref={ panel }
                className="wprm-recipe-editor-panel wprm-recipe-editor-preferences"
                role="dialog"
                aria-modal="true"
                aria-labelledby="wprm-recipe-editor-preferences-title"
            >
                <div className="wprm-recipe-editor-preferences-header">
                    <h2 id="wprm-recipe-editor-preferences-title">{ __wprm( 'Editor preferences' ) }</h2>
                    <p className="wprm-recipe-editor-preferences-intro">{ __wprm( 'Switch off what you never use. Anything a recipe uses still shows for that recipe.' ) }</p>
                    <div className="wprm-recipe-editor-preferences-actions">
                        <button type="button" className="button-link" onClick={ props.onShowEverything }>{ __wprm( 'Show everything' ) }</button>
                        {
                            // Without a site default that is what Show everything does.
                            props.siteDefaultSet
                            &&
                            <button type="button" className="button-link" onClick={ props.onReset }>{ __wprm( 'Reset to site default' ) }</button>
                        }
                        <PanelCloseButton onClick={ props.onClose } />
                    </div>
                </div>
                <div className="wprm-recipe-editor-preferences-list">
                    {
                        props.items.map( ( item ) => {
                            const labelId = `wprm-preferences-section-${ item.id }`;
                            const on = item.fixed || 'always' === item.placement.value;

                            return (
                                <div key={ item.id } className="wprm-recipe-editor-preferences-item" role="group" aria-labelledby={ labelId } data-section={ item.id }>
                                    <div className="wprm-recipe-editor-preferences-section">
                                        <Switch
                                            checked={ on }
                                            disabled={ !! item.fixed }
                                            label={ item.label }
                                            labelId={ labelId }
                                            onChange={ ( checked ) => props.onSetPlacement( item.id, checked ? 'always' : 'optional' ) }
                                        />
                                        { ! on && item.hasContent && usedNote() }
                                    </div>
                                    <div className="wprm-recipe-editor-preferences-options">
                                        { item.fields.map( ( field ) => option( field.id, field.label, 'always' === field.value, field.hasContent, ( checked ) => props.onSetField( field.id, checked ? 'always' : 'used' ) ) ) }
                                        {
                                            item.tools.map( ( tool ) => option(
                                                tool.id,
                                                tool.view ? formatText( __wprm( '%view% view' ), { view: tool.viewLabel || tool.label } ) : tool.label,
                                                !! tool.value,
                                                tool.hasContent,
                                                ( checked ) => props.onToggleTool( tool.id, checked )
                                            ) )
                                        }
                                    </div>
                                </div>
                            );
                        } )
                    }
                    <div className="wprm-recipe-editor-preferences-group" role="group" aria-labelledby="wprm-preferences-editor">
                        <h3 id="wprm-preferences-editor" className="wprm-recipe-editor-preferences-heading">{ __wprm( 'Editor' ) }</h3>
                        {
                            getEditorSwitches().filter( ( { key } ) => 'boolean' === typeof editor[ key ] ).map( ( { key, label, hint } ) => (
                                <div key={ key } className="wprm-recipe-editor-preferences-item" role="group" aria-labelledby={ `wprm-preferences-${ key }` } data-section={ key }>
                                    <div className="wprm-recipe-editor-preferences-section">
                                        <Switch
                                            checked={ editor[ key ] }
                                            label={ label }
                                            labelId={ `wprm-preferences-${ key }` }
                                            onChange={ ( checked ) => props.onToggleEditor( key, checked ) }
                                        />
                                    </div>
                                    <div className="wprm-recipe-editor-preferences-options">
                                        <span className="wprm-recipe-editor-preferences-hint">{ hint }</span>
                                    </div>
                                </div>
                            ) )
                        }
                    </div>
                    <div className="wprm-recipe-editor-preferences-item" role="radiogroup" aria-labelledby="wprm-preferences-entry" data-section="entry">
                        <div className="wprm-recipe-editor-preferences-section">
                            <span id="wprm-preferences-entry" className="wprm-recipe-editor-preferences-name">{ __wprm( 'Adding ingredients and equipment' ) }</span>
                        </div>
                        <div className="wprm-recipe-editor-preferences-options">
                            <label className="wprm-recipe-editor-preferences-option">
                                <input type="radio" name="wprm-preferences-entry" checked={ ! props.separateFields } onChange={ () => props.onSetSeparateFields( false ) } />
                                <span>{ __wprm( 'One line' ) }</span>
                            </label>
                            <label className="wprm-recipe-editor-preferences-option">
                                <input type="radio" name="wprm-preferences-entry" checked={ !! props.separateFields } onChange={ () => props.onSetSeparateFields( true ) } />
                                <span>{ __wprm( 'Separate fields' ) }</span>
                            </label>
                            <span className="wprm-recipe-editor-preferences-hint">{ __wprm( 'One line splits "2 cups flour, sifted" into its fields for you. Separate fields shows amount, unit, name and notes from the start.' ) }</span>
                        </div>
                    </div>
                </div>
                {
                    props.canManageSiteDefaults
                    &&
                    <div className="wprm-recipe-editor-preferences-site">
                        <h3>{ __wprm( 'Site default' ) }</h3>
                        <p>{ props.siteDefaultSet ? __wprm( 'What other users see until they change their own preferences.' ) : __wprm( 'Not set: other users start with everything on until they change their own preferences.' ) }</p>
                        <button type="button" className="button-link" onClick={ props.onSaveSiteDefault }>{ __wprm( 'Use mine as site default' ) }</button>
                        {
                            props.siteDefaultSet
                            &&
                            <button type="button" className="button-link" onClick={ props.onClearSiteDefault }>{ __wprm( 'Clear site default' ) }</button>
                        }
                    </div>
                }
            </div>
        </div>
    );
};
export default PreferencesPanel;
