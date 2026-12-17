import { __wprm } from 'Shared/Translations';

/**
 * What else a change affects, where we know it for sure (section 3.8, Review). Only facts
 * about how the plugin works, never guesses about a site.
 *
 * @param {string} id     Setting id.
 * @param {*}      before Saved value.
 * @param {*}      after  New value.
 * @param {Object} values Values after the change.
 * @return {Array} Sentences.
 */
export const alsoChanges = ( id, before, after, values ) => {
    const lines = [];
    if ( 'print_access' === id && 'disabled' === after && 'disabled' !== before ) {
        if ( values.pdf_download_enabled ) {
            lines.push( __wprm( 'PDF Download stops working. Its settings are kept.' ) );
        }
        if ( values.recipe_collections_print_recipes ) {
            lines.push( __wprm( 'Recipe Collections: the print buttons are hidden.' ) );
        }
        lines.push( __wprm( 'Print buttons in recipe cards lead nowhere until printing is on again.' ) );
    }
    if ( 'recipe_template_mode' === id && before !== after ) {
        lines.push( __wprm( 'Every recipe card on your site switches to the other kind of template.' ) );
    }
    if ( [ 'post_type_structure', 'post_type_slug', 'post_type_has_archive' ].includes( id ) && before !== after ) {
        lines.push( __wprm( 'The addresses of recipe pages change. Old addresses stop working.' ) );
    }
    if ( 'features_comment_ratings' === id && ! after && before ) {
        lines.push( __wprm( 'The stars disappear from the comment form. Ratings already given are kept.' ) );
    }
    if ( 'unit_conversion_enabled' === id && ! after && before ) {
        lines.push( __wprm( 'The unit switcher disappears from recipe cards. Converted amounts are kept.' ) );
    }
    return lines;
};

/**
 * The next steps after a save, most important first (the lower half of the impact mockup). The
 * saved notice shows one at a time: the first, and after the permalinks are refreshed the next.
 *
 * - permalinks: a setting that changes the rewrite rules (the list comes from the server,
 *   WPRM_Settings_Follow_Up::get_rewrite_ids()); a button refreshes them in place.
 * - template mode: open the Template Editor.
 * - YouTube key: refresh the videos' metadata (Tools).
 * - parent posts: find them again (Tools).
 *
 * @param {Array}  ids        Saved setting ids.
 * @param {Object} urls       Admin URLs.
 * @param {Array}  rewriteIds Settings that change the rewrite rules.
 * @param {Object} values     Saved values now.
 * @return {Array} [ { id, text, label, url } ]
 */
export const nextSteps = ( ids, urls, rewriteIds = [], values = {} ) => {
    const steps = [];
    if ( ids.some( ( id ) => rewriteIds.includes( id ) ) ) {
        steps.push( {
            id: 'permalinks',
            text: __wprm( 'The new addresses work after a permalink refresh.' ),
            label: __wprm( 'Refresh permalinks now' ),
            url: urls.permalinks,
        } );
    }
    if ( ids.includes( 'recipe_template_mode' ) && urls.template_editor ) {
        steps.push( {
            id: 'template_editor',
            text: __wprm( 'Check how your recipes look with the other kind of template.' ),
            label: __wprm( 'Open the Template Editor' ),
            url: urls.template_editor,
        } );
    }
    // A key that was added or replaced, not removed.
    if ( ids.includes( 'metadata_youtube_api_key' ) && values.metadata_youtube_api_key && urls.refresh_video_metadata ) {
        steps.push( {
            id: 'video_metadata',
            text: __wprm( 'Videos in your recipes get their details from YouTube when you refresh their metadata.' ),
            label: __wprm( 'Refresh video metadata' ),
            url: urls.refresh_video_metadata,
        } );
    }
    if ( ids.some( ( id ) => [ 'parent_post_autolock', 'post_type_structure' ].includes( id ) ) && urls.find_parents ) {
        steps.push( {
            id: 'find_parents',
            text: __wprm( 'To check which post each recipe belongs to now, find the parent posts again.' ),
            label: __wprm( 'Find parent posts' ),
            url: urls.find_parents,
        } );
    }
    return steps;
};
