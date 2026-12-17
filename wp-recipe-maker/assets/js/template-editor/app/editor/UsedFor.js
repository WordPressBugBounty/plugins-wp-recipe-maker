/**
 * "Used for" (mockup s-assign): the places this template goes live in when it is published.
 * Ticking a place is a pending change that publishes with the template.
 */
import React, { useEffect, useRef, useState } from 'react';

import { t, tn } from '../../i18n';
import { isMainPlace, placeName, resolvePlaces } from '../../schema/places';
import { PlanBadge } from '../home/common';
import { useEditor } from './context';

// Places a template of each type can be used for.
const KINDS_FOR_TYPE = {
	recipe: [ 'recipe', 'print', 'pdf', 'collection', 'collection-print', 'admin-print', 'archive', 'post-type-archive', 'amp', 'feed' ],
	snippet: [ 'snippet' ],
	roundup: [ 'roundup' ],
	favorites: [ 'favorites' ],
};

export default function UsedFor( { onClose } ) {
	const editor = useEditor();
	const box = useRef( null );
	const slug = editor.opened.template.slug;
	const type = editor.opened.template.type;
	const ofType = ( editor.overview.places || [] ).filter( ( place ) => ( KINDS_FOR_TYPE[ type ] || [] ).includes( place.kind ) );
	const places = ofType.filter( ( place ) => place.available );
	// Places this site's plan does not have are listed as locked, never as uses.
	const locked = ofType.filter( ( place, index ) => ! place.available && ofType.findIndex( ( other ) => other.kind === place.kind && ! other.available ) === index );
	const pending = editor.content.places || {};
	const resolved = resolvePlaces( editor.overview.places || [], pending, slug );
	const names = Object.fromEntries( ( editor.overview.templates || [] ).map( ( template ) => [ template.slug, template.name ] ) );
	const has = ( place ) => Object.prototype.hasOwnProperty.call( pending, place.id );
	const followsNow = ( place ) => !! place.follows && ( place.options || [] ).includes( has( place ) ? pending[ place.id ] : place.value );
	// Decided when the popover opens: a box ticked now does not jump to the other list.
	const [ main ] = useState( () => places.filter( ( place ) => isMainPlace( place, { on: resolved[ place.id ] === slug, follows: followsNow( place ), changed: has( place ) } ) ).map( ( place ) => place.id ) );
	const [ more, setMore ] = useState( false );
	const others = places.filter( ( place ) => ! main.includes( place.id ) );

	useEffect( () => {
		const first = box.current && box.current.querySelector( 'input' );
		if ( first ) {
			first.focus();
		}
		const outside = ( event ) => {
			if ( box.current && ! box.current.contains( event.target ) && ! event.target.closest( '.wprm-te-used-for-wrap' ) ) {
				onClose();
			}
		};
		const escape = ( event ) => {
			if ( 'Escape' === event.key ) {
				onClose();
			}
		};
		document.addEventListener( 'mousedown', outside );
		document.addEventListener( 'keydown', escape );
		return () => {
			document.removeEventListener( 'mousedown', outside );
			document.removeEventListener( 'keydown', escape );
		};
	}, [] );

	const toggle = ( place, on ) => {
		const next = { ...pending };
		if ( on ) {
			next[ place.id ] = '@template';
		} else if ( Object.prototype.hasOwnProperty.call( pending, place.id ) ) {
			delete next[ place.id ];
		} else if ( place.follows && ( place.options || [] ).length ) {
			// Unticking a follower keeps it following; unticking what it follows is done there.
			next[ place.id ] = place.options[ 0 ];
		} else {
			next[ place.id ] = place.default && place.default !== slug ? place.default : '';
		}
		editor.change( { places: next }, { label: on ? t( 'Use for %place%', { place: placeName( place ) } ) : t( 'Stop using for %place%', { place: placeName( place ) } ) } );
	};

	const row = ( place ) => {
		const on = resolved[ place.id ] === slug;
		const now = resolved[ place.id ];
		const follows = followsNow( place );
		return (
			<li key={ place.id }>
				<label>
					<input type="checkbox" checked={ on } onChange={ ( event ) => toggle( place, event.target.checked ) } />
					<span>
						<strong>{ placeName( place ) }</strong>
						<small>
							{ on && follows ? t( 'Follows the recipe card' ) : null }
							{ ! on && follows ? t( 'Follows %place%: %template%', { place: t( 'the recipe card' ), template: names[ now ] || now || t( 'nothing' ) } ) : null }
							{ ! follows ? ( on ? t( 'Shows this template' ) : t( 'Now: %template%', { template: names[ now ] || now || t( 'nothing' ) } ) ) : null }
						</small>
					</span>
				</label>
			</li>
		);
	};

	return (
		<div className="wprm-te-popover wprm-te-used-for" ref={ box } role="dialog" aria-label={ t( 'Use this template for' ) }>
			<p className="wprm-te-popover-title">{ t( 'Use this template for' ) }</p>
			<ul>
				{ places.filter( ( place ) => main.includes( place.id ) ).map( row ) }
			</ul>
			{ ( others.length > 0 || locked.length > 0 ) && (
				<>
					<button type="button" className="button-link wprm-te-used-for-more" aria-expanded={ more } onClick={ () => setMore( ! more ) }>
						{ more ? t( 'Fewer places' ) : tn( others.length + locked.length, 'More places (%count%)', 'More places (%count%)' ) }
					</button>
					{ more && (
						<ul className="wprm-te-used-for-others">
							{ others.map( row ) }
							{ locked.map( ( place ) => (
								<li key={ place.id } className="is-locked">
									<label>
										<input type="checkbox" checked={ false } disabled />
										<span>
											<strong>{ placeName( place, false ) } <PlanBadge plan={ place.plan } /></strong>
											<small>{ t( 'Not available on this site: it needs another plan.' ) }</small>
										</span>
									</label>
								</li>
							) ) }
						</ul>
					) }
				</>
			) }
			<p className="wprm-te-popover-footer">
				<span>{ t( 'Goes live when you publish.' ) }</span>
				<a href="#/where-used" onClick={ ( event ) => { event.preventDefault(); editor.navigate( { name: 'whereUsed' } ); } }>{ t( 'Where templates are used' ) }</a>
			</p>
		</div>
	);
}
