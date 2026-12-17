import React from 'react';
import { Editor, Transforms } from 'slate';
import { useSlate } from 'slate-react'

import { __wprm } from 'Shared/Translations';
import Icon from 'Shared/Icon';
import Spacer from './Spacer';
import DialogIcon from 'Modal/general/DialogIcon';
import { promptDialog } from 'Modal/general/Dialog';

const editHref = async ( editor, block ) => {
	const link = block[0];
	const selection = editor.selection;

	const href = await promptDialog( { label: __wprm( 'Enter the URL of the link:' ), value: link.url } );
	if ( selection ) { Transforms.select( editor, selection ); }
	if ( href ) {
		editNode( editor, block, 'url', href );
	} else if ( '' === href ) {
		Transforms.unwrapNodes(editor, { match: n => n.type === 'link' });
	}
}

const toggleCheckbox = ( editor, block, field ) => {
	const link = block[0];
	const currentValue = link.hasOwnProperty( field ) ? link[field] : false;

	editNode( editor, block, field, ! currentValue );
}

const editNode = ( editor, block, field, value ) => {
	const link = block[0];
	const path = block[1];

	const properties = {
		[field]: link[field],
	};

	const newProperties = {
		[field]: value,
	}

	editor.apply({
		type: 'set_node',
		path,
		properties,
		newProperties,
	});
};
 
const ToolbarLink = (props) => {
	const editor = useSlate();
	const [block] = Editor.nodes(editor, { match: n => n.type === 'link' })
	if ( ! block ) {
		return null;
	}

	const link = block[0];

	return (
		<div className="wprm-admin-modal-toolbar-link">
			<DialogIcon
				label={ __wprm( 'Link' ) }
				type="link"
				onClick={() => editHref( editor, block ) }
			/>
			<span
				className="wprm-admin-modal-toolbar-link-value"
				onMouseDown={ () => editHref( editor, block ) }
			>
				{ link.url }
			</span>
			<Spacer />
			<Icon
				type={ link.newTab ? 'checkbox-checked' : 'checkbox-empty' }
				label={ __wprm( 'Open in new tab' ) }
				pressed={ !! link.newTab }
				onClick={() => toggleCheckbox( editor, block, 'newTab' ) }
			/>
			<span
				className="wprm-admin-modal-toolbar-link-value"
				onMouseDown={ () => toggleCheckbox( editor, block, 'newTab' ) }
			>{ __wprm( 'Open in new tab' ) }</span>
			<Spacer />
			<Icon
				type={ link.noFollow ? 'checkbox-checked' : 'checkbox-empty' }
				label={ __wprm( 'Use nofollow' ) }
				pressed={ !! link.noFollow }
				onClick={() => toggleCheckbox( editor, block, 'noFollow' ) }
			/>
			<span
				className="wprm-admin-modal-toolbar-link-value"
				onMouseDown={ () => toggleCheckbox( editor, block, 'noFollow' ) }
			>{ __wprm( 'Use nofollow' ) }</span>
			<Spacer />
			<Icon
				type={ link.sponsored ? 'checkbox-checked' : 'checkbox-empty' }
				label={ __wprm( 'Use sponsored' ) }
				pressed={ !! link.sponsored }
				onClick={() => toggleCheckbox( editor, block, 'sponsored' ) }
			/>
			<span
				className="wprm-admin-modal-toolbar-link-value"
				onMouseDown={ () => toggleCheckbox( editor, block, 'sponsored' ) }
			>{ __wprm( 'Use sponsored' ) }</span>
		</div>
	);
}
export default ToolbarLink;