/**
 * The draft changed somewhere else (another window or person), was published or thrown away,
 * or the template is gone. Nobody's work is lost: keep mine, take theirs (undo brings mine
 * back), or keep both with mine as a separate copy.
 */
import React, { useMemo, useState } from 'react';

import Api from '../../api';
import { t } from '../../i18n';
import { contentFrom, contentPayload, signature } from '../../state/editor';
import { readerChanges } from '../../schema/changes';
import RequestFailureInline from 'Shared/RequestFailureInline';
import Dialog from '../Dialog';
import Icon from '../Icon';
import Compare from './Compare';
import { useEditor } from '../editor/context';
import { downloadWork } from '../editor/TopBar';

const when = ( seconds ) => {
	try {
		return new Date( seconds * 1000 ).toLocaleString( [], { dateStyle: 'medium', timeStyle: 'short' } );
	} catch ( e ) {
		return '';
	}
};

export default function ConflictDialog() {
	const editor = useEditor();
	const { state } = editor;
	const conflict = state.save.conflict || {};
	const [ busy, setBusy ] = useState( false );
	const [ failure, setFailure ] = useState( null );
	const shortcodes = editor.overview.shortcodes || null;
	const slug = editor.opened.template.slug;

	const keepMine = () => {
		// Save mine on top of theirs.
		const theirs = conflict.theirs;
		editor.dispatch( { type: 'saved', draft: theirs, signature: signature( contentFrom( theirs, shortcodes ) ) } );
	};
	const takeTheirs = () => {
		editor.dispatch( { type: 'reload', content: contentFrom( conflict.theirs, shortcodes ), draft: conflict.theirs, label: t( 'Took the other version' ) } );
		editor.showToast( t( 'You now have the other version. Undo brings yours back.' ) );
	};
	const reopen = ( keep ) => {
		setBusy( true );
		Api.open( slug ).then( ( result ) => {
			setBusy( false );
			if ( ! result.ok ) {
				setFailure( result.failure || result );
				return;
			}
			const opened = result.data;
			if ( keep ) {
				// Start a new draft with my content on top of the template as it is now.
				editor.dispatch( { type: 'template', template: opened.template } );
				if ( opened.draft ) {
					editor.dispatch( { type: 'saved', draft: opened.draft, signature: signature( contentFrom( opened.draft, shortcodes ) ) } );
				} else {
					editor.dispatch( { type: 'draftGone', template: opened.template, signature: signature( contentFrom( opened.template, shortcodes ) ) } );
				}
			} else {
				const source = opened.draft || opened.template;
				editor.dispatch( { type: 'reload', content: contentFrom( source, shortcodes ), template: opened.template, draft: opened.draft || null, baseChanged: opened.baseChanged, label: t( 'Took the version that is there now' ) } );
			}
		} );
	};
	const keepBoth = () => {
		// Mine becomes the draft of a separate template, used nowhere; this one takes theirs. One
		// request: the server makes the copy and its draft together, with the classes and selectors
		// written for the copy, or makes nothing (then Keep both can simply be tried again).
		setBusy( true );
		setFailure( null );
		const mine = contentPayload( editor.content );
		Api.duplicate( slug, t( '%name% (my copy)', { name: mine.name } ), { html: mine.html, css: mine.css, fonts: mine.fonts }, editor.session ).then( ( copied ) => {
			setBusy( false );
			if ( ! copied.ok ) {
				setFailure( copied.failure || copied );
				return;
			}
			if ( conflict.theirs ) {
				takeTheirs();
			} else {
				reopen( false );
			}
			editor.showToast( t( 'Your version is now the draft of "%name%", a separate template used nowhere. Find it in the Library.', { name: copied.data.name || mine.name } ) );
			if ( editor.onOverviewChanged ) {
				editor.onOverviewChanged();
			}
		} );
	};

	// What the two versions change compared with the published template.
	const theirsContent = useMemo( () => ( conflict.theirs ? contentFrom( conflict.theirs, shortcodes ) : null ), [ conflict.theirs ] );
	const options = shortcodes ? { shortcodes } : {};
	const myLines = useMemo( () => ( theirsContent ? readerChanges( editor.state.template, editor.content, options ) : [] ), [ theirsContent ] );
	const theirLines = useMemo( () => ( theirsContent ? readerChanges( editor.state.template, theirsContent, options ) : [] ), [ theirsContent ] );

	let title;
	let text;
	let actions;
	if ( 'changed' === conflict.kind ) {
		title = t( 'This draft was changed somewhere else' );
		text = t( '%name% changed this draft on %time%, in another window or on another computer. Choose which version to keep.', { name: conflict.theirs.updatedByName || t( 'Someone' ), time: when( conflict.theirs.updatedAt ) } );
		actions = (
			<>
				<button type="button" className="button button-compact" disabled={ busy } onClick={ keepBoth }>{ t( 'Keep both' ) }</button>
				<button type="button" className="button button-compact" disabled={ busy } onClick={ takeTheirs }>{ t( 'Take theirs' ) }</button>
				<button type="button" className="button button-primary button-compact" disabled={ busy } onClick={ keepMine }>{ t( 'Keep mine' ) }</button>
			</>
		);
	} else if ( 'gone' === conflict.kind ) {
		title = t( 'This draft was published or thrown away somewhere else' );
		text = t( 'Your changes since then are still here. Keep them as a new draft, or continue from what is there now.' );
		actions = (
			<>
				<button type="button" className="button button-compact" disabled={ busy } onClick={ () => reopen( false ) }>{ t( 'Continue from what is there now' ) }</button>
				<button type="button" className="button button-primary button-compact" disabled={ busy } onClick={ () => reopen( true ) }>{ t( 'Keep my changes as a new draft' ) }</button>
			</>
		);
	} else if ( 'stale' === conflict.kind ) {
		title = t( 'This template was made again' );
		text = t( 'It was deleted and made again with the same name since you opened it. Download your work, then open it again.' );
		actions = (
			<>
				<button type="button" className="button button-compact" onClick={ () => downloadWork( editor ) }>{ t( 'Download your work' ) }</button>
				<button type="button" className="button button-primary button-compact" onClick={ () => window.location.reload() }>{ t( 'Open it again' ) }</button>
			</>
		);
	} else {
		title = t( 'This template was deleted' );
		text = t( 'Someone deleted it while you were editing. Download your work to keep it; you can import it as a new template.' );
		actions = (
			<>
				<button type="button" className="button button-compact" onClick={ () => editor.navigate( { name: 'home' }, { force: true } ) }>{ t( 'Back to all templates' ) }</button>
				<button type="button" className="button button-primary button-compact" onClick={ () => downloadWork( editor ) }>{ t( 'Download your work' ) }</button>
			</>
		);
	}

	const lineList = ( lines ) => (
		lines.length ? (
			<ul className="wprm-te-review-list">
				{ lines.slice( 0, 8 ).map( ( line, index ) => (
					<li key={ index }>
						<Icon name="check" size={ 14 } />
						<span>
							<strong>{ line.title }</strong>
							<small>
								{ 'color' === line.type && line.from && line.to && <><i className="wprm-te-swatch" style={ { background: line.from } } /> <i className="wprm-te-swatch" style={ { background: line.to } } /> </> }
								{ line.detail }
							</small>
						</span>
					</li>
				) ) }
				{ lines.length > 8 && <li><span><small>{ t( 'and %count% more', { count: lines.length - 8 } ) }</small></span></li> }
			</ul>
		) : <p className="wprm-te-muted">{ t( 'No changes compared with the published template.' ) }</p>
	);
	const differ = 'changed' === conflict.kind && JSON.stringify( myLines ) !== JSON.stringify( theirLines );

	return (
		<Dialog title={ title } onClose={ () => {} } closable={ false } role="alertdialog" size={ 'changed' === conflict.kind ? 'large' : 'medium' } className="wprm-te-conflict" actions={ actions }>
			<p>{ text }</p>
			{ 'changed' === conflict.kind && (
				<>
					<p className="wprm-te-muted">{ t( 'Your changes are not saved while you choose. Nothing is lost: undo also brings back the version you do not keep.' ) }</p>
					<div className="wprm-te-review-columns">
						<section>
							<h3>{ t( 'Your version changes' ) }</h3>
							{ lineList( myLines ) }
						</section>
						<section>
							<h3>{ t( 'Their version changes' ) }</h3>
							{ lineList( theirLines ) }
						</section>
					</div>
					{ differ && (
						<Compare
							cards={ [
								{ title: t( 'Yours' ), slug, canvasUrl: editor.opened.canvasUrl, doc: editor.content.doc, content: editor.content, siteStyles: editor.content.siteStyles, recipeId: editor.recipes.chosen, place: editor.place },
								{ title: t( 'Theirs' ), slug, canvasUrl: editor.opened.canvasUrl, doc: theirsContent.doc, content: theirsContent, siteStyles: theirsContent.siteStyles, recipeId: editor.recipes.chosen, place: editor.place },
							] }
						/>
					) }
					<p className="wprm-te-row-help">{ t( 'Keep both makes your version a separate template, used nowhere, and gives this one their version.' ) }</p>
				</>
			) }
			{ failure && <RequestFailureInline failure={ failure.failure || failure } lead={ t( 'This did not work: %reason%' ) } onRetry={ 'changed' === conflict.kind ? keepBoth : undefined } /> }
		</Dialog>
	);
}
