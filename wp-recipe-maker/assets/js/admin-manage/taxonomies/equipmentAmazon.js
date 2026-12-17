import { __wprm } from 'Shared/Translations';

/**
 * The Equipment table with Amazon products (20.0.0 redesign): "All equipment" with one "Link in
 * Recipes" column for the link recipes use (as their output has it, through Easy Affiliate Links'
 * own shortcode), and a built-in "Amazon products" view with one Amazon Product column that
 * holds the product's picture, name, ASIN, availability, details and its one action. That column
 * sorts by the product's name, ASIN, availability or last update, and the CSV export writes the
 * product's fields the user chooses. A filter finds equipment by its product's name or ASIN.
 *
 * The five older Amazon columns (Amazon Product ASIN, Amazon Name, Amazon Image, Amazon Updated
 * and Amazon Product Status) stay as they were for what users stored with them: their columns,
 * saved and shared views, the place a table was left in this session and links like the one in
 * Amazon's notification emails (#/equipment/amazon_status=notification_statuses). Their filters
 * and sorts keep their exact meaning and the CSV export their headers and values. They are only
 * offered while they are used (pickable: false in taxonomies/Columns.js), and a layout stored
 * with them shows them as the one Amazon Product column (LEGACY_AMAZON_FOLD), its CSV file as it was.
 *
 * Pure functions, also loaded by tests/checks/manage-equipment-amazon.test.cjs.
 */

export const AMAZON_PRODUCT = 'amazon_product';
export const EFFECTIVE_LINK = 'effective_link';
export const AMAZON_LOOKUP = 'amazon_lookup';
export const AMAZON_VIEW = 'amazon';
export const LEGACY_AMAZON_COLUMNS = [ 'amazon_asin', 'amazon_name', 'amazon_image', 'amazon_updated', 'amazon_status' ];

/**
 * A layout stored with the older Amazon columns shows them as the one Amazon Product column, at
 * the place of the first of them (the table's foldColumns, see table/foldColumns.js). The stored
 * layout keeps them, with their filters, sorts, widths and CSV file.
 */
export const LEGACY_AMAZON_FOLD = { into: AMAZON_PRODUCT, ids: LEGACY_AMAZON_COLUMNS };

// Amazon's availability types, as WPRMP_Amazon stores them (wprmp_amazon_status).
export const AMAZON_STATUSES = [ 'IN_STOCK', 'IN_STOCK_SCARCE', 'OUT_OF_STOCK', 'UNAVAILABLE', 'PREORDER', 'AVAILABLE_DATE', 'LEADTIME', 'UNKNOWN', 'NOT_FOUND' ];

/**
 * The words for an Amazon availability type.
 *
 * @param {string} status Stored status.
 * @return {string} Label.
 */
export const getAmazonStatusLabel = ( status ) => {
    const labels = {
        IN_STOCK: __wprm( 'In Stock' ),
        IN_STOCK_SCARCE: __wprm( 'In Stock (Scarce)' ),
        OUT_OF_STOCK: __wprm( 'Out of Stock' ),
        UNAVAILABLE: __wprm( 'Unavailable' ),
        PREORDER: __wprm( 'Preorder' ),
        AVAILABLE_DATE: __wprm( 'Available Date' ),
        LEADTIME: __wprm( 'Leadtime' ),
        UNKNOWN: __wprm( 'Unknown' ),
        NOT_FOUND: __wprm( 'Not Found' ),
    };
    return labels[ status ] || status;
};

/**
 * Whether an availability is one visitors can buy now.
 *
 * @param {string} status Stored status.
 * @return {boolean}
 */
export const isInStock = ( status ) => 'IN_STOCK' === status || 'IN_STOCK_SCARCE' === status;

/**
 * The choices of the Amazon Product filter: has a product or not, each availability, and the
 * two sets the old status filter had (WPRM_Api_Manage_Taxonomies takes all of them).
 *
 * @return {Array} [ { value, label } ]
 */
export const getAmazonFilterOptions = () => [
    { value: 'yes', label: __wprm( 'Has Amazon product' ) },
    { value: 'no', label: __wprm( 'No Amazon product' ) },
    ...AMAZON_STATUSES.map( ( status ) => ( { value: status, label: `${ __wprm( 'Availability' ) }: ${ getAmazonStatusLabel( status ) }` } ) ),
    { value: 'not_in_stock', label: __wprm( 'Any availability except “In Stock”' ) },
    { value: 'notification_statuses', label: __wprm( 'Matches notification settings' ) },
];

/**
 * Words for the chip of each choice, after the column's name: "Amazon Product is out of stock".
 *
 * @return {Object} { value: words }
 */
export const getAmazonChipWords = () => {
    const words = {
        yes: __wprm( 'is linked' ),
        no: __wprm( 'is missing' ),
        not_in_stock: __wprm( 'is anything but in stock' ),
        notification_statuses: __wprm( 'matches notification settings' ),
    };
    AMAZON_STATUSES.forEach( ( status ) => {
        words[ status ] = `${ __wprm( 'is' ) } ${ getAmazonStatusLabel( status ) }`;
    } );
    return words;
};

// Statuses that ask for something to be done: the product can't be bought (now).
const ACTIONABLE_STATUSES = [ 'OUT_OF_STOCK', 'UNAVAILABLE', 'NOT_FOUND', 'PREORDER', 'AVAILABLE_DATE', 'LEADTIME' ];

/**
 * Whether an availability asks for the product to be looked at (or replaced): anything that
 * can't be bought now. Not "in stock", and not an availability Amazon didn't say.
 *
 * @param {string} status Stored status.
 * @return {boolean}
 */
export const isActionableStatus = ( status ) => ACTIONABLE_STATUSES.includes( `${ status || '' }` );

/**
 * The ways the Amazon Product column sorts: each a sort the route takes, with the ids of the
 * older columns, so a sort stored on them is the same choice here.
 *
 * @return {Array} [ { id, label, kind, also } ]
 */
export const getAmazonSortOptions = () => [
    { id: AMAZON_PRODUCT, label: __wprm( 'Product name' ), kind: 'text', also: [ 'amazon_name' ] },
    { id: 'amazon_asin', label: __wprm( 'ASIN' ), kind: 'text' },
    { id: 'amazon_status', label: __wprm( 'Availability' ), kind: 'text' },
    { id: 'amazon_updated', label: __wprm( 'Last updated' ), kind: 'date' },
];

// Whether a row of the table has an Amazon product.
export const hasAmazonProduct = ( row ) => !! ( row && row.amazon_asin && `${ row.amazon_asin }`.trim() );

/**
 * The fields the Amazon Product column writes in the CSV export, the user choosing which in the
 * export window. Each has the name and value the older column of the same field had
 * (`column`), so the file reads the same: the stored name, ASIN, image and update time (in
 * milliseconds since 1970, as stored), and the availability's words ("?" when not checked yet).
 * Name, ASIN and availability by default.
 *
 * @return {Array} [ { key, header, column, default, value } ]
 */
export const getAmazonExportFields = () => [
    { key: 'name', header: __wprm( 'Amazon Name' ), column: 'amazon_name', default: true, value: ( value, row ) => row.amazon_name },
    { key: 'asin', header: __wprm( 'Amazon Product ASIN' ), column: 'amazon_asin', default: true, value: ( value, row ) => row.amazon_asin },
    { key: 'status', header: __wprm( 'Amazon Product Status' ), column: 'amazon_status', default: true, value: ( value, row ) => {
        if ( ! row.amazon_asin ) {
            return '';
        }
        return row.amazon_status ? getAmazonStatusLabel( row.amazon_status ) : '?';
    } },
    { key: 'updated', header: __wprm( 'Amazon Updated' ), column: 'amazon_updated', default: false, value: ( value, row ) => row.amazon_updated },
    { key: 'image', header: __wprm( 'Amazon Image' ), column: 'amazon_image', default: false, value: ( value, row ) => row.amazon_image },
    { key: 'page', header: __wprm( 'Amazon Product Page' ), default: false, value: ( value, row ) => ( hasAmazonProduct( row ) ? row.amazon_product_url || '' : '' ) },
];

/**
 * Whether Easy Affiliate Links has the link of a row, so recipes use it: while that plugin is
 * active and the link exists (the route then adds eafl_details).
 *
 * @param {Object} row The equipment, as the table lists it.
 * @return {boolean}
 */
export const usesEafl = ( row ) => !! ( row && row.eafl && row.eafl_details );

/**
 * The link recipes use for an equipment, as the route found it in their output
 * (WPRM_Api_Manage_Taxonomies::equipment_recipe_link()): { source, state, href, destination,
 * cloaked, eafl_id, eafl_name, used_id, used_name, replaced, reason, disabled }. A row without it
 * (another route) has its own link only.
 *
 * @param {Object} row The equipment, as the table lists it.
 * @return {Object}
 */
export const getRecipeLink = ( row ) => {
    if ( row && row.recipe_link && 'object' === typeof row.recipe_link ) {
        return row.recipe_link;
    }
    const own = row && row.link ? `${ row.link }`.trim() : '';
    return { source: own ? 'own' : 'none', state: own ? 'link' : 'text', href: own, destination: own, cloaked: false, replaced: false, reason: '', disabled: false };
};

/**
 * The address in the recipe for an equipment ("Link in Recipes" in the CSV export): the one
 * visitors click (Easy Affiliate Links' shortlink for a cloaked link). Empty when recipes show no
 * link, or Easy Affiliate Links HTML that has no one address, or equipment links are off.
 *
 * @param {Object} row The equipment, as the table lists it.
 * @return {string}
 */
export const getEffectiveLink = ( row ) => {
    const link = getRecipeLink( row );
    return 'link' === link.state && ! link.disabled && link.href ? `${ link.href }` : '';
};

/**
 * Words for why an Easy Affiliate Links link gives no link in recipes.
 *
 * @param {string} reason 'trashed', 'inactive' or 'no_destination'.
 * @return {string}
 */
export const getRecipeLinkReason = ( reason ) => {
    const words = {
        trashed: __wprm( 'the link is in the trash' ),
        inactive: __wprm( 'the link is inactive' ),
        no_destination: __wprm( 'the link has no destination' ),
    };
    return words[ reason ] || __wprm( 'no link' );
};

/**
 * What recipes do with an equipment's link, in words, for the cell and the CSV export:
 * "Easy Affiliate Links (cloaked)", "Amazon product", "Link", or why there is no link.
 *
 * @param {Object} row The equipment, as the table lists it.
 * @return {string} Words, '' without a link.
 */
export const getRecipeLinkSummary = ( row ) => {
    const link = getRecipeLink( row );
    if ( link.disabled && 'none' !== link.source ) {
        return __wprm( 'Equipment links are turned off in the settings' );
    }
    if ( 'eafl' === link.source ) {
        let words = __wprm( 'Easy Affiliate Links' );
        if ( 'html' === link.state ) {
            words = `${ words }: ${ __wprm( 'HTML, no single address' ) }`;
        } else if ( 'text' === link.state ) {
            words = `${ words }: ${ __wprm( 'no link' ) }, ${ getRecipeLinkReason( link.reason ) }`;
        } else if ( link.cloaked ) {
            words = `${ words } (${ __wprm( 'cloaked' ) })`;
        }
        if ( link.replaced ) {
            words = `${ words }, ${ __wprm( 'replaced by' ) } ${ link.used_name || `#${ link.used_id }` }`;
        }
        return words;
    }
    if ( 'own' === link.source ) {
        return hasAmazonProduct( row ) ? __wprm( 'Amazon product' ) : __wprm( 'Link' );
    }
    return '';
};

/**
 * The choices of the "Link in Recipes" filter: what decides the link (WPRM_Api_Manage_Taxonomies
 * filters on the stored settings, without looking at every link of the site). To find an
 * address, the Link column filters the stored one.
 *
 * @return {Array} [ { value, label } ]
 */
export const getRecipeLinkFilterOptions = () => [
    { value: 'eafl', label: __wprm( 'Easy Affiliate Links' ) },
    { value: 'own', label: __wprm( 'Own link or Amazon product' ) },
    { value: 'none', label: __wprm( 'No link set' ) },
];

// Words for the chips of that filter, after the column's name.
export const getRecipeLinkChipWords = () => ( {
    eafl: __wprm( 'is Easy Affiliate Links' ),
    own: __wprm( 'is its own link or Amazon product' ),
    none: __wprm( 'is not set' ),
} );

/**
 * The fields "Link in Recipes" writes in the CSV export: the address in the recipe, what
 * decides it (with why there is no link), and where it leads (a cloaked link's destination).
 *
 * @return {Array} [ { key, header, default, value } ]
 */
export const getRecipeLinkExportFields = () => [
    { key: 'href', header: __wprm( 'Link in Recipes' ), default: true, value: ( value, row ) => getEffectiveLink( row ) },
    { key: 'source', header: __wprm( 'Link in Recipes Source' ), default: true, value: ( value, row ) => getRecipeLinkSummary( row ) },
    { key: 'destination', header: __wprm( 'Link in Recipes Destination' ), default: false, value: ( value, row ) => {
        const link = getRecipeLink( row );
        return getEffectiveLink( row ) && link.destination ? `${ link.destination }` : '';
    } },
];

/**
 * Whether a text looks like an ASIN, which the product lookup also finds exactly.
 *
 * @param {string} text Text.
 * @return {boolean}
 */
export const isAsin = ( text ) => /^[a-z0-9]{10}$/i.test( `${ text || '' }`.trim() );

/**
 * How a link with a fixed filter on the Amazon product opens: in the "Amazon products" view,
 * with that filter as an ordinary filter on the same column, with the same value, that shows
 * and can be changed or removed, like the link of Amazon's notification emails
 * (#/equipment/amazon_status=notification_statuses). A link on another column, like the Amazon
 * name, stays a fixed filter.
 *
 * @param {Array} filter [ key, value ] of the link.
 * @return {Object|null} { view, filters }, or null for a link that stays as it is.
 */
export const getLinkOpening = ( filter ) => {
    if ( ! Array.isArray( filter ) || 2 !== filter.length ) {
        return null;
    }
    const key = `${ filter[0] }`;
    let value = `${ filter[1] }`;
    try {
        value = decodeURIComponent( value );
    } catch ( error ) {
        // As it is.
    }
    value = value.trim();

    let known = [];
    if ( AMAZON_PRODUCT === key ) {
        known = getAmazonFilterOptions().map( ( option ) => option.value );
    } else if ( 'amazon_asin' === key ) {
        known = [ 'yes', 'no' ];
    } else if ( 'amazon_status' === key ) {
        known = [ ...AMAZON_STATUSES, 'empty', 'not_in_stock', 'notification_statuses' ];
    }

    if ( ! known.includes( value ) ) {
        return null;
    }
    return { view: AMAZON_VIEW, filters: [ { id: key, value } ] };
};

/**
 * The views that come with the Equipment table: none of its own without Amazon products (the
 * table's one "All equipment"), otherwise "All equipment" and "Amazon products".
 *
 * @param {boolean} amazon Whether the site works with Amazon products.
 * @return {Array|undefined} Views.
 */
export const getEquipmentViews = ( amazon ) => {
    if ( ! amazon ) {
        return undefined;
    }
    return [
        { id: 'all', name: __wprm( 'All equipment' ) },
        {
            id: AMAZON_VIEW,
            name: __wprm( 'Amazon products' ),
            filters: [ { id: AMAZON_PRODUCT, value: 'yes' } ],
            layout: { columns: [ 'name', 'total_count', AMAZON_PRODUCT ], widths: {} },
        },
    ];
};

/**
 * Whether the Equipment table works with Amazon products: with Premium's equipment links
 * (WPRMP_Api_Equipment_Affiliate::localize_admin()), when the site can search Amazon or has
 * equipment linked to a product, also after its Amazon credentials were removed.
 *
 * @param {Object} admin wprm_admin.
 * @return {boolean}
 */
export const usesAmazonProducts = ( admin ) => {
    const links = admin && admin.amazon_products && 'object' === typeof admin.amazon_products ? admin.amazon_products : false;
    return !! ( admin && admin.addons && admin.addons.premium && links && ( links.configured || links.has_products ) );
};
