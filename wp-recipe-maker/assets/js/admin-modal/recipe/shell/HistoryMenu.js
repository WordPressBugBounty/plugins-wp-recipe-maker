import React, { useRef } from 'react';

import { __wprm } from 'Shared/Translations';
import Tooltip from 'Shared/Tooltip';
import { getModalConfig } from '../../config';

import RowMenu from '../../general/RowMenu';
import { getHistoryEntries } from '../editing/history-steps';

// Clock with an arrow going back, from WordPress's icon library (GPL-2.0-or-later).
const historyListIcon = (
    <svg className="wprm-recipe-editor-history-list-icon" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M5.5 12h1.75l-2.5 3-2.5-3H4a8 8 0 113.134 6.35l.907-1.194A6.5 6.5 0 105.5 12zm9.53 1.97l-2.28-2.28V8.5a.75.75 0 00-1.5 0V12a.747.747 0 00.218.529l2.5 2.5a.75.75 0 101.06-1.061z" />
    </svg>
);

// The names of what a step can change, as the editor shows them.
const getLabels = () => ( {
    name: __wprm( 'Name' ),
    summary: __wprm( 'Summary' ),
    description: __wprm( 'Description' ),
    image: __wprm( 'Image' ),
    pinImage: __wprm( 'Pin Image' ),
    video: __wprm( 'Video' ),
    type: __wprm( 'Type' ),
    author: __wprm( 'Author' ),
    servings: __wprm( 'Servings' ),
    yield: __wprm( 'Yield' ),
    cost: __wprm( 'Estimated Cost' ),
    prepTime: __wprm( 'Prep Time' ),
    cookTime: __wprm( 'Cook Time' ),
    activeTime: __wprm( 'Active Time' ),
    customTime: __wprm( 'Custom Time' ),
    totalTime: __wprm( 'Total Time' ),
    ingredients: __wprm( 'Ingredients' ),
    materials: __wprm( 'Materials' ),
    equipment: __wprm( 'Equipment' ),
    instructions: __wprm( 'Instructions' ),
    nutrition: __wprm( 'Nutrition' ),
    categories: __wprm( 'Categories' ),
    notes: __wprm( 'Notes' ),
    customFields: __wprm( 'Custom fields' ),
    unitConversion: __wprm( 'Unit conversion' ),
    ingredientLinks: __wprm( 'Ingredient links' ),
    products: __wprm( 'Products' ),
    status: __wprm( 'Status' ),
    slug: __wprm( 'Slug' ),
    password: __wprm( 'Password' ),
    date: __wprm( 'Date' ),
    postAuthor: __wprm( 'Post Author' ),
    language: __wprm( 'Language' ),
    checks: __wprm( 'Checks' ),
    recipe: __wprm( 'Recipe' ),
    several: __wprm( 'Several changes' ),
    added: __wprm( 'Added' ),
    removed: __wprm( 'Removed' ),
    reordered: __wprm( 'Reordered' ),
    minutes: __wprm( 'min' ),
    opened: __wprm( 'Recipe as opened' ),
    newRecipe: __wprm( 'New recipe' ),
    earlier: __wprm( 'Earlier changes' ),
} );

/**
 * The names the site gave its nutrients and custom fields, by key.
 *
 * @param {Object} fields Fields by key, each with a label or name.
 * @return {Object} Names by key.
 */
const namesOf = ( fields ) => {
    const names = {};

    if ( fields && 'object' === typeof fields ) {
        Object.keys( fields ).forEach( ( key ) => {
            const field = fields[ key ];
            names[ field && field.key ? field.key : key ] = field && ( field.label || field.name ) ? String( field.label || field.name ) : '';
        } );
    }

    return names;
};

export const getHistoryOptions = ( modal = getModalConfig().modal ) => {
    return {
        labels: getLabels(),
        nutrients: namesOf( modal.nutrition ),
        categories: namesOf( modal.categories ),
        authors: ( modal.options && modal.options.author ) || [],
        customFields: namesOf( modal.custom_fields && modal.custom_fields.fields ),
    };
};

/**
 * The History list of the top bar, between Undo and Redo: every step that can be undone or
 * redone, in words, newest first. Choosing one goes to the recipe as it was after that step.
 *
 * @param {Object}   props
 * @param {Array}    props.past      Recipes to undo to, oldest first.
 * @param {Array}    props.future    Recipes to redo to, the next one last.
 * @param {Object}   props.recipe    The recipe now.
 * @param {Object}   props.saved     The recipe as the site has it.
 * @param {Array}    props.saves     { sent, saved } of the saves that changed the recipe.
 * @param {boolean}  props.truncated Whether the oldest steps were dropped at the limit.
 * @param {boolean}  props.disabled  Saving or loading.
 * @param {Function} props.onJump    Go to a recipe of the history.
 */
const HistoryMenu = ( props ) => {
    const listed = useRef( null );

    // Comparing every step takes work: only when the list is open, and once per history.
    const getItems = () => {
        const key = [ props.past, props.future, props.recipe, props.saved, props.saves, props.truncated, !! props.onRevisions ];

        if ( ! listed.current || key.some( ( value, index ) => value !== listed.current.key[ index ] ) ) {
            const entries = getHistoryEntries( {
                past: props.past,
                future: props.future,
                recipe: props.recipe,
                saved: props.saved,
                saves: props.saves,
                truncated: props.truncated,
            }, getHistoryOptions() );

            listed.current = {
                key,
                items: [ {
                    id: 'history',
                    heading: props.onRevisions ? __wprm( 'This session' ) : __wprm( 'History' ),
                    items: entries.map( ( entry, index ) => ( {
                        id: `step-${ entries.length - index }`,
                        checked: 'current' === entry.position,
                        className: `wprm-recipe-editor-history-step wprm-recipe-editor-history-step-${ entry.position }`,
                        label: (
                            <>
                                <span className="wprm-recipe-editor-history-step-label">
                                    { entry.label }
                                    { entry.saved && <span className="wprm-recipe-editor-history-step-saved">{ __wprm( 'Saved' ) }</span> }
                                </span>
                                { entry.detail && <span className="wprm-recipe-editor-history-step-detail">{ entry.detail }</span> }
                            </>
                        ),
                        onSelect: () => {
                            if ( 'current' !== entry.position ) {
                                props.onJump( entry.snapshot );
                            }
                        },
                    } ) ),
                } ],
            };
        }

        if ( ! props.onRevisions ) {
            return listed.current.items;
        }
        return [ {
            id: 'revisions',
            className: 'wprm-recipe-history-revisions',
            label: __wprm( 'Saved revisions' ),
            onSelect: props.onRevisions,
        }, ...listed.current.items ];
    };

    return (
        <RowMenu
            label={ __wprm( 'History' ) }
            buttonLabel={ __wprm( 'History' ) }
            buttonContent={ historyListIcon }
            buttonClassName="button button-compact wprm-recipe-editor-quiet-button wprm-recipe-editor-history-button wprm-recipe-editor-history-list-button"
            className="wprm-recipe-editor-history-popover"
            disabled={ props.disabled || ( ! props.onRevisions && ! props.past.length && ! props.future.length ) }
            wrapButton={ ( button ) => (
                <Tooltip content={ __wprm( 'History' ) }>
                    <span className="wprm-recipe-editor-tooltip-target">{ button }</span>
                </Tooltip>
            ) }
            initialFocus={ props.onRevisions && ! props.past.length && ! props.future.length ? '.wprm-recipe-history-revisions' : '[aria-checked="true"]' }
            maxHeight={ 420 }
            items={ getItems }
        />
    );
};

export default HistoryMenu;
