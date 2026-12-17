import React, { Fragment } from 'react';

import FieldDropdown from '../fields/FieldDropdown';
import ActionChoices from './ActionChoices';
import { __wprm } from 'Shared/Translations';
import { ideaStatusOptions } from 'Shared/Ideas';

const actionOptions = [
    { value: 'change-status', label: __wprm( 'Change Idea Status' ), default: 'idea' },
    { value: 'delete', label: __wprm( 'Delete Ideas' ), default: false },
];

const ActionsIdea = ( props ) => {
    const selectedAction = props.action ? props.action.type : false;

    return (
        <>
            <ActionChoices options={ actionOptions } value={ selectedAction } onSelect={ props.onSelectAction } />
            {
                selectedAction && false !== props.action.options
                &&
                <Fragment>
                    <div className="wprm-admin-modal-bulk-edit-options">
                        {
                            'change-status' === selectedAction
                            &&
                            <FieldDropdown
                                options={ ideaStatusOptions }
                                custom={{ 'aria-label': __wprm( 'Status' ) }}
                                value={ props.action.options }
                                onChange={ ( options ) => {
                                    props.onActionChange( {
                                        ...props.action,
                                        options,
                                    } );
                                } }
                                width={ 300 }
                            />
                        }
                    </div>
                </Fragment>
            }
        </>
    );
};

export default ActionsIdea;
