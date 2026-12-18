import React, { Fragment, useEffect, useSyncExternalStore } from 'react';

import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';
import { alertDialog } from 'Modal/general/Dialog';
import { getModalConfig } from '../../config';
import FieldContainer from '../../fields/FieldContainer';
import FieldTerms from '../../fields/FieldTerms';
import { clearSuggestions, getSuggestions, openSuggestions, requestSuggestions, subscribeToSuggestions } from './categories-suggestions';

import '../../../../css/admin/modal/recipe/fields/categories.scss';

const SPARK = <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true" focusable="false"><path d="M7 1.5l1.4 3.9 3.9 1.4-3.9 1.4L7 12.100 5.600 8.200 1.700 6.800l3.900-1.400zM12.500 10l.7 1.800 1.800.7-1.800.7-.7 1.800-.7-1.800-1.800-.7 1.800-.7z" /></svg>;

/**
 * What the Categories section offers in its header
 * (docs/plans/archive/20.0.0-recipe-modal-categories.md): with the AI assistant, suggested tags. They show in the rows themselves; the
 * header counts them and adds or drops them all.
 *
 * @param {Object}   props
 * @param {Object}   props.recipe         Recipe as it is in the editor.
 * @param {Function} props.onRecipeChange Changes the recipe.
 */
export const CategoriesHeaderActions = ( props ) => {
    const { status, suggestions } = useSyncExternalStore( subscribeToSuggestions, getSuggestions );
    const tags = props.recipe.tags || {};

    // AI is only offered when the site owns it (Elite); the upgrade panel lists it otherwise.
    if ( ! getModalConfig().aiAvailable ) {
        return null;
    }

    const open = 'ready' === status ? openSuggestions( suggestions, tags ) : {};
    const count = Object.values( open ).reduce( ( sum, terms ) => sum + terms.length, 0 );

    const suggest = () => {
        // The AI reads the ingredients and the steps: without them it has nothing to go on.
        const hasIngredients = ( props.recipe.ingredients_flat || [] ).some( ( field ) => 'ingredient' === field.type && field.name && '' !== field.name.trim() );
        const hasInstructions = ( props.recipe.instructions_flat || [] ).some( ( field ) => 'instruction' === field.type && field.text && '' !== field.text.trim() );

        if ( ! hasIngredients || ! hasInstructions ) {
            const missing = [
                ! hasIngredients && ( 'howto' === props.recipe.type ? __wprm( 'materials' ) : __wprm( 'ingredients' ) ),
                ! hasInstructions && __wprm( 'instructions' ),
            ].filter( Boolean ).join( __wprm( ' and ' ) );

            alertDialog( { message: formatText( __wprm( 'Add the %missing% first: the AI needs them to suggest useful tags.' ), { missing } ) } );
            return;
        }

        requestSuggestions( props.recipe ).then( ( error ) => {
            if ( error ) {
                alertDialog( { message: error } );
            } else if ( 'ready' === getSuggestions().status && ! Object.keys( openSuggestions( getSuggestions().suggestions, tags ) ).length ) {
                clearSuggestions();
                alertDialog( { message: __wprm( 'No new tags to suggest for this recipe.' ) } );
            }
        } );
    };

    const addAll = () => {
        const next = { ...tags };
        Object.keys( open ).forEach( ( key ) => {
            next[ key ] = [ ...( tags[ key ] || [] ), ...open[ key ] ];
        } );

        clearSuggestions();
        props.onRecipeChange( { tags: next }, { historyMode: 'immediate', historyBoundary: true, historyKey: 'categories:suggest_tags' } );
    };

    if ( 'loading' === status ) {
        return <span className="wprm-recipe-editor-header-note" role="status">{ __wprm( 'Getting Tag Suggestions...' ) }</span>;
    }

    if ( 0 < count ) {
        return (
            <Fragment>
                <span className="wprm-recipe-editor-header-note wprm-recipe-editor-header-note-ai" role="status">{ SPARK }{ 1 === count ? __wprm( '1 suggestion' ) : formatText( __wprm( '%count% suggestions' ), { count } ) }</span>
                <button type="button" className="button-link wprm-recipe-editor-header-link" onClick={ addAll }>{ __wprm( 'Add all' ) }</button>
                <button type="button" className="button-link wprm-recipe-editor-header-link" onClick={ clearSuggestions }>{ __wprm( 'Dismiss' ) }</button>
            </Fragment>
        );
    }

    return <button type="button" className="button-link wprm-recipe-editor-header-link wprm-recipe-editor-header-link-ai" onClick={ suggest }>{ SPARK }{ __wprm( 'Suggest tags' ) }</button>;
};

/**
 * The Categories section: one row of terms per taxonomy.
 *
 * @param {Object}   props
 * @param {Object}   props.tags           The recipe's terms per taxonomy.
 * @param {Function} props.onRecipeChange Changes the recipe.
 */
const RecipeCategories = ( props ) => {
    const { status, suggestions } = useSyncExternalStore( subscribeToSuggestions, getSuggestions );
    const tags = props.tags || {};

    // Suggestions belong to the recipe that was open when they were asked for.
    useEffect( () => clearSuggestions, [] );

    return (
        <Fragment>
            {
                Object.keys( wprm_admin_modal.categories ).map( ( category ) => {
                    const options = wprm_admin_modal.categories[ category ];

                    return (
                        <FieldContainer
                            id={ category }
                            label={ options.label }
                            help={ options.hasOwnProperty( 'help' ) ? options.help : null }
                            key={ category }
                            target={ `categories.${ category }` }
                        >
                            <FieldTerms
                                id={ category }
                                value={ tags.hasOwnProperty( category ) ? tags[ category ] : [] }
                                suggestions={ 'ready' === status ? suggestions[ category ] : null }
                                onChange={ ( value ) => {
                                    props.onRecipeChange( { tags: { ...tags, [ category ]: value } }, {
                                        historyMode: 'immediate',
                                        historyBoundary: true,
                                        historyKey: `categories:${ category }`,
                                    } );
                                } }
                            />
                        </FieldContainer>
                    );
                } )
            }
        </Fragment>
    );
};

export default RecipeCategories;
