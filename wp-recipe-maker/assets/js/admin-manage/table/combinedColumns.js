import he from 'he';

import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';
import { htmlToText, idOrEmpty } from './exportValues';

/**
 * Columns that show what two or three columns showed before (20.0.0), the way Equipment's Amazon
 * Product column took in the older Amazon columns (taxonomies/equipmentAmazon.js):
 *
 * - Recipes: Rating (with Number of ratings), Parent Post (with Parent ID and, on multilingual
 *   sites, Parent Language), Image (with Image Size) and Pin Image (with Repin ID).
 * - Roundup Lists: Parent Post (with Parent ID) and Items (with # Internal and # External).
 * - Recipe Fields: Recipes (Total, with Published).
 * - Equipment: Affiliate HTML (with Affiliate HTML Preview).
 *
 * Each combined column keeps the id of the column it grew from, so what was stored on it (a
 * layout, view, sort, filter or link) means what it meant. The columns it took in stay as they
 * were for what users stored with them: a layout stored with them shows them in the combined
 * column (the table's foldColumns, see table/foldColumns.js), their filters and sorts work as
 * before and the CSV export writes them as before, as it follows the stored columns. They are
 * no longer offered in the Columns panel (pickable: false); their filters still are.
 *
 * The combined column sorts in each of the ways its columns did (sortOptions), and writes their
 * fields in the CSV export (exportFields), the user choosing which in the export window: by
 * default only its own, so a layout stored with just that column writes the file it wrote.
 * A field whose older column is stored too is left out, so nothing is written twice.
 *
 * Pure functions, also loaded by tests/checks/manage-column-folds.test.cjs.
 */

export const RATING_FOLD = { into: 'rating', ids: [ 'rating_count' ] };
export const RECIPE_PARENT_FOLD = { into: 'parent_post', ids: [ 'parent_post_id', 'parent_post_language' ] };
export const IMAGE_FOLD = { into: 'image', ids: [ 'image_size' ] };
export const PIN_IMAGE_FOLD = { into: 'pin_image', ids: [ 'pin_image_repin_id' ] };
export const RECIPE_FOLDS = [ RATING_FOLD, RECIPE_PARENT_FOLD, IMAGE_FOLD, PIN_IMAGE_FOLD ];

export const LIST_PARENT_FOLD = { into: 'parent_post', ids: [ 'parent_post_id' ] };
export const LIST_ITEMS_FOLD = { into: 'nbr_items', ids: [ 'nbr_items_internal', 'nbr_items_external' ] };
export const LIST_FOLDS = [ LIST_PARENT_FOLD, LIST_ITEMS_FOLD ];

export const TERM_COUNT_FOLD = { into: 'total_count', ids: [ 'count' ] };
export const AFFILIATE_HTML_FOLD = { into: 'affiliate_html', ids: [ 'affiliate_html_preview' ] };

// The columns that only stay for what was stored with them.
export const FOLDED_IDS = [ ...RECIPE_FOLDS, ...LIST_FOLDS, TERM_COUNT_FOLD, AFFILIATE_HTML_FOLD ].reduce( ( ids, fold ) => [ ...ids, ...fold.ids ], [] );

const toCount = ( value ) => {
    const number = parseInt( value, 10 );
    return isNaN( number ) || number < 0 ? 0 : number;
};

/*
 * Rating.
 */

/**
 * The parts of a recipe's ratings (WPRM_Rating::get_ratings_summary_for()), also from a partial
 * or missing object: { average, comment, user, total }, comment and user being false when the
 * recipe has none of that type, or { average, count }.
 *
 * @param {*} ratings Ratings of the row.
 * @return {Object} { has, average, comment, user, total }
 */
export const getRatingParts = ( ratings ) => {
    const value = ratings && 'object' === typeof ratings && ! Array.isArray( ratings ) ? ratings : {};
    const part = ( type ) => ( value[ type ] && 'object' === typeof value[ type ] ? { average: value[ type ].average, count: toCount( value[ type ].count ) } : false );
    const comment = part( 'comment_ratings' );
    const user = part( 'user_ratings' );
    const total = ( comment ? comment.count : 0 ) + ( user ? user.count : 0 );
    const average = value.average && '0' !== `${ value.average }` ? value.average : '';
    return { has: '' !== average, average, comment, user, total };
};

/**
 * What the Rating column writes in the CSV export: the average, as it always did, and the
 * number of ratings, as the Number of ratings column wrote it (nothing for none).
 *
 * @return {Array} [ { key, header, column, default, value } ]
 */
export const getRatingExportFields = () => [
    { key: 'average', header: __wprm( 'Rating' ), default: true, value: ( value, row ) => getRatingParts( row.rating ).average },
    { key: 'count', header: __wprm( 'Number of ratings' ), column: 'rating_count', default: false, value: ( value, row ) => {
        const total = getRatingParts( row.rating ).total;
        return total ? `${ total }` : '';
    } },
];

// The two sorts of before: the average, and the stored number of ratings.
export const getRatingSortOptions = () => [
    { id: 'rating', label: __wprm( 'Average rating' ), kind: 'rating' },
    { id: 'rating_count', label: __wprm( 'Number of ratings' ), kind: 'number' },
];

/*
 * Parent post.
 */

/**
 * The name of a row's parent post, as the Parent Post (Parent Name) column wrote it.
 *
 * @param {Object} row Recipe or list.
 * @return {string} Name.
 */
/**
 * A parent post title as text. A title that isn't text throws, so the cell shows "Could not show
 * this" (its error boundary) instead of "[object Object]".
 *
 * @param {*} title post_title from the row.
 * @return {string} Decoded title.
 */
const parentTitle = ( title ) => {
    if ( 'string' !== typeof title && 'number' !== typeof title ) {
        throw new TypeError( 'Parent post title is not text' );
    }
    return he.decode( `${ title }` );
};

export const getParentName = ( row ) => {
    const parentPost = row ? row.parent_post : null;
    if ( ! parentPost ) {
        return row && row.parent_post_hidden ? __wprm( 'In a post you cannot view' ) : '';
    }
    return parentPost.post_title ? he.decode( `${ parentPost.post_title }` ) : '';
};

/**
 * The fields the Parent Post column writes in the CSV export: its name under the header it had
 * ("Parent Post" for recipes, "Parent Name" for lists), the ID, and for recipes on a
 * multilingual site its language, as those columns wrote them.
 *
 * @param {Object} args { nameHeader, language }.
 * @return {Array} [ { key, header, column, default, value } ]
 */
export const getParentExportFields = ( { nameHeader, language = false } ) => [
    { key: 'name', header: nameHeader, default: true, value: ( value, row ) => getParentName( row ) },
    { key: 'id', header: __wprm( 'Parent ID' ), column: 'parent_post_id', default: false, value: ( value, row ) => idOrEmpty( row.parent_post_id ) },
    ...( language ? [ { key: 'language', header: __wprm( 'Parent Language' ), column: 'parent_post_language', default: false, value: ( value, row ) => row.parent_post_language } ] : [] ),
];

// The parent post's name (on the server, only names the user may read), and the Parent ID
// column's sort, as it was.
export const getParentSortOptions = () => [
    { id: 'parent_post', label: __wprm( 'Parent name' ), kind: 'text' },
    { id: 'parent_post_id', label: __wprm( 'Parent ID' ), kind: 'number' },
];

/**
 * The filters the Parent Post column's header offers next to "in a post or not": part of the
 * parent post's name (parent_post_name), its ID (the Parent ID column's filter) and, for recipes
 * on a multilingual site, its language (the Parent Language column's filter). Each is a filter of
 * its own, so they combine with each other, the search and what views and links store.
 *
 * @param {Object} args { language }.
 * @return {Array} [ { id, label } ]
 */
export const getParentHeaderFilters = ( { language = false } = {} ) => [
    { id: 'parent_post_name', label: __wprm( 'Filter by name' ) },
    { id: 'parent_post_id', label: __wprm( 'Filter by ID' ) },
    ...( language ? [ { id: 'parent_post_language', label: __wprm( 'Filter by language' ) } ] : [] ),
];

/**
 * What the Parent Post column shows of a row, for its cell: what kind of parent it has, its name
 * and the details under it (ID, language), as plain values.
 *
 * @param {Object} row       Recipe or list.
 * @param {Object} languages wprm_admin_manage.multilingual.languages, or nothing.
 * @return {Object} { kind: post, hidden, missing or none, title, id, language }
 */
export const getParentParts = ( row, languages = null ) => {
    const parentPost = row ? row.parent_post : null;
    const id = idOrEmpty( row ? row.parent_post_id : '' );
    const language = languages && row ? getLanguageText( row.parent_post_language, languages ) : '';

    if ( ! parentPost ) {
        const kind = row && row.parent_post_hidden ? 'hidden' : ( id ? 'missing' : 'none' );
        return { kind, title: '', id, language: 'none' === kind ? '' : language };
    }
    const title = parentPost.post_title ? parentTitle( parentPost.post_title ) : `#${ parentPost.ID }`;
    return { kind: 'post', title, id, language };
};

/**
 * The words for a language of the multilingual plugin: "en - English".
 *
 * @param {string} code      Language code.
 * @param {Object} languages wprm_admin_manage.multilingual.languages.
 * @return {string} Words, '' for no or an unknown language.
 */
export const getLanguageText = ( code, languages ) => {
    if ( ! code || ! languages || ! Object.prototype.hasOwnProperty.call( languages, code ) ) {
        return '';
    }
    const language = languages[ code ];
    return `${ language.value } - ${ he.decode( `${ language.label }` ) }`;
};

/*
 * Image and pin image.
 */

/**
 * An image's size as the Image Size column showed it, with how it does in Google's previews.
 *
 * @param {Object} dimensions { width, height }.
 * @return {Object} { label, status: none, ok, warning or danger, tooltip }
 */
export const getImageSizeStatus = ( dimensions ) => {
    if ( ! dimensions || ! dimensions.width || ! dimensions.height ) {
        return { label: '', status: 'none', tooltip: '' };
    }

    const label = `${ dimensions.width }x${ dimensions.height }`;
    let status = 'ok';

    // Same rule as the SEO checker. Only the width matters, as landscape photos are fine for the square and 4:3 crops.
    if ( dimensions.width < 500 ) {
        status = 'danger';
    } else if ( dimensions.width < 1200 ) {
        status = 'warning';
    }

    const tooltip = 'ok' === status ? '' : __wprm( 'Google recommends images that are at least 1200px wide for large previews in Search and Discover.' );

    return { label, status, tooltip };
};

/**
 * The fields the Image column writes in the CSV export: the image's address, as it always did,
 * and its size, as the Image Size column wrote it.
 *
 * @return {Array} [ { key, header, column, default, value } ]
 */
export const getImageExportFields = () => [
    { key: 'image', header: __wprm( 'Image' ), default: true, value: ( value, row ) => row.image_url },
    { key: 'size', header: __wprm( 'Image Size' ), column: 'image_size', default: false, value: ( value, row ) => getImageSizeStatus( row.image_dimensions ).label || '' },
];

/**
 * The fields the Pin Image column writes in the CSV export: the image's address, and the Repin
 * ID, as those columns wrote them.
 *
 * @return {Array} [ { key, header, column, default, value } ]
 */
export const getPinImageExportFields = () => [
    { key: 'image', header: __wprm( 'Pin Image' ), default: true, value: ( value, row ) => row.pin_image_url },
    { key: 'repin', header: __wprm( 'Repin ID' ), column: 'pin_image_repin_id', default: false, value: ( value, row ) => row.pin_image_repin_id },
];

// The Repin ID column's sort: the Pin Image column itself never sorted.
export const getPinImageSortOptions = () => [
    { id: 'pin_image_repin_id', label: __wprm( 'Repin ID' ), kind: 'text' },
];

/*
 * Roundup list items.
 */

/**
 * A list's numbers of items: { total, internal, external }, 0 for a missing one.
 *
 * @param {Object} row List.
 * @return {Object}
 */
export const getItemCounts = ( row ) => ( {
    total: toCount( row ? row.nbr_items : 0 ),
    internal: toCount( row ? row.nbr_items_internal : 0 ),
    external: toCount( row ? row.nbr_items_external : 0 ),
    // Items whose recipe or post was deleted or is in the trash (WPRM_List_Missing_Items).
    missing: toCount( row ? row.missing_items : 0 ),
} );

/**
 * The fields the Items column writes in the CSV export, under the names those columns had,
 * zeroes too.
 *
 * @return {Array} [ { key, header, column, default, value } ]
 */
export const getItemsExportFields = () => [
    { key: 'total', header: __wprm( '# Items' ), default: true, value: ( value, row ) => `${ getItemCounts( row ).total }` },
    { key: 'internal', header: __wprm( '# Internal' ), column: 'nbr_items_internal', default: false, value: ( value, row ) => `${ getItemCounts( row ).internal }` },
    { key: 'external', header: __wprm( '# External' ), column: 'nbr_items_external', default: false, value: ( value, row ) => `${ getItemCounts( row ).external }` },
    { key: 'missing', header: __wprm( '# Missing' ), default: false, value: ( value, row ) => `${ getItemCounts( row ).missing }` },
];

/**
 * The filter on lists with an item whose recipe or post was deleted or is in the trash, as the
 * Items column's header offers it (the route's missing_items filter).
 *
 * @return {Object} { id, label, allLabel, options }
 */
export const getMissingItemsFilter = () => ( {
    id: 'missing_items',
    label: __wprm( 'Missing items' ),
    allLabel: __wprm( 'With or without missing items' ),
    options: [ { value: 'yes', label: __wprm( 'With missing items' ) } ],
} );

export const getItemsSortOptions = () => [
    { id: 'nbr_items', label: __wprm( 'Items' ), kind: 'number' },
    { id: 'nbr_items_internal', label: __wprm( 'Internal' ), kind: 'number' },
    { id: 'nbr_items_external', label: __wprm( 'External' ), kind: 'number' },
];

/**
 * Words for a list's items: the total ("5 items", "1 item", "No items"), and under it how many
 * are internal and external ("3 internal · 2 external"), only for a list that has items. The
 * sentence says both, for screen readers and the title: "5 items: 3 internal, 2 external".
 * When items point at a recipe or post that was deleted or is in the trash, `missing` says how
 * many ("2 missing") and the sentence says so too; '' when none is.
 *
 * @param {Object} row List.
 * @return {Object} { total, parts, missing, sentence }
 */
export const getItemsText = ( row ) => {
    const { total, internal, external, missing } = getItemCounts( row );
    let totalText = __wprm( 'No items' );
    if ( 1 === total ) {
        totalText = __wprm( '1 item' );
    } else if ( 1 < total ) {
        totalText = formatText( __wprm( '%count% items' ), { count: total } );
    }
    const parts = 0 < total ? formatText( __wprm( '%internal% internal · %external% external' ), { internal, external } ) : '';
    let sentence = 0 < total ? formatText( __wprm( '%items%: %internal% internal, %external% external' ), { items: totalText, internal, external } ) : totalText;
    let missingText = '';
    if ( 0 < missing ) {
        missingText = formatText( __wprm( '%count% missing' ), { count: missing } );
        const missingSentence = 1 === missing
            ? __wprm( '1 item points at a recipe or post that was deleted or is in the trash.' )
            : formatText( __wprm( '%count% items point at a recipe or post that was deleted or is in the trash.' ), { count: missing } );
        sentence = `${ sentence }. ${ missingSentence }`;
    }
    return {
        total: totalText,
        parts,
        missing: missingText,
        sentence,
    };
};

/*
 * Recipe Fields: recipes that use a term.
 */

/**
 * The recipes that use a term: every one that isn't trashed (total_count) and the published
 * ones (count, WordPress's own count of the term).
 *
 * @param {Object} row Term.
 * @return {Object} { total, published }
 */
export const getTermCounts = ( row ) => ( {
    total: toCount( row ? row.total_count : 0 ),
    published: toCount( row ? row.count : 0 ),
} );

/**
 * What the Recipes column shows: "12" when every recipe is published, otherwise
 * "12 total · 9 published", with a title that says what the numbers count.
 *
 * @param {Object} row Term.
 * @return {Object} { total, published, same, totalText, publishedText, text, title }
 */
export const getTermCountText = ( row ) => {
    const { total, published } = getTermCounts( row );
    const same = total === published;
    const totalText = formatText( __wprm( '%count% total' ), { count: total } );
    const publishedText = formatText( __wprm( '%count% published' ), { count: published } );
    const text = same ? `${ total }` : `${ totalText } · ${ publishedText }`;
    const title = formatText( __wprm( 'Recipes not in the trash: %total%. Published: %published%.' ), { total, published } );
    return { total, published, same, totalText, publishedText, text, title };
};

/**
 * The fields the Recipes column writes in the CSV export: the total and the published recipes,
 * under the names those columns had.
 *
 * @return {Array} [ { key, header, column, default, value } ]
 */
export const getTermCountExportFields = () => [
    { key: 'total', header: __wprm( 'Total' ), default: true, value: ( value, row ) => `${ getTermCounts( row ).total }` },
    { key: 'published', header: __wprm( 'Published' ), column: 'count', default: false, value: ( value, row ) => `${ getTermCounts( row ).published }` },
];

export const getTermCountSortOptions = () => [
    { id: 'total_count', label: __wprm( 'Total' ), kind: 'number' },
    { id: 'count', label: __wprm( 'Published' ), kind: 'number' },
];

/*
 * Equipment: affiliate HTML.
 */

/**
 * The fields the Affiliate HTML column writes in the CSV export: the HTML as it is stored, and
 * the text of its preview, as those columns wrote them.
 *
 * @return {Array} [ { key, header, column, default, value } ]
 */
export const getAffiliateHtmlExportFields = () => [
    { key: 'html', header: __wprm( 'Affiliate HTML' ), default: true, value: ( value, row ) => row.affiliate_html },
    { key: 'preview', header: __wprm( 'Affiliate HTML Preview' ), column: 'affiliate_html_preview', default: false, value: ( value, row ) => htmlToText( row.affiliate_html ) },
];
