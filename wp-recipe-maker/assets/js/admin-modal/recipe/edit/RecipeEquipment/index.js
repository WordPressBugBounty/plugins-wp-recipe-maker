import React, { Component } from 'react';

import '../../../../../css/admin/modal/recipe/fields/equipment.scss';

import { createUpgradeNotice, isUpgradeNotice } from '../../../general/UpgradeNotice';
import { __wprm } from 'Shared/Translations';
const { hooks } = WPRecipeMakerAdmin['wp-recipe-maker/dist/shared'];

import EquipmentEdit from './EquipmentEdit';
import { lookupCount, viewTab } from '../view-tab';
import { getProductChanges } from '../../checks/changed-values';
import { createRowLookup, EQUIPMENT_AFFILIATE, productsLookup } from '../../editing/row-lookups';
import { changesRecipeValues, mergeProductRows, onlyTermValues } from '../../editing/product-rows';

const PremiumNotice = createUpgradeNotice( 'WP Recipe Maker Premium' );
const EliteNotice = createUpgradeNotice( 'WP Recipe Maker Elite Bundle' );

// What an equipment's affiliate fields hold, as looked up for the editor (`affiliate`).
const hasLink = ( affiliate ) => !! affiliate && !! ( affiliate.link || affiliate.eafl );
const hasAffiliateFields = ( affiliate ) => hasLink( affiliate )
    || ( !! affiliate && !! ( affiliate.html || affiliate.image_id || affiliate.amazon_asin ) );

/**
 * The views of the Equipment section, through the modalRecipeEquipment filter.
 *
 * Free's upgrade placeholders stay in the filter's input, so Premium 10.9.x keeps merging
 * its blocks into the known keys; registry/tools.js decides which views are owned tools.
 *
 * @param {Object} props Section props: equipment.
 * @return {Object} Modes keyed by view id, each { label, viewName, viewLabel, block }.
 */
export const getEquipmentModes = ( props ) => {
    const equipment = props.equipment.filter( ( item ) => item.name );
    const affiliateKnown = equipment.every( ( item ) => item.hasOwnProperty( 'affiliate' ) && false !== item.affiliate );
    const withAffiliate = equipment.filter( ( item ) => hasAffiliateFields( item.affiliate ) ).length;
    const withProducts = equipment.filter( ( item ) => item.product && item.product.id && 0 < parseFloat( item.product_amount ) ).length;
    // A dot when Checks has a card about a product amount here (plan section 20, item 26).
    const productsChanged = 0 < getProductChanges( props.equipment, 'equipment' ).length;

    let modes = {
        edit: {
            label: __wprm( 'Edit' ),
            block: EquipmentEdit,
        },
        // viewLabel: the shorter name on the view tab; menus keep the full label.
        'equipment-affiliate': {
            label: __wprm( 'Equipment Affiliate Fields' ),
            viewName: __wprm( 'Affiliate fields' ),
            viewLabel: viewTab( __wprm( 'Affiliate fields' ), lookupCount( withAffiliate, equipment.length, affiliateKnown ) ),
            block: PremiumNotice,
        },
        'products': {
            label: __wprm( 'Products' ),
            viewName: __wprm( 'Products' ),
            viewLabel: viewTab( __wprm( 'Products' ), equipment.length ? `${ withProducts }/${ equipment.length }` : '', productsChanged ),
            block: EliteNotice,
        },
    };

    return hooks.applyFilters( 'modalRecipeEquipment', modes );
};

export default class RecipeEquipment extends Component {
    state = { linksUnavailable: false };

    shouldComponentUpdate(nextProps, nextState) {
        return this.state.linksUnavailable !== nextState.linksUnavailable
                || this.props.view !== nextProps.view
                || this.props.type !== nextProps.type
                || this.props.separateFields !== nextProps.separateFields
                || ( this.props.rowViews !== nextProps.rowViews && JSON.stringify( this.props.rowViews ) !== JSON.stringify( nextProps.rowViews ) )
                || ( this.props.equipment !== nextProps.equipment && JSON.stringify( this.props.equipment ) !== JSON.stringify( nextProps.equipment ) );
    }

    /**
     * Looks up the affiliate fields the rows don't know yet (editing/row-lookups.js), as
     * RecipeIngredients does for global links. The Affiliate fields view does its own.
     */
    affiliateLookup = createRowLookup( EQUIPMENT_AFFILIATE, {
        onUnavailableChange: ( linksUnavailable ) => this.setState( { linksUnavailable } ),
        getRows: () => this.props.equipment,
        getLookUp: () => ( this.props.rowViews || {} ).affiliate
            && 'equipment-affiliate' !== this.props.view
            && hooks.applyFilters( 'modalRecipeEquipmentAffiliateLookup', false ),
        onRecipeChange: ( ...args ) => this.props.onRecipeChange( ...args ),
    } );

    // And the product of a row that got its name in the editor (see RecipeIngredients).
    productLookup = createRowLookup( productsLookup( 'equipment', !! ( wprm_admin_modal.settings && wprm_admin_modal.settings.products_default_linked_equipment_amount ) ), {
        getRows: () => this.props.equipment,
        getLookUp: () => {
            const lookUp = ( this.props.rowViews || {} ).products
                && 'products' !== this.props.view
                && hooks.applyFilters( 'modalRecipeProductsLookup', false );

            return 'function' === typeof lookUp ? ( items ) => lookUp( 'wprm_equipment', items ) : false;
        },
        onRecipeChange: ( ...args ) => this.props.onRecipeChange( ...args ),
    } );

    componentDidMount() {
        this.affiliateLookup.run( 0 );
        this.productLookup.run( 0 );
    }

    componentDidUpdate( prevProps ) {
        if ( prevProps === this.props ) {
            return;
        }
        this.affiliateLookup.run();
        this.productLookup.run();
    }

    componentWillUnmount() {
        this.affiliateLookup.stop();
        this.productLookup.stop();
    }

    // What an equipment row has in the other views: a link, a product (see RecipeIngredients).
    getRowMarks = ( field ) => {
        const views = this.props.rowViews || {};
        const marks = [];

        if ( views.affiliate ) {
            const set = hasLink( field.affiliate );
            marks.push( {
                id: 'link',
                icon: 'link',
                set,
                label: __wprm( 'Has a link. Open Affiliate fields.' ),
                menuLabel: set ? __wprm( 'Edit link…' ) : __wprm( 'Add a link…' ),
                onClick: () => this.props.onOpenView( 'equipment-affiliate', field.uid ),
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
        const allModes = getEquipmentModes( this.props );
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
                        taxonomy="wprm_equipment"
                        items={ this.props.equipment.filter((field) => field.name ) }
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
                            const termOnly = termProduct && ( onlyTermValues( rows ) || ! changesRecipeValues( this.props.equipment || [], rows ) );

                            this.props.onRecipeChange( ( recipe ) => {
                                const current = recipe && Array.isArray( recipe.equipment ) ? recipe.equipment : [];
                                const equipment = mergeProductRows( current, rows );

                                // A saved product also goes to other rows with that name (the editor
                                // takes it from termProducts), so those get a look too.
                                return equipment === current && ! termProduct ? null : { equipment };
                            }, lookedUp || termOnly ? {
                                historyMode: 'none',
                                ...( termProduct ? { termProducts: { field: 'equipment', rows } } : {} ),
                            } : {
                                historyMode: 'immediate',
                                historyBoundary: true,
                                historyKey: 'equipment:products',
                                ...( termProduct ? { termProducts: { field: 'equipment', rows } } : {} ),
                            });
                        }}
                        openSecondaryModal={ this.props.openSecondaryModal }
                    />
                );
                break;
            default:
                mode = (
                    <Content
                        type={ this.props.type }
                        equipment={ this.props.equipment }
                        instructions={ this.props.instructions }
                        onRecipeChange={ this.props.onRecipeChange }
                        openSecondaryModal={ this.props.openSecondaryModal }
                        getRowMarks={ this.props.onOpenView ? this.getRowMarks : null }
                        rowMarksKey={ JSON.stringify( this.props.rowViews || {} ) }
                        separateFields={ !! this.props.separateFields }
                    />
                );
        }

        return (
            <div className="wprm-admin-modal-field-equipment-container" data-view-count-unavailable={ ( this.state.linksUnavailable && 'equipment-affiliate' !== this.props.view ) || undefined }>
                { mode }
            </div>
        );
    }
}
