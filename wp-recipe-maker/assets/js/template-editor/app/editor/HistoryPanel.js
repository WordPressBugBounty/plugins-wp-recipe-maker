/**
 * Saved versions (mockup s-history): every publication of this template with who, when and what
 * changed, the one readers see marked. "Look" shows a version on the canvas without touching the
 * draft; "Restore" puts its content into the draft as one undo step, and it goes live through the
 * review like any change. "Compare with my draft" lists what differs.
 *
 * "Your draft" lists what the draft changes for readers. A change that can be taken back on its
 * own has "Undo this change"; "Undo all changes" puts the whole draft back to what readers see.
 * Both are one step of the editor's undo, so Undo in the top bar brings them back.
 */
import React, { useEffect, useMemo, useState } from 'react';
import RequestFailureInline from 'Shared/RequestFailureInline';

import Api from '../../api';
import { renameTemplateClass } from '../../api/actions';
import { t, tn } from '../../i18n';
import { readerChanges } from '../../schema/changes';
import { revertAll, revertChange, revertibleChanges } from '../../schema/revert';
import { contentFrom } from '../../state/editor';
import { ChangeList } from '../dialogs/ReviewDialog';
import { parseTemplate } from '../../source';
import { fontFamilies } from '../../controls/fonts';
import Icon from '../Icon';
import { useEditor } from './context';
import { loadedFonts } from './fonts';

/**
 * When, as people say it: "Today 09:14", "Yesterday 17:02" or "28 November 2026".
 *
 * @param {number} seconds Unix time.
 * @return {string} Text.
 */
export function whenText( seconds ) {
	const date = new Date( seconds * 1000 );
	const today = new Date();
	const time = date.toLocaleTimeString( undefined, { hour: '2-digit', minute: '2-digit' } );
	const days = Math.round( ( new Date( today.toDateString() ) - new Date( date.toDateString() ) ) / 86400000 );
	if ( 0 === days ) {
		return t( 'Today %time%', { time } );
	}
	if ( 1 === days ) {
		return t( 'Yesterday %time%', { time } );
	}
	return date.toLocaleDateString( undefined, { day: 'numeric', month: 'long', year: date.getFullYear() === today.getFullYear() ? undefined : 'numeric' } );
}

/**
 * What a version is, when its description says nothing.
 *
 * @param {object} version Version.
 * @return {string} Text.
 */
const kindText = ( version ) => {
	switch ( version.kind ) {
		case 'baseline':
			return t( 'As it was before the first change in the editor' );
		case 'undo':
			return t( 'Back to how it was before a publication' );
		case 'restored':
			return t( 'An older version, restored' );
		default:
			return t( 'Published' );
	}
};

/**
 * The panel.
 *
 * @param {object} props { onClose, hasChanges }.
 * @return {JSX.Element} Panel.
 */
export default function HistoryPanel( { onClose, hasChanges } ) {
	const editor = useEditor();
	const { opened, content, preview, setPreview, change, showToast } = editor;
	const slug = opened.template.slug;
	const shortcodes = editor.overview.shortcodes ? { shortcodes: editor.overview.shortcodes } : {};
	const [ list, setList ] = useState( null );
	const [ failure, setFailure ] = useState( null );
	const [ loading, setLoading ] = useState( null );
	const [ comparing, setComparing ] = useState( null );

	useEffect( () => {
		Api.versions( slug ).then( ( result ) => {
			if ( result.ok ) {
				setList( result.data );
			} else {
				setFailure( result );
			}
		} );
	}, [ slug, opened.template.revision ] );

	// A saved version as editor content, written for this template's classes.
	const load = ( version ) => {
		setLoading( version.id );
		return Api.version( version.id ).then( ( result ) => {
			setLoading( null );
			if ( ! result.ok ) {
				showToast( result.message || t( 'This saved version is no longer kept.' ), 'error' );
				return null;
			}
			const from = result.data.contentSlug || result.data.slug;
			const html = renameTemplateClass( result.data.html || '', from, slug );
			const css = renameTemplateClass( result.data.css || '', from, slug );
			return {
				source: { name: result.data.name, html, css, fonts: result.data.fonts || [] },
				content: {
					...content,
					doc: parseTemplate( { html, css }, shortcodes ),
					fonts: Array.isArray( result.data.fonts ) ? result.data.fonts : [],
				},
			};
		} );
	};

	const look = ( version ) => {
		load( version ).then( ( loaded ) => {
			if ( loaded ) {
				setPreview( { kind: 'version', id: version.id, label: whenText( version.createdAt ), content: loaded.content, source: loaded.source, onRestore: () => restore( version, loaded ) } );
			}
		} );
	};

	const restore = ( version, ready = null ) => {
		const apply = ( loaded ) => {
			change( { doc: loaded.content.doc, fonts: loaded.content.fonts }, { label: t( 'Restored the version of %when%', { when: whenText( version.createdAt ) } ) } );
			setPreview( null );
			setComparing( null );
			showToast( t( 'The version is in your draft. Review and publish it to show it to readers; undo takes it back.' ) );
		};
		if ( ready ) {
			apply( ready );
		} else if ( preview && preview.id === version.id ) {
			apply( preview );
		} else {
			load( version ).then( ( loaded ) => loaded && apply( loaded ) );
		}
	};

	const compare = ( version ) => {
		if ( comparing && comparing.id === version.id ) {
			setComparing( null );
			return;
		}
		load( version ).then( ( loaded ) => {
			if ( loaded ) {
				setComparing( { id: version.id, lines: readerChanges( loaded.source, content, shortcodes ) } );
			}
		} );
	};

	const versions = list ? list.versions : [];
	// The same lines as Review changes: what readers would see change, each with the draft that
	// takes it back when that is clean.
	const published = editor.state.template || opened.template;
	const draftLines = useMemo( () => ( hasChanges ? revertibleChanges( published, content, shortcodes ) : [] ), [ hasChanges, published, content ] );

	const takeBack = ( line ) => {
		setPreview( null );
		// The fonts follow the CSS, as when a font is changed in the inspector.
		const fonts = { families: fontFamilies(), start: loadedFonts( content, opened.template ) };
		change( revertChange( published, content, line.revert, fonts ), { label: t( 'Undid a change: %change%', { change: line.title } ) } );
		showToast( t( '%change%: change undone. Undo brings it back.', { change: line.title } ) );
	};
	const takeBackAll = () => {
		setPreview( null );
		change( revertAll( contentFrom( published, editor.overview.shortcodes || null ), content ), { label: t( 'Undid all changes' ) } );
		showToast( t( 'Your draft is back to what readers see. Undo brings your changes back.' ) );
	};
	const revertButton = ( line ) => ( line.revert ? (
		<button
			type="button"
			className="wprm-te-icon-button wprm-te-history-revert"
			aria-label={ t( 'Undo this change: %change%', { change: `${ line.title }, ${ line.detail }` } ) }
			data-wprm-te-tip={ t( 'Undo this change' ) }
			onClick={ () => takeBack( line ) }
		>
			<Icon name="undo" size={ 14 } />
		</button>
	) : null );

	return (
		<aside className="wprm-te-side wprm-te-history" aria-label={ t( 'History' ) }>
			<div className="wprm-te-side-header">
				<Icon name="history" />
				<h2>{ t( 'History' ) }</h2>
				<button type="button" className="wprm-te-icon-button" aria-label={ t( 'Close the history' ) } onClick={ onClose }><Icon name="close" /></button>
			</div>
			<div className="wprm-te-side-body">
				<ol className="wprm-te-history-list">
					<li className={ `wprm-te-history-item${ ! preview ? ' is-on' : '' }` }>
						<strong>{ t( 'Your draft' ) }</strong>
						<span>
							{ hasChanges
								? ( draftLines.length ? tn( draftLines.length, '%count% change, not published yet', '%count% changes, not published yet' ) : t( 'Not published yet' ) )
								: t( 'The same as what readers see' ) }
						</span>
						{ draftLines.length > 0 && <ChangeList lines={ draftLines } className="wprm-te-history-changes" action={ revertButton } /> }
						{ hasChanges && (
							<span className="wprm-te-history-actions">
								<button type="button" className="button button-compact wprm-te-history-revert-all" onClick={ takeBackAll }>
									<Icon name="undo" size={ 14 } /> { t( 'Undo all changes' ) }
								</button>
							</span>
						) }
						{ preview && preview.kind === 'version' && <button type="button" className="button-link" onClick={ () => setPreview( null ) }>{ t( 'Back to my draft' ) }</button> }
					</li>
					{ versions.map( ( version ) => {
						const looking = preview && preview.id === version.id;
						const summary = version.description && version.description.summary ? version.description.summary : kindText( version );
						return (
							<li key={ version.id } className={ `wprm-te-history-item${ looking ? ' is-on' : '' }` }>
								<strong>
									{ whenText( version.createdAt ) }{ version.userName ? ` · ${ version.userName }` : '' }
									{ version.isCurrent && <span className="wprm-te-badge-live">{ t( 'On your site' ) }</span> }
								</strong>
								<span>{ summary }</span>
								<span className="wprm-te-history-actions">
									{ ! looking && <button type="button" className="button-link" disabled={ loading === version.id } onClick={ () => look( version ) }>{ t( 'Look' ) }</button> }
									<button type="button" className="button-link" disabled={ loading === version.id } onClick={ () => restore( version ) }>{ t( 'Restore' ) }</button>
									{ looking && (
										<button type="button" className="button-link" aria-expanded={ !! comparing && comparing.id === version.id } onClick={ () => compare( version ) }>{ t( 'Compare with my draft' ) }</button>
									) }
								</span>
								{ comparing && comparing.id === version.id && (
									comparing.lines.length ? (
										<ul className="wprm-te-history-compare" aria-label={ t( 'What your draft changes compared to this version' ) }>
											{ comparing.lines.map( ( line, index ) => <li key={ index }><strong>{ line.title }</strong> { line.detail }</li> ) }
										</ul>
									) : <p className="wprm-te-muted">{ t( 'Your draft is the same as this version.' ) }</p>
								) }
							</li>
						);
					} ) }
				</ol>
				{ list && ! versions.length && <p className="wprm-te-muted">{ t( 'No saved versions yet. Each time you publish, the version is saved here.' ) }</p> }
				{ ! list && ! failure && <p className="wprm-te-muted" role="status">{ t( 'Loading the saved versions…' ) }</p> }
				{ failure && <RequestFailureInline failure={ failure.failure || failure } /> }
			</div>
			{ list && <p className="wprm-te-side-footer">{ t( 'The last %count% published versions are kept.', { count: list.limit } ) }</p> }
		</aside>
	);
}
