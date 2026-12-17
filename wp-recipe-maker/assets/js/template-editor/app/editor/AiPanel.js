/**
 * Ask AI (mockup s-ai): the existing template AI (Elite, route ai-assistant/template-edit) in the
 * new frame. A request is about the selected block unless that is removed. The answer shows on the
 * canvas as a proposal that is not saved anywhere, with a Before/After switch; Keep puts it in the
 * draft as one undo step, Discard leaves no trace. A follow-up question builds on the proposal.
 */
import React, { useEffect, useRef, useState } from 'react';
import ApiWrapper from 'Shared/ApiWrapper';
import RequestFailureInline from 'Shared/RequestFailureInline';

import { t, tn } from '../../i18n';
import { describeNode } from '../../schema/describe';
import { changedHunks, lineDiff } from '../../schema/line-diff';
import { nodeText, parseTemplate, serialize } from '../../source';
import Icon from '../Icon';
import { useEditor } from './context';

const DOCS_URL = 'https://help.bootstrapped.ventures/wp-recipe-maker/ai-assistent/template-editor-ai-assistant/';
const SUPPORT_EMAIL = 'support@bootstrapped.ventures';

// The conversation per template, kept while the editor page is open (closing the panel keeps it).
const conversations = new Map();

/**
 * What the AI can do on this site.
 *
 * @return {object} { status: ready|off|locked, cost }.
 */
export function aiAccess() {
	const ai = ( window.wprm_admin_template && window.wprm_admin_template.ai_template_editor ) || {};
	if ( ai.enabled && ai.endpoint ) {
		return { status: 'ready', endpoint: ai.endpoint, cost: ai.credit_cost || 0 };
	}
	// Elite sends the route even with the AI Assistant switched off.
	return { status: ai.endpoint ? 'off' : 'locked', cost: 0 };
}

/**
 * The changed lines of one part, for "Show the code change".
 *
 * @param {object} props { title, before, after }.
 * @return {JSX.Element|null} Hunks.
 */
function CodeChange( { title, before, after } ) {
	const hunks = changedHunks( lineDiff( before, after ) );
	if ( ! hunks.length ) {
		return null;
	}
	return (
		<div className="wprm-te-ai-diff">
			<h3>{ title }</h3>
			{ hunks.map( ( hunk, index ) => (
				<pre key={ index }>
					{ hunk.map( ( entry, line ) => (
						<span key={ line } className={ '+' === entry.type ? 'is-added' : ( '-' === entry.type ? 'is-removed' : '' ) }>
							<span className="screen-reader-text">{ '+' === entry.type ? t( 'Added:' ) : ( '-' === entry.type ? t( 'Removed:' ) : '' ) }</span>
							<span aria-hidden="true">{ entry.type } </span>{ entry.line || ' ' }{ '\n' }
						</span>
					) ) }
				</pre>
			) ) }
		</div>
	);
}

/**
 * The panel.
 *
 * @param {object} props { onClose }.
 * @return {JSX.Element} Panel.
 */
export default function AiPanel( { onClose } ) {
	const editor = useEditor();
	const { opened, content, doc, state, setPreview, apply, showToast, select } = editor;
	const slug = opened.template.slug;
	const access = aiAccess();
	const shortcodes = editor.overview.shortcodes ? { shortcodes: editor.overview.shortcodes } : {};

	const [ conversation, setConversationState ] = useState( () => conversations.get( slug ) || { turns: [], pending: null } );
	const setConversation = ( next ) => {
		conversations.set( slug, next );
		setConversationState( next );
	};
	const latest = useRef( conversation );
	latest.current = conversation;
	const mounted = useRef( true );

	const [ prompt, setPrompt ] = useState( '' );
	const [ busy, setBusy ] = useState( false );
	const [ about, setAbout ] = useState( state.selection || null );
	const [ showCode, setShowCode ] = useState( false );
	const [ feedback, setFeedback ] = useState( false );
	const list = useRef( null );

	// A new selection is what the next question is about.
	useEffect( () => {
		if ( state.selection ) {
			setAbout( state.selection );
		}
	}, [ state.selection ] );
	const aboutInfo = about && doc.html.nodes[ about ] ? describeNode( doc.html, about ) : null;

	const pending = conversation.pending;

	const keep = () => {
		const proposal = latest.current.pending;
		if ( ! proposal ) {
			return;
		}
		apply( [ { type: 'setHtml', text: proposal.html }, { type: 'setCss', text: proposal.css } ], { label: t( 'Kept the AI change: %request%', { request: proposal.prompt } ), select: null } );
		setConversation( { turns: latest.current.turns.map( ( turn ) => ( turn.proposal === proposal ? { ...turn, outcome: 'kept' } : turn ) ), pending: null } );
		setPreview( null );
		setShowCode( false );
		showToast( t( 'The AI change is in your draft. Undo takes it back; readers see it after you publish.' ) );
	};

	const discard = () => {
		const proposal = latest.current.pending;
		setConversation( { turns: latest.current.turns.map( ( turn ) => ( turn.proposal && turn.proposal === proposal ? { ...turn, outcome: 'discarded' } : turn ) ), pending: null } );
		setPreview( null );
		setShowCode( false );
	};

	const showSide = ( which, proposal = latest.current.pending ) => {
		if ( ! proposal ) {
			return;
		}
		setPreview( {
			kind: 'ai',
			side: which,
			content: 'after' === which ? { ...content, doc: proposal.doc } : null,
			onSide: ( next ) => showSide( next ),
		} );
	};

	// Opening the panel again shows a proposal that is still waiting; closing it shows the draft.
	useEffect( () => {
		if ( pending ) {
			showSide( 'after', pending );
		}
		return () => {
			mounted.current = false;
			setPreview( null );
		};
	}, [] );

	useEffect( () => {
		if ( list.current ) {
			list.current.scrollTop = list.current.scrollHeight;
		}
	}, [ conversation.turns.length, busy ] );

	const send = () => {
		const text = prompt.trim();
		if ( ! text || busy || 'ready' !== access.status ) {
			return;
		}
		// A follow-up builds on the proposal on the canvas; otherwise on the draft.
		const base = latest.current.pending || { ...serialize( doc ), doc };
		const aboutCode = aboutInfo && ! latest.current.pending ? nodeText( doc.html, about ) : '';
		const request = aboutCode
			? `${ text }\n\nThis request is about this part of the template (${ aboutInfo.name }):\n${ aboutCode }`
			: text;
		const turn = { id: Date.now(), prompt: text, about: aboutCode ? aboutInfo.name : '', status: 'busy' };
		setConversation( { ...latest.current, turns: [ ...latest.current.turns, turn ] } );
		setPrompt( '' );
		setBusy( true );

		const update = ( changed ) => {
			const turns = latest.current.turns.map( ( entry ) => ( entry.id === turn.id ? { ...entry, ...changed } : entry ) );
			const next = { turns, pending: changed.proposal || latest.current.pending };
			conversations.set( slug, next );
			latest.current = next;
			if ( mounted.current ) {
				setConversationState( next );
				setBusy( false );
				if ( changed.proposal ) {
					showSide( 'after', changed.proposal );
				}
			}
		};

		let failure = null;
		ApiWrapper.call( access.endpoint, 'POST', {
			operation: 'edit',
			prompt: request,
			template: {
				name: content.name || opened.template.name,
				slug,
				type: opened.template.type || 'recipe',
				html: base.html,
				css: base.css,
				compiled_css: base.css,
				fonts: content.fonts || [],
			},
		}, {
			onFailure: ( description ) => {
				failure = description;
			},
		} ).then( ( response ) => {
			if ( false === response || failure ) {
				update( { status: 'failed', failure, request: text } );
				return;
			}
			if ( response && response.rejected_reason ) {
				update( { status: 'rejected', message: response.rejected_reason } );
				return;
			}
			if ( ! response || 'string' !== typeof response.html || 'string' !== typeof response.css || ! response.html || ! response.css ) {
				update( { status: 'rejected', message: t( 'The answer had no template in it. Try asking in other words.' ) } );
				return;
			}
			let proposed;
			try {
				proposed = parseTemplate( { html: response.html, css: response.css }, shortcodes );
			} catch ( error ) {
				update( { status: 'rejected', message: t( 'The answer could not be read as a template. Try again.' ) } );
				return;
			}
			const proposal = {
				prompt: text,
				html: response.html,
				css: response.css,
				doc: proposed,
				base: { html: base.html, css: base.css },
				draftDoc: doc,
				summary: 'string' === typeof response.summary ? response.summary : '',
				warnings: Array.isArray( response.warnings ) ? response.warnings.filter( ( warning ) => 'string' === typeof warning ) : [],
				raw: response,
			};
			update( { status: 'done', proposal, summary: proposal.summary, warnings: proposal.warnings } );
		} ).catch( () => {
			update( { status: 'failed', failure: null, request: text } );
		} );
	};

	const retry = ( turn ) => {
		setConversation( { ...latest.current, turns: latest.current.turns.filter( ( entry ) => entry.id !== turn.id ) } );
		setPrompt( turn.prompt );
	};

	const mailto = () => {
		const proposal = pending || ( conversation.turns.slice().reverse().find( ( turn ) => turn.proposal ) || {} ).proposal;
		if ( ! proposal ) {
			return '';
		}
		let answer = '';
		try {
			answer = JSON.stringify( proposal.raw, null, 2 );
		} catch ( error ) {
			answer = proposal.summary;
		}
		const body = [
			t( 'I was not happy with the AI Assistant result below.' ),
			'',
			t( 'Template: %name% (%slug%)', { name: content.name || opened.template.name, slug } ),
			'',
			t( 'Prompt:' ),
			proposal.prompt,
			'',
			t( 'AI response:' ),
			answer,
		].join( '\r\n' );
		return `mailto:${ SUPPORT_EMAIL }?subject=${ encodeURIComponent( t( 'WP Recipe Maker AI Assistant Template Example' ) ) }&body=${ encodeURIComponent( body ) }`;
	};

	const changedSince = pending && pending.draftDoc !== doc;

	let body;
	if ( 'locked' === access.status ) {
		body = (
			<div className="wprm-te-ai-locked">
				<p>{ t( 'Describe a change in your own words, like "make the buttons outlined", and the AI makes it in this template. You look at the result before anything changes.' ) }</p>
				<p><span className="wprm-te-plan wprm-te-plan-elite">{ t( 'Elite' ) }</span> { t( 'Asking AI is part of the Elite Bundle.' ) }</p>
				<a href={ DOCS_URL } target="_blank" rel="noopener noreferrer">{ t( 'Learn more about the AI Assistant' ) } <Icon name="external" size={ 14 } /></a>
			</div>
		);
	} else if ( 'off' === access.status ) {
		body = (
			<div className="wprm-te-ai-locked">
				<p>{ t( 'The AI Assistant is switched off on this site.' ) }</p>
				<a href="admin.php?page=wprm_ai_assistant">{ t( 'Switch it on on the AI Assistant page' ) }</a>
			</div>
		);
	} else {
		body = (
			<>
				{ ! conversation.turns.length && (
					<div className="wprm-te-ai-intro">
						<p>{ t( 'Describe a change in your own words. The result shows on the canvas first: nothing changes in your draft until you keep it, and readers see it only after you publish.' ) }</p>
						<p className="wprm-te-muted">{ t( 'For example: "Make Pin and Save outlined, so Print stands out" or "Put the times in one row".' ) }</p>
					</div>
				) }
				<ol className="wprm-te-ai-turns" aria-live="polite">
					{ conversation.turns.map( ( turn ) => {
						const isPending = pending && turn.proposal === pending;
						return (
							<li key={ turn.id } className="wprm-te-ai-turn">
								<p className="wprm-te-ai-ask">
									{ turn.about && <span className="wprm-te-ai-about-small">{ t( 'About: %name%', { name: turn.about } ) }</span> }
									{ turn.prompt }
								</p>
								{ 'busy' === turn.status && <p className="wprm-te-ai-answer" role="status"><span className="wprm-te-spinner" aria-hidden="true" /> { t( 'Working on it… This takes up to a minute.' ) }</p> }
								{ 'failed' === turn.status && (
									<div className="wprm-te-ai-answer is-error">
										{ turn.failure ? <RequestFailureInline failure={ turn.failure } onRetry={ () => retry( turn ) } /> : <p>{ t( 'The AI could not be reached. Try again.' ) }</p> }
										{ ! turn.failure && <button type="button" className="button button-compact" onClick={ () => retry( turn ) }>{ t( 'Try again' ) }</button> }
									</div>
								) }
								{ 'rejected' === turn.status && <p className="wprm-te-ai-answer is-error">{ turn.message }</p> }
								{ 'done' === turn.status && (
									<div className="wprm-te-ai-answer">
										{ isPending && <p className="wprm-te-ai-state">{ t( 'Shown on the canvas, not saved anywhere yet:' ) }</p> }
										{ 'kept' === turn.outcome && <p className="wprm-te-ai-state">{ t( 'Kept in your draft:' ) }</p> }
										{ 'discarded' === turn.outcome && <p className="wprm-te-ai-state">{ t( 'Discarded:' ) }</p> }
										{ ! isPending && ! turn.outcome && <p className="wprm-te-ai-state">{ t( 'Built on by the next question:' ) }</p> }
										{ turn.summary ? <p>{ turn.summary }</p> : <p>{ t( 'The AI made a change without describing it.' ) }</p> }
										{ turn.warnings && turn.warnings.length > 0 && (
											<details className="wprm-te-ai-notes">
												<summary>{ tn( turn.warnings.length, '%count% note from the AI', '%count% notes from the AI' ) }</summary>
												<ul>{ turn.warnings.map( ( warning, index ) => <li key={ index }>{ warning }</li> ) }</ul>
											</details>
										) }
									</div>
								) }
							</li>
						);
					} ) }
				</ol>
				{ pending && (
					<div className="wprm-te-ai-result">
						{ changedSince && <p className="wprm-te-muted">{ t( 'Your draft changed after you asked. Keeping replaces that change too; undo takes it back.' ) }</p> }
						<div className="wprm-te-ai-actions">
							<button type="button" className="button button-primary button-compact" onClick={ keep }>{ t( 'Keep' ) }</button>
							<button type="button" className="button button-compact" onClick={ discard }>{ t( 'Discard' ) }</button>
							<button type="button" className="button-link" aria-expanded={ showCode } onClick={ () => setShowCode( ! showCode ) }>{ showCode ? t( 'Hide the code change' ) : t( 'Show the code change' ) }</button>
						</div>
						{ showCode && (
							<div className="wprm-te-ai-code">
								<CodeChange title={ t( 'HTML' ) } before={ pending.base.html } after={ pending.html } />
								<CodeChange title={ t( 'CSS' ) } before={ pending.base.css } after={ pending.css } />
							</div>
						) }
					</div>
				) }
				{ conversation.turns.some( ( turn ) => turn.proposal ) && (
					feedback ? (
						<div className="wprm-te-ai-feedback" role="group" aria-label={ t( 'Send us the example' ) }>
							<p>{ t( 'Asking AI is still new and we are improving it. Your email program opens with a message to our support team holding your question, the template name and the full AI answer. Nothing is sent until you send that email.' ) }</p>
							<a className="button button-compact" href={ mailto() }>{ t( 'Open the email' ) }</a>
							<button type="button" className="button-link" onClick={ () => setFeedback( false ) }>{ t( 'Cancel' ) }</button>
						</div>
					) : (
						<button type="button" className="button-link wprm-te-ai-feedback-link" onClick={ () => setFeedback( true ) }>{ t( 'Not happy with the result? Send us the example' ) }</button>
					)
				) }
			</>
		);
	}

	return (
		<aside className="wprm-te-side wprm-te-ai" aria-label={ t( 'Ask AI' ) }>
			<div className="wprm-te-side-header">
				<Icon name="sparkles" />
				<h2>{ t( 'Ask AI' ) }</h2>
				<button type="button" className="wprm-te-icon-button" aria-label={ t( 'Close Ask AI' ) } onClick={ onClose }><Icon name="close" /></button>
			</div>
			<div className="wprm-te-side-body" ref={ list }>{ body }</div>
			{ 'ready' === access.status && (
				<form className="wprm-te-ai-form" onSubmit={ ( event ) => {
					event.preventDefault();
					send();
				} }>
					{ aboutInfo && ! pending && (
						<span className="wprm-te-chip wprm-te-ai-about">
							{ t( 'About: %name%', { name: aboutInfo.name } ) }
							<button type="button" className="wprm-te-icon-button" aria-label={ t( 'Ask about the whole template instead of %name%', { name: aboutInfo.name } ) } onClick={ () => {
								setAbout( null );
								select( null );
							} }><Icon name="close" size={ 12 } /></button>
						</span>
					) }
					<label className="screen-reader-text" htmlFor="wprm-te-ai-prompt">{ pending ? t( 'Ask for another change' ) : t( 'Describe the change you want' ) }</label>
					<textarea
						id="wprm-te-ai-prompt"
						rows="2"
						value={ prompt }
						disabled={ busy }
						placeholder={ pending ? t( 'Ask for another change…' ) : t( 'Describe the change you want…' ) }
						onChange={ ( event ) => setPrompt( event.target.value ) }
						onKeyDown={ ( event ) => {
							if ( 'Enter' === event.key && ! event.shiftKey && ! event.nativeEvent.isComposing ) {
								event.preventDefault();
								send();
							}
						} }
					/>
					<div className="wprm-te-ai-send">
						<span className="wprm-te-muted">{ access.cost ? tn( access.cost, 'Uses %count% AI credit', 'Uses %count% AI credits' ) : '' }</span>
						<button type="submit" className="button button-primary button-compact" disabled={ busy || ! prompt.trim() }>{ t( 'Ask' ) }</button>
					</div>
				</form>
			) }
		</aside>
	);
}
