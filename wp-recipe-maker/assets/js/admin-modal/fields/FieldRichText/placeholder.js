import React, { useLayoutEffect } from 'react';
import { Range } from 'slate';
import { DefaultPlaceholder, ReactEditor, useSlateStatic } from 'slate-react';

/**
 * Put the browser's caret back where the editor has it.
 *
 * Slate shows the placeholder a render after the edit that emptied the field, and only in the
 * text's leaf. React then mounts the empty text anew, so the browser's selection falls back to
 * the start of the leaf, and the editor doesn't render again to put it back. Safari draws that as
 * a second caret below the placeholder (until the next keystroke in Notes, for a moment in other
 * fields).
 *
 * @param {Object} editor The Slate editor.
 */
const restoreCaret = ( editor ) => {
    const { selection } = editor;

    if ( ! selection || ! Range.isCollapsed( selection ) || ! ReactEditor.isFocused( editor ) ) {
        return;
    }

    try {
        const root = ReactEditor.findDocumentOrShadowRoot( editor );
        const domSelection = root.getSelection ? root.getSelection() : window.getSelection();
        const domRange = ReactEditor.toDOMRange( editor, selection );

        if ( ! domSelection ) {
            return;
        }
        if ( domSelection.anchorNode === domRange.startContainer && domSelection.anchorOffset === domRange.startOffset && domSelection.isCollapsed ) {
            return;
        }

        domSelection.setBaseAndExtent( domRange.startContainer, domRange.startOffset, domRange.endContainer, domRange.endOffset );
    } catch ( error ) {
        // The text isn't in the page (yet): Slate puts the caret there itself.
    }
};

const Placeholder = ( props ) => {
    const editor = useSlateStatic();

    // Before the browser paints the placeholder, so there's never a second caret to see.
    useLayoutEffect( () => {
        restoreCaret( editor );
    }, [] );

    return <DefaultPlaceholder { ...props } />;
};

/**
 * The placeholder of a rich text field, for Editable's renderPlaceholder. Slate calls it as a
 * function inside its leaf, so it returns an element of its own for its hooks.
 *
 * @param {Object} props Slate's placeholder props: attributes and children.
 * @return {Object} The placeholder element.
 */
const renderPlaceholder = ( props ) => <Placeholder { ...props } />;

export default renderPlaceholder;
