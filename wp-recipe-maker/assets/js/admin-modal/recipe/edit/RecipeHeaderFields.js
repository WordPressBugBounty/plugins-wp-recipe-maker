import React, { useId } from 'react';

import { __wprm } from 'Shared/Translations';
import HelpIcon from 'Shared/HelpIcon';

/**
 * Recipe type and author, as two quiet selects in the Recipe section's header
 * (docs/plans/archive/20.0.0-recipe-modal.md, section 20, item 19). They are set once for most
 * recipes, so they stay out of the way but are never behind a click.
 *
 * @param {Object}   props
 * @param {Object}   props.recipe         Recipe.
 * @param {boolean}  props.showType       Whether the type shows: it can be switched off in
 *                                        Editor preferences (field general.type).
 * @param {Function} props.onRecipeChange Change the recipe: ( fields, history options ).
 */
const RecipeHeaderFields = ( props ) => {
    const { recipe } = props;
    const typeId = useId();
    const authorId = useId();
    const onChange = ( fields, historyKey ) => props.onRecipeChange( fields, { historyMode: 'immediate', historyBoundary: true, historyKey } );

    const authorOptions = wprm_admin_modal.options.author;
    const author = authorOptions.find( ( option ) => option.value === recipe.author_display );

    return (
        <div className="wprm-recipe-editor-header-fields">
            {
                false !== props.showType
                &&
                // The help sits beside the label, not in it, so it isn't part of the select's name.
                <span className="wprm-recipe-editor-header-field" data-wprm-target="general.type">
                    <label htmlFor={ typeId }>{ __wprm( 'Type' ) }</label>
                    <HelpIcon help={ __wprm( 'Make sure to pick the right recipe type to ensure we include the correct metadata.' ) } />
                    <select
                        id={ typeId }
                        name="recipe-type"
                        value={ recipe.type }
                        onChange={ ( e ) => onChange( { type: e.target.value }, 'general:type' ) }
                    >
                        <option value="food">{ __wprm( 'Food Recipe' ) }</option>
                        <option value="howto">{ __wprm( 'How-to Instructions' ) }</option>
                        <option value="other">{ __wprm( 'Other (no metadata)' ) }</option>
                    </select>
                </span>
            }
            {
                // Not shown when set to "Same author for every recipe".
                ! ( author && 'same' === author.actual )
                &&
                // Like the type, the help sits beside the label so it isn't part of the select's name.
                <span className="wprm-recipe-editor-header-field" data-wprm-target="general.author">
                    <label htmlFor={ authorId }>{ __wprm( 'Author' ) }</label>
                    {
                        // Hiding the byline doesn't remove the author from the recipe metadata, so say where that name comes from.
                        author && 'disabled' === author.actual
                        &&
                        <HelpIcon
                            label={ __wprm( 'About the hidden author' ) }
                            help={
                                'default' === author.value
                                ? __wprm( 'The default setting hides the byline on the recipe card. When WP Recipe Maker generates structured data, it uses the recipe post author\'s WordPress display name. You can change that name under Users → Profile → Display name publicly as.' )
                                : __wprm( 'Hides the byline on the recipe card. When WP Recipe Maker generates structured data, it uses the recipe post author\'s WordPress display name. You can change that name under Users → Profile → Display name publicly as.' )
                            }
                        />
                    }
                    <select
                        id={ authorId }
                        name="recipe-author"
                        value={ recipe.author_display }
                        onChange={ ( e ) => onChange( { author_display: e.target.value }, 'general:author_display' ) }
                    >
                        {
                            authorOptions.filter( ( option ) => 'same' !== option.actual ).map( ( option ) => (
                                <option key={ option.value } value={ option.value }>{ option.label }</option>
                            ) )
                        }
                    </select>
                </span>
            }
        </div>
    );
};
export default RecipeHeaderFields;
