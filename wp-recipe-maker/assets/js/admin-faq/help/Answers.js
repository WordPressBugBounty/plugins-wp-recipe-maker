import React, { useState } from 'react';

import Accordion from '../General/Accordion';
import EditorScreenshots from '../Faq/Editors';
import { __wprm } from 'Shared/Translations';
import { addToPost, createRecipeHere, editorNames, fill, help, siteEditor } from './shared';

/**
 * "What are you trying to do?" (mockup s-help, 1-2): four tasks, each answered for this site
 * (its editor, what the person may do), each with a button that does it.
 */

/**
 * Steps to add a recipe to a post, per editor.
 *
 * @param {string} editor block, classic, elementor, divi, other.
 * @return {Array} Steps (JSX).
 */
const addSteps = ( editor ) => {
    switch ( editor ) {
        case 'classic':
            return [
                <>{ __wprm( 'Open the post and click the' ) } <strong>{ __wprm( 'WP Recipe Maker' ) }</strong> { __wprm( 'button in the editor’s toolbar, where the recipe should be.' ) }</>,
                <>{ __wprm( 'Choose' ) } <strong>{ __wprm( 'Create new recipe' ) }</strong>{ __wprm( ', or' ) } <strong>{ __wprm( 'Insert existing recipe' ) }</strong> { __wprm( 'for one you already saved.' ) }</>,
                <>{ __wprm( 'Fill in the recipe and save. A recipe box appears in the post; you can move it around.' ) }</>,
            ];
        case 'elementor':
            return [
                <>{ __wprm( 'Create the recipe first: on the Manage page, or with the button below.' ) }</>,
                <>{ __wprm( 'In Elementor, add the' ) } <strong>{ __wprm( 'WPRM Recipe' ) }</strong> { __wprm( 'widget where the recipe should be.' ) }</>,
                <>{ __wprm( 'Search for the recipe’s name in the widget to show it.' ) }</>,
            ];
        case 'divi':
            return [
                <>{ __wprm( 'Create the recipe first: on the Manage page, or with the button below. Note its ID.' ) }</>,
                <>{ __wprm( 'In Divi, add the' ) } <strong>{ __wprm( 'WPRM Recipe' ) }</strong> { __wprm( 'module where the recipe should be.' ) }</>,
                <>{ __wprm( 'Set the module’s recipe ID to show it.' ) }</>,
            ];
        case 'other':
            return [
                <>{ __wprm( 'Create the recipe first: on the Manage page, or with the button below. Note its ID.' ) }</>,
                <>{ __wprm( 'Type the shortcode where the recipe should be, with the recipe’s ID:' ) } <code>[wprm-recipe id="123"]</code></>,
                <>{ __wprm( 'Save the page. The recipe card shows in its place.' ) }</>,
            ];
        default:
            return [
                <>{ __wprm( 'Open the post and add the' ) } <strong>{ __wprm( 'WPRM Recipe' ) }</strong> { __wprm( 'block where the recipe should be.' ) }</>,
                <>{ __wprm( 'Choose' ) } <strong>{ __wprm( 'Create new recipe' ) }</strong>{ __wprm( ', or' ) } <strong>{ __wprm( 'Insert existing recipe' ) }</strong> { __wprm( 'for one you already saved.' ) }</>,
                <>{ __wprm( 'Fill in the recipe and save. It appears in the post.' ) }</>,
            ];
    }
};

// The documentation's article about creating a recipe covers every editor.
const CREATING = 'https://help.bootstrapped.ventures/wp-recipe-maker/getting-started/creating-a-recipe/';

/**
 * Add a recipe to a post.
 *
 * @return {JSX.Element}
 */
const AddRecipe = () => {
    const data = help();
    const detected = siteEditor();
    const [ editor, setEditor ] = useState( detected );
    const names = editorNames();
    const others = [ 'block', 'classic', 'elementor', 'divi', 'other' ].filter( ( id ) => id !== editor );
    const otherLabels = {
        block: __wprm( 'Block editor' ),
        classic: __wprm( 'Classic' ),
        elementor: 'Elementor',
        divi: 'Divi',
        other: __wprm( 'shortcode' ),
    };

    return (
        <>
            <div className="wprm-help-answer-header">
                <span className="wprm-help-tag">
                    { editor === detected ? fill( __wprm( 'This site uses %editor%' ), { editor: names[ editor ] } ) : fill( __wprm( 'For %editor%' ), { editor: names[ editor ] } ) }
                </span>
                <span className="wprm-help-answer-others">
                    { __wprm( 'Other editors:' ) } { others.map( ( id, index ) => (
                        <React.Fragment key={ id }>
                            { 0 < index && ' · ' }
                            <button type="button" className="button-link" onClick={ () => setEditor( id ) }>{ otherLabels[ id ] }</button>
                        </React.Fragment>
                    ) ) }
                </span>
            </div>
            <ol className="wprm-help-steps">
                { addSteps( editor ).map( ( step, index ) => <li key={ index }>{ step }</li> ) }
            </ol>
            <EditorScreenshots editor={ editor } />
            <div className="wprm-help-actions">
                {
                    data.can.createRecipes && data.can.createPosts
                    ?
                    <button type="button" className="button button-primary" onClick={ () => createRecipeHere() }>
                        { 'block' === editor || 'classic' === editor ? __wprm( 'Do it now in a new draft' ) : __wprm( 'Create a recipe now' ) }
                    </button>
                    :
                    (
                        data.can.createPosts
                        &&
                        <a className="button button-primary" href={ data.urls.newPost }>{ __wprm( 'Open a new post' ) }</a>
                    )
                }
                <a href={ CREATING } target="_blank" rel="noopener noreferrer">{ __wprm( 'Full article' ) }</a>
            </div>
        </>
    );
};

/**
 * Move recipes from another plugin.
 *
 * @return {JSX.Element}
 */
const MoveRecipes = () => {
    const data = help();
    const sources = data.sources || [];
    const compareUrl = ( uid ) => `${ data.urls.home }#/import/${ uid }`;

    return (
        <>
            {
                sources.length
                ?
                <ul className="wprm-help-list">
                    { sources.map( ( source ) => (
                        <li key={ source.uid }>
                            <strong>{ fill( __wprm( '%count% recipes from %plugin%' ), { count: source.count, plugin: source.name } ) }</strong>
                            <span>{ __wprm( 'Look at one of them in WP Recipe Maker before you convert anything.' ) }</span>
                            { data.can.home && data.can.import && <a className="button button-primary" href={ compareUrl( source.uid ) }>{ __wprm( 'Preview one of my recipes' ) }</a> }
                        </li>
                    ) ) }
                </ul>
                :
                <p>
                    {
                        data.can.import
                        ? __wprm( 'No recipes from Tasty Recipes, Create by Mediavine or WP Delicious were found on this site. The import page looks for recipes of more than 20 other plugins.' )
                        : __wprm( 'Importing recipes is for the people who manage this site.' )
                    }
                </p>
            }
            <div className="wprm-help-actions">
                { data.can.import && <a className={ `button${ sources.length ? '' : ' button-primary' }` } href={ data.urls.import }>{ __wprm( 'Open Import Recipes' ) }</a> }
                <a href="https://help.bootstrapped.ventures/wp-recipe-maker/import-export/importing-recipes-from-other-plugins/" target="_blank" rel="noopener noreferrer">{ __wprm( 'All the plugins we can import from' ) }</a>
                <a href="https://help.bootstrapped.ventures/wp-recipe-maker/import-export/custom-recipe-importer/" target="_blank" rel="noopener noreferrer">{ __wprm( 'Develop your own recipe importer' ) }</a>
            </div>
        </>
    );
};

/**
 * Change the look of the recipe card.
 *
 * @return {JSX.Element}
 */
const ChangeLook = () => {
    const data = help();
    return (
        <>
            {
                data.can.changeLook
                ?
                <>
                    <ol className="wprm-help-steps">
                        <li>{ __wprm( 'Open the Template Editor. It starts on the recipe card your recipes use: choose "Customize recipe card", or "Browse other templates".' ) }</li>
                        <li>{ __wprm( 'Click a part of the card to change it. Shared colours and fonts are under "Site styles": they change the parts of templates that follow them. Some templates keep their own colours and fonts.' ) }</li>
                        <li>{ __wprm( 'Review your changes and publish. The cards that use this template get the new look; undo puts the old one back.' ) }</li>
                    </ol>
                    <div className="wprm-help-actions">
                        <a className="button button-primary" href={ data.urls.templateEditor }>{ __wprm( 'Open the Template Editor' ) }</a>
                        <a href="https://help.bootstrapped.ventures/wp-recipe-maker/template-editor/template-editor/" target="_blank" rel="noopener noreferrer">{ __wprm( 'Template Editor 101' ) }</a>
                        <a href="https://help.bootstrapped.ventures/wp-recipe-maker/template-editor/how-to/changing-template-colors/" target="_blank" rel="noopener noreferrer">{ __wprm( 'Change template colors' ) }</a>
                    </div>
                </>
                :
                <p>{ __wprm( 'The look of the recipe cards is set by the people who manage the site. Recipes you write get it by themselves.' ) }</p>
            }
        </>
    );
};

/**
 * Find a recipe that does not show.
 *
 * @return {JSX.Element}
 */
const NotShowing = () => {
    const data = help();
    const waiting = data.notInPost && data.notInPost.recipe ? data.notInPost : null;

    return (
        <>
            {
                waiting
                &&
                <div className="wprm-help-finding">
                    <strong>{ fill( __wprm( '“%name%” is not in a post' ), { name: waiting.recipe.name } ) }</strong>
                    <span>
                        {
                            1 < waiting.count
                            ? fill( __wprm( 'Readers only see a recipe in a post. %count% of your recipes are in none.' ), { count: waiting.count } )
                            : __wprm( 'Readers only see a recipe in a post.' )
                        }
                    </span>
                    {
                        data.can.createRecipes && data.can.createPosts
                        &&
                        <button type="button" className="button button-primary" onClick={ () => addToPost( { id: waiting.recipe.id, name: waiting.recipe.name, image_url: waiting.recipe.image || '' } ) }>{ __wprm( 'Add to a post' ) }</button>
                    }
                </div>
            }
            <ol className="wprm-help-steps">
                <li>{ __wprm( 'A recipe shows where it is in a post: as a block, a widget, a module or a shortcode. Saving it on the Manage page alone does not show it.' ) }</li>
                <li>{ __wprm( 'The post needs to be published. A draft or scheduled post is only seen by you.' ) }</li>
                <li>{ __wprm( 'Still not there? Clear the caches: the caching plugin, the server and the CDN, and any plugin that combines CSS and JavaScript.' ) }</li>
            </ol>
            <div className="wprm-help-actions">
                { data.can.manage && <a className="button" href={ data.urls.manage }>{ __wprm( 'Open the Manage page' ) }</a> }
                <a href="https://help.bootstrapped.ventures/wp-recipe-maker/getting-started/recipes-and-their-parent-post/" target="_blank" rel="noopener noreferrer">{ __wprm( 'Recipes and their post' ) }</a>
            </div>
        </>
    );
};

const TaskQuestions = ( { task } ) => {
    const { full } = help();
    const items = [
        { id: 'add', header: __wprm( 'Add a recipe to a post' ), content: <AddRecipe /> },
        full && { id: 'move', header: __wprm( 'Import recipes from another plugin' ), content: <MoveRecipes /> },
        full && { id: 'look', header: __wprm( 'Change the look of my recipe card' ), content: <ChangeLook /> },
        { id: 'missing', header: __wprm( 'Find out why a recipe isn’t showing' ), content: <NotShowing /> },
    ].filter( Boolean );

    // A link to an unavailable task still opens the first answer for a writer.
    const selected = task && ! items.some( item => item.id === task ) ? 'add' : task;

    return (
        <div className="wprm-help-ask wprm-help-card-pad" role="group" aria-labelledby="wprm-help-ask-title">
            <h2 id="wprm-help-ask-title">{ __wprm( 'What are you trying to do?' ) }</h2>
            <Accordion key={ task } items={ items } preExpanded={ selected } />
        </div>
    );
};

export default TaskQuestions;
