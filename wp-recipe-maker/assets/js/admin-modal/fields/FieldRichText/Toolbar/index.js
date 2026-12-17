import React, { Fragment, useContext, useMemo } from 'react';
import { Editor, Range, Transforms } from 'slate';
import { ReactEditor, useFocused, useSlate, useSlateSelection, useSlateStatic } from 'slate-react';

import Icon from 'Shared/Icon';
import { __wprm } from 'Shared/Translations';

import ModalToolbar, { FieldToolbarContext } from '../../../general/Toolbar';
import ButtonAffiliateLink from './ButtonAffiliateLink';
import ButtonBlock from './ButtonBlock';
import ButtonCharacter from './ButtonCharacter';
import ButtonMark from './ButtonMark';
import ButtonWrap from './ButtonWrap';
import FieldToolbar from './FieldToolbar';
import ToolbarAffiliateLink from './ToolbarAffiliateLink';
import ToolbarInlineIngredient from './ToolbarInlineIngredient';
import ToolbarLink from './ToolbarLink';
import ToolbarTemperature from './ToolbarTemperature';
import ToolbarSuggest from './ToolbarSuggest';
import ToolbarMenu from './ToolbarMenu';
import ToolbarContext from './ToolbarContext';
import { useSnippets } from '../../../recipe/snippets';
import keepSelectionVisible from '../../../general/keep-selection';
import { getSelectionHtml, moveAfterIngredient, SPECIAL_CHARACTERS } from '../actions';
import { getSelectionNotesHtml, isListActive, syncSelection, toggleList } from '../../FieldNotes/withNotes';

// The characters used most stay one click away; the rest are in the Characters menu.
export const QUICK_CHARACTERS = [ '½', '⅓', '⅔', '¼', '¾', '°' ];

// Types the "@" that opens the list of ingredients, after a space when the cursor follows a word.
const typeIngredientTrigger = ( editor ) => {
	if ( ! editor.selection ) {
		return;
	}

	// Not inside an ingredient that's already there.
	moveAfterIngredient( editor );

	const block = Editor.above( editor, { match: ( node ) => Editor.isBlock( editor, node ) } );
	const before = block ? Editor.string( editor, { anchor: Editor.start( editor, block[ 1 ] ), focus: Range.start( editor.selection ) } ) : '';

	if ( '' !== before && ! /\s$/.test( before ) ) {
		Editor.insertText( editor, ' ' );
	}
	Editor.insertText( editor, '@' );
};

const Toolbar = (props) => {
	const snippets = useSnippets();
	const snippetEditor = useSlateStatic();
	// Saving a snippet needs selected text, so only offer it while there is some.
	const selection = useSlateSelection();
	const hasSelection = !! selection && ! Range.isCollapsed( selection );
	// Get editor and extract plain text for suggestions (much faster than serializing HTML).
	let editor;
	let value = '';
	if ( 'ingredient-unit' === props.type || 'ingredient' === props.type || 'equipment' === props.type ) {
		editor = useSlate();
		// Use useMemo to only recalculate when editor content actually changes.
		// Extract plain text instead of full HTML for better performance.
		value = useMemo(() => {
			return Editor.string(editor, []);
		}, [editor.children]);
	}

	// At the field in the windows outside the recipe editor, and compact there (general/Toolbar.js).
	const atField = useContext( FieldToolbarContext );

	// Only show when focussed (needs to be after useSlate()).
	const focused = useFocused();
	if ( ! focused ) {
		return null;
	}

	// What a field doesn't take is greyed out, so every button keeps its place.
	let hideStyling = false;
	let hideLink = false;
	let showHeading = false;

	// Notes take lists and images, and no elements of their own like a temperature.
	const isNotes = 'notes' === props.type;
	const selectionHtml = () => ( isNotes ? getSelectionNotesHtml( snippetEditor ) : getSelectionHtml( snippetEditor ) );
	// The name prompt takes focus: keep showing what is being saved until it closes.
	const saveSnippet = () => {
		let release = () => {};
		try { release = keepSelectionVisible( ReactEditor.toDOMRange( snippetEditor, snippetEditor.selection ) ); } catch ( e ) {}
		snippets.saveSelection( selectionHtml(), release );
	};

	if ( 'none' === props.type ) {
		return null;
	}

	switch( props.type ) {
		case 'no-styling':
			hideStyling = true;
			break;
		case 'no-link':
			hideLink = true;
			break;
		case 'ingredient-unit':
			if ( ! wprm_admin.addons.premium ) {
				hideLink = true;
			}
			break;
		case 'equipment':
		case 'ingredient':
			hideLink = true;
			break;
		case 'list':
			showHeading = true;
			break;
	}

	const labelled = ( type, title, label ) => () => (
		<Fragment>
			<Icon type={ type } title={ title } />
			<span className="wprm-admin-modal-toolbar-button-label">{ label }</span>
		</Fragment>
	);

	// Bulleted and numbered lists, for Notes.
	const listButtons = [ [ 'bulleted-list', 'list-bulleted', __wprm( 'Bulleted list' ) ], [ 'numbered-list', 'list-numbered', __wprm( 'Numbered list' ) ] ].map( ( [ type, icon, title ] ) => (
		<span
			key={ type }
			data-tool={ type }
			role="button"
			aria-label={ title }
			aria-pressed={ isNotes ? isListActive( snippetEditor, type ) : undefined }
			className={ `wprm-admin-modal-toolbar-button${ isNotes && isListActive( snippetEditor, type ) ? ' wprm-admin-modal-toolbar-button-active' : '' }` }
			onMouseDown={ ( event ) => {
				event.preventDefault();
				if ( isNotes ) {
					syncSelection( snippetEditor );
					toggleList( snippetEditor, type );
				}
			} }
		><Icon type={ icon } title={ title } /></span>
	) );

	const linkButtons = (
		<Fragment>
			<ButtonBlock
				type="link"
				IconAdd={ () => <Icon type="link" title={ __wprm( 'Add Link' ) } /> }
				IconRemove={ () => <Icon type="unlink" title={ __wprm( 'Remove Link' ) } /> }
			/>
			<ButtonAffiliateLink />
		</Fragment>
	);

	// An image from the media library, for Notes.
	const imageButton = ( label ) => (
		<span
			data-tool="image"
			role="button"
			aria-label={ __wprm( 'Add image' ) }
			className={ `wprm-admin-modal-toolbar-button${ label ? ' wprm-admin-modal-toolbar-button-labelled' : '' }` }
			onMouseDown={ ( event ) => {
				event.preventDefault();
				if ( isNotes && props.onInsertImage ) {
					props.onInsertImage();
				}
			} }
		>
			<Icon type="photo" title={ __wprm( 'Add image' ) } />
			{ label && <span className="wprm-admin-modal-toolbar-button-label">{ label }</span> }
		</span>
	);

	// An HTML block of its own, for Notes: it is written in a box that opens where it will go.
	const htmlBlockButton = ( label ) => (
		<span
			data-tool="html-block"
			role="button"
			aria-label={ __wprm( 'Add HTML block' ) }
			className={ `wprm-admin-modal-toolbar-button${ label ? ' wprm-admin-modal-toolbar-button-labelled' : '' }` }
			onMouseDown={ ( event ) => {
				event.preventDefault();
				if ( isNotes && props.onInsertHtml ) {
					props.onInsertHtml();
				}
			} }
		>
			<Icon type="code" title={ __wprm( 'Add HTML block' ) } />
			{ label && <span className="wprm-admin-modal-toolbar-button-label">{ label }</span> }
		</span>
	);

	const headingButtons = [ 1, 2, 3, 4, 5, 6 ].map( ( level ) => (
		<ButtonBlock
			key={ level }
			type={ `heading-${ level }` }
			IconAdd={ () => <Icon type={ `heading-${ level }` } title={ `H${ level }` } /> }
			IconRemove={ () => <Icon type={ `heading-${ level }` } title={ `${ __wprm( 'Remove' ) } H${ level }` } /> }
		/>
	) );

	// The compact toolbar at the field: only what a summary, a note or a text in a list takes.
	// Bold, italic, underline, lists for Notes, link, characters, and the rest under "⋯"
	// (with Notes' image there, so the toolbar stays as small).
	if ( atField ) {
		return (
			<FieldToolbar>
				<ToolbarContext>
					<ToolbarAffiliateLink/>
					<ToolbarLink/>
				</ToolbarContext>
				<div className="wprm-admin-modal-toolbar-buttons">
					<span className="wprm-admin-modal-toolbar-group">
						<ButtonMark {...props} disabled={ hideStyling } type="bold" title={ __wprm( 'Bold' ) } />
						<ButtonMark {...props} disabled={ hideStyling } type="italic" title={ __wprm( 'Italic' ) } />
						<ButtonMark {...props} disabled={ hideStyling } type="underline" title={ __wprm( 'Underline' ) } />
					</span>
					{ isNotes && <span className="wprm-admin-modal-toolbar-group">{ listButtons }</span> }
					{ ! hideLink && <span className="wprm-admin-modal-toolbar-group">{ linkButtons }</span> }
					<span className="wprm-admin-modal-toolbar-group">
						<ToolbarMenu label="Ω" title={ __wprm( 'Characters' ) } tool="characters" grid>
							{ SPECIAL_CHARACTERS.map( ( { character } ) => <ButtonCharacter key={ character } character={ character } /> ) }
						</ToolbarMenu>
						<ToolbarMenu label="⋯" title={ __wprm( 'More formatting' ) } tool="more" noCaret>
							{ isNotes && props.onInsertImage && imageButton( __wprm( 'Add image' ) ) }
							{ isNotes && props.onInsertHtml && htmlBlockButton( __wprm( 'Add HTML block' ) ) }
							<ButtonMark {...props} disabled={ hideStyling } type="subscript" title={ __wprm( 'Subscript' ) } label={ __wprm( 'Subscript' ) } />
							<ButtonMark {...props} disabled={ hideStyling } type="superscript" title={ __wprm( 'Superscript' ) } label={ __wprm( 'Superscript' ) } />
							{
								// Notes take shortcodes as typed text.
								! isNotes
								&&
								<ButtonBlock
									type="code"
									labelled
									IconAdd={ labelled( 'code', __wprm( 'Add HTML or Shortcode' ), __wprm( 'HTML or shortcode' ) ) }
									IconRemove={ labelled( 'code', __wprm( 'Remove HTML or Shortcode' ), __wprm( 'HTML or shortcode' ) ) }
								/>
							}
							{ showHeading && <span className="wprm-admin-modal-toolbar-menu-row">{ headingButtons }</span> }
							{
								// Last: the whole of Notes as text, for what the editor has no button for.
								isNotes && props.onEditHtml
								&&
								<span
									data-tool="html"
									role="button"
									aria-label={ __wprm( 'Edit as HTML' ) }
									className="wprm-admin-modal-toolbar-button wprm-admin-modal-toolbar-button-labelled"
									onMouseDown={ ( event ) => {
										event.preventDefault();
										props.onEditHtml();
									} }
								>
									<Icon type="code" title={ __wprm( 'Edit as HTML' ) } />
									<span className="wprm-admin-modal-toolbar-button-label">{ __wprm( 'Edit as HTML' ) }</span>
								</span>
							}
						</ToolbarMenu>
					</span>
				</div>
			</FieldToolbar>
		);
	}

	return (
		<ModalToolbar>
			<ToolbarContext underField={ 'ingredient-unit' === props.type || 'ingredient' === props.type || 'equipment' === props.type }>
				<ToolbarAffiliateLink/>
				<ToolbarLink/>
				<ToolbarTemperature/>
				<ToolbarInlineIngredient/>
				{
					( 'ingredient-unit' === props.type || 'ingredient' === props.type || 'equipment' === props.type )
					&&
					<ToolbarSuggest
						editor={ editor }
						value={ value }
						language={ props.language }
						quantity={ props.suggestionQuantity }
						onSelect={ (suggestion) => {
							// Select all, delete and insert.
							Transforms.deselect( editor );
	                        Transforms.select( editor, {
	                            path: [0,0],
	                            offset: 0,
	                        });
	                        Transforms.move( editor, {
	                            unit: 'line',
	                            edge: 'end',
	                        });
							Transforms.delete(editor);
							Editor.insertText( editor, suggestion.name );
							if ( props.onSelectSuggestion ) {
								props.onSelectSuggestion( suggestion );
							}
						}}
						type={ props.type }
					/>
				}
			</ToolbarContext>
			<div className="wprm-admin-modal-toolbar-buttons">
				<span className="wprm-admin-modal-toolbar-group">
					<ButtonMark {...props} disabled={ hideStyling } type="bold" title={ __wprm( 'Bold' ) } />
					<ButtonMark {...props} disabled={ hideStyling } type="italic" title={ __wprm( 'Italic' ) } />
					<ButtonMark {...props} disabled={ hideStyling } type="underline" title={ __wprm( 'Underline' ) } />
					<ButtonMark {...props} disabled={ hideStyling } type="subscript" title={ __wprm( 'Subscript' ) } />
					<ButtonMark {...props} disabled={ hideStyling } type="superscript" title={ __wprm( 'Superscript' ) } />
				</span>
				<span className={ `wprm-admin-modal-toolbar-group${ isNotes ? '' : ' wprm-admin-modal-toolbar-group-disabled' }` } aria-disabled={ ! isNotes || undefined }>
					{ listButtons }
					{ imageButton() }
					{ htmlBlockButton() }
				</span>
				{
					showHeading && (
						<span className="wprm-admin-modal-toolbar-group">
							{ headingButtons }
						</span>
					)
				}
				<span className={ `wprm-admin-modal-toolbar-group${ hideLink ? ' wprm-admin-modal-toolbar-group-disabled' : '' }` } aria-disabled={ hideLink || undefined }>
					{ linkButtons }
				</span>
				{
					'roundup' !== props.type
					&&
					<Fragment>
						<span className="wprm-admin-modal-toolbar-group">
							<ButtonWrap
								tool="clock"
								labelled
								before="[timer minutes=0]"
								after="[/timer]"
								Icon={ labelled( 'clock', __wprm( 'Add Timer Shortcode' ), __wprm( 'Timer' ) ) }
							/>
							{
								isNotes
								?
								<span className="wprm-admin-modal-toolbar-button wprm-admin-modal-toolbar-button-labelled wprm-admin-modal-toolbar-button-disabled" data-tool="temperature" aria-disabled="true">
									<Icon type="temperature" />
									<span className="wprm-admin-modal-toolbar-button-label">{ __wprm( 'Temperature' ) }</span>
								</span>
								:
								<ButtonBlock
									type="temperature"
									labelled
									IconAdd={ labelled( 'temperature', __wprm( 'Add Temperature' ), __wprm( 'Temperature' ) ) }
									IconRemove={ labelled( 'temperature', __wprm( 'Remove Temperature' ), __wprm( 'Temperature' ) ) }
								/>
							}
							{
								// Steps take the recipe's ingredients: the button types the "@" that lists them.
								'roundup' !== props.type && 'list' !== props.type
								&&
								<span
									data-tool="ingredient"
									aria-disabled={ ! props.isInstruction || undefined }
									className={ `wprm-admin-modal-toolbar-button wprm-admin-modal-toolbar-button-labelled${ props.isInstruction ? '' : ' wprm-admin-modal-toolbar-button-disabled' }` }
									onMouseDown={ ( event ) => {
										event.preventDefault();
										if ( props.isInstruction ) {
											typeIngredientTrigger( snippetEditor );
										}
									} }
								>
									<span className="wprm-admin-modal-toolbar-button-at" aria-hidden="true">@</span>
									<span className="wprm-admin-modal-toolbar-button-label">{ __wprm( 'Ingredient' ) }</span>
								</span>
							}
						</span>
						<span className="wprm-admin-modal-toolbar-group">
							<span className="wprm-admin-modal-toolbar-quick-characters">
								{ QUICK_CHARACTERS.map( ( character ) => <ButtonCharacter key={ character } character={ character } /> ) }
							</span>
							<ToolbarMenu label={ __wprm( 'Characters' ) } tool="characters" grid>
								{ SPECIAL_CHARACTERS.map( ( { character } ) => <ButtonCharacter key={ character } character={ character } /> ) }
							</ToolbarMenu>
						</span>
					</Fragment>
				}
				<span className="wprm-admin-modal-toolbar-group">
					{
						// Notes take shortcodes as typed text.
						isNotes
						&&
						<span className="wprm-admin-modal-toolbar-button wprm-admin-modal-toolbar-button-text wprm-admin-modal-toolbar-button-disabled" data-tool="shortcode" aria-disabled="true">{ __wprm( 'Shortcode' ) }<span className="wprm-admin-modal-toolbar-caret" aria-hidden="true" /></span>
					}
					{
					! isNotes
					&&
					<ToolbarMenu label={ __wprm( 'Shortcode' ) } tool="shortcode">
						<ButtonBlock
							type="code"
							labelled
							IconAdd={ labelled( 'code', __wprm( 'Add HTML or Shortcode' ), __wprm( 'HTML or shortcode' ) ) }
							IconRemove={ labelled( 'code', __wprm( 'Remove HTML or Shortcode' ), __wprm( 'HTML or shortcode' ) ) }
						/>
						{
							'roundup' !== props.type
							&&
							<ButtonWrap
								tool="adjustable"
								labelled
								before="[adjustable]"
								after="[/adjustable]"
								Icon={ labelled( 'adjustable', __wprm( 'Add Adjustable Shortcode' ), __wprm( 'Adjustable amount' ) ) }
							/>
						}
						{
							'roundup' !== props.type && props.isInstruction && wprm_admin.addons.premium
							&&
							<ButtonWrap
								tool="pan-size"
								labelled
								before="[wprm-pan-size]"
								Icon={ labelled( 'pan-size', __wprm( 'Insert adjustable pan size' ), __wprm( 'Adjustable pan size' ) ) }
							/>
						}
					</ToolbarMenu>
					}
					{
						snippets && props.canSaveSnippet && hasSelection
						&&
						<button type="button" className="wprm-admin-modal-toolbar-button wprm-admin-modal-toolbar-button-text" onMouseDown={ ( event ) => {
							event.preventDefault();
							saveSnippet();
						} } onClick={ ( event ) => {
							if ( 0 === event.detail ) { saveSnippet(); }
						} }>{ __wprm( 'Save as snippet' ) }</button>
					}
				</span>
			</div>
		</ModalToolbar>
	);
}
export default Toolbar;
