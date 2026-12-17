import React from 'react';
import { useSlate } from 'slate-react'

import { wrapSelection } from '../actions';

const ButtonWrap = (props) => {
	const editor = useSlate();

	return (
		<span
			data-tool={ props.tool }
			className={ `wprm-admin-modal-toolbar-button${ props.labelled ? ' wprm-admin-modal-toolbar-button-labelled' : '' }` }
			onMouseDown={ (event) => {
				event.preventDefault();
				
				wrapSelection(
					editor,
					props.hasOwnProperty( 'before' ) ? props.before : '',
					props.hasOwnProperty( 'after' ) ? props.after : ''
				);
			}}
		>{ props.Icon() }</span>
	);
}
export default ButtonWrap;