import React from 'react';

import { IconOverrides } from 'Shared/Icon';
import ManageIcon from './icons';

/**
 * The shared icons as the Manage page's tables draw them: the old outlined pencil-in-a-square
 * becomes the Manage page's own edit pencil (table/icons.js), like the one that edits a parent
 * post, in its colours (shell.scss, .wprm-manage-edit-button). Only inside the table, so the
 * same icons elsewhere (the recipe editor, Settings, the old pages) stay as they are, and for the
 * cells of every table, those of the Premium plugin too (see IconOverrides in Shared/Icon).
 */
const MANAGE_ICONS = {
    pencil: {
        className: 'wprm-manage-edit-button',
        render: () => <ManageIcon type="edit" size={ 14 } />,
    },
};

const IconStyle = ( { children } ) => (
    <IconOverrides.Provider value={ MANAGE_ICONS }>
        { children }
    </IconOverrides.Provider>
);

export default IconStyle;
