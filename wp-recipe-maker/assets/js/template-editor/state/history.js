/**
 * One undo history for everything the editor changes: canvas, inspector, outline, code drawer,
 * AI, site styles and "Used for". No React, so it can be tested in Node.
 *
 * An entry is the whole content { doc, name, fonts, places, siteStyles }. Documents never change
 * (source/document.js), so keeping them costs little and keeps node ids, which keeps the
 * selection across undo.
 *
 * Merging, as in the old editor: changes with the same merge key within 5 seconds are one step
 * (dragging a color, a size spinner), and typing bursts (mergeKey ending in ":typing") are one
 * step while the pauses stay under 750 ms. At least 100 steps are kept.
 */

export const HISTORY_LIMIT = 150;
export const SAME_PROPERTY_MS = 5000;
export const TYPING_MS = 750;

/**
 * A new history.
 *
 * @param {object} content Content.
 * @return {object} History { past, present, future, last }.
 */
export function createHistory( content ) {
	return { past: [], present: content, future: [], last: null };
}

/**
 * Record a change.
 *
 * @param {object} history History.
 * @param {object} content New content.
 * @param {object} options { label, mergeKey, now }.
 * @return {object} History.
 */
export function record( history, content, options = {} ) {
	if ( content === history.present ) {
		return history;
	}
	const now = options.now || Date.now();
	const key = options.mergeKey || null;
	const last = history.last;
	const window = key && key.endsWith( ':typing' ) ? TYPING_MS : SAME_PROPERTY_MS;
	const merge = key && last && last.key === key && now - last.time < window && ! history.future.length;

	if ( merge ) {
		return { ...history, present: content, last: { key, time: now, label: options.label || last.label } };
	}
	const past = [ ...history.past, { content: history.present, label: options.label || '' } ];
	if ( past.length > HISTORY_LIMIT ) {
		past.splice( 0, past.length - HISTORY_LIMIT );
	}
	return { past, present: content, future: [], last: { key, time: now, label: options.label || '' } };
}

/**
 * Undo one step.
 *
 * @param {object} history History.
 * @return {object} History.
 */
export function undo( history ) {
	if ( ! history.past.length ) {
		return history;
	}
	const past = history.past.slice( 0, -1 );
	const step = history.past[ history.past.length - 1 ];
	return {
		past,
		present: step.content,
		future: [ { content: history.present, label: step.label }, ...history.future ],
		last: null,
	};
}

/**
 * Redo one step.
 *
 * @param {object} history History.
 * @return {object} History.
 */
export function redo( history ) {
	if ( ! history.future.length ) {
		return history;
	}
	const [ step, ...future ] = history.future;
	return {
		past: [ ...history.past, { content: history.present, label: step.label } ],
		present: step.content,
		future,
		last: null,
	};
}

/**
 * Label of the step undo would take back, and of the one redo would do again.
 *
 * @param {object} history History.
 * @return {object} { undo, redo } labels or null.
 */
export function stepLabels( history ) {
	return {
		undo: history.past.length ? history.past[ history.past.length - 1 ].label || '' : null,
		redo: history.future.length ? history.future[ 0 ].label || '' : null,
	};
}

/**
 * Whether two history entries hold the same content: the same object, or the same sources with
 * the same name, fonts, places and site styles (an operation applied again gives new objects for
 * the same result).
 *
 * @param {object} a Content.
 * @param {object} b Content.
 * @return {boolean} Whether they are the same.
 */
export function sameContent( a, b ) {
	if ( a === b ) {
		return true;
	}
	if ( ! a || ! b || ! a.doc || ! b.doc ) {
		return false;
	}
	return a.doc.html.source === b.doc.html.source
		&& a.doc.css.source === b.doc.css.source
		&& a.name === b.name
		&& a.fonts === b.fonts
		&& a.places === b.places
		&& a.siteStyles === b.siteStyles;
}
