import React from 'react';

import ActionChoices from './ActionChoices';
import { __wprm } from 'Shared/Translations';
 
const ActionsIngredientUnit = (props) => {
    const selectedAction = props.action ? props.action.type : false;
    const actionOptions = [
        { value: 'delete', label: __wprm( 'Delete Units' ), default: false },
    ];

    return <ActionChoices options={ actionOptions } value={ selectedAction } onSelect={ props.onSelectAction } />;
}
export default ActionsIngredientUnit;
