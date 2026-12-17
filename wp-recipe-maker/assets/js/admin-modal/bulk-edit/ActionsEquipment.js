import React, { Fragment } from 'react';

import FieldText from '../fields/FieldText';
import FieldRadio from '../fields/FieldRadio';
import ActionChoices from './ActionChoices';
import { __wprm } from 'Shared/Translations';
 
const ActionsEquipment = (props) => {
    const selectedAction = props.action ? props.action.type : false;
    const actionOptions = [
        { value: 'change-link', label: __wprm( 'Change Link' ), default: '' },
        { value: 'change-nofollow', label: __wprm( 'Change Link Nofollow' ), default: 'default' },
        { value: 'change-html', label: __wprm( 'Change Affiliate HTML' ), default: '' },
        { value: 'export', label: __wprm( 'Export Equipment' ), describe: __wprm( 'As a file you can import on another site.' ), default: false, required: 'premium' },
        { value: 'delete', label: __wprm( 'Delete Equipment' ), default: false },
    ];

    return (
        <>
            <ActionChoices options={ actionOptions } value={ selectedAction } onSelect={ props.onSelectAction } />
            {
                selectedAction && false !== props.action.options
                &&
                <Fragment>
                    <div className="wprm-admin-modal-bulk-edit-options">
                        {
                            'change-link' === selectedAction
                            &&
                            <FieldText
                                name="equipment-link"
                                value={props.action.options}
                                placeholder={ __wprm( 'Equipment Link' ) }
                                onChange={(group) => {
                                    const newAction = {
                                        ...props.action,
                                        options: group,
                                    }
                
                                    props.onActionChange(newAction);
                                }}
                            />
                        }
                        {
                            'change-nofollow' === selectedAction
                            &&
                            <FieldRadio
                                id="nofollow"
                                options={wprm_admin_modal.options.equipment_link_nofollow}
                                value={props.action.options}
                                onChange={(value) => {
                                    const newAction = {
                                        ...props.action,
                                        options: value,
                                    }
                
                                    props.onActionChange(newAction);
                                }}
                            />
                        }
                        {
                            'change-html' === selectedAction
                            &&
                            <FieldText
                                name="equipment-html"
                                value={props.action.options}
                                placeholder={ __wprm( 'Affiliate HTML' ) }
                                onChange={(group) => {
                                    const newAction = {
                                        ...props.action,
                                        options: group,
                                    }
                
                                    props.onActionChange(newAction);
                                }}
                            />
                        }
                    </div>
                </Fragment>
            }
        </>
    );
}
export default ActionsEquipment;
