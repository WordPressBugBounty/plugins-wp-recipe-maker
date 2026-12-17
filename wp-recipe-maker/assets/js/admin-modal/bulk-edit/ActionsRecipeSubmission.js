import React from 'react';

import ActionChoices from './ActionChoices';
import { __wprm } from 'Shared/Translations';
 
const ActionsRecipeSubmission = (props) => {
    const selectedAction = props.action ? props.action.type : false;
    const actionOptions = [
        { value: 'approve', label: __wprm( 'Approve' ), default: false },
        { value: 'approve-add-post', label: __wprm( 'Approve & Add to Post' ), default: false },
        { value: 'delete', label: __wprm( 'Delete' ), default: false },
    ];

    return <ActionChoices options={ actionOptions } value={ selectedAction } onSelect={ props.onSelectAction } />;
}
export default ActionsRecipeSubmission;
