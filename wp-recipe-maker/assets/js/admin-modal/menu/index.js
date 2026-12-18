import React, { Component } from 'react';

import '../../../css/admin/modal/menu.scss';

import { __wprm } from 'Shared/Translations';
import DialogContents from '../general/DialogContents';

const cleanUpShortcodeAttribute = (value) => {
    value = value.replace(/"/gm, '%22');
    value = value.replace(/\[/gm, '%5B');
    value = value.replace(/\]/gm, '%5D');
    value = value.replace(/\r?\n|\r/gm, '%0A');
    return value;
}

/**
 * The shortcode for a roundup item from the Roundup window's fields.
 *
 * @param {Object} fields What the Roundup window gives its insertCallback.
 * @return {string}
 */
export const roundupShortcode = ( fields ) => {
    let shortcode = '[wprm-recipe-roundup-item';

    if ( ! fields.hasOwnProperty( 'type' ) || 'external' !== fields.type ) {
        // Default to internal link.
        shortcode += ` id="${ fields.post.id }"`;

        // Optional override fields. (image is { id, url } from Roundup modal)
        if ( fields.image && fields.image.id && 0 < parseInt( fields.image.id, 10 ) ) { shortcode += ` image="${ fields.image.id }"`; }
        if ( fields.name ) { shortcode += ` name="${ cleanUpShortcodeAttribute( fields.name ) }"`; }
        if ( fields.summary ) { shortcode += ` summary="${ cleanUpShortcodeAttribute( fields.summary ) }"`; }
    } else {
        shortcode += ` link="${ cleanUpShortcodeAttribute( fields.link ) }"`;
        shortcode += fields.nofollow ? ' nofollow="1"' : '';
        shortcode += fields.newtab ? '' : ' newtab="0"';
        shortcode += ` name="${ cleanUpShortcodeAttribute( fields.name ) }"`;
        shortcode += ` summary="${ cleanUpShortcodeAttribute( fields.summary ) }"`;

        // Image.
        shortcode += fields.image.id ? ` image="${ fields.image.id }"` : '';

        if ( -1 === fields.image.id && fields.image.url ) {
            shortcode += fields.image.url ? ` image_url="${ fields.image.url }"` : '';
        }

        shortcode += ` credit="${ cleanUpShortcodeAttribute( fields.credit ) }"`;
    }

    // Both internal and external.
    if ( fields.button ) { shortcode += ` button="${ cleanUpShortcodeAttribute( fields.button ) }"`; }

    return `${ shortcode }]`;
};

const upgradeUrl = 'https://bootstrapped.ventures/wp-recipe-maker/get-the-plugin/';

/**
 * Whether the site has what a choice needs: 'premium' or 'elite', or nothing.
 *
 * @param {string} required
 * @return {boolean}
 */
const isAvailable = ( required ) => ! required || ( window.wprm_admin && wprm_admin.addons && true === wprm_admin.addons[ required ] );

/**
 * The WP Recipe Maker button in the classic editor (admin/editor.js, other/tinymce-toolbar-icon.js):
 * what to add to the post, in groups. Each choice is a button with a short hint; the ones that need
 * more opens the next window in this one's place (`select`, `recipe` or `roundup`), the others add
 * their shortcode right away. A choice the site doesn't have links to where to get it.
 *
 * `WPRM_Modal.open( 'menu', args )`:
 * - `insertCallback( shortcode )` Adds a shortcode to the post.
 * - `saveCallback( recipe )`      Passed on to a new or duplicated recipe's editor.
 */
export default class Menu extends Component {
    static dialogFrame = true;

    constructor(props) {
        super(props);

        this.body = React.createRef();
    }

    componentDidMount() {
        // react-modal focuses the window after it opened; the first choice takes it over.
        this.focusTimer = setTimeout( () => {
            const body = this.body.current;
            const first = body ? body.querySelector( '.wprm-admin-modal-menu-choice' ) : null;

            if ( first && ! body.contains( document.activeElement ) ) {
                first.focus();
            }
        }, 0 );
    }

    componentWillUnmount() {
        clearTimeout( this.focusTimer );
    }

    /**
     * Nothing to lose here: App.js doesn't ask before leaving the page.
     *
     * @return {boolean}
     */
    hasUnsavedChanges() {
        return false;
    }

    insert( shortcode ) {
        if ( 'function' === typeof this.props.args.insertCallback ) {
            this.props.args.insertCallback( shortcode );
        }
    }

    /**
     * Pick a recipe, then insert the shortcode with its id, or without one for "First recipe on page".
     *
     * @param {string} title     The picker's title.
     * @param {string} shortcode The shortcode's name, like 'wprm-recipe-jump'.
     */
    pickRecipeFor( title, shortcode ) {
        WPRM_Modal.open( 'select', {
            title,
            button: __wprm( 'Insert' ),
            fields: {
                recipe: { showFirst: true },
            },
            insertCallback: ( fields ) => {
                this.insert( fields.recipe && fields.recipe.id ? `[${ shortcode } id="${ fields.recipe.id }"]` : `[${ shortcode }]` );
            },
        }, true );
    }

    /**
     * Open the editor for a new recipe.
     *
     * @param {string} startFrom 'paste' to open the paste window right away.
     */
    newRecipe( startFrom = '' ) {
        const args = { ...this.props.args };

        // Default recipe name to post title.
        if ( wprm_admin.settings.hasOwnProperty( 'recipe_name_from_post_title' ) && wprm_admin.settings.recipe_name_from_post_title ) {
            const titleInput = document.querySelector( '#title[name=post_title]' );

            if ( titleInput ) {
                const recipe = JSON.parse( JSON.stringify( wprm_admin_modal.recipe ) );
                recipe.name = titleInput.value;

                args.recipe = recipe;
            }
        }

        WPRM_Modal.open( 'recipe', startFrom ? { ...args, startFrom } : args, true );
    }

    /**
     * The Recipes group for someone without a recipe to insert or copy: the two ways to start, and
     * what comes once there is one (docs/plans/archive/20.0.0-onboarding.md).
     *
     * @return {Object}
     */
    firstRecipeChoices() {
        return {
            group: __wprm( 'Recipes' ),
            items: [
                {
                    id: 'new-recipe',
                    label: __wprm( 'Create your first recipe' ),
                    hint: __wprm( 'Start with an empty recipe and type it in.' ),
                    onClick: () => this.newRecipe(),
                },
                {
                    id: 'paste-recipe',
                    label: __wprm( 'Paste recipe text' ),
                    hint: __wprm( 'From a document, an email or an older post. We sort it into ingredients and steps.' ),
                    onClick: () => this.newRecipe( 'paste' ),
                },
            ],
            // Only what this site gets: without Premium there is no copy of a recipe.
            note: isAvailable( 'premium' )
                ? __wprm( '"Existing recipe" and "Copy of a recipe" appear here once the site has a recipe.' )
                : __wprm( '"Existing recipe" appears here once the site has a recipe.' ),
        };
    }

    choices() {
        const firstRecipe = window.wprm_admin && wprm_admin.onboarding && false === wprm_admin.onboarding.hasRecipes;

        return [
            firstRecipe ? this.firstRecipeChoices() : {
                group: __wprm( 'Recipes' ),
                items: [
                    {
                        id: 'new-recipe',
                        label: __wprm( 'New recipe' ),
                        hint: __wprm( 'Create a recipe and add it here.' ),
                        onClick: () => this.newRecipe(),
                    },
                    {
                        id: 'existing-recipe',
                        label: __wprm( 'Existing recipe' ),
                        hint: __wprm( 'Add a recipe you already made.' ),
                        onClick: () => WPRM_Modal.open( 'select', {
                            title: __wprm( 'Insert existing recipe' ),
                            button: __wprm( 'Insert' ),
                            fields: {
                                recipe: {},
                            },
                            insertCallback: ( fields ) => this.insert( `[wprm-recipe id="${ fields.recipe.id }"]` ),
                        }, true ),
                    },
                    {
                        id: 'duplicate-recipe',
                        label: __wprm( 'Copy of a recipe' ),
                        hint: __wprm( 'Start from a copy of another recipe.' ),
                        required: 'premium',
                        onClick: () => WPRM_Modal.open( 'select', {
                            title: __wprm( 'Duplicate a recipe' ),
                            button: __wprm( 'Duplicate' ),
                            fields: {
                                recipe: {},
                            },
                            nextStepCallback: ( fields ) => {
                                WPRM_Modal.open( 'recipe', {
                                    ...this.props.args,
                                    recipeId: fields.recipe.id,
                                    cloneRecipe: true,
                                }, true );
                            },
                        }, true ),
                    },
                ],
            },
            {
                group: __wprm( 'Recipe snippets' ),
                items: [
                    {
                        id: 'snippet',
                        label: __wprm( 'Full snippet' ),
                        hint: __wprm( 'The snippet template from your settings.' ),
                        onClick: () => this.pickRecipeFor( __wprm( 'Full snippet' ), 'wprm-recipe-snippet' ),
                    },
                    {
                        id: 'jump',
                        label: __wprm( 'Jump to recipe' ),
                        hint: __wprm( 'A button that scrolls down to the recipe.' ),
                        onClick: () => this.pickRecipeFor( __wprm( 'Jump to recipe' ), 'wprm-recipe-jump' ),
                    },
                    {
                        id: 'jump-video',
                        label: __wprm( 'Jump to video' ),
                        hint: __wprm( 'A button that scrolls down to the recipe video.' ),
                        onClick: () => this.pickRecipeFor( __wprm( 'Jump to video' ), 'wprm-recipe-jump-video' ),
                    },
                    {
                        id: 'print',
                        label: __wprm( 'Print recipe' ),
                        hint: __wprm( 'A button that prints the recipe.' ),
                        onClick: () => this.pickRecipeFor( __wprm( 'Print recipe' ), 'wprm-recipe-print' ),
                    },
                    {
                        id: 'pdf',
                        label: __wprm( 'Download PDF' ),
                        hint: __wprm( 'A button to download the recipe as a PDF.' ),
                        onClick: () => this.pickRecipeFor( __wprm( 'Download PDF' ), 'wprm-recipe-download-pdf' ),
                    },
                ],
            },
            {
                group: __wprm( 'Recipe parts' ),
                items: [
                    {
                        id: 'nutrition',
                        label: __wprm( 'Nutrition label' ),
                        hint: __wprm( 'The recipe\'s nutrition facts on their own.' ),
                        required: 'premium',
                        onClick: () => this.pickRecipeFor( __wprm( 'Nutrition label' ), 'wprm-nutrition-label' ),
                    },
                    {
                        id: 'video',
                        label: __wprm( 'Recipe video' ),
                        hint: __wprm( 'The recipe\'s video on its own.' ),
                        onClick: () => this.pickRecipeFor( __wprm( 'Recipe video' ), 'wprm-recipe-video' ),
                    },
                ],
            },
            {
                group: __wprm( 'Other features' ),
                items: [
                    {
                        id: 'roundup',
                        label: __wprm( 'Roundup item' ),
                        hint: __wprm( 'A link to a recipe on your site or another one.' ),
                        onClick: () => WPRM_Modal.open( 'roundup', {
                            insertCallback: ( fields ) => this.insert( roundupShortcode( fields ) ),
                        }, true ),
                    },
                    {
                        id: 'submission',
                        label: __wprm( 'Recipe submission form' ),
                        hint: __wprm( 'Visitors send you their recipes.' ),
                        required: 'elite',
                        onClick: () => { this.insert( '[wprm-recipe-submission]' ); this.props.maybeCloseModal(); },
                    },
                    {
                        id: 'collections',
                        label: __wprm( 'Recipe collections' ),
                        hint: __wprm( 'Visitors keep their own collections of recipes.' ),
                        required: 'elite',
                        onClick: () => { this.insert( '[wprm-recipe-collections]' ); this.props.maybeCloseModal(); },
                    },
                    {
                        id: 'saved-collection',
                        label: __wprm( 'Saved collection' ),
                        hint: __wprm( 'Fill in its ID afterwards, from WP Recipe Maker > Manage > Saved Collections.' ),
                        required: 'elite',
                        onClick: () => { this.insert( '[wprm-saved-collection id=""]' ); this.props.maybeCloseModal(); },
                    },
                ],
            },
        ];
    }

    renderChoice( choice, idPrefix ) {
        const hintId = `${ idPrefix }-${ choice.id }-hint`;
        const labelId = `${ idPrefix }-${ choice.id }-label`;
        const available = isAvailable( choice.required );
        // Named by the label (and badge), described by the hint: read once each.
        const text = (
            <span className="wprm-admin-modal-menu-choice-text">
                <span className="wprm-admin-modal-menu-choice-label" id={ labelId }>
                    { choice.label }
                    { ! available && <span className="wprm-admin-modal-menu-choice-badge">{ 'elite' === choice.required ? __wprm( 'Elite' ) : __wprm( 'Premium' ) }</span> }
                </span>
                <span className="wprm-admin-modal-menu-choice-hint" id={ hintId }>
                    { choice.hint }
                    {
                        // A choice the site doesn't have still says what it does, then what it needs.
                        ! available
                        &&
                        <span className="wprm-admin-modal-menu-choice-needs">{ ' ' }{ 'elite' === choice.required ? __wprm( 'Needs the Elite Bundle. Opens in a new tab.' ) : __wprm( 'Needs WP Recipe Maker Premium. Opens in a new tab.' ) }</span>
                    }
                </span>
            </span>
        );

        if ( ! available ) {
            return (
                <li key={ choice.id }>
                    <a
                        className="wprm-admin-modal-menu-choice wprm-admin-modal-menu-choice-locked"
                        href={ upgradeUrl }
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-labelledby={ labelId }
                        aria-describedby={ hintId }
                    >{ text }</a>
                </li>
            );
        }

        return (
            <li key={ choice.id }>
                <button
                    type="button"
                    className="wprm-admin-modal-menu-choice"
                    aria-labelledby={ labelId }
                    aria-describedby={ hintId }
                    onClick={ choice.onClick }
                >{ text }</button>
            </li>
        );
    }

    render() {
        const titleId = this.props.titleId || 'wprm-admin-modal-menu-title';
        const idPrefix = titleId.replace( /-title$/, '' );

        return (
            <DialogContents
                titleId={ titleId }
                title={ __wprm( 'Add to post' ) }
                onClose={ () => this.props.maybeCloseModal() }
            >
                <div className="wprm-admin-modal-menu-groups" ref={ this.body }>
                    {
                        this.choices().map( ( group, index ) => {
                            const headingId = `${ idPrefix }-group-${ index }`;

                            return (
                                <section className="wprm-admin-modal-menu-group" key={ index } aria-labelledby={ headingId }>
                                    <h3 className="wprm-admin-modal-menu-group-title" id={ headingId }>{ group.group }</h3>
                                    <ul className="wprm-admin-modal-menu-choices">
                                        { group.items.map( ( choice ) => this.renderChoice( choice, idPrefix ) ) }
                                    </ul>
                                    { group.note && <p className="wprm-admin-modal-menu-group-note">{ group.note }</p> }
                                </section>
                            );
                        } )
                    }
                </div>
            </DialogContents>
        );
    }
}
