/**
 * Checks (mockup s-phone): what readers could run into with this template. Contrast and button
 * names are read from the canvas as it is; sideways scrolling on a phone, a long recipe name, a
 * recipe without a photo and print are rendered in hidden frames. Every check says when it could
 * not be checked and why, and a problem can be shown or selected.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import Api from '../../api';
import { t, tn } from '../../i18n';
import { depthOf } from '../../schema/describe';
import { contrastProblems, emptyPhotoSpace, nameLines, sidewaysOverflow, unnamedControls } from '../../schema/checks';
import Canvas from '../canvas/Canvas';
import { blockAt } from '../canvas/marks';
import Icon from '../Icon';
import { useEditor } from './context';

const PHONE = 320;
// A name taking more lines than this on a phone pushes the recipe below the first screen.
const NAME_LINES = 4;

const rootOf = ( win ) => ( win && win.document ? win.document.getElementById( 'wprm-template-canvas-content' ) : null );

/**
 * Checks on the canvas as it is now: contrast and names.
 *
 * @param {object} rendered { win, marks } of the last render.
 * @param {object} doc Document (to find the block of an element).
 * @return {Array} Results.
 */
export function canvasChecks( rendered, doc ) {
	if ( ! rendered || ! rendered.win ) {
		return [
			{ id: 'contrast', status: 'unknown', title: t( 'Text is easy to read' ), detail: t( 'Waiting for the canvas.' ) },
			{ id: 'names', status: 'unknown', title: t( 'Every button and link has a name for screen readers' ), detail: t( 'Waiting for the canvas.' ) },
		];
	}
	const { win, marks } = rendered;
	const root = rootOf( win );
	const blockOf = ( element ) => ( element ? blockAt( marks || {}, element, ( id ) => depthOf( doc.html, id ) ) : null );
	const results = [];
	let contrast;
	try {
		contrast = contrastProblems( win, root );
	} catch ( e ) {
		contrast = null;
	}
	if ( ! contrast ) {
		results.push( { id: 'contrast', status: 'unknown', title: t( 'Text is easy to read' ), detail: t( 'Could not be checked on this page.' ) } );
	} else if ( contrast.problems.length ) {
		const worst = contrast.problems[ 0 ];
		results.push( {
			id: 'contrast',
			status: 'warn',
			title: t( 'Some text is hard to read' ),
			detail: t( '%color% on %background% is %ratio% to 1. Aim for %needed%.', { color: worst.color, background: worst.background, ratio: worst.ratio.toFixed( 1 ), needed: worst.needed } ) +
				( contrast.problems.length > 1 ? ' ' + tn( contrast.problems.length - 1, 'And %count% more.', 'And %count% more.' ) : '' ),
			block: blockOf( worst.element ),
		} );
	} else {
		results.push( { id: 'contrast', status: 'ok', title: t( 'Text is easy to read' ), detail: contrast.unchecked ? tn( contrast.unchecked, 'Text on a photo was not checked (%count%).', 'Text on photos was not checked (%count%).' ) : '' } );
	}
	const unnamed = unnamedControls( win, root );
	if ( unnamed.length ) {
		results.push( { id: 'names', status: 'warn', title: tn( unnamed.length, '%count% button or link has no name for screen readers', '%count% buttons or links have no name for screen readers' ), detail: t( 'Give it text, or a label in its settings.' ), block: blockOf( unnamed[ 0 ] ) } );
	} else {
		results.push( { id: 'names', status: 'ok', title: t( 'Every button and link has a name for screen readers' ) } );
	}
	return results;
}

/**
 * A hidden frame that renders the template with a recipe at a width, then measures it.
 *
 * @param {object} props { recipeId, width, measure( win, root, marks ), onResult }.
 * @return {JSX.Element} Frame.
 */
function Probe( { recipeId, width, measure, onResult } ) {
	const editor = useEditor();
	const timer = useRef( null );
	const done = useCallback( ( win, marks ) => {
		clearTimeout( timer.current );
		// Images and fonts arrive after the HTML.
		timer.current = setTimeout( () => {
			try {
				onResult( measure( win, rootOf( win ), marks ) );
			} catch ( e ) {
				onResult( { status: 'unknown', detail: t( 'Could not be checked on this page.' ) } );
			}
		}, 700 );
	}, [ measure, onResult ] );
	useEffect( () => () => clearTimeout( timer.current ), [] );
	const failed = useCallback( ( result ) => {
		clearTimeout( timer.current );
		onResult( { status: 'unknown', retry: true, detail: result && result.message ? t( 'the preview for this check could not be made (%reason%).', { reason: result.message } ) : t( 'the preview for this check could not be made.' ) } );
	}, [ onResult ] );
	return (
		<div className="wprm-te-probe" style={ { width } } aria-hidden="true" inert="">
			<Canvas
				slug={ editor.opened.template.slug }
				canvasUrl={ editor.opened.canvasUrl }
				doc={ editor.doc }
				content={ editor.content }
				siteStyles={ editor.content.siteStyles }
				recipeId={ recipeId }
				place={ editor.place }
				width={ width }
				editable
				onRendered={ done }
				onFailed={ failed }
				frameLabel=""
			/>
		</div>
	);
}

/**
 * The print page in a hidden frame at the width of a printed page.
 *
 * @param {object} props { url, onResult }.
 * @return {JSX.Element} Frame.
 */
function PrintProbe( { url, onResult } ) {
	return (
		<div className="wprm-te-probe" style={ { width: 794 } } aria-hidden="true" inert="">
			<iframe
				src={ url }
				title=""
				tabIndex={ -1 }
				onLoad={ ( event ) => {
					const win = event.target.contentWindow;
					setTimeout( () => {
						try {
							const root = win.document.body;
							const result = sidewaysOverflow( win, root );
							onResult( result.overflow ? { status: 'warn', title: t( 'Print is wider than the page' ), detail: t( 'Part of the recipe is cut off when it is printed.' ) } : { status: 'ok' } );
						} catch ( e ) {
							onResult( { status: 'unknown', detail: t( 'The print page could not be read.' ) } );
						}
					}, 800 );
				} }
			/>
		</div>
	);
}

/**
 * The panel.
 *
 * @param {object} props { rendered, onClose, onShow( { recipeId, view } ), onCount }.
 * @return {JSX.Element} Panel.
 */
export default function ChecksPanel( { rendered, onClose, onShow, onCount } ) {
	const editor = useEditor();
	const { doc, recipes, opened, sync } = editor;
	const [ probes, setProbes ] = useState( {} );
	const [ printUrl, setPrintUrl ] = useState( null );
	// Retry makes the hidden previews again.
	const [ round, setRound ] = useState( 0 );
	// A result belongs to the template as it was: after a change the checks run again.
	useEffect( () => {
		setProbes( {} );
	}, [ doc, recipes.chosen ] );
	const retry = () => {
		setProbes( {} );
		setRound( round + 1 );
	};
	const isRecipe = 'recipe' === editor.place;
	const realRecipe = recipes.chosen && 'demo' !== recipes.chosen ? recipes.chosen : ( recipes.usual && 'demo' !== recipes.usual ? recipes.usual : null );

	const setProbe = useCallback( ( id ) => ( result ) => setProbes( ( current ) => ( { ...current, [ id ]: result } ) ), [] );
	const onPhone = useCallback( setProbe( 'phone' ), [] );
	const onLong = useCallback( setProbe( 'long' ), [] );
	const onNoPhoto = useCallback( setProbe( 'noPhoto' ), [] );
	const onPrint = useCallback( setProbe( 'print' ), [] );

	const measurePhone = useCallback( ( win, root, marks ) => {
		const result = sidewaysOverflow( win, root );
		return result.overflow ? { status: 'warn', block: result.element ? blockAt( marks || {}, result.element, ( id ) => depthOf( editor.doc.html, id ) ) : null } : { status: 'ok' };
	}, [] );
	// A long name on a phone: it must not scroll sideways, and should not take more than a few lines.
	const measureLong = useCallback( ( win, root, marks ) => {
		const result = sidewaysOverflow( win, root );
		const block = ( element ) => ( element ? blockAt( marks || {}, element, ( id ) => depthOf( editor.doc.html, id ) ) : null );
		if ( result.overflow ) {
			return { status: 'warn', block: block( result.element ), detail: t( 'Something is wider than the screen.' ) };
		}
		const name = nameLines( win, root );
		if ( name.lines > NAME_LINES ) {
			return { status: 'warn', lines: name.lines, block: block( name.element ) };
		}
		return { status: 'ok', lines: name.lines };
	}, [] );
	const measurePhoto = useCallback( ( win, root, marks ) => {
		const empty = emptyPhotoSpace( win, root );
		return empty.length ? { status: 'warn', block: blockAt( marks || {}, empty[ 0 ], ( id ) => depthOf( editor.doc.html, id ) ) } : { status: 'ok' };
	}, [] );

	// Print uses the real print page with the saved draft.
	useEffect( () => {
		if ( ! isRecipe || ! realRecipe ) {
			return undefined;
		}
		let stopped = false;
		sync.flush().then( () => Api.urls( opened.template.slug, { recipeId: realRecipe, source: editor.state.draft ? 'draft' : 'published' } ) ).then( ( result ) => {
			if ( ! stopped ) {
				setPrintUrl( result && result.ok ? result.data.printUrl || false : false );
			}
		} );
		return () => {
			stopped = true;
		};
	}, [ editor.state.draft && editor.state.draft.revision, realRecipe ] );

	const fromCanvas = useMemo( () => canvasChecks( rendered, doc ), [ rendered ] );
	const results = [ ...fromCanvas ];
	const phone = probes.phone;
	results.push( phone ? {
		id: 'phone',
		status: phone.status,
		title: 'warn' === phone.status ? t( 'The page scrolls sideways on a %width%px phone', { width: PHONE } ) : t( 'No sideways scrolling on a %width%px phone', { width: PHONE } ),
		detail: phone.detail || ( 'warn' === phone.status ? t( 'Something is wider than the screen.' ) : '' ),
		block: phone.block,
		retry: phone.retry,
		show: { view: { mode: 'width', width: PHONE } },
	} : { id: 'phone', status: 'busy', title: t( 'No sideways scrolling on a %width%px phone', { width: PHONE } ) } );

	if ( recipes.long && 'demo' !== recipes.long ) {
		const long = probes.long;
		const name = ( recipes.names || {} )[ recipes.long ] || '';
		const shortName = name.length > 40 ? name.slice( 0, 38 ) + '…' : name;
		results.push( long ? {
			id: 'long',
			status: long.status,
			title: 'warn' === long.status ? t( 'Long recipe names do not fit well on a phone' ) : t( 'Long recipe names fit on a phone' ),
			detail: long.detail || ( long.lines > NAME_LINES
				? tn( long.lines, '"%name%" takes %count% line on a %width%px phone: readers scroll a long way before the recipe starts.', '"%name%" takes %count% lines on a %width%px phone: readers scroll a long way before the recipe starts.', { name: shortName, width: PHONE } )
				: t( 'Seen with "%name%".', { name: shortName } ) ),
			block: long.block,
			retry: long.retry,
			show: { recipeId: recipes.long, view: { mode: 'width', width: PHONE } },
		} : { id: 'long', status: 'busy', title: t( 'Long recipe names fit on a phone' ) } );
	} else {
		results.push( { id: 'long', status: 'unknown', title: t( 'Long recipe names fit on a phone' ), detail: t( 'Your site has no recipes to check this with.' ) } );
	}

	if ( recipes.noPhoto && 'demo' !== recipes.noPhoto ) {
		const photo = probes.noPhoto;
		results.push( photo ? {
			id: 'noPhoto',
			status: photo.status,
			title: 'warn' === photo.status ? t( 'Recipes without a photo leave an empty space' ) : t( 'Recipes without a photo look fine' ),
			detail: photo.detail || '',
			block: photo.block,
			retry: photo.retry,
			show: { recipeId: recipes.noPhoto, view: { mode: 'desktop', width: null } },
		} : { id: 'noPhoto', status: 'busy', title: t( 'Recipes without a photo look fine' ) } );
	} else {
		results.push( { id: 'noPhoto', status: 'unknown', title: t( 'Recipes without a photo look fine' ), detail: t( 'Every recipe on your site has a photo, so this could not be checked.' ) } );
	}

	if ( isRecipe ) {
		if ( ! realRecipe ) {
			results.push( { id: 'print', status: 'unknown', title: t( 'Print fits the page' ), detail: t( 'The demo recipe has no print page. Choose one of your recipes in "Shown with".' ) } );
		} else if ( false === printUrl ) {
			results.push( { id: 'print', status: 'unknown', title: t( 'Print fits the page' ), detail: t( 'This recipe has no print page.' ) } );
		} else {
			const print = probes.print;
			results.push( print ? { id: 'print', status: print.status, title: print.title || t( 'Print fits the page' ), detail: print.detail || '', show: { recipeId: realRecipe, view: { mode: 'print', width: null } } } : { id: 'print', status: 'busy', title: t( 'Print fits the page' ) } );
		}
	}

	const toLookAt = results.filter( ( result ) => 'warn' === result.status ).length;
	useEffect( () => {
		onCount( toLookAt );
	}, [ toLookAt ] );

	return (
		<aside className="wprm-te-side wprm-te-checks" aria-label={ t( 'Checks' ) }>
			<div className="wprm-te-side-header">
				<Icon name="checks" />
				<h2>{ t( 'Checks for this template' ) }</h2>
				<button type="button" className="wprm-te-icon-button" aria-label={ t( 'Close the checks' ) } onClick={ onClose }><Icon name="close" /></button>
			</div>
			<div className="wprm-te-side-body">
				<p className="wprm-te-muted" role="status">
					{ toLookAt
						? tn( toLookAt, '%count% thing to look at.', '%count% things to look at.' )
						: ( results.some( ( result ) => 'busy' === result.status ) ? t( 'Checking…' ) : t( 'All good. These checks run again after every change.' ) ) }
				</p>
				<ul className="wprm-te-check-list">
					{ results.map( ( result ) => (
						<li key={ result.id } className={ `wprm-te-check is-${ result.status }` }>
							<Icon name={ { ok: 'check', warn: 'warning', unknown: 'help', busy: 'clock' }[ result.status ] } />
							<span className="wprm-te-check-text">
								<strong>{ result.title }</strong>
								{ 'busy' === result.status && <span>{ t( 'Checking…' ) }</span> }
								{ 'unknown' === result.status && <span>{ t( 'Could not be checked: %reason%', { reason: result.detail } ) }</span> }
								{ 'unknown' === result.status && result.retry && <span className="wprm-te-check-actions"><button type="button" className="button-link" onClick={ retry }>{ t( 'Try again' ) }</button></span> }
								{ 'unknown' !== result.status && result.detail && <span>{ result.detail }</span> }
								{ 'warn' === result.status && (
									<span className="wprm-te-check-actions">
										{ result.show && <button type="button" className="button-link" onClick={ () => onShow( result.show ) }>{ t( 'Show me' ) }</button> }
										{ result.block && <button type="button" className="button-link" onClick={ () => editor.select( result.block ) }>{ t( 'Select it' ) }</button> }
									</span>
								) }
							</span>
						</li>
					) ) }
				</ul>
			</div>
			<Probe key={ `phone-${ round }` } recipeId={ recipes.chosen || 'demo' } width={ PHONE } measure={ measurePhone } onResult={ onPhone } />
			{ recipes.long && 'demo' !== recipes.long && <Probe key={ `long-${ round }` } recipeId={ recipes.long } width={ PHONE } measure={ measureLong } onResult={ onLong } /> }
			{ recipes.noPhoto && 'demo' !== recipes.noPhoto && <Probe key={ `photo-${ round }` } recipeId={ recipes.noPhoto } width={ 760 } measure={ measurePhoto } onResult={ onNoPhoto } /> }
			{ printUrl && <PrintProbe key={ `${ printUrl }-${ round }` } url={ printUrl } onResult={ onPrint } /> }
		</aside>
	);
}
