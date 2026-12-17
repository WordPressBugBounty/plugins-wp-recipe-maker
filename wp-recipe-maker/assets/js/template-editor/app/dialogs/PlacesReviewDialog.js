/**
 * Review and publish changes to where templates are used (and to the site styles) without editing a
 * template: "Use this template" in the gallery, "Where templates are used", and the site styles
 * panel. The server works out what changes (followers, languages, templates a site style reaches);
 * publishing sends the review's key back and is refused if anything changed meanwhile.
 */
import React, { useEffect, useState } from 'react';
import RequestFailureInline from 'Shared/RequestFailureInline';

import Api from '../../api';
import { t, tn } from '../../i18n';
import { placeName } from '../../schema/places';
import Dialog from '../Dialog';
import Icon from '../Icon';

/**
 * The effects of a review as a list.
 *
 * @param {object} props { review, names, places }.
 * @return {JSX.Element} List.
 */
export function PlaceEffects( { review, names, places = [] } ) {
	const byId = Object.fromEntries( places.map( ( place ) => [ place.id, place ] ) );
	const nameOf = ( slug ) => names[ slug ] || slug || t( 'nothing' );
	const effects = review.places.effects || [];
	const styleEffects = review.siteStyles && review.siteStyles.effects ? review.siteStyles.effects : { templates: [], notAffected: [] };
	return (
		<>
			{ effects.length > 0 && (
				<ul className="wprm-te-review-list">
					{ effects.map( ( effect ) => {
						const languages = Object.keys( effect.languages || {} );
						const followed = effect.after.follows ? byId[ effect.after.follows ] : null;
						return (
							<li key={ effect.id }>
								<Icon name="check" size={ 14 } />
								<span>
									<strong>{ placeName( effect ) }</strong>
									<small>
										{ followed
											? t( '%from% becomes %to%, by following %place%', { from: nameOf( effect.before.template ), to: nameOf( effect.after.template ), place: placeName( followed ) } )
											: t( '%from% becomes %to%', { from: nameOf( effect.before.template ), to: nameOf( effect.after.template ) } ) }
									</small>
								</span>
								{ effect.breaksFollow && <small className="wprm-te-review-warning">{ t( 'No longer follows the place it followed.' ) }</small> }
								{ languages.length > 0 && <small className="wprm-te-review-warning">{ t( 'Not for these languages, which keep their own choice: %languages%', { languages: languages.join( ', ' ) } ) }</small> }
							</li>
						);
					} ) }
				</ul>
			) }
			{ styleEffects.templates.length > 0 && (
				<>
					<h3>{ t( 'Templates that change with the site styles' ) }</h3>
					<ul className="wprm-te-review-list">
						{ styleEffects.templates.map( ( entry ) => (
							<li key={ entry.slug }>
								<Icon name="check" size={ 14 } />
								<span>
									<strong>{ entry.name }</strong>
									<small>{ entry.places && entry.places.length ? tn( entry.places.length, 'Shown in %count% place', 'Shown in %count% places', { count: entry.places.length } ) : t( 'Not used anywhere right now' ) }</small>
								</span>
							</li>
						) ) }
					</ul>
				</>
			) }
			{ styleEffects.notAffected.length > 0 && (
				<>
					<h3>{ t( 'Templates that keep their own look' ) }</h3>
					<ul className="wprm-te-review-list">
						{ styleEffects.notAffected.map( ( entry ) => (
							<li key={ entry.slug }>
								<Icon name="more" size={ 14 } />
								<span>
									<strong>{ entry.name }</strong>
									<small>{ { 'opted-out': t( 'Does not follow the site styles' ), 'own-value': t( 'Has its own value' ), 'not-available': t( 'Needs another plan' ) }[ entry.reason ] || entry.reason }</small>
								</span>
							</li>
						) ) }
					</ul>
				</>
			) }
		</>
	);
}

/**
 * The dialog.
 *
 * @param {object} props { title, places (place id => value), siteStyles (role => value), names, allPlaces, intro, onClose, onPublished }.
 * @return {JSX.Element} Dialog.
 */
export default function PlacesReviewDialog( { title, places = null, siteStyles = null, names = {}, allPlaces = [], intro = null, description = '', onClose, onPublished } ) {
	const [ review, setReview ] = useState( null );
	const [ failure, setFailure ] = useState( null );
	const [ notice, setNotice ] = useState( null );
	const [ busy, setBusy ] = useState( false );

	const load = () => {
		setFailure( null );
		return Api.reviewPlaces( places, siteStyles ).then( ( result ) => {
			if ( result.ok ) {
				setReview( result.data );
			} else {
				setFailure( result );
			}
		} );
	};

	useEffect( () => {
		load();
	}, [] );

	const nothing = review && ! ( review.places.effects || [] ).length && ! Object.keys( review.siteStyles.changes || {} ).length;

	const publish = () => {
		setBusy( true );
		setNotice( null );
		Api.updatePlaces( {
			places,
			siteStyles,
			reviewKey: review.reviewKey,
			expectedPlaces: review.places.expected,
			expectedSiteStyles: review.siteStyles.expected,
			description: { summary: description, changes: [] },
		} ).then( ( result ) => {
			setBusy( false );
			if ( result.ok ) {
				onPublished( result.data );
				return;
			}
			if ( 'wprm_template_review_changed' === result.code && result.data && result.data.review ) {
				setReview( result.data.review );
				setNotice( result.message );
				return;
			}
			if ( [ 'wprm_template_places_changed', 'wprm_template_site_styles_changed' ].includes( result.code ) ) {
				setNotice( result.message );
				load();
				return;
			}
			setFailure( result );
		} );
	};

	return (
		<Dialog
			title={ title || t( 'Review changes' ) }
			onClose={ onClose }
			size="medium"
			actions={ (
				<>
					<button type="button" className="button button-primary" disabled={ busy || ! review || nothing } onClick={ publish }>{ busy ? t( 'Publishing…' ) : t( 'Publish' ) }</button>
					<button type="button" className="button" onClick={ onClose }>{ t( 'Cancel' ) }</button>
					<span className="wprm-te-dialog-actions-text">{ t( 'You can undo this afterwards.' ) }</span>
				</>
			) }
		>
			{ intro }
			{ notice && <div className="wprm-te-notice is-warning" role="alert"><Icon name="warning" /><span>{ notice }</span></div> }
			{ failure && <RequestFailureInline failure={ failure.failure || failure } onRetry={ load } /> }
			{ ! review && ! failure && <p role="status">{ t( 'Getting the review ready…' ) }</p> }
			{ review && (
				<>
					<h3 className="wprm-te-dialog-subtitle">{ t( 'What changes for readers' ) }</h3>
					{ nothing ? <p className="wprm-te-muted">{ t( 'Nothing changes: this is already how it is.' ) }</p> : <PlaceEffects review={ review } names={ names } places={ allPlaces } /> }
				</>
			) }
		</Dialog>
	);
}
