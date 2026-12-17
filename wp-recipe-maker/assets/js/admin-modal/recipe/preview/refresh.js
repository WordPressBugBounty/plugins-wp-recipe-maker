// Pure helpers of the recipe preview's refreshes.

/**
 * How long automatic refresh waits after the last change. A site that takes long to render
 * waits longer, so it isn't asked to render all the time, instead of stopping altogether.
 *
 * @param {number} renderTime How long the last refresh took, in ms.
 * @return {number} Wait in ms.
 */
export const refreshDelay = ( renderTime = 0 ) => Math.min( 5000, Math.max( 800, Math.round( renderTime * 1.5 ) ) );

/**
 * The URL a refresh posts to: the stored preview's URL with this refresh's generation and mode.
 *
 * @param {string}  base       URL of an earlier refresh.
 * @param {number}  generation Generation of this refresh.
 * @param {string}  mode       'card' or 'page'.
 * @return {string} URL.
 */
export const previewUrl = ( base, generation, mode ) => {
    const url = new URL( base );
    url.searchParams.set( 'wprm-preview-generation', `${ generation }` );
    url.searchParams.set( 'card_only', 'card' === mode ? '1' : '0' );
    return url.href;
};
