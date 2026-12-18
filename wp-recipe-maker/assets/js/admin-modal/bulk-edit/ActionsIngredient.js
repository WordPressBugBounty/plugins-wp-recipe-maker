import React, { Fragment } from 'react';

import ShoppingGroups from './ShoppingGroups';
import FieldText from '../fields/FieldText';
import FieldRadio from '../fields/FieldRadio';
import ActionChoices from './ActionChoices';
import { __wprm } from 'Shared/Translations';
 
const ActionsIngredient = (props) => {
    const selectedAction = props.action ? props.action.type : false;
    const actionOptions = [
        { value: 'change-group', label: __wprm( 'Change Shopping List Group' ), default: '' },
        ...( wprm_admin_modal.shopping_group_suggestions && wprm_admin.addons.elite ? [ {
            value: 'suggest-groups',
            label: __wprm( 'Suggest Shopping List Groups' ),
            describe: __wprm( 'Only exact matches are preselected. Rename a group for this batch or move individual ingredients. Ingredients with a saved group are skipped.' ),
            button: [ __wprm( 'Apply to %count% ingredient' ), __wprm( 'Apply to %count% ingredients' ) ],
            default: [],
        } ] : [] ),
        { value: 'change-link', label: __wprm( 'Change Link' ), default: '' },
        { value: 'change-nofollow', label: __wprm( 'Change Link Nofollow' ), default: 'default' },
        { value: 'create-nutrition', label: __wprm( 'Add as Custom Nutrition Ingredient' ), default: false },
        { value: 'export', label: __wprm( 'Export Ingredients' ), describe: __wprm( 'As a file you can import on another site.' ), default: false, required: 'premium' },
        { value: 'delete', label: __wprm( 'Delete Ingredients' ), default: false },
    ];

    return (
        <>
            <ActionChoices options={ actionOptions } value={ selectedAction } onSelect={ props.onSelectAction } />
            {
                selectedAction && false !== props.action.options
                &&
                <Fragment>
                    <div className="wprm-admin-modal-bulk-edit-options">
                        {
                            'suggest-groups' === selectedAction && <ShoppingGroups { ...props } />
                        }
                        {
                            'change-group' === selectedAction
                            &&
                            <FieldText
                                name="shopping-list-group"
                                value={props.action.options}
                                placeholder={ __wprm( 'Shopping List Group' ) }
                                onChange={(group) => {
                                    const newAction = {
                                        ...props.action,
                                        options: group,
                                    }
                
                                    props.onActionChange(newAction);
                                }}
                            />
                        }
                        {
                            'change-link' === selectedAction
                            &&
                            <FieldText
                                name="ingredient-link"
                                value={props.action.options}
                                placeholder={ __wprm( 'Ingredient Link' ) }
                                onChange={(group) => {
                                    const newAction = {
                                        ...props.action,
                                        options: group,
                                    }
                
                                    props.onActionChange(newAction);
                                }}
                            />
                        }
                        {
                            'change-nofollow' === selectedAction
                            &&
                            <FieldRadio
                                id="nofollow"
                                options={wprm_admin_modal.options.ingredient_link_nofollow}
                                value={props.action.options}
                                onChange={(value) => {
                                    const newAction = {
                                        ...props.action,
                                        options: value,
                                    }
                
                                    props.onActionChange(newAction);
                                }}
                            />
                        }
                    </div>
                </Fragment>
            }
        </>
    );
}
export default ActionsIngredient;
