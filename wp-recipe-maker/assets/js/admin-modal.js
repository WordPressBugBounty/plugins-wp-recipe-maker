import { createRoot } from 'react-dom/client';
import React from 'react';

import App from './admin-modal/App';
// The accent colour, also where the editor opens without the admin styles (Elementor, the front end).
import '../css/admin/shared/accent.scss';
import { getFrameConfig, startFrame } from './admin-modal/frame';

let appContainer = document.getElementById( 'wprm-admin-modal' );

if (appContainer) {
	// The editor's own page opens its recipe as soon as the modal is there.
	const frameConfig = getFrameConfig();
	let frame = false;

	const root = createRoot(appContainer);
	root.render(
    	<App
			ref={(app) => {
				if ( ! app ) {
					return;
				}

				window.WPRM_Modal = app;
				// Expose secondary modal methods
				window.WPRM_Modal.openSecondary = app.openSecondary;
				window.WPRM_Modal.closeSecondary = app.closeSecondary;
				window.WPRM_Modal.close = app.close;
				window.WPRM_Modal.closeIfAllowed = app.closeIfAllowed;

				if ( frameConfig && ! frame ) {
					frame = startFrame( app, frameConfig );
				}
			}}
			onClosed={ () => {
				if ( frame ) {
					frame.closed();
				}
			} }
		/>
	);
}
