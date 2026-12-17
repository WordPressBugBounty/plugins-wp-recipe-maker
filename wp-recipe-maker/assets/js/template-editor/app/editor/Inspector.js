/**
 * The inspector: the template's own styles (template properties) or the selected block's
 * properties, changed through source operations.
 */
import React, { useState } from 'react';

import { t, T, tn } from '../../i18n';
import { getProperties, nodeText, serialize } from '../../source';
import { effectiveValues, isOptedOut, roleFor } from '../../schema/site-styles';
import { describeNode, pathTo } from '../../schema/describe';
import { groupProperties, itemGroups, settingSections, sharesStyle, shortcodeProperties, styleCopyOps, templateProperties } from '../../schema/properties';
import { blockDetails, nameWithDetail } from '../../schema/identity';
import { layoutChangeOps, layoutProperties } from '../../schema/layout';
import { featureForBlock } from '../../schema/features';
import { followOrder, orderedSpec } from '../../schema/ordered';
import { PropertyControl, Row, SelectControl } from '../../controls';
import { FoldButton } from './CanvasToolbar';
import { fontNames, getCssWithoutPropertyValues, fontsAfterChange, loadedFonts, missingFonts } from './fonts';
import Icon from '../Icon';
import { useEditor } from './context';
import SiteStyleLink, { AttributeSiteLink, FollowedAttribute, FollowedValue, attributeSiteState, followedSiteStyle } from './SiteStyleLink';
import StylePicker from './StylePicker';

const HEADING_TAGS = { h1: T( 'H1' ), h2: T( 'H2' ), h3: T( 'H3' ), h4: T( 'H4' ), h5: T( 'H5' ), h6: T( 'H6' ), p: T( 'Paragraph' ), div: T( 'Box' ), span: T( 'Text' ) };

/**
 * A section that opens and closes.
 *
 * @param {object} props { title, summary, children, open }.
 * @return {JSX.Element} Section.
 */
export function Section( { title, summary = '', children, initiallyOpen = true } ) {
	const [ open, setOpen ] = useState( initiallyOpen );
	const id = React.useId();
	return (
		<section className={ `wprm-te-section${ open ? ' is-open' : '' }` }>
			<h3 className="wprm-te-section-title">
				<button type="button" aria-expanded={ open } aria-controls={ id } onClick={ () => setOpen( ! open ) }>
					<Icon name={ open ? 'chevronDown' : 'chevronRight' } size={ 14 } />
					<span>{ title }</span>
					{ ! open && summary && <span className="wprm-te-section-summary">{ summary }</span> }
				</button>
			</h3>
			<div id={ id } className="wprm-te-section-body" hidden={ ! open }>{ children }</div>
		</section>
	);
}

/**
 * Colors, fonts and templates the controls offer: the template's own colors and the theme's,
 * and the site's templates for a setting that names one.
 *
 * @param {object} doc Document.
 * @param {object} theme { colors, fonts } read from the canvas.
 * @param {Array} templates The site's templates ({ slug, name, type, available }).
 * @return {object} Context for the controls.
 */
export function controlContext( doc, theme, templates = [] ) {
	const properties = getProperties( doc.css );
	const seen = new Set();
	const templateColors = [];
	for ( const property of properties ) {
		if ( 'color' === property.type && property.value && ! seen.has( property.value ) ) {
			seen.add( property.value );
			templateColors.push( { name: property.name, value: property.value } );
		}
	}
	return { templateColors, themeColors: theme.colors || [], themeFonts: theme.fonts || [], templates };
}

/**
 * Inspector.
 *
 * @param {object} props { theme, tab, onTab }.
 * @return {JSX.Element} Inspector.
 */
export default function Inspector( { theme = {}, tab, onTab } ) {
	const editor = useEditor();
	const { doc, state } = editor;
	const selected = state.selection && doc.html.nodes[ state.selection ] ? state.selection : null;
	const showing = selected && 'block' === tab ? 'block' : 'template';
	const context = controlContext( doc, theme, editor.overview.templates || [] );

	return (
		<aside className="wprm-te-inspector" aria-label={ t( 'Properties' ) }>
			<div className="wprm-te-panel-head">
				<div className="wprm-te-tabs" role="tablist" aria-label={ t( 'Properties' ) }>
					<button type="button" role="tab" aria-selected={ 'template' === showing } className={ 'template' === showing ? 'is-on' : '' } onClick={ () => onTab( 'template' ) }>{ t( 'Template styles' ) }</button>
					<button type="button" role="tab" aria-selected={ 'block' === showing } disabled={ ! selected } className={ 'block' === showing ? 'is-on' : '' } onClick={ () => onTab( 'block' ) }>{ t( 'Selected block' ) }</button>
				</div>
				<FoldButton folding={ editor.folding } side="right" />
			</div>
			<div className="wprm-te-inspector-body" role="tabpanel">
				{ 'block' === showing ? <BlockInspector id={ selected } context={ context } /> : <TemplateInspector context={ context } /> }
			</div>
		</aside>
	);
}

/**
 * Bundled fonts the template uses but does not load for visitors (the canvas loads every bundled
 * font, so it shows them anyway). "Load this font" adds them to the template's font list as one
 * undo step. Templates in a theme folder load no bundled fonts and are left out.
 *
 * @return {JSX.Element|null} Notice.
 */
function FontsNotice() {
	const editor = useEditor();
	const [ why, setWhy ] = useState( false );
	const template = editor.opened.template;
	const fontsData = ( window.wprm_admin_template && window.wprm_admin_template.fonts ) || {};
	const builtIn = 'file' === template.location && ! template.custom;
	// Theme templates load no bundled fonts; built-in ones load theirs when the setting is on.
	if ( ( 'file' === template.location && template.custom ) || ( builtIn && fontsData.builtin_enabled ) ) {
		return null;
	}
	const missing = missingFonts( editor.content );
	if ( ! missing.length ) {
		return null;
	}
	const names = fontNames( missing, t( '%list% and %last%' ) );
	const plural = missing.length > 1;
	// A compact strip: the inspector's own controls stay at the top. The why is one click away.
	return (
		<div className="wprm-te-fonts-strip" role="status">
			<p className="wprm-te-fonts-strip-line">
				<Icon name="warning" size={ 14 } />
				<span>{ plural ? t( 'Visitors may not get %fonts%.', { fonts: names } ) : t( 'Visitors may not get %font%.', { font: names } ) }</span>
				<button type="button" className="button-link" onClick={ () => {
					editor.change( { fonts: [ ...( editor.content.fonts || [] ), ...missing ] }, { label: plural ? t( 'Loaded %fonts%', { fonts: names } ) : t( 'Loaded %font%', { font: names } ) } );
					editor.showToast( t( 'Visitors get the font after you publish.' ) );
				} }>{ plural ? t( 'Load these fonts' ) : t( 'Load this font' ) }</button>
				<button type="button" className="button-link wprm-te-fonts-strip-why" aria-expanded={ why } onClick={ () => setWhy( ! why ) }>{ t( 'Why?' ) }</button>
			</p>
			{ why && (
				<p className="wprm-te-fonts-strip-more">
					{ plural
						? t( 'WP Recipe Maker does not load these fonts for this template. Visitors only see them when your site loads them some other way; otherwise their browser picks a similar font.' )
						: t( 'WP Recipe Maker does not load this font for this template. Visitors only see it when your site loads it some other way; otherwise their browser picks a similar font.' ) }
					{ builtIn && fontsData.settings_url && <> { t( 'You can also load the fonts of every built-in template:' ) } <a href={ fontsData.settings_url }>{ t( 'Load fonts of built-in templates' ) }</a></> }
				</p>
			) }
		</div>
	);
}

/**
 * Template properties, grouped by type.
 *
 * @param {object} props { context }.
 * @return {JSX.Element} Panel.
 */
function TemplateInspector( { context } ) {
	// Only a value that can follow a site style gets the link (and the room for it next to its label).
	const hasSiteLink = ( current, property ) => !! ( current.siteStyles && roleFor( property, current.siteStyles.roles || {} ) && ! isOptedOut( serialize( current.doc ).css ) );
	const editor = useEditor();
	const { doc } = editor;
	const allProperties = getProperties( doc.css );
	const properties = templateProperties( allProperties );
	// A colour on a surface (on=<the surface's property> in its comment) that follows a site style
	// that is set: the card shows it in white, whatever its own value. Not once the surface has a
	// value of its own.
	const onSurface = ( current, property ) => {
		const id = property.fields && property.fields.on;
		const surface = id ? allProperties.find( ( entry ) => entry.id === id ) : null;
		return !! ( surface && followedSiteStyle( current, surface ) );
	};
	const groups = [
		{ key: 'color', title: t( 'Colors' ), match: ( p ) => 'color' === p.type },
		{ key: 'font', title: t( 'Fonts' ), match: ( p ) => 'font' === p.type },
		{ key: 'size', title: t( 'Sizes' ), match: ( p ) => [ 'size', 'font_size', 'number' ].includes( p.type ) },
		{ key: 'other', title: t( 'Other' ), match: () => true },
	];
	const used = new Set();
	const sections = groups.map( ( group ) => {
		const list = properties.filter( ( property ) => ! used.has( property.id ) && group.match( property ) );
		list.forEach( ( property ) => used.add( property.id ) );
		return { ...group, list };
	} ).filter( ( group ) => group.list.length );

	const change = ( property, value, meta = {} ) => {
		const ops = [ { type: 'setProperty', property: property.id, value } ];
		// A colour drawn in the text colour of an accent surface (on=<surface>): the owner's own
		// colour counts from now on.
		if ( property.fields && property.fields.on ) {
			ops.push( { type: 'setPropertyField', property: property.id, key: 'on', value: null } );
		}
		const options = { label: t( 'Changed %name%', { name: property.name } ), mergeKey: `property:${ property.id }${ meta.typing ? ':typing' : '' }` };
		if ( 'font' === property.type ) {
			const fonts = fontsAfterChange( loadedFonts( editor.content, editor.opened.template ), property.value, value, getCssWithoutPropertyValues( doc, property.id ) );
			editor.apply( ops, { ...options, extra: { fonts } } );
			return;
		}
		editor.apply( ops, options );
	};

	return (
		<div className="wprm-te-template-inspector">
			{ editor.renderTemplateNotices && editor.renderTemplateNotices() }
			<FontsNotice />
			<SiteStylesSummary />
			{ ! sections.length && <p className="wprm-te-empty">{ t( 'This template has no styles to change here. Select a block on the canvas to change it, or change the CSS in the code.' ) }</p> }
			{ sections.map( ( section ) => (
				<Section key={ section.key } title={ section.title }>
					{ section.list.map( ( property ) => {
						// A value that follows a site style that is set shows the site's value: that is
						// what readers see.
						const followed = followedSiteStyle( editor, property );
						return followed ? <FollowedValue key={ property.id } property={ property } followed={ followed } /> : (
							<PropertyControl
								key={ property.id }
								property={ onSurface( editor, property ) ? { ...property, help: t( 'Shown in white while its background follows the site accent, so it can be read. Change it to use your own color.' ) } : property }
								context={ context }
								extra={ hasSiteLink( editor, property ) ? <SiteStyleLink property={ property } /> : null }
								onChange={ ( value, meta ) => change( property, value, meta ) }
							/>
						);
					} ) }
				</Section>
			) ) }
		</div>
	);
}

/**
 * The site styles in short, at the top of the template's styles, with a way to the panel.
 *
 * @return {JSX.Element|null} Summary.
 */
function SiteStylesSummary() {
	const editor = useEditor();
	const roles = ( editor.siteStyles && editor.siteStyles.roles ) || {};
	if ( ! Object.keys( roles ).length ) {
		return null;
	}
	const values = effectiveValues( editor.siteStyles.values, editor.content.siteStyles );
	const optedOut = isOptedOut( serialize( editor.doc ).css );
	const set = Object.entries( roles ).filter( ( [ role ] ) => values[ role ] );
	return (
		<div className="wprm-te-site-summary">
			<span className="wprm-te-site-summary-text">
				<strong>{ t( 'Site styles' ) }</strong>
				{ optedOut && <span>{ t( 'This template does not follow them.' ) }</span> }
				{ ! optedOut && ! set.length && <span>{ t( 'Not set yet: share colors and fonts between templates.' ) }</span> }
				{ ! optedOut && set.length > 0 && (
					<span className="wprm-te-site-summary-values">
						{ set.map( ( [ role, definition ] ) => (
							<span key={ role } data-wprm-te-tip={ t( definition.name ) }>
								{ 'color' === definition.type && <span className="wprm-te-swatch" style={ { background: values[ role ] } } aria-hidden="true" /> }
								{ 'color' === definition.type ? values[ role ] : values[ role ].split( ',' )[ 0 ].replace( /["']/g, '' ) }
							</span>
						) ) }
					</span>
				) }
			</span>
			<button type="button" className="button button-compact" onClick={ () => editor.openPanel( 'site-styles' ) }>{ t( 'Edit site styles' ) }</button>
		</div>
	);
}

/**
 * The selected block.
 *
 * @param {object} props { id, context }.
 * @return {JSX.Element} Panel.
 */
function BlockInspector( { id, context } ) {
	const editor = useEditor();
	const { doc, state } = editor;
	const part = doc.html;
	const node = part.nodes[ id ];
	const info = describeNode( part, id );
	const path = pathTo( part, id );
	const [ copyMode, setCopyMode ] = useState( null );
	// The button that opened the list: focus goes back to it on Cancel.
	const opener = React.useRef( null );
	const root = React.useRef( null );
	React.useEffect( () => setCopyMode( null ), [ id ] );

	const feature = 'shortcode' === node.kind && ! node.codeOnly && featureForBlock( node.name );
	const helpLabel = feature && t( 'About %feature%', { feature: t( feature.name ) } );
	const breadcrumb = (
		<nav className="wprm-te-breadcrumb" aria-label={ t( 'Where this block is' ) }>
			<button type="button" className="button-link" onClick={ () => editor.select( null ) }>{ t( 'Template' ) }</button>
			{ path.map( ( entry ) => (
				<React.Fragment key={ entry }>
					<Icon name="chevronRight" size={ 12 } />
					{ entry === id ? (
						<span className="wprm-te-breadcrumb-current">
							<strong>{ info.name }</strong>
							{ feature && (
								<button type="button" className="wprm-te-icon-button wprm-te-what-is-this" aria-label={ helpLabel } data-wprm-te-tip={ helpLabel } aria-haspopup="dialog" onClick={ () => editor.explainFeature( feature.id ) }>
									<Icon name="help" size={ 16 } />
								</button>
							) }
						</span>
					) : <button type="button" className="button-link" onClick={ () => editor.select( entry ) }>{ describeNode( part, entry ).name }</button> }
				</React.Fragment>
			) ) }
		</nav>
	);

	if ( node.codeOnly || 'code' === info.kind ) {
		return (
			<div>
				{ breadcrumb }
				<p className="wprm-te-note"><Icon name="code" /> { t( 'This part of the template can only be changed in the code, so nothing else in it changes by accident.' ) }</p>
				<button type="button" className="button button-compact" onClick={ () => editor.showCode( id ) }>{ t( 'Open the code at this spot' ) }</button>
			</div>
		);
	}

	let body = null;
	let properties = [];
	if ( 'shortcode' === node.kind ) {
		properties = shortcodeProperties( node );
		const groups = groupProperties( properties );
		const change = ( property, value, meta = {} ) => {
			// An ordered choice (round 7) says in plain words what changed; each change is one step.
			if ( meta.ordered ) {
				const labels = {
					added: t( '%item% added to %block%', { item: meta.ordered.name, block: info.name } ),
					removed: t( '%item% removed from %block%', { item: meta.ordered.name, block: info.name } ),
					moved: t( 'Order of %block% changed', { block: info.name } ),
					default: t( '%name% of %block% back to its default', { name: property.fullName || property.name, block: info.name } ),
				};
				const label = labels[ meta.ordered.kind ] || t( 'Changed %name% of %block%', { name: property.fullName || property.name, block: info.name } );
				editor.apply( null === value ? { type: 'removeAttribute', id, name: property.id } : { type: 'setAttribute', id, name: property.id, value }, { label } );
				return;
			}
			editor.apply( { type: 'setAttribute', id, name: property.id, value }, {
				label: t( 'Changed %name% of %block%', { name: property.fullName || property.name, block: info.name } ),
				mergeKey: `${ id }:${ property.id }${ meta.typing ? ':typing' : '' }`,
			} );
		};
		// One setting: the site's value when it follows a site style that is set (round 6), else its control.
		const renderSetting = ( property ) => {
			const site = attributeSiteState( editor, node, property );
			if ( site && site.role && site.value ) {
				return <FollowedAttribute key={ property.id } node={ node } property={ property } state={ site } />;
			}
			let extra = site ? <AttributeSiteLink node={ node } property={ property } state={ site } /> : null;
			if ( property.resettable && property.set ) {
				const name = property.fullName || property.name;
				const label = t( 'Reset %block%', { block: name } );
				const reset = () => editor.apply( { type: 'removeAttribute', id, name: property.id }, {
					label: t( '%name% of %block% back to its default', { name, block: info.name } ),
				} );
				extra = <>
					{ extra }
					<button type="button" className="wprm-te-icon-button" aria-label={ label } data-wprm-te-tip={ label } onClick={ reset }>
						<Icon name="reset" size={ 14 } />
					</button>
				</>;
			}
			return <PropertyControl key={ property.id } property={ property } context={ context } extra={ extra } onChange={ ( value, meta ) => change( property, value, meta ) } />;
		};
		// Content, Style, Colors, Spacing, the block's own sections, and More last (Neon 2.2).
		const sections = settingSections( groups );
		// The item groups of a section follow its ordered choice, and an item that is not in the list
		// is folded with a note (round 7: Jump To Section's Ingredients, Equipment, …).
		// The list may be in another section than its items' settings (Share Options Popup: the list
		// under "Share Options", each option's icon and text under "Icons & Text").
		const blockList = properties.find( ( property ) => orderedSpec( property ) );
		const sectionEntries = ( section ) => {
			const ordered = section.properties.find( ( property ) => orderedSpec( property ) ) || blockList;
			const entries = itemGroups( section.properties, ordered ? orderedSpec( ordered ).options : {} );
			return ordered ? followOrder( entries, ordered ) : entries;
		};
		body = sections.length ? sections.map( ( section ) => (
			<Section key={ section.key } title={ t( section.title ) } initiallyOpen={ section.open }>
				{ sectionEntries( section ).map( ( entry ) => {
					if ( ! entry.item ) {
						return renderSetting( entry.property );
					}
					const rows = entry.item.rows.map( ( row ) => renderSetting( { ...row.property, name: row.property.item_label || row.label, fullName: row.property.name } ) );
					if ( entry.off ) {
						return (
							<details key={ entry.item.key } className="wprm-te-item-group is-off">
								<summary className="wprm-te-item-group-name">
									<Icon name="chevronRight" size={ 12 } />
									<span>{ entry.item.name }</span>
									<span className="wprm-te-item-group-off">{ t( 'Not shown: not in the list' ) }</span>
								</summary>
								{ rows }
							</details>
						);
					}
					// Settings of one item (Ingredients: text and icon) together under its name (round 6).
					return (
						<fieldset key={ entry.item.key } className="wprm-te-item-group">
							<legend className="wprm-te-item-group-name">{ entry.item.name }</legend>
							{ rows }
						</fieldset>
					);
				} ) }
			</Section>
		) ) : <p className="wprm-te-empty">{ t( 'This block has nothing to change.' ) }</p>;
	} else if ( 'layout' === node.kind ) {
		properties = layoutProperties( node );
		const groups = groupProperties( properties );
		const change = ( property, value, meta = {} ) => {
			const ops = layoutChangeOps( node, property.id, value );
			if ( ops.length ) {
				editor.apply( ops, { label: t( 'Changed %name% of %block%', { name: t( property.name ), block: info.name } ), mergeKey: `${ id }:${ property.id }${ meta.typing ? ':typing' : '' }` } );
			}
		};
		body = groups.map( ( group, index ) => (
			<Section key={ group.header ? group.header.name : 'first' } title={ group.header ? t( group.header.name ) : t( 'Layout' ) } initiallyOpen={ 0 === index }>
				{ group.properties.map( ( property ) => (
					<PropertyControl key={ property.id } property={ { ...property, name: t( property.name ), help: property.help ? t( property.help ) : '' } } context={ context } onChange={ ( value, meta ) => change( property, value, meta ) } />
				) ) }
			</Section>
		) );
	} else if ( 'element' === node.kind ) {
		const tag = node.tagName.toLowerCase();
		body = (
			<Section title={ t( 'Settings' ) }>
				{ Object.prototype.hasOwnProperty.call( HEADING_TAGS, tag ) && ! node.void && (
					<Row label={ t( 'Kind of text' ) } htmlFor={ `tag-${ id }` }>
						<SelectControl id={ `tag-${ id }` } value={ tag } options={ Object.fromEntries( Object.entries( HEADING_TAGS ).map( ( [ key, label ] ) => [ key, t( label ) ] ) ) } onChange={ ( value ) => editor.apply( { type: 'setTagName', id, tagName: value }, { label: t( 'Changed the kind of text' ) } ) } />
					</Row>
				) }
				<p className="wprm-te-note">{ t( 'Its other settings are in the code.' ) }</p>
				<button type="button" className="button button-compact" onClick={ () => editor.showCode( id ) }>{ t( 'Open the code at this spot' ) }</button>
			</Section>
		);
	} else if ( 'text' === node.kind ) {
		body = (
			<Section title={ t( 'Text' ) }>
				<TextBlockEditor id={ id } text={ nodeText( part, id ) } />
			</Section>
		);
	}

	// Copy style to, or paste style from, another block: only blocks that share a style setting
	// with this one (the old editor's rule). Round 6: a list of rows that say which block each is,
	// and a value that follows a site style keeps following (or not) where it is copied.
	const ownProperties = 'shortcode' === node.kind ? shortcodeProperties( node ) : [];
	const copyTargets = 'shortcode' === node.kind ? part.order.filter( ( other ) => {
		const target = part.nodes[ other ];
		if ( other === id || 'shortcode' !== target.kind || target.codeOnly ) {
			return false;
		}
		const theirs = shortcodeProperties( target );
		return 'paste' === copyMode ? sharesStyle( theirs, ownProperties ) : sharesStyle( ownProperties, theirs );
	} ) : [];
	// After Cancel, Escape and after applying, focus goes back to the button the list was opened
	// with, so the keyboard does not start again at the top of the page (review 17).
	const closeCopy = ( focusBack ) => {
		setCopyMode( null );
		if ( focusBack && opener.current ) {
			// The bar is drawn again when the list closes: focus its button of the same name.
			const label = opener.current.getAttribute( 'aria-label' );
			const panel = root.current;
			setTimeout( () => {
				const back = panel && Array.from( panel.querySelectorAll( '.wprm-te-inspector-footer button' ) ).find( ( button ) => button.getAttribute( 'aria-label' ) === label );
				if ( back ) {
					back.focus();
				}
			}, 0 );
		}
	};
	const roles = ( editor.siteStyles && editor.siteStyles.roles ) || {};
	const data = ( window.wprm_admin_template && window.wprm_admin_template.shortcodes ) || {};
	// Paste style from one block into this one.
	const paste = ( other ) => {
		const from = part.nodes[ other ];
		const { ops, changed } = styleCopyOps( part, other, [ id ], data, roles );
		const details = blockDetails( part, [ from.id, id ] );
		const names = { from: nameWithDetail( part, from.id, details ), to: nameWithDetail( part, id, details ) };
		closeCopy( true );
		if ( ops.length ) {
			editor.applyWithToast( ops, { label: t( 'Copied the style of %from% to %to%', names ) }, tn( changed[ 0 ].count || 1, 'Copied %count% setting from %from% to %to%.', 'Copied %count% settings from %from% to %to%.', names ) );
		} else {
			editor.showToast( t( '%to% already has the style of %from%.', names ) );
		}
	};
	// Copy this block's style to the blocks chosen (round 7): one step of undo, one History line.
	const copyTo = ( others ) => {
		const { ops, changed } = styleCopyOps( part, id, others, data, roles );
		const details = blockDetails( part, [ id, ...others ] );
		const from = nameWithDetail( part, id, details );
		closeCopy( true );
		if ( ! ops.length ) {
			editor.showToast( 1 === others.length
				? t( '%to% already has the style of %from%.', { from, to: nameWithDetail( part, others[ 0 ], details ) } )
				: t( 'These blocks already have the style of %from%.', { from } ) );
			return;
		}
		const message = 1 === changed.length
			? t( 'Style of %from% copied to %to%.', { from, to: nameWithDetail( part, changed[ 0 ].id, details ) } )
			: tn( changed.length, 'Style of %from% copied to %count% block.', 'Style of %from% copied to %count% blocks.', { from } );
		editor.applyWithToast( ops, { label: message.replace( /\.$/, '' ) }, message );
	};

	// Reset: the settings this block sets that its settings panel knows.
	const resettable = 'shortcode' === node.kind ? node.attributes.filter( ( attribute ) => attribute.name && 'id' !== attribute.name && properties.some( ( property ) => property.id === attribute.name ) ) : [];

	return (
		<div className="wprm-te-block-inspector" ref={ root }>
			{ breadcrumb }
			{ copyMode ? (
				<StylePicker key={ copyMode } mode={ copyMode } id={ id } targets={ copyTargets } onApply={ 'copy' === copyMode ? copyTo : paste } onCancel={ () => closeCopy( true ) } />
			) : body }
			{ ! copyMode && ! info.codeOnly && (
				<BlockActions
					shortcode={ 'shortcode' === node.kind }
					onMoveTo={ () => editor.openMove( id ) }
					onCopyCode={ 'shortcode' === node.kind ? () => editor.copyText( nodeText( part, id ).slice( 0, node.open.end - node.start ), t( 'Block code copied. Paste it in a post or another template.' ) ) : null }
					onCopyStyle={ copyTargets.length ? ( event ) => {
						opener.current = event.currentTarget;
						setCopyMode( 'copy' );
					} : null }
					onPasteStyle={ copyTargets.length ? ( event ) => {
						opener.current = event.currentTarget;
						setCopyMode( 'paste' );
					} : null }
					onReset={ resettable.length ? () => editor.apply(
						resettable.map( ( attribute ) => ( { type: 'removeAttribute', id, name: attribute.name } ) ),
						{ label: t( 'Reset %block%', { block: info.name } ) }
					) : null }
				/>
			) }
		</div>
	);
}

/**
 * The bar at the bottom of the block settings: Move to…, and for shortcodes Copy code, Copy style
 * and Paste style as icons, and Reset apart at the right. A button that cannot be used now stays
 * in its place, dimmed, and its tooltip says why.
 *
 * @param {object} props { shortcode, onMoveTo, onCopyCode, onCopyStyle, onPasteStyle, onReset }:
 *                       null when not possible.
 * @return {JSX.Element} Bar.
 */
function BlockActions( { shortcode, onMoveTo, onCopyCode, onCopyStyle, onPasteStyle, onReset } ) {
	const noStyle = t( 'No other block in this template shares a style setting with this one.' );
	const button = ( name, label, tip, onClick ) => (
		<button
			type="button"
			className="wprm-te-icon-button wprm-te-block-action"
			aria-label={ label }
			aria-disabled={ onClick ? undefined : 'true' }
			data-wprm-te-tip={ onClick ? tip : `${ label }: ${ tip }` }
			onClick={ onClick || undefined }
		>
			<Icon name={ name } size={ 16 } />
		</button>
	);
	return (
		<div className="wprm-te-inspector-footer" role="group" aria-label={ t( 'Place, code and style of this block' ) }>
			{ button( 'move', t( 'Move to…' ), t( 'Move this block to another place' ), onMoveTo ) }
			{ shortcode && <span className="wprm-te-inspector-footer-gap" aria-hidden="true" /> }
			{ shortcode && button( 'copy', t( 'Copy code' ), t( 'Copy the code of this block, to paste in a post or another template' ), onCopyCode ) }
			{ shortcode && button( 'brush', t( 'Copy style' ), onCopyStyle ? t( 'Give other blocks the style of this one' ) : noStyle, onCopyStyle ) }
			{ shortcode && button( 'clipboard', t( 'Paste style' ), onPasteStyle ? t( 'Give this block the style of another one' ) : noStyle, onPasteStyle ) }
			{ shortcode && <button
				type="button"
				className="button button-compact wprm-te-block-reset"
				aria-disabled={ onReset ? undefined : 'true' }
				data-wprm-te-tip={ onReset ? t( 'Set every setting of this block back to its default. Undo brings them back.' ) : t( 'Every setting of this block is at its default.' ) }
				onClick={ onReset || undefined }
			>
				<Icon name="reset" size={ 14 } />
				<span>{ t( 'Reset' ) }</span>
			</button> }
		</div>
	);
}

/**
 * Edit a piece of plain text in the template.
 *
 * @param {object} props { id, text }.
 * @return {JSX.Element} Field.
 */
function TextBlockEditor( { id, text } ) {
	const editor = useEditor();
	const fieldId = React.useId();
	const [ value, setValue ] = useState( text.trim() );
	React.useEffect( () => setValue( text.trim() ), [ id ] );
	return (
		<div className="wprm-te-row wprm-te-row-wide">
			<label htmlFor={ fieldId } className="wprm-te-row-label">{ t( 'Text' ) }</label>
			<textarea id={ fieldId } className="wprm-te-input" rows={ 4 } value={ value } onChange={ ( event ) => {
				setValue( event.target.value );
				const escaped = event.target.value.replace( /&/g, '&amp;' ).replace( /</g, '&lt;' ).replace( />/g, '&gt;' ).replace( /\[/g, '&#91;' ).replace( /\]/g, '&#93;' );
				const leading = /^\s*/.exec( text )[ 0 ];
				const trailing = /\s*$/.exec( text )[ 0 ];
				editor.apply( { type: 'replaceBlock', id, text: leading + escaped + trailing }, { label: t( 'Changed a text' ), mergeKey: `${ id }:text:typing` } );
			} } />
		</div>
	);
}
