/**
 * Choose an icon: the plugin's icons by category, a search, and a field for the address of an
 * own icon.
 */
import React, { useState } from 'react';

import { t } from '../i18n';
import { hasFixedColors, iconGroups } from '../schema/icons';
import Dialog from '../app/Dialog';

// Only normalize the editor thumbnails. The template still uses the original icon and its color property.
export function IconThumbnail( { id, url } ) {
	return <img className={ hasFixedColors( id ) ? undefined : 'wprm-te-icon-monochrome' } src={ url } alt="" />;
}

/**
 * The picker.
 *
 * @param {object} props { title, value, onChoose, onClose }.
 * @return {JSX.Element} Dialog.
 */
export default function IconPicker( { title, value, onChoose, onClose } ) {
	const icons = ( window.wprm_admin_template && window.wprm_admin_template.icons ) || {};
	const [ search, setSearch ] = useState( '' );
	const [ url, setUrl ] = useState( /^https?:/.test( value || '' ) ? value : '' );
	const shown = iconGroups( icons, search );

	return (
		<Dialog
			title={ t( 'Icon for %name%', { name: title } ) }
			onClose={ onClose }
			size="large"
			actions={ <button type="button" className="button button-compact" onClick={ onClose }>{ t( 'Cancel' ) }</button> }
		>
			<label className="wprm-te-field">
				<span>{ t( 'Find an icon' ) }</span>
				<input type="search" className="wprm-te-input" value={ search } onChange={ ( event ) => setSearch( event.target.value ) } autoFocus />
			</label>
			<div className="wprm-te-icon-grid-wrap">
				{ ! shown.length && <p>{ t( 'No icons found.' ) }</p> }
				{ shown.map( ( group ) => (
					<section key={ group.label }>
						<h3>{ group.label }</h3>
						<div className="wprm-te-icon-grid">
							{ group.icons.map( ( id ) => (
								<button key={ id } type="button" aria-pressed={ id === value } className={ id === value ? 'is-selected' : '' } onClick={ () => onChoose( icons[ id ].id || id ) }>
									<span className="wprm-te-icon-tile">
										<IconThumbnail id={ id } url={ icons[ id ].url } />
									</span>
									<span className="wprm-te-icon-name">{ icons[ id ].name || id }</span>
								</button>
							) ) }
						</div>
					</section>
				) ) }
			</div>
			<form className="wprm-te-icon-url" onSubmit={ ( event ) => { event.preventDefault(); if ( url.trim() ) { onChoose( url.trim() ); } } }>
				<label className="wprm-te-field">
					<span>{ t( 'Or use your own icon: its address' ) }</span>
					<input type="url" className="wprm-te-input" value={ url } placeholder="https://" onChange={ ( event ) => setUrl( event.target.value ) } />
				</label>
				<button type="submit" className="button button-compact" disabled={ ! url.trim() }>{ t( 'Use this icon' ) }</button>
			</form>
		</Dialog>
	);
}
