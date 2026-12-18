import React from 'react';

import Icon from 'Shared/Icon';
import { __wprm } from 'Shared/Translations';

import { QUICK_CHARACTERS } from './index';

/**
 * The text toolbar while no text field has the cursor: the same buttons, greyed out, so the
 * toolbar has one place and nothing moves when a field takes or leaves the focus
 * (docs/plans/archive/20.0.0-recipe-modal.md, section 20, item 24). It only shows what the toolbar
 * looks like; assistive technology gets the real toolbar once a field has the focus.
 */
const IdleToolbar = () => (
    <div className="wprm-admin-modal-toolbar wprm-admin-modal-toolbar-idle" aria-hidden="true">
        <div className="wprm-admin-modal-toolbar-buttons">
            <span className="wprm-admin-modal-toolbar-group">
                {
                    [ 'bold', 'italic', 'underline', 'subscript', 'superscript' ].map( ( type ) => (
                        <span key={ type } className="wprm-admin-modal-toolbar-button"><Icon type={ type } /></span>
                    ) )
                }
            </span>
            <span className="wprm-admin-modal-toolbar-group">
                {
                    [ 'list-bulleted', 'list-numbered', 'photo' ].map( ( type ) => (
                        <span key={ type } className="wprm-admin-modal-toolbar-button"><Icon type={ type } /></span>
                    ) )
                }
            </span>
            <span className="wprm-admin-modal-toolbar-group">
                <span className="wprm-admin-modal-toolbar-button"><Icon type="link" /></span>
            </span>
            <span className="wprm-admin-modal-toolbar-group">
                <span className="wprm-admin-modal-toolbar-button wprm-admin-modal-toolbar-button-labelled"><Icon type="clock" /><span className="wprm-admin-modal-toolbar-button-label">{ __wprm( 'Timer' ) }</span></span>
                <span className="wprm-admin-modal-toolbar-button wprm-admin-modal-toolbar-button-labelled"><Icon type="temperature" /><span className="wprm-admin-modal-toolbar-button-label">{ __wprm( 'Temperature' ) }</span></span>
                <span className="wprm-admin-modal-toolbar-button wprm-admin-modal-toolbar-button-labelled"><span className="wprm-admin-modal-toolbar-button-at">@</span><span className="wprm-admin-modal-toolbar-button-label">{ __wprm( 'Ingredient' ) }</span></span>
            </span>
            <span className="wprm-admin-modal-toolbar-group">
                <span className="wprm-admin-modal-toolbar-quick-characters">
                    {
                        QUICK_CHARACTERS.map( ( character ) => (
                            <span key={ character } className="wprm-admin-modal-toolbar-button"><span className="wprm-admin-modal-toolbar-button-character">{ character }</span></span>
                        ) )
                    }
                </span>
                <span className="wprm-admin-modal-toolbar-button wprm-admin-modal-toolbar-button-text">{ __wprm( 'Characters' ) }<span className="wprm-admin-modal-toolbar-caret" /></span>
            </span>
            <span className="wprm-admin-modal-toolbar-group">
                <span className="wprm-admin-modal-toolbar-button wprm-admin-modal-toolbar-button-text">{ __wprm( 'Shortcode' ) }<span className="wprm-admin-modal-toolbar-caret" /></span>
            </span>
        </div>
    </div>
);
export default IdleToolbar;
