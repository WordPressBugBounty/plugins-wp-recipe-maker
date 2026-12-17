import React, { Fragment, useState } from 'react';
import he from 'he';
 
import Media from 'Modal/general/Media';
import TextFilter from '../general/TextFilter';
import bulkEditCheckbox from '../general/bulkEditCheckbox';
import Api from 'Shared/Api';
import Icon from 'Shared/Icon';
import Tooltip from 'Shared/Tooltip';
import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';
import { ask, askText, deleteTerm, linkNotice, mergeTermOf, plainName, renameTerm, tell } from '../dialogs';
import { htmlToText } from '../table/exportValues';
import actionLabel from '../general/actionLabel';
import { getAffiliateHtmlExportFields, getTermCountExportFields, getTermCountSortOptions, getTermCountText } from '../table/combinedColumns';
import {
    getAmazonChipWords,
    getAmazonExportFields,
    getAmazonFilterOptions,
    getAmazonSortOptions,
    getAmazonStatusLabel,
    getRecipeLink,
    getRecipeLinkChipWords,
    getRecipeLinkExportFields,
    getRecipeLinkFilterOptions,
    getRecipeLinkReason,
    getRecipeLinkSummary,
    hasAmazonProduct,
    isActionableStatus,
    isInStock,
    usesAmazonProducts,
} from './equipmentAmazon';

import '../../../css/admin/manage/taxonomies.scss';

/**
 * The recipes that use a term, as the Recipes column shows them: "12" when all of them are
 * published, "12 total · 9 published" when not. One link, in the Manage page's link style, that
 * opens those recipes in the Recipes table, as the Published and Total columns did (both went
 * to the same place). Its title, and its name for screen readers, say what the numbers count.
 */
const RecipeCountCell = ( { row, type } ) => {
    const { total, same, totalText, publishedText, title } = getTermCountText( row );
    const href = `#/recipe/${ type }=${ row.term_id }`;

    return (
        <a className="wprm-manage-link wprm-manage-term-count" href={ href } title={ title } aria-label={ title }>
            {
                same
                ? total
                : <>
                    <span className="wprm-manage-term-count-part">{ totalText }</span>
                    { ' ' }
                    <span className="wprm-manage-term-count-part">{ `· ${ publishedText }` }</span>
                </>
            }
        </a>
    );
};

/**
 * An equipment's affiliate HTML, as the Affiliate HTML column shows it: the preview of what
 * recipes show, the HTML itself on request, and the pencil to change it (the Affiliate HTML and
 * Affiliate HTML Preview columns of before).
 */
/**
 * The Affiliate HTML column: the pencil, the HTML itself and its preview. The preview renders
 * the HTML, which can load other sites' scripts and images, so it only shows right away for a
 * layout stored with the Affiliate HTML Preview column (that showed it before); otherwise on
 * request. The HTML shows right away unless only the preview was stored.
 *
 * @param {Object}   props               Props.
 * @param {Object}   props.row           Equipment.
 * @param {Function} props.onEdit        Opens the window to change the HTML.
 * @param {boolean}  props.previewStored Whether the layout stores the preview column.
 * @param {boolean}  props.sourceStored  Whether the layout stores the Affiliate HTML column.
 */
const AffiliateHtmlCell = ( { row, onEdit, previewStored, sourceStored } ) => {
    // null: as the layout has it, until the user asks otherwise.
    const [ preview, setPreview ] = useState( null );
    const [ source, setSource ] = useState( null );
    const html = row.affiliate_html ? `${ row.affiliate_html }` : '';
    const showPreview = null === preview ? !! previewStored : preview;
    const showSource = null === source ? ( !! sourceStored || ! previewStored ) : source;

    return (
        <div className="wprm-manage-equipment-affiliate-html-container">
            <Icon
                type="pencil"
                title={ __wprm( 'Change HTML' ) }
                label={ actionLabel( __wprm( 'Change HTML' ), row.name ) }
                onClick={ onEdit }
            />
            {
                html
                &&
                <div className="wprm-manage-equipment-affiliate-html-combined">
                    {
                        showPreview
                        &&
                        <div className="wprm-manage-equipment-affiliate-html-preview-container">
                            <div dangerouslySetInnerHTML={ { __html: html } } />
                        </div>
                    }
                    { showSource && <code className="wprm-manage-equipment-affiliate-html">{ html }</code> }
                    <span className="wprm-manage-equipment-affiliate-html-toggles">
                        <button
                            type="button"
                            className="button-link wprm-manage-equipment-affiliate-html-toggle wprm-manage-equipment-affiliate-html-preview-toggle"
                            aria-expanded={ showPreview }
                            onClick={ () => setPreview( ! showPreview ) }
                        >
                            { showPreview ? __wprm( 'Hide preview' ) : __wprm( 'Show preview' ) }
                        </button>
                        <button
                            type="button"
                            className="button-link wprm-manage-equipment-affiliate-html-toggle wprm-manage-equipment-affiliate-html-source-toggle"
                            aria-expanded={ showSource }
                            onClick={ () => setSource( ! showSource ) }
                        >
                            { showSource ? __wprm( 'Hide HTML' ) : __wprm( 'Show HTML' ) }
                        </button>
                    </span>
                </div>
            }
        </div>
    );
};

// The column ids the table's layout stores (not folded).
const getStoredColumns = ( datatable ) => ( datatable && datatable.state && datatable.state.layout && Array.isArray( datatable.state.layout.columns ) ? datatable.state.layout.columns : [] );

/**
 * Equipment links through Premium's window, when Premium has it: { configured, can_link,
 * has_products } (WPRMP_Api_Equipment_Affiliate::localize_admin()), or false. `configured` when
 * the site can search Amazon; without it, an ordinary link only.
 *
 * @return {Object|false}
 */
const getEquipmentLinks = () => {
    const links = window.wprm_admin && wprm_admin.amazon_products ? wprm_admin.amazon_products : false;
    return links && 'object' === typeof links ? links : false;
};

/**
 * The ASIN of an Amazon product page's link, or '' for anything else (also another site with
 * /dp/ in its address, and short links).
 *
 * @param {string} link Web address.
 * @return {string}
 */
const asinOfAmazonLink = ( link ) => {
    try {
        const url = new URL( `${ link || '' }`.trim() );
        if ( ! /^https?:$/.test( url.protocol ) || ! /^(?:(?:www|smile|m)\.)?amazon\.(?:com|ca|com\.mx|com\.br|co\.uk|de|fr|it|es|nl|se|pl|com\.be|com\.tr|ae|sa|eg|in|co\.jp|sg|com\.au|cn|ie)$/i.test( url.hostname ) ) {
            return '';
        }
        const match = url.pathname.match( /^(?:\/[^/]+)?\/(?:dp|gp\/product|gp\/aw\/d|exec\/obidos\/asin|o\/asin)\/([a-z0-9]{10})(?:\/|$)/i );
        return match ? match[ 1 ].toUpperCase() : '';
    } catch ( e ) {
        return '';
    }
};

// The site of a web address, like "example.com", or the address itself.
const hostOf = ( link ) => {
    try {
        return new URL( `${ link || '' }`.trim() ).hostname.replace( /^www\./, '' ) || `${ link }`;
    } catch ( e ) {
        return `${ link || '' }`;
    }
};

/**
 * When the product was last looked up, in this browser's words for dates, or ''.
 *
 * @param {string|number} value Milliseconds since 1970, as stored.
 * @return {string}
 */
const formatUpdated = ( value ) => {
    const date = toDate( value );
    return date ? date.toLocaleString( undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' } ) : '';
};

// A stored time in milliseconds as a date, or null.
const toDate = ( value ) => {
    const time = parseInt( value );
    if ( ! time ) {
        return null;
    }
    const date = new Date( time );
    return isNaN( date.getTime() ) ? null : date;
};

// The class of an availability, for its colour.
const statusClass = ( status ) => {
    if ( isInStock( status ) ) {
        return 'status-in-stock';
    }
    if ( [ 'OUT_OF_STOCK', 'UNAVAILABLE', 'NOT_FOUND' ].includes( status ) ) {
        return 'status-out-of-stock';
    }
    if ( [ 'PREORDER', 'AVAILABLE_DATE', 'LEADTIME' ].includes( status ) ) {
        return 'status-preorder';
    }
    return 'status-unknown';
};

/**
 * The window that changes an equipment's link (Premium's admin-modal/amazon), for a row of the
 * table: one change for every recipe that uses it, compared with what the row shows.
 *
 * @param {Object}   row     The equipment, as the table lists it.
 * @param {Object}   options mode ('any', 'product' or 'link'), start ('remove'), search.
 * @param {Function} onDone  Called after a change was saved, or found to be made elsewhere.
 */
const openEquipmentLink = ( row, options, onDone ) => WPRM_Modal.open( 'amazon', {
    equipment: {
        termId: row.term_id,
        name: row.name,
        count: parseInt( row.total_count ) || 0,
        current: {
            amazon_asin: row.amazon_asin,
            amazon_name: row.amazon_name,
            amazon_image: row.amazon_image,
            amazon_status: row.amazon_status,
            amazon_updated: row.amazon_updated,
            amazon_product_url: row.amazon_product_url,
            link: row.link,
            // The stored ID, and the link's details only when Easy Affiliate Links uses it.
            eafl_id: parseInt( row.eafl ) || 0,
            eafl: row.eafl_details || false,
        },
    },
    ...options,
    onSaved: onDone,
    onCurrent: onDone,
}, true );

/**
 * The Amazon product of an equipment in one cell: its picture and name, its ASIN and
 * availability, the product page on Amazon, and the one action to link, change or replace it
 * (replace while it can't be bought). Without a product, what recipes use instead.
 *
 * @param {Object}   props
 * @param {Object}   props.row        The equipment, as the table lists it.
 * @param {bool}     props.canLink    Whether this user may change it.
 * @param {bool}     props.configured Whether the site can search Amazon.
 * @param {Function} props.onSaved    Called after a change was saved.
 */
const AmazonProductCell = ( { row, canLink, configured, onSaved } ) => {
    const name = plainName( row.name );
    const hasProduct = hasAmazonProduct( row );
    const status = hasProduct ? `${ row.amazon_status || '' }` : '';
    // Easy Affiliate Links comes first in recipes, while it is active and has the link.
    const eaflActive = !! ( row.eafl && row.eafl_details );
    const eaflName = eaflActive && row.eafl_details.name ? he.decode( `${ row.eafl_details.name }` ) : '';
    // An ordinary link to a product page: linking opens on its product.
    const linkAsin = ! hasProduct ? asinOfAmazonLink( row.link ) : '';

    let other = null;
    if ( eaflActive ) {
        other = hasProduct
            ? formatText( __wprm( 'Not used: Easy Affiliate Links (%name%) comes first' ), { name: eaflName || `#${ row.eafl }` } )
            : `${ __wprm( 'Easy Affiliate Links' ) }: ${ eaflName || `#${ row.eafl }` }`;
    } else if ( ! hasProduct && row.link ) {
        other = `${ __wprm( 'Link' ) }: ${ row.link }`;
    }

    let action = null;
    if ( canLink && ( hasProduct || configured ) ) {
        let label = __wprm( 'Link Amazon product' );
        let words = __wprm( 'Link Amazon product' );
        if ( hasProduct && status && ! isInStock( status ) && configured ) {
            label = __wprm( 'Replace' );
            words = __wprm( 'Replace Amazon product' );
        } else if ( hasProduct ) {
            label = __wprm( 'Change' );
            words = __wprm( 'Change Amazon product' );
        }
        action = (
            <button
                type="button"
                className="button-link wprm-manage-equipment-amazon-link-action"
                aria-label={ actionLabel( words, name ) }
                onClick={ () => openEquipmentLink( row, { mode: 'product', ...( linkAsin ? { search: linkAsin } : {} ) }, onSaved ) }
            >{ label }</button>
        );
    }

    return (
        <div className={ `wprm-manage-equipment-amazon-link${ hasProduct ? ' wprm-manage-equipment-amazon-link-set' : '' }` }>
            {
                hasProduct
                &&
                (
                    row.amazon_image
                    ? <img className="wprm-manage-equipment-amazon-link-image" src={ row.amazon_image } alt="" loading="lazy" />
                    : <span className="wprm-manage-equipment-amazon-link-image" aria-hidden="true" />
                )
            }
            <div className="wprm-manage-equipment-amazon-link-text">
                {
                    hasProduct
                    ?
                    <Fragment>
                        <span className="wprm-manage-equipment-amazon-link-name" title={ row.amazon_name || row.amazon_asin }>{ row.amazon_name ? he.decode( `${ row.amazon_name }` ) : row.amazon_asin }</span>
                        <span className="wprm-manage-equipment-amazon-link-meta">
                            <span className={ `wprm-manage-equipment-amazon-status ${ statusClass( status ) }` }>
                                <span className="wprm-manage-equipment-amazon-status-type">{ status ? getAmazonStatusLabel( status ) : __wprm( 'Availability not checked yet' ) }</span>
                            </span>
                            <span className="wprm-manage-equipment-amazon-link-asin">{ `${ row.amazon_asin }`.trim() }</span>
                        </span>
                    </Fragment>
                    :
                    <span className="wprm-manage-equipment-amazon-link-none">{ __wprm( 'No Amazon product' ) }</span>
                }
                { other && <span className="wprm-manage-equipment-amazon-link-other" title={ other }>{ other }</span> }
                {
                    ( action || hasProduct )
                    &&
                    <span className="wprm-manage-equipment-amazon-link-actions">
                        { action }
                        {
                            hasProduct && row.amazon_product_url
                            &&
                            <a
                                href={ row.amazon_product_url }
                                target="_blank"
                                rel="noopener noreferrer"
                                className="wprm-manage-equipment-amazon-link-view"
                                aria-label={ actionLabel( __wprm( 'View on Amazon' ), name ) }
                            >{ __wprm( 'View on Amazon' ) }</a>
                        }
                    </span>
                }
                { hasProduct && <AmazonProductDetails row={ row } name={ name } /> }
            </div>
        </div>
    );
};

/**
 * Everything stored about an equipment's Amazon product, behind a "Details" toggle that works by
 * keyboard and touch, for every user: the exact ASIN, availability, when it was last updated
 * (also the exact time), the product page and the picture. Nothing in it changes anything.
 *
 * @param {Object} props
 * @param {Object} props.row  The equipment, as the table lists it.
 * @param {string} props.name Its name, as text.
 */
const AmazonProductDetails = ( { row, name } ) => {
    const date = toDate( row.amazon_updated );
    const status = `${ row.amazon_status || '' }`;

    return (
        <details className="wprm-manage-equipment-amazon-details">
            <summary aria-label={ actionLabel( __wprm( 'Amazon product details' ), name ) }>{ __wprm( 'Details' ) }</summary>
            <dl>
                <dt>{ __wprm( 'Name' ) }</dt>
                <dd>{ row.amazon_name ? he.decode( `${ row.amazon_name }` ) : '–' }</dd>
                <dt>{ __wprm( 'ASIN' ) }</dt>
                <dd className="wprm-manage-equipment-amazon-details-asin">{ `${ row.amazon_asin }`.trim() }</dd>
                <dt>{ __wprm( 'Availability' ) }</dt>
                <dd>{ status ? getAmazonStatusLabel( status ) : __wprm( 'Not checked yet' ) }</dd>
                <dt>{ __wprm( 'Last updated' ) }</dt>
                <dd>{ date ? <time dateTime={ date.toISOString() } title={ date.toISOString() }>{ formatUpdated( row.amazon_updated ) }</time> : __wprm( 'Not yet' ) }</dd>
                <dt>{ __wprm( 'Product page' ) }</dt>
                <dd>{ row.amazon_product_url ? <a href={ row.amazon_product_url } target="_blank" rel="noopener noreferrer">{ row.amazon_product_url }</a> : '–' }</dd>
                <dt>{ __wprm( 'Picture' ) }</dt>
                <dd>{ row.amazon_image ? <a href={ row.amazon_image } target="_blank" rel="noopener noreferrer">{ row.amazon_image }</a> : '–' }</dd>
            </dl>
        </details>
    );
};

/**
 * The link recipes use for an equipment, in one cell ("Link in Recipes"), as the route found it
 * in their output (getRecipeLink()): Easy Affiliate Links' link (its shortlink when cloaked, with
 * where it leads, and the link that replaces it), its HTML (no single address), or the name
 * without a link and why; otherwise the Amazon product (with a warning while it can't be bought)
 * or the equipment's own link (by its site, the full address in its title). With the one action
 * to add or change it: the window that opens offers both an Amazon product and an ordinary
 * link, when the site can search Amazon.
 *
 * @param {Object}   props
 * @param {Object}   props.row        The equipment, as the table lists it.
 * @param {bool}     props.canLink    Whether this user may change it.
 * @param {bool}     props.configured Whether the site can search Amazon.
 * @param {Function} props.onSaved    Called after a change was saved.
 */
const EffectiveLinkCell = ( { row, canLink, configured, onSaved } ) => {
    const name = plainName( row.name );
    const hasProduct = hasAmazonProduct( row );
    const recipeLink = getRecipeLink( row );
    const href = 'link' === recipeLink.state && recipeLink.href ? `${ recipeLink.href }` : '';
    const status = hasProduct ? `${ row.amazon_status || '' }` : '';

    let shown = null;
    if ( 'eafl' === recipeLink.source ) {
        const eaflName = recipeLink.eafl_name ? he.decode( `${ recipeLink.eafl_name }` ) : `#${ recipeLink.eafl_id || row.eafl }`;
        const usedName = recipeLink.used_name ? he.decode( `${ recipeLink.used_name }` ) : `#${ recipeLink.used_id }`;
        const notes = [ __wprm( 'Easy Affiliate Links' ) ];
        if ( 'link' === recipeLink.state && recipeLink.cloaked ) {
            notes.push( recipeLink.destination ? `${ __wprm( 'cloaked, to' ) } ${ hostOf( recipeLink.destination ) }` : __wprm( 'cloaked' ) );
        }
        if ( recipeLink.replaced ) {
            notes.push( `${ __wprm( 'replaced by' ) } ${ usedName }` );
        }
        const title = href ? ( recipeLink.destination && recipeLink.destination !== href ? `${ href } → ${ recipeLink.destination }` : href ) : undefined;
        shown = (
            <span className="wprm-manage-equipment-link-text">
                { href ? <a href={ href } target="_blank" rel="noopener noreferrer" title={ title }>{ eaflName }</a> : <span>{ eaflName }</span> }
                <span className="wprm-manage-equipment-link-meta" title={ title }>{ notes.join( ' · ' ) }</span>
                {
                    'html' === recipeLink.state
                    &&
                    <span className="wprm-manage-equipment-link-meta">{ __wprm( 'Shows its own HTML in place of the name: no single address' ) }</span>
                }
                {
                    'text' === recipeLink.state
                    &&
                    <span className="wprm-manage-equipment-link-warning">{ `${ __wprm( 'Recipes show the name without a link' ) }: ${ getRecipeLinkReason( recipeLink.reason ) }` }</span>
                }
            </span>
        );
    } else if ( hasProduct ) {
        const productName = row.amazon_name ? he.decode( `${ row.amazon_name }` ) : `${ row.amazon_asin }`.trim();
        shown = (
            <Fragment>
                {
                    row.amazon_image
                    ? <img className="wprm-manage-equipment-link-image" src={ row.amazon_image } alt="" loading="lazy" />
                    : <span className="wprm-manage-equipment-link-image" aria-hidden="true" />
                }
                <span className="wprm-manage-equipment-link-text">
                    { href ? <a href={ href } target="_blank" rel="noopener noreferrer" title={ href }>{ productName }</a> : <span>{ productName }</span> }
                    <span className="wprm-manage-equipment-link-meta">
                        { __wprm( 'Amazon product' ) }
                        {
                            isActionableStatus( status )
                            &&
                            <span className="wprm-manage-equipment-link-warning">{ ` · ${ getAmazonStatusLabel( status ) }` }</span>
                        }
                    </span>
                </span>
            </Fragment>
        );
    } else if ( href ) {
        shown = (
            <span className="wprm-manage-equipment-link-text">
                <a href={ href } target="_blank" rel="noopener noreferrer" title={ href }>{ hostOf( href ) }</a>
                <span className="wprm-manage-equipment-link-meta" title={ href }>{ href }</span>
            </span>
        );
    }

    const hasLink = 'none' !== recipeLink.source || hasProduct;
    // The product of an ordinary link to a product page, to start from.
    const linkAsin = ! hasProduct && 'own' === recipeLink.source ? asinOfAmazonLink( href ) : '';

    return (
        <div className="wprm-manage-equipment-link" title={ recipeLink.disabled ? getRecipeLinkSummary( row ) : undefined }>
            { shown }
            {
                recipeLink.disabled && 'none' !== recipeLink.source
                &&
                <span className="wprm-manage-equipment-link-warning">{ getRecipeLinkSummary( row ) }</span>
            }
            {
                canLink
                &&
                <button
                    type="button"
                    className={ `button-link wprm-manage-equipment-link-action${ hasLink ? '' : ' wprm-manage-equipment-link-add' }` }
                    aria-label={ actionLabel( hasLink ? __wprm( 'Change link' ) : __wprm( 'Add link' ), name ) }
                    onClick={ () => openEquipmentLink( row, { mode: configured ? 'any' : 'link', ...( linkAsin && configured ? { search: linkAsin } : {} ) }, onSaved ) }
                >{ hasLink ? __wprm( 'Change' ) : __wprm( 'Add link' ) }</button>
            }
        </div>
    );
};

/**
 * The equipment's own link (the "Link" column, as stored) with Premium's window: the action to
 * add or change it as an ordinary link, guarded like the Amazon product (no Amazon needed), and
 * the address. Easy Affiliate Links can come first in recipes: "Link in Recipes" shows that.
 *
 * @param {Object}   props
 * @param {Object}   props.row     The equipment, as the table lists it.
 * @param {bool}     props.canLink Whether this user may change it.
 * @param {Function} props.onSaved Called after a change was saved.
 */
const OwnLinkCell = ( { row, canLink, onSaved } ) => {
    const name = plainName( row.name );
    const hasProduct = hasAmazonProduct( row );

    return (
        <div className="wprm-manage-ingredients-link-container wprm-manage-equipment-own-link">
            {
                canLink
                &&
                <button
                    type="button"
                    className="button-link wprm-manage-equipment-amazon-link-action"
                    aria-label={ actionLabel( row.link ? __wprm( 'Change link' ) : __wprm( 'Add link' ), name ) }
                    onClick={ () => openEquipmentLink( row, { mode: 'link' }, onSaved ) }
                >{ row.link ? __wprm( 'Change' ) : __wprm( 'Add link' ) }</button>
            }
            {
                row.link
                &&
                <a href={ row.link } target="_blank" rel="noopener noreferrer" title={ hasProduct ? __wprm( 'The link of its Amazon product' ) : undefined }>{ row.link }</a>
            }
        </div>
    );
};

export default {
    getColumns( datatable ) {
        const link_nofollow_options = wprm_admin_modal.options.hasOwnProperty( `${datatable.props.options.id}_link_nofollow` ) ? wprm_admin_modal.options[`${datatable.props.options.id}_link_nofollow`] : wprm_admin_modal.options.term_link_nofollow;
        const unitConversion = wprm_admin_modal.hasOwnProperty( 'unit_conversion' ) ? wprm_admin_modal.unit_conversion : false;

        let columns = [];
        let shoppingListGroupDefaultOptions = false;
        let shoppingListGroupDefaultPromise = false;

        const normalizeShoppingListGroupOptions = ( groups = [] ) => {
            const uniqueGroups = {};

            groups.forEach( ( group ) => {
                let name = '';

                if ( 'string' === typeof group ) {
                    name = group.trim();
                } else if ( group && group.hasOwnProperty( 'name' ) ) {
                    name = `${ group.name }`.trim();
                } else if ( group && group.hasOwnProperty( 'value' ) ) {
                    name = `${ group.value }`.trim();
                }

                if ( name ) {
                    const key = name.toLowerCase();

                    if ( ! uniqueGroups.hasOwnProperty( key ) ) {
                        uniqueGroups[ key ] = name;
                    }
                }
            });

            return Object.values( uniqueGroups ).map( ( name ) => ({
                value: name,
                label: name,
            }) );
        };

        const loadShoppingListGroupOptions = ( search = '' ) => {
            return Api.manage.getShoppingGroups( search ).then( ( groups ) => {
                return normalizeShoppingListGroupOptions( groups );
            });
        };

        const getDefaultShoppingListGroupOptions = () => {
            if ( false !== shoppingListGroupDefaultOptions ) {
                return Promise.resolve( shoppingListGroupDefaultOptions );
            }

            if ( shoppingListGroupDefaultPromise ) {
                return shoppingListGroupDefaultPromise;
            }

            shoppingListGroupDefaultPromise = loadShoppingListGroupOptions().then( ( options ) => {
                shoppingListGroupDefaultOptions = options;
                shoppingListGroupDefaultPromise = false;

                return options;
            }).catch(() => {
                shoppingListGroupDefaultOptions = [];
                shoppingListGroupDefaultPromise = false;

                return [];
            });

            return shoppingListGroupDefaultPromise;
        };

        const openShoppingListGroupModal = ( row, defaultOptions = [] ) => {
            WPRM_Modal.open( 'input-fields', {
                header: __wprm( 'Change Shopping List Group' ),
                fields: [{
                    label: __wprm( 'Shopping List Group' ),
                    type: 'async-creatable-single',
                    value: row.value ? row.value : '',
                    placeholder: __wprm( 'Select from list or type to create...' ),
                    defaultOptions,
                    loadOptions: loadShoppingListGroupOptions,
                }],
                insertCallback: ( args, { onFailure } = {} ) => {
                    const group = 'string' === typeof args.fields[0].value ? args.fields[0].value.trim() : '';

                    return Api.manage.updateTaxonomyMeta('ingredient', row.original.term_id, { group }, { onFailure }).then( ( saved ) => {
                        if ( ! saved ) {
                            return false;
                        }

                        if ( false !== shoppingListGroupDefaultOptions && group ) {
                            const exists = shoppingListGroupDefaultOptions.find( ( option ) => option.value.toLowerCase() === group.toLowerCase() );

                            if ( ! exists ) {
                                shoppingListGroupDefaultOptions = [
                                    {
                                        value: group,
                                        label: group,
                                    },
                                    ...shoppingListGroupDefaultOptions,
                                ].slice( 0, 50 );
                            }
                        }

                        datatable.refreshData();
                        return true;
                    });
                },
            } );
        };

        const getUnitSystemName = ( names, system, field ) => {
            if ( ! names ) {
                return '';
            }

            const systemNames = names[ system ] || names[ `${ system }` ] || {};
            return systemNames[ field ] ? systemNames[ field ] : '';
        };

        const openUnitSystemNamesModal = ( row ) => {
            const names = row.original.unit_system_names || {};

            WPRM_Modal.open( 'input-fields', {
                header: __wprm( 'Change Converted Names' ),
                fields: [
                    {
                        label: __wprm( 'Converted Singular' ),
                        value: getUnitSystemName( names, 2, 'singular' ),
                    },
                    {
                        label: __wprm( 'Converted Plural' ),
                        value: getUnitSystemName( names, 2, 'plural' ),
                    },
                ],
                insertCallback: ( args, { onFailure } = {} ) => {
                    const unit_system_names = {
                        2: {
                            singular: args.fields[0].value ? args.fields[0].value.trim() : '',
                            plural: args.fields[1].value ? args.fields[1].value.trim() : '',
                        },
                    };

                    return Api.manage.updateTaxonomyMeta( 'ingredient', row.original.term_id, { unit_system_names }, { onFailure } ).then( ( saved ) => {
                        if ( saved ) {
                            datatable.refreshData();
                        }
                        return !! saved;
                    } );
                },
            } );
        };

        if ( 'suitablefordiet' !== datatable.props.options.id ) {
            columns.push( bulkEditCheckbox( datatable, 'term_id' ) );
        }

        columns = [
            ...columns,
            {
                Header: __wprm( 'Sort:' ),
                id: 'actions',
                headerClassName: 'wprm-admin-table-help-text',
                sortable: false,
                width: 'suitablefordiet' === datatable.props.options.id ? 65 : 100,
                Filter: () => (
                    <div>
                        { __wprm( 'Filter:' ) }
                    </div>
                ),
                Cell: row => (
                    <div className="wprm-admin-manage-actions">
                        {
                            'suitablefordiet' === datatable.props.options.id
                            ?
                            <Fragment>
                                <Icon
                                    type="pencil"
                                    title={ `${ __wprm( 'Rename' ) } ${ datatable.props.options.label.singular }` }
                                    label={ actionLabel( `${ __wprm( 'Rename' ) } ${ datatable.props.options.label.singular }`, row.original.name ) }
                                    onClick={ () => askText( {
                                        title: `${ __wprm( 'Rename' ) } ${ datatable.props.options.label.singular }`,
                                        description: formatText( __wprm( 'The label is what visitors see for “%name%”. The diet itself stays the same.' ), { name: plainName( row.original.name ) } ),
                                        label: __wprm( 'Label' ),
                                        value: plainName( row.original.label ),
                                        required: true,
                                        save: ( label, requestOptions ) => Api.manage.renameTermLabel( datatable.props.options.id, row.original.term_id, label, requestOptions ),
                                        onSaved: () => datatable.refreshData(),
                                    } ) }
                                />
                                {
                                    ! row.original.is_default
                                    &&
                                    <Icon
                                        type="merge"
                                        title={ `${ __wprm( 'Merge' ) } ${ datatable.props.options.label.singular }` }
                                        label={ actionLabel( `${ __wprm( 'Merge' ) } ${ datatable.props.options.label.singular }`, row.original.name ) }
                                        onClick={ () => mergeTermOf( { datatable, term: row.original } ) }
                                    />
                                }
                            </Fragment>
                            :
                            <Fragment>
                                <Icon
                                    type="pencil"
                                    title={ `${ __wprm( 'Rename' ) } ${ datatable.props.options.label.singular }` }
                                    label={ actionLabel( `${ __wprm( 'Rename' ) } ${ datatable.props.options.label.singular }`, row.original.name ) }
                                    onClick={ () => renameTerm( { datatable, term: row.original } ) }
                                />
                                <Icon
                                    type="merge"
                                    title={ `${ __wprm( 'Merge' ) } ${ datatable.props.options.label.singular }` }
                                    label={ actionLabel( `${ __wprm( 'Merge' ) } ${ datatable.props.options.label.singular }`, row.original.name ) }
                                    onClick={ () => mergeTermOf( { datatable, term: row.original } ) }
                                />
                                <Icon
                                    type="trash"
                                    title={ `${ __wprm( 'Delete' ) } ${ datatable.props.options.label.singular }` }
                                    label={ actionLabel( `${ __wprm( 'Delete' ) } ${ datatable.props.options.label.singular }`, row.original.name ) }
                                    onClick={ () => deleteTerm( { datatable, term: row.original } ) }
                                />
                            </Fragment>
                        }
                    </div>
                ),
            },{
                Header: __wprm( 'ID' ),
                id: 'id',
                accessor: 'term_id',
                width: 65,
                Filter: (props) => (<TextFilter {...props}/>),
            },{
                Header: __wprm( 'Slug' ),
                id: 'slug',
                accessor: 'slug',
                width: 200,
                Filter: (props) => (<TextFilter {...props}/>),
                Cell: row => {
                    return (
                        <div className="wprm-manage-ingredients-group-container">
                            <Icon
                                type="pencil"
                                title={ __wprm( 'Change Slug' ) }
                                label={ actionLabel( __wprm( 'Change Slug' ), row.original.name ) }
                                onClick={ () => askText( {
                                    title: __wprm( 'Change Slug' ),
                                    description: formatText( __wprm( 'The slug is the part of a web address that stands for “%name%”. Leave it empty to make one from the name.' ), { name: plainName( row.original.name ) } ),
                                    label: __wprm( 'Slug' ),
                                    value: row.value,
                                    save: ( slug, requestOptions ) => Api.manage.changeTermSlug( datatable.props.options.id, row.original.term_id, slug, requestOptions ),
                                    onSaved: () => datatable.refreshData(),
                                } ) }
                            />
                            {
                                row.original.permalink
                                ?
                                <span><a href={ row.original.permalink } target="_blank">{ row.value }</a></span>
                                :
                                <span>{ row.value }</span>
                            }
                        </div>
                    )
                },
            },{
                Header: 'suitablefordiet' === datatable.props.options.id ? __wprm( 'Diet' ) : ( 'equipment' === datatable.props.options.id ? __wprm( 'Equipment' ) : __wprm( 'Name' ) ),
                id: 'name',
                // Equipment's file keeps the name it always had: "Name".
                ...( 'equipment' === datatable.props.options.id ? { exportHeader: __wprm( 'Name' ) } : {} ),
                accessor: 'name',
                Filter: (props) => (<TextFilter {...props}/>),
                Cell: row => row.value ? he.decode(row.value) : null,
            },{
                Header: __wprm( 'Published' ),
                id: 'count',
                // Shows in the Recipes column now; kept for what was stored with it, like the
                // tables that showed it by default.
                pickable: false,
                accessor: 'count',
                // Whether a recipe uses the term, whatever the recipe's status (not the trash).
                filter: {
                    type: 'options',
                    options: [
                        { value: 'unused', label: __wprm( 'Not used by a recipe' ) },
                        { value: 'used', label: __wprm( 'Used by a recipe' ) },
                    ],
                },
                chipLabel: __wprm( 'Used by' ),
                chipWords: { unused: __wprm( 'no recipe' ), used: __wprm( 'one or more recipes' ) },
                width: 70,
                Cell: row => {
                    return (
                        <a href={ `#/recipe/${ datatable.props.options.id }=${ row.original.term_id }` }>{ row.value }</a>
                    )
                }
            },{
                // Every recipe that uses it, drafts too, with how many of them are published
                // (the Published column, which a stored layout shows here). Sorted by either.
                Header: __wprm( 'Recipes' ),
                id: 'total_count',
                accessor: 'total_count',
                fields: [ 'total_count', 'count', 'term_id' ],
                // The file keeps the names it had: "Total" and "Published".
                exportFields: getTermCountExportFields(),
                sortOptions: getTermCountSortOptions(),
                // Whether a recipe uses the term, whatever the recipe's status (not the trash).
                filter: {
                    type: 'options',
                    options: [
                        { value: 'unused', label: __wprm( 'Not used by a recipe' ) },
                        { value: 'used', label: __wprm( 'Used by a recipe' ) },
                    ],
                },
                chipLabel: __wprm( 'Used by' ),
                chipWords: { unused: __wprm( 'no recipe' ), used: __wprm( 'one or more recipes' ) },
                // Room for "12 total · 9 published" on one line.
                width: 180,
                Cell: row => <RecipeCountCell row={ row.original } type={ datatable.props.options.id } />,
            }
        ];

        if ( wprm_admin_manage.multilingual ) {
            columns.push({
                Header: __wprm( 'Language' ),
                id: 'language',
                accessor: 'language',
                sortable: false,
                filterable: false,
                width: 220,
                Cell: row => {
                    const languages = wprm_admin_manage.multilingual.languages || {};
                    const current = row.value && languages.hasOwnProperty( row.value ) ? row.value : '';

                    return (
                        <div className="wprm-admin-manage-language-select">
                            <select
                                value={ current }
                                onChange={ (event) => {
                                    const newLanguage = event.target.value;

                                    if ( ! newLanguage || newLanguage === current ) {
                                        return;
                                    }

                                    Api.manage.updateTermLanguage(
                                        datatable.props.options.id,
                                        row.original.term_id,
                                        newLanguage
                                    ).then(() => datatable.refreshData());
                                }}
                                style={{ width: '100%', fontSize: '1em' }}
                            >
                                <option value="">{ __wprm( 'Select language' ) }</option>
                                {
                                    Object.values( languages ).map((language, index) => (
                                        <option value={ language.value } key={ index }>
                                            { `${ language.value } - ${ he.decode( language.label ) }` }
                                        </option>
                                    ))
                                }
                            </select>
                        </div>
                    );
                },
            });
        }

        if ( 'suitablefordiet' === datatable.props.options.id ) {
            columns.push({
                Header: __wprm( 'Label' ),
                id: 'label',
                accessor: 'label',
                sortable: false,
                filterable: false,
                Cell: row => row.value ? he.decode(row.value) : null,
            });
        }

        if ( 'ingredient' === datatable.props.options.id ) {
            columns.push({
                Header: __wprm( 'Plural' ),
                id: 'plural',
                accessor: 'plural',
                width: 200,
                Filter: (props) => (<TextFilter {...props}/>),
                Cell: row => {
                    return (
                        <div className="wprm-manage-ingredients-group-container">
                            <Icon
                                type="pencil"
                                title={ __wprm( 'Change Plural' ) }
                                label={ actionLabel( __wprm( 'Change Plural' ), row.original.name ) }
                                onClick={() => {
                                    WPRM_Modal.open( 'manage-plural', {
                                        type: 'ingredient',
                                        term: row.original,
                                        closeCallback: () => datatable.refreshData(),
                                    } );
                                }}
                            />
                            {
                                row.value
                                ?
                                <span>{ row.value }</span>
                                :
                                null
                            }
                        </div>
                    )
                },
            });
        }

        if ( 'ingredient' === datatable.props.options.id && unitConversion ) {
            columns.push({
                Header: __wprm( 'Converted Names' ),
                id: 'unit_system_names',
                accessor: 'unit_system_names',
                exportValue: ( names ) => {
                    const singular = getUnitSystemName( names, 2, 'singular' );
                    const plural = getUnitSystemName( names, 2, 'plural' );

                    return [ singular, plural ].filter( ( value ) => !! value ).join( ' / ' );
                },
                width: 240,
                sortable: false,
                filterable: false,
                Cell: row => {
                    const singular = getUnitSystemName( row.value, 2, 'singular' );
                    const plural = getUnitSystemName( row.value, 2, 'plural' );
                    const values = [ singular, plural ].filter( ( value ) => !! value );

                    return (
                        <div className="wprm-manage-ingredients-group-container">
                            <Icon
                                type="pencil"
                                title={ __wprm( 'Change Converted Names' ) }
                                label={ actionLabel( __wprm( 'Change Converted Names' ), row.original.name ) }
                                onClick={() => {
                                    openUnitSystemNamesModal( row );
                                }}
                            />
                            {
                                values.length
                                ?
                                <span>{ values.join( ' / ' ) }</span>
                                :
                                null
                            }
                        </div>
                    )
                },
            });
        }

        if ( 'ingredient' === datatable.props.options.id && wprm_admin.addons.premium ) {
            getDefaultShoppingListGroupOptions();

            columns.push({
                Header: __wprm( 'Shopping List Group' ),
                id: 'group',
                accessor: 'group',
                width: 200,
                Filter: (props) => (<TextFilter {...props}/>),
                Cell: row => {
                    return (
                        <div className="wprm-manage-ingredients-group-container">
                            <Icon
                                type="pencil"
                                title={ __wprm( 'Change Group' ) }
                                label={ actionLabel( __wprm( 'Change Group' ), row.original.name ) }
                                onClick={() => {
                                    getDefaultShoppingListGroupOptions().then( ( defaultOptions ) => {
                                        openShoppingListGroupModal( row, defaultOptions );
                                    });
                                }}
                            />
                            {
                                row.value
                                ?
                                <span>{ row.value }</span>
                                :
                                null
                            }
                        </div>
                    )
                },
            });
        }

        if ( wprm_admin.addons.premium ) {
            // Term images.
            columns.push({
                Header: __wprm( 'Image' ),
                id: 'image_id',
                accessor: 'image_id',
                // The image's address, like the image columns of Recipes.
                exportValue: ( imageId, row ) => ( imageId && '0' !== `${ imageId }` ? ( row.image_url || `${ imageId }` ) : '' ),
                width: 110,
                sortable: false,
                Filter: ({ filter, onChange }) => (
                    <select
                        onChange={event => onChange(event.target.value)}
                        style={{ width: '100%', fontSize: '1em' }}
                        value={filter ? filter.value : 'all'}
                    >
                        <option value="all">{ __wprm( 'Show All' ) }</option>
                        <option value="yes">{ __wprm( 'Has Image' ) }</option>
                        <option value="no">{ __wprm( 'Does not have Image' ) }</option>
                    </select>
                ),
                Cell: row => {
                    const selectImage = (e) => {
                        e.preventDefault();
                                
                        Media.selectImage((attachment) => {
                            Api.manage.updateTaxonomyMeta(datatable.props.options.id, row.original.term_id, { image_id: attachment.id }).then(() => datatable.refreshData());
                        });
                    };

                    return (
                        <div className="wprm-manage-image-container">
                            {
                                row.value
                                ?
                                <div className="wprm-manage-image-preview">
                                    <Tooltip content={ __wprm( 'Edit Image' ) }>
                                        <button
                                            type="button"
                                            className="wprm-manage-image-edit"
                                            aria-label={ actionLabel( __wprm( 'Edit Image' ), row.original.name ) }
                                            onClick={ selectImage }
                                        >
                                            <img
                                                src={ row.original.image_url }
                                                alt=""
                                            />
                                        </button>
                                    </Tooltip>
                                    <Icon
                                        type="trash"
                                        title={ __wprm( 'Remove Image' ) }
                                        label={ actionLabel( __wprm( 'Remove Image' ), row.original.name ) }
                                        onClick={ () => {
                                            Api.manage.updateTaxonomyMeta(datatable.props.options.id, row.original.term_id, { image_id: 0 }).then(() => datatable.refreshData());
                                        } }
                                    />
                                </div>
                                :
                                <Icon
                                    type="photo"
                                    title={ __wprm( 'Add Image' ) }
                                    label={ actionLabel( __wprm( 'Add Image' ), row.original.name ) }
                                    onClick={ selectImage }
                                />
                            }
                        </div>
                    )
                },
            });
        }

        if ( wprm_admin.addons.premium ) {
            // Easy Affiliate Links plugin integration.
            if ( window.hasOwnProperty( 'EAFL_Modal' ) ) {
                columns.push({
                    Header: __wprm( 'Easy Affiliate Links' ),
                    id: 'eafl',
                    accessor: 'eafl',
                    width: 300,
                    Filter: (props) => (<TextFilter {...props}/>),
                    Cell: row => {
                        return (
                            <div className="wprm-manage-ingredients-eafl-container">
                                {
                                    row.value
                                    ?
                                    <Fragment>
                                        <Icon
                                            type="eafl-link"
                                            title={ __wprm( 'Edit Link' ) }
                                            label={ actionLabel( __wprm( 'Edit Link' ), row.original.name ) }
                                            onClick={() => {
                                                if ( row.original.hasOwnProperty( 'eafl_details' ) ) {
                                                    EAFL_Modal.open('edit', { link: row.original.eafl_details, saveCallback: () => datatable.refreshData() });
                                                } else {
                                                    tell( __wprm( 'An Affiliate Link with this ID cannot be found. Try deleting and adding it again.' ) );
                                                }
                                            }}
                                        />
                                        &nbsp;
                                        <Icon
                                            type="eafl-unlink"
                                            title={ __wprm( 'Remove Link' ) }
                                            label={ actionLabel( __wprm( 'Remove Link' ), row.original.name ) }
                                            onClick={ async () => {
                                                const confirmed = await ask( {
                                                    title: __wprm( 'Remove Link' ),
                                                    message: formatText( __wprm( 'Remove the affiliate link from “%name%”? The link itself stays in Easy Affiliate Links.' ), { name: plainName( row.original.name ) } ),
                                                    confirmLabel: __wprm( 'Remove Link' ),
                                                    destructive: true,
                                                } );
                                                if ( confirmed ) {
                                                    Api.manage.updateTaxonomyMeta(datatable.props.options.id, row.original.term_id, { eafl: '' }).then(() => datatable.refreshData());
                                                }
                                            } }
                                        />
                                        <div className="wprm-manage-ingredients-eafl-details">
                                            {
                                                row.original.hasOwnProperty( 'eafl_details' )
                                                ?
                                                <Fragment>
                                                    <div>#{row.value} - {row.original.eafl_details.name}</div>
                                                    <div><a href={row.original.eafl_details.url} target="_blank">{row.original.eafl_details.url}</a></div>
                                                </Fragment>
                                                :
                                                <div>#{row.value} - { __wprm( 'n/a' ) }</div>
                                            }
                                        </div>
                                    </Fragment>
                                    :
                                    <Icon
                                        type="eafl-link"
                                        title={ __wprm( 'Set Affiliate Link' ) }
                                        label={ actionLabel( __wprm( 'Set Affiliate Link' ), row.original.name ) }
                                        onClick={() => {
                                            EAFL_Modal.open('insert', {
                                                insertCallback: function(link) {
                                                    Api.manage.updateTaxonomyMeta(datatable.props.options.id, row.original.term_id, { eafl: link.id }).then(() => datatable.refreshData());
                                                },
                                                selectedText: row.original.name,
                                            });
                                        }}
                                    />
                                }
                            </div>
                        )
                    },
                })
            }

            columns.push({
                Header: __wprm( 'Link' ),
                id: 'link',
                accessor: 'link',
                width: 300,
                filterEmpty: true,
                Filter: (props) => (<TextFilter {...props}/>),
                Cell: row => {
                    // Equipment with Premium's window: its own link as stored, with one guarded change
                    // for every recipe, like its Amazon product.
                    const equipmentLinks = 'equipment' === datatable.props.options.id ? getEquipmentLinks() : false;
                    if ( equipmentLinks ) {
                        return <OwnLinkCell row={ row.original } canLink={ !! equipmentLinks.can_link } onSaved={ () => datatable.refreshData() } />;
                    }

                    return (
                        <div className="wprm-manage-ingredients-link-container">
                            <Icon
                                type="pencil"
                                title={ __wprm( 'Change Link' ) }
                                label={ actionLabel( __wprm( 'Change Link' ), row.original.name ) }
                                onClick={ () => askText( {
                                    title: __wprm( 'Change Link' ),
                                    description: formatText( __wprm( 'Where “%name%” links to in recipes. Leave it empty for no link.' ), { name: plainName( row.original.name ) } ),
                                    label: __wprm( 'Link' ),
                                    value: row.value,
                                    placeholder: 'https://',
                                    notice: linkNotice,
                                    save: ( link, requestOptions ) => Api.manage.updateTaxonomyMeta( datatable.props.options.id, row.original.term_id, { link }, requestOptions ),
                                    onSaved: () => datatable.refreshData(),
                                } ) }
                            />
                            {
                                row.value
                                ?
                                <a href={ row.value } target="_blank">{ row.value }</a>
                                :
                                null
                            }
                        </div>
                    )
                },
            },{
                Header: __wprm( 'Link Nofollow' ),
                id: 'link_nofollow',
                accessor: 'link_nofollow',
                // The option chosen in the cell's select, which only shows with a link.
                exportValue: ( value, row ) => {
                    if ( ! row.link ) {
                        return '';
                    }
                    const option = link_nofollow_options.find( ( entry ) => `${ entry.value }` === `${ value }` ) || link_nofollow_options[0];
                    return option ? option.label : '';
                },
                width: 250,
                // The select stays readable when the table is narrow.
                minWidth: 170,
                Filter: ({ filter, onChange }) => (
                    <select
                        onChange={event => onChange(event.target.value)}
                        style={{ width: '100%', fontSize: '1em' }}
                        value={filter ? filter.value : 'all'}
                    >
                        <option value="all">{ __wprm( 'Any Nofollow' ) }</option>
                        {
                            link_nofollow_options.map((option, index) => (
                                <option value={option.value} key={index}>{ option.label }</option>
                            ))
                        }
                    </select>
                ),
                Cell: row => {
                    return (
                        <div>
                            {
                                row.original.link
                                ?
                                <select
                                    onChange={event => {
                                        Api.manage.updateTaxonomyMeta(datatable.props.options.id, row.original.term_id, { link_nofollow: event.target.value }).then(() => datatable.refreshData());
                                    }}
                                    style={{ width: '100%', fontSize: '1em' }}
                                    value={row.value}
                                >
                                    {
                                        link_nofollow_options.map((option, index) => (
                                            <option value={option.value} key={index}>{ option.label }</option>
                                        ))
                                    }
                                </select>
                                :
                                null
                            }
                        </div>
                    )
                },
            });

            // Equipment with Premium's window: the link recipes use, as their output has it
            // (Easy Affiliate Links while it has one, otherwise its Amazon product or own link).
            // Filtered on what decides it, exported with its address, source and destination; not
            // sorted (an address a cloaked or replaced link only gets when it is output). The Link
            // column keeps the stored link, to filter and sort by address.
            const equipmentLinks = 'equipment' === datatable.props.options.id ? getEquipmentLinks() : false;
            if ( equipmentLinks ) {
                columns.push({
                    Header: __wprm( 'Link in Recipes' ),
                    id: 'effective_link',
                    accessor: ( row ) => getRecipeLinkSummary( row ),
                    exportFields: getRecipeLinkExportFields(),
                    width: 320,
                    sortable: false,
                    filter: { type: 'options', options: getRecipeLinkFilterOptions() },
                    chipWords: getRecipeLinkChipWords(),
                    Cell: row => <EffectiveLinkCell row={ row.original } canLink={ !! equipmentLinks.can_link } configured={ !! equipmentLinks.configured } onSaved={ () => datatable.refreshData() } />,
                });
            }
        }

        if ( 'equipment' === datatable.props.options.id && wprm_admin.addons.premium ) {
            const editAffiliateHtml = ( term ) => {
                WPRM_Modal.open( 'input-fields', {
                    header: __wprm( 'Change Affiliate HTML' ),
                    fields: [{
                        label: 'HTML',
                        type: 'textarea',
                        value: term.affiliate_html,
                    }],
                    insertCallback: ( args, { onFailure } = {} ) => {
                        const affiliate_html = args.fields[0].value;
                        return Api.manage.bulkEdit( 'taxonomy', 'equipment', [ term.term_id ], { type: 'change-html', options: affiliate_html }, { onFailure } ).then( ( saved ) => {
                            if ( saved ) {
                                datatable.refreshData();
                            }
                            return !! saved;
                        } );
                    },
                } );
            };

            // The HTML itself, its preview and the pencil to change it, in one column (with the
            // Affiliate HTML Preview column, which a stored layout shows here). The preview only
            // renders right away for a layout that stored it (AffiliateHtmlCell). The CSV
            // export writes the HTML, and its text when chosen, under the names they had.
            columns.push({
                Header: __wprm( 'Affiliate HTML' ),
                id: 'affiliate_html',
                accessor: 'affiliate_html',
                fields: [ 'affiliate_html', 'term_id', 'name' ],
                exportFields: getAffiliateHtmlExportFields(),
                // The route can't sort or filter on this (stored per term as meta without a query for it).
                sortable: false,
                filterable: false,
                width: 360,
                Cell: row => (
                    <AffiliateHtmlCell
                        key={ row.original.term_id }
                        row={ row.original }
                        onEdit={ () => editAffiliateHtml( row.original ) }
                        previewStored={ getStoredColumns( datatable ).includes( 'affiliate_html_preview' ) }
                        sourceStored={ getStoredColumns( datatable ).includes( 'affiliate_html' ) }
                    />
                ),
            });

            columns.push({
                Header: __wprm( 'Affiliate HTML Preview' ),
                id: 'affiliate_html_preview',
                // Shows in the Affiliate HTML column now; kept for what was stored with it.
                pickable: false,
                accessor: 'affiliate_html',
                exportValue: htmlToText,
                width: 250,
                filterable: false,
                sortable: false,
                Cell: row => {
                    return (
                        <div className="wprm-manage-equipment-affiliate-html-preview-container">
                            <div dangerouslySetInnerHTML={ { __html: row.value } } />
                        </div>
                    )
                },
            });

            // With Premium's equipment window: one column for the product, its ASIN, availability,
            // details and action, shown by the "Amazon products" view (equipmentAmazon.js). Sorted
            // by the product's name, ASIN, availability or last update; the CSV export writes the
            // product's fields the user chooses, under the older columns' names. Offered while the
            // site works with Amazon products (also once its credentials are gone, while equipment
            // still has products), and kept for what was stored with it otherwise.
            const amazonProducts = getEquipmentLinks();
            if ( amazonProducts ) {
                columns.push({
                    Header: __wprm( 'Amazon Product' ),
                    id: 'amazon_product',
                    accessor: 'amazon_name',
                    exportFields: getAmazonExportFields(),
                    ...( usesAmazonProducts( window.wprm_admin ) ? {} : { pickable: false, addFilter: false } ),
                    width: 380,
                    minWidth: 240,
                    sortOptions: getAmazonSortOptions(),
                    headerFilters: [ { id: 'amazon_lookup' } ],
                    filter: { type: 'options', options: getAmazonFilterOptions() },
                    chipWords: getAmazonChipWords(),
                    Cell: row => (
                        <AmazonProductCell
                            row={ row.original }
                            canLink={ !! amazonProducts.can_link }
                            configured={ !! amazonProducts.configured }
                            onSaved={ () => datatable.refreshData() }
                        />
                    ),
                });

                // Find equipment by its Amazon product: a text in the product's name, or its exact
                // ASIN. A filter only (in "+ Filter", next to the Amazon Product filter), never a
                // column; the search box keeps finding equipment names, and it combines with
                // every other filter, like an availability.
                columns.push({
                    Header: __wprm( 'Amazon product name or ASIN' ),
                    id: 'amazon_lookup',
                    accessor: 'amazon_name',
                    pickable: false,
                    ...( usesAmazonProducts( window.wprm_admin ) ? {} : { addFilter: false } ),
                    sortable: false,
                    filter: { type: 'text', hint: __wprm( 'Name contains, or exact ASIN' ) },
                    Cell: row => row.value ? he.decode( `${ row.value }` ) : null,
                });
            }

            // The older Amazon columns, as they were. With Premium's equipment window the Amazon
            // Product column took their place: they stay for what users stored with them (their
            // columns, saved and shared views, links), with the same filters, sorts and CSV export,
            // and are only offered while they are used. To find equipment by its product, the
            // "Amazon product name or ASIN" filter takes the Amazon name filter's place.
            const kept = ( filterOffered ) => ( amazonProducts ? { pickable: false, ...( filterOffered ? {} : { addFilter: false } ) } : {} );

            columns.push({
                Header: __wprm( 'Amazon Product ASIN' ),
                id: 'amazon_asin',
                ...kept( false ),
                accessor: 'amazon_asin',
                width: 180,
                Filter: ({ filter, onChange }) => (
                    <select
                        onChange={event => onChange(event.target.value)}
                        style={{ width: '100%', fontSize: '1em' }}
                        value={filter ? filter.value : 'all'}
                    >
                        <option value="all">{ __wprm( 'Show All' ) }</option>
                        <option value="yes">{ __wprm( 'Has Product' ) }</option>
                        <option value="no">{ __wprm( 'Does not have Product' ) }</option>
                    </select>
                ),
                Cell: row => {
                    // With Premium's window: the same guarded changes as the Amazon Product column.
                    const equipmentLinks = getEquipmentLinks();
                    if ( equipmentLinks ) {
                        const refresh = () => datatable.refreshData();
                        const canLink = !! equipmentLinks.can_link;

                        return (
                            <div className="wprm-manage-equipment-amazon-product-container">
                                {
                                    canLink
                                    &&
                                    <Fragment>
                                        <Icon
                                            type="link"
                                            title={ __wprm( 'Set ASIN from Amazon Link' ) }
                                            label={ actionLabel( __wprm( 'Set ASIN from Amazon Link' ), row.original.name ) }
                                            onClick={ () => openEquipmentLink( row.original, {
                                                mode: 'product',
                                                // The product of the link set by hand, or empty to paste a product page's link.
                                                search: ! row.value ? asinOfAmazonLink( row.original.link ) : '',
                                            }, refresh ) }
                                        />
                                        <Icon
                                            type="search"
                                            title={ __wprm( 'Search Products' ) }
                                            label={ actionLabel( __wprm( 'Search Products' ), row.original.name ) }
                                            onClick={ () => openEquipmentLink( row.original, { mode: 'product' }, refresh ) }
                                        />
                                    </Fragment>
                                }
                                <span className="wprm-manage-equipment-amazon-product">{ row.value }</span>
                                {
                                    canLink && row.value
                                    &&
                                    <Icon
                                        type="trash"
                                        title={ __wprm( 'Remove Product' ) }
                                        label={ actionLabel( __wprm( 'Remove Product' ), row.original.name ) }
                                        onClick={ () => openEquipmentLink( row.original, { mode: 'product', start: 'remove' }, refresh ) }
                                    />
                                }
                            </div>
                        );
                    }

                    /**
                     * Use the product picked in the Amazon window (with its availability), and
                     * answer with the save, so the window waits for it and shows a failure itself.
                     */
                    const saveProduct = ( product, { onFailure } = {} ) => {
                        const save = ( amazon_status ) => Api.manage.updateTaxonomyMeta( 'equipment', row.original.term_id, {
                            amazon_updated: Date.now(),
                            amazon_image: product.image,
                            amazon_image_width: product.image_width,
                            amazon_image_height: product.image_height,
                            amazon_name: product.name,
                            amazon_asin: product.asin,
                            amazon_status,
                            link: product.link,
                        }, { onFailure } ).then( ( saved ) => {
                            if ( saved ) {
                                datatable.refreshData();
                            }
                            return !! saved;
                        } );

                        // The full product details for its availability. A lookup that fails (false or
                        // an error) saves the product without a status; the window reports the save.
                        return Api.amazon.getProducts( [ product.asin ] ).then( ( data ) => {
                            let amazon_status = data ? 'NOT_FOUND' : '';

                            if ( data && data.products && data.products[ product.asin ] ) {
                                amazon_status = 'UNKNOWN';
                                const fullProduct = data.products[ product.asin ];
                                if ( fullProduct.availability_type ) {
                                    // Always save just the type as a string.
                                    amazon_status = fullProduct.availability_type;
                                }
                            }

                            return save( amazon_status );
                        }, () => save( '' ) );
                    };

                    // The ASIN in an Amazon link, or '' when there is none.
                    const getASINfromLink = ( link ) => {
                        const match = /(?:[/dp/]|$)([A-Z0-9]{10})/g.exec( link );
                        return match && match[1] ? match[1] : '';
                    };

                    // Selecting a product replaces a link that was set by hand.
                    const confirmOverwrite = () => ask( {
                        title: __wprm( 'Overwrite the current link?' ),
                        message: __wprm( 'Selecting an Amazon Product will overwrite the current link. Are you sure you want to continue?' ),
                        confirmLabel: __wprm( 'Continue' ),
                    } );

                    return (
                        <div className="wprm-manage-equipment-amazon-product-container">
                            <Icon
                                type="link"
                                title={ __wprm( 'Set ASIN from Amazon Link' ) }
                                label={ actionLabel( __wprm( 'Set ASIN from Amazon Link' ), row.original.name ) }
                                onClick={ async () => {
                                    // The product of the link set by hand, when it is an Amazon link with one.
                                    const asin = ! row.value && row.original.link ? getASINfromLink( row.original.link ) : '';

                                    if ( ! row.value && row.original.link && ! asin && ! await confirmOverwrite() ) {
                                        return;
                                    }

                                    // The Amazon window takes a product link or ASIN in its own search, so
                                    // without one from the current link it opens empty, to paste the link there.
                                    WPRM_Modal.open( 'amazon', {
                                        term: row.original,
                                        search: asin,
                                        selectCallback: saveProduct,
                                    }, true );
                                } }
                            />
                            <Icon
                                type="search"
                                title={ __wprm( 'Search Products' ) }
                                label={ actionLabel( __wprm( 'Search Products' ), row.original.name ) }
                                onClick={ async () => {
                                    if ( ! row.value && row.original.link && ! await confirmOverwrite() ) {
                                        return;
                                    }

                                    WPRM_Modal.open( 'amazon', {
                                        term: row.original,
                                        selectCallback: saveProduct,
                                    } );
                                }}
                            />
                            <span className="wprm-manage-equipment-amazon-product">{ row.value }</span>
                            {
                                row.value
                                &&
                                <Icon
                                    type="trash"
                                    title={ __wprm( 'Remove Product' ) }
                                    label={ actionLabel( __wprm( 'Remove Product' ), row.original.name ) }
                                    onClick={() => {
                                        Api.manage.updateTaxonomyMeta( 'equipment', row.original.term_id, {
                                            amazon_updated: Date.now(),
                                            amazon_image: '',
                                            amazon_image_width: '',
                                            amazon_image_height: '',
                                            amazon_name: '',
                                            amazon_asin: '',
                                            amazon_status: '',
                                            link: '',
                                        } ).then(() => datatable.refreshData());
                                    }}
                                />
                            }
                        </div>
                    )
                },
            });

            columns.push({
                Header: __wprm( 'Amazon Name' ),
                id: 'amazon_name',
                ...kept( false ),
                accessor: 'amazon_name',
                width: 250,
                Filter: (props) => (<TextFilter {...props}/>),
                Cell: row => {
                    return (
                        <div className="wprm-manage-equipment-amazon-name-container">
                            { row.value }
                        </div>
                    )
                },
            });

            columns.push({
                Header: __wprm( 'Amazon Image' ),
                id: 'amazon_image',
                ...kept( false ),
                accessor: 'amazon_image',
                width: 125,
                sortable: false,
                filterable: false,
                Cell: row => {
                    return (
                        <div className="wprm-manage-equipment-amazon-image-container">
                            {
                                row.value
                                ?
                                <img src={ row.value } width="100" />
                                :
                                null
                            }
                        </div>
                    )
                },
            });

            columns.push({
                Header: __wprm( 'Amazon Updated' ),
                id: 'amazon_updated',
                ...kept( false ),
                accessor: 'amazon_updated',
                width: 160,
                filterable: false,
                Cell: row => {
                    if ( ! row.value ) {
                        return null;
                    }

                    const dt = new Date( parseInt( row.value ) );
                    return dt.toLocaleString();
                },
            });

            columns.push({
                Header: __wprm( 'Amazon Product Status' ),
                id: 'amazon_status',
                ...kept( false ),
                accessor: row => {
                    // If no ASIN, return 'empty' for filtering.
                    if ( ! row.amazon_asin ) {
                        return 'empty';
                    }
                    
                    // Status is stored as a plain string.
                    return row.amazon_status || '';
                },
                exportValue: ( value, row ) => {
                    if ( ! row.amazon_asin ) {
                        return '';
                    }
                    return row.amazon_status ? ( getAmazonStatusLabel( row.amazon_status ) ) : '?';
                },
                width: 180,
                Filter: ({ filter, onChange }) => (
                    <select
                        onChange={event => onChange(event.target.value)}
                        style={{ width: '100%', fontSize: '1em' }}
                        value={filter ? filter.value : 'all'}
                    >
                        <option value="all">{ __wprm( 'Show All' ) }</option>
                        <option value="IN_STOCK">{ __wprm( 'In Stock' ) }</option>
                        <option value="IN_STOCK_SCARCE">{ __wprm( 'In Stock (Scarce)' ) }</option>
                        <option value="OUT_OF_STOCK">{ __wprm( 'Out of Stock' ) }</option>
                        <option value="UNAVAILABLE">{ __wprm( 'Unavailable' ) }</option>
                        <option value="PREORDER">{ __wprm( 'Preorder' ) }</option>
                        <option value="AVAILABLE_DATE">{ __wprm( 'Available Date' ) }</option>
                        <option value="LEADTIME">{ __wprm( 'Leadtime' ) }</option>
                        <option value="UNKNOWN">{ __wprm( 'Unknown' ) }</option>
                        <option value="NOT_FOUND">{ __wprm( 'Not Found' ) }</option>
                        <option value="empty">{ __wprm( 'No ASIN' ) }</option>
                        <option value="">----------------</option>
                        <option value="notification_statuses">{ __wprm( 'Notification statuses' ) }</option>
                        <option value="not_in_stock">{ __wprm( 'Any status except "In Stock"' ) }</option>
                    </select>
                ),
                Cell: row => {
                    // If no ASIN is set, show empty.
                    if ( ! row.original.amazon_asin ) {
                        return null;
                    }

                    const status = row.original.amazon_status;
                    if ( ! status ) {
                        return <span className="wprm-manage-equipment-amazon-status-none">?</span>;
                    }
                    
                    // Status is stored as a plain string.
                    const statusType = status;
                    
                    // Map status types to user-friendly labels and CSS classes.
                    const statusLabels = {
                        'IN_STOCK': { label: __wprm( 'In Stock' ), className: 'status-in-stock' },
                        'IN_STOCK_SCARCE': { label: __wprm( 'In Stock (Scarce)' ), className: 'status-in-stock' },
                        'OUT_OF_STOCK': { label: __wprm( 'Out of Stock' ), className: 'status-out-of-stock' },
                        'UNAVAILABLE': { label: __wprm( 'Unavailable' ), className: 'status-unavailable' },
                        'PREORDER': { label: __wprm( 'Preorder' ), className: 'status-preorder' },
                        'AVAILABLE_DATE': { label: __wprm( 'Available Date' ), className: 'status-preorder' },
                        'LEADTIME': { label: __wprm( 'Leadtime' ), className: 'status-preorder' },
                        'UNKNOWN': { label: __wprm( 'Unknown' ), className: 'status-unknown' },
                        'NOT_FOUND': { label: __wprm( 'Not Found' ), className: 'status-not-found' },
                    };
                    
                    const statusInfo = statusLabels[ statusType ] || { label: statusType, className: 'status-unknown' };
                    
                    return (
                        <div className={ `wprm-manage-equipment-amazon-status ${ statusInfo.className }` }>
                            <span className="wprm-manage-equipment-amazon-status-type">{ statusInfo.label }</span>
                            { row.original.amazon_product_url && (
                                <a
                                    href={ row.original.amazon_product_url }
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="wprm-manage-equipment-amazon-status-link"
                                    aria-label={ actionLabel( __wprm( 'View product on Amazon' ), row.original.name ) }
                                    onClick={(e) => e.stopPropagation()}
                                >
                                    <Icon type="link" title={ __wprm( 'View product on Amazon' ) }/>
                                </a>
                            ) }
                        </div>
                    );
                },
            });
        }

        // Products column - only show if products integration is available.
        if ( wprm_admin.addons.elite && wprm_admin_manage.products_integrations_available && ( 'ingredient' === datatable.props.options.id || 'equipment' === datatable.props.options.id ) ) {
            columns.push({
                Header: __wprm( 'Product' ),
                id: 'product',
                accessor: 'product',
                width: 300,
                sortable: false,
                Filter: ({ filter, onChange }) => (
                    <select
                        onChange={event => onChange(event.target.value)}
                        style={{ width: '100%', fontSize: '1em' }}
                        value={filter ? filter.value : 'all'}
                    >
                        <option value="all">{ __wprm( 'Show All' ) }</option>
                        <option value="yes">{ __wprm( 'Has Product' ) }</option>
                        <option value="no">{ __wprm( 'Does not have Product' ) }</option>
                    </select>
                ),
                Cell: row => {
                    return (
                        <div className="wprm-manage-product-container">
                            <Icon
                                type="pencil"
                                title={ __wprm( 'Change Product' ) }
                                label={ actionLabel( __wprm( 'Change Product' ), row.original.name ) }
                                onClick={() => {
                                    WPRM_Modal.open( 'product', {
                                        label: row.original.name,
                                        taxonomy: datatable.props.options.id,
                                        term: row.original.term_id,
                                        product: row.value,
                                        saveCallback: () => datatable.refreshData(),
                                    } );
                                }}
                            />
                            {
                                row.value
                                ?
                                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', marginLeft: '10px' }}>
                                    {
                                        row.value.image_url
                                        ?
                                        <img 
                                            src={ row.value.image_url } 
                                            alt={ row.value.name }
                                            style={{ width: '40px', height: '40px', objectFit: 'cover', borderRadius: '4px' }}
                                        />
                                        :
                                        null
                                    }
                                    <div>
                                        <a href={ row.value.url } target="_blank">{ row.value.name } (#{ row.value.id })</a>
                                        {
                                            row.value.variation_id && row.value.variation_name
                                            ?
                                            <div style={{ fontSize: '0.9em', color: '#666', marginTop: '2px', marginLeft: '5px' }}>
                                                { __wprm( 'Variation' ) }: { row.value.variation_name } (#{ row.value.variation_id })
                                                {
                                                    row.value.variation_image_url
                                                    ?
                                                    <img 
                                                        src={ row.value.variation_image_url } 
                                                        alt={ row.value.variation_name }
                                                        style={{ width: '20px', height: '20px', objectFit: 'cover', borderRadius: '2px', marginLeft: '5px', verticalAlign: 'middle' }}
                                                    />
                                                    :
                                                    null
                                                }
                                            </div>
                                            :
                                            null
                                        }
                                    </div>
                                </div>
                                :
                                null
                            }
                        </div>
                    )
                },
            });
        }

        if ( window.hasOwnProperty( 'wpupg_admin' ) ) {
            columns.push({
                Header: __wprm( 'Grid Link' ),
                id: 'wpupg_custom_link',
                accessor: 'wpupg_custom_link',
                width: 300,
                Filter: (props) => (<TextFilter {...props}/>),
                Cell: row => {
                    return (
                        <div className="wprm-manage-ingredients-link-container">
                            <Icon
                                type="pencil"
                                title={ __wprm( 'Change Link' ) }
                                label={ actionLabel( __wprm( 'Change Link' ), row.original.name ) }
                                onClick={ () => askText( {
                                    title: __wprm( 'Change Link' ),
                                    description: formatText( __wprm( 'Where “%name%” links to in a WP Ultimate Post Grid. Leave it empty for no link.' ), { name: plainName( row.original.name ) } ),
                                    label: __wprm( 'Link' ),
                                    value: row.value,
                                    placeholder: 'https://',
                                    notice: linkNotice,
                                    save: ( link, requestOptions ) => Api.manage.updateTaxonomyMeta( datatable.props.options.id, row.original.term_id, { wpupg_custom_link: link }, requestOptions ),
                                    onSaved: () => datatable.refreshData(),
                                } ) }
                            />
                            {
                                row.value
                                ?
                                <a href={ row.value } target="_blank">{ row.value }</a>
                                :
                                null
                            }
                        </div>
                    )
                },
            });

            columns.push({
                Header: __wprm( 'Grid Image' ),
                id: 'wpupg_custom_image',
                accessor: 'wpupg_custom_image',
                width: 110,
                sortable: false,
                Filter: ({ filter, onChange }) => (
                    <select
                        onChange={event => onChange(event.target.value)}
                        style={{ width: '100%', fontSize: '1em' }}
                        value={filter ? filter.value : 'all'}
                    >
                        <option value="all">{ __wprm( 'Show All' ) }</option>
                        <option value="yes">{ __wprm( 'Has Image' ) }</option>
                        <option value="no">{ __wprm( 'Does not have Image' ) }</option>
                    </select>
                ),
                Cell: row => {
                    const selectImage = (e) => {
                        e.preventDefault();
                                
                        Media.selectImage((attachment) => {
                            Api.manage.updateTaxonomyMeta(datatable.props.options.id, row.original.term_id, { wpupg_custom_image: attachment.id }).then(() => datatable.refreshData());
                        });
                    };

                    return (
                        <div className="wprm-manage-image-container">
                            {
                                row.value
                                ?
                                <div className="wprm-manage-image-preview">
                                    <Tooltip content={ __wprm( 'Edit Image' ) }>
                                        <button
                                            type="button"
                                            className="wprm-manage-image-edit"
                                            aria-label={ actionLabel( __wprm( 'Edit Image' ), row.original.name ) }
                                            onClick={ selectImage }
                                        >
                                            <img
                                                src={ row.original.wpupg_custom_image_url }
                                                width="80"
                                                alt=""
                                            />
                                        </button>
                                    </Tooltip>
                                    <Icon
                                        type="trash"
                                        title={ __wprm( 'Remove Image' ) }
                                        label={ actionLabel( __wprm( 'Remove Image' ), row.original.name ) }
                                        onClick={ () => {
                                            Api.manage.updateTaxonomyMeta(datatable.props.options.id, row.original.term_id, { wpupg_custom_image: 0 }).then(() => datatable.refreshData());
                                        } }
                                    />
                                </div>
                                :
                                <Icon
                                    type="photo"
                                    title={ __wprm( 'Add Image' ) }
                                    label={ actionLabel( __wprm( 'Add Image' ), row.original.name ) }
                                    onClick={ selectImage }
                                />
                            }
                        </div>
                    )
                },
            });
        }

        return columns;
    }
};
