import React, { Fragment } from 'react';
import { Editor, Range, Transforms } from 'slate';
import { useSlate } from 'slate-react'

import { __wprm } from 'Shared/Translations';
import DialogButton from 'Modal/general/DialogButton';

import { addInline } from '../actions';

const isBlockActive = ( editor, type ) => {
	const [inline] = Editor.nodes(editor, { match: n => n.type === type })
	return !!inline;
}

const ButtonBlock = (props) => {
	const editor = useSlate();
	const isActive = isBlockActive( editor, props.type );
	const label = 'link' === props.type ? __wprm( 'Link' ) : 'code' === props.type ? __wprm( 'HTML or Shortcode:' ) : 'temperature' === props.type ? __wprm( 'Temperature' ) : __wprm( 'Heading' );

	return (
		<Fragment>
			{
				isActive
				?
				<DialogButton
					aria-label={ label }
					data-tool={ props.type }
					className={ `wprm-admin-modal-toolbar-button wprm-admin-modal-toolbar-button-active${ props.labelled ? ' wprm-admin-modal-toolbar-button-labelled' : '' }` }
					onActivate={ (event) => {
						event.preventDefault();
						
						// For headings, convert to paragraph instead of unwrapping
						if ( props.type.startsWith('heading-') ) {
							const [match] = Editor.nodes(editor, {
								match: n => n.type === props.type,
							});
							
							if (match) {
								const [node, path] = match;
								// Convert heading to paragraph, preserving children
								Transforms.setNodes(editor, {
									type: 'paragraph',
								}, { at: path });
								// Remove the level property if it exists
								Transforms.unsetNodes(editor, 'level', { at: path });
							}
						} else {
							// For other block types (like links, code), unwrap as before
							Transforms.unwrapNodes(editor, { match: n => n.type === props.type });
						}
					}}
				>{ props.IconRemove() }</DialogButton>
				:
				<DialogButton
					aria-label={ label }
					data-tool={ props.type }
					className={ `wprm-admin-modal-toolbar-button${ props.labelled ? ' wprm-admin-modal-toolbar-button-labelled' : '' }` }
					onActivate={ async (event) => {
						event.preventDefault();

						const { selection } = editor;
						const isCollapsed = selection && Range.isCollapsed(selection);

						// Handle headings without prompt - toggle like bold/italic
						if ( props.type.startsWith('heading-') ) {
							if (isCollapsed) {
								// Find the block node at the selection
								const match = Editor.above(editor, {
									match: n => Editor.isBlock(editor, n),
								});
								
								if (match) {
									const [node, path] = match;
									// Just change the block type to the new heading level
									// This works whether it's already a heading or a paragraph
									Transforms.setNodes(editor, {
										type: props.type,
										level: parseInt(props.type.replace('heading-', ''), 10),
									}, { at: path });
								}
							} else {
								// For selected text, check if selection is already in a heading
								const [headingMatch] = Editor.nodes(editor, {
									match: n => n.type && n.type.startsWith('heading-'),
								});
								
								if (headingMatch) {
									// Selection is in a heading, just change its type
									const [node, path] = headingMatch;
									Transforms.setNodes(editor, {
										type: props.type,
										level: parseInt(props.type.replace('heading-', ''), 10),
									}, { at: path });
								} else {
									// Wrap selected text in heading
									let node = {
										type: props.type,
										level: parseInt(props.type.replace('heading-', ''), 10),
										children: [],
									};
									Transforms.wrapNodes(editor, node, { split: true })
									Transforms.collapse(editor, { edge: 'end' })
								}
							}
							return;
						}

						await addInline( editor, props.type );
					}}
				>{ props.IconAdd() }</DialogButton>
			}
		</Fragment>
	);
}
export default ButtonBlock;