import React, { Component } from 'react';

import '../../../../../css/admin/modal/recipe/fields/ingredients.scss';

import { createUpgradeNotice, isUpgradeNotice } from '../../../general/UpgradeNotice';
import { __wprm } from 'Shared/Translations';
const { hooks } = WPRecipeMakerAdmin['wp-recipe-maker/dist/shared'];

import IngredientsEdit from './IngredientsEdit';
import IngredientsPreview from './IngredientsPreview';
import { lookupCount, viewTab } from '../view-tab';
import { getConversionChanges, getProductChanges } from '../../checks/changed-values';
import { parseQuantity } from 'Shared/quantities';
import { EditSessionContext } from '../../editing/flush';
import { createRowLookup, GLOBAL_LINKS, productsLookup } from '../../editing/row-lookups';

import UnitConversion from '../../../../../../../wp-recipe-maker-premium/assets/js/admin-modal/recipe/ingredients/UnitConversion';
import { changesRecipeValues, mergeProductRows, onlyTermValues } from '../../editing/product-rows';

const PremiumNotice = createUpgradeNotice( 'WP Recipe Maker Premium' );
const ProNotice = createUpgradeNotice( 'WP Recipe Maker Pro Bundle' );
const EliteNotice = createUpgradeNotice( 'WP Recipe Maker Elite Bundle' );

/**
 * The views of the Ingredients section, through the modalRecipeIngredients filter.
 *
 * Free's upgrade placeholders stay in the filter's input, so Premium 10.9.x keeps merging
 * its blocks into the known keys; registry/tools.js decides which views are owned tools.
 *
 * @param {Object} props Section props: type, ingredients and linkType.
 * @return {Object} Modes keyed by view id, each { label, viewName, viewLabel, block }.
 */
export const getIngredientModes = ( props ) => {
    const ingredients = props.ingredients.filter( ( field ) => 'ingredient' === field.type && field.name );
    const of = ( count ) => ingredients.length ? `${ count }/${ ingredients.length }` : '';
    const hasLink = ( link ) => !! link && !! ( link.url || link.eafl );

    // Custom links are already in the recipe; global links are looked up by name.
    const customLinks = 'custom' === props.linkType;
    const linksKnown = customLinks || ingredients.every( ( item ) => item.hasOwnProperty( 'globalLink' ) && false !== item.globalLink );
    const withLinks = ingredients.filter( ( item ) => hasLink( customLinks ? item.link : item.globalLink ) ).length;
    // A previous amount may still be visible after a failed retry. Count only current values.
    const conversionChanges = getConversionChanges( props.ingredients, { parseQuantity } );
    const needsConversion = new Set( conversionChanges.map( ( change ) => change.uid ) );
    const withConversion = ingredients.filter( ( item ) => item.converted?.[2]?.amount && ! needsConversion.has( item.uid ) ).length;
    const withProducts = ingredients.filter( ( item ) => item.product && item.product.id && 0 < parseFloat( item.product_amount ) ).length;

    // A dot on the views Checks has a card about (item 26).
    const conversionChanged = 0 < conversionChanges.length;
    const productsChanged = 0 < getProductChanges( props.ingredients, 'ingredient' ).length;

    // label: the tool's full name, for the upgrade panel. viewName: the plain name of its tab,
    // for Editor preferences. viewLabel: what the tab shows.
    let modes = {
        edit: {
            label: __wprm( 'Edit' ),
            block: IngredientsEdit,
        },
        'ingredient-links': {
            label: 'howto' === props.type ? __wprm( 'Material Links' ) : __wprm( 'Ingredient Links' ),
            viewName: __wprm( 'Links' ),
            viewLabel: viewTab( __wprm( 'Links' ), lookupCount( withLinks, ingredients.length, linksKnown ) ),
            block: PremiumNotice,
        },
        'unit-conversion': {
            label: __wprm( 'Unit Conversion' ),
            viewName: __wprm( 'Conversion' ),
            viewLabel: viewTab( __wprm( 'Conversion' ), of( withConversion ), conversionChanged ),
            block: ProNotice,
        },
        'products': {
            label: __wprm( 'Products' ),
            viewName: __wprm( 'Products' ),
            viewLabel: viewTab( __wprm( 'Products' ), of( withProducts ), productsChanged ),
            block: EliteNotice,
        },
    };

    // TODO: Doing it here because of invariant hook error others.
    if ( wprm_admin.addons.pro ) {
        modes['unit-conversion'].block = UnitConversion;
    }

    return hooks.applyFilters( 'modalRecipeIngredients', modes );
};

export default class RecipeIngredients extends Component {
    state = { linksUnavailable: false };

    static contextType = EditSessionContext;

    // Global links that were changed and not saved yet: they have their own Save, so the
    // edit session keeps them while the Links view is closed (editing/flush.js).
    linkDrafts = {
        get: () => ( this.context && this.context.getSideDraft( 'global-links' ) ) || {},
        set: ( drafts ) => {
            if ( this.context ) {
                this.context.setSideDraft( 'global-links', drafts && 0 < Object.keys( drafts ).length ? drafts : false );
            }
        },
    };

    /**
     * Looks up the global links the rows don't know yet (editing/row-lookups.js), so a row
     * with one shows its mark and the Links tab its count without opening that view first.
     * Premium gives the lookup; the Links view does its own while it shows.
     */
    linkLookup = createRowLookup( GLOBAL_LINKS, {
        onUnavailableChange: ( linksUnavailable ) => this.setState( { linksUnavailable } ),
        getRows: () => this.props.ingredients,
        getLookUp: () => ( this.props.rowViews || {} ).links
            && 'custom' !== this.props.linkType
            && 'ingredient-links' !== this.props.view
            && hooks.applyFilters( 'modalRecipeGlobalLinksLookup', false ),
        onRecipeChange: ( ...args ) => this.props.onRecipeChange( ...args ),
    } );

    /**
     * The same for the product of a row that got its name in the editor: the site gives the
     * products of the other rows with the recipe. Elite gives the lookup.
     */
    productLookup = createRowLookup( productsLookup( 'ingredients_flat', !! ( wprm_admin_modal.settings && wprm_admin_modal.settings.products_default_linked_ingredient_amount ) ), {
        getRows: () => this.props.ingredients,
        getLookUp: () => {
            const lookUp = ( this.props.rowViews || {} ).products
                && 'products' !== this.props.view
                && hooks.applyFilters( 'modalRecipeProductsLookup', false );

            return 'function' === typeof lookUp ? ( items ) => lookUp( 'wprm_ingredient', items ) : false;
        },
        onRecipeChange: ( ...args ) => this.props.onRecipeChange( ...args ),
    } );

    componentDidMount() {
        this.linkLookup.run( 0 );
        this.productLookup.run( 0 );
    }

    componentDidUpdate( prevProps ) {
        if ( prevProps === this.props ) {
            return;
        }
        this.linkLookup.run();
        this.productLookup.run();
    }

    componentWillUnmount() {
        this.linkLookup.stop();
        this.productLookup.stop();
    }

    shouldComponentUpdate(nextProps, nextState) {
        return this.state.linksUnavailable !== nextState.linksUnavailable
                || this.props.view !== nextProps.view
                || this.props.type !== nextProps.type
                || this.props.separateFields !== nextProps.separateFields
                || this.props.connectorControl !== nextProps.connectorControl
                || this.props.linkType !== nextProps.linkType
                || this.props.system !== nextProps.system
                || ( this.props.rowViews !== nextProps.rowViews && JSON.stringify( this.props.rowViews ) !== JSON.stringify( nextProps.rowViews ) )
                || ( this.props.ingredients !== nextProps.ingredients && JSON.stringify( this.props.ingredients ) !== JSON.stringify( nextProps.ingredients ) )
                || ( this.props.instructions !== nextProps.instructions && JSON.stringify( this.props.instructions ) !== JSON.stringify( nextProps.instructions ) );
    }

    /**
     * What an ingredient's row has in the other views (plan section 20, item 22): a link and
     * a product, for the views this editor shows. The row shows a mark only for what it has,
     * and its "⋯" menu adds or edits each of them. Both open the view at the row.
     *
     * @param {Object} field Ingredient row.
     * @return {Array} Marks for general/RowMarks.js, set or not, in the order of their columns.
     */
    getRowMarks = ( field ) => {
        const views = this.props.rowViews || {};
        const marks = [];

        if ( views.links ) {
            const link = 'custom' === this.props.linkType ? field.link : field.globalLink;
            const set = !! link && !! ( link.url || link.eafl );
            marks.push( {
                id: 'link',
                icon: 'link',
                set,
                label: __wprm( 'Has a link. Open Links.' ),
                menuLabel: set ? __wprm( 'Edit link…' ) : __wprm( 'Add a link…' ),
                onClick: () => this.props.onOpenView( 'ingredient-links', field.uid ),
            } );
        }
        if ( views.products ) {
            // As the tab counts them: a product without an amount isn't shown with the recipe.
            const set = !! ( field.product && field.product.id && 0 < parseFloat( field.product_amount ) );
            marks.push( {
                id: 'product',
                icon: 'product',
                set,
                label: __wprm( 'Has a product. Open Products.' ),
                menuLabel: set ? __wprm( 'Edit product…' ) : __wprm( 'Add a product…' ),
                onClick: () => this.props.onOpenView( 'products', field.uid ),
            } );
        }

        return marks;
    };

    render() {
        const allModes = getIngredientModes( this.props );
        Object.keys( this.props.blocks || {} ).forEach( ( id ) => {
            allModes[ id ] = { ...allModes[ id ], ...this.props.blocks[ id ] };
        } );

        // The shell only offers owned views; fall back to the plain view for anything else.
        const isAvailable = ( mode ) => allModes.hasOwnProperty( mode )
            && allModes[ mode ].block
            && ! isUpgradeNotice( allModes[ mode ].block );
        const activeMode = isAvailable( this.props.view ) ? this.props.view : 'edit';
        const Content = allModes.hasOwnProperty( activeMode ) ? allModes[ activeMode ].block : false;

        if ( ! Content ) {
            return null;
        }

        let mode = null;
        switch ( activeMode ) {
            case 'products':
                mode = (
                    <Content
                        taxonomy="wprm_ingredient"
                        items={ this.props.ingredients.filter((field) => 'ingredient' === field.type && field.name ) }
                        // The view shows some of the rows and can answer late: only its product
                        // values go to the current rows (editing/product-rows.js). Products it looked
                        // up by itself get no undo step; like every product they aren't a change to
                        // the recipe (editing/display-cache.js).
                        mergesProductRows
                        // termProduct: a product the Product window saved to the term of these rows.
                        onItemsChange={ ( rows, { lookedUp = false, termProduct = false } = {} ) => {
                            // Only a product saved to the term, like a removal: no undo step, which
                            // would undo nothing (the term keeps it) and drop what Redo had.
                            // Decided from what was sent, and from the rows as they are: a snapshot for a
                            // row renamed since isn't taken either.
                            const termOnly = termProduct && ( onlyTermValues( rows ) || ! changesRecipeValues( this.props.ingredients || [], rows ) );

                            this.props.onRecipeChange( ( recipe ) => {
                                const current = recipe && Array.isArray( recipe.ingredients_flat ) ? recipe.ingredients_flat : [];
                                const ingredients_flat = mergeProductRows( current, rows );

                                // A saved product also goes to other rows with that name (the editor
                                // takes it from termProducts), so those get a look too.
                                return ingredients_flat === current && ! termProduct ? null : { ingredients_flat };
                            }, lookedUp || termOnly ? {
                                historyMode: 'none',
                                ...( termProduct ? { termProducts: { field: 'ingredients_flat', rows } } : {} ),
                            } : {
                                historyMode: 'immediate',
                                historyBoundary: true,
                                historyKey: 'ingredients:products',
                                ...( termProduct ? { termProducts: { field: 'ingredients_flat', rows } } : {} ),
                            });
                        }}
                        openSecondaryModal={ this.props.openSecondaryModal }
                    />
                );
                break;
            case 'unit-conversion':
                mode = (
                    <Content
                        ingredients={ this.props.ingredients }
                        onIngredientsChange={ ( ingredientsUpdate ) => {
                            this.props.onRecipeChange((recipe) => {
                                const currentIngredients = recipe && recipe.ingredients_flat ? recipe.ingredients_flat : [];
                                const ingredients_flat = 'function' === typeof ingredientsUpdate
                                    ? ingredientsUpdate( currentIngredients )
                                    : ingredientsUpdate;

                                return {
                                    ingredients_flat,
                                };
                            }, {
                                historyMode: 'immediate',
                                historyBoundary: true,
                                historyKey: 'ingredients:unit_conversion_values',
                            });
                        }}
                        system={ this.props.system }
                        onSystemChange={ ( unit_system ) => {
                            this.props.onRecipeChange({
                                unit_system,
                            }, {
                                historyMode: 'immediate',
                                historyBoundary: true,
                                historyKey: 'ingredients:unit_system',
                            });
                        } }
                    />
                );
                break;
            case 'ingredient-links':
                mode = (
                    <Content
                        ingredients={ this.props.ingredients }
                        onIngredientsChange={ ( ingredients_flat ) => {                            
                            this.props.onRecipeChange({
                                ingredients_flat,
                            }, {
                                historyMode: 'immediate',
                                historyBoundary: true,
                                historyKey: 'ingredients:links_values',
                            });
                        }}
                        type={ this.props.linkType }
                        onTypeChange={ ( ingredient_links_type ) => {
                            this.props.onRecipeChange({
                                ingredient_links_type,
                            }, {
                                historyMode: 'immediate',
                                historyBoundary: true,
                                historyKey: 'ingredients:links_type',
                            });
                        } }
                        openSecondaryModal={ this.props.openSecondaryModal }
                        linkDrafts={ this.linkDrafts }
                    />
                );
                break;
            case 'preview':
                mode = (
                    <Content
                        ingredients={ this.props.ingredients }
                    />
                );
                break;
            default:
                mode = (
                    <Content
                        type={ this.props.type }
                        language={ this.props.language }
                        unitSystem={ this.props.system }
                        ingredients={ this.props.ingredients }
                        instructions={ this.props.instructions }
                        onRecipeChange={ this.props.onRecipeChange }
                        openSecondaryModal={ this.props.openSecondaryModal }
                        setUids={ this.props.setUids }
                        getRowMarks={ this.props.onOpenView ? this.getRowMarks : null }
                        rowMarksKey={ `${ JSON.stringify( this.props.rowViews || {} ) }${ this.props.linkType }` }
                        separateFields={ !! this.props.separateFields }
                        connectorControl={ this.props.connectorControl }
                    />
                );
        }

        return (
            <div className="wprm-admin-modal-field-ingredient-container" data-view-count-unavailable={ ( this.state.linksUnavailable && 'ingredient-links' !== this.props.view ) || undefined }>
                { mode }
            </div>
        );
    }
}
