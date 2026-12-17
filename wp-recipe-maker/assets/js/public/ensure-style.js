/**
 * Add a stylesheet from the dist folder to the page, once.
 *
 * Feature stylesheets are enqueued by PHP when the feature is on the page. This covers what PHP can't know about.
 * The link uses the id WordPress gives the enqueued stylesheet, so it is never added twice.
 *
 * @param {string} handle WordPress style handle, like wprm-public-video-facade.
 * @param {string} file   File in the dist folder, like public-video-facade.css.
 */
export const ensureStyle = ( handle, file ) => {
	const id = `${ handle }-css`;
	const config = window.wprm_public || {};
	if ( document.getElementById( id ) || ! config.assets_url ) {
		return;
	}

	const version = config.version && config.version.free ? config.version.free : '';
	const link = document.createElement( 'link' );
	link.id = id;
	link.rel = 'stylesheet';
	link.href = config.assets_url + file + ( version ? '?ver=' + encodeURIComponent( version ) : '' );
	document.head.appendChild( link );
};
