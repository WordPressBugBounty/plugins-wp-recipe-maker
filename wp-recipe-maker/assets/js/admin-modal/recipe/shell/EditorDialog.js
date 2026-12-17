import React, { useRef } from 'react';

import '../../../../css/admin/modal/recipe/dialog.scss';

import { useLayer } from './layers';
import DialogContents from '../../general/DialogContents';

/**
 * A dialog over the recipe editor: a title with a close button, content that scrolls and a
 * footer with the actions. Rendered inside `.wprm-recipe-editor`, which it covers. Focus
 * stays inside until it closes; Escape and the close button close it.
 *
 * @param {Object}   props
 * @param {string}   props.id           Id prefix, also for the title's id.
 * @param {string}   props.title        Title.
 * @param {string}   props.className    Class for the dialog, for its width and content.
 * @param {Function} props.onClose      Close without doing anything.
 * @param {Function} props.onSubmit     With it the dialog is a form: Enter in a field and a
 *                                      submit button in the footer call it.
 * @param {string}   props.initialFocus Selector of what gets focus when it opens.
 * @param {Object}   props.footer       The actions. `wprm-recipe-editor-dialog-grow` on an
 *                                      empty element pushes what follows to the right.
 */
const EditorDialog = ( props ) => {
    const panel = useRef( null );
    const titleId = `wprm-recipe-editor-dialog-${ props.id }-title`;
    const Panel = props.onSubmit ? 'form' : 'div';

    useLayer( panel, {
        onDismiss: props.onClose,
        trapFocus: true,
        initialFocus: props.initialFocus || null,
    } );

    return (
        <div className="wprm-recipe-editor-overlay wprm-recipe-editor-overlay-full">
            <Panel
                ref={ panel }
                className={ `wprm-recipe-editor-panel wprm-recipe-editor-dialog${ props.className ? ` ${ props.className }` : '' }` }
                role="dialog"
                // A press on the dialog's own surface keeps focus in it, so Escape still closes it.
                tabIndex={ -1 }
                aria-modal="true"
                aria-labelledby={ titleId }
                onSubmit={ props.onSubmit ? ( event ) => {
                    event.preventDefault();
                    props.onSubmit();
                } : undefined }
            >
                <DialogContents titleId={ titleId } title={ props.title } onClose={ props.onClose } footer={ props.footer }>
                    { props.children }
                </DialogContents>
            </Panel>
        </div>
    );
};

export default EditorDialog;
