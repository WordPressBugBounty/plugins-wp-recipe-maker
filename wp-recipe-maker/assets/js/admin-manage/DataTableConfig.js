import { __wprm } from 'Shared/Translations';
import Api from 'Shared/Api';
import ApiWrapper from 'Shared/ApiWrapper';
import { createTerm, tell } from './dialogs';

import ColumnsCustomTaxonomies from './custom-taxonomies/Columns';
import ColumnsLists from './lists/Columns';
import ColumnsRatings from './ratings/Columns';
import { openArchiveCheck } from './recipes/archiveChecks';
import ColumnsRecipe from './recipes/Columns';
import ColumnsRevision from './revisions/Columns';
import ColumnsTaxonomies from './taxonomies/Columns';
import { LEGACY_AMAZON_FOLD, getEquipmentViews, getLinkOpening, usesAmazonProducts } from './taxonomies/equipmentAmazon';
import { AFFILIATE_HTML_FOLD, LIST_FOLDS, RECIPE_FOLDS, TERM_COUNT_FOLD } from './table/combinedColumns';
import ColumnsTrash from './trash/Columns';
import ColumnsUnits from './units/Columns';
import ColumnsGlossary from './glossary/Columns';
import ColumnsIdeas from './ideas/Columns';
import ColumnsAnalytics from './analytics/Columns';
import ColumnsChangelog from './changelog/Columns';
import { openSeoTargetFromUrl } from './recipes/SeoTarget';
import { RECIPE_GROUPS_ORDER } from './recipes/Columns';
import { getRecipeRowActions, getRecipeViews, renderRecipePrimary } from './recipes/manage';
import QuickPeek from './recipes/QuickPeek';

// The view of a table that shows everything, first in its row of views.
const allView = ( plural ) => ( { id: 'all', name: `${ __wprm( 'All' ) } ${ plural.toLowerCase() }` } );

// Terms no recipe uses: what a table of terms is cleaned up from.
const notUsedView = ( column ) => ( { id: 'not-used', name: __wprm( 'Not used' ), filters: [ { id: column, value: 'unused' } ] } );

let datatables = {
    'recipe': {
        parent: __wprm( 'Recipes' ),
        title: __wprm( 'Overview' ),
        id: 'recipe',
        route: 'recipe',
        label: {
            singular: __wprm( 'Recipe' ),
            plural: __wprm( 'Recipes' ),
        },
        bulkEdit: {
            route: 'recipe',
            type: 'recipe',
        },
        createButton: ( datatable, revisionCopy = null ) => {
            // Track if this is a new recipe creation and store the recipe ID and name
            // When creating from Manage page, no recipeId is passed, so recipe starts without ID
            let isNewRecipeCreation = true;
            let savedRecipeId = null;
            let savedRecipeName = null;
            
            WPRM_Modal.open( 'recipe', {
                revisionCopy,
                isNewRecipe: true, // Flag to indicate this is a new recipe creation
                saveCallback: (savedRecipe) => {
                    if ( ! datatable.unmounted ) { datatable.refreshData(); }
                    
                    // Store the recipe ID and name if it was newly created
                    if (isNewRecipeCreation && savedRecipe && savedRecipe.id) {
                        savedRecipeId = savedRecipe.id;
                        savedRecipeName = savedRecipe.name || '';
                    }
                    
                    // After first save, mark as no longer a new creation
                    isNewRecipeCreation = false;
                },
                closeCallback: () => {
                    // Only show modal when recipe modal actually closes
                    // Check if recipe was newly created and post_type_structure is not 'public'
                    const postTypeStructure = wprm_admin.settings && wprm_admin.settings.post_type_structure ? wprm_admin.settings.post_type_structure : 'private';
                    
                    if (savedRecipeId && 'public' !== postTypeStructure) {
                        // Open modal immediately to avoid background flash
                        WPRM_Modal.open( 'add-recipe-to-post', {
                            recipeId: savedRecipeId,
                            recipeName: savedRecipeName,
                        } );
                    }
                },
            } );
        },
        // Open a recipe from the URL, like ?action=edit&recipe_id=123&group=times.
        urlAction: async ( datatable, urlParams ) => {
            if ( 'new_from_revision' === urlParams.get( 'action' ) ) {
                const id = Number( urlParams.get( 'recipe_id' ) );
                const revision = Number( urlParams.get( 'revision_id' ) );
                if ( ! wprm_admin_modal.can_create_recipes || ! wprm_admin_modal.can_view_revisions ) {
                    return tell( __wprm( 'You do not have permission to create a recipe from this revision.' ) );
                }
                if ( ! Number.isSafeInteger( id ) || id <= 0 || ! Number.isSafeInteger( revision ) || revision <= 0 ) {
                    return tell( __wprm( 'This revision is no longer available.' ) );
                }
                const query = new URLSearchParams( { id, revision } );
                const controller = new AbortController();
                datatable.urlActionController = controller;
                datatable.setState( { busyMessage: __wprm( 'Loading revisions…' ), retryUrlAction: null } );
                const data = await ApiWrapper.call( wprm_admin.endpoints.modal + '/recipe-revisions?' + query, 'GET', false, {
                    silent: true, signal: controller.signal,
                } );
                if ( datatable.unmounted || controller.signal.aborted ) { return; }
                datatable.urlActionController = null;
                // Another editor may have opened during a slow request. Let the user resume
                // from the table instead of interrupting it with a copy or an error dialog.
                const interrupted = WPRM_Modal.openingsNow().some( Boolean );
                datatable.setState( { busyMessage: '', retryUrlAction: interrupted ? urlParams : null } );
                if ( interrupted ) { return; }
                if ( ! data || ! Array.isArray( data.rows ) ) {
                    return tell( __wprm( 'Could not load revisions.' ) );
                }
                // A deleted revision returns the latest page. Never substitute another save.
                const row = data.rows.find( item => item.id === revision );
                if ( ! row || ! row.fields ) {
                    return tell( __wprm( 'This revision is no longer available.' ) );
                }
                return datatables.recipe.createButton( datatable, row.fields );
            }
            openSeoTargetFromUrl( urlParams, () => datatable.refreshData() );
        },
        // The Manage page (docs/plans/archive/20.0.0-manage-page.md).
        primaryColumn: 'name',
        // Newest first, on a column that is shown (the old table sorted on the ID).
        defaultSort: [ { id: 'date', desc: true } ],
        defaultColumns: [ 'name', 'seo', 'parent_post', 'rating', 'date' ],
        // The five default columns fit at 1100 px with the admin menu expanded; spare width goes to the name.
        // Default widths for typical content at 1440 px (feedback round); narrower windows
        // shrink the columns the user didn't size, so 1100 px still fits without scrolling.
        defaultWidths: { name: 350, seo: 270, parent_post: 280, rating: 100, date: 110 },
        // The name sits next to its thumbnail, a status badge and the "⋯": when columns shrink
        // to fit, it keeps this much, and the table scrolls when the others can't make up for it.
        nameMinWidth: 280,
        // So the other default columns can make up for it at 1100 px (Checks and Parent Post
        // go down to about half their width there; the name keeps 280).
        shrinkShare: 0.5,
        views: getRecipeViews(),
        linkOpening: openArchiveCheck,
        search: 'server',
        searchPlaceholder: __wprm( 'Search by name, ID, ingredient or post...' ),
        countSets: true,
        oftenFiltered: [ 'seo', 'status', 'tag_course', 'parent_post', 'image', 'rating' ],
        oftenAdded: [ 'image', 'tag_course', 'tag_cuisine', 'total_time', 'nutrition_calories', 'status' ],
        groupsOrder: RECIPE_GROUPS_ORDER(),
        rowActions: getRecipeRowActions,
        renderPrimary: renderRecipePrimary,
        // "Quick look": a recipe as a read-only panel next to the list.
        peek: QuickPeek,
        columns: ColumnsRecipe,
        // Columns that show in another one now (table/combinedColumns.js): a layout or view
        // stored with Number of ratings, Parent ID, Parent Language, Image Size or Repin ID shows
        // them in Rating, Parent Post, Image and Pin Image; its CSV file stays the same.
        foldColumns: RECIPE_FOLDS,
    }
}

if ( wprm_admin_manage.revisions ) {
    datatables.revision = {
        parent: __wprm( 'Recipes' ),
        id: 'revision',
        route: 'revision',
        label: {
            singular: __wprm( 'Revision' ),
            plural: __wprm( 'Revisions' ),
        },
        bulkEdit: {
            route: 'revision',
            type: 'revision',
        },
        createButton: false,
        // The route looks up the recipes by name, also the name a recipe has now (WPRM_Manage_Recipe_Search).
        search: 'server',
        searchPlaceholder: __wprm( 'Search by recipe name or ID...' ),
        selectedColumns: false,
        // The size of a revision's data is there to add, for who looks for what bloats a site.
        defaultHidden: [ 'recipe_data' ],
        defaultWidths: { name: 280, recipe_id: 110, id: 140, date: 160, recipe_data: 160 },
        columns: ColumnsRevision,
    };
}

datatables.idea = {
    parent: __wprm( 'Recipes' ),
    title: __wprm( 'Ideas' ),
    id: 'idea',
    route: 'idea',
    label: {
        singular: __wprm( 'Idea' ),
        plural: __wprm( 'Ideas' ),
    },
    bulkEdit: {
        route: 'idea',
        type: 'idea',
    },
    createButton: (datatable) => {
        WPRM_Modal.open( 'idea', {
            saveCallback: () => datatable.refreshData(),
        } );
    },
    defaultSort: [{
        id: 'last_updated',
        desc: true,
    }],
    selectedColumns: ['name','type','summary','status','last_updated'],
    views: [
        allView( __wprm( 'Ideas' ) ),
        { id: 'not-started', name: __wprm( 'Not started' ), filters: [ { id: 'status', value: 'not-started' } ] },
        { id: 'in-progress', name: __wprm( 'In progress' ), filters: [ { id: 'status', value: 'in-progress' } ] },
        { id: 'published', name: __wprm( 'Published' ), filters: [ { id: 'status', value: 'published' } ] },
        { id: 'ai', name: __wprm( 'AI suggestions' ), filters: [ { id: 'source', value: 'ai' } ] },
    ],
    countSets: true,
    defaultWidths: { name: 320, type: 100, summary: 300, status: 140, last_updated: 160 },
    columns: ColumnsIdeas,
};

datatables.trash = {
    parent: __wprm( 'Recipes' ),
    title: `${__wprm( 'Trash' )} (${wprm_admin_manage.trash})`,
    id: 'trash',
    route: 'trash',
    label: {
        singular: __wprm( 'Recipe' ),
        plural: __wprm( 'Recipes' ),
    },
    bulkEdit: {
        route: 'trash',
        type: 'trash',
    },
    createButton: false,
    selectedColumns: false,
    allViewName: __wprm( 'All trashed recipes' ),
    defaultWidths: { name: 290, id: 90, date: 110 },
    columns: ColumnsTrash,
};
    
datatables.ingredient = {
    parent: __wprm( 'Recipe Fields' ),
    id: 'ingredient',
    route: 'taxonomy',
    label: {
        singular: __wprm( 'Ingredient' ),
        plural: __wprm( 'Ingredients' ),
    },
    bulkEdit: {
        route: 'taxonomy',
        type: 'ingredient',
    },
    createButton: (datatable) => createTerm( { type: 'ingredient', datatable } ),
    selectedColumns: false,
    // Terms by name, A to Z.
    defaultSort: [ { id: 'name', desc: false } ],
    // A term is named and merged by its name: its ID is there to add.
    defaultHidden: [ 'id' ],
    defaultWidths: { name: 230, id: 80, total_count: 180, link: 220, link_nofollow: 180 },
    // "No link" is only there with the links of Premium.
    views: [
        allView( __wprm( 'Ingredients' ) ),
        notUsedView( 'total_count' ),
        { id: 'no-link', name: __wprm( 'No link' ), filters: [ { id: 'link', value: 'is:empty' } ] },
    ],
    countSets: true,
    columns: ColumnsTaxonomies,
    // Published shows in the Recipes column (Total) now (table/combinedColumns.js).
    foldColumns: [ TERM_COUNT_FOLD ],
    // "Merge..." for ticked rows.
    mergeTerms: true,
};

datatables.ingredientUnit = {
    parent: __wprm( 'Recipe Fields' ),
    id: 'ingredient_unit',
    route: 'taxonomy',
    label: {
        singular: __wprm( 'Ingredient Unit' ),
        plural: __wprm( 'Ingredient Units' ),
    },
    bulkEdit: {
        route: 'taxonomy',
        type: 'ingredient_unit',
    },
    createButton: (datatable) => createTerm( { type: 'ingredient_unit', datatable } ),
    selectedColumns: false,
    // Terms by name, A to Z.
    defaultSort: [ { id: 'name', desc: false } ],
    // A term is named and merged by its name: its ID is there to add.
    defaultHidden: [ 'id' ],
    defaultWidths: { name: 200, id: 80, plural: 110, connector: 120, count: 100 },
    views: [
        allView( __wprm( 'Ingredient Units' ) ),
        notUsedView( 'count' ),
        { id: 'no-plural', name: __wprm( 'No plural' ), filters: [ { id: 'plural', value: 'is:empty' } ] },
    ],
    countSets: true,
    columns: ColumnsUnits,
    // "Merge..." for ticked rows.
    mergeTerms: true,
};

datatables.equipment = {
    parent: __wprm( 'Recipe Fields' ),
    id: 'equipment',
    route: 'taxonomy',
    label: {
        singular: __wprm( 'Equipment' ),
        plural: __wprm( 'Equipment' ),
    },
    bulkEdit: {
        route: 'taxonomy',
        type: 'equipment',
    },
    createButton: (datatable) => createTerm( { type: 'equipment', datatable } ),
    selectedColumns: false,
    // Terms by name, A to Z.
    defaultSort: [ { id: 'name', desc: false } ],
    // A term is named and merged by its name: its ID is there to add.
    defaultHidden: [ 'id' ],
    defaultWidths: { name: 290, id: 80, total_count: 180, link: 260, link_nofollow: 180, effective_link: 320, amazon_product: 380, affiliate_html: 360 },
    // "No link" is only there with the links of Premium.
    views: [
        allView( __wprm( 'Equipment' ) ),
        notUsedView( 'total_count' ),
        { id: 'no-link', name: __wprm( 'No link' ), filters: [ { id: 'link', value: 'is:empty' } ] },
    ],
    countSets: true,
    columns: ColumnsTaxonomies,
    // "Merge..." for ticked rows.
    mergeTerms: true,
    // A layout or view stored with the older Amazon columns shows them as the one Amazon Product
    // column, while the table has it (Premium's equipment window); its CSV file stays the same.
    // So does one stored with Published (in Recipes) or Affiliate HTML Preview (in Affiliate
    // HTML, table/combinedColumns.js). Each fold works on its own.
    foldColumns: [ LEGACY_AMAZON_FOLD, TERM_COUNT_FOLD, AFFILIATE_HTML_FOLD ],
};

// With Amazon products: the equipment, the recipes that use it and the link they use ("Link in
// Recipes": Easy Affiliate Links, the Amazon product or the equipment's own link), the "Amazon
// products" view, and older links to the Amazon columns opening that view
// (taxonomies/equipmentAmazon.js). Without, the columns Free or Premium always showed first.
if ( usesAmazonProducts( window.wprm_admin ) ) {
    datatables.equipment = {
        ...datatables.equipment,
        defaultColumns: [ 'name', 'total_count', 'effective_link' ],
        views: [ ...getEquipmentViews( true ), ...datatables.equipment.views.filter( ( view ) => 'all' !== view.id ) ],
        linkOpening: getLinkOpening,
        // The product's availability, and the product by its name or ASIN.
        oftenFiltered: [ 'amazon_product', 'amazon_lookup' ],
    };
}

// Taxonomies.
Object.keys(wprm_admin_manage.taxonomies).map((taxonomy) => {
    const labels = wprm_admin_manage.taxonomies[ taxonomy ];
    const id = taxonomy.substr(5);

    if ( 'suitablefordiet' === id ) {
        datatables[ 'tag_' + id ] = {
            parent: __wprm( 'Recipe Fields' ),
            id,
            route: 'taxonomy',
            label: {
                singular: labels.singular_name,
                plural: labels.name,
            },
            bulkEdit: false,
            createButton: false,
            // A term is named and merged by its name: its ID is there to add.
            selectedColumns: ['name','label','count'],
            // Terms by name, A to Z.
            defaultSort: [ { id: 'name', desc: false } ],
            defaultWidths: { name: 220, id: 80, label: 220, count: 110, total_count: 180 },
            columns: ColumnsTaxonomies,
            // Its default Published column shows as the Recipes column, with the total
            // (table/combinedColumns.js); its CSV file stays the same.
            foldColumns: [ TERM_COUNT_FOLD ],
            // "Merge..." for ticked rows.
            mergeTerms: true,
        }
    } else {
        datatables[ 'tag_' + id ] = {
            parent: __wprm( 'Recipe Fields' ),
            id,
            route: 'taxonomy',
            label: {
                singular: labels.singular_name,
                plural: labels.name,
            },
            bulkEdit: {
                route: 'taxonomy',
                type: id,
            },
            createButton: (datatable) => createTerm( {
                type: id,
                datatable,
                // The recipe editor on this page offers the new term right away.
                onCreated: ( data ) => {
                    wprm_admin_modal.categories[ id ].terms.push({
                        term_id: data.id,
                        name: data.name,
                        count: 0,
                    });
                },
            } ),
            // A term is named and merged by its name: its ID is there to add.
            selectedColumns: ['name','count'],
            // Terms by name, A to Z.
            defaultSort: [ { id: 'name', desc: false } ],
            defaultWidths: { name: 220, id: 80, count: 110, total_count: 180 },
            views: [ allView( labels.name ), notUsedView( 'count' ) ],
            countSets: true,
            columns: ColumnsTaxonomies,
            // Its default Published column shows as the Recipes column, with the total
            // (table/combinedColumns.js); its CSV file stays the same.
            foldColumns: [ TERM_COUNT_FOLD ],
            // "Merge..." for ticked rows.
            mergeTerms: true,
        }
    }
});

datatables.taxonomies = {
    parent: __wprm( 'Your Custom Fields' ),
    id: 'taxonomies',
    route: 'taxonomies',
    // Rows are taxonomies, named by their key.
    rowKey: 'key',
    stringIds: true,
    label: {
        singular: __wprm( 'Recipe Taxonomy' ),
        plural: __wprm( 'Recipe Taxonomies' ),
    },
    bulkEdit: false,
    selectedColumns: false,
    defaultWidths: { name: 210, key: 160, singular_name: 140, order: 90, archive: 100, slug: 130 },
    columns: ColumnsCustomTaxonomies,
};

if ( wprm_admin.addons.premium ) {
    datatables.taxonomies.createButton = (datatable) => {
        WPRM_Modal.open( 'taxonomy', {
            saveCallback: () => datatable.refreshData(),
        } );
    };
}

datatables['custom-fields'] = {
    required: 'pro',
    parent: __wprm( 'Your Custom Fields' ),
    id: 'custom-fields',
    label: {
        singular: __wprm( 'Custom Field' ),
        plural: __wprm( 'Custom Fields' ),
    },
};

datatables.nutrition = {
    required: 'pro',
    parent: __wprm( 'Your Custom Fields' ),
    id: 'nutrition_ingredient',
    label: {
        singular: __wprm( 'Custom Nutrition Ingredient' ),
        plural: __wprm( 'Custom Nutrition' ),
    },
};

datatables.nutrients = {
    required: 'premium',
    parent: __wprm( 'Your Custom Fields' ),
    id: 'nutrition_ingredient',
    label: {
        singular: __wprm( 'Custom Nutrient' ),
        plural: __wprm( 'Custom Nutrients' ),
    },
};

datatables.rating = {
    parent: __wprm( 'Features' ),
    id: 'rating',
    route: 'rating',
    label: {
        singular: __wprm( 'Rating' ),
        plural: __wprm( 'Ratings' ),
    },
    bulkEdit: {
        route: 'rating',
        type: 'rating',
    },
    createButton: false,
    // The recipe names a rating (docs/plans/archive/20.0.0-manage-page.md, polish round).
    primaryColumn: 'recipe_id',
    // A rating only stores the ID of its recipe: the route looks the recipes up by name (WPRM_Manage_Recipe_Search).
    search: 'server',
    searchPlaceholder: __wprm( 'Search by recipe name or ID...' ),
    selectedColumns: ['recipe_id','rating','date','type','user_id'],
    views: [
        allView( __wprm( 'Ratings' ) ),
        // The rows with the "New" mark: what came in since this user last opened the table.
        { id: 'new', name: __wprm( 'New' ), filters: [ { id: 'is_new', value: 'yes' } ] },
        { id: 'pending', name: __wprm( 'Waiting for approval' ), filters: [ { id: 'approved', value: 'no' } ] },
        { id: 'with-comment', name: __wprm( 'With a comment' ), filters: [ { id: 'has_comment', value: 'yes' } ] },
        { id: 'low', name: __wprm( 'Low ratings' ), filters: [ { id: 'rating', value: 'low' } ] },
    ],
    countSets: true,
    defaultWidths: { recipe_id: 260, rating: 130, date: 110, type: 130, user_id: 150 },
    columns: ColumnsRatings,
}

datatables.lists = {
    parent: __wprm( 'Roundup Lists' ),
    id: 'lists',
    route: 'list',
    label: {
        singular: __wprm( 'Roundup List' ),
        plural: __wprm( 'Roundup Lists' ),
    },
    bulkEdit: false,
    createButton: (datatable) => {
        WPRM_Modal.open( 'list', {
            saveCallback: () => datatable.refreshData(),
        } );
    },
    // Items shows by default: it is where a list says an item's recipe or post is gone.
    selectedColumns: ['id','date','name','parent_post','nbr_items'],
    views: [
        allView( __wprm( 'Roundup Lists' ) ),
        { id: 'not-in-post', name: __wprm( 'Not in a post' ), filters: [ { id: 'parent_post', value: 'no' } ] },
        // Lists with an item whose recipe or post was deleted or is in the trash.
        { id: 'missing-items', name: __wprm( 'With missing items' ), filters: [ { id: 'missing_items', value: 'yes' } ] },
    ],
    countSets: true,
    defaultWidths: { name: 300, id: 90, date: 120, parent_post: 340, nbr_items: 170 },
    columns: ColumnsLists,
    // Parent ID shows in Parent Post, # Internal and # External in Items now
    // (table/combinedColumns.js); a stored layout's CSV file stays the same.
    foldColumns: LIST_FOLDS,
};

datatables.glossary = {
    parent: __wprm( 'Features' ),
    id: 'glossary_term',
    route: 'taxonomy',
    label: {
        singular: __wprm( 'Glossary Term' ),
        plural: __wprm( 'Glossary Terms' ),
    },
    bulkEdit: {
        route: 'taxonomy',
        type: 'glossary_term',
    },
    createButton: (datatable) => createTerm( { type: 'glossary_term', datatable } ),
    selectedColumns: false,
    // Terms by name, A to Z.
    defaultSort: [ { id: 'name', desc: false } ],
    // A term is named and merged by its name: its ID is there to add.
    defaultHidden: [ 'id' ],
    defaultWidths: { name: 210, id: 80, tooltip: 340 },
    columns: ColumnsGlossary,
}

datatables.collections = {
    required: 'elite',
    parent: __wprm( 'Features' ),
    id: 'collections',
    label: {
        singular: __wprm( 'Saved Collection' ),
        plural: __wprm( 'Saved Collections' ),
    },
};

datatables['user-collections'] = {
    required: 'elite',
    parent: __wprm( 'Features' ),
    id: 'user-collections',
    label: {
        singular: __wprm( 'User Collection' ),
        plural: __wprm( 'User Collections' ),
    },
};

datatables['recipe-submission'] = {
    required: 'elite',
    parent: __wprm( 'Features' ),
    title: __wprm( 'Recipe Submissions' ),
    id: 'recipe-submission',
    label: {
        singular: __wprm( 'Recipe Submission' ),
        plural: __wprm( 'Recipe Submissions' ),
    },
};

datatables.analytics = {
    parent: __wprm( 'Analytics' ),
    title: __wprm( 'Overview' ),
    id: 'analytics',
    route: 'analytics',
    // The retention notice opens the affected dates, independent of the last view or search.
    linkOpening: ( [ key, value ] ) => 'created_at' === key && /^range:\.\.\d{4}-\d{2}-\d{2}$/.test( value )
        ? { view: 'all', filters: [ { id: key, value } ] }
        : null,
    label: {
        singular: __wprm( 'Action' ),
        plural: __wprm( 'Actions' ),
    },
    bulkEdit: {
        route: 'analytics',
        type: 'analytics',
    },
    createButton: false,
    // An action only stores the ID of its recipe: the route looks the recipes up by name (WPRM_Manage_Recipe_Search).
    search: 'server',
    searchPlaceholder: __wprm( 'Search by recipe name or ID...' ),
    selectedColumns: ['created_at','type','recipe_id','post_id','user_id'],
    views: [
        allView( __wprm( 'Actions' ) ),
        { id: 'last-7-days', name: __wprm( 'Last 7 days' ), filters: [ { id: 'created_at', value: 'period:last_7_days' } ] },
        { id: 'last-30-days', name: __wprm( 'Last 30 days' ), filters: [ { id: 'created_at', value: 'period:last_30_days' } ] },
        // The action is matched as text: "rating" is a rating on its own and one with a comment.
        { id: 'prints', name: __wprm( 'Prints' ), filters: [ { id: 'type', value: 'print' } ] },
        { id: 'ratings', name: __wprm( 'Ratings' ), filters: [ { id: 'type', value: 'rating' } ] },
        // Every share button and the Pin button.
        { id: 'shares', name: __wprm( 'Shares' ), filters: [ { id: 'type', value: 'is:share' } ] },
    ],
    countSets: true,
    defaultWidths: { created_at: 220, type: 170, recipe_id: 260, post_id: 300, user_id: 140 },
    columns: ColumnsAnalytics,
};

datatables.changelog = {
    parent: __wprm( 'Changelog' ),
    title: __wprm( 'Overview' ),
    id: 'changelog',
    route: 'changelog',
    label: {
        singular: __wprm( 'Change' ),
        plural: __wprm( 'Changes' ),
    },
    createButton: false,
    selectedColumns: ['created_at','type','meta','object_id','user_id'],
    defaultWidths: { created_at: 200, type: 140, meta: 210, object_id: 270, user_id: 140 },
    columns: ColumnsChangelog,
};

export default datatables;
