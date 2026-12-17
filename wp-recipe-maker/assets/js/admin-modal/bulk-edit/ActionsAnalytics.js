import React from 'react';

import ActionChoices from './ActionChoices';
import { __wprm } from 'Shared/Translations';
 
const ActionsAnalytics = (props) => {
    const selectedAction = props.action ? props.action.type : false;
    const actionOptions = [
        { value: 'delete', label: __wprm( 'Delete Actions' ), default: false },
        { value: 'export_csv', label: __wprm( 'Export to CSV' ), default: false },
    ];

    return <ActionChoices options={ actionOptions } value={ selectedAction } onSelect={ props.onSelectAction } />;
}
export default ActionsAnalytics;
