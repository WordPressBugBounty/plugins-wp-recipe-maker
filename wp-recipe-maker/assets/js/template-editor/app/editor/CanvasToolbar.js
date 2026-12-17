/**
 * Above the canvas: "Shown with" (the recipe the template is shown with), the views (desktop,
 * phone, print, an exact width) and "Check in a real post".
 */
import React, { useState } from 'react';
import Api from 'Shared/Api';

import { t } from '../../i18n';
import Icon from '../Icon';
import useLatest from '../latest';
import usePopover from '../popovers';
import { useEditor } from './context';
import RealPostDialog from '../dialogs/RealPostDialog';

/**
 * "Shown with": the site's usual recipe, the one with the longest name, one without a photo,
 * the demo recipe, or any recipe found by name.
 *
 * @param {object} props { recipes, onRecipe }.
 * @return {JSX.Element} Picker.
 */
export function ShownWith( { recipes, onRecipe } ) {
	const [ searching, setSearching ] = useState( false );
	const [ query, setQuery ] = useState( '' );
	const [ found, setFound ] = useState( null );
	const latestSearch = useLatest();
	const box = usePopover( searching, () => setSearching( false ) );
	const names = recipes.names || {};
	const options = [];
	const add = ( id, label ) => {
		if ( id && ! options.some( ( option ) => String( option.id ) === String( id ) ) ) {
			options.push( { id, label } );
		}
	};
	add( recipes.chosen, names[ recipes.chosen ] || t( 'Recipe %id%', { id: recipes.chosen } ) );
	if ( recipes.hasRecipes ) {
		add( recipes.usual, t( 'Latest: %name%', { name: names[ recipes.usual ] || recipes.usual } ) );
		add( recipes.long, t( 'Long name: %name%', { name: names[ recipes.long ] || recipes.long } ) );
		add( recipes.noPhoto, t( 'No photo: %name%', { name: names[ recipes.noPhoto ] || recipes.noPhoto } ) );
	}
	add( 'demo', t( 'Demo recipe' ) );
	( found || [] ).forEach( ( recipe ) => add( recipe.id, recipe.text ) );

	const search = ( value ) => {
		setQuery( value );
		if ( value.trim().length < 2 ) {
			latestSearch( null );
			setFound( null );
			return;
		}
		latestSearch( Api.template.searchRecipes( value ) ).then( ( list ) => setFound( list || [] ) );
	};

	return (
		<div className="wprm-te-shown-with" ref={ box }>
			<label className="wprm-te-shown-with-box">
				<span className="wprm-te-shown-with-label wprm-te-bar-long">{ t( 'Shown with' ) }</span>
				<select className="wprm-te-select" aria-label={ t( 'Shown with' ) } value={ recipes.chosen } onChange={ ( event ) => onRecipe( 'demo' === event.target.value ? 'demo' : parseInt( event.target.value, 10 ) ) }>
					{ options.map( ( option ) => <option key={ option.id } value={ option.id }>{ option.label }</option> ) }
				</select>
			</label>
			<button type="button" className={ `wprm-te-icon-button${ searching ? ' is-on' : '' }` } aria-expanded={ searching } onClick={ () => setSearching( ! searching ) } aria-label={ t( 'Find another recipe' ) } data-wprm-te-tip={ t( 'Find another recipe' ) }><Icon name="search" /></button>
			{ searching && (
				<div className="wprm-te-popover wprm-te-recipe-search" role="dialog" aria-label={ t( 'Find a recipe by name' ) }>
					<div className="wprm-te-search wprm-te-recipe-search-field">
						<Icon name="search" size={ 14 } />
						<input type="search" autoFocus aria-label={ t( 'Find a recipe by name' ) } placeholder={ t( 'Find a recipe by name' ) } value={ query } onChange={ ( event ) => search( event.target.value ) } />
					</div>
					{ ! recipes.hasRecipes && <p className="wprm-te-row-help">{ t( 'Your site has no recipes yet, so the demo recipe is shown. Create a recipe on the Manage page to see your own.' ) }</p> }
					{ recipes.hasRecipes && ! found && <p className="wprm-te-recipe-search-hint">{ t( 'Type two letters or more.' ) }</p> }
					{ found && ! found.length && <p className="wprm-te-recipe-search-hint">{ t( 'No recipe found.' ) }</p> }
					{ found && found.length > 0 && (
						<ul className="wprm-te-recipe-search-results">
							{ found.slice( 0, 10 ).map( ( recipe ) => (
								<li key={ recipe.id }><button type="button" onClick={ () => { onRecipe( recipe.id ); setSearching( false ); } }>{ recipe.text }</button></li>
							) ) }
						</ul>
					) }
				</div>
			) }
		</div>
	);
}

/**
 * Button that folds a side panel away or brings it back. The panel has it in its tab row; the
 * canvas toolbar has it while the panel is folded away.
 *
 * @param {object} props { folding, side, onlyFolded }.
 * @return {JSX.Element|null} Button.
 */
export function FoldButton( { folding, side, onlyFolded = false } ) {
	if ( ! folding || ( onlyFolded && ! folding.folded[ side ] ) ) {
		return null;
	}
	const folded = folding.folded[ side ];
	const label = 'left' === side
		? ( folded ? t( 'Show the outline' ) : t( 'Hide the outline' ) )
		: ( folded ? t( 'Show the properties' ) : t( 'Hide the properties' ) );
	// A folded panel's button says which panel it brings back (Neon 1.7).
	return (
		<button type="button" className={ `wprm-te-icon-button wprm-te-fold is-${ side }${ folded ? ' is-folded' : '' }` } aria-expanded={ ! folded } aria-label={ label } data-wprm-te-tip={ label } onClick={ () => folding.toggle( side ) }>
			<Icon name={ 'left' === side ? 'panelLeft' : 'panelRight' } size={ 18 } />
			{ folded && <span className="wprm-te-fold-label" aria-hidden="true">{ 'left' === side ? t( 'Outline' ) : t( 'Styles' ) }</span> }
		</button>
	);
}

// The selected block's two action bars share this shortcut while Styles is closed.
export function EditBlockButton( { outline = false } ) {
	const editor = useEditor();
	if ( ! editor.folding.folded.right ) {
		return null;
	}
	const label = t( 'Edit block' );
	return (
		<button type="button" className={ outline ? 'wprm-te-icon-button' : undefined } onClick={ editor.showInspector } aria-label={ label } data-wprm-te-tip={ label }>
			<Icon name="pencil" size={ outline ? 14 : 16 } />
		</button>
	);
}

/**
 * How much smaller than its real size a preview is drawn to fit, as a whole percentage: nothing at
 * 100%. "84%" next to the width box, or "Shown at 84%" in a preview's bar.
 *
 * @param {object} props { scale (below 1 when drawn smaller), width (px readers see), long }.
 * @return {JSX.Element|null} Note.
 */
export function ScaleNote( { scale, width, long = false } ) {
	const percent = Math.round( ( scale || 1 ) * 100 );
	if ( ! width || percent >= 100 ) {
		return null;
	}
	const tip = t( 'Shown smaller to fit your window. Readers see it %width% px wide.', { width: Math.round( width ) } );
	return (
		<span className={ `wprm-te-scale${ long ? ' is-long' : '' }` } tabIndex={ 0 } data-wprm-te-tip={ tip }>
			{ long ? t( 'Shown at %percent%%', { percent } ) : `${ percent }%` }
			<span className="screen-reader-text">{ `. ${ tip }` }</span>
		</span>
	);
}

// The widest the card can be shown: wider than most posts, for themes without a sidebar.
export const MAX_WIDTH = 1600;

/**
 * The exact width: shows the width the canvas has now, and takes a new one on Enter or when the
 * field is left (not on every key, which would show the card 7 px wide on the way to 700).
 *
 * @param {object} props { view, onView, inUse: width in pixels the canvas has now }.
 * @return {JSX.Element} Field.
 */
function WidthBox( { view, onView, inUse } ) {
	const [ typed, setTyped ] = useState( null );
	const shown = null !== typed ? typed : String( 'width' === view.mode && view.width ? view.width : ( inUse || '' ) );
	const commit = () => {
		if ( null === typed ) {
			return;
		}
		const width = parseInt( typed, 10 );
		setTyped( null );
		if ( ! width ) {
			onView( { mode: 'desktop', width: null } );
		} else if ( width !== inUse || 'width' === view.mode ) {
			onView( { mode: 'width', width: Math.min( MAX_WIDTH, Math.max( 240, width ) ) } );
		}
	};
	return (
		<label className={ `wprm-te-width${ 'width' === view.mode ? ' is-on' : '' }` } data-wprm-te-tip={ t( 'Show the recipe card at an exact width, up to %max% px', { max: MAX_WIDTH } ) }>
			<input
				type="number"
				min="240"
				max={ MAX_WIDTH }
				className="wprm-te-input"
				aria-label={ t( 'Exact width in pixels' ) }
				value={ shown }
				onChange={ ( event ) => setTyped( event.target.value ) }
				onBlur={ commit }
				onKeyDown={ ( event ) => {
					if ( 'Enter' === event.key ) {
						event.preventDefault();
						commit();
					} else if ( 'Escape' === event.key ) {
						setTyped( null );
					}
				} }
			/>
			<span>px</span>
		</label>
	);
}

export default function CanvasToolbar( { view, onView, recipes, onRecipe, folding = null, inUse = null, scale = null } ) {
	const editor = useEditor();
	const [ realPost, setRealPost ] = useState( false );
	const views = [
		{ mode: 'desktop', label: t( 'Desktop' ), icon: 'desktop' },
		{ mode: 'phone', label: t( 'Phone' ), icon: 'phone' },
	];
	if ( 'recipe' === editor.place ) {
		views.push( { mode: 'print', label: t( 'Print' ), icon: 'print' } );
	}
	return (
		<div className="wprm-te-canvas-toolbar">
			<FoldButton folding={ folding } side="left" onlyFolded />
			<ShownWith recipes={ recipes } onRecipe={ onRecipe } />
			<div className="wprm-te-segmented" role="group" aria-label={ t( 'View' ) }>
				{ views.map( ( entry ) => (
					<button key={ entry.mode } type="button" aria-pressed={ entry.mode === view.mode } className={ entry.mode === view.mode ? 'is-on' : '' } onClick={ () => onView( { mode: entry.mode, width: view.width } ) }>
						<Icon name={ entry.icon } /> { entry.label }
					</button>
				) ) }
			</div>
			<WidthBox view={ view } onView={ onView } inUse={ inUse } />
			{ scale && <ScaleNote scale={ scale.scale } width={ scale.width } /> }
			<button type="button" className="button button-compact wprm-te-real-post-button" aria-label={ t( 'Check in a real post' ) } data-wprm-te-tip={ t( 'Check in a real post' ) } onClick={ () => editor.whenSaved( 'realPost', () => setRealPost( true ) ) }>
				<span className="wprm-te-bar-long" aria-hidden="true">{ t( 'Check in a real post' ) }</span>
				<span className="wprm-te-bar-short" aria-hidden="true">{ t( 'Real post' ) }</span>
				<Icon name="external" size={ 14 } />
			</button>
			{ realPost && (
				<RealPostDialog
					onClose={ () => setRealPost( false ) }
					onUseWidth={ ( width ) => {
						setRealPost( false );
						onView( { mode: 'width', width: Math.min( MAX_WIDTH, Math.max( 240, width ) ) } );
					} }
				/>
			) }
			<FoldButton folding={ folding } side="right" onlyFolded />
		</div>
	);
}
