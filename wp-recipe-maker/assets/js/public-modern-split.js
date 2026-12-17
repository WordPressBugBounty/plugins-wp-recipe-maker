import './public/public-path';

window.WPRecipeMaker = typeof window.WPRecipeMaker === 'undefined' ? {} : window.WPRecipeMaker;

import './public/manager';
import './public/print';
import './public/email-collection-loader';
import './public/recipe';
import './public/smooth-scroll';
import './public/temperature';
import './public/tooltip-split';

import { loadTippyFeature } from './public/tippy-loader';
import { createStandIn } from './public/stand-in';
import { analyticsClickSelector } from './public/analytics-selector';

const featurePromises = {};

const ready = ( fn ) => {
	if ( document.readyState !== 'loading' ) {
		fn();
	} else {
		document.addEventListener( 'DOMContentLoaded', fn );
	}
};

const hasElement = ( selector, root = document ) => {
	if ( ! root ) {
		return false;
	}

	if ( root !== document && root.matches && root.matches( selector ) ) {
		return true;
	}

	return !! ( root.querySelector && root.querySelector( selector ) );
};

const loadFeature = ( key, importer ) => {
	if ( ! featurePromises[ key ] ) {
		featurePromises[ key ] = importer().catch( ( error ) => {
			delete featurePromises[ key ];
			console.error( `WP Recipe Maker could not load the ${ key } feature.`, error );
		} );
	}

	return featurePromises[ key ];
};

const loaders = {
	analytics: () => loadFeature( 'analytics', () => import( /* webpackChunkName: "public-feature-analytics" */ './public/analytics' ) ),
	commentRating: () => loadFeature( 'commentRating', () => import( /* webpackChunkName: "public-feature-comment-rating" */ './public/comment-rating' ) ),
	cookpal: () => loadFeature( 'cookpal', () => import( /* webpackChunkName: "public-feature-cookpal" */ './public/cookpal' ) ),
	debug: () => loadFeature( 'debug', () => import( /* webpackChunkName: "public-feature-debug" */ './public/debug' ) ),
	dialog: () => loadFeature( 'dialog', () => import( /* webpackChunkName: "public-feature-dialog" */ './public/dialog' ) ),
	expandable: () => loadFeature( 'expandable', () => import( /* webpackChunkName: "public-feature-expandable" */ './public/expandable' ) ),
	grow: () => loadFeature( 'grow', () => import( /* webpackChunkName: "public-feature-grow" */ './public/grow' ) ),
	instacart: () => loadFeature( 'instacart', () => import( /* webpackChunkName: "public-feature-instacart" */ './public/instacart' ) ),
	jump: () => Promise.resolve(),
	jumpToSection: () => loadFeature( 'jumpToSection', () => import( /* webpackChunkName: "public-feature-jump-to-section" */ './public/jump-to-section' ) ),
	media: () => loadFeature( 'media', () => import( /* webpackChunkName: "public-feature-media-toggle" */ './public/media-toggle' ) ),
	modal: () => loadFeature( 'modal', () => import( /* webpackChunkName: "public-feature-modal" */ './public/modal' ) ),
	myShoppingHelp: () => loadFeature( 'myShoppingHelp', () => import( /* webpackChunkName: "public-feature-my-shopping-help" */ './public/my-shopping-help' ) ),
	pinterest: () => loadFeature( 'pinterest', () => import( /* webpackChunkName: "public-feature-pinterest" */ './public/pinterest' ) ),
	print: () => Promise.resolve(),
	slickstream: () => loadFeature( 'slickstream', () => import( /* webpackChunkName: "public-feature-slickstream" */ './public/slickstream' ) ),
	tooltip: () => loadFeature( 'tooltip', loadTippyFeature ),
	video: () => loadFeature( 'video', () => import( /* webpackChunkName: "public-feature-video" */ './public/video' ) ),
};

// Features other code calls directly get a stand-in until their chunk replaced it, so a call never fails: it waits
// for the chunk and goes to the real object then.

// Analytics: only loaded when tracking is on. Without it, the actions other features register go nowhere.
const publicSettings = window.wprm_public && window.wprm_public.settings ? window.wprm_public.settings : {};
const analyticsEnabled = !! ( publicSettings.analytics_enabled || publicSettings.google_analytics_enabled );
if ( analyticsEnabled ) {
	const analyticsStandIn = createStandIn( 'analytics', loaders.analytics, [ 'checkClick', 'registerAction', 'registerActionOnce', 'registerActionLocal', 'registerActionGoogleAnalytics' ] );
	if ( analyticsStandIn.isStandIn ) {
		const onEarlyAnalyticsClick = ( e ) => {
			if ( ! window.WPRecipeMaker.analytics || ! window.WPRecipeMaker.analytics.isStandIn ) {
				document.removeEventListener( 'click', onEarlyAnalyticsClick, false );
				return;
			}
			const target = e.target && e.target.closest ? e.target.closest( analyticsClickSelector ) : false;
			if ( target ) {
				e._wprmAnalyticsQueued = true;
				analyticsStandIn.checkClick( target, e );
			}
		};
		document.addEventListener( 'click', onEarlyAnalyticsClick, false );
	}
	loaders.analytics();
} else if ( ! window.WPRecipeMaker.analytics ) {
	const notTracked = () => false;
	window.WPRecipeMaker.analytics = {
		isStandIn: true,
		init() {},
		checkClick: notTracked,
		registerAction() {},
		registerActionOnce() {},
		registerActionLocal: notTracked,
		registerActionGoogleAnalytics: notTracked,
		isRegisteredOnce: notTracked,
		markRegisteredOnce() {},
		registeredActions: {},
	};
}

// Popup modals (Cook Mode, user ratings, products, collections). The page's modals load it right away, the stand-in
// covers a modal opened before that.
createStandIn( 'modal', loaders.modal, [ 'open', 'close' ], {
	props: {
		currentOpenUid: null,
		resetHtmlMarginTopValue() {},
	},
} );

// Visitor windows (shared/VisitorDialog.js): loaded the first time one is needed.
const dialogText = ( options ) => [ options.title, options.message, options.label ].filter( Boolean ).join( '\n\n' );
const dialogStandIn = createStandIn( 'dialog', loaders.dialog, [ 'confirm', 'alert', 'prompt', 'notice' ], {
	props: {
		usedKeyboard: false,
	},
	// The browser's own pop-up when the chunk could not be loaded, like shared/VisitorDialog.js without Free.
	fallback: ( method, args ) => {
		const options = args[ 0 ] || {};

		if ( 'confirm' === method ) {
			return window.confirm( dialogText( options ) );
		}
		if ( 'prompt' === method ) {
			return window.prompt( dialogText( options ), undefined === options.value ? '' : `${ options.value }` );
		}
		if ( 'alert' === method ) {
			window.alert( dialogText( options ) );
		} else if ( 'notice' === method && 'string' === typeof args[ 0 ] && args[ 0 ] ) {
			window.alert( args[ 0 ] );
		}
		return undefined;
	},
} );
// The window shows the focused button after a key press: remember how the visitor got here (dialog.js reads it).
if ( dialogStandIn.isStandIn ) {
	document.addEventListener( 'keydown', () => {
		dialogStandIn.usedKeyboard = true;
	}, true );
	document.addEventListener( 'pointerdown', () => {
		dialogStandIn.usedKeyboard = false;
	}, true );
}

// Comment rating stars call WPRecipeMaker.rating.onClick() from their inline handler.
createStandIn( 'rating', loaders.commentRating, [ 'onClick' ] );

const needsMediaToggle = ( root ) => {
	// The print page has its own instruction media toggle in the header.
	if ( document.body && document.body.classList.contains( 'wprm-print' ) ) {
		return false;
	}

	if ( hasElement( '.wprm-recipe-media-toggle, .wprm-recipe-media-toggle-text, .wprm-media-toggle-checkbox', root ) ) {
		return true;
	}

	// Without controls, the feature is only needed to hide media.
	const media = window.WPRecipeMaker.media;
	const state = media && media.initialized ? media.state : wprm_public.settings.instruction_media_toggle_default;

	return 'off' === state && hasElement( '.wprm-recipe-instruction-media', root );
};

const detectFeatures = ( root = document ) => {
	if ( ! featurePromises.modal && hasElement( '.wprm-popup-modal', root ) ) {
		loaders.modal();
	}
	if ( ! featurePromises.commentRating && hasElement( '.comment-form-wprm-rating, .wprm-user-ratings-modal-stars', root ) ) {
		loaders.commentRating();
	}
	if ( ! featurePromises.debug && hasElement( '#wp-admin-bar-wprm-debug, [id^="wp-admin-bar-wprm-debug-entry"]', root ) ) {
		loaders.debug();
	}
	if ( ! featurePromises.expandable && hasElement( '.wprm-expandable-button', root ) ) {
		loaders.expandable();
	}
	if ( ! featurePromises.grow && hasElement( '.wprm-recipe-grow', root ) ) {
		loaders.grow();
	}
	if ( ! featurePromises.instacart && hasElement( '.wprm-recipe-shop-instacart', root ) ) {
		loaders.instacart();
	}
	if ( hasElement( '.wprm-recipe-jump-to-section-container-scroll, .wprm-recipe-jump-to-section-dividers', root ) ) {
		loaders.jumpToSection().then( () => {
			// Pick up divider containers added after the feature loaded.
			if ( window.WPRecipeMaker.jumpToSection && window.WPRecipeMaker.jumpToSection.initDividers ) {
				window.WPRecipeMaker.jumpToSection.initDividers();
			}
		} );
	}
	if ( needsMediaToggle( root ) ) {
		loaders.media().then( () => {
			// Apply the current state to media and controls added after the feature loaded.
			if ( window.WPRecipeMaker.media && window.WPRecipeMaker.media.refresh ) {
				window.WPRecipeMaker.media.refresh();
			}
		} );
	}
	if ( ! featurePromises.myShoppingHelp && hasElement( '.wprm-recipe-my-shopping-help', root ) ) {
		loaders.myShoppingHelp();
	}
	if ( ! featurePromises.cookpal && hasElement( '.wprm-recipe-cookpal', root ) ) {
		loaders.cookpal();
	}
	if ( ! featurePromises.pinterest && hasElement( '.wprm-recipe-pin', root ) ) {
		loaders.pinterest();
	}
	if ( ! featurePromises.slickstream && hasElement( '.wprm-recipe-slickstream', root ) ) {
		loaders.slickstream();
	}
	if ( ! featurePromises.video && (
		hasElement( '.wprm-recipe-video-facade', root )
		|| ( wprm_public.settings.video_force_ratio && hasElement( '.wprm-recipe iframe, .wprm-recipe object, .wprm-recipe video, .wprm-recipe-video-container iframe, .wprm-recipe-video-container object, .wprm-recipe-video-container video', root ) )
	) ) {
		loaders.video();
	}
};

// A video preview clicked while video.js is still loading starts its video once it arrived.
let pendingVideoFacade = null;
document.addEventListener( 'click', ( e ) => {
	const video = window.WPRecipeMaker.video;
	const button = ! ( video && video.playFacade ) && e.target && e.target.closest ? e.target.closest( '.wprm-recipe-video-facade-button' ) : null;

	if ( ! button ) {
		return;
	}

	e.preventDefault();
	e._wprmVideoQueued = true;
	const waiting = !! pendingVideoFacade;
	pendingVideoFacade = button;

	if ( ! waiting ) {
		loaders.video().then( () => {
			const pending = pendingVideoFacade;
			pendingVideoFacade = null;

			if ( pending && window.WPRecipeMaker.video && window.WPRecipeMaker.video.playFacade ) {
				window.WPRecipeMaker.video.playFacade( pending );
			}
		} );
	}
} );

// Feature detectors: this file's own and those Premium registers, run for the whole document on load and for
// every element added to the page later.
const detectors = [ detectFeatures ];
const pendingFeatureDetectionRoots = new Set();
let detectScheduled = false;
let pageReady = false;

const runDetectors = ( root ) => {
	for ( const detector of detectors.slice() ) {
		try {
			// A detector returns true once everything it looks for is loaded, it can stop looking then.
			if ( true === detector( root ) ) {
				detectors.splice( detectors.indexOf( detector ), 1 );
			}
		} catch ( error ) {
			console.error( 'WP Recipe Maker could not check the page for features.', error );
		}
	}
};

const scheduleFeatureDetection = ( root = document ) => {
	pendingFeatureDetectionRoots.add( root || document );

	if ( detectScheduled ) {
		return;
	}

	detectScheduled = true;
	window.setTimeout( () => {
		detectScheduled = false;

		// Looking at the whole document covers every element added before.
		const roots = pendingFeatureDetectionRoots.has( document ) ? [ document ] : Array.from( pendingFeatureDetectionRoots );
		pendingFeatureDetectionRoots.clear();

		for ( const detectionRoot of roots ) {
			// Elements added and removed again before this ran need no feature.
			if ( detectionRoot === document || detectionRoot.isConnected ) {
				runDetectors( detectionRoot );
			}
		}
	}, 0 );
};

const registerDetector = ( detector ) => {
	if ( 'function' !== typeof detector || detectors.includes( detector ) ) {
		return;
	}

	detectors.push( detector );

	// Registered after the first run: look at the page now.
	if ( pageReady ) {
		scheduleFeatureDetection();
	}
};

const observeFeatureDom = () => {
	if ( ! window.MutationObserver || ! document.body ) {
		return;
	}

	// One observer for Free and Premium. Only the added elements themselves are checked, not their parent.
	const observer = new MutationObserver( ( mutations ) => {
		if ( ! detectors.length ) {
			return;
		}

		for ( const mutation of mutations ) {
			for ( const node of mutation.addedNodes ) {
				if ( 1 === node.nodeType ) {
					scheduleFeatureDetection( node );
				}
			}
		}
	} );

	observer.observe( document.body, {
		childList: true,
		subtree: true,
	} );
};

window.WPRecipeMaker.publicLoader = {
	detect: scheduleFeatureDetection,
	has: hasElement,
	load: ( key ) => loaders[ key ] ? loaders[ key ]() : Promise.resolve(),
	registerDetector,
};

ready( () => {
	pageReady = true;
	runDetectors( document );
	observeFeatureDom();
} );

document.addEventListener( 'wprmRecipeInit', () => {
	scheduleFeatureDetection();
} );
