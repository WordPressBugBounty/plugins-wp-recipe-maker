import React from 'react';

import '../../../css/admin/manage/first-recipe.scss';

import { __wprm } from 'Shared/Translations';

/**
 * The Manage page of a site without recipes: the same three ways in as Home's start (mockup c1c),
 * plus the import of another plugin's recipes (docs/plans/archive/20.0.0-onboarding.md, section 6).
 * With access to Home, pasting and the example go to Home's guided start, which also puts the
 * recipe in a post; without it, pasting opens the editor here.
 *
 * @param {Object}   props
 * @param {Function} props.onCreate Opens the recipe editor for a new recipe (the Manage page's "Create").
 * @return {JSX.Element}
 */
const FirstRecipeEmptyState = ( props ) => {
    const onboarding = wprm_admin.onboarding || {};
    const home = onboarding.canUseHome && onboarding.homeUrl ? onboarding.homeUrl : '';

    const paste = () => {
        if ( home ) {
            window.location.href = `${ home }#/start/paste`;
            return;
        }
        WPRM_Modal.open( 'recipe', {
            startFrom: 'paste',
            saveCallback: () => window.location.reload(),
        } );
    };

    return (
        <div className="wprm-admin-manage-first-recipe">
            <div className="wprm-admin-manage-first-recipe-content">
                <span className="wprm-admin-manage-first-recipe-eyebrow">
                    { __wprm( 'Your first recipe' ) }
                </span>
                <h2>{ __wprm( 'Create your first recipe post' ) }</h2>
                <p>
                    { __wprm( 'Start the way that suits you. What you make is kept, and WP Recipe Maker helps you put it in a post once it is saved.' ) }
                </p>
                <ul className="wprm-admin-manage-first-recipe-ways">
                    <li>
                        <button type="button" className="button button-primary button-hero" onClick={ paste }>
                            { __wprm( 'Paste a recipe you already wrote' ) }
                        </button>
                    </li>
                    <li>
                        <button type="button" className="button button-hero" onClick={ props.onCreate }>
                            { __wprm( 'Write a new recipe' ) }
                        </button>
                    </li>
                    {
                        home
                        &&
                        <li>
                            <a className="button button-hero" href={ `${ home }#/example` }>
                                { __wprm( 'Look around with an example first' ) }
                            </a>
                        </li>
                    }
                </ul>
                {
                    onboarding.importUrl
                    &&
                    <p className="wprm-admin-manage-first-recipe-import">
                        { __wprm( 'Coming from another recipe plugin?' ) } <a href={ onboarding.importUrl }>{ __wprm( 'Bring your recipes over' ) }</a>
                    </p>
                }
            </div>
            <div className="wprm-admin-manage-first-recipe-example">
                <span className="wprm-admin-manage-first-recipe-example-label">
                    { __wprm( 'Example recipe card' ) }
                </span>
                <img
                    src={ `${ wprm_admin.wprm_url }assets/images/demo-recipe.jpg` }
                    alt={ __wprm( 'Weeknight Vegetable Pizza' ) }
                />
                <div className="wprm-admin-manage-first-recipe-example-body">
                    <h3>{ __wprm( 'Weeknight Vegetable Pizza' ) }</h3>
                    <p>{ __wprm( 'A crisp, colorful pizza with peppers, olives, and fresh herbs.' ) }</p>
                    <div className="wprm-admin-manage-first-recipe-example-meta">
                        <span>{ __wprm( '30 minutes' ) }</span>
                        <span>{ __wprm( '4 servings' ) }</span>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default FirstRecipeEmptyState;
