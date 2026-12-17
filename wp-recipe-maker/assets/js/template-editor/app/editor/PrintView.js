/**
 * The print view in the editor: the site's real print page with the draft, for one of the site's
 * recipes. It shows the draft as last saved, so it waits for the draft to be saved first.
 */
import React, { useEffect, useRef, useState } from 'react';

import Api from '../../api';
import { t } from '../../i18n';
import SwapFrame from '../canvas/SwapFrame';
import { useEditor } from './context';
import useWidth from './useWidth';

// The print page is shown this wide, as a sheet of paper, also in a narrower window.
export const PRINT_WIDTH = 820;

/**
 * The view.
 *
 * @param {object} props { recipeId }.
 * @return {JSX.Element} View.
 */
export default function PrintView( { recipeId } ) {
	const box = useRef( null );
	const boxWidth = useWidth( box );
	// The frame's border sits outside its PRINT_WIDTH px (content-box), with 12 px around it.
	const narrow = boxWidth > 0 && boxWidth < PRINT_WIDTH + 2 + 24;
	const editor = useEditor();
	const { opened, sync, state } = editor;
	const [ shown, setShown ] = useState( null ); // { url, source }
	const [ reason, setReason ] = useState( null );
	const revision = state.draft ? state.draft.revision : 0;
	const generation = state.draft ? state.draft.generation : '';

	useEffect( () => {
		if ( ! recipeId || 'demo' === recipeId ) {
			setReason( t( 'The demo recipe has no print page. Choose one of your recipes in "Shown with" to see print.' ) );
			return undefined;
		}
		let stopped = false;
		setReason( null );
		const timer = setTimeout( () => {
			sync.flush().then( () => {
				// The source is decided after the save: a first change makes the draft.
				const source = editor.latestDraft() ? 'draft' : 'published';
				return Api.urls( opened.template.slug, { recipeId, source } ).then( ( result ) => ( { result, source } ) );
			} ).then( ( { result, source } ) => {
				if ( stopped ) {
					return;
				}
				if ( result.ok && result.data.printUrl ) {
					// Every saved revision of the draft gets its own address, so the frame loads it.
					// Appended as is: rewriting the query would encode the slash the print page reads.
					const url = result.data.printUrl;
					setShown( { url: `${ url }${ -1 === url.indexOf( '?' ) ? '?' : '&' }wprm_revision=${ encodeURIComponent( `${ generation }-${ revision }` ) }`, source } );
				} else {
					setReason( result.ok ? t( 'This recipe has no print page.' ) : ( result.message || t( 'The print page could not be shown.' ) ) );
				}
			} );
		}, 600 );
		return () => {
			stopped = true;
			clearTimeout( timer );
		};
	}, [ recipeId, revision, generation ] );

	if ( reason ) {
		return <div className="wprm-te-print-view"><p className="wprm-te-print-view-message">{ reason }</p></div>;
	}
	return (
		<div className="wprm-te-print-view" ref={ box }>
			<p className="wprm-te-print-view-note">
				{ shown && 'draft' === shown.source && t( 'Print preview · your draft · %width% px wide. Readers get it after you publish.', { width: PRINT_WIDTH } ) }
				{ shown && 'published' === shown.source && t( 'Print preview · live version · %width% px wide', { width: PRINT_WIDTH } ) }
				{ narrow && ` ${ t( 'Scroll sideways to see all of it.' ) }` }
			</p>
			<SwapFrame src={ shown ? shown.url : null } className="wprm-te-print-view-frame" title={ t( 'Print preview' ) } />
		</div>
	);
}
