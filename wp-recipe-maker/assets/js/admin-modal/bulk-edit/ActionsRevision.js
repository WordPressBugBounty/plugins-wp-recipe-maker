import React from 'react';

import ActionChoices from './ActionChoices';
import { __wprm } from 'Shared/Translations';
 
const ActionsRating = (props) => {
    const selectedAction = props.action ? props.action.type : false;
    const actionOptions = [
        { value: 'delete', label: __wprm( 'Delete Revisions' ), default: false },
    ];

    return <ActionChoices options={ actionOptions } value={ selectedAction } onSelect={ props.onSelectAction } />;
}
export default ActionsRating;
