/**
 * The editor's top bar: back, the name (rename in place), "Used for", the draft state, undo and
 * redo, History, Checks, Code, Ask AI and Review changes.
 */
import React, { useEffect, useRef, useState } from 'react';

import { t } from '../../i18n';
import { contentPayload, unsaved } from '../../state/editor';
import { placesShowing, summarizePlaces } from '../../schema/places';
import RequestFailureInline from 'Shared/RequestFailureInline';
import Icon from '../Icon';
import { useEditor } from './context';
import UsedFor from './UsedFor';
import { HelpLink } from '../home/common';

const time = ( seconds ) => {
	try {
		return new Date( seconds * 1000 ).toLocaleTimeString( [], { hour: '2-digit', minute: '2-digit' } );
	} catch ( e ) {
		return '';
	}
};

/**
 * Download the editor's content as a file, for when it cannot reach the server.
 *
 * @param {object} editor Editor.
 */
export function downloadWork( editor ) {
	const payload = contentPayload( editor.content );
	const data = {
		slug: editor.opened.template.slug,
		name: payload.name,
		type: editor.opened.template.type,
		html: payload.html,
		css: payload.css,
		fonts: payload.fonts,
	};
	const blob = new Blob( [ JSON.stringify( data, null, 2 ) ], { type: 'application/json' } );
	const link = document.createElement( 'a' );
	link.href = URL.createObjectURL( blob );
	link.download = `${ editor.opened.template.slug }-draft.json`;
	document.body.appendChild( link );
	link.click();
	setTimeout( () => {
		URL.revokeObjectURL( link.href );
		link.remove();
	}, 0 );
}

/**
 * What the draft is doing, in words.
 *
 * @return {JSX.Element} State.
 */
function DraftState( { used } ) {
	const editor = useEditor();
	const { state } = editor;
	const status = state.save.status;
	const legacy = 'legacy' === editor.overview.templateMode;
	if ( 'conflict' === status ) {
		return <div className="wprm-te-draft-state is-failed" role="status">{ t( 'Saving paused: this draft was changed somewhere else' ) }</div>;
	}
	if ( 'failed' === status ) {
		return (
			<div className="wprm-te-draft-state is-failed">
				<RequestFailureInline failure={ state.save.failure } lead={ t( 'Your last changes are not saved yet: %reason%' ) } short onRetry={ editor.sync.retry } as="span" />
				<button type="button" className="button-link" onClick={ () => downloadWork( editor ) }>{ t( 'Download your work' ) }</button>
			</div>
		);
	}
	// Each state has a long form and a short one; the short one shows when the bar is too narrow
	// for the long one (a container query), so what the draft is doing never disappears.
	const both = ( long, short ) => (
		<div className="wprm-te-draft-state" role="status">
			<span className="wprm-te-state-long">{ long }</span>
			<span className="wprm-te-state-short" aria-hidden="true">{ short }</span>
		</div>
	);
	if ( 'saving' === status || 'queued' === status || unsaved( state ) ) {
		return (
			<div className="wprm-te-draft-state" role="status">
				<span>{ t( 'Saving the draft…' ) }</span>
				{ editor.sync.slow && <button type="button" className="button-link" onClick={ () => downloadWork( editor ) }>{ t( 'Download your work' ) }</button> }
			</div>
		);
	}
	if ( state.draft ) {
		return used && ! legacy
			? both( t( 'Draft saved %time% · not live yet', { time: time( state.draft.updatedAt ) } ), t( 'Draft · not live' ) )
			: both( t( 'Draft saved %time%', { time: time( state.draft.updatedAt ) } ), t( 'Draft' ) );
	}
	if ( legacy ) {
		return both( t( 'No changes yet · this site uses legacy templates' ), t( 'Legacy templates' ) );
	}
	if ( ! used ) {
		return both( t( 'No changes yet · not used by default anywhere' ), t( 'Not used by default' ) );
	}
	return both( t( 'Live · no changes yet' ), t( 'Live' ) );
}

/**
 * The name, renamed in place.
 *
 * @return {JSX.Element} Name.
 */
function Name() {
	const editor = useEditor();
	const [ editing, setEditing ] = useState( false );
	const [ value, setValue ] = useState( editor.content.name );
	const input = useRef( null );
	useEffect( () => {
		if ( editing && input.current ) {
			input.current.focus();
			input.current.select();
		}
	}, [ editing ] );
	if ( editing ) {
		const done = ( keep ) => {
			setEditing( false );
			const name = value.trim();
			if ( keep && name && name !== editor.content.name ) {
				editor.change( { name }, { label: t( 'Renamed the template' ) } );
			}
		};
		return (
			<form className="wprm-te-name-form" onSubmit={ ( event ) => { event.preventDefault(); done( true ); } }>
				<label className="screen-reader-text" htmlFor="wprm-te-name">{ t( 'Template name' ) }</label>
				<input id="wprm-te-name" ref={ input } className="wprm-te-input" value={ value } onChange={ ( event ) => setValue( event.target.value ) } onBlur={ () => done( true ) } onKeyDown={ ( event ) => {
					if ( 'Escape' === event.key ) {
						event.preventDefault();
						done( false );
					}
				} } />
			</form>
		);
	}
	return (
		<button type="button" className="wprm-te-name" onClick={ () => { setValue( editor.content.name ); setEditing( true ); } } aria-label={ t( 'Rename %name%', { name: editor.content.name } ) }>
			<span>{ editor.content.name }</span>
			<Icon name="pencil" size={ 14 } />
		</button>
	);
}

export default function TopBar( { labels, code, onCode, right, onPanel, onBack, backLabel, checksCount = 0, onReview, reviewLabel } ) {
	const editor = useEditor();
	const { state, overview } = editor;
	const [ usedOpen, setUsedOpen ] = useState( false );
	const places = overview.places || [];
	// Places this site's plan has; the others are not shown as uses (they show something else).
	const showing = placesShowing( places, editor.opened.template.slug, editor.content.places ).filter( ( place ) => false !== place.available );
	const usedNow = placesShowing( places, editor.opened.template.slug ).filter( ( place ) => false !== place.available ).length > 0;
	const summary = showing.length ? summarizePlaces( showing ) : t( 'Not used by default' );
	const ai = window.wprm_admin_template && window.wprm_admin_template.ai_template_editor;

	return (
		<header className="wprm-te-topbar">
			<button type="button" className="wprm-te-icon-button wprm-te-back" onClick={ onBack } aria-label={ backLabel } data-wprm-te-tip={ backLabel }>
				<Icon name="back" size={ 20 } />
			</button>
			<Name />
			<div className="wprm-te-used-for-wrap">
				<button type="button" className={ `wprm-te-pill${ showing.length ? ' is-live' : '' }` } aria-expanded={ usedOpen } aria-haspopup="dialog" onClick={ () => setUsedOpen( ! usedOpen ) }>
					{ showing.length > 0 && <span className="wprm-te-dot" aria-hidden="true" /> }
					<span>{ showing.length ? t( 'Used for %places%', { places: summary } ) : summary }</span>
					<Icon name="chevronDown" size={ 14 } />
				</button>
				{ usedOpen && <UsedFor onClose={ () => setUsedOpen( false ) } /> }
			</div>
			<DraftState used={ usedNow } />
			<div className="wprm-te-topbar-actions">
				<button type="button" className="wprm-te-icon-button" disabled={ null === labels.undo } onClick={ () => editor.dispatch( { type: 'undo' } ) } aria-label={ null === labels.undo ? t( 'Undo' ) : t( 'Undo: %step%', { step: labels.undo || t( 'last change' ) } ) } data-wprm-te-tip={ t( 'Undo (Ctrl+Z or Cmd+Z)' ) }>
					<Icon name="undo" size={ 18 } />
				</button>
				<button type="button" className="wprm-te-icon-button" disabled={ null === labels.redo } onClick={ () => editor.dispatch( { type: 'redo' } ) } aria-label={ null === labels.redo ? t( 'Redo' ) : t( 'Redo: %step%', { step: labels.redo || t( 'last change' ) } ) } data-wprm-te-tip={ t( 'Redo (Shift+Ctrl+Z or Shift+Cmd+Z)' ) }>
					<Icon name="redo" size={ 18 } />
				</button>
				<span className="wprm-te-sep" aria-hidden="true" />
				<button type="button" className={ `wprm-te-tool${ 'history' === right ? ' is-on' : '' }` } aria-pressed={ 'history' === right } data-wprm-te-tip={ t( 'History' ) } onClick={ () => onPanel( 'history' ) }><Icon name="history" /> <span className="wprm-te-tool-label">{ t( 'History' ) }</span></button>
				<button type="button" className={ `wprm-te-tool${ 'checks' === right ? ' is-on' : '' }` } aria-pressed={ 'checks' === right } data-wprm-te-tip={ t( 'Checks' ) } onClick={ () => onPanel( 'checks' ) }>
					<Icon name="checks" /> <span className="wprm-te-tool-label">{ t( 'Checks' ) }</span>
					{ checksCount > 0 && <span className="wprm-te-badge" aria-label={ t( '%count% to look at', { count: checksCount } ) }>{ checksCount }</span> }
				</button>
				<button type="button" className={ `wprm-te-tool${ code ? ' is-on' : '' }` } aria-pressed={ !! code } data-wprm-te-tip={ t( 'Code' ) } onClick={ onCode }><Icon name="code" /> <span className="wprm-te-tool-label">{ t( 'Code' ) }</span></button>
				{ ai && false !== ai.enabled_ui && (
					<button type="button" className={ `wprm-te-tool${ 'ai' === right ? ' is-on' : '' }` } aria-pressed={ 'ai' === right } data-wprm-te-tip={ t( 'Ask AI' ) } onClick={ () => onPanel( 'ai' ) }><Icon name="sparkles" /> <span className="wprm-te-tool-label">{ t( 'Ask AI' ) }</span></button>
				) }
				<HelpLink compact />
				<button type="button" className="button button-primary wprm-te-publish" onClick={ onReview } disabled={ ! onReview }>
					{ reviewLabel || t( 'Review changes' ) }
				</button>
			</div>
			{ state.save.status === 'failed' && null }
		</header>
	);
}
