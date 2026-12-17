/**
 * Property controls of the inspector, one per property type: color, dropdown, toggle, text,
 * number, size, font, icon, image, image_size, header and info. Every control has a visible
 * label tied to its input, works with the keyboard and asks nothing through browser dialogs.
 *
 * A control calls onChange( value, { typing } ): typing marks changes made key by key, which
 * the history merges into one step per burst.
 */
import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import Media from 'Modal/general/Media';

import { t } from '../i18n';
import Icon from '../app/Icon';
import IconPicker, { IconThumbnail } from './IconPicker';
import FontPicker from './FontPicker';
import OrderedControl from './OrderedControl';
import { orderedSpec } from '../schema/ordered';
import { FONT_GROUPS, fontFamilies } from './fonts';

const thumbnailSizes = () => {
	const sizes = ( window.wprm_admin_template && window.wprm_admin_template.thumbnail_sizes ) || [];
	return Array.isArray( sizes ) ? sizes : Object.values( sizes );
};

/**
 * A row with a label and the control.
 *
 * Round 7: label at the left and control at the right, on one line, in every panel. Only a control
 * that needs the panel's width is stacked under its label (wide).
 *
 * @param {object} props { label, htmlFor, children, wide (stacked: label above, control at full width), compact (a small control at its own width), help }.
 * @return {JSX.Element} Row.
 */
export function Row( { label, htmlFor, children, wide = false, wideWhenNarrow = false, compact = false, help = '', labelId, extra = null, rowRef = null, onBlur = undefined } ) {
	return (
		<div ref={ rowRef } onBlur={ onBlur } className={ `wprm-te-row${ wide ? ' wprm-te-row-wide' : '' }${ ! wide && wideWhenNarrow ? ' wprm-te-row-wide-narrow' : '' }${ compact ? ' wprm-te-row-compact' : '' }` }>
			<div className="wprm-te-row-head">
				{ htmlFor ? <label className="wprm-te-row-label" htmlFor={ htmlFor } id={ labelId }>{ label }</label> : <span className="wprm-te-row-label" id={ labelId }>{ label }</span> }
				{ extra }
			</div>
			<div className="wprm-te-row-control">
				{ children }
			</div>
			{ help && <p className="wprm-te-row-help">{ helpParts( help ) }</p> }
		</div>
	);
}

/**
 * Help text with its placeholders set as code (round 6): short ones in the line, long examples
 * like %type{food=Ingredients|howto=Materials|default=Ingredients}% on a line of their own.
 *
 * @param {string} help Help text.
 * @return {Array|string} Text and code parts.
 */
export function helpParts( help ) {
	const pattern = /%[^\s%]+%/g;
	if ( 'string' !== typeof help || ! pattern.test( help ) ) {
		return help;
	}
	pattern.lastIndex = 0;
	const parts = [];
	let last = 0;
	let match;
	while ( ( match = pattern.exec( help ) ) ) {
		const long = 20 < match[ 0 ].length;
		parts.push( help.slice( last, match.index ) );
		parts.push( <code key={ match.index } className={ long ? 'is-example' : undefined }>{ match[ 0 ] }</code> );
		last = match.index + match[ 0 ].length;
		// A lone full stop after an example on its own line would start a line of its own.
		if ( long && /^\.\s*$/.test( help.slice( last ) ) ) {
			last = help.length;
		}
	}
	parts.push( help.slice( last ) );
	return parts.filter( ( part ) => '' !== part );
}

/**
 * Text field that keeps its own value while typing.
 *
 * @param {object} props Props.
 * @return {JSX.Element} Field.
 */
function TextInput( { id, value, onChange, placeholder = '', type = 'text', className = '', multiline = false, ...rest } ) {
	const [ local, setLocal ] = useState( value );
	const [ focused, setFocused ] = useState( false );
	const area = useRef( null );
	useEffect( () => {
		if ( ! focused ) {
			setLocal( value );
		}
	}, [ value, focused ] );
	// The wrapping field is as tall as its text: measured when the text changes and when its width
	// does (a closed section opening, the panel resizing).
	const fit = () => {
		const field = area.current;
		if ( ! field || ! field.clientWidth ) {
			return;
		}
		field.style.height = 'auto';
		field.style.height = `${ field.scrollHeight + field.offsetHeight - field.clientHeight }px`;
	};
	useLayoutEffect( fit, [ local, multiline ] );
	useEffect( () => {
		if ( ! area.current || 'undefined' === typeof ResizeObserver ) {
			return undefined;
		}
		let width = area.current.clientWidth;
		const observer = new ResizeObserver( () => {
			if ( area.current && area.current.clientWidth !== width ) {
				width = area.current.clientWidth;
				fit();
			}
		} );
		observer.observe( area.current );
		return () => observer.disconnect();
	}, [ multiline ] );
	if ( multiline ) {
		// One line of text that wraps, so all of it can be read in the narrow panel ("Check out
		// this recipe!", "ingredients, equipment, instructions"); Enter adds no line break (round 6).
		const text = String( local ?? '' );
		return (
			<textarea
				ref={ area }
				id={ id }
				className={ `wprm-te-input wprm-te-input-wrap ${ className }` }
				value={ text }
				rows={ 1 }
				placeholder={ placeholder }
				onFocus={ () => setFocused( true ) }
				onBlur={ () => setFocused( false ) }
				onKeyDown={ ( event ) => {
					if ( 'Enter' === event.key ) {
						event.preventDefault();
					}
				} }
				onChange={ ( event ) => {
					const next = event.target.value.replace( /[\r\n]+/g, ' ' );
					setLocal( next );
					onChange( next, { typing: true } );
				} }
				{ ...rest }
			/>
		);
	}
	return (
		<input
			id={ id }
			type={ type }
			className={ `wprm-te-input ${ className }` }
			value={ local ?? '' }
			placeholder={ placeholder }
			onFocus={ () => setFocused( true ) }
			onBlur={ () => setFocused( false ) }
			onChange={ ( event ) => {
				setLocal( event.target.value );
				onChange( event.target.value, { typing: true } );
			} }
			{ ...rest }
		/>
	);
}

/**
 * A number, always shown and written with a point ("0.9"), whatever the browser's language: a
 * number field would show "0,9" in some languages, and CSS needs the point. A comma typed is taken
 * as a point. Arrow up and down step the number.
 *
 * @param {object} props { id, value, onChange( value, meta ), step }.
 * @return {JSX.Element} Field.
 */
export function NumberInput( { id, value, onChange, step = 1, className = '', ...rest } ) {
	const decimals = ( String( step ).split( '.' )[ 1 ] || '' ).length;
	const stepBy = ( direction ) => {
		const current = parseFloat( String( value ?? '' ).replace( ',', '.' ) );
		const next = ( Number.isFinite( current ) ? current : 0 ) + ( direction * Number( step ) );
		const places = Math.max( decimals, ( String( value ?? '' ).split( /[.,]/ )[ 1 ] || '' ).length );
		onChange( String( Number( next.toFixed( places ) ) ) );
	};
	return (
		<TextInput
			id={ id }
			inputMode="decimal"
			className={ `wprm-te-number-input ${ className }` }
			value={ value }
			onChange={ ( next, meta ) => onChange( String( next ).replace( /,/g, '.' ).replace( /[^\d.+-]/g, '' ), meta ) }
			onKeyDown={ ( event ) => {
				if ( 'ArrowUp' === event.key || 'ArrowDown' === event.key ) {
					event.preventDefault();
					stepBy( 'ArrowUp' === event.key ? 1 : -1 );
				}
			} }
			{ ...rest }
		/>
	);
}

const isHexColor = ( value ) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test( value || '' );

/**
 * Color: swatches of the template and the theme, a color picker, and a field for any CSS value
 * (variables too).
 *
 * @param {object} props Props.
 * @return {JSX.Element} Control.
 */
export function ColorControl( { property, value, onChange, context = {} } ) {
	const id = useId();
	const [ open, setOpen ] = useState( false );
	const swatch = ( color, label, shown = '' ) => (
		<button
			key={ label + color }
			type="button"
			className={ `wprm-te-swatch${ color === value ? ' is-selected' : '' }` }
			style={ { background: shown || color } }
			aria-pressed={ color === value }
			aria-label={ t( '%name%: %color%', { name: label, color } ) }
			data-wprm-te-tip={ label }
			onClick={ () => onChange( color ) }
		/>
	);
	const own = ( context.templateColors || [] ).slice( 0, 8 );
	const theme = ( context.themeColors || [] ).slice( 0, 16 );
	const shownValue = ( theme.find( ( entry ) => entry.value === value ) || {} ).shown;
	return (
		<div className="wprm-te-color">
			<div className={ `wprm-te-color-current${ '' === String( value ).trim() ? ' is-unset' : '' }` }>
				<input
					type="color"
					id={ id }
					aria-label={ t( 'Pick a color for %name%', { name: property.name } ) }
					value={ isHexColor( value ) ? ( 4 === value.length ? '#' + value.slice( 1 ).split( '' ).map( ( c ) => c + c ).join( '' ) : value ) : ( isHexColor( shownValue ) ? shownValue : '#000000' ) }
					onChange={ ( event ) => onChange( event.target.value, { typing: true } ) }
				/>
				<TextInput
					value={ value }
					aria-label={ t( '%name% as a CSS value', { name: property.name } ) }
					placeholder={ t( 'Not set' ) }
					className="wprm-te-color-text"
					onChange={ onChange }
				/>
				{ ( own.length > 0 || theme.length > 0 ) && (
					<button type="button" className="wprm-te-icon-button wprm-te-color-more" aria-expanded={ open } aria-label={ t( 'Colors to choose from for %name%', { name: property.name } ) } data-wprm-te-tip={ t( 'Colors to choose from' ) } onClick={ () => setOpen( ! open ) }>
						<Icon name="palette" />
					</button>
				) }
			</div>
			{ open && own.length > 0 && (
				<div className="wprm-te-swatches" role="group" aria-label={ t( "This template's colors" ) }>
					<span className="wprm-te-swatches-label">{ t( "This template's colors" ) }</span>
					<div>{ own.map( ( entry ) => swatch( entry.value, entry.name ) ) }</div>
				</div>
			) }
			{ open && theme.length > 0 && (
				<div className="wprm-te-swatches" role="group" aria-label={ t( "Your theme's colors" ) }>
					<span className="wprm-te-swatches-label">{ t( "Your theme's colors" ) }</span>
					<div>{ theme.map( ( entry ) => swatch( entry.value, entry.name, entry.shown ) ) }</div>
				</div>
			) }
		</div>
	);
}

/**
 * Dropdown.
 *
 * @param {object} props Props.
 * @return {JSX.Element} Control.
 */
export function SelectControl( { id, value, options, onChange } ) {
	const entries = Array.isArray( options ) ? options.map( ( option ) => [ option.value, option.label ] ) : Object.entries( options || {} );
	const known = entries.some( ( [ key ] ) => key === value );
	return (
		<select id={ id } className="wprm-te-select" value={ value } onChange={ ( event ) => onChange( event.target.value ) }>
			{ ! known && <option value={ value }>{ value || t( '(none)' ) }</option> }
			{ entries.map( ( [ key, label ] ) => <option key={ key } value={ key }>{ label }</option> ) }
		</select>
	);
}

/**
 * Template: the templates of a type by name, with "follow the setting" (an empty value) first.
 * A template this plan cannot use is listed but cannot be picked.
 *
 * @param {object} props { id, property ({ template_type, follow }), value, onChange, context ({ templates }) }.
 * @return {JSX.Element} Control.
 */
export function TemplateControl( { id, property, value, onChange, context = {} } ) {
	const type = property.template_type || 'recipe';
	const templates = ( context.templates || [] ).filter( ( template ) => template.type === type );
	const known = '' === value || templates.some( ( template ) => template.slug === value );
	return (
		<select id={ id } className="wprm-te-select" value={ value } onChange={ ( event ) => onChange( event.target.value ) }>
			<option value="">{ property.follow || t( 'Follow the setting' ) }</option>
			{ ! known && <option value={ value }>{ t( '%slug% (not found on this site)', { slug: value } ) }</option> }
			{ templates.map( ( template ) => {
				const locked = false === template.available && template.slug !== value;
				return <option key={ template.slug } value={ template.slug } disabled={ locked }>{ locked ? t( '%name% (needs a paid plan)', { name: template.name } ) : template.name }</option>;
			} ) }
		</select>
	);
}

/**
 * Toggle switch.
 *
 * @param {object} props Props.
 * @return {JSX.Element} Control.
 */
export function ToggleControl( { id, checked, onChange, label } ) {
	return (
		<button
			id={ id }
			type="button"
			role="switch"
			aria-checked={ checked }
			aria-label={ label }
			className={ `wprm-te-toggle${ checked ? ' is-on' : '' }` }
			onClick={ () => onChange( ! checked ) }
		><span /></button>
	);
}

/**
 * Size: a number with px, em, rem or %.
 *
 * @param {object} props Props.
 * @return {JSX.Element} Control.
 */
export function SizeControl( { id, property, value, onChange } ) {
	const match = String( value || '' ).match( /^\s*([+-]?\d*\.?\d*)\s*([a-z%]*)\s*$/i );
	const number = match ? match[ 1 ] : '';
	const unit = match ? match[ 2 ] : '';
	const units = [ 'px', 'em', 'rem', '%' ];
	if ( unit && ! units.includes( unit ) ) {
		units.push( unit );
	}
	if ( ! match ) {
		return <TextInput id={ id } value={ value } onChange={ onChange } />;
	}
	return (
		<div className="wprm-te-size">
			<NumberInput id={ id } step={ 'px' === unit || ! unit ? 1 : 0.1 } value={ number } onChange={ ( next, meta ) => onChange( `${ next }${ unit || 'px' }`, meta ) } />
			{ /* The unit as a small select next to the number, like WordPress's own unit control: four
			   unit buttons did not fit the panel (round 6). */ }
			<select className="wprm-te-select wprm-te-unit" value={ unit || 'px' } aria-label={ t( 'Unit of %name%', { name: property.name } ) } onChange={ ( event ) => onChange( `${ number }${ event.target.value }` ) }>
				{ units.map( ( option ) => <option key={ option } value={ option }>{ option }</option> ) }
			</select>
		</div>
	);
}

/**
 * Font: the bundled and system fonts, the theme's fonts, or any family.
 *
 * @param {object} props Props.
 * @return {JSX.Element} Control.
 */
export function FontControl( { id, value, onChange, context = {} } ) {
	const groups = [ ...FONT_GROUPS ];
	if ( context.themeFonts && context.themeFonts.length ) {
		groups.splice( 1, 0, { label: t( "Your theme's fonts" ), options: context.themeFonts } );
	}
	// One list, as everywhere: a font typed before is one of its options. The text field only
	// shows while someone types a font of their own.
	const [ typing, setTyping ] = useState( false );
	return (
		<div className="wprm-te-font">
			<FontPicker
				id={ id }
				value={ value }
				groups={ groups }
				onChange={ ( next ) => {
					setTyping( false );
					onChange( next, { font: true } );
				} }
				onType={ () => setTyping( true ) }
			/>
			{ typing && (
				<TextInput
					value={ value }
					autoFocus
					placeholder={ t( 'Like Lora, Georgia, serif' ) }
					aria-label={ t( 'Font family' ) }
					onChange={ ( next, meta ) => onChange( next, { ...meta, font: true } ) }
					onKeyDown={ ( event ) => ( 'Enter' === event.key || 'Escape' === event.key ) && setTyping( false ) }
				/>
			) }
		</div>
	);
}

/**
 * The small remove button of the icon and image controls: an icon with a tooltip, so the control
 * stays one line (round 6).
 *
 * @param {object} props { label, onClick }.
 * @return {JSX.Element} Button.
 */
function RemoveButton( { label, onClick } ) {
	return (
		<button type="button" className="wprm-te-remove-value" aria-label={ label } data-wprm-te-tip={ label } onClick={ onClick }>
			<Icon name="close" size={ 14 } />
		</button>
	);
}

/**
 * Icon: the chosen icon, "Change" (opens the icon picker) and a small remove button, on one line.
 * In a row, the button is named after the row's label and its own text ("Ingredients icon Change"),
 * so two icon settings of one block do not read the same.
 *
 * @param {object} props Props.
 * @return {JSX.Element} Control.
 */
export function IconControl( { id, property, value, onChange, labelledBy } ) {
	const [ open, setOpen ] = useState( false );
	const icons = ( window.wprm_admin_template && window.wprm_admin_template.icons ) || {};
	const current = icons[ value ];
	return (
		<div className="wprm-te-icon-control">
			{ value ? (
				<span className="wprm-te-icon-preview" aria-hidden="true">
					{ current && current.url ? <IconThumbnail id={ value } url={ current.url } /> : ( /^https?:/.test( value ) ? <img src={ value } alt="" /> : null ) }
				</span>
			) : null }
			<button id={ id } type="button" className="button button-compact" aria-labelledby={ labelledBy ? `${ labelledBy } ${ id }` : undefined } aria-label={ value && ! labelledBy ? t( 'Change icon' ) : undefined } onClick={ () => setOpen( true ) }>{ value ? t( 'Change' ) : t( 'Choose an icon' ) }</button>
			{ value && <RemoveButton label={ t( 'Remove icon' ) } onClick={ () => onChange( '' ) } /> }
			{ open && <IconPicker title={ property.name } value={ value } onChoose={ ( icon ) => { setOpen( false ); onChange( icon ); } } onClose={ () => setOpen( false ) } /> }
		</div>
	);
}

/**
 * Image from the media library.
 *
 * @param {object} props Props.
 * @return {JSX.Element} Control.
 */
export function ImageControl( { id, value, onChange, labelledBy } ) {
	const has = 0 < parseInt( value, 10 );
	return (
		<div className="wprm-te-image-control">
			<button id={ id } type="button" className="button button-compact" aria-labelledby={ labelledBy ? `${ labelledBy } ${ id }` : undefined } onClick={ () => Media.selectImage( ( attachment ) => onChange( String( attachment.id ) ) ) }>
				{ has ? t( 'Change image' ) : t( 'Choose an image' ) }
			</button>
			{ has && <RemoveButton label={ t( 'Remove image' ) } onClick={ () => onChange( '' ) } /> }
		</div>
	);
}

/**
 * Image size: a size of the site, or width x height (with ! to force it).
 *
 * @param {object} props Props.
 * @return {JSX.Element} Control.
 */
export function ImageSizeControl( { id, value, onChange } ) {
	const sizes = thumbnailSizes();
	const named = sizes.includes( value );
	const match = /^(\d*)x(\d*)(!?)$/.exec( value || '' );
	const width = match ? match[ 1 ] : '';
	const height = match ? match[ 2 ] : '';
	const force = match ? '!' === match[ 3 ] : false;
	const set = ( w, h, f ) => onChange( `${ w || '' }x${ h || '' }${ f ? '!' : '' }`, { typing: true } );
	return (
		<div className="wprm-te-image-size">
			<select id={ id } className="wprm-te-select" value={ named ? value : 'custom' } onChange={ ( event ) => onChange( 'custom' === event.target.value ? '500x500' : event.target.value ) }>
				{ sizes.map( ( size ) => <option key={ size } value={ size }>{ size }</option> ) }
				<option value="custom">{ t( 'Width and height' ) }</option>
			</select>
			{ ! named && (
				<div className="wprm-te-image-size-custom">
					<label>{ t( 'Width' ) } <NumberInput value={ width } onChange={ ( next ) => set( next, height, force ) } /></label>
					<label>{ t( 'Height' ) } <NumberInput value={ height } onChange={ ( next ) => set( width, next, force ) } /></label>
					<label className="wprm-te-check"><input type="checkbox" checked={ force } onChange={ ( event ) => set( width, height, event.target.checked ) } /> { t( 'Exactly this size' ) }</label>
				</div>
			) }
		</div>
	);
}

// The kinds of control that keep their own width, at the right edge; their label takes the room
// left of them.
export const COMPACT_TYPES = [ 'toggle', 'size', 'font_size', 'number', 'icon', 'image' ];
// How wide those controls are at most (a number with its unit, an icon with its buttons), for the
// room their label has at the narrowest desktop panel (255px of row, 10px between the two).
const COMPACT_WIDTHS = { size: 116, font_size: 116, number: 124, icon: 140, image: 160 };
const ROW_WIDTH = 255;
const ROW_GAP = 10;

// What fits beside a label at the narrowest desktop panel (1180 wide: a 92px label column and a
// 154px control column; a select spends 32px on padding, border and arrow).
const SELECT_TEXT_ROOM = 122;
// Below 782px WordPress sets fields in 16px instead of 13px (so phones do not zoom in on them).
const NARROW_TEXT_SCALE = 16 / 13;
// The label column at the narrowest desktop panel, and the room the site style link takes in it.
const LABEL_COLUMN = 92;
const LINK_ROOM = 10;
let measure = null;
/**
 * The width of a text in the panel's 13px font, measured once per text (a guess from its length
 * where there is no canvas, as in the node tests).
 *
 * @param {string} text Text.
 * @return {number} Width in px.
 */
export const textWidth = ( text ) => {
	if ( null === measure ) {
		const canvas = 'undefined' !== typeof document && document.createElement ? document.createElement( 'canvas' ) : null;
		const context = canvas && canvas.getContext ? canvas.getContext( '2d' ) : null;
		measure = { context, sizes: new Map() };
		if ( context ) {
			context.font = '13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen-Sans, Ubuntu, Cantarell, "Helvetica Neue", sans-serif';
		}
	}
	if ( ! measure.sizes.has( text ) ) {
		measure.sizes.set( text, measure.context ? measure.context.measureText( text ).width : text.length * 7 );
	}
	return measure.sizes.get( text );
};

/**
 * The width of the longest choice of a setting drawn as a select, in the 13px font (0 for others).
 *
 * @param {object} property Property.
 * @return {number} Width in px.
 */
const longestOption = ( property ) => {
	let labels = [];
	if ( 'dropdown' === property.type && property.options ) {
		labels = Object.values( property.options ).map( ( label ) => ( label && 'object' === typeof label ? label.label : label ) );
	} else if ( 'image_size' === property.type ) {
		labels = [ t( 'Width and height' ), ...thumbnailSizes() ];
	}
	return labels.reduce( ( widest, label ) => Math.max( widest, textWidth( String( label ?? '' ) ) ), 0 );
};

/**
 * The number of lines a label takes in the label column, wrapped at its spaces as the browser does
 * (a word longer than the column takes a line of its own).
 *
 * @param {string} text  Label.
 * @param {number} room  Width of the label column in px.
 * @return {number} Lines.
 */
export const labelLines = ( text, room ) => {
	const space = textWidth( ' ' );
	let lines = 0;
	let line = null;
	for ( const word of String( text || '' ).split( /\s+/ ).filter( Boolean ) ) {
		const width = textWidth( word );
		if ( null !== line && line + space + width <= room ) {
			line += space + width;
		} else {
			lines++;
			line = width;
		}
	}
	return lines;
};

/**
 * Stacked under its label below 782px only: a select whose choices fit beside the label in the
 * 13px font, but not in the 16px font WordPress uses on small screens.
 *
 * @param {object} property Property.
 * @return {boolean} Stacked on small screens.
 */
export const isStackedWhenNarrow = ( property ) => longestOption( property ) * NARROW_TEXT_SCALE > SELECT_TEXT_ROOM;

/**
 * Stacked under its label (round 7): a control that needs the panel's width.
 * - an ordered choice (a text setting with an "ordered" entry, schema/ordered.js): rows with
 *   handles, names and buttons;
 * - a template choice ("Follow the print setting", the templates' names);
 * - a dropdown with an option too long to read beside the label;
 * - a color written as a word, a variable or a function (a # notation fits beside the label);
 * - a setting whose name would take three lines beside its field (less room with a site style
 *   link after it, more beside a small control, which only takes its own width).
 * Decided by the setting's description and the kind of value, so a row does not jump while typing
 * a # color.
 *
 * @param {object}  property      Property ({ type, name, options, value, ordered }).
 * @param {object}  options       Options.
 * @param {boolean} options.link  A site style link follows the label.
 * @return {boolean} Stacked.
 */
export const isStacked = ( property, { link = false } = {} ) => {
	if ( orderedSpec( property ) || 'template' === property.type ) {
		return true;
	}
	if ( longestOption( property ) > SELECT_TEXT_ROOM ) {
		return true;
	}
	if ( 'color' === property.type ) {
		const value = String( property.value ?? '' ).trim();
		if ( '' !== value && '#' !== value.charAt( 0 ) ) {
			return true;
		}
	}
	if ( [ 'toggle', 'info' ].includes( property.type ) ) {
		return false;
	}
	// A small control leaves its label more room than the label column.
	const room = COMPACT_WIDTHS[ property.type ] ? ROW_WIDTH - ROW_GAP - COMPACT_WIDTHS[ property.type ] : LABEL_COLUMN - ( link ? LINK_ROOM : 0 );
	return 2 < labelLines( property.name, room );
};

// Keep the shortcode dropdown as the source of the names and values.
const nutritionShapes = {
	label: 'M6 2h20v20H6z M9 6h10 M9 9h14 M9 13h14 M9 16h14 M9 19h14',
	simple: 'M2 9h7m3 0h8m3 0h7 M2 15h11m3 0h6',
	grouped: 'M2 6h11m5 0h11 M2 12h11m5 0h11 M2 18h11m5 0h11',
	compact: 'M4 4h24 M4 9h10m9 0h5 M4 14h12m7 0h5 M4 19h8m11 0h5',
	macros: 'M5 8v5m7-5v5m8-5v5m7-5v5 M3 17h4m3 0h4m4 0h4m3 0h4',
};

function NutritionStyles( { id, property, onChange } ) {
	const url = window.wprm_admin_template?.nutrition_layout_url;
	return (
		<fieldset className="wprm-te-nutrition">
			<legend>{ property.name }</legend>
			<div>
				{ Object.entries( property.options ).map( ( [ key, label ] ) => (
					<label key={ key }>
						<input type="radio" name={ id } value={ key } checked={ key === property.value } onChange={ () => onChange( key ) } />
						<svg width="32" height="24" viewBox="0 0 32 24" aria-hidden="true">
							<path d={ nutritionShapes[ key ] } fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
						</svg>
						{ label }
					</label>
				) ) }
			</div>
			{ 'label' === property.value && (
				<p className="wprm-te-row-help">
					{ t( 'Uses the full label shared by all templates.' ) }
					{ url && <> <a href={ url } target="_blank" rel="noopener noreferrer">{ t( 'Edit nutrition label layout' ) } ↗</a></> }
				</p>
			) }
		</fieldset>
	);
}

/**
 * The control for a property, in a labelled row.
 *
 * @param {object} props { property, onChange, context, extra (after the label, like a site style link) }.
 * @return {JSX.Element} Row.
 */
export function PropertyControl( { property, onChange, context = {}, extra = null } ) {
	const id = useId();
	const rowRef = useRef( null );
	const heldStacked = useRef( null );
	const [ , drawAgain ] = useState( 0 );
	const value = property.value ?? '';
	if ( 'info' === property.type ) {
		// A note of the block itself ("The button will only show up when…"): its text, not its id.
		return <p className={ `wprm-te-info${ property.color ? ' is-warning' : '' }` }>{ property.text || property.help || property.name }</p>;
	}
	if ( property.nutrition_styles ) {
		return <NutritionStyles id={ id } property={ property } onChange={ onChange } />;
	}
	let control;
	switch ( property.type ) {
		case 'color':
			control = <ColorControl property={ property } value={ value } onChange={ onChange } context={ context } />;
			break;
		case 'dropdown':
			control = <SelectControl id={ id } value={ value } options={ property.options } onChange={ onChange } />;
			break;
		case 'toggle':
			control = <ToggleControl id={ id } checked={ '1' === String( value ) || 'true' === String( value ) } label={ property.name } onChange={ ( on ) => onChange( on ? '1' : '0' ) } />;
			break;
		case 'size':
		case 'font_size':
			control = <SizeControl id={ id } property={ property } value={ value } onChange={ onChange } />;
			break;
		case 'number':
			control = (
				<div className="wprm-te-number">
					<NumberInput id={ id } value={ value } onChange={ onChange } />
					{ property.suffix && <span className="wprm-te-suffix">{ property.suffix }</span> }
				</div>
			);
			break;
		case 'font':
			control = <FontControl id={ id } value={ value } onChange={ onChange } context={ context } />;
			break;
		case 'icon':
			control = <IconControl id={ id } property={ property } value={ value } onChange={ onChange } labelledBy={ `${ id }-label` } />;
			break;
		case 'image':
			control = <ImageControl id={ id } value={ value } onChange={ onChange } labelledBy={ `${ id }-label` } />;
			break;
		case 'image_size':
			control = <ImageSizeControl id={ id } value={ value } onChange={ onChange } />;
			break;
		case 'template':
			control = <TemplateControl id={ id } property={ property } value={ value } onChange={ onChange } context={ context } />;
			break;
		case 'text':
		default:
			control = orderedSpec( property )
				? <OrderedControl id={ id } property={ { ...property, value } } onChange={ onChange } labelledBy={ `${ id }-label` } />
				: <TextInput id={ id } value={ value } onChange={ onChange } multiline />;
	}
	// One rule for every row (round 7): label at the left, control at the right. Small controls
	// keep their own width at the right edge; only a control that needs the panel's width goes
	// under its label.
	const compact = COMPACT_TYPES.includes( property.type );
	let stacked = isStacked( { ...property, value }, { link: !! extra } );
	// A color row is one line for a # value and stacked for a word or a variable. While its field is
	// being typed in it stays as it was, and takes its new place when the field is left, so the
	// field does not move under the cursor (review 17).
	const byValue = 'color' === property.type;
	if ( byValue ) {
		const typing = rowRef.current && 'undefined' !== typeof document && rowRef.current.contains( document.activeElement );
		if ( typing && null !== heldStacked.current ) {
			stacked = heldStacked.current;
		} else {
			heldStacked.current = stacked;
		}
	}
	const stackedWhenNarrow = ! stacked && isStackedWhenNarrow( property );
	const list = !! orderedSpec( property );
	return (
		<Row label={ property.name } extra={ extra } htmlFor={ 'color' === property.type || list ? undefined : id } labelId={ [ 'icon', 'image' ].includes( property.type ) || list ? `${ id }-label` : undefined } help={ property.help || '' } wide={ stacked } wideWhenNarrow={ stackedWhenNarrow } compact={ compact } rowRef={ byValue ? rowRef : null } onBlur={ byValue ? () => drawAgain( ( count ) => count + 1 ) : undefined }>
			{ control }
		</Row>
	);
}

export { fontFamilies, Icon };
