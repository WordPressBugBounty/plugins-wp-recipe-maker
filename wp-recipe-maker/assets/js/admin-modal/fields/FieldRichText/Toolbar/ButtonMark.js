import React from 'react';
import { useSlate } from 'slate-react'

import Icon from 'Shared/Icon';

const ButtonMark = (props) => {
	const editor = useSlate();
	const isActive = props.isMarkActive( editor, props.type );

	return (
		<span
			data-tool={ props.type }
			aria-disabled={ props.disabled || undefined }
			className={ `wprm-admin-modal-toolbar-button${isActive ? ' wprm-admin-modal-toolbar-button-active' : ''}${ props.disabled ? ' wprm-admin-modal-toolbar-button-disabled' : '' }${ props.label ? ' wprm-admin-modal-toolbar-button-labelled' : '' }` }
			onMouseDown={ (event) => {
				event.preventDefault();
				if ( ! props.disabled ) {
					props.toggleMark( editor, props.type );
				}
			}}
		>
			<Icon
				type={ props.type }
				title={ props.title }
			/>
			{ /* Named next to the icon, in a menu. */ }
			{ props.label && <span className="wprm-admin-modal-toolbar-button-label">{ props.label }</span> }
		</span>
	);
}
export default ButtonMark;