/**
 * "Check in a real post": a post of the site with the draft in it, only for the person editing.
 * Says plainly whether the post shows this template in this place, does not, or could not be
 * verified, and why.
 */
import React, { useEffect, useRef, useState } from 'react';
import TemplateApi from '../../api';
import { t, T } from '../../i18n';
import RequestFailureInline from 'Shared/RequestFailureInline';
import Dialog from '../Dialog';
import useLatest from '../latest';
import { useEditor } from '../editor/context';

const REASONS = {
	'no-post': T( 'No published post has this kind of card yet, so there is nothing to check in. The canvas shows it the way a post would.' ),
	'place-not-on-post': T( 'This post has no card in this place.' ),
	'other-recipe-type': T( 'The recipe in this post is of another kind, so it uses the template chosen for that kind.' ),
	'place-shows-other-template': T( 'In this place the post shows %template%, not this template.' ),
	'post-chooses-other-template': T( 'This post chooses its own template for its card, so it does not show this one.' ),
	'automatic-insertion': T( 'This card is added to the post automatically. Whether it shows depends on your settings for that, so it could not be verified.' ),
	'page-builder': T( 'This post is built with a page builder, which may show the card its own way, so it could not be verified.' ),
};

const WARNINGS = {
	'not-published': T( 'This post is not published.' ),
};

// The width of the window the post is measured in: a common laptop screen.
const MEASURE_WINDOW = 1440;

// How long the post may take before it counts as not measurable.
const MEASURE_TIMEOUT = 20000;

/**
 * How wide the card is in the post: the post loaded out of sight at a common window width.
 *
 * The frame is sandboxed to scripts only, without the site's origin: the post's scripts run (some
 * themes size the content with them), but in an origin of their own, so they cannot read or change
 * this page, call the site as the person through it, navigate it, open windows or send forms. The
 * plugin prints a small reporter in the post (only with the signed measuring parameter in the
 * address) that posts the card's width; this page accepts that message only from this frame's
 * window, and only numbers. The frame is removed as soon as the width is in, or has failed.
 *
 * @param {object} props { url, onMeasured( { width, window }|false ) }.
 * @return {JSX.Element} Frame.
 */
function MeasureFrame( { url, onMeasured } ) {
	const frame = useRef( null );
	const done = useRef( onMeasured );
	done.current = onMeasured;

	useEffect( () => {
		let finished = false;
		const finish = ( value ) => {
			if ( ! finished ) {
				finished = true;
				done.current( value );
			}
		};
		const listener = ( event ) => {
			if ( ! frame.current || event.source !== frame.current.contentWindow ) {
				return;
			}
			const data = event.data;
			if ( ! data || 'object' !== typeof data || 'wprm-template-measure' !== data.type ) {
				return;
			}
			const isSize = ( value ) => 'number' === typeof value && Number.isFinite( value ) && value > 0 && value < 100000;
			if ( 0 === data.width ) {
				// The reporter found no card in the post.
				finish( false );
			} else if ( isSize( data.width ) ) {
				finish( { width: Math.round( data.width ), window: isSize( data.window ) ? Math.round( data.window ) : MEASURE_WINDOW } );
			}
			// Anything else is not a number the reporter sends: ignore it and keep waiting.

		};
		window.addEventListener( 'message', listener );
		const timer = setTimeout( () => finish( false ), MEASURE_TIMEOUT );
		return () => {
			finished = true;
			window.removeEventListener( 'message', listener );
			clearTimeout( timer );
		};
	}, [ url ] );

	return (
		<iframe
			ref={ frame }
			className="wprm-te-measure-frame"
			src={ url }
			title={ t( 'The post, measured out of sight' ) }
			aria-hidden="true"
			tabIndex="-1"
			sandbox="allow-scripts"
			referrerPolicy="no-referrer"
			style={ { width: MEASURE_WINDOW } }
		/>
	);
}

export default function RealPostDialog( { onClose, onUseWidth = null } ) {
	const editor = useEditor();
	const [ result, setResult ] = useState( null );
	const [ failure, setFailure ] = useState( null );
	const [ postId, setPostId ] = useState( null );
	const [ query, setQuery ] = useState( '' );
	const [ found, setFound ] = useState( null );
	const [ recipeType, setRecipeType ] = useState( 'food' );
	// The card's width in the post: null while measuring, false when it could not be measured.
	const [ measured, setMeasured ] = useState( null );
	const names = Object.fromEntries( ( editor.overview.templates || [] ).map( ( template ) => [ template.slug, template.name ] ) );

	const latestCheck = useLatest();
	const latestSearch = useLatest();

	const load = () => {
		setResult( null );
		setMeasured( null );
		setFailure( null );
		latestCheck( TemplateApi.realPost( editor.opened.template.slug, { place: editor.place, recipeType, post: postId } ) ).then( ( answer ) => {
			if ( answer.ok ) {
				setResult( answer.data );
			} else {
				setFailure( answer.failure || answer );
			}
		} );
	};
	useEffect( load, [ postId, recipeType ] );

	const search = ( value ) => {
		setQuery( value );
		if ( value.trim().length < 2 ) {
			latestSearch( null );
			setFound( null );
			return;
		}
		latestSearch( TemplateApi.searchPosts( value ) ).then( ( posts ) => setFound( posts ) );
	};

	const verdict = result ? result.verdict : null;
	const reason = result && result.reason ? t( REASONS[ result.reason ] || result.reason, { template: names[ result.placeTemplate ] || result.placeTemplate || '' } ) : '';
	const builder = result ? ( result.warnings || [] ).find( ( warning ) => warning.startsWith( 'page-builder-' ) ) : null;

	return (
		<Dialog
			title={ t( 'Check in a real post' ) }
			onClose={ onClose }
			actions={ (
				<>
					<button type="button" className="button button-compact" onClick={ onClose }>{ t( 'Close' ) }</button>
					{ result && result.url && <a className="button button-primary button-compact" href={ result.url } target="_blank" rel="noopener noreferrer">{ t( 'Open the post' ) }</a> }
				</>
			) }
		>
			<p>{ t( 'Opens a post of your site with your draft in it. Only you see the draft there; visitors keep seeing the published template.' ) }</p>
			{ 'recipe' === editor.place && (
				<label className="wprm-te-field">
					<span>{ t( 'Kind of recipe' ) }</span>
					<select className="wprm-te-select" value={ recipeType } onChange={ ( event ) => { setRecipeType( event.target.value ); setPostId( null ); } }>
						<option value="food">{ t( 'Food recipe' ) }</option>
						<option value="howto">{ t( 'How-to instructions' ) }</option>
						<option value="other">{ t( 'Other recipe' ) }</option>
					</select>
				</label>
			) }
			{ failure && <RequestFailureInline failure={ failure.failure || failure } onRetry={ load } /> }
			{ ! result && ! failure && <p role="status">{ t( 'Looking for a post…' ) }</p> }
			{ result && (
				<div className={ `wprm-te-verdict is-${ verdict }` } role="status">
					{ result.postId && <p><strong>{ result.title || t( '(no title)' ) }</strong></p> }
					<p>
						{ 'shown' === verdict && t( 'This post shows this template here. Open it to see your draft in it.' ) }
						{ 'not-shown' === verdict && t( 'This post does not show this template here.' ) }
						{ 'unverified' === verdict && t( 'Could not be verified: the post may or may not show this template here.' ) }
					</p>
					{ reason && <p>{ reason }</p> }
					{ builder && <p>{ t( 'Built with %builder%: it may show the card its own way.', { builder: builder.replace( 'page-builder-', '' ) } ) }</p> }
					{ ( result.warnings || [] ).filter( ( warning ) => WARNINGS[ warning ] ).map( ( warning ) => <p key={ warning }>{ t( WARNINGS[ warning ] ) }</p> ) }
				</div>
			) }
			{ result && result.url && 'shown' === verdict && (
				<div className="wprm-te-real-width" role="status">
					{ /* Only there while measuring: gone as soon as the width is in, or has failed. */ }
					{ null === measured && result.measureUrl && <MeasureFrame key={ result.measureUrl } url={ result.measureUrl } onMeasured={ setMeasured } /> }
					{ null === measured && result.measureUrl && <p className="wprm-te-muted">{ t( 'Measuring the card in this post…' ) }</p> }
					{ ( false === measured || ! result.measureUrl ) && <p className="wprm-te-muted">{ t( 'The width of the card in this post could not be measured.' ) }</p> }
					{ measured && (
						<p>
							{ t( 'In this post the card is %width% px wide, in a window %window% px wide.', { width: measured.width, window: measured.window } ) }
							{ onUseWidth && <>{ ' ' }<button type="button" className="button button-compact" onClick={ () => onUseWidth( measured.width ) }>{ t( 'Use this width' ) }</button></> }
						</p>
					) }
				</div>
			) }
			<label className="wprm-te-field">
				<span>{ t( 'Check another post' ) }</span>
				<input type="search" className="wprm-te-input" value={ query } onChange={ ( event ) => search( event.target.value ) } placeholder={ t( 'Find a post by its title' ) } />
			</label>
			{ found && ! found.length && query && <p>{ t( 'No post found.' ) }</p> }
			{ found && found.length > 0 && (
				<ul className="wprm-te-plain-list">
					{ found.slice( 0, 8 ).map( ( post ) => <li key={ post.id }><button type="button" className="button-link" onClick={ () => { setPostId( post.id ); setFound( null ); setQuery( '' ); } }>{ post.text || post.title }</button></li> ) }
				</ul>
			) }
		</Dialog>
	);
}
