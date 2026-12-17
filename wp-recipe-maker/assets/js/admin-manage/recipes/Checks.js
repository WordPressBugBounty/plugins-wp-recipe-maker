import React from 'react';
import he from 'he';

import { __wprm } from 'Shared/Translations';
import ManageIcon from '../table/icons';
import SeoIndicator, { getFieldLabel } from './SeoIndicator';
import { openSeoTarget } from './SeoTarget';

/**
 * A short name for what a check found, to list in the Checks column.
 *
 * @param {Object} issue      Issue as stored in wprm_seo.
 * @param {string} recipeType food, howto or other.
 * @return {string} Label.
 */
export const getCheckLabel = ( issue, recipeType ) => {
    switch ( issue.id ) {
        case 'not_in_post':
            return __wprm( 'Not in a post' );
        case 'not_first_recipe':
            return __wprm( 'Not first in its post' );
        case 'video_unavailable':
            return __wprm( 'Video' );
        case 'rating':
            return __wprm( 'Ratings' );
        case 'ratings_disabled':
            return __wprm( 'Ratings turned off' );
        case 'image_size':
            return __wprm( 'Image size' );
    }
    return getFieldLabel( issue.id, recipeType );
};

/**
 * What the "Checks" filter can look for: "missing any of …".
 * The values are the issue ids the recipe editor's checks store, and "required" for anything
 * Google requires.
 */
export const getCheckOptions = () => [
    { value: 'required', label: __wprm( 'Anything Google requires' ) },
    { value: 'image', label: __wprm( 'Image' ) },
    { value: 'summary', label: __wprm( 'Summary' ) },
    { value: 'times', label: __wprm( 'Times' ) },
    { value: 'servings', label: __wprm( 'Servings' ) },
    { value: 'ingredients', label: __wprm( 'Ingredients' ) },
    { value: 'instructions', label: __wprm( 'Instructions' ) },
    { value: 'course', label: __wprm( 'Course' ) },
    { value: 'cuisine', label: __wprm( 'Cuisine' ) },
    { value: 'keyword', label: __wprm( 'Keyword' ) },
    { value: 'calories', label: __wprm( 'Calories' ) },
    { value: 'video_name', label: __wprm( 'Video' ) },
    { value: 'image_size', label: __wprm( 'Image size' ) },
    { value: 'rating', label: __wprm( 'Ratings' ) },
    { value: 'not_in_post', label: __wprm( 'Not in a post' ) },
];

// The overall results the SEO column filtered on before.
export const getCheckLegacyOptions = () => [
    { value: 'bad', label: __wprm( 'Not eligible for rich results' ) },
    { value: 'warning', label: __wprm( 'Incomplete' ) },
    { value: 'rating', label: __wprm( 'Complete, apart from ratings' ) },
    { value: 'good', label: __wprm( 'All good' ) },
    { value: 'other', label: __wprm( 'Not checked' ) },
];

const getTextWithoutHtml = ( value ) => {
    const div = document.createElement( 'div' );
    div.innerHTML = value;
    return div.textContent || div.innerText || '';
};

/**
 * The Checks cell: how many things are missing and the first three, or "All good".
 * Hover or focus shows the same explanation as the SEO bar did; a click opens the recipe at
 * the first thing to fix.
 */
export const ChecksCell = ( { recipe, onSaved } ) => {
    const seo = recipe.seo;
    if ( ! seo || ! seo.type ) {
        return null;
    }

    const type = `${ seo.type }`.trim();
    const issues = Array.isArray( seo.issues ) ? seo.issues : [];
    const onOpenTarget = recipe.editable ? ( target ) => openSeoTarget( {
        ...recipe,
        name: recipe.name ? he.decode( getTextWithoutHtml( recipe.name ) ) : '',
    }, onSaved, target ) : false;

    let summary;
    if ( 'other' === type ) {
        summary = <span className="wprm-manage-checks-none">{ __wprm( 'Not checked' ) }</span>;
    } else if ( 'missing' === type ) {
        summary = <span className="wprm-manage-checks-none">{ __wprm( 'Not checked yet' ) }</span>;
    } else if ( 'good' === type || 0 === issues.length ) {
        summary = <span className="wprm-manage-checks-good"><ManageIcon type="check" />{ __wprm( 'All good' ) }</span>;
    } else {
        const labels = [];
        issues.forEach( ( issue ) => {
            const label = getCheckLabel( issue, recipe.type );
            if ( label && ! labels.includes( label ) ) {
                labels.push( label );
            }
        } );
        const required = issues.some( ( issue ) => 'required' === issue.level ) || 'bad' === type;
        summary = (
            <span className={ `wprm-manage-checks-list ${ required ? 'wprm-manage-checks-required' : 'wprm-manage-checks-suggested' }` }>
                <b>{ labels.length }</b>
                <span className="wprm-manage-checks-labels">
                    { labels.slice( 0, 3 ).join( ' · ' ) }
                </span>
                {/* Outside the names, so it stays visible when they are cut short. */}
                { 3 < labels.length && <span className="wprm-manage-muted wprm-manage-checks-more">+{ labels.length - 3 }</span> }
            </span>
        );
    }

    return (
        <SeoIndicator
            seo={ seo }
            recipeType={ recipe.type }
            testUrl={ recipe.seo_test_url }
            recipeName={ recipe.name }
            onOpenTarget={ onOpenTarget }
        >
            { summary }
        </SeoIndicator>
    );
};
