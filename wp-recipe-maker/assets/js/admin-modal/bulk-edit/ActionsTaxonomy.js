import React from 'react';

import ActionChoices from './ActionChoices';
import { __wprm } from 'Shared/Translations';
 
const ActionsTaxonomy = (props) => {
    const selectedAction = props.action ? props.action.type : false;
    const actionOptions = [
        { value: 'export', label: __wprm( 'Export Terms' ), describe: __wprm( 'As a file you can import on another site.' ), default: false, required: 'premium' },
        { value: 'delete', label: __wprm( 'Delete Terms' ), default: false },
    ];

    return <ActionChoices options={ actionOptions } value={ selectedAction } onSelect={ props.onSelectAction } />;
}
export default ActionsTaxonomy;
