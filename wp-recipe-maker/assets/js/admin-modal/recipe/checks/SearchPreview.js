import React from 'react';

import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';

import { getSearchTotalTime } from './client-checks';

const formatDuration = ( minutes ) => {
    const hours = Math.floor( minutes / 60 );
    const rest = minutes % 60;

    if ( ! hours ) {
        return formatText( __wprm( '%minutes% min' ), { minutes: rest } );
    }

    return rest ? formatText( __wprm( '%hours% hr %minutes% min' ), { hours, minutes: rest } ) : formatText( __wprm( '%hours% hr' ), { hours } );
};

/**
 * How the recipe could look as a Google recipe result, from the unsaved recipe
 * (docs/plans/archive/20.0.0-recipe-modal.md, section 9.3). An illustration, never a score. Each
 * missing part is a gap that takes you to the field.
 *
 * @param {Object}   props
 * @param {Object}   props.recipe   Recipe as it is in the editor.
 * @param {string}   props.siteName Site name.
 * @param {Function} props.onFix    Go to a target: ( { section, field } ).
 */
const SearchPreview = ( { recipe, siteName, onFix } ) => {
    const minutes = getSearchTotalTime( recipe );
    const nutrition = recipe.nutrition && ! Array.isArray( recipe.nutrition ) ? recipe.nutrition : {};
    const calories = nutrition.calories || 0 === nutrition.calories ? nutrition.calories : null;
    const rating = recipe.rating || {};
    const ratingCount = parseInt( rating.count, 10 ) || 0;
    const ratingAverage = parseFloat( rating.average ) || 0;
    const name = String( recipe.name || '' ).replace( /<[^>]*>/g, '' ).trim();

    const gap = ( label, target ) => (
        <button type="button" className="wprm-search-preview-gap" onClick={ () => onFix( target ) }>{ label }</button>
    );

    return (
        <figure className="wprm-search-preview">
            <div className="wprm-search-preview-result">
                <div className="wprm-search-preview-thumb">
                    {
                        recipe.image_url
                        ? <img src={ recipe.image_url } alt="" />
                        : gap( __wprm( 'No photo' ), { section: 'general', field: 'photo' } )
                    }
                </div>
                <div className="wprm-search-preview-body">
                    <div className="wprm-search-preview-site">{ siteName }</div>
                    <div className="wprm-search-preview-title">{ name || gap( __wprm( 'No name' ), { section: 'general', field: 'name' } ) }</div>
                    <div className="wprm-search-preview-meta">
                        {
                            ratingCount
                            ?
                            <span className="wprm-search-preview-rating" aria-label={ formatText( __wprm( '%rating% / 5, %count% ratings' ), { rating: ratingAverage, count: ratingCount } ) }>
                                <span aria-hidden="true">{ '★★★★★'.slice( 0, Math.round( ratingAverage ) ) }{ '☆☆☆☆☆'.slice( 0, 5 - Math.round( ratingAverage ) ) }</span> ({ ratingCount })
                            </span>
                            :
                            <span className="wprm-search-preview-muted">{ __wprm( 'No ratings yet' ) }</span>
                        }
                        { minutes ? <span>{ formatDuration( minutes ) }</span> : gap( __wprm( 'No time' ), { section: 'times' } ) }
                        { null !== calories && '' !== calories ? <span>{ formatText( __wprm( '%calories% cal' ), { calories } ) }</span> : gap( __wprm( 'No calories' ), { section: 'nutrition' } ) }
                    </div>
                </div>
            </div>
            <figcaption>{ __wprm( 'An illustration. Google decides whether and how to show your recipe.' ) }</figcaption>
        </figure>
    );
};
export default SearchPreview;
