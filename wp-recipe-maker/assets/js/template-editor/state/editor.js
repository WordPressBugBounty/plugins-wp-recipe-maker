/**
 * State of the open template in the editor, as a reducer. No React, so it can be tested in Node.
 *
 * Content is { doc, name, fonts, places, siteStyles }: the source document (source/), the name,
 * the template's fonts, and the pending "Used for" and site style changes that publish with it.
 * Every change goes through the one history (history.js). The draft on the server follows the
 * content (useDraftSync.js); `saved` is the signature of what the server has.
 */
import { newBlockIds, parseTemplate, serialize, tryOperation } from '../source';
import { createHistory, record, redo, undo } from './history';

/**
 * Content from a template or a draft as the server describes it.
 *
 * @param {object} source { html, css, name, fonts, places, siteStyles }.
 * @param {Array|null} shortcodes Registered shortcode names (overview.shortcodes).
 * @return {object} Content.
 */
export function contentFrom( source, shortcodes ) {
	return {
		doc: parseTemplate( { html: source.html || '', css: source.css || '' }, shortcodes ? { shortcodes } : {} ),
		name: source.name || '',
		fonts: Array.isArray( source.fonts ) ? source.fonts : [],
		places: source.places && ! Array.isArray( source.places ) ? source.places : {},
		siteStyles: source.siteStyles && ! Array.isArray( source.siteStyles ) ? source.siteStyles : {},
	};
}

/**
 * What the draft route takes.
 *
 * @param {object} content Content.
 * @return {object} { name, html, css, fonts, places, siteStyles }.
 */
export function contentPayload( content ) {
	const { html, css } = serialize( content.doc );
	return {
		name: content.name,
		html,
		css,
		fonts: content.fonts,
		places: content.places,
		siteStyles: content.siteStyles,
	};
}

/**
 * Signature of content, to compare with what the server has.
 *
 * @param {object} content Content.
 * @return {string} Signature.
 */
export function signature( content ) {
	const payload = contentPayload( content );
	const sorted = ( object ) => Object.keys( object || {} ).sort().map( ( key ) => [ key, object[ key ] ] );
	return JSON.stringify( [ payload.name, payload.html, payload.css, payload.fonts, sorted( payload.places ), sorted( payload.siteStyles ) ] );
}

/**
 * Starting state for an opened template.
 *
 * @param {object} opened Result of the open route: { template, draft, baseChanged, ... }.
 * @param {Array|null} shortcodes Registered shortcode names.
 * @return {object} State.
 */
export function initialState( opened, shortcodes ) {
	const source = opened.draft || opened.template;
	const content = contentFrom( source, shortcodes );
	return {
		slug: opened.template.slug,
		template: opened.template,
		shortcodes,
		history: createHistory( content ),
		// What the template itself has, to know whether there is anything to publish.
		published: signature( contentFrom( opened.template, shortcodes ) ),
		saved: signature( content ),
		draft: opened.draft ? draftMeta( opened.draft ) : null,
		baseChanged: !! opened.baseChanged,
		save: { status: 'saved', failure: null, conflict: null },
		selection: null,
		hover: null,
		notice: null,
	};
}

/**
 * What the editor keeps of a server draft.
 *
 * @param {object} draft Draft.
 * @return {object} { generation, revision, updatedAt, updatedByName, base }.
 */
export function draftMeta( draft ) {
	return {
		generation: draft.generation,
		revision: draft.revision,
		updatedAt: draft.updatedAt,
		updatedByName: draft.updatedByName || '',
		base: draft.base || null,
	};
}

const withContent = ( state, content, options ) => {
	const history = record( state.history, content, options );
	return { ...state, history, notice: null };
};

/**
 * The reducer.
 *
 * @param {object} state State.
 * @param {object} action Action.
 * @return {object} State.
 */
export function reducer( state, action ) {
	const content = state.history.present;

	switch ( action.type ) {
		case 'operation': {
			// One or more source operations as one step. A refused edit leaves everything as it is
			// and says where to make it in code.
			const ops = Array.isArray( action.op ) ? action.op : [ action.op ];
			let doc = content.doc;
			for ( const op of ops ) {
				let result;
				try {
					result = tryOperation( doc, op );
				} catch ( error ) {
					return { ...state, notice: { kind: 'error', reason: 'invalid', message: error && error.message ? error.message : '', id: op.id || null } };
				}
				if ( ! result.ok ) {
					return { ...state, notice: { kind: 'editInCode', reason: result.reason, id: result.id } };
				}
				doc = result.doc;
			}
			if ( doc === content.doc && ! action.extra ) {
				return state;
			}
			const next = withContent( state, { ...content, doc, ...( action.extra || {} ) }, action );
			if ( action.selectNew ) {
				// An insert: select what it added.
				next.selection = newBlockIds( content.doc, doc )[ 0 ] || null;
			} else if ( undefined !== action.select ) {
				next.selection = action.select;
			}
			return keepSelection( next );
		}
		case 'change': {
			// Name, fonts, places, siteStyles or a whole document (code drawer, AI).
			const changed = { ...content, ...action.content };
			return keepSelection( withContent( state, changed, action ) );
		}
		case 'undo':
			return keepSelection( { ...state, history: undo( state.history ), notice: null } );
		case 'redo':
			return keepSelection( { ...state, history: redo( state.history ), notice: null } );
		case 'select':
			return { ...state, selection: action.id || null };
		case 'hover':
			return state.hover === ( action.id || null ) ? state : { ...state, hover: action.id || null };
		case 'notice':
			return { ...state, notice: action.notice || null };
		case 'saveQueued':
			return state.save.status === 'queued' ? state : { ...state, save: { ...state.save, status: 'queued' } };
		case 'saveSettled':
			// The change that was waiting was taken back (undo) before WordPress had it: nothing is left
			// to save. useDraftSync does not send this after a save without an answer, when what the
			// server has is not known.
			return [ 'queued', 'failed' ].includes( state.save.status ) && state.saved === signature( content )
				? { ...state, save: { status: 'saved', failure: null, conflict: null } }
				: state;
		case 'saving':
			return { ...state, save: { status: 'saving', failure: null, conflict: null } };
		case 'saved':
			return {
				...state,
				saved: action.signature,
				draft: draftMeta( action.draft ),
				save: { status: action.signature === signature( content ) ? 'saved' : 'queued', failure: null, conflict: null },
			};
		case 'saveFailed':
			return { ...state, save: { status: 'failed', failure: action.failure, conflict: null } };
		case 'conflict':
			return { ...state, save: { status: 'conflict', failure: null, conflict: action.conflict } };
		case 'draftGone':
			// Published or thrown away here (review, discard): what the server has is the template.
			return {
				...state,
				template: action.template || state.template,
				published: action.template ? signature( contentFrom( action.template, state.shortcodes ) ) : state.published,
				draft: null,
				saved: action.signature || state.saved,
				baseChanged: false,
				save: { status: 'saved', failure: null, conflict: null },
			};
		case 'reload': {
			// Start again from what the server has (take theirs, restore a version): one undo step,
			// so the work before stays reachable.
			const next = withContent( state, action.content, { label: action.label || '' } );
			return keepSelection( {
				...next,
				template: action.template || state.template,
				published: action.template ? signature( contentFrom( action.template, state.shortcodes ) ) : state.published,
				draft: action.draft ? draftMeta( action.draft ) : null,
				saved: signature( action.content ),
				baseChanged: !! action.baseChanged,
				save: { status: 'saved', failure: null, conflict: null },
			} );
		}
		case 'template':
			return { ...state, template: action.template, published: signature( contentFrom( action.template, state.shortcodes ) ), baseChanged: !! action.baseChanged };
		default:
			return state;
	}
}

/**
 * Drop a selection or hover whose node no longer exists.
 *
 * @param {object} state State.
 * @return {object} State.
 */
function keepSelection( state ) {
	const nodes = state.history.present.doc.html.nodes;
	let next = state;
	if ( state.selection && ! nodes[ state.selection ] ) {
		next = { ...next, selection: null };
	}
	if ( state.hover && ! nodes[ state.hover ] ) {
		next = { ...next, hover: null };
	}
	return next;
}

/**
 * Whether the content differs from what the server has.
 *
 * @param {object} state State.
 * @return {boolean} Whether a save is needed.
 */
export function unsaved( state ) {
	return signature( state.history.present ) !== state.saved;
}
