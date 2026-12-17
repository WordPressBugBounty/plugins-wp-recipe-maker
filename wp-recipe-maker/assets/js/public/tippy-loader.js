// The split bundle loads Tippy on demand: for the tooltips on the page (tooltip-split.js) and for Premium, through
// window.WPRMRuntime.v1.frontend.loadTippy() (runtime/frontend-split.js).
let feature = null;
let promise = null;

/**
 * The loaded Tippy chunk, if it already arrived.
 *
 * @return {Object|null} Module with tippy, inlinePositioning and addTooltips.
 */
export const getTippyFeature = () => feature;

/**
 * Load the Tippy chunk once. A failed load can be tried again.
 *
 * @return {Promise<Object>} Module with tippy, inlinePositioning and addTooltips.
 */
export const loadTippyFeature = () => {
	if ( ! promise ) {
		promise = import( /* webpackChunkName: "public-feature-tippy" */ './tippy-feature' ).then( ( module ) => {
			feature = module;
			return module;
		} ).catch( ( error ) => {
			promise = null;
			throw error;
		} );
	}

	return promise;
};
