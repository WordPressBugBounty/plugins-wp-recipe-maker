import React from 'react';

import { __wprm } from 'Shared/Translations';
import { Recipes } from './Overview';

const fill = ( text, values ) => text.replace( /%([a-z]+)%/g, ( match, key ) => ( Object.prototype.hasOwnProperty.call( values, key ) ? values[ key ] : match ) );

/**
 * The short Home for writers (WPRM_Onboarding_Home::get_writer_data()): someone who may create
 * recipes without the "Access to Home Page" setting. Write a recipe (or paste one) the way this
 * site does it, their own recipes with what is still missing, and the guide for authors. Nothing
 * about the site's set-up, plan, licence, settings or news.
 *
 * @param {Object} props
 * @param {Object} props.home    The writer's Home data.
 * @param {Object} props.actions What the buttons do (App.js): createRecipe, pasteRecipe,
 *                               editRecipe, addToPost.
 * @return {JSX.Element}
 */
const Writer = ( { home, actions } ) => {
    const editor = home.editor || {};
    const builder = editor.builder;
    let how = __wprm( 'In a post, add the WPRM Recipe block to write a recipe. It gets the site’s recipe template by itself.' );
    if ( 'classic' === editor.editor && ! builder ) {
        how = __wprm( 'In a post, click the WP Recipe Maker button in the toolbar to write a recipe. It gets the site’s recipe template by itself.' );
    } else if ( builder ) {
        how = __wprm( 'Write the recipe here, then add it to your post. It gets the site’s recipe template by itself.' );
    }
    const can = home.user.can;

    return (
        <div className="wprm-home wprm-home-writer">
            <div className="wprm-home-header">
                <h1>{ __wprm( 'Home' ) }</h1>
            </div>
            <div className="wprm-home-overview">
                <div className="wprm-home-overview-main">
                    <section className="wprm-home-card wprm-home-arrival" aria-labelledby="wprm-home-writer-title">
                        <h2 id="wprm-home-writer-title">{ fill( __wprm( 'Recipes on %site%' ), { site: home.site.name || home.site.host } ) }</h2>
                        <p>{ how }</p>
                        {
                            can.createRecipes
                            &&
                            <div className="wprm-home-arrival-actions">
                                <button type="button" className="button button-primary" onClick={ actions.createRecipe }>{ __wprm( 'Create recipe' ) }</button>
                                <button type="button" className="button" onClick={ actions.pasteRecipe }>{ __wprm( 'Paste a recipe' ) }</button>
                            </div>
                        }
                    </section>
                    <Recipes recipes={ home.recipes || [] } urls={ home.urls } actions={ actions } />
                </div>
                <div className="wprm-home-overview-side">
                    <section className="wprm-home-card" aria-labelledby="wprm-home-writer-guide">
                        <div className="wprm-home-card-header">
                            <h2 id="wprm-home-writer-guide">{ __wprm( 'Guide for authors on this site' ) }</h2>
                        </div>
                        <p className="wprm-home-card-text">{ __wprm( 'How recipes are written here: where they go, what to fill in before you publish, and who to ask.' ) }</p>
                        <ul className="wprm-home-links">
                            <li><a href={ home.urls.authorsGuide }>{ __wprm( 'Read the guide' ) }</a></li>
                            { can.help && <li><a href={ home.urls.help }>{ __wprm( 'Help' ) }</a></li> }
                            <li><a href={ home.urls.docsCreating } target="_blank" rel="noopener noreferrer">{ __wprm( 'Creating a recipe' ) }</a></li>
                        </ul>
                    </section>
                </div>
            </div>
        </div>
    );
};
export default Writer;
