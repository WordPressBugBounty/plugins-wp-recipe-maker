import React from 'react';
import he from 'he';

import { __wprm } from 'Shared/Translations';
import Api from 'Shared/Api';
import { alertDialog, confirmDialog } from '../../admin-modal/general/Dialog';
import ManageIcon from '../table/icons';

/**
 * How the recipe table looks and behaves on the Manage page: the first column, the row menu
 * and the built-in views. The columns themselves are in ./Columns.js.
 */

const getTextWithoutHtml = ( value ) => {
    const div = document.createElement( 'div' );
    div.innerHTML = value;
    return div.textContent || div.innerText || '';
};

export const getRecipeName = ( recipe ) => ( recipe.name ? he.decode( getTextWithoutHtml( recipe.name ) ) : '' );

/**
 * The print page of a recipe, with the print template chosen for the admin.
 *
 * @param {number} id Recipe ID.
 * @return {string} URL.
 */
export const getPrintUrl = ( id ) => {
    const urlParts = wprm_admin.home_url.split( /\?(.+)/ );
    let printUrl = urlParts[0];

    let customTemplate = '';
    if ( 'default_recipe_template' !== wprm_admin.settings.default_print_template_admin ) {
        customTemplate = '/' + wprm_admin.settings.default_print_template_admin;
    }

    if ( wprm_admin.permalinks ) {
        printUrl += wprm_admin.print_slug + '/' + id + customTemplate;
        if ( urlParts[1] ) {
            printUrl += '?' + urlParts[1];
        }
    } else {
        printUrl += '?' + wprm_admin.print_slug + '=' + id + customTemplate;
        if ( urlParts[1] ) {
            printUrl += '&' + urlParts[1];
        }
    }
    return printUrl;
};

export const editRecipe = ( recipe, datatable ) => {
    WPRM_Modal.open( 'recipe', {
        recipeId: recipe.id,
        saveCallback: () => datatable.refreshData(),
    } );
};

/**
 * The row menu (mockup 1, marker 7): Edit recipe, Print, Duplicate, Move to trash.
 */
export const getRecipeRowActions = ( recipe, datatable ) => {
    const actions = [];

    actions.push( {
        id: 'edit',
        label: __wprm( 'Edit recipe' ),
        icon: 'edit',
        disabled: ! recipe.editable,
        hint: recipe.editable ? '' : __wprm( 'No permission' ),
        onSelect: () => editRecipe( recipe, datatable ),
    } );

    if ( wprm_admin.settings.print_access_allowed ) {
        actions.push( {
            id: 'print',
            label: __wprm( 'Print' ),
            icon: 'print',
            onSelect: () => window.open( getPrintUrl( recipe.id ), '_blank' ),
        } );
    }

    if ( true === wprm_admin.addons.premium ) {
        actions.push( {
            id: 'duplicate',
            label: __wprm( 'Duplicate' ),
            icon: 'duplicate',
            onSelect: () => {
                WPRM_Modal.open( 'recipe', {
                    recipeId: recipe.id,
                    cloneRecipe: true,
                    saveCallback: () => datatable.refreshData(),
                }, true );
            },
        } );
    }

    // Used to be the "(reset)" link in the ratings cell. The ratings of a row are only loaded
    // when a ratings column is shown; otherwise any rating is enough to offer it, and the
    // recipe's own ratings are looked up when it is picked.
    const userRatings = recipe.rating && recipe.rating.user_ratings ? parseInt( recipe.rating.user_ratings.count ) || 0 : 0;
    const ratingUnknown = undefined === recipe.rating && 0 < parseInt( recipe.rating_count );
    if ( wprm_admin.addons.premium && ( 0 < userRatings || ratingUnknown ) ) {
        actions.push( {
            id: 'reset-user-ratings',
            label: __wprm( 'Reset user ratings' ),
            icon: 'star',
            onSelect: async () => {
                if ( ratingUnknown ) {
                    const response = await Api.manage.getData( { route: 'recipe', type: 'recipe', format: 'table', ids: [ recipe.id ], fields: [ 'rating' ], page: 0, pageSize: 1 } );
                    const row = response && Array.isArray( response.rows ) ? response.rows[0] : null;
                    if ( ! row || ! row.rating || ! row.rating.user_ratings || ! parseInt( row.rating.user_ratings.count ) ) {
                        if ( response ) {
                            await alertDialog( { message: `"${ getRecipeName( recipe ) }" ${ __wprm( 'has no user ratings.' ) }` } );
                        }
                        return;
                    }
                }
                const confirmed = await confirmDialog( {
                    message: `${ __wprm( 'Are you sure you want to delete the user ratings for' ) } "${ getRecipeName( recipe ) }"?`,
                    confirmLabel: __wprm( 'Reset user ratings' ),
                    destructive: true,
                } );
                if ( confirmed ) {
                    Api.manage.deleteUserRatings( recipe.id ).then( () => datatable.refreshData() );
                }
            },
        } );
    }

    // Without a trash (EMPTY_TRASH_DAYS is 0) WordPress only deletes for good, so say so.
    const noTrash = window.wprm_admin_manage && 0 === parseInt( wprm_admin_manage.trash_days );
    actions.push( { separator: true } );
    actions.push( {
        id: 'delete',
        label: noTrash ? __wprm( 'Delete permanently' ) : __wprm( 'Move to trash' ),
        icon: 'trash',
        danger: true,
        onSelect: async () => {
            const name = getRecipeName( recipe );
            if ( ! noTrash ) {
                // A recipe in the trash can be brought back, so there is no question first:
                // the table says where it went, with "Undo" (as the posts list of WordPress does).
                Api.recipe.delete( recipe.id ).then( ( trashed ) => {
                    if ( trashed ) {
                        datatable.noteTrashed( { id: recipe.id, name } );
                    }
                    datatable.refreshData();
                } );
                return;
            }
            const confirmed = await confirmDialog( {
                title: __wprm( 'Delete permanently' ),
                message: `${ __wprm( 'Are you sure you want to delete' ) } "${ name }"? ${ __wprm( 'This site has no trash, so this can’t be undone.' ) }`,
                confirmLabel: __wprm( 'Delete permanently' ),
                destructive: true,
            } );
            if ( confirmed ) {
                Api.recipe.delete( recipe.id, true ).then( () => datatable.refreshData() );
            }
        },
    } );

    return actions;
};

/**
 * The first column: a small image, the name (opens the editor) and a status other than published.
 */
export const renderRecipePrimary = ( recipe, datatable ) => {
    const name = getRecipeName( recipe ) || `#${ recipe.id }`;
    const statuses = wprm_admin_manage.post_statuses || {};
    const status = recipe.post_status && 'publish' !== recipe.post_status ? ( statuses[ recipe.post_status ] ? he.decode( statuses[ recipe.post_status ] ) : recipe.post_status ) : '';

    return (
        <div className="wprm-manage-recipe">
            <span className="wprm-manage-recipe-thumb" aria-hidden="true">
                {
                    recipe.image_url
                    ? <img src={ recipe.image_url } alt="" loading="lazy" />
                    : <ManageIcon type="image" size={ 16 } />
                }
            </span>
            {
                recipe.editable
                ?
                <button type="button" className="wprm-manage-primary-open" onClick={ () => editRecipe( recipe, datatable ) } title={ name }>{ name }</button>
                :
                <span className="wprm-manage-recipe-name" title={ name }>{ name }</span>
            }
            { status && <span className="wprm-manage-badge">{ status }</span> }
        </div>
    );
};

/**
 * Built-in views (mockup 1, marker 1). A view is filters + sort (+ columns for own views).
 */
export const getRecipeViews = () => [
    { id: 'all', name: __wprm( 'All recipes' ) },
    { id: 'attention', name: __wprm( 'Needs attention' ), filters: [ { id: 'seo', value: 'missing:required' } ] },
    { id: 'not-in-post', name: __wprm( 'Not in a post' ), filters: [ { id: 'parent_post', value: 'no' } ] },
    { id: 'no-ratings', name: __wprm( 'No ratings yet' ), filters: [ { id: 'rating', value: 'none' } ] },
    { id: 'drafts', name: __wprm( 'Drafts' ), filters: [ { id: 'status', value: 'draft' } ] },
];
