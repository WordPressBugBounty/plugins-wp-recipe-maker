import React, { createContext, Fragment, useContext, useEffect, useRef, useState } from 'react';
import { Transforms } from 'slate';
import { ReactEditor, useSelected, useSlateStatic } from 'slate-react';

import { __wprm } from 'Shared/Translations';

import Media from '../../general/Media';
import { Element as InlineElement } from '../FieldRichText/nodes';
import { getImage, getImageHtml, summarizeHtml } from './notes-html';
import { getTextPointFrom } from './withNotes';

/**
 * The image an attachment of the media library gives a note: its large size when it has
 * one, so notes don't load an original of several megabytes.
 *
 * @param {Object} attachment Attachment, as the media library gives it.
 * @return {string} HTML of the image's block.
 */
export const getAttachmentHtml = ( attachment ) => {
    const sizes = attachment.sizes || {};
    const size = sizes.large ? 'large' : 'full';
    const file = sizes[ size ] || attachment;

    return getImageHtml( {
        id: attachment.id,
        url: file.url || attachment.url,
        alt: attachment.alt || '',
        width: file.width,
        height: file.height,
        size,
    } );
};

/**
 * Registers the HTML an open block source holds and hasn't been put in the notes yet, with
 * the edit session of the window (recipe/editing/flush.js). Called with a function that puts
 * it in the notes, as "Done" does; returns a function that unregisters it. Null without an
 * edit session.
 */
export const NotesSourceDraftContext = createContext( null );

/**
 * The open composer of a new HTML block (index.js), null without one: { host, node }. It
 * shows right after the top-level block `host`, where the block will go.
 */
export const NotesComposerContext = createContext( null );

/**
 * The text box an HTML block is written in, with Done and Cancel. Escape cancels, from the
 * text box and from both buttons, and doesn't reach the window.
 *
 * @param {Object}   props
 * @param {string}   props.value       HTML.
 * @param {Function} props.onChange    Called with the HTML.
 * @param {Function} props.onDone      Done.
 * @param {Function} props.onCancel    Cancel and Escape.
 * @param {string}   props.label       Label of the text box.
 * @param {string}   props.placeholder Optional.
 * @param {Object}   props.inputRef    Optional. Ref of the text box.
 * @param {boolean}  props.autoFocus   Optional.
 */
const HtmlSource = ( { value, onChange, onDone, onCancel, label, placeholder, inputRef, autoFocus } ) => (
    <div
        className="wprm-notes-block-source"
        onKeyDown={ ( e ) => {
            if ( 'Escape' === e.key ) {
                e.preventDefault();
                e.stopPropagation();
                onCancel();
            }
        } }
    >
        <textarea
            ref={ inputRef }
            autoFocus={ autoFocus }
            aria-label={ label }
            placeholder={ placeholder }
            rows={ Math.min( 12, Math.max( 3, value.split( '\n' ).length + 1 ) ) }
            value={ value }
            onChange={ ( e ) => onChange( e.target.value ) }
        />
        <div className="wprm-notes-block-actions">
            <button type="button" className="button button-primary button-small" onClick={ onDone }>{ __wprm( 'Done' ) }</button>
            <button type="button" className="button-link" onClick={ onCancel }>{ __wprm( 'Cancel' ) }</button>
            <span className="wprm-notes-block-hint">{ __wprm( 'Kept exactly as written here.' ) }</span>
        </div>
    </div>
);

/**
 * A new HTML block, before it is one: written here, outside the notes, and added with Done
 * (index.js). Its text lives in `open`, so it survives moving to another spot.
 *
 * @param {Object}   props
 * @param {Object}   props.open    The open composer: { draft, focus, input }.
 * @param {Function} props.onDraft Called with the text.
 * @param {Function} props.onClose Called with the HTML to add: '' for nothing.
 */
export const HtmlComposer = ( { open, onDraft, onClose } ) => {
    const editor = useSlateStatic();
    const [ draft, setDraft ] = useState( () => open.draft );
    const inputRef = useRef( null );

    // Rendered after a block the editor knows already, so focus can move here right away.
    // The editor lets go first: otherwise it still counts itself focused (its toolbar stays)
    // and puts the cursor back in the notes on its next update, taking focus from here.
    useEffect( () => {
        open.input = inputRef.current;
        if ( open.focus && inputRef.current ) {
            open.focus = false;
            ReactEditor.blur( editor );
            inputRef.current.focus();
        }

        return () => {
            if ( inputRef.current === open.input ) {
                open.input = null;
            }
        };
    }, [] );

    return (
        <div className="wprm-notes-block wprm-notes-composer" contentEditable={ false } data-notes-composer="">
            <HtmlSource
                value={ draft }
                onChange={ ( value ) => {
                    setDraft( value );
                    onDraft( value );
                } }
                onDone={ () => onClose( draft ) }
                onCancel={ () => onClose( '' ) }
                label={ __wprm( 'HTML block' ) }
                placeholder={ __wprm( 'Like a table, an embed or a shortcode' ) }
                inputRef={ inputRef }
            />
        </div>
    );
};

/**
 * HTML the editor doesn't know, kept exactly as it is (plan section 20, item 27). An image
 * shows as a picture; anything else as one line of its source. Its HTML can be edited in
 * place; without any left the block is removed.
 */
const HtmlBlock = ( { attributes, children, element } ) => {
    const editor = useSlateStatic();
    const selected = useSelected();
    const [ draft, setDraft ] = useState( null );
    const image = getImage( element.html );

    const path = () => ReactEditor.findPath( editor, element );
    const remove = () => Transforms.removeNodes( editor, { at: path() } );
    // After closing the source, the cursor goes on in the editor: at the first spot to type at
    // after the block, or after where it was when it went. Other HTML blocks are passed.
    const backToEditor = ( removed ) => {
        const index = path()[ 0 ];
        setTimeout( () => {
            try {
                Transforms.select( editor, getTextPointFrom( editor, removed ? index : index + 1 ) );
                ReactEditor.focus( editor );
            } catch ( e ) {
                // The notes changed in the meantime: nowhere to go back to.
            }
        }, 0 );
    };

    const update = ( html ) => {
        if ( '' === html.trim() ) {
            remove();
        } else if ( html !== element.html ) {
            Transforms.setNodes( editor, { html }, { at: path() } );
        }
    };
    // Put the open source in the notes: what "Done" does, and what saving, closing or Undo
    // does with a changed source (without moving the cursor).
    const commit = () => {
        update( draft );
        setDraft( null );
    };
    const done = () => {
        backToEditor( '' === draft.trim() );
        commit();
    };
    const cancel = () => {
        backToEditor( false );
        setDraft( null );
    };

    // A changed source is an edit of the notes: Save is offered, saving or closing puts it in
    // the notes as "Done" would, so it is saved, or closing asks before losing it.
    const registerSourceDraft = useContext( NotesSourceDraftContext );
    const doneRef = useRef( commit );
    doneRef.current = commit;
    const sourceChanged = null !== draft && draft !== element.html;

    useEffect( () => {
        if ( ! sourceChanged || ! registerSourceDraft ) {
            return undefined;
        }

        return registerSourceDraft( () => doneRef.current() );
    }, [ sourceChanged, registerSourceDraft ] );

    let content;
    if ( null !== draft ) {
        content = (
            <HtmlSource
                autoFocus
                value={ draft }
                onChange={ setDraft }
                onDone={ done }
                onCancel={ cancel }
                label={ __wprm( 'HTML of this block' ) }
            />
        );
    } else if ( image ) {
        content = (
            <div className="wprm-notes-block-image">
                <img src={ image.src } alt={ image.alt } />
                <span className="wprm-notes-block-actions">
                    <span className="wprm-notes-block-name">{ image.name }</span>
                    { ' · ' }
                    <button type="button" className="button-link" onClick={ () => Media.selectImage( ( attachment ) => update( getAttachmentHtml( attachment ) ) ) }>{ __wprm( 'Change' ) }</button>
                    { ' · ' }
                    <button type="button" className="button-link" onClick={ remove }>{ __wprm( 'Remove' ) }</button>
                </span>
            </div>
        );
    } else {
        content = (
            <div className="wprm-notes-block-html">
                <span className="wprm-notes-block-badge">HTML</span>
                <code>{ summarizeHtml( element.html ) }</code>
                <span className="wprm-notes-block-actions">
                    <button type="button" className="button-link" onClick={ () => setDraft( element.html ) }>{ __wprm( 'Edit' ) }</button>
                    { ' · ' }
                    <button type="button" className="button-link" onClick={ remove }>{ __wprm( 'Remove' ) }</button>
                </span>
            </div>
        );
    }

    return (
        <div
            { ...attributes }
            className={ `wprm-notes-block${ selected ? ' wprm-notes-block-selected' : '' }` }
            data-notes-block={ image ? 'image' : 'html' }
        >
            <div contentEditable={ false }>{ content }</div>
            { children }
        </div>
    );
};

const renderNotesElement = ( props ) => {
    const { attributes, children, element } = props;

    switch ( element.type ) {
        case 'html':
            return <HtmlBlock { ...props } />;
        case 'bulleted-list':
            return <ul { ...attributes }>{ children }</ul>;
        case 'numbered-list':
            return <ol { ...attributes }>{ children }</ol>;
        case 'list-item':
            return <li { ...attributes }>{ children }</li>;
        default:
            // Paragraphs, headings and links are those of every rich text field.
            return <InlineElement { ...props } />;
    }
};

/**
 * A block or inline element of the Notes editor. The composer of a new HTML block shows
 * right after the top-level block it goes after, outside the notes themselves.
 */
export const NotesElement = ( props ) => {
    const composer = useContext( NotesComposerContext );
    const content = renderNotesElement( props );

    if ( composer && composer.host === props.element ) {
        return <Fragment>{ content }{ composer.node }</Fragment>;
    }

    return content;
};

export const NotesLeaf = ( { attributes, children, leaf } ) => {
    let content = children;

    if ( leaf.bold ) {
        content = <strong>{ content }</strong>;
    }
    if ( leaf.italic ) {
        content = <em>{ content }</em>;
    }
    if ( leaf.underline ) {
        content = <u>{ content }</u>;
    }
    if ( leaf.strikethrough ) {
        content = <del>{ content }</del>;
    }
    if ( leaf.subscript ) {
        content = <sub>{ content }</sub>;
    }
    if ( leaf.superscript ) {
        content = <sup>{ content }</sup>;
    }

    return <span { ...attributes }>{ content }</span>;
};
