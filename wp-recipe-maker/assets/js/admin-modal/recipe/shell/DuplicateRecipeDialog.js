import React, { useState } from 'react';

import '../../../../css/admin/modal/recipe/duplicate-recipe.scss';

import { __wprm } from 'Shared/Translations';

import Picker from '../../select/Picker';
import { recipeSource } from '../../select/sources';
import EditorDialog from './EditorDialog';

/**
 * "Duplicate a recipe" (docs/plans/archive/20.0.0-recipe-modal.md, section 4.5): the picker
 * (select/Picker.js) over the recipes. Enter or Duplicate opens the editor on a new recipe
 * copied from the picked one, which is the existing `cloneRecipe` flow. A dialog over the
 * editor (EditorDialog.js), which places the focus and submits on Enter.
 *
 * @param {Object}   props
 * @param {boolean}  props.replacesWork Whether the editor has unsaved changes, which duplicating leaves.
 * @param {Function} props.onDuplicate  Called with the picked recipe's id.
 * @param {Function} props.onClose      Close without duplicating.
 */
const DuplicateRecipeDialog = ( props ) => {
    const [ source ] = useState( () => recipeSource() );
    const [ picked, setPicked ] = useState( null );

    const duplicate = () => {
        if ( picked ) {
            props.onDuplicate( picked.id );
        }
    };

    return (
        <EditorDialog
            id="duplicate-recipe"
            className="wprm-duplicate-recipe"
            title={ __wprm( 'Duplicate a recipe' ) }
            initialFocus=".wprm-picker-search"
            onClose={ props.onClose }
            onSubmit={ duplicate }
            footer={ <>
                {
                    props.replacesWork
                    &&
                    <p className="wprm-duplicate-recipe-note">{ __wprm( 'Duplicating opens a new recipe copied from the one you pick, in place of this one. What you typed here is not carried over.' ) }</p>
                }
                <span className="wprm-recipe-editor-dialog-grow"></span>
                <button type="button" className="button button-compact" onClick={ props.onClose }>{ __wprm( 'Cancel' ) }</button>
                <button type="submit" className="button button-primary button-compact" disabled={ ! picked }>{ __wprm( 'Duplicate' ) }</button>
            </> }
        >
            <Picker
                source={ source }
                value={ picked }
                onChange={ setPicked }
                onConfirm={ ( row ) => props.onDuplicate( row.id ) }
                idPrefix="wprm-duplicate-recipe"
                label={ __wprm( 'Find the recipe to start from' ) }
                placeholder={ __wprm( 'Search by name or ID' ) }
            />
        </EditorDialog>
    );
};

export default DuplicateRecipeDialog;
