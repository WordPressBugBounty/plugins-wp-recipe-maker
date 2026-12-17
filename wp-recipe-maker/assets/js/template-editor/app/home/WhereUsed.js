/**
 * Where templates are used (mockup s-used): every place and recipe type in one table, the same
 * choices as on the Settings page. Following another place is a real choice. Changes are collected
 * and go live through the same review as everywhere else. Posts that choose their own template are
 * listed, so a change that does not show on such a post is explained.
 */
import React, { useEffect, useState } from 'react';

import Api from '../../api';
import { t, T, tn } from '../../i18n';
import { followedPlace, recipeTypeWords, resolvePlaces } from '../../schema/places';
import PlacesReviewDialog from '../dialogs/PlacesReviewDialog';
import Icon from '../Icon';
import { Page, PLAN_NAMES, PlanBadge, PublicationNotice } from './common';

const RECIPE_TYPES = [
	[ 'food', T( 'Food recipes' ) ],
	[ 'howto', T( 'How-to instructions' ) ],
	[ 'other', T( 'Other recipes' ) ],
];

// What each kind of place is, in a few words.
const KIND_NOTES = {
	recipe: T( 'In your posts' ),
	print: T( 'The print page' ),
	pdf: T( 'The PDF download' ),
	snippet: T( 'Above the post content' ),
	roundup: T( 'In list posts' ),
	favorites: T( 'Recipes readers saved' ),
	collection: T( 'In recipe collections' ),
	'collection-print': T( 'When a collection is printed' ),
	'admin-print': T( 'From the Manage page' ),
	archive: T( 'Category and tag pages' ),
	'post-type-archive': T( 'The recipe archive page' ),
};

// Choices that follow another place.
const FOLLOW_LABELS = {
	default_recipe_template: T( 'Follow the recipe card' ),
	default_print_template: T( 'Follow print' ),
};

/**
 * The screen.
 *
 * @param {object} props { overview, navigate, onOverviewChanged }.
 * @return {JSX.Element} Screen.
 */
export default function WhereUsed( { overview, navigate, back, onOverviewChanged } ) {
	const places = overview.places || [];
	const templates = overview.templates || [];
	const names = Object.fromEntries( templates.map( ( template ) => [ template.slug, template.name ] ) );
	const [ pending, setPending ] = useState( {} );
	const [ reviewing, setReviewing ] = useState( false );
	const [ published, setPublished ] = useState( null );
	const [ posts, setPosts ] = useState( null );
	const [ showPosts, setShowPosts ] = useState( false );

	useEffect( () => {
		let stopped = false;
		Api.places( { posts: 1 } ).then( ( result ) => {
			if ( ! stopped && result.ok ) {
				setPosts( { list: result.data.posts || [], partial: !! result.data.postsPartial } );
			}
		} );
		return () => {
			stopped = true;
		};
	}, [ overview ] );

	const resolved = resolvePlaces( places, pending );
	const byId = Object.fromEntries( places.map( ( place ) => [ place.id, place ] ) );
	const kinds = [];
	places.forEach( ( place ) => {
		if ( ! kinds.includes( place.kind ) ) {
			kinds.push( place.kind );
		}
	} );
	const changes = Object.keys( pending );

	const choose = ( place, value ) => {
		const next = { ...pending };
		if ( value === place.value ) {
			delete next[ place.id ];
		} else {
			next[ place.id ] = value;
		}
		setPending( next );
	};

	const cell = ( place ) => {
		if ( ! place ) {
			return <span className="wprm-te-muted"><Icon name="link" size={ 14 } /> { t( 'Same for every type' ) }</span>;
		}
		const value = Object.prototype.hasOwnProperty.call( pending, place.id ) ? pending[ place.id ] : place.value;
		const label = t( '%place%, %type%', { place: place.label, type: recipeTypeWords( place.recipeType ) } );
		if ( ! place.available ) {
			return (
				<span className="wprm-te-muted">
					{ names[ place.template ] || place.template || t( 'Nothing' ) }
					{ ' ' }<PlanBadge plan={ place.plan } />
				</span>
			);
		}
		const options = [];
		( place.options || [] ).forEach( ( option ) => {
			if ( FOLLOW_LABELS[ option ] ) {
				options.push( [ option, t( FOLLOW_LABELS[ option ] ) ] );
			}
		} );
		templates
			.filter( ( template ) => template.type === place.templateType && ( template.available || template.slug === value ) )
			.forEach( ( template ) => options.push( [ template.slug, template.name ] ) );
		if ( value && ! options.some( ( [ id ] ) => id === value ) ) {
			options.push( [ value, names[ value ] || t( 'Not found (%value%)', { value } ) ] );
		}
		const follows = followedPlace( place, value );
		const changed = Object.prototype.hasOwnProperty.call( pending, place.id );
		return (
			<div className={ `wprm-te-used-cell${ changed ? ' is-changed' : '' }` }>
				<select className="wprm-te-select" aria-label={ label } value={ value || '' } onChange={ ( event ) => choose( place, event.target.value ) }>
					{ options.map( ( [ id, name ] ) => <option key={ id } value={ id }>{ name }</option> ) }
				</select>
				{ follows && (
					<span className="wprm-te-used-follows"><Icon name="link" size={ 12 } /> { names[ resolved[ place.id ] ] || resolved[ place.id ] || t( 'Nothing' ) }</span>
				) }
				{ ! place.shownInSettings && <span className="wprm-te-used-off">{ t( 'Not in use: switched off in Settings' ) }</span> }
				{ place.languages && Object.keys( place.languages ).length > 0 && (
					<span className="wprm-te-used-off">{ tn( Object.keys( place.languages ).length, 'Has its own choice in %count% language', 'Has its own choice in %count% languages' ) }</span>
				) }
			</div>
		);
	};

	const postList = posts ? posts.list : [];

	return (
		<Page
			className="wprm-te-where-used"
			title={ t( 'Where templates are used' ) }
			subtitle={ t( 'The same choices as in Settings, in one place' ) }
			back={ { label: back.label, onClick: back.go } }
			actions={ <a href="#/templates" onClick={ ( event ) => { event.preventDefault(); navigate( { name: 'templates', kind: 'all' } ); } }>{ t( 'Templates' ) }</a> }
		>
			{ published && (
				<PublicationNotice
					publication={ published }
					message={ t( 'Published. Readers now see the new choices.' ) }
					onUndone={ () => onOverviewChanged() }
					onDismiss={ () => setPublished( null ) }
				/>
			) }
			<div className="wprm-te-used-table-wrap">
				<table className="wprm-te-used-table">
					<thead>
						<tr>
							<th scope="col">{ t( 'Place' ) }</th>
							{ RECIPE_TYPES.map( ( [ type, label ] ) => <th key={ type } scope="col">{ t( label ) }</th> ) }
						</tr>
					</thead>
					<tbody>
						{ kinds.map( ( kind ) => {
							const first = byId[ `${ kind }:food` ] || places.find( ( place ) => place.kind === kind );
							const plan = first.plan && 'free' !== first.plan ? t( PLAN_NAMES[ first.plan ] || first.plan ) : '';
							return (
								<tr key={ kind }>
									<th scope="row">
										<strong>{ first.label }</strong>
										<span>{ [ KIND_NOTES[ kind ] ? t( KIND_NOTES[ kind ] ) : '', plan ].filter( Boolean ).join( ' · ' ) }</span>
									</th>
									{ RECIPE_TYPES.map( ( [ type ] ) => <td key={ type }>{ cell( byId[ `${ kind }:${ type }` ] ) }</td> ) }
								</tr>
							);
						} ) }
					</tbody>
				</table>
			</div>
			<div className="wprm-te-used-posts">
				<Icon name="help" />
				<span>
					{ null === posts && t( 'Looking for posts that choose their own template…' ) }
					{ posts && ! postList.length && t( 'No post chooses its own template, so the choices above are used everywhere.' ) }
					{ posts && postList.length > 0 && (
						<>
							<strong>{ tn( postList.length, '%count% post chooses its own template', '%count% posts choose their own template' ) }{ posts.partial ? '+' : '' }</strong>
							{ ' ' }{ t( 'and ignores the choices above there.' ) }
						</>
					) }
				</span>
				{ postList.length > 0 && (
					<button type="button" className="button-link" aria-expanded={ showPosts } onClick={ () => setShowPosts( ! showPosts ) }>
						{ showPosts ? t( 'Hide these posts' ) : t( 'Show these posts' ) }
					</button>
				) }
			</div>
			{ showPosts && (
				<ul className="wprm-te-used-post-list">
					{ postList.map( ( post ) => (
						<li key={ post.id }>
							<a href={ `post.php?post=${ post.id }&action=edit` }>{ post.title || t( '(no title)' ) }</a>
							<span className="wprm-te-muted">{ post.templates.map( ( slug ) => names[ slug ] || slug ).join( ', ' ) }</span>
						</li>
					) ) }
				</ul>
			) }
			{ changes.length > 0 && (
				<div className="wprm-te-used-bar" role="region" aria-label={ t( 'Changes' ) }>
					<span>{ tn( changes.length, '%count% change, not live yet', '%count% changes, not live yet' ) }</span>
					<span className="wprm-te-push" />
					<button type="button" className="button" onClick={ () => setPending( {} ) }>{ t( 'Undo these changes' ) }</button>
					<button type="button" className="button button-primary" onClick={ () => setReviewing( true ) }>{ t( 'Review changes' ) }</button>
				</div>
			) }
			{ reviewing && (
				<PlacesReviewDialog
					title={ t( 'Review where templates are used' ) }
					places={ pending }
					names={ names }
					allPlaces={ places }
					description={ t( 'Changed where templates are used' ) }
					onClose={ () => setReviewing( false ) }
					onPublished={ ( data ) => {
						setReviewing( false );
						setPending( {} );
						setPublished( data.publication );
						onOverviewChanged();
					} }
				/>
			) }
		</Page>
	);
}
