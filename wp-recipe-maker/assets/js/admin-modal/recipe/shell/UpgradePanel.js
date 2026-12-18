import React, { useRef } from 'react';

import { __wprm } from 'Shared/Translations';

import { useLayer } from './layers';
import PanelCloseButton from './PanelCloseButton';
import { TIER_LABELS, UPGRADE_URL } from '../registry/upgrades';

/**
 * What an upgrade adds to the editor, opened from the line at the end of the rail
 * (docs/plans/archive/20.0.0-recipe-modal.md, section 20, item 32): every paid feature this site
 * doesn't own, with what it does and the plan it starts in. It covers the editor area until
 * closed; nothing in the recipe changes.
 */
const UpgradePanel = ( { upgrades, onClose } ) => {
    const panel = useRef( null );

    useLayer( panel, {
        onDismiss: onClose,
        trapFocus: true,
        initialFocus: '.wprm-recipe-editor-panel-close',
    } );

    return (
        <div className="wprm-recipe-editor-overlay">
            <div
                ref={ panel }
                className="wprm-recipe-editor-panel wprm-recipe-editor-upgrade-panel"
                role="dialog"
                aria-modal="true"
                aria-labelledby="wprm-recipe-editor-upgrade-title"
            >
                <div className="wprm-recipe-editor-panel-header">
                    <h3 id="wprm-recipe-editor-upgrade-title">{ __wprm( 'More features with an upgrade' ) }</h3>
                    <PanelCloseButton onClick={ onClose } />
                </div>
                <ul className="wprm-recipe-editor-upgrade-list">
                    {
                        upgrades.map( ( upgrade ) => (
                            <li key={ upgrade.id }>
                                <strong>
                                    { upgrade.label }
                                    <span className="wprm-recipe-editor-rail-tier">{ TIER_LABELS[ upgrade.tier ] }</span>
                                </strong>
                                <span>{ upgrade.description }</span>
                            </li>
                        ) )
                    }
                </ul>
                <div className="wprm-recipe-editor-panel-actions">
                    <a className="button button-primary button-compact" href={ UPGRADE_URL } target="_blank" rel="noopener noreferrer">{ __wprm( 'Compare plans' ) }</a>
                </div>
            </div>
        </div>
    );
};
export default UpgradePanel;
