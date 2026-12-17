// Pure helpers for the plural modal, kept free of imports so they can be tested in isolation.

export const ROWS_PER_PAGE = 50;
export const RECIPES_PER_BATCH = 10;

// Recipe results that can be tried again.
export const RETRY_STATUSES = [ 'locked', 'failed', 'not_processed' ];

export const emptyCounts = () => ({
    change: 0,
    already_correct: 0,
    unclear_amount: 0,
    custom_text: 0,
    has_unit: 0,
});

export const emptyPreview = () => ({
    plural: '',
    totalRecipes: 0,
    scannedRecipes: 0,
    changes: [],
    skipped: [],
    counts: emptyCounts(),
});

export const getChangeKey = ( change ) => [ change.recipe_id, change.group, change.index, change.location, null === change.system || undefined === change.system ? '' : change.system ].join( '|' );

// Add one page of preview results.
export const mergePreviewPage = ( preview, page ) => {
    const counts = { ...preview.counts };
    Object.keys( page.counts || {} ).forEach( ( outcome ) => {
        counts[ outcome ] = ( counts[ outcome ] || 0 ) + parseInt( page.counts[ outcome ] || 0 );
    } );

    // Only count the recipes the server reports as checked, so a scan that stops early never looks complete.
    const totalRecipes = parseInt( page.total_recipes || 0 );
    const scannedRecipes = preview.scannedRecipes + parseInt( page.checked_recipes || 0 );

    return {
        plural: undefined !== page.plural ? page.plural : preview.plural,
        totalRecipes,
        scannedRecipes,
        changes: preview.changes.concat( ( page.changes || [] ).map( ( change ) => ( { ...change, key: getChangeKey( change ) } ) ) ),
        skipped: preview.skipped.concat( ( page.skipped || [] ).map( ( skipped ) => ( { ...skipped, key: getChangeKey( skipped ) } ) ) ),
        counts,
    };
};

export const countRecipes = ( items ) => new Set( items.map( ( item ) => item.recipe_id ) ).size;

// Split changes in batches that each hold all changes of at most a few recipes.
export const getBatches = ( changes, recipesPerBatch = RECIPES_PER_BATCH ) => {
    const perRecipe = new Map();
    changes.forEach( ( change ) => {
        if ( ! perRecipe.has( change.recipe_id ) ) {
            perRecipe.set( change.recipe_id, [] );
        }
        perRecipe.get( change.recipe_id ).push( change );
    } );

    const batches = [];
    let batch = [];
    let recipesInBatch = 0;

    perRecipe.forEach( ( recipeChanges ) => {
        if ( recipesInBatch >= recipesPerBatch ) {
            batches.push( batch );
            batch = [];
            recipesInBatch = 0;
        }
        batch = batch.concat( recipeChanges );
        recipesInBatch++;
    } );

    if ( batch.length ) {
        batches.push( batch );
    }

    return batches;
};

// Results for every recipe of a batch that could not be processed at all.
export const getBatchFailure = ( batch, status = 'failed' ) => {
    const recipeIds = Array.from( new Set( batch.map( ( change ) => change.recipe_id ) ) );
    return recipeIds.map( ( recipeId ) => ( {
        recipe_id: recipeId,
        status,
        updated: [],
        skipped: [],
    } ) );
};

// Combine results, where a later result for the same recipe replaces an earlier one.
export const mergeResults = ( results, newResults ) => {
    const merged = new Map();
    results.concat( newResults ).forEach( ( result ) => {
        merged.set( result.recipe_id, result );
    } );
    return Array.from( merged.values() );
};

export const summarizeResults = ( results ) => {
    const summary = {
        updatedRecipes: 0,
        updatedChanges: 0,
        skippedChanges: 0,
        skippedReasons: {},
        statuses: {},
        retryRecipeIds: [],
    };

    results.forEach( ( result ) => {
        summary.statuses[ result.status ] = ( summary.statuses[ result.status ] || 0 ) + 1;

        if ( 'updated' === result.status ) {
            summary.updatedRecipes++;
        }
        summary.updatedChanges += ( result.updated || [] ).length;

        ( result.skipped || [] ).forEach( ( skipped ) => {
            summary.skippedChanges++;
            summary.skippedReasons[ skipped.reason ] = ( summary.skippedReasons[ skipped.reason ] || 0 ) + 1;
        } );

        if ( RETRY_STATUSES.includes( result.status ) ) {
            summary.retryRecipeIds.push( result.recipe_id );
        }
    } );

    return summary;
};

export const getRetryChanges = ( changes, results ) => {
    const retryRecipeIds = summarizeResults( results ).retryRecipeIds;
    return changes.filter( ( change ) => retryRecipeIds.includes( change.recipe_id ) );
};

export const paginate = ( items, page, perPage = ROWS_PER_PAGE ) => {
    const pages = Math.max( 1, Math.ceil( items.length / perPage ) );
    const current = Math.min( Math.max( 0, page ), pages - 1 );

    return {
        page: current,
        pages,
        rows: items.slice( current * perPage, ( current + 1 ) * perPage ),
    };
};

// Fill in %name% placeholders.
export const formatText = ( text, values ) => text.replace( /%([a-z_]+)%/g, ( match, name ) => Object.prototype.hasOwnProperty.call( values, name ) ? values[ name ] : match );
