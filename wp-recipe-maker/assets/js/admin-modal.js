import { createRoot } from 'react-dom/client';
import React from 'react';

import App from './admin-modal/App';
import Notices from './admin-manage/Notices';
// The accent colour, also where the editor opens without the admin styles (Elementor, the front end).
import '../css/admin/shared/accent.scss';
import '../css/admin/shared/focus.scss';
import { getFrameConfig, startFrame } from './admin-modal/frame';

let appContainer = document.getElementById( 'wprm-admin-modal' );

// Tools has a PHP page, without the React page header used on Home and Manage.
const toolsNotices = document.getElementById( 'wprm-tools-notices' );
if ( toolsNotices ) {
    createRoot( toolsNotices ).render( <Notices location="wprm_tools" /> );
}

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
