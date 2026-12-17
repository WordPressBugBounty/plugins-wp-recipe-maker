import React, { useState } from 'react';

import '../../../../css/admin/modal/recipe/restore-backup.scss';

import { __wprm } from 'Shared/Translations';

import EditorDialog from './EditorDialog';

/**
 * "Restore from backup" in the editor's "⋯" menu: paste the recipe data that "Copy recipe data"
 * put on the clipboard to load it into the editor. Text that isn't a recipe keeps the dialog open
 * with the pasted text, and says so under the field until the text changes.
 *
 * @param {Object}   props
 * @param {Function} props.onRestore Called with the parsed recipe data; throws when it is no recipe.
 * @param {Function} props.onClose   Close without restoring.
 */
const RestoreBackupDialog = ( props ) => {
    const [ text, setText ] = useState( '' );
    const [ invalid, setInvalid ] = useState( false );
    const empty = ! text.trim();

    const restore = () => {
        if ( empty ) {
            return;
        }

        try {
            props.onRestore( JSON.parse( text ) );
        } catch ( e ) {
            setInvalid( true );
        }
    };

    return (
        <EditorDialog
            id="restore-backup"
            className="wprm-restore-backup"
            title={ __wprm( 'Restore from backup' ) }
            initialFocus=".wprm-restore-backup-text"
            onClose={ props.onClose }
            onSubmit={ restore }
            footer={ <>
                <span className="wprm-recipe-editor-dialog-grow"></span>
                <button type="button" className="button button-compact" onClick={ props.onClose }>{ __wprm( 'Cancel' ) }</button>
                <button type="submit" className="button button-primary button-compact" disabled={ empty }>{ __wprm( 'Restore' ) }</button>
            </> }
        >
            <label className="wprm-restore-backup-label" htmlFor="wprm-restore-backup-text">{ __wprm( 'Paste the recipe modal backup to restore the recipe' ) }</label>
            <textarea
                id="wprm-restore-backup-text"
                className="wprm-restore-backup-text"
                rows={ 8 }
                value={ text }
                aria-invalid={ invalid ? 'true' : undefined }
                aria-describedby={ invalid ? 'wprm-restore-backup-problem' : undefined }
                onChange={ ( e ) => {
                    setText( e.target.value );
                    setInvalid( false );
                } }
            />
            {
                invalid
                &&
                <p id="wprm-restore-backup-problem" className="wprm-restore-backup-problem" role="alert">{ __wprm( 'No valid recipe found.' ) }</p>
            }
        </EditorDialog>
    );
};

export default RestoreBackupDialog;
