import animateScrollTo from '../shared/animate-scroll-to';
import { getTippyFeature, loadTippyFeature } from '../public/tippy-loader';

// Frontend runtime of the split public bundle (see frontend.js for the combined one). Tippy is not part of the main
// bundle here: loadTippy() loads it, after which Tippy.default is the tippy function, also for Premium bundles that
// were built against this object. Premium before 20.0.0 calls Tippy right away, so WPRM_Assets::use_split_public_js()
// keeps using the combined bundle with those versions.

// Until Tippy loaded, or when its chunk could not be loaded, tippy() gives a tooltip that does nothing: features that
// add tooltips (servings, timers, Cook Mode, ...) keep working without them.
const noTooltip = () => ( {
	state: { isShown: false, isEnabled: false, isDestroyed: false, isMounted: false },
	props: {},
	show() {},
	hide() {},
	setContent() {},
	setProps() {},
	enable() {},
	disable() {},
	destroy() {},
	unmount() {},
	clearDelayTimeouts() {},
	hideWithInteractivity() {},
} );
const missingTippy = ( targets ) => {
	// Like tippy(): an array for a selector or a list of elements, one instance for a single element.
	const isList = 'string' === typeof targets || ( targets && ! targets.nodeType && 'number' === typeof targets.length );
	return isList ? [] : noTooltip();
};
missingTippy.setDefaultProps = () => {};
missingTippy.isMissing = true;

const Tippy = {
	__esModule: true,
	get default() {
		const feature = getTippyFeature();
		return feature ? feature.tippy : missingTippy;
	},
	get inlinePositioning() {
		const feature = getTippyFeature();
		return feature ? feature.inlinePositioning : {};
	},
};

window.WPRMRuntime = window.WPRMRuntime || {};
const runtime = window.WPRMRuntime.v1 = window.WPRMRuntime.v1 || {};
runtime.frontend = runtime.frontend || {
	Tippy,
	animateScrollTo,
	loadTippy: () => loadTippyFeature().then( () => Tippy ),
};
