import React from 'react';
import Icon from 'Shared/Icon';

// An icon that opens a dialog. Icon itself renders a named button for anything with onClick,
// so this only keeps the label falling back to the tooltip for older callers.
export default function DialogIcon( props ) {
    return <Icon { ...props } label={ props.label || props.title } />;
}
