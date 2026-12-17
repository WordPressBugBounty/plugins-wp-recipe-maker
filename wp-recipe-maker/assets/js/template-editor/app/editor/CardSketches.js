/**
 * Fixed drawings for the Add window's cards (round 5), for blocks that cannot be drawn with the
 * recipe: the block shows nothing by itself (empty Columns, Section, Spacer), it only appears
 * through its script, the feature lives inside another block or has a template type of its own,
 * the site's plan does not have it, or the recipe has nothing for it.
 *
 * Each drawing is modelled on what the block renders with its default settings (the shortcode's
 * own text, its icon from assets/icons, its shape), at the size the live pictures use, so a
 * drawn card and a live card read as one family. No two unrelated blocks share a drawing.
 */
import React from 'react';

import { t } from '../../i18n';

import arrowDown from '../../../../icons/arrow-down.svg';
import bluesky from '../../../../icons/bluesky.svg';
import bookmark from '../../../../icons/bookmark.svg';
import calendarPlus from '../../../../icons/calendar-plus.svg';
import camera from '../../../../icons/camera.svg';
import cameraNo from '../../../../icons/camera-no.svg';
import cartAlt from '../../../../icons/cart-alt.svg';
import chat from '../../../../icons/chat.svg';
import chefHat from '../../../../icons/chef-hat.svg';
import clock from '../../../../icons/clock.svg';
import cutlery from '../../../../icons/cutlery.svg';
import download from '../../../../icons/download.svg';
import email from '../../../../icons/email.svg';
import facebook from '../../../../icons/facebook.svg';
import googleColor from '../../../../icons/google-color.svg';
import heartEmpty from '../../../../icons/heart-empty.svg';
import heartFull from '../../../../icons/heart-full.svg';
import instacart from '../../../../icons/integrations/instacart.svg';
import instagram from '../../../../icons/instagram.svg';
import lightbulb from '../../../../icons/lightbulb.svg';
import mastodon from '../../../../icons/mastodon.svg';
import messenger from '../../../../icons/messenger.svg';
import movie from '../../../../icons/movie.svg';
import myShoppingHelp from '../../../../icons/integrations/my-shopping-help.svg';
import notes from '../../../../icons/notes.svg';
import ovenTopBottom from '../../../../icons/temperature/oven-top-bottom.svg';
import pinterest from '../../../../icons/pinterest.svg';
import printer from '../../../../icons/printer.svg';
import share from '../../../../icons/share.svg';
import starEmpty from '../../../../icons/star-empty.svg';
import starFull from '../../../../icons/star-full.svg';
import tumblr from '../../../../icons/tumblr.svg';
import whatsapp from '../../../../icons/whatsapp.svg';
import x from '../../../../icons/x.svg';

// The icons a sketch can name (also used by catalog.js for the icons blocks are added with).
export const SKETCH_ICONS = { arrowDown, bluesky, bookmark, calendarPlus, camera, cameraNo, cartAlt, chat, chefHat, clock, cutlery, download, email, facebook, googleColor, heartEmpty, heartFull, instacart, instagram, lightbulb, mastodon, messenger, movie, myShoppingHelp, notes, ovenTopBottom, pinterest, printer, share, starEmpty, starFull, tumblr, whatsapp, x };

// Not translated: an address and a brand name.
const SAMPLE_URL = 'https://example.com/recipe/';
const SMART_WITH_FOOD = 'smartwithfood';

const Svg = ( { src, size = 16, className = '' } ) => <img className={ `wprm-te-sk-svg ${ className }` } src={ src } width={ size } height={ size } alt="" />;

// A WPRM text link with an icon (Print, Jump to Recipe, sharing links…).
const LinkButton = ( { icon, text, className = '' } ) => (
	<span className={ `wprm-te-sk-linkbutton ${ className }` }>
		{ icon && <Svg src={ icon } /> }
		<span>{ text }</span>
	</span>
);

// A pill or rounded button.
const Pill = ( { icon, text, className = '', style } ) => (
	<span className={ `wprm-te-sk-pill ${ className }` } style={ style }>
		{ icon && <Svg src={ icon } /> }
		<span>{ text }</span>
	</span>
);

// Lines of text (widths in %).
const Lines = ( { widths = [ 100, 92, 60 ], className = '' } ) => (
	<span className={ `wprm-te-sk-text ${ className }` }>
		{ widths.map( ( width, index ) => <i key={ index } style={ { width: `${ width }%` } } /> ) }
	</span>
);

// "Label value", the way a label container shows a field.
const Labeled = ( { label, value, icon } ) => (
	<span className="wprm-te-sk-labeled">
		{ icon && <Svg src={ icon } /> }
		<b>{ label }</b>
		<span>{ value }</span>
	</span>
);

const Stars = ( { full = 4 } ) => (
	<span className="wprm-te-sk-stars">
		{ [ 1, 2, 3, 4, 5 ].map( ( n ) => <Svg key={ n } src={ n <= full ? starFull : starEmpty } size={ 18 } /> ) }
	</span>
);

// An instruction step with something inside it.
const Step = ( { number = 1, children } ) => (
	<span className="wprm-te-sk-step">
		<b>{ number }.</b>
		<span>{ children }</span>
	</span>
);

const Photo = ( { className = '' } ) => (
	<span className={ `wprm-te-sk-photo ${ className }` }>
		<span />
	</span>
);

const Toggle = ( { items } ) => (
	<span className="wprm-te-sk-toggles">
		{ items.map( ( item, index ) => <span key={ index } className={ 0 === index ? 'is-on' : '' }>{ item }</span> ) }
	</span>
);

const Form = ( { title, button } ) => (
	<span className="wprm-te-sk-form">
		<b>{ title }</b>
		<span className="wprm-te-sk-form-row">
			<span className="wprm-te-sk-input">{ t( 'Email address' ) }</span>
			<span className="wprm-te-sk-form-button">{ button }</span>
		</span>
	</span>
);

/**
 * The drawings, by block id (shortcode name, layout item or feature id).
 */
const DRAWINGS = {
	// Layout.
	columns: () => <span className="wprm-te-sk-columns"><span><Lines widths={ [ 90, 70 ] } /></span><span><Lines widths={ [ 85, 95, 50 ] } /></span></span>,
	section: () => <span className="wprm-te-sk-section"><Lines widths={ [ 80, 95, 55 ] } /></span>,
	'wprm-text': () => <span className="wprm-te-sk-paragraph">{ t( 'Your text here' ) }</span>,
	'wprm-image': () => <Photo className="is-wide" />,
	'wprm-link': () => <span className="wprm-te-sk-textlink">{ t( 'Your link' ) }</span>,
	'wprm-spacer': () => <span className="wprm-te-sk-spacer"><Lines widths={ [ 90, 60 ] } /><span className="wprm-te-sk-gap" /><Lines widths={ [ 85, 70 ] } /></span>,
	'wprm-expandable': () => <span className="wprm-te-sk-expand"><Lines widths={ [ 95, 80 ] } className="is-faded" /><LinkButton text={ t( 'Show more' ) } className="is-bold" /></span>,
	'wprm-recipe-meta-container': () => <span className="wprm-te-sk-meta"><Labeled label={ t( 'Course' ) } value={ t( 'Dinner' ) } /><Labeled label={ t( 'Cuisine' ) } value={ t( 'Italian' ) } /><Labeled label={ t( 'Servings' ) } value="4" /></span>,
	'wprm-icon': () => <span className="wprm-te-sk-iconline"><i /><Svg src={ cutlery } size={ 20 } /><i /></span>,
	'wprm-tip': () => <span className="wprm-te-sk-tip"><Svg src={ lightbulb } /><span>{ t( 'Your tip here' ) }</span></span>,
	'wprm-recipe-jump-to-section': () => <span className="wprm-te-sk-sections"><span>{ t( 'Ingredients' ) }</span><span>{ t( 'Instructions' ) }</span><span>{ t( 'Notes' ) }</span></span>,
	'wprm-qr-code': () => <span className="wprm-te-sk-qr">{ [ 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1 ].map( ( on, n ) => <i key={ n } className={ on ? 'is-on' : '' } /> ) }</span>,
	'wprm-call-to-action': () => <span className="wprm-te-sk-cta"><Svg src={ instagram } size={ 34 } /><span><b>{ t( 'Tried this recipe?' ) }</b><span>{ t( 'Mention @you or tag #yourname!' ) }</span></span></span>,

	// Recipe fields (drawn when the recipe has nothing for them, or the plan does not have them).
	'wprm-recipe-name': () => <span className="wprm-te-sk-heading">{ t( 'Your Recipe Name' ) }</span>,
	'wprm-recipe-image': () => <Photo className="is-wide" />,
	'wprm-recipe-summary': () => <Lines widths={ [ 100, 96, 70 ] } />,
	'wprm-recipe-rating': () => <Stars />,
	'wprm-recipe-date': () => <span className="wprm-te-sk-plain">{ t( 'December 5, 2026' ) }</span>,
	'wprm-recipe-author': () => <Labeled label={ t( 'Author' ) } value={ t( 'Your name' ) } />,
	'wprm-recipe-author-bio': () => <span className="wprm-te-sk-bio"><span className="wprm-te-sk-avatar" /><Lines widths={ [ 100, 90, 55 ] } /></span>,
	'wprm-recipe-tag': () => <Labeled label={ t( 'Course' ) } value={ t( 'Dinner' ) } />,
	'wprm-recipe-time': () => <Labeled label={ t( 'Total Time' ) } value={ t( '45 minutes' ) } />,
	'wprm-recipe-cost': () => <Labeled label={ t( 'Cost' ) } value="$5" />,
	'wprm-recipe-servings': () => <Labeled label={ t( 'Servings' ) } value={ t( '4 servings' ) } />,
	'wprm-recipe-servings-unit': () => <span className="wprm-te-sk-plain"><span className="is-faded">4</span> { t( 'servings' ) }</span>,
	'wprm-recipe-equipment': () => <span className="wprm-te-sk-list"><span>{ t( 'Baking sheet' ) }</span><span>{ t( 'Mixing bowl' ) }</span><span>{ t( 'Whisk' ) }</span></span>,
	'wprm-recipe-ingredients': () => <span className="wprm-te-sk-list"><span><b>2 cups</b> { t( 'flour' ) }</span><span><b>1 tsp</b> { t( 'salt' ) }</span><span><b>250 ml</b> { t( 'water' ) }</span></span>,
	'wprm-recipe-instructions': () => <span className="wprm-te-sk-steps"><Step number={ 1 }>{ t( 'Mix the flour and the salt.' ) }</Step><Step number={ 2 }>{ t( 'Add the water and knead.' ) }</Step></span>,
	'wprm-recipe-video': () => <span className="wprm-te-sk-video"><i /></span>,
	'wprm-recipe-notes': () => <Lines widths={ [ 100, 85, 92, 40 ] } />,
	'wprm-nutrition-label': () => (
		<span className="wprm-te-sk-label">
			<b>{ t( 'Nutrition Facts' ) }</b>
			<span className="is-rule" />
			<span><b>{ t( 'Calories' ) }</b><b>482</b></span>
			<span><span>{ t( 'Fat' ) }</span><span>12g</span></span>
			<span><span>{ t( 'Carbohydrates' ) }</span><span>78g</span></span>
		</span>
	),
	'wprm-recipe-nutrition': () => <Labeled label={ t( 'Calories' ) } value="482kcal" />,
	'wprm-recipe-url': () => <span className="wprm-te-sk-plain">{ SAMPLE_URL }</span>,
	'wprm-recipe-custom-field': () => <Labeled label={ t( 'Custom Field' ) } value={ t( 'Its value' ) } />,
	'wprm-recipe-analytics': () => <span className="wprm-te-sk-plain">{ t( 'Printed %count% times', { count: 123 } ) }</span>,

	// Features with a block.
	'wprm-recipe-adjustable-servings': () => <Toggle items={ [ '1x', '2x', '3x' ] } />,
	'wprm-recipe-advanced-adjustable-servings': () => (
		<span className="wprm-te-sk-pan">
			<span>{ t( 'Makes:' ) }</span>
			<u>23</u>
			<u>{ t( 'cm' ) }</u>
			<u>{ t( 'round pan' ) }</u>
		</span>
	),
	'wprm-recipe-unit-conversion': () => <span className="wprm-te-sk-units"><b>{ t( 'US Customary' ) }</b><span> - </span><span>{ t( 'Metric' ) }</span></span>,
	'wprm-recipe-media-toggle': () => <span className="wprm-te-sk-toggles is-icons"><span className="is-on"><Svg src={ camera } /></span><span><Svg src={ cameraNo } /></span></span>,
	'wprm-recipe-cook-mode': () => <LinkButton icon={ chefHat } text={ t( 'Start Cooking' ) } />,
	'wprm-prevent-sleep': () => <span className="wprm-te-sk-switch"><i /><span>{ t( 'Cook Mode' ) }</span><small>{ t( 'Keep the screen on' ) }</small></span>,
	'wprm-recipe-print': () => <LinkButton icon={ printer } text={ t( 'Print Recipe' ) } />,
	'wprm-recipe-download-pdf': () => <LinkButton icon={ download } text={ t( 'Download PDF' ) } />,
	'wprm-recipe-email-me': () => <LinkButton icon={ email } text={ t( 'Email Me the Recipe' ) } />,
	'wprm-recipe-user-ratings-modal': () => (
		<span className="wprm-te-sk-modal">
			<b>{ t( 'Rate this Recipe' ) }</b>
			<Stars full={ 0 } />
			<span className="wprm-te-sk-input">{ t( 'Your comment' ) }</span>
		</span>
	),
	'wprm-private-notes': () => <span className="wprm-te-sk-textlink">{ t( 'Click here to add your own private notes.' ) }</span>,
	'wprm-recipe-share-options-popup': () => (
		<span className="wprm-te-sk-popup">
			<LinkButton icon={ share } text={ t( 'Share Recipe' ) } />
			<span className="wprm-te-sk-popup-menu"><Svg src={ facebook } /><Svg src={ pinterest } /><Svg src={ email } /></span>
		</span>
	),
	'wprm-recipe-favorite': () => <LinkButton icon={ heartEmpty } text={ t( 'Favorite' ) } />,
	'wprm-recipe-add-to-collection': () => <LinkButton icon={ bookmark } text={ t( 'Add to Collection' ) } />,
	'wprm-recipe-add-to-shopping-list': () => <LinkButton icon={ cartAlt } text={ t( 'Add to Shopping List' ) } />,
	'wprm-recipe-add-products-to-cart': () => <Pill icon={ cartAlt } text={ t( 'Add Multiple Products to Cart…' ) } className="is-outline" />,

	// Sharing buttons.
	'wprm-recipe-email-share': () => <LinkButton icon={ email } text={ t( 'Share by Email' ) } />,
	'wprm-recipe-text-share': () => <LinkButton icon={ chat } text={ t( 'Share by Text' ) } />,
	'wprm-recipe-pin': () => <LinkButton icon={ pinterest } text={ t( 'Pin Recipe' ) } />,
	'wprm-recipe-facebook-share': () => <LinkButton icon={ facebook } text={ t( 'Share on Facebook' ) } />,
	'wprm-recipe-whatsapp-share': () => <LinkButton icon={ whatsapp } text={ t( 'Share with WhatsApp' ) } />,
	'wprm-recipe-messenger-share': () => <LinkButton icon={ messenger } text={ t( 'Share with Messenger' ) } />,
	'wprm-recipe-twitter-share': () => <LinkButton icon={ x } text={ t( 'Share on Twitter' ) } />,
	'wprm-recipe-bluesky-share': () => <LinkButton icon={ bluesky } text={ t( 'Share on Bluesky' ) } />,
	'wprm-recipe-mastodon-share': () => <LinkButton icon={ mastodon } text={ t( 'Share on Mastodon' ) } />,
	'wprm-recipe-tumblr-share': () => <LinkButton icon={ tumblr } text={ t( 'Share on Tumblr' ) } />,

	// Other services.
	'wprm-google-preferred-sources': () => <Pill icon={ googleColor } text={ t( 'Add to Preferred Sources' ) } className="is-outline is-round" />,
	'wprm-recipe-grow.me': () => <LinkButton icon={ heartEmpty } text={ t( 'Save' ) } />,
	'wprm-recipe-shop-instacart': () => <Pill icon={ instacart } text={ t( 'Get Recipe Ingredients' ) } className="is-instacart" />,
	'wprm-recipe-emeals': () => <Pill text={ t( 'Get ingredients with Walmart' ) } className="is-emeals" />,
	'wprm-recipe-chicory': () => <Pill icon={ cartAlt } text={ t( 'Get Ingredients' ) } className="is-chicory" />,
	'wprm-recipe-slickstream-favorites': () => <LinkButton icon={ heartFull } text={ t( 'Save' ) } />,
	'wprm-recipe-smart-with-food': () => <span className="wprm-te-sk-swf"><span>{ t( 'Direct in je mandje bij' ) }</span><span className="wprm-te-sk-swf-logo">{ SMART_WITH_FOOD }</span></span>,
	'wprm-recipe-cookpal': () => <Pill text={ t( 'Get Instant Help' ) } className="is-cookpal" />,
	'wprm-recipe-my-shopping-help': () => <Pill icon={ myShoppingHelp } text={ t( 'Add to my MSH planner' ) } className="is-outline" />,
	'wprm-hubbub-save-this': () => <Form title={ t( 'Save This Recipe' ) } button={ t( 'Save' ) } />,
	'wprm-gro-save-to-email': () => <Form title={ t( 'Get this recipe in your inbox' ) } button={ t( 'Send' ) } />,
	'wprm-hubbub-action-buttons': () => <span className="wprm-te-sk-round-icons"><span><Svg src={ heartEmpty } /></span><span><Svg src={ pinterest } /></span><span><Svg src={ facebook } /></span><span><Svg src={ email } /></span></span>,

	// Snippet and roundup fields.
	'wprm-recipe-jump': () => <LinkButton icon={ arrowDown } text={ t( 'Jump to Recipe' ) } />,
	'wprm-recipe-jump-to-comments': () => <LinkButton icon={ starEmpty } text={ t( 'Rate this Recipe' ) } />,
	'wprm-recipe-jump-video': () => <LinkButton icon={ movie } text={ t( 'Jump to Video' ) } />,
	'wprm-recipe-counter': () => <span className="wprm-te-sk-plain"><b>1.</b> { t( 'Your Recipe Name' ) }</span>,
	'wprm-recipe-roundup-link': () => <span className="wprm-te-sk-textlink">{ t( 'Read More' ) }</span>,
	'wprm-recipe-roundup-credit': () => <span className="wprm-te-sk-plain is-small">{ t( 'Photo credit:' ) } example.com</span>,

	// Features inside another block.
	'kitchen-timer': () => <Step>{ t( 'Bake for' ) } <span className="wprm-te-sk-timer"><Svg src={ clock } size={ 13 } />{ t( '25 minutes' ) }</span>{ t( ', until golden.' ) }</Step>,
	temperatures: () => <Step>{ t( 'Heat the oven to' ) } <span className="wprm-te-sk-temp"><Svg src={ ovenTopBottom } size={ 15 } />200°C</span>.</Step>,
	'associated-ingredients': () => <span className="wprm-te-sk-steps"><Step>{ t( 'Combine the water, yeast and sugar.' ) }</Step><span className="wprm-te-sk-faded-line">1 cup water, 1 tsp yeast, 1 tsp sugar</span></span>,
	'inline-ingredients': () => <Step>{ t( 'Combine' ) } <b>2 cups flour</b> { t( 'and' ) } <b>1 tsp salt</b>.</Step>,
	'instruction-tips': () => <span className="wprm-te-sk-tip"><Svg src={ lightbulb } /><span>{ t( 'Let the dough rest for 10 more minutes.' ) }</span></span>,
	'ingredient-links': () => <span className="wprm-te-sk-list"><span><b>2 cups</b> <u>{ t( 'bread flour' ) }</u></span><span><b>1 tsp</b> { t( 'salt' ) }</span></span>,
	'equipment-links': () => <span className="wprm-te-sk-list"><span><u>{ t( 'Pizza stone' ) }</u></span><span><u>{ t( 'Rolling pin' ) }</u></span></span>,
	'glossary-terms': () => <span className="wprm-te-sk-glossary"><span className="wprm-te-sk-tooltip">{ t( 'Cook gently in a little fat.' ) }</span><Step>{ t( 'Gently' ) } <abbr>{ t( 'sauté' ) }</abbr> { t( 'the onions.' ) }</Step></span>,
	'taxonomy-term-images': () => <span className="wprm-te-sk-terms"><b>{ t( 'Course' ) }</b><span><Svg src={ cutlery } size={ 14 } />{ t( 'Dinner' ) }</span><span><Svg src={ chefHat } size={ 14 } />{ t( 'Main' ) }</span></span>,

	// Ready-made sections (when they cannot be drawn).
	'pattern-photo-header': () => <span className="wprm-te-sk-roundup"><Photo /><span><b>{ t( 'Your Recipe Name' ) }</b><Stars /><Lines widths={ [ 100, 80 ] } /></span></span>,
	'pattern-times-bar': () => <span className="wprm-te-sk-timesbar"><span><b>{ t( 'Prep Time' ) }</b>15 mins</span><span><b>{ t( 'Cook Time' ) }</b>30 mins</span><span><b>{ t( 'Total Time' ) }</b>45 mins</span></span>,
	'pattern-ingredient-instruction-columns': () => <span className="wprm-te-sk-columns is-plain"><span><b>{ t( 'Ingredients' ) }</b><Lines widths={ [ 80, 70, 85 ] } /></span><span><b>{ t( 'Instructions' ) }</b><Lines widths={ [ 100, 95, 60 ] } /></span></span>,
	'pattern-image-overlay': () => <span className="wprm-te-sk-overlay"><Photo className="is-wide" /><b>{ t( 'Your Recipe Name' ) }</b></span>,

	// Features with a template of their own.
	'recipe-snippets': () => (
		<span className="wprm-te-sk-snippet">
			<span className="wprm-te-sk-snippet-buttons"><Pill icon={ arrowDown } text={ t( 'Jump to Recipe' ) } className="is-dark is-small" /><Pill icon={ printer } text={ t( 'Print Recipe' ) } className="is-dark is-small" /></span>
			<Lines widths={ [ 100, 94, 70 ] } />
		</span>
	),
	'recipe-roundup-item': () => (
		<span className="wprm-te-sk-roundup">
			<Photo />
			<span><b>{ t( 'Your Recipe Name' ) }</b><Lines widths={ [ 100, 70 ] } /><span className="wprm-te-sk-textlink">{ t( 'Read More' ) }</span></span>
		</span>
	),
};

/**
 * Whether a block has a drawing of its own.
 *
 * @param {string} id Block id.
 * @return {boolean} Has one.
 */
export const hasSketch = ( id ) => !! DRAWINGS[ id ];

/**
 * The fixed drawing of a block.
 *
 * @param {object} props { id, name (for a block without a drawing of its own) }.
 * @return {JSX.Element} Drawing.
 */
export default function SketchDrawing( { id, name } ) {
	const draw = DRAWINGS[ id ];
	// A block added after this list was made: its name as a plain label, never a shared picture.
	return <span className="wprm-te-sk" data-sketch={ draw ? id : '' }>{ draw ? draw() : <span className="wprm-te-sk-plain">{ name }</span> }</span>;
}
