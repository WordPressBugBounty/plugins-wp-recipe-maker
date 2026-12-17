import React from 'react';

import ActionChoices from './ActionChoices';
import { __wprm } from 'Shared/Translations';
 
const ActionsCollection = (props) => {
    const selectedAction = props.action ? props.action.type : false;
    const actionOptions = [
        { value: 'reload', label: __wprm( 'Reload Recipes' ), default: false },
        { value: 'delete', label: __wprm( 'Delete Saved Collections' ), default: false },
    ];

    return <ActionChoices options={ actionOptions } value={ selectedAction } onSelect={ props.onSelectAction } />;
}
export default ActionsCollection;
