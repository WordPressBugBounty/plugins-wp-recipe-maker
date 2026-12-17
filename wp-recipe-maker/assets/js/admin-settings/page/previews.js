import React from 'react';

import 'tippy.js/dist/tippy.css';

import { __wprm } from 'Shared/Translations';

import TryAmount from './TryAmount';
import { amountForServings, commentFormSvg, commentStars, ratingSamples, scaledAmount, snippetSpot, starClasses, typedAmount } from '../model/previews';

import ratingStars0 from '../../../icons/rating/stars-0.svg';
import ratingStars1 from '../../../icons/rating/stars-1.svg';
import ratingStars2 from '../../../icons/rating/stars-2.svg';
import ratingStars3 from '../../../icons/rating/stars-3.svg';
import ratingStars4 from '../../../icons/rating/stars-4.svg';
import ratingStars5 from '../../../icons/rating/stars-5.svg';
import ratingStarsAlt0 from '../../../icons/rating/stars-alt-0.svg';
import ratingStarsAlt1 from '../../../icons/rating/stars-alt-1.svg';
import ratingStarsAlt2 from '../../../icons/rating/stars-alt-2.svg';
import ratingStarsAlt3 from '../../../icons/rating/stars-alt-3.svg';
import ratingStarsAlt4 from '../../../icons/rating/stars-alt-4.svg';
import ratingStarsAlt5 from '../../../icons/rating/stars-alt-5.svg';
import starEmpty from '../../../icons/star-empty.svg';
import starFull from '../../../icons/star-full.svg';
import starAltEmpty from '../../../icons/star-alt-empty.svg';
import starAltFull from '../../../icons/star-alt-full.svg';

// The comment form's images for 0 to 5 stars, per star style.
const RATING_STARS = [ ratingStars0, ratingStars1, ratingStars2, ratingStars3, ratingStars4, ratingStars5 ];
const RATING_STARS_ALT = [ ratingStarsAlt0, ratingStarsAlt1, ratingStarsAlt2, ratingStarsAlt3, ratingStarsAlt4, ratingStarsAlt5 ];

/**
 * Small previews at the top of a section, for settings that are easier seen than described
 * (pick 5C, section 3.10). They use the current values, so they change before saving.
 *
 * A preview shows only what a visitor gets with these values (section 11.6 of the plan): the front
 * end's own markup classes and stylesheets (loaded inside .wprm-sp-preview by settings-page.scss,
 * so they cannot restyle the rest of wp-admin), and its own functions for texts and numbers
 * (model/previews.js). The illustrations are inert: nothing in them can be clicked or focused. What a setting does not decide, like the recipe template's colours
 * or the theme's font, is shown neutral with a short note.
 */

const luminance = ( hex ) => {
    const value = String( hex || '' ).replace( '#', '' );
    const full = 3 === value.length ? value.split( '' ).map( ( c ) => c + c ).join( '' ) : value;
    if ( ! /^[0-9a-f]{6}$/i.test( full ) ) {
        return null;
    }
    const channel = ( i ) => {
        const c = parseInt( full.substr( i, 2 ), 16 ) / 255;
        return c <= 0.03928 ? c / 12.92 : Math.pow( ( c + 0.055 ) / 1.055, 2.4 );
    };
    return 0.2126 * channel( 0 ) + 0.7152 * channel( 2 ) + 0.0722 * channel( 4 );
};

/**
 * WCAG contrast ratio of two colours, or null.
 */
export const contrast = ( a, b ) => {
    const la = luminance( a );
    const lb = luminance( b );
    if ( null === la || null === lb ) {
        return null;
    }
    return ( Math.max( la, lb ) + 0.05 ) / ( Math.min( la, lb ) + 0.05 );
};

const ContrastWarning = ( { pairs } ) => {
    const low = pairs.map( ( pair ) => ( { ...pair, ratio: contrast( pair.fg, pair.bg ) } ) ).filter( ( pair ) => null !== pair.ratio && pair.ratio < 4.5 );
    if ( ! low.length ) {
        return null;
    }
    return (
        <span className="wprm-sp-chip wprm-sp-chip-amber wprm-sp-contrast">
            { low.map( ( pair ) => __wprm( '%what% is hard to read: contrast %ratio%, aim for 4.5' ).replace( '%what%', pair.what ).replace( '%ratio%', pair.ratio.toFixed( 1 ) ) ).join( ' · ' ) }
        </span>
    );
};

const Strip = ( { children, note } ) => (
    <div className="wprm-sp-preview" aria-label={ __wprm( 'Preview' ) } role="group">
        <span className="wprm-sp-preview-label" aria-hidden="true">{ __wprm( 'Preview' ) }</span>
        <div className="wprm-sp-preview-content">{ children }</div>
        { note && <p className="wprm-sp-muted wprm-sp-preview-note">{ note }</p> }
    </div>
);

/**
 * Contents of an SVG file imported by webpack (asset/inline gives a data URI).
 */
const svgSource = ( uri ) => {
    const [ meta, data ] = String( uri ).split( ',' );
    return -1 !== meta.indexOf( ';base64' ) ? window.atob( data ) : decodeURIComponent( data );
};

/**
 * A ref that sets inline styles with !important, as the comment form template does.
 */
const importantStyle = ( styles ) => ( element ) => {
    if ( element ) {
        Object.keys( styles ).forEach( ( property ) => element.style.setProperty( property, styles[ property ], 'important' ) );
    }
};

/**
 * A ref that makes an illustration inert: its buttons, links and fields cannot be clicked, focused
 * or read out as real controls.
 */
const still = ( element ) => {
    if ( element ) {
        element.setAttribute( 'inert', '' );
    }
};

let uid = 0;
const nextId = ( prefix ) => {
    uid++;
    return `${ prefix }-${ uid }`;
};

/**
 * Recipe card stars as WPRM_SC_Rating::get_stars() and get_stars_style() output them, in the
 * shortcode's default colour: the recipe template sets its own.
 */
const RecipeStars = ( { average, pointy, dimmed = false } ) => {
    const id = React.useMemo( () => nextId( 'wprm-sp-preview-rating' ), [] );
    const color = '#343434';
    const icon = svgSource( pointy ? starEmpty : starAltEmpty ).replace( /#[0-9a-f]{3,6}/gi, color );
    const gradient = ( name, stops ) => `<defs><linearGradient id="${ id }-${ name }"><stop offset="0%" stop-opacity="1" /><stop offset="${ stops }%" stop-opacity="1" /><stop offset="${ stops }%" stop-opacity="0" /><stop offset="100%" stop-opacity="0" /></linearGradient></defs>`;
    const style = `#${ id } .wprm-rating-star.wprm-rating-star-full svg * { fill: ${ color }; }`
        // "Transparent Stars when not Voted", as WPRMP_SC_Rating outputs it for a visitor who can vote.
        + ( dimmed ? `#${ id } svg * { fill-opacity: 0.3; }` : '' )
        + [ '33', '50', '66' ].map( ( part ) => `#${ id } .wprm-rating-star.wprm-rating-star-${ part } svg * { fill: url(#${ id }-${ part }); } linearGradient#${ id }-${ part } stop { stop-color: ${ color }; }` ).join( '' );
    return (
        <span className="wprm-sp-preview-stars" aria-hidden="true">
            <style>{ style }</style>
            <svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style={ { display: 'block', width: 0, height: 0 } } dangerouslySetInnerHTML={ { __html: gradient( '33', 33 ) + gradient( '50', 50 ) + gradient( '66', 66 ) } } />
            <span id={ id } className="wprm-recipe-rating">
                { starClasses( average ).map( ( type, i ) => (
                    <span key={ i } className={ `wprm-rating-star wprm-rating-star-${ i + 1 } wprm-rating-star-${ type }` } dangerouslySetInnerHTML={ { __html: icon } } />
                ) ) }
            </span>
        </span>
    );
};

/**
 * Star Ratings: the stars and the rating details text on a recipe card, for no votes (only with
 * User Ratings, without them the card shows nothing then), one vote and several votes.
 */
const RatingsPreview = ( { values } ) => (
    <Strip note={ __wprm( 'Star colour and size come from the recipe template. As a visitor who has not voted sees it.' ) }>
        <span className="wprm-sp-preview-ratings">
            { ratingSamples( values ).map( ( sample ) => (
                <span key={ sample.key } className="wprm-sp-preview-rating" data-sample={ sample.key }>
                    <RecipeStars average={ sample.average } pointy={ 'pointy' === values.rating_stars_style } dimmed={ !! values.features_user_ratings && !! values.user_ratings_indicate_not_voted } />
                    <span className="wprm-recipe-rating-details" dangerouslySetInnerHTML={ { __html: sample.html } } />
                </span>
            ) ) }
        </span>
    </Strip>
);

/**
 * Comment Ratings: the stars in the comment form (comment-rating-form.php, with 4 stars picked) and
 * in a posted comment (comment-rating.php), with the front end's comment rating styles.
 */
const CommentStarsPreview = ( { values } ) => {
    const name = React.useMemo( () => nextId( 'wprm-sp-preview-comment-rating' ), [] );
    const look = commentStars( values );
    const pointy = 'pointy' === values.rating_stars_style;
    const { size, padding, color } = look.form;
    const stars = pointy ? RATING_STARS : RATING_STARS_ALT;
    const inputSize = `${ size + 2 * padding }px`;
    const spanStyle = { width: `${ 5 * size + 10 * padding }px`, height: `${ size + 2 * padding }px` };
    const posted = look.posted;
    const full = svgSource( pointy ? starFull : starAltFull );
    const empty = svgSource( pointy ? starEmpty : starAltEmpty );

    return (
        <Strip note={ values.features_custom_style ? null : __wprm( 'Without Custom Style, posted comments keep 16px stars in #343434.' ) }>
            <div className="wprm-sp-preview-pair" data-part="form">
                <span className="wprm-sp-muted">{ __wprm( 'Comment form' ) }</span>
                { /* The form's own markup, with the fourth star picked. */ }
                <div className="comment-form-wprm-rating" aria-hidden="true" ref={ still } style={ { '--comment-rating-star-color': color } }>
                    <span className="wprm-rating-stars">
                        <fieldset className="wprm-comment-ratings-container">
                            { stars.map( ( svg, star ) => (
                                <React.Fragment key={ star }>
                                    <input name={ name } value={ star } type="radio" tabIndex="-1" defaultChecked={ 4 === star } ref={ importantStyle( 0 === star ? { 'margin-left': `-${ size + padding }px`, width: inputSize, height: inputSize } : { width: inputSize, height: inputSize } ) } />
                                    <span ref={ importantStyle( spanStyle ) } dangerouslySetInnerHTML={ { __html: commentFormSvg( svgSource( svg ), size, padding, color ) } } />
                                </React.Fragment>
                            ) ) }
                        </fieldset>
                    </span>
                </div>
            </div>
            <div className="wprm-sp-preview-pair" data-part="posted">
                <span className="wprm-sp-muted">{ __wprm( 'A posted comment' ) }</span>
                {
                    posted.combined
                    ? <img className="wprm-comment-rating" src={ stars[ 4 ] } alt="" width="80" height="16" style={ { width: `${ 5 * posted.size }px`, height: `${ posted.size }px` } } />
                    : <div className="wprm-comment-rating" style={ { '--comment-rating-star-color': posted.color, '--wprm-sp-star-size': `${ posted.size }px` } }>
                        <span className="wprm-rating-stars" style={ posted.padding ? { margin: `0 -${ posted.padding }px` } : undefined }>
                            { [ 1, 2, 3, 4, 5 ].map( ( i ) => (
                                <span key={ i } className={ `wprm-rating-star wprm-rating-star-${ i <= 4 ? 'full' : 'empty' }` } style={ posted.padding ? { padding: `0 ${ posted.padding }px` } : undefined } dangerouslySetInnerHTML={ { __html: i <= 4 ? full : empty } } />
                            ) ) }
                        </span>
                    </div>
                }
            </div>
        </Strip>
    );
};

/**
 * Fractions: amounts calculated after a servings change, by the front end's formatQuantity().
 */
const FractionsPreview = ( { values } ) => (
    <Strip>
        <span className="wprm-sp-preview-text">
            <span className="wprm-sp-muted">{ __wprm( 'After a servings change:' ) }</span>
            { [ 1.25, 1 / 3, 2.6 ].map( ( amount ) => (
                <span key={ amount } className="wprm-sp-preview-amount">{ typedAmount( amount, values ) } → <strong>{ scaledAmount( amount, values ) }</strong></span>
            ) ) }
        </span>
    </Strip>
);

/**
 * Popup Modal: the window as modal.scss styles it, with the --wprm-popup-* variables the custom CSS
 * sets (WPRM_Assets::get_custom_css()). Without the overlay: it sits in the strip.
 */
const ModalPreview = ( { values } ) => {
    const fontSize = parseInt( values.modal_font_size, 10 );
    const style = {
        '--wprm-popup-font-size': `${ Number.isNaN( fontSize ) ? 0 : fontSize }px`,
        '--wprm-popup-background': values.modal_background_color,
        '--wprm-popup-title': values.modal_title_color,
        '--wprm-popup-content': values.modal_content_color,
        '--wprm-popup-button-background': values.modal_button_background_color,
        '--wprm-popup-button-text': values.modal_button_text_color,
    };
    return (
        <Strip note={ __wprm( 'On your site the popup uses your theme’s font.' ) }>
            <div className="wprm-sp-preview-modal" style={ style } aria-hidden="true" ref={ still }>
                <div className="wprm-popup-modal__container">
                    <header className="wprm-popup-modal__header">
                        <h2 className="wprm-popup-modal__title">{ __wprm( 'Popup title' ) }</h2>
                        <button type="button" className="wprm-popup-modal__close" tabIndex="-1" />
                    </header>
                    <div className="wprm-popup-modal__content">
                        <p>{ __wprm( 'Content of the popup, like a form or a message.' ) }</p>
                    </div>
                    <footer className="wprm-popup-modal__footer">
                        <button type="button" className="wprm-popup-modal__btn wprm-popup-modal__btn-primary" tabIndex="-1">{ __wprm( 'Main button' ) }</button>
                        <button type="button" className="wprm-popup-modal__btn wprm-popup-modal__btn--secondary" tabIndex="-1">{ __wprm( 'Second button' ) }</button>
                    </footer>
                </div>
            </div>
            <ContrastWarning pairs={ [
                { what: __wprm( 'Button text' ), fg: values.modal_button_text_color, bg: values.modal_button_background_color },
                { what: __wprm( 'Text' ), fg: values.modal_content_color, bg: values.modal_background_color },
            ] } />
        </Strip>
    );
};

/**
 * Tooltips: a tippy box with the "wprm" theme, coloured as the custom CSS does, with a dropdown
 * when that is styled.
 */
const TooltipPreview = ( { values } ) => {
    const dropdown = values.tooltip_dropdown_styling ? {
        fontSize: `${ parseInt( values.tooltip_dropdown_font_size, 10 ) || 0 }px`,
        backgroundColor: values.tooltip_dropdown_background_color,
        border: `1px solid ${ values.tooltip_dropdown_border_color }`,
        color: values.tooltip_dropdown_text_color,
    } : null;
    return (
        <Strip note={ __wprm( 'On your site the tooltip uses your theme’s font.' ) }>
            <div className="wprm-sp-preview-tooltip" aria-hidden="true" ref={ still }>
                <div className="tippy-box" data-theme="wprm" data-placement="top" style={ { backgroundColor: values.tooltip_background_color, color: values.tooltip_text_color } }>
                    <div className="tippy-content">
                        { __wprm( 'A tooltip with' ) } <a href="#" tabIndex="-1" onClick={ ( event ) => event.preventDefault() } style={ { color: values.tooltip_link_color } }>{ __wprm( 'a link' ) }</a>
                        { dropdown && <> <select tabIndex="-1" style={ dropdown }><option>{ __wprm( 'Dropdown' ) }</option></select></> }
                    </div>
                    <div className="tippy-arrow" style={ { position: 'absolute', left: 'calc(50% - 8px)', color: values.tooltip_background_color } } />
                </div>
            </div>
            <ContrastWarning pairs={ [ { what: __wprm( 'Tooltip text' ), fg: values.tooltip_text_color, bg: values.tooltip_background_color } ] } />
        </Strip>
    );
};

/**
 * Glossary terms: the term with the rules WPRM_Assets::custom_css() writes for .wprm-glossary-term.
 */
const GlossaryPreview = ( { values } ) => {
    let style = {};
    if ( values.glossary_terms_styling ) {
        style = { color: values.glossary_terms_text_color };
        if ( 'regular' === values.glossary_terms_underline ) {
            style.textDecoration = 'underline';
        } else if ( [ 'dotted', 'dashed' ].includes( values.glossary_terms_underline ) ) {
            style.borderBottom = `1px ${ values.glossary_terms_underline } ${ values.glossary_terms_text_color }`;
        }
        if ( 'none' !== values.glossary_terms_hover_cursor ) {
            style.cursor = values.glossary_terms_hover_cursor;
        }
    }
    return (
        <Strip>
            <span className="wprm-sp-preview-sentence">
                { __wprm( 'Gently' ) } <span className="wprm-glossary-term" style={ style }>{ __wprm( 'fold' ) }</span> { __wprm( 'the egg whites into the batter.' ) }
            </span>
        </Strip>
    );
};

/**
 * Recipe Snippets in the Modern mode: where the snippet goes in a post. A placement diagram only:
 * the snippet's look is its snippet template's, in the Template Editor.
 */
const SnippetPlacementPreview = ( { values } ) => {
    const spot = snippetSpot( values );
    const snippet = <span key="snippet" className="wprm-sp-preview-post-snippet">{ __wprm( 'Snippet' ) }</span>;
    const parts = [
        <span key="title" className="wprm-sp-preview-post-title">{ __wprm( 'Post title' ) }</span>,
        'start' === spot ? snippet : null,
        <span key="p1" className="wprm-sp-preview-post-line" />,
        'after_first_paragraph' === spot ? snippet : null,
        <span key="image" className="wprm-sp-preview-post-image" />,
        'after_first_image' === spot ? snippet : null,
        <span key="p2" className="wprm-sp-preview-post-line is-short" />,
        <span key="card" className="wprm-sp-preview-post-card">{ __wprm( 'Recipe card' ) }</span>,
    ];
    let note = null;
    if ( ! spot ) {
        note = __wprm( 'Not added automatically: use the [wprm-recipe-snippet] shortcode where you want it.' );
    } else if ( 'after_first_div' === values.recipe_snippets_automatically_add_placement ) {
        note = __wprm( 'After the first closing div before the recipe card. A post without one, like this one, gets it at the start.' );
    } else if ( 'start' !== spot ) {
        note = __wprm( 'When the post has none before the recipe card, it goes at the start.' );
    }
    return (
        <Strip note={ note }>
            <span className="wprm-sp-preview-post" aria-hidden="true">{ parts }</span>
        </Strip>
    );
};

/**
 * Adjustable Servings (both modes): amounts after changing 4 servings to 6, by the front end's
 * formatQuantity() with these values.
 */
const ScalingPreview = ( { values } ) => (
    <Strip>
        <span className="wprm-sp-preview-text">
            <span className="wprm-sp-muted">{ __wprm( '4 servings → 6:' ) }</span>
            <span className="wprm-sp-preview-amount">{ typedAmount( 1.15, values ) } { __wprm( 'tsp' ) } → <strong>{ amountForServings( 1.15, 4, 6, values ) } { __wprm( 'tsp' ) }</strong></span>
            <span className="wprm-sp-preview-amount">{ typedAmount( 800, values ) } g → <strong>{ amountForServings( 800, 4, 6, values ) } g</strong></span>
        </span>
        <TryAmount values={ values } />
    </Strip>
);

// trigger setting id => preview, shown at the top of the section that has the trigger.
const SECTION_PREVIEWS = {
    rating_details_multiple: RatingsPreview,
    fractions_use_mixed: FractionsPreview,
    modal_background_color: ModalPreview,
    tooltip_background_color: TooltipPreview,
    glossary_terms_text_color: GlossaryPreview,
    comment_rating_star_size: CommentStarsPreview,
    adjustable_servings_round_to_decimals: ScalingPreview,
    recipe_snippets_automatically_add_modern: SnippetPlacementPreview,
};

/**
 * The preview for a section, if one of its rows is a trigger.
 *
 * @param {Object} section Built section.
 * @return {Object|null} { Component, row }
 */
export const getSectionPreview = ( section ) => {
    const row = section.rows.find( ( r ) => r.id && SECTION_PREVIEWS[ r.id ] && ! r.fromCatalog );
    return row ? { Component: SECTION_PREVIEWS[ row.id ], row } : null;
};

/**
 * Placeholders a text setting understands, like %average%, from its default and description.
 *
 * @param {Object} row Row.
 * @return {Array}
 */
export const getPlaceholders = ( row ) => {
    if ( ! [ 'text', 'textarea' ].includes( row.type ) ) {
        return [];
    }
    const source = `${ 'string' === typeof row.default ? row.default : '' } ${ row.description || '' }`;
    return [ ...new Set( source.match( /%[a-z_]+%/g ) || [] ) ];
};

