import { getTippyFeature, loadTippyFeature } from './tippy-loader';

window.WPRecipeMaker = typeof window.WPRecipeMaker === 'undefined' ? {} : window.WPRecipeMaker;

// Split bundle version of tooltip.js: Tippy loads once the page has a tooltip. Its stylesheet is part of the main
// public stylesheet, as before, so nothing changes in how a tooltip looks while it loads.
const tooltipSelector = '.wprm-tooltip';
let pendingRoots = [];
let interaction = null;

const hasTooltip = ( root ) => !! root && (
	( root.matches && root.matches( tooltipSelector ) )
	|| ( 'function' === typeof root.querySelector && !! root.querySelector( tooltipSelector ) )
);

// A tooltip hovered, focused or clicked before Tippy arrived opens once it is there.
const rememberInteraction = ( e ) => {
	const element = e.target && e.target.closest ? e.target.closest( tooltipSelector ) : null;
	if ( element ) {
		interaction = { element, type: e.type };
	}
};
const interactionEvents = [ 'pointerover', 'focusin', 'click' ];
interactionEvents.forEach( ( type ) => document.addEventListener( type, rememberInteraction, true ) );

const replayInteraction = () => {
	interactionEvents.forEach( ( type ) => document.removeEventListener( type, rememberInteraction, true ) );

	const { element, type } = interaction || {};
	interaction = null;

	if ( ! element || ! element._tippy || element._tippy.state.isVisible ) {
		return;
	}

	const active = document.activeElement;
	const stillUsed = 'click' === type
		|| element.matches( ':hover' )
		|| ( active && active !== document.body && ( element.contains( active ) || active.contains( element ) ) );

	if ( stillUsed ) {
		element._tippy.show();
	}
};

window.WPRecipeMaker.tooltip = {
	init() {
		WPRecipeMaker.tooltip.addTooltips();
	},
	addTooltips( root = document ) {
		if ( ! hasTooltip( root ) ) {
			return;
		}

		const feature = getTippyFeature();
		if ( feature ) {
			feature.addTooltips( feature.tippy, root );
			return;
		}

		pendingRoots.push( root );
		loadTippyFeature().then( ( loaded ) => {
			const roots = pendingRoots.includes( document ) ? [ document ] : pendingRoots;
			pendingRoots = [];

			roots.forEach( ( pending ) => loaded.addTooltips( loaded.tippy, pending ) );
			replayInteraction();
		} ).catch( ( error ) => {
			pendingRoots = [];
			console.error( 'WP Recipe Maker could not load the tooltips.', error );
		} );
	},
};

const ready = ( fn ) => {
	if ( document.readyState !== 'loading' ) {
		fn();
	} else {
		document.addEventListener( 'DOMContentLoaded', fn );
	}
};

ready( () => {
	window.WPRecipeMaker.tooltip.init();
} );
