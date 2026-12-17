/**
 * Review changes (mockup d4a): what readers see now and after publishing, what changes for them,
 * where it goes live (with places to leave out and a separate copy for some places), the site
 * styles it changes, and Publish / Keep as draft / Discard the draft. Publishing sends back the
 * review's key, so it does exactly what this dialog showed or is refused with the new review.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';

import Api from '../../api';
import { t, tn } from '../../i18n';
import { placeName, placeWithCount, summarizePlaces } from '../../schema/places';
import { publicationDescription, readerChanges } from '../../schema/changes';
import { contentFrom } from '../../state/editor';
import RequestFailureInline from 'Shared/RequestFailureInline';
import Dialog from '../Dialog';
import Compare from './Compare';
import Icon from '../Icon';
import { useEditor } from '../editor/context';

/**
 * Whether the review was made from another draft than the one the editor has: saved in another
 * window since, published or thrown away there, or started there.
 *
 * @param {object|false} reviewed Draft the review shows.
 * @param {object|null} mine Draft the editor has (generation and revision).
 * @return {boolean} Whether they differ.
 */
export function otherDraft( reviewed, mine ) {
	if ( ! reviewed && ! mine ) {
		return false;
	}
	if ( ! reviewed || ! mine ) {
		return true;
	}
	return reviewed.generation !== mine.generation || Number( reviewed.revision ) !== Number( mine.revision );
}

/**
 * Words for where a place goes after publishing.
 *
 * @param {object} effect Effect from the review.
 * @param {string} slug Template slug.
 * @param {object} names Slug => template name.
 * @param {object} placeById Place id => place.
 * @return {string} Words.
 */
function effectDetail( effect, slug, names, placeById ) {
	const after = effect.after.template;
	const nameOf = ( value ) => ( '@template' === value || value === slug ? t( 'this template' ) : names[ value ] || value );
	if ( effect.after.follows ) {
		const followed = placeById[ effect.after.follows ];
		return t( 'Follows %place%, so it shows %template%', { place: followed ? placeName( followed ) : effect.after.follows, template: nameOf( after ) } );
	}
	if ( '@template' === after || after === slug ) {
		return effect.before.template && effect.before.template !== slug ? t( 'Shows this template instead of %template%', { template: nameOf( effect.before.template ) } ) : t( 'Shows this template' );
	}
	return t( 'Shows %template%', { template: nameOf( after ) } );
}

/**
 * The posts and saved roundup lists that name the template themselves. They show it whatever the
 * places say, so an edit in place reaches them, and an own version or a separate copy does not.
 *
 * @param {object} props { direct: { posts, lists, partial }, reaches: whether the edit reaches them, name }.
 * @return {JSX.Element|null} List.
 */
export function DirectReferences( { direct, reaches, name } ) {
	if ( ! direct || ( ! direct.posts.length && ! direct.lists.length && ! direct.partial ) ) {
		return null;
	}
	const count = direct.posts.length + direct.lists.length;
	return (
		<div className="wprm-te-review-direct">
			{ count > 0 && (
				<p className="wprm-te-muted">
					{ reaches
						? tn( count, 'This post or list chooses this template itself, so it gets the change too:', 'These posts and lists choose this template themselves, so they get the change too:' )
						: tn( count, 'This post or list chooses %name% itself, so it keeps showing %name% as it is now:', 'These posts and lists choose %name% themselves, so they keep showing %name% as it is now:', { name } ) }
				</p>
			) }
			<ul className="wprm-te-review-list">
				{ direct.posts.map( ( post ) => (
					<li key={ `post-${ post.id }` }>
						<Icon name={ reaches ? 'check' : 'more' } size={ 14 } />
						<span>
							<strong>{ post.url ? <a href={ post.url } target="_blank" rel="noopener noreferrer">{ post.title }</a> : post.title }</strong>
							<small>{ 'publish' === post.status ? t( 'Post' ) : t( 'Post, not published' ) }</small>
						</span>
					</li>
				) ) }
				{ direct.lists.map( ( list ) => (
					<li key={ `list-${ list.id }` }>
						<Icon name={ reaches ? 'check' : 'more' } size={ 14 } />
						<span>
							<strong>{ list.editUrl ? <a href={ list.editUrl } target="_blank" rel="noopener noreferrer">{ list.title }</a> : list.title }</strong>
							<small>{ list.whole ? t( 'Saved roundup list' ) : t( 'Saved roundup list, for some of its items' ) }</small>
						</span>
					</li>
				) ) }
			</ul>
			{ direct.partial && <p className="wprm-te-muted">{ t( 'There are too many posts to check them all here, so more posts may choose it.' ) }</p> }
		</div>
	);
}

/**
 * What changes for readers, one line each (Review changes, and "Your draft" in the history).
 *
 * @param {object} props { lines (from readerChanges), className, action: ( line ) => what to show
 *                       at the end of a line }.
 * @return {JSX.Element} List.
 */
export function ChangeList( { lines, className = '', action = null } ) {
	return (
		<ul className={ `wprm-te-review-list${ className ? ' ' + className : '' }` }>
			{ lines.map( ( line, index ) => (
				<li key={ index }>
					<Icon name="check" size={ 14 } />
					<span>
						<strong>{ line.title }</strong>
						<small>
							{ 'color' === line.type && <><i className="wprm-te-swatch" style={ { background: line.from } } /> <i className="wprm-te-swatch" style={ { background: line.to } } /> </> }
							{ line.detail }
						</small>
					</span>
					{ action && action( line ) }
				</li>
			) ) }
		</ul>
	);
}

/**
 * The review dialog.
 *
 * @param {object} props { onClose, onPublished, onDiscarded }.
 * @return {JSX.Element} Dialog.
 */
export default function ReviewDialog( { onClose, onPublished, onDiscarded } ) {
	const editor = useEditor();
	const { opened, content, overview, state } = editor;
	const slug = opened.template.slug;
	const [ review, setReview ] = useState( null );
	const [ failure, setFailure ] = useState( null );
	const [ notice, setNotice ] = useState( null );
	const [ busy, setBusy ] = useState( false );
	const [ publishing, setPublishing ] = useState( false );
	const [ override, setOverride ] = useState( null ); // Place id => value, or null for the draft's own.
	const [ separate, setSeparate ] = useState( null ); // { name, places: [ ids ] } for a separate copy.
	const [ discarding, setDiscarding ] = useState( false );
	const [ showFollowers, setShowFollowers ] = useState( false );
	const [ leftOut, setLeftOut ] = useState( {} ); // Place id => effect, for places left out.

	const names = useMemo( () => Object.fromEntries( ( overview.templates || [] ).map( ( template ) => [ template.slug, template.name ] ) ), [ overview.templates ] );
	const shortcodes = overview.shortcodes || null;
	// Everything the dialog shows and publishes comes from one review result of the server: the
	// draft (identity, revision and content), the template as it is now, the places and the key
	// that binds them. Nothing is taken from the editor's own copy.
	const reviewed = useMemo( () => ( review && review.draft ? contentFrom( review.draft, shortcodes ) : null ), [ review ] );
	const before = useMemo( () => ( review ? contentFrom( review.template, shortcodes ) : null ), [ review ] );
	const lines = useMemo( () => ( review && reviewed ? readerChanges( review.template, reviewed, shortcodes ? { shortcodes } : {} ) : [] ), [ review, reviewed ] );
	const latest = useRef( 0 );
	const stateRef = useRef( state );
	stateRef.current = state;

	const reviewArgs = () => {
		if ( separate ) {
			return { separateCopy: true, places: Object.fromEntries( separate.places.map( ( id ) => [ id, '@template' ] ) ) };
		}
		return override ? { places: override } : {};
	};

	// A review of another draft than the editor's goes to the conflict window instead: the person
	// chooses between the two versions first.
	const accept = ( data, args ) => {
		if ( otherDraft( data.draft, stateRef.current.draft ) ) {
			onClose();
			editor.dispatch( { type: 'conflict', conflict: data.draft ? { kind: 'changed', theirs: data.draft } : { kind: 'gone' } } );
			return;
		}
		setReview( { ...data, args } );
	};

	const load = () => {
		latest.current += 1;
		const request = latest.current;
		const args = reviewArgs();
		setBusy( true );
		setFailure( null );
		return editor.sync.flush().then( ( flushed ) => {
			if ( request !== latest.current ) {
				return null;
			}
			if ( ! flushed ) {
				setBusy( false );
				setFailure( { message: t( 'Your last changes are not saved yet, so they cannot be reviewed.' ), retryOnly: true } );
				return null;
			}
			return Api.review( slug, args ).then( ( result ) => {
				// Only the latest request counts: an older, slower answer is ignored.
				if ( request !== latest.current ) {
					return;
				}
				setBusy( false );
				if ( result.ok ) {
					accept( result.data, args );
				} else {
					setFailure( result );
				}
			} );
		} );
	};

	useEffect( () => {
		load();
	}, [ JSON.stringify( override ), JSON.stringify( separate && separate.places ) ] );

	const publish = () => {
		if ( ! review || busy || failure || JSON.stringify( review.args || {} ) !== JSON.stringify( reviewArgs() ) ) {
			return;
		}
		setBusy( true );
		setPublishing( true );
		setNotice( null );
		// Exactly what this review showed: its draft revision, its template revision, its places
		// and its key. Anything else is refused by the server with the review as it is now.
		const args = review.args || {};
		Api.publish( slug, {
			reviewKey: review.reviewKey,
			generation: review.draft ? review.draft.generation : '',
			draftRevision: review.draft ? review.draft.revision : 0,
			templateRevision: review.template.revision,
			places: args.places || null,
			expectedPlaces: review.places.expected,
			expectedSiteStyles: review.siteStyles.expected,
			separateCopy: !! args.separateCopy,
			name: separate ? separate.name : '',
			description: publicationDescription( lines ),
		} ).then( ( result ) => {
			setBusy( false );
			setPublishing( false );
			if ( result.ok ) {
				onPublished( result.data, { places: review.places.effects, lines } );
				return;
			}
			if ( 'wprm_template_review_changed' === result.code && result.data && result.data.review ) {
				setNotice( result.message );
				accept( result.data.review, args );
				return;
			}
			if ( [ 'wprm_template_places_changed', 'wprm_template_site_styles_changed', 'wprm_template_draft_conflict', 'wprm_template_stale', 'wprm_template_base_changed', 'wprm_template_no_draft' ].includes( result.code ) ) {
				// Never a silent success: the review is made again from what is there now.
				setNotice( result.message || t( 'Something changed since you looked at the review. Look at the changes again.' ) );
				setReview( null );
				load();
				return;
			}
			setFailure( result );
		} );
	};

	const discard = () => {
		setBusy( true );
		Api.discardDraft( slug, { generation: state.draft ? state.draft.generation : '', revision: state.draft ? state.draft.revision : 0 } ).then( ( result ) => {
			setBusy( false );
			if ( result.ok ) {
				onDiscarded();
			} else {
				setDiscarding( false );
				setFailure( result );
			}
		} );
	};

	const keepTheirs = () => {
		// Keep the draft on top of the template as it is now.
		setBusy( true );
		Api.rebaseDraft( slug, {
			generation: review.draft.generation,
			revision: review.draft.revision,
			base: { localTemplateId: review.template.localTemplateId, revision: review.template.revision, fingerprint: review.template.fingerprint },
		} ).then( ( result ) => {
			setBusy( false );
			if ( result.ok ) {
				editor.dispatch( { type: 'saved', draft: result.data, signature: state.saved } );
				load();
			} else {
				setFailure( result );
			}
		} );
	};

	// Publish is only offered for a review the server made for exactly what the window shows now:
	// the same mode (this template or a separate copy) and the same places. After a failed or
	// unfinished refresh the old review is still on screen, but Publish stays off until Retry
	// brings a review of the current choice.
	const current = !! review && ! busy && ! failure && JSON.stringify( review.args || {} ) === JSON.stringify( reviewArgs() );
	const stale = !! review && ! current && ! busy;

	const changes = review ? review.places.changes : {};
	// Places the person left out stay listed (unticked) so they can be ticked again: the review
	// of the remaining places no longer names them.
	const effects = review ? [ ...review.places.effects, ...Object.values( leftOut ).filter( ( effect ) => ! review.places.effects.some( ( other ) => other.id === effect.id ) ) ] : [];
	const counts = review ? review.recipeCounts : null;
	// Ticked as asked: what the person clicked shows at once, while the review is made again.
	const direct = ( effect ) => Object.prototype.hasOwnProperty.call( override || changes, effect.id );
	const placeById = Object.fromEntries( ( overview.places || [] ).map( ( place ) => [ place.id, place ] ) );
	// The places that already show the template, from the same review result (not from when the
	// editor opened), without the ones the review changes and the ones this site's plan leaves out.
	const showing = ( review && review.places.showing ? review.places.showing : [] ).filter( ( id ) => ! effects.some( ( effect ) => effect.id === id ) && ( ! placeById[ id ] || false !== placeById[ id ].available ) );
	// Keep choices from More places visible, even after unticking them in the copy review.
	const typePlaces = ( overview.places || [] ).filter( ( place ) => place.templateType === opened.template.type && false !== place.available && (
		false !== place.shownInSettings || ( opened.places || [] ).includes( place.id ) || ( separate && separate.initialPlaces.includes( place.id ) )
	) );
	const styleEffects = review && review.siteStyles && review.siteStyles.effects ? review.siteStyles.effects : { templates: [], notAffected: [] };
	const nothingToPublish = review && ! review.draft;
	const named = review && review.places.direct ? review.places.direct : null;
	const directCount = named ? named.posts.length + named.lists.length + ( named.partial ? 1 : 0 ) : 0;

	// Places that only follow another place and are not changed themselves.
	const isFollower = ( effect ) => ! direct( effect ) && ! leftOut[ effect.id ] && effect.after.follows && ! ( review.places.defaults && Object.prototype.hasOwnProperty.call( review.places.defaults, effect.id ) ) && ! effect.breaksFollow && ! Object.keys( effect.languages || {} ).length;
	const followers = effects.filter( isFollower );
	// A separate copy: places that show it only because they follow a ticked place.
	const separateFollowers = separate ? effects.filter( ( effect ) => ! separate.places.includes( effect.id ) ) : [];

	const toggleEffect = ( effect, on ) => {
		const next = { ...( override || changes ) };
		if ( on ) {
			next[ effect.id ] = '@template';
		} else {
			delete next[ effect.id ];
			setLeftOut( { ...leftOut, [ effect.id ]: effect } );
		}
		setOverride( next );
	};

	const startSeparate = () => {
		const preselect = effects.filter( ( effect ) => direct( effect ) ).map( ( effect ) => effect.id );
		const candidates = preselect.length ? preselect : ( review && review.places.showing ? review.places.showing : [] );
		const places = candidates.filter( ( id ) => placeById[ id ] && placeById[ id ].templateType === opened.template.type && false !== placeById[ id ].available );
		setSeparate( { name: t( '%name% (copy)', { name: content.name || opened.template.name } ), places, initialPlaces: places } );
	};

	const actions = discarding ? (
		<>
			<span className="wprm-te-dialog-actions-text">{ t( 'Throw away every change in this draft? Readers keep seeing what they see now.' ) }</span>
			<button type="button" className="button button-compact" onClick={ () => setDiscarding( false ) }>{ t( 'Keep the draft' ) }</button>
			<button type="button" className="button button-compact wprm-te-danger" disabled={ busy } onClick={ discard }>{ t( 'Discard the draft' ) }</button>
		</>
	) : (
		<>
			<button type="button" className="button button-primary" disabled={ ! current || nothingToPublish } onClick={ publish }>{ publishing ? t( 'Publishing…' ) : t( 'Publish' ) }</button>
			<button type="button" className="button" onClick={ onClose }>{ t( 'Keep as draft' ) }</button>
			{ state.draft && <button type="button" className="button-link wprm-te-discard-link" onClick={ () => setDiscarding( true ) }>{ t( 'Discard the draft…' ) }</button> }
			<span className="wprm-te-dialog-actions-text">{ t( 'After publishing you get "View recipe post" and "Undo this publication".' ) }</span>
		</>
	);

	return (
		<Dialog title={ separate ? t( 'Publish as a separate copy' ) : t( 'Review changes' ) } onClose={ onClose } size="large" className="wprm-te-review" actions={ actions }>
			{ notice && <div className="wprm-te-notice is-warning" role="alert"><Icon name="warning" /><span>{ notice }</span></div> }
			{ failure && failure.retryOnly && (
				<div className="wprm-te-notice is-warning" role="alert">
					<Icon name="warning" />
					<span>{ failure.message }</span>
					<button type="button" className="button button-compact" onClick={ () => {
						editor.sync.retry();
						load();
					} }>{ t( 'Try again' ) }</button>
				</div>
			) }
			{ failure && ! failure.retryOnly && <RequestFailureInline failure={ failure.failure || failure } lead={ review ? t( 'The review could not be updated for what you chose: %reason%' ) : t( 'The review could not be made: %reason%' ) } onRetry={ load } /> }
			{ stale && <p className="wprm-te-review-stale" role="status">{ t( 'What you see below is the review of your earlier choice. Publish stays off until the review of your current choice is ready: use Try again.' ) }</p> }
			{ review && review.baseChanged && ! separate && (
				<div className="wprm-te-notice is-warning" role="alert">
					<Icon name="warning" />
					<span>{ t( 'This template was published by someone else after you started your draft. Publishing yours replaces their changes.' ) }</span>
					<button type="button" className="button button-compact" onClick={ startSeparate }>{ t( 'Publish mine as a separate copy' ) }</button>
					<button type="button" className="button button-compact" onClick={ keepTheirs }>{ t( 'Replace theirs with mine' ) }</button>
				</div>
			) }
			{ review && reviewed && (
				<Compare
					key={ `${ review.reviewKey }` }
					cards={ [
						{ title: t( 'Readers see this now' ), slug, canvasUrl: opened.canvasUrl, doc: before.doc, content: before, siteStyles: {}, recipeId: editor.recipes.chosen, place: editor.place },
						{ title: t( 'After publishing' ), slug, canvasUrl: opened.canvasUrl, doc: reviewed.doc, content: reviewed, siteStyles: reviewed.siteStyles, recipeId: editor.recipes.chosen, place: editor.place },
					] }
				/>
			) }
			<div className="wprm-te-review-columns">
				<section>
					<h3>{ t( 'What changes for readers' ) }</h3>
					{ ! lines.length && <p className="wprm-te-muted">{ t( 'The template itself does not change.' ) }</p> }
					<ChangeList lines={ lines } />
				</section>
				<section>
					<h3>{ separate ? t( 'Where the separate copy is used' ) : t( 'Where it goes live' ) }</h3>
					{ separate && (
						<div className="wprm-te-review-separate">
							<label className="wprm-te-field">
								<span>{ t( 'Name of the copy' ) }</span>
								<input type="text" className="wprm-te-input" value={ separate.name } onChange={ ( event ) => setSeparate( { ...separate, name: event.target.value } ) } />
							</label>
							<p className="wprm-te-muted">{ t( 'The copy gets your changes. The original stays as it is in every place not listed here.' ) }</p>
							<ul className="wprm-te-review-list">
								{ typePlaces.map( ( place ) => (
									<li key={ place.id }>
										<label className="wprm-te-check">
											<input type="checkbox" checked={ separate.places.includes( place.id ) } onChange={ ( event ) => setSeparate( { ...separate, places: event.target.checked ? [ ...separate.places, place.id ] : separate.places.filter( ( id ) => id !== place.id ) } ) } />
											<span><strong>{ placeWithCount( place, counts ) }</strong></span>
										</label>
									</li>
								) ) }
							</ul>
							{ review && separateFollowers.length > 0 && (
								<>
									<p className="wprm-te-muted">{ t( 'These places follow a place you ticked, so they show the copy too:' ) }</p>
									<ul className="wprm-te-review-list">
										{ separateFollowers.map( ( effect ) => (
											<li key={ effect.id }>
												<Icon name="check" size={ 14 } />
												<span><strong>{ placeWithCount( effect, counts ) }</strong><small>{ effectDetail( effect, slug, names, placeById ) }</small></span>
											</li>
										) ) }
									</ul>
								</>
							) }
							{ review && <DirectReferences direct={ review.places.direct } reaches={ false } name={ opened.template.name } /> }
							<button type="button" className="button-link" onClick={ () => setSeparate( null ) }>{ t( 'Publish to this template instead' ) }</button>
						</div>
					) }
					{ ! separate && (
						<>
							{ review && review.ownVersion && review.template.needsOwnVersion && <p className="wprm-te-muted">{ t( '%name% comes with the plugin, so publishing saves your own version of it and uses that in the places below.', { name: opened.template.name } ) }</p> }
							{ ! effects.length && ! showing.length && review && ! directCount && <p className="wprm-te-muted">{ t( 'This template is not used anywhere yet, so readers see no difference. Choose where it is used with "Used for".' ) }</p> }
							<ul className="wprm-te-review-list">
								{ showing.map( ( id ) => placeById[ id ] && (
									<li key={ id }>
										<Icon name="check" size={ 14 } />
										<span><strong>{ placeWithCount( placeById[ id ], counts ) }</strong><small>{ t( 'Already uses this template' ) }</small></span>
									</li>
								) ) }
								{ effects.filter( ( effect ) => ! isFollower( effect ) ).map( ( effect ) => {
									const languages = Object.keys( effect.languages || {} );
									const tickable = direct( effect ) || leftOut[ effect.id ] || ( review.places.defaults && Object.prototype.hasOwnProperty.call( review.places.defaults, effect.id ) );
									return (
										<li key={ effect.id }>
											{ tickable ? (
												<label className="wprm-te-check">
													<input type="checkbox" checked={ direct( effect ) } onChange={ ( event ) => toggleEffect( effect, event.target.checked ) } />
													<span>
														<strong>{ placeWithCount( effect, counts ) }</strong>
														<small>{ direct( effect ) ? effectDetail( effect, slug, names, placeById ) : t( 'Left out: keeps showing %template%', { template: names[ effect.before.template ] || effect.before.template } ) }</small>
													</span>
												</label>
											) : (
												<>
													<Icon name="check" size={ 14 } />
													<span>
														<strong>{ placeWithCount( effect, counts ) }</strong>
														<small>{ effectDetail( effect, slug, names, placeById ) }</small>
													</span>
												</>
											) }
											{ effect.breaksFollow && <small className="wprm-te-review-warning">{ t( 'No longer follows the place it followed.' ) }</small> }
											{ languages.length > 0 && <small className="wprm-te-review-warning">{ t( 'Not for these languages, which keep their own choice: %languages%', { languages: languages.join( ', ' ) } ) }</small> }
										</li>
									);
								} ) }
								{ followers.length > 0 && (
									<li>
										<Icon name="check" size={ 14 } />
										<span>
											<strong>{ summarizePlaces( followers ) }</strong>
											<small>{ t( 'These follow the places above, so they change with them.' ) }</small>
											{ showFollowers && (
												<ul className="wprm-te-review-followers">
													{ followers.map( ( effect ) => <li key={ effect.id }>{ placeName( effect ) }: { effectDetail( effect, slug, names, placeById ) }</li> ) }
												</ul>
											) }
											<button type="button" className="button-link" aria-expanded={ showFollowers } onClick={ () => setShowFollowers( ! showFollowers ) }>{ showFollowers ? t( 'Show less' ) : t( 'Show each place' ) }</button>
										</span>
									</li>
								) }
							</ul>
							{ review && <DirectReferences direct={ review.places.direct } reaches={ ! review.ownVersion } name={ opened.template.name } /> }
							{ typePlaces.length > 0 && review && <button type="button" className="button-link" onClick={ startSeparate }>{ t( 'Use a separate copy for some places only' ) }</button> }
						</>
					) }
					{ ( styleEffects.templates.length > 0 || styleEffects.notAffected.length > 0 ) && (
						<>
							<h3>{ t( 'Site styles' ) }</h3>
							<ul className="wprm-te-review-list">
								{ styleEffects.templates.map( ( entry ) => (
									<li key={ entry.slug }><Icon name="check" size={ 14 } /><span><strong>{ entry.name }</strong><small>{ t( 'Changes with your site styles' ) }</small></span></li>
								) ) }
								{ styleEffects.notAffected.map( ( entry ) => (
									<li key={ entry.slug }>
										<Icon name="more" size={ 14 } />
										<span>
											<strong>{ entry.name }</strong>
											<small>{ { 'opted-out': t( 'Keeps its own look: it does not follow site styles' ), 'own-value': t( 'Keeps its own value' ), 'not-available': t( 'Needs another plan' ) }[ entry.reason ] || entry.reason }</small>
										</span>
									</li>
								) ) }
							</ul>
						</>
					) }
				</section>
			</div>
			{ nothingToPublish && <p className="wprm-te-muted">{ t( 'There is nothing to publish: this template has no draft.' ) }</p> }
			{ ! review && ! failure && <p role="status">{ t( 'Getting the review ready…' ) }</p> }
		</Dialog>
	);
}
