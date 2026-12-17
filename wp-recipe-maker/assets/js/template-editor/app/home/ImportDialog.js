/**
 * Import a template: paste exported text or choose a file, look at what arrives (name, type,
 * fonts, warnings and a preview with one of the site's recipes), then add it as one of the site's
 * own templates, used nowhere until the person chooses where.
 */
import React, { useEffect, useRef, useState } from 'react';
import RequestFailureInline from 'Shared/RequestFailureInline';

import Api from '../../api';
import { addTemplate, readExport, renameTemplateClass } from '../../api/actions';
import { newSession as newRequestId } from '../../state/useDraftSync';
import { parseTemplate } from '../../source';
import { t } from '../../i18n';
import Canvas from '../canvas/Canvas';
import Dialog from '../Dialog';
import Icon from '../Icon';
import { placeForType } from './common';
import { TYPE_NAMES } from './LibraryDialogs';

/**
 * The dialog.
 *
 * @param {object} props { overview, onClose, onAdded }.
 * @return {JSX.Element} Dialog.
 */
export default function ImportDialog( { overview, onClose, onAdded } ) {
	const [ text, setText ] = useState( '' );
	const [ read, setRead ] = useState( null );
	const [ name, setName ] = useState( '' );
	const [ canvasUrl, setCanvasUrl ] = useState( null );
	const [ failure, setFailure ] = useState( null );
	const [ busy, setBusy ] = useState( false );

	// The preview borrows a template of the same type: the imported content is sent with each
	// render, written for that template's class.
	const type = read && read.template ? read.template.type : 'recipe';
	const host = ( overview.templates || [] ).find( ( entry ) => entry.type === type && entry.available ) || ( overview.templates || [] )[ 0 ];
	useEffect( () => {
		setCanvasUrl( null );
		if ( host ) {
			Api.urls( host.slug, {} ).then( ( result ) => result.ok && setCanvasUrl( result.data.canvasUrl ) );
		}
	}, [ host && host.slug ] );

	// One id for adding this content, kept when "Add to my templates" is clicked again after a
	// failure: a retry never makes a second copy. New content is a new attempt.
	const attempt = useRef( newRequestId() );

	const look = ( value ) => {
		setText( value );
		setFailure( null );
		attempt.current = newRequestId();
		if ( ! value.trim() ) {
			setRead( null );
			return;
		}
		const result = readExport( value );
		setRead( result );
		if ( result.template ) {
			setName( result.template.name );
		}
	};

	const chooseFile = ( event ) => {
		const file = event.target.files && event.target.files[ 0 ];
		if ( ! file ) {
			return;
		}
		const reader = new FileReader();
		reader.onload = () => look( String( reader.result || '' ) );
		reader.readAsText( file );
	};

	const add = () => {
		setBusy( true );
		addTemplate( { ...read.template, name: name.trim() || read.template.name }, attempt.current ).then( ( result ) => {
			setBusy( false );
			if ( result.ok ) {
				onAdded( result.slug );
			} else {
				setFailure( result );
			}
		} );
	};

	const template = read && read.template;
	const doc = template && host ? parseTemplate( {
		html: renameTemplateClass( template.html, template.slug, host.slug ),
		css: renameTemplateClass( template.css, template.slug, host.slug ),
	}, overview.shortcodes ? { shortcodes: overview.shortcodes } : {} ) : null;

	return (
		<Dialog
			title={ t( 'Import a template' ) }
			onClose={ onClose }
			size="large"
			actions={ (
				<>
					<button type="button" className="button button-primary" disabled={ busy || ! template } onClick={ add }>{ busy ? t( 'Adding…' ) : t( 'Add to my templates' ) }</button>
					<button type="button" className="button" onClick={ onClose }>{ t( 'Cancel' ) }</button>
					<span className="wprm-te-dialog-actions-text">{ t( 'Nothing changes for readers: an imported template is used nowhere until you choose where.' ) }</span>
				</>
			) }
		>
			{ ! template && (
				<>
					<label className="wprm-te-field">
						<span>{ t( 'Paste an exported template' ) }</span>
						<textarea className="wprm-te-input wprm-te-code-text" rows={ 8 } value={ text } onChange={ ( event ) => look( event.target.value ) } />
					</label>
					<p>
						<label className="button">
							<Icon name="upload" size={ 16 } /> { t( 'Or choose a file' ) }
							<input type="file" accept=".json,application/json,text/plain" className="screen-reader-text" onChange={ chooseFile } />
						</label>
					</p>
					{ read && read.error && <div className="wprm-te-notice is-error" role="alert"><Icon name="warning" /><span>{ read.error }</span></div> }
				</>
			) }
			{ template && (
				<div className="wprm-te-import-look">
					<div className="wprm-te-import-details">
						<label className="wprm-te-field">
							<span>{ t( 'Name' ) }</span>
							<input type="text" className="wprm-te-input" value={ name } onChange={ ( event ) => setName( event.target.value ) } />
						</label>
						<dl>
							<dt>{ t( 'What it is for' ) }</dt>
							<dd>{ t( TYPE_NAMES[ template.type ] ) }</dd>
							<dt>{ t( 'Fonts it loads' ) }</dt>
							<dd>{ template.fonts.length ? template.fonts.join( ', ' ) : t( 'None' ) }</dd>
						</dl>
						{ read.warnings.map( ( warning ) => <div key={ warning } className="wprm-te-notice is-warning" role="status"><Icon name="warning" /><span>{ warning }</span></div> ) }
						<button type="button" className="button-link" onClick={ () => look( '' ) }>{ t( 'Import something else' ) }</button>
						{ failure && <RequestFailureInline failure={ failure.failure || failure } /> }
					</div>
					<div className="wprm-te-import-preview">
						{ canvasUrl && host && (
							<Canvas
								key={ host.slug }
								slug={ host.slug }
								canvasUrl={ canvasUrl }
								doc={ doc }
								content={ { name, fonts: template.fonts } }
								siteStyles={ {} }
								recipeId={ ( overview.recipes || {} ).chosen || 'demo' }
								place={ placeForType( template.type ) }
								editable={ false }
								frameLabel={ t( 'Preview of the imported template' ) }
							/>
						) }
					</div>
				</div>
			) }
		</Dialog>
	);
}
