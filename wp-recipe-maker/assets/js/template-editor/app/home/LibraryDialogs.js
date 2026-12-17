/**
 * Library dialogs: a new blank template, duplicate, rename, export and delete. No alert, confirm
 * or prompt: each is a dialog with its own field and buttons.
 */
import React, { useEffect, useRef, useState } from 'react';
import RequestFailureInline from 'Shared/RequestFailureInline';

import Api from '../../api';
import { exportJson } from '../../api/actions';
import { newSession } from '../../state/useDraftSync';
import { t, T } from '../../i18n';
import { placeName } from '../../schema/places';
import Dialog from '../Dialog';
import Icon from '../Icon';

export const TYPE_NAMES = {
	recipe: T( 'Recipe card' ),
	snippet: T( 'Top-of-post buttons' ),
	roundup: T( 'Roundup item' ),
	favorites: T( 'Favorites card' ),
};

/**
 * Start from a blank template.
 *
 * @param {object} props { type, onClose, onCreated }.
 * @return {JSX.Element} Dialog.
 */
export function NewTemplateDialog( { type: initialType = 'recipe', onClose, onCreated } ) {
	const [ name, setName ] = useState( '' );
	const [ type, setType ] = useState( initialType );
	const [ failure, setFailure ] = useState( null );
	const [ busy, setBusy ] = useState( false );
	// Kept for retries after a failure, so a lost answer never leaves two new templates.
	const attempt = useRef( newSession() );
	const create = ( event ) => {
		event.preventDefault();
		if ( ! name.trim() ) {
			return;
		}
		setBusy( true );
		Api.create( name.trim(), type, null, attempt.current ).then( ( result ) => {
			setBusy( false );
			if ( result.ok ) {
				onCreated( result.data.slug );
			} else {
				setFailure( result );
			}
		} );
	};
	return (
		<Dialog
			title={ t( 'Start from a blank template' ) }
			onClose={ onClose }
			size="small"
			actions={ (
				<>
					<button type="submit" form="wprm-te-new-template" className="button button-primary" disabled={ busy || ! name.trim() }>{ t( 'Create and edit' ) }</button>
					<button type="button" className="button" onClick={ onClose }>{ t( 'Cancel' ) }</button>
				</>
			) }
		>
			<form id="wprm-te-new-template" onSubmit={ create } className="wprm-te-form">
				<label className="wprm-te-field">
					<span>{ t( 'Name' ) }</span>
					<input type="text" className="wprm-te-input" autoFocus value={ name } onChange={ ( event ) => setName( event.target.value ) } />
				</label>
				<label className="wprm-te-field">
					<span>{ t( 'What it is for' ) }</span>
					<select className="wprm-te-select" value={ type } onChange={ ( event ) => setType( event.target.value ) }>
						{ Object.entries( TYPE_NAMES ).map( ( [ value, label ] ) => <option key={ value } value={ value }>{ t( label ) }</option> ) }
					</select>
				</label>
				<p className="wprm-te-muted">{ t( 'The new template is used nowhere until you choose where.' ) }</p>
				{ failure && <RequestFailureInline failure={ failure.failure || failure } /> }
			</form>
		</Dialog>
	);
}

/**
 * Duplicate a template.
 *
 * @param {object} props { template, onClose, onDuplicated }.
 * @return {JSX.Element} Dialog.
 */
export function DuplicateDialog( { template, onClose, onDuplicated } ) {
	const [ name, setName ] = useState( t( '%name% (copy)', { name: template.name } ) );
	const [ failure, setFailure ] = useState( null );
	const [ busy, setBusy ] = useState( false );
	const duplicate = ( event ) => {
		event.preventDefault();
		setBusy( true );
		Api.duplicate( template.slug, name.trim() ).then( ( result ) => {
			setBusy( false );
			if ( result.ok ) {
				onDuplicated( result.data.slug );
			} else {
				setFailure( result );
			}
		} );
	};
	return (
		<Dialog
			title={ t( 'Duplicate %name%', { name: template.name } ) }
			onClose={ onClose }
			size="small"
			actions={ (
				<>
					<button type="submit" form="wprm-te-duplicate" className="button button-primary" disabled={ busy || ! name.trim() }>{ t( 'Duplicate' ) }</button>
					<button type="button" className="button" onClick={ onClose }>{ t( 'Cancel' ) }</button>
				</>
			) }
		>
			<form id="wprm-te-duplicate" onSubmit={ duplicate } className="wprm-te-form">
				<label className="wprm-te-field">
					<span>{ t( 'Name of the copy' ) }</span>
					<input type="text" className="wprm-te-input" autoFocus value={ name } onChange={ ( event ) => setName( event.target.value ) } />
				</label>
				<p className="wprm-te-muted">{ t( 'The copy is the template as readers see it now, without a draft. It is used nowhere until you choose where.' ) }</p>
				{ failure && <RequestFailureInline failure={ failure.failure || failure } /> }
			</form>
		</Dialog>
	);
}

/**
 * Rename a template of the site. With a draft open, the name goes into the draft; without one, a
 * draft with only the new name is made and published.
 *
 * @param {object} props { template, onClose, onRenamed }.
 * @return {JSX.Element} Dialog.
 */
export function RenameDialog( { template, onClose, onRenamed } ) {
	const [ name, setName ] = useState( template.name );
	const [ failure, setFailure ] = useState( null );
	const [ busy, setBusy ] = useState( false );
	const [ opened, setOpened ] = useState( null );

	useEffect( () => {
		Api.open( template.slug ).then( ( result ) => ( result.ok ? setOpened( result.data ) : setFailure( result ) ) );
	}, [] );

	const rename = async ( event ) => {
		event.preventDefault();
		if ( ! opened || ! name.trim() ) {
			return;
		}
		setBusy( true );
		const source = opened.draft || opened.template;
		const body = {
			content: { name: name.trim(), html: source.html, css: source.css, fonts: source.fonts || [], places: opened.draft ? opened.draft.places || {} : {}, siteStyles: opened.draft ? opened.draft.siteStyles || {} : {} },
			session: newSession(),
			generation: opened.draft ? opened.draft.generation : '',
			revision: opened.draft ? opened.draft.revision : 0,
		};
		if ( ! opened.draft ) {
			body.base = { localTemplateId: opened.template.localTemplateId, revision: opened.template.revision, fingerprint: opened.template.fingerprint };
		}
		const saved = await Api.saveDraft( template.slug, body );
		if ( ! saved.ok ) {
			setBusy( false );
			setFailure( saved );
			return;
		}
		if ( opened.draft ) {
			setBusy( false );
			onRenamed( { draft: true } );
			return;
		}
		const review = await Api.review( template.slug, { places: {} } );
		const published = review.ok ? await Api.publish( template.slug, {
			reviewKey: review.data.reviewKey,
			generation: saved.data.generation,
			draftRevision: saved.data.revision,
			templateRevision: review.data.template.revision,
			places: {},
			expectedPlaces: {},
			expectedSiteStyles: {},
			separateCopy: false,
			name: '',
			description: { summary: t( 'Renamed to %name%', { name: name.trim() } ), changes: [] },
		} ) : review;
		setBusy( false );
		if ( published.ok ) {
			onRenamed( { draft: false } );
		} else {
			setFailure( published );
		}
	};

	return (
		<Dialog
			title={ t( 'Rename %name%', { name: template.name } ) }
			onClose={ onClose }
			size="small"
			actions={ (
				<>
					<button type="submit" form="wprm-te-rename" className="button button-primary" disabled={ busy || ! opened || ! name.trim() || name.trim() === template.name }>{ t( 'Rename' ) }</button>
					<button type="button" className="button" onClick={ onClose }>{ t( 'Cancel' ) }</button>
				</>
			) }
		>
			<form id="wprm-te-rename" onSubmit={ rename } className="wprm-te-form">
				<label className="wprm-te-field">
					<span>{ t( 'Name' ) }</span>
					<input type="text" className="wprm-te-input" autoFocus value={ name } onChange={ ( event ) => setName( event.target.value ) } />
				</label>
				{ opened && opened.draft && <p className="wprm-te-muted">{ t( 'This template has a draft. The new name goes into the draft and is used once you publish it.' ) }</p> }
				{ failure && <RequestFailureInline failure={ failure.failure || failure } /> }
			</form>
		</Dialog>
	);
}

/**
 * Export a template: copy or download, in the shape both the old and the new editor import.
 *
 * @param {object} props { template, onClose, copyText }.
 * @return {JSX.Element} Dialog.
 */
export function ExportDialog( { template, onClose } ) {
	const [ opened, setOpened ] = useState( null );
	const [ draft, setDraft ] = useState( null );
	// The fonts each really loads (a built-in template's bundled fonts are not in its stored list).
	const [ loadedFonts, setLoadedFonts ] = useState( {} );
	const [ which, setWhich ] = useState( 'published' );
	const [ failure, setFailure ] = useState( null );
	const [ copied, setCopied ] = useState( null );
	useEffect( () => {
		Api.open( template.slug ).then( ( result ) => {
			if ( ! result.ok ) {
				setFailure( result );
				return;
			}
			setOpened( result.data.template );
			setDraft( result.data.draft || null );
			setLoadedFonts( result.data.loadedFonts || {} );
		} );
	}, [] );
	// The saved draft: the published template with the draft's name and content. Both carry the
	// fonts they load, so the imported template looks the same.
	const loaded = ( key, stored ) => ( Array.isArray( loadedFonts[ key ] ) ? loadedFonts[ key ] : stored );
	let exported = null;
	if ( opened && draft && 'draft' === which ) {
		exported = {
			...opened,
			name: draft.name || opened.name,
			html: 'string' === typeof draft.html ? draft.html : opened.html,
			css: 'string' === typeof draft.css ? draft.css : opened.css,
			fonts: loaded( 'draft', Array.isArray( draft.fonts ) ? draft.fonts : opened.fonts ),
		};
	} else if ( opened ) {
		exported = { ...opened, fonts: loaded( 'published', opened.fonts ) };
	}
	const json = exported ? exportJson( exported ) : '';
	const copy = () => {
		if ( navigator.clipboard && navigator.clipboard.writeText ) {
			navigator.clipboard.writeText( json ).then( () => setCopied( true ), () => setCopied( false ) );
		} else {
			setCopied( false );
		}
	};
	const download = () => {
		const blob = new Blob( [ json ], { type: 'application/json' } );
		const link = document.createElement( 'a' );
		link.href = URL.createObjectURL( blob );
		link.download = `wprm-template-${ template.slug }.json`;
		document.body.appendChild( link );
		link.click();
		link.remove();
		setTimeout( () => URL.revokeObjectURL( link.href ), 1000 );
	};
	return (
		<Dialog
			title={ t( 'Export %name%', { name: template.name } ) }
			onClose={ onClose }
			size="medium"
			actions={ (
				<>
					<button type="button" className="button button-primary" disabled={ ! opened } onClick={ download }><Icon name="download" size={ 16 } /> { t( 'Download a file' ) }</button>
					<button type="button" className="button" disabled={ ! opened } onClick={ copy }><Icon name="copy" size={ 16 } /> { t( 'Copy' ) }</button>
					<button type="button" className="button" onClick={ onClose }>{ t( 'Close' ) }</button>
				</>
			) }
		>
			<p>{ t( 'Import it on another site under Template Editor → Import.' ) }</p>
			{ draft && (
				<fieldset className="wprm-te-choice-list">
					<legend className="screen-reader-text">{ t( 'What to export' ) }</legend>
					<label><input type="radio" name="wprm-te-export-which" checked={ 'published' === which } onChange={ () => { setWhich( 'published' ); setCopied( null ); } } /> { t( 'The published template (what visitors see)' ) }</label>
					<label><input type="radio" name="wprm-te-export-which" checked={ 'draft' === which } onChange={ () => { setWhich( 'draft' ); setCopied( null ); } } /> { t( 'The saved draft (your changes that are not published yet)' ) }</label>
				</fieldset>
			) }
			{ opened && ! draft && <p className="wprm-te-muted">{ t( 'This template has no draft, so the published template is exported.' ) }</p> }
			{ failure && <RequestFailureInline failure={ failure.failure || failure } /> }
			{ true === copied && <p role="status">{ t( 'Copied.' ) }</p> }
			{ false === copied && <p role="status">{ t( 'Your browser did not let us copy it. Select the text below and copy it, or download the file.' ) }</p> }
			{ opened && <textarea className="wprm-te-input wprm-te-code-text" readOnly rows={ 8 } value={ json } aria-label={ t( 'Exported template' ) } onFocus={ ( event ) => event.target.select() } /> }
		</Dialog>
	);
}

/**
 * Delete a template: where it is used, and what those places use instead.
 *
 * @param {object} props { template, overview, onClose, onDeleted }.
 * @return {JSX.Element} Dialog.
 */
export function DeleteDialog( { template, overview, onClose, onDeleted } ) {
	const [ places, setPlaces ] = useState( null );
	const [ replacements, setReplacements ] = useState( {} );
	const [ failure, setFailure ] = useState( null );
	const [ notice, setNotice ] = useState( null );
	const [ busy, setBusy ] = useState( false );
	const [ opened, setOpened ] = useState( null );
	const [ references, setReferences ] = useState( null );

	const load = () => Promise.all( [ Api.places( { template: template.slug } ), Api.open( template.slug ) ] ).then( ( [ placesResult, openResult ] ) => {
		if ( ! placesResult.ok ) {
			setFailure( placesResult );
			return;
		}
		if ( openResult.ok ) {
			setOpened( openResult.data.template );
		}
		setReferences( placesResult.data.references || { posts: [], lists: [], postsPartial: false } );
		const using = placesResult.data.places.filter( ( place ) => place.value === template.slug );
		setPlaces( using );
		const next = {};
		using.forEach( ( place ) => {
			next[ place.id ] = place.follows && ( place.options || [] ).length ? place.options[ 0 ] : ( place.default && place.default !== template.slug ? place.default : '' );
		} );
		setReplacements( next );
	} );

	useEffect( () => {
		load();
	}, [] );

	const others = ( overview.templates || [] ).filter( ( entry ) => entry.slug !== template.slug && entry.type === template.type && entry.available );
	const ready = places && opened && places.every( ( place ) => replacements[ place.id ] );
	const chosen = references ? references.posts.length + references.lists.length : 0;
	const usedNowhere = places && ! places.length && ! chosen && ! ( references && references.postsPartial );

	const remove = () => {
		setBusy( true );
		setNotice( null );
		Api.remove( template.slug, {
			localTemplateId: opened.localTemplateId,
			revision: opened.revision,
			replacements,
			expectedPlaces: Object.fromEntries( places.map( ( place ) => [ place.id, place.value ] ) ),
		} ).then( ( result ) => {
			setBusy( false );
			if ( result.ok ) {
				onDeleted( result.data );
				return;
			}
			if ( [ 'wprm_template_places_changed', 'wprm_template_in_use', 'wprm_template_stale' ].includes( result.code ) ) {
				setNotice( result.message );
				load();
				return;
			}
			setFailure( result );
		} );
	};

	return (
		<Dialog
			title={ t( 'Delete %name%', { name: template.name } ) }
			onClose={ onClose }
			size="medium"
			actions={ (
				<>
					<button type="button" className="button wprm-te-danger" disabled={ busy || ! ready } onClick={ remove }>{ t( 'Delete the template' ) }</button>
					<button type="button" className="button" onClick={ onClose }>{ t( 'Cancel' ) }</button>
				</>
			) }
		>
			{ notice && <div className="wprm-te-notice is-warning" role="alert"><Icon name="warning" /><span>{ notice }</span></div> }
			{ failure && <RequestFailureInline failure={ failure.failure || failure } onRetry={ load } /> }
			{ ! places && ! failure && <p role="status">{ t( 'Looking up where it is used…' ) }</p> }
			{ usedNowhere && <p>{ t( 'This template is used nowhere. Deleting it removes it, its draft and its saved versions.' ) }</p> }
			{ places && places.length > 0 && (
				<>
					<p>{ t( 'Readers see this template in these places. Choose what they see instead:' ) }</p>
					<ul className="wprm-te-review-list">
						{ places.map( ( place ) => (
							<li key={ place.id }>
								<span><strong>{ placeName( place ) }</strong></span>
								<select className="wprm-te-select" aria-label={ t( 'Instead, in %place%', { place: placeName( place ) } ) } value={ replacements[ place.id ] || '' } onChange={ ( event ) => setReplacements( { ...replacements, [ place.id ]: event.target.value } ) }>
									<option value="">{ t( 'Choose…' ) }</option>
									{ ( place.options || [] ).map( ( option ) => <option key={ option } value={ option }>{ t( 'Same as the place it follows' ) }</option> ) }
									{ others.map( ( entry ) => <option key={ entry.slug } value={ entry.slug }>{ entry.name }</option> ) }
								</select>
							</li>
						) ) }
					</ul>
					<p className="wprm-te-muted">{ t( 'Deleting also removes its draft and saved versions.' ) }</p>
				</>
			) }
			{ places && ! usedNowhere && ! places.length && <p>{ t( 'No place of the site uses this template. Deleting it removes it, its draft and its saved versions.' ) }</p> }
			{ references && ( chosen > 0 || references.postsPartial ) && (
				<div className="wprm-te-delete-references">
					<p><strong>{ t( 'Chosen by name in these posts and saved roundup lists' ) }</strong></p>
					<ul className="wprm-te-review-list">
						{ references.posts.map( ( post ) => <li key={ `post-${ post.id }` }><span>{ post.editUrl ? <a href={ post.editUrl } target="_blank" rel="noopener noreferrer">{ post.title }</a> : post.title }</span><span className="wprm-te-muted">{ t( 'Post' ) }</span></li> ) }
						{ references.lists.map( ( list ) => <li key={ `list-${ list.id }` }><span>{ list.editUrl ? <a href={ list.editUrl } target="_blank" rel="noopener noreferrer">{ list.title }</a> : list.title }</span><span className="wprm-te-muted">{ list.whole ? t( 'Saved roundup list' ) : t( 'Saved roundup list, for some of its items' ) }</span></li> ) }
					</ul>
					{ references.postsPartial && <p className="wprm-te-muted">{ t( 'There are too many posts to check them all here, so more posts may choose it.' ) }</p> }
					<p className="wprm-te-muted">{ t( 'After deleting, these show the template of their place instead (for example the site\'s recipe card). To keep their look, choose another template in them first.' ) }</p>
				</div>
			) }
		</Dialog>
	);
}
