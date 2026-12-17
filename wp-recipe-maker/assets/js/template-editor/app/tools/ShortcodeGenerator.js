/**
 * Shortcode Generator (the first screen's More menu): every part of a
 * recipe can be shown anywhere in a post with its shortcode. Pick a part or paste a shortcode,
 * change its settings with the editor's controls, see it with a recipe, and copy it.
 * Ported from the old editor's main/shortcode-generator in the new look.
 */
import React, { useEffect, useMemo, useState } from 'react';

import Api from '../../api';
import { t } from '../../i18n';
import Blocks from '../../schema/blocks';
import { shortcodeName } from '../../schema/describe';
import { findShortcode } from '../../schema/generator';
import { groupProperties, shortcodeProperties } from '../../schema/properties';
import { applyOperation, parseTemplate } from '../../source';
import { PropertyControl } from '../../controls';
import Canvas from '../canvas/Canvas';
import { ShownWith } from '../editor/CanvasToolbar';
import { Page, placeForType } from '../home/common';
import Icon from '../Icon';
import { controlContext } from '../editor/Inspector';
import { blockText } from '../../schema/catalog';

const parse = ( text, shortcodes ) => {
	try {
		const doc = parseTemplate( { html: text, css: '' }, shortcodes ? { shortcodes } : {} );
		const id = doc.html.order.find( ( entry ) => 'shortcode' === doc.html.nodes[ entry ].kind );
		return id ? { doc, id } : null;
	} catch ( error ) {
		return null;
	}
};

/**
 * The screen.
 *
 * @param {object} props { overview, navigate, back, id }.
 * @return {JSX.Element} Screen.
 */
export default function ShortcodeGenerator( { overview, navigate, back, id } ) {
	// Shortcodes with settings the generator knows (their attributes), and every registered
	// shortcode, for reading the code.
	const known = ( window.wprm_admin_template && window.wprm_admin_template.shortcodes ) || {};
	const registered = overview.shortcodes || null;
	const groups = useMemo( () => Object.values( Blocks.addBlockGroups() ).map( ( group ) => ( {
		...group,
		shortcodes: group.shortcodes.filter( ( entry ) => known[ entry.id ] ),
	} ) ).filter( ( group ) => group.shortcodes.length ), [] );

	const [ text, setText ] = useState( () => ( id && known[ id ] ? blockText( id ) : '' ) );
	const [ pasted, setPasted ] = useState( '' );
	const [ copied, setCopied ] = useState( null );
	const [ recipes, setRecipes ] = useState( overview.recipes || { chosen: 'demo', names: {} } );
	const [ address, setAddress ] = useState( null );

	const parsed = useMemo( () => ( text ? parse( text, registered ) : null ), [ text ] );
	const node = parsed ? parsed.doc.html.nodes[ parsed.id ] : null;

	// The preview renders the shortcode on its own, in the recipe card's place.
	const place = ( overview.places || [] ).find( ( entry ) => entry.id === `${ placeForType( 'recipe' ) }:food` );
	const slug = place && place.template ? place.template : ( ( overview.templates || [] ).find( ( template ) => 'recipe' === template.type ) || {} ).slug;
	useEffect( () => {
		if ( slug ) {
			Api.urls( slug, { place: 'recipe' } ).then( ( result ) => result.ok && setAddress( result.data.canvasUrl ) );
		}
	}, [ slug ] );

	const choose = ( shortcode ) => {
		setText( shortcode ? blockText( shortcode ) : '' );
		setCopied( null );
		navigate( { name: 'shortcode', id: shortcode || null }, { replace: true } );
	};

	const fromPaste = findShortcode( pasted, known );

	const change = ( property, value ) => {
		// null takes the attribute out, so the block's default applies again (an ordered choice's "Use
		// the default list", review 17).
		const result = applyOperation( parsed.doc, null === value ? { type: 'removeAttribute', id: parsed.id, name: property.id } : { type: 'setAttribute', id: parsed.id, name: property.id, value } );
		setText( result.html.source );
		setCopied( null );
	};

	const copy = () => {
		if ( navigator.clipboard && navigator.clipboard.writeText ) {
			navigator.clipboard.writeText( text ).then( () => setCopied( 'ok' ), () => setCopied( 'failed' ) );
		} else {
			setCopied( 'failed' );
		}
	};

	const chooseRecipe = ( recipeId ) => {
		setRecipes( { ...recipes, chosen: recipeId } );
		Api.chooseRecipe( recipeId ).then( ( result ) => result.ok && setRecipes( result.data ) );
	};

	const context = parsed ? controlContext( parsed.doc, {}, overview.templates || [] ) : {};
	const propertyGroups = node ? groupProperties( shortcodeProperties( node, known ) ) : [];

	return (
		<Page
			className="wprm-te-generator"
			title={ t( 'Shortcode Generator' ) }
			subtitle={ t( 'Every part of a recipe can show anywhere in a post, outside the recipe card. Set it up here and copy the code into the post.' ) }
			back={ { label: back.label, onClick: back.go } }
		>
			<div className="wprm-te-generator-layout">
				<div className="wprm-te-generator-side">
					<section className="wprm-te-generator-pick" aria-labelledby="wprm-te-generator-pick">
						<h2 id="wprm-te-generator-pick">{ t( 'What to show' ) }</h2>
						<label htmlFor="wprm-te-generator-select">{ t( 'Choose a part of the recipe' ) }</label>
						<select id="wprm-te-generator-select" value={ node ? node.name : '' } onChange={ ( event ) => choose( event.target.value ) }>
							<option value="">{ t( 'Choose…' ) }</option>
							{ groups.map( ( group ) => (
								<optgroup key={ group.group } label={ t( group.group ) }>
									{ group.shortcodes.map( ( entry ) => <option key={ entry.id } value={ entry.id }>{ shortcodeName( entry.id ) }</option> ) }
								</optgroup>
							) ) }
						</select>
						<label htmlFor="wprm-te-generator-paste">{ t( 'Or paste code you already use, to change it' ) }</label>
						<div className="wprm-te-generator-paste">
							<input id="wprm-te-generator-paste" type="text" value={ pasted } placeholder="[wprm-recipe-name]" onChange={ ( event ) => setPasted( event.target.value ) } aria-describedby="wprm-te-generator-paste-help" />
							<button type="button" className="button button-compact" disabled={ ! fromPaste } onClick={ () => {
								setText( fromPaste );
								setPasted( '' );
								setCopied( null );
							} }>{ t( 'Use it' ) }</button>
						</div>
						<p id="wprm-te-generator-paste-help" className={ pasted.trim() && ! fromPaste ? 'wprm-te-error-text' : 'wprm-te-muted' } role={ pasted.trim() && ! fromPaste ? 'alert' : undefined }>
							{ pasted.trim() && ! fromPaste ? t( 'This is not code for a part of a recipe.' ) : t( 'Like [wprm-recipe-name tag="h2"].' ) }
						</p>
					</section>

					{ node && (
						<section className="wprm-te-generator-settings" aria-labelledby="wprm-te-generator-settings">
							<h2 id="wprm-te-generator-settings">{ t( 'Settings of %name%', { name: shortcodeName( node.name ) } ) }</h2>
							{ propertyGroups.length ? propertyGroups.map( ( group ) => (
								<div key={ group.header ? group.header.id : 'first' } className="wprm-te-generator-group">
									{ group.header && <h3>{ group.header.name }</h3> }
									{ group.properties.map( ( property ) => (
										<PropertyControl key={ property.id } property={ property } context={ context } onChange={ ( value ) => change( property, value ) } />
									) ) }
								</div>
							) ) : <p className="wprm-te-muted">{ t( 'This part has no settings.' ) }</p> }
						</section>
					) }
				</div>

				<div className="wprm-te-generator-main">
					{ node ? (
						<>
							<section className="wprm-te-generator-code" aria-labelledby="wprm-te-generator-code">
								<h2 id="wprm-te-generator-code">{ t( 'Code for the post' ) }</h2>
								<textarea readOnly rows="3" value={ text } aria-labelledby="wprm-te-generator-code" onFocus={ ( event ) => event.target.select() } />
								<div className="wprm-te-generator-actions">
									<button type="button" className="button button-primary button-compact" onClick={ copy }><Icon name="copy" size={ 16 } /> { t( 'Copy' ) }</button>
									<button type="button" className="button button-compact" onClick={ () => choose( null ) }>{ t( 'Start over' ) }</button>
									<span role="status" className={ 'failed' === copied ? 'wprm-te-error-text' : 'wprm-te-muted' }>
										{ 'ok' === copied && t( 'Copied. Paste it in a post.' ) }
										{ 'failed' === copied && t( 'Your browser did not let us copy it. Select the code above and copy it with Ctrl+C or Cmd+C.' ) }
									</span>
								</div>
								<p className="wprm-te-muted">{ t( 'It shows the recipe of the post it is in. To show another recipe, add id="123" with that recipe\'s ID.' ) }</p>
							</section>
							<section className="wprm-te-generator-preview" aria-label={ t( 'Preview' ) }>
								<div className="wprm-te-generator-preview-bar">
									<ShownWith recipes={ recipes } onRecipe={ chooseRecipe } />
								</div>
								{ address ? (
									<Canvas
										slug={ slug }
										canvasUrl={ address }
										doc={ parsed.doc }
										content={ { name: '', fonts: [] } }
										recipeId={ recipes.chosen }
										place="recipe"
										editable={ false }
										frameLabel={ t( 'Preview of %name%', { name: shortcodeName( node.name ) } ) }
									/>
								) : <p className="wprm-te-muted" role="status">{ t( 'Loading the preview…' ) }</p> }
							</section>
						</>
					) : (
						<div className="wprm-te-generator-empty">
							<Icon name="code" size={ 28 } />
							<p>{ t( 'Choose a part of the recipe, like its name, a Print button or the ingredients, to set it up here.' ) }</p>
						</div>
					) }
				</div>
			</div>
		</Page>
	);
}
