// Tippy and the tooltips, in one chunk the split bundle loads when something needs them (tippy-loader.js).
import tippy, { inlinePositioning } from 'tippy.js';

// Public markup can contain untrusted data-tippy-* attributes, see runtime/frontend.js.
tippy.setDefaultProps( { ignoreAttributes: true } );

export { tippy, inlinePositioning };
export { addTooltips } from './tooltip-core';
