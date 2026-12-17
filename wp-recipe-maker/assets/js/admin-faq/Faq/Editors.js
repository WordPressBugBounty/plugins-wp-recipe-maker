import React from 'react';
import { __wprm } from 'Shared/Translations';

const imgUrl = wprm_admin.wprm_url + 'assets/images/faq/creating/';

const EditorScreenshots = ( { editor } ) => {
    const images = {
        block: <img loading="lazy" src={ imgUrl + 'gutenberg-block.png' } alt={ __wprm( 'WPRM block in the Gutenberg block inserter' ) } />,
        classic: <img loading="lazy" src={ imgUrl + 'classic-editor-buttons.png' } alt={ __wprm( 'WP Recipe Maker button in the Classic Editor toolbar' ) } />,
        elementor: <>
            <img loading="lazy" src={ imgUrl + 'elementor-widget.png' } alt={ __wprm( 'WPRM recipe widget in Elementor' ) } />
            <img loading="lazy" src={ imgUrl + 'elementor-select-recipe.png' } alt={ __wprm( 'Selecting a recipe in Elementor by searching recipe name' ) } />
        </>,
        divi: <>
            <img loading="lazy" src={ imgUrl + 'divi-insert.png' } alt={ __wprm( 'WPRM recipe module in Divi builder' ) } />
            <img loading="lazy" src={ imgUrl + 'divi-module.png' } alt={ __wprm( 'Divi module settings showing recipe ID field' ) } />
        </>,
        other: <img loading="lazy" src={ imgUrl + 'page-builder.png' } alt={ __wprm( 'Recipe shortcode inserted in a page builder content area' ) } />,
    };

    return (
        <details className="wprm-help-screenshots">
            <summary>{ __wprm( 'Show screenshots' ) }</summary>
            { images[ editor ] }
            { ( 'block' === editor || 'classic' === editor ) && <p>{ __wprm( 'With Premium, "Duplicate a recipe" starts from a copy of one of your recipes.' ) }</p> }
        </details>
    );
};

export default EditorScreenshots;
