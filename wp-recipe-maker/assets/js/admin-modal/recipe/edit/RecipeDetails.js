import React, { useEffect, useRef } from 'react';

import '../../../../css/admin/modal/recipe/fields/general.scss';
import '../../../../css/admin/modal/recipe/fields/media.scss';

import { __wprm } from 'Shared/Translations';
import FieldContainer from '../../fields/FieldContainer';
import FieldText from '../../fields/FieldText';
import FieldRichText from '../../fields/FieldRichText';
import FieldImage from '../../fields/FieldImage';
import FieldPinImage from '../../fields/FieldPinImage';
import FieldVideo from '../../fields/FieldVideo';
import FieldAdvancedServings from '../../fields/FieldAdvancedServings';

import ServingsUnit, { useServingsUnitForms } from './ServingsUnit';
import StartFrom from './StartFrom';

/**
 * The Recipe section: what every recipe needs, plus optional fields that stay quiet until
 * used (docs/plans/archive/20.0.0-recipe-modal.md, section 4.1 and section 20, item 19). The photo
 * sits beside the name and summary, like on the recipe card, with the pin image and video
 * as small tiles under it; the servings and estimated cost follow the summary. Recipe type
 * and author are in the section's header (RecipeHeaderFields). Replaces the General, Media
 * and Import groups; their ids resolve to fields here (registry/aliases.js). Times are their
 * own section (RecipeTimes).
 *
 * @param {Object}   props
 * @param {Object}   props.recipe        Recipe.
 * @param {Object}   props.fields        Optional fields as resolved: { id: { visible, available } }.
 * @param {boolean}  props.mentionUpgrades Whether a field may say what an upgrade adds.
 * @param {Function} props.onRevealField Show a When used field: ( id ).
 * @param {Function} props.onStartFrom   Start from a paste, AI, an existing recipe or a backup.
 * @param {boolean}  props.isNewRecipe   Whether the recipe hasn't been saved yet.
 */
const RecipeDetails = ( props ) => {
    const { recipe } = props;
    const onChange = ( fields, historyKey, historyMode = 'debounced', historyBoundary = false ) => {
        props.onRecipeChange( fields, { historyMode, historyBoundary, historyKey } );
    };

    // Debounced while typing, closed as one undo step when leaving the field.
    const textHandlers = ( key, historyKey ) => ( {
        onChange: ( value ) => onChange( { [ key ]: value }, historyKey ),
        onBlur: ( value ) => onChange( { [ key ]: value }, historyKey, 'debounced', true ),
    } );

    const field = ( id ) => props.fields && props.fields[ id ] ? props.fields[ id ] : { visible: false, available: false };

    // Optional fields are Always by default: in place, quiet while empty. Set to When used,
    // one the recipe doesn't use yet is a "+ Label" link in its place instead.
    const isHidden = ( id ) => field( id ).available && ! field( id ).visible;

    // 'open' or 'close' when the baking pan is added or removed, so focus goes to its first
    // size (FieldAdvancedServings) or back to its "+ Baking pan" link.
    const focusPan = useRef( null );
    const addPanLink = useRef( null );
    const setPanEnabled = ( servings_advanced_enabled ) => {
        focusPan.current = servings_advanced_enabled ? 'open' : 'close';
        onChange( { servings_advanced_enabled }, 'general:servings_advanced_enabled', 'immediate', true );
    };
    useEffect( () => {
        if ( ! recipe.servings_advanced_enabled && 'close' === focusPan.current ) {
            focusPan.current = null;
            if ( addPanLink.current ) {
                addPanLink.current.focus();
            }
        }
    }, [ recipe.servings_advanced_enabled ] );

    const unitForms = useServingsUnitForms( recipe, onChange );
    const revealLink = ( id, label, onClick = () => props.onRevealField( id ) ) => (
        <button
            key={ id }
            type="button"
            className="button-link"
            onClick={ onClick }
        >+ { label }</button>
    );

    // One row of small links under Servings and Estimated Cost, for what extends them. The
    // links that are always there come first, so "+ Singular form" appearing with the first
    // letter of the unit moves nothing. Across the whole row, so a long translation never
    // pushes Estimated Cost aside (shell.scss).
    const panAvailable = field( 'general.advanced_servings' ).visible || isHidden( 'general.advanced_servings' );
    const servingsLinks = [];
    if ( panAvailable && ! recipe.servings_advanced_enabled ) {
        // Always or When used alike, it adds the pan right away: once on, the field has
        // content and stays. Where the pan field goes, for a jump to it.
        servingsLinks.push(
            <button
                key="pan"
                ref={ addPanLink }
                type="button"
                className="button-link"
                data-wprm-target="general.advanced_servings"
                onClick={ () => setPanEnabled( true ) }
            >+ { __wprm( 'Baking pan' ) }</button>
        );
    }
    if ( isHidden( 'general.cost' ) ) {
        servingsLinks.push( revealLink( 'general.cost', __wprm( 'Estimated Cost' ) ) );
    }
    if ( unitForms.toggle ) {
        servingsLinks.push(
            <button
                key="unit-forms"
                type="button"
                className="button-link wprm-recipe-details-servings-forms-toggle"
                onClick={ unitForms.toggle.onClick }
            >+ { unitForms.toggle.label }</button>
        );
    }

    const isHowto = 'howto' === recipe.type;


    const authorOptions = wprm_admin_modal.options.author;
    const author = authorOptions.find( ( option ) => option.value === recipe.author_display );

    return (
        <div className="wprm-recipe-details">
            {
                // Across the section, above the fields, for as long as the recipe is new.
                props.isNewRecipe
                &&
                <StartFrom onStartFrom={ props.onStartFrom } />
            }
            <div className="wprm-recipe-details-top">
                <div className="wprm-recipe-details-media">
                    <FieldContainer id="image" label={ __wprm( 'Image' ) } help={ __wprm( 'Used in the recipe metadata. Should be an image of the completed dish.' ) } target="general.photo">
                        <FieldImage
                            tile
                            requirements={ { width: 500, height: 500 } }
                            id={ recipe.image_id }
                            url={ recipe.image_url }
                            onChange={ ( image_id, image_url ) => onChange( { image_id, image_url }, 'media:image', 'immediate', true ) }
                        />
                    </FieldContainer>
                    {
                        field( 'general.pin_image' ).visible
                        &&
                        <FieldContainer id="pin-image" label={ __wprm( 'Pin Image' ) } help={ __wprm( 'Optionally set a different image to use for the "Pin Recipe" button.' ) } target="general.pin_image">
                            <FieldPinImage
                                tile
                                id={ recipe.pin_image_id }
                                url={ recipe.pin_image_url }
                                repin={ recipe.pin_image_repin_id }
                                onChange={ ( pin_image_id, pin_image_url, pin_image_repin_id = false ) => {
                                    const image = { pin_image_id, pin_image_url };

                                    if ( false !== pin_image_repin_id ) {
                                        image.pin_image_repin_id = pin_image_repin_id;
                                    }

                                    onChange( image, 'media:pin_image', 'immediate', true );
                                } }
                            />
                        </FieldContainer>
                    }
                    {
                        isHidden( 'general.pin_image' )
                        &&
                        <div className="wprm-recipe-details-optional">{ revealLink( 'general.pin_image', __wprm( 'Pin Image' ) ) }</div>
                    }
                    {
                        field( 'general.video' ).visible
                        &&
                        <FieldContainer id="video" label={ __wprm( 'Video' ) } help={ __wprm( 'Used in the recipe metadata. Can be displayed elsewhere on the page using the [wprm-recipe-video] shortcode.' ) } target="general.video">
                            <FieldVideo
                                tile
                                id={ recipe.video_id }
                                thumb={ recipe.video_thumb_url }
                                embed={ recipe.video_embed }
                                onChange={ ( video_id, video_thumb_url, video_embed = false ) => {
                                    const video = { video_id, video_thumb_url };

                                    if ( false !== video_embed ) {
                                        video.video_embed = video_embed;
                                    }

                                    onChange( video, 'media:video', 'immediate', true );
                                } }
                            />
                        </FieldContainer>
                    }
                    {
                        isHidden( 'general.video' )
                        &&
                        <div className="wprm-recipe-details-optional">{ revealLink( 'general.video', __wprm( 'Video' ) ) }</div>
                    }
                </div>
                <div className="wprm-recipe-details-main">
                    <FieldContainer id="name" label={ __wprm( 'Name' ) } target="general.name">
                        <FieldText
                            name="recipe-name"
                            placeholder={ __wprm( 'Recipe Name' ) }
                            value={ recipe.name }
                            { ...textHandlers( 'name', 'general:name' ) }
                        />
                    </FieldContainer>
                    <FieldContainer id="summary" label={ isHowto ? __wprm( 'Description' ) : __wprm( 'Summary' ) } target="general.summary">
                        <FieldRichText
                            placeholder={ __wprm( 'Short description of this recipe...' ) }
                            normalizePastedSpaces
                            commandField="summary"
                            value={ recipe.summary }
                            onChange={ ( summary, changeOptions = {} ) => onChange( { summary }, 'general:summary', 'debounced', !! changeOptions.historyBoundary ) }
                        />
                    </FieldContainer>
                    <div className="wprm-recipe-details-row">
                        <FieldContainer id="servings" label={ isHowto ? __wprm( 'Yield' ) : __wprm( 'Servings' ) } target="general.servings">
                            <FieldText
                                placeholder="4"
                                type="number"
                                min="0"
                                step="any"
                                value={ 0 != recipe.servings ? recipe.servings : '' }
                                { ...textHandlers( 'servings', 'general:servings' ) }
                            />
                            <ServingsUnit recipe={ recipe } isHowto={ isHowto } unitForms={ unitForms } textHandlers={ textHandlers } />
                        </FieldContainer>
                        {
                            0 < servingsLinks.length
                            &&
                            <div className="wprm-recipe-details-servings-links">{ servingsLinks }</div>
                        }
                        {
                            // Right under Servings, which it extends, at every width: Estimated
                            // Cost sits beside Servings while there is room and otherwise comes
                            // after this, never between the two (shell.scss). Once added, with
                            // what it does as help.
                            panAvailable && recipe.servings_advanced_enabled
                            &&
                            <FieldContainer
                                id="advanced-servings"
                                target="general.advanced_servings"
                                label={ __wprm( 'Baking pan' ) }
                                help={ wprm_admin.addons.premium ? __wprm( 'When visitors change servings, the suggested pan keeps the same proportions. Use the pan size button in an instruction step to show its dimensions there.' ) : null }
                            >
                                <FieldAdvancedServings
                                    focusOnChange={ focusPan }
                                    mentionUpgrade={ false !== props.mentionUpgrades }
                                    onRemove={ () => setPanEnabled( false ) }
                                    servings={ recipe.servings_advanced }
                                    onChangeServings={ ( servings_advanced, changeOptions = {} ) => onChange(
                                        { servings_advanced },
                                        'general:servings_advanced',
                                        changeOptions.historyMode ? changeOptions.historyMode : 'debounced',
                                        !! changeOptions.historyBoundary
                                    ) }
                                />
                            </FieldContainer>
                        }
                        {
                            field( 'general.cost' ).visible
                            &&
                            <FieldContainer
                                id="cost"
                                label={ __wprm( 'Estimated Cost' ) }
                                help={ isHowto ? __wprm( `The estimated cost of the materials consumed when performing instructions. Used in the metadata.` ) : null }
                                target="general.cost"
                            >
                                <FieldText
                                    name="cost"
                                    placeholder={ '$5' }
                                    value={ recipe.cost }
                                    { ...textHandlers( 'cost', 'general:cost' ) }
                                />
                            </FieldContainer>
                        }
                    </div>
                    {
                        // A custom author's fields, last in the main column so they line up with the name and summary.
                        author && 'custom' === author.actual
                        &&
                        <div className="wprm-recipe-details-author">
                            <FieldContainer id="author-name" label={ __wprm( 'Author Name' ) }>
                                <FieldText
                                    name="author-name"
                                    placeholder={ __wprm( 'Author Name' ) }
                                    value={ recipe.author_name }
                                    { ...textHandlers( 'author_name', 'general:author_name' ) }
                                />
                            </FieldContainer>
                            <FieldContainer id="author-link" label={ __wprm( 'Link' ) }>
                                <FieldText
                                    name="author-link"
                                    placeholder="https://bootstrapped.ventures"
                                    type="url"
                                    value={ recipe.author_link }
                                    { ...textHandlers( 'author_link', 'general:author_link' ) }
                                />
                            </FieldContainer>
                            <FieldContainer id="author-bio" label={ __wprm( 'Bio' ) }>
                                <FieldRichText
                                    placeholder={ __wprm( 'Optional author bio...' ) }
                                    value={ recipe.author_bio }
                                    onChange={ ( author_bio, changeOptions = {} ) => onChange( { author_bio }, 'general:author_bio', 'debounced', !! changeOptions.historyBoundary ) }
                                />
                            </FieldContainer>
                        </div>
                    }
                </div>
            </div>
        </div>
    );
};
export default RecipeDetails;
