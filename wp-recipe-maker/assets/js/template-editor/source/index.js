/**
 * Template source: parse template HTML and CSS without losing a character, and change them
 * one range at a time. No React, no DOM: usable in the editor, in tests and in Node scripts.
 *
 * Usage:
 *   const doc = parseTemplate( { html, css }, { shortcodes } );
 *   const next = applyOperation( doc, { type: 'setAttribute', id, name: 'tag', value: 'h3' } );
 *   serialize( next ); // { html, css } with only that value changed
 */

export { parseTemplate, parseHtml, parseCss, serialize, nodeText, isBlock, blockChildren, canHoldChildren, contains, nodesAt } from './document';
export { applyOperation, applyOperations, tryOperation, EditInCode, newBlockIds, propertyDeclarations, assertSafeCssValue, sharesLine, reorderAroundText } from './operations';
export { decodeAttributeValue, encodeAttributeValue, parseShortcodeAttributes } from './shortcode';
export { parsePropertyComment, scanCss, valueBounds } from './css';
export { LAYOUT_CLASSES, defaultIsShortcode, parseStyleAttribute, readStyleAttribute } from './html';
export { shortcodeTree, findShortcodeMatches, maskHtml, htmlPieces } from './wordpress';
export { getProperties, describeChanges } from './inspect';
export { annotate, stripAnnotations } from './annotate';
