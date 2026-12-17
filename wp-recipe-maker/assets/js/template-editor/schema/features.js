/**
 * What the Add window lists under Features: everything the old Feature Explorer showed, with the
 * block that adds it or the block it works inside, its plan, and where to see it working.
 * No React.
 */
import { T } from '../i18n';

const DEMO = 'https://demo.wprecipemaker.com/';
const DOCS = 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/';
const ARTICLE = 'https://help.bootstrapped.ventures/article/';

/**
 * Feature groups. A feature has either a block (added with Add, found with Show) or a block it
 * works inside (within: set up per recipe, shown by that block), or a template type of its own.
 * Plans of blocks come from blocks.json; "plan" here is for features without a block.
 */
export const FEATURE_GROUPS = [
	{
		id: 'cooking',
		name: T( 'While cooking' ),
		features: [
			{ id: 'cook-mode-modal', block: 'wprm-recipe-cook-mode', name: T( 'Cook mode' ), text: T( 'A step-by-step view of the instructions, without distractions.' ), demo: DEMO + 'cook-mode-popup/', docs: DOCS + 'cook-mode-popup/' },
			{ id: 'adjustable-servings', block: 'wprm-recipe-adjustable-servings', name: T( 'Adjustable servings' ), text: T( 'Readers change the servings and the amounts follow.' ), demo: DEMO + 'adjustable-servings/', docs: DOCS + 'adjustable-servings/' },
			{ id: 'unit-conversion', block: 'wprm-recipe-unit-conversion', name: T( 'Unit conversion' ), text: T( 'Switch between US customary and metric amounts.' ), demo: DEMO + 'unit-conversion/', docs: DOCS + 'unit-conversion/' },
			{ id: 'prevent-sleep-mode', block: 'wprm-prevent-sleep', name: T( 'Keep the screen on' ), text: T( 'Stops phones from going to sleep while readers cook.' ), demo: DEMO + 'prevent-sleep-toggle/', docs: DOCS + 'prevent-sleep-toggle/' },
			{ id: 'instruction-media-toggle', block: 'wprm-recipe-media-toggle', name: T( 'Show or hide step photos' ), text: T( 'Readers hide the photos and videos in the instructions.' ), demo: DEMO + 'instruction-media-toggle/', docs: DOCS + 'instruction-media-toggle/' },
			{ id: 'advanced-adjustable-servings', block: 'wprm-recipe-advanced-adjustable-servings', name: T( 'Servings by pan size' ), text: T( 'Scale baking recipes by the size and shape of the pan.' ), demo: DEMO + 'advanced-adjustable-servings-for-baking/', docs: ARTICLE + '307-advanced-adjustable-servings-for-baking' },
			{ id: 'kitchen-timer', within: 'wprm-recipe-instructions', plan: 'premium', name: T( 'Kitchen timers' ), text: T( 'Times in the instructions start a timer when clicked.' ), demo: DEMO + 'kitchen-timer/', docs: ARTICLE + '55-kitchen-timer' },
			{ id: 'temperatures', within: 'wprm-recipe-instructions', name: T( 'Temperatures' ), text: T( 'Oven temperatures that change with the unit system.' ), demo: DEMO + 'temperatures-with-oven-symbols/', docs: DOCS + 'temperatures-with-oven-symbols/' },
		],
	},
	{
		id: 'engagement',
		name: T( 'Readers and sharing' ),
		features: [
			{ id: 'star-rating', block: 'wprm-recipe-rating', name: T( 'Star rating' ), text: T( 'Shows the rating and lets readers rate the recipe.' ), demo: DEMO + 'user-ratings/', docs: DOCS + 'user-ratings/' },
			{ id: 'print-button', block: 'wprm-recipe-print', name: T( 'Print button' ), text: T( 'Opens a print-friendly version of the recipe.' ), demo: DEMO + 'print-recipes/', docs: DOCS + 'print-recipes/' },
			{ id: 'download-pdf-button', block: 'wprm-recipe-download-pdf', name: T( 'Download as PDF' ), text: T( 'Readers download the recipe as a PDF file.' ), demo: DEMO + 'download-pdf-button/', docs: DOCS + 'download-pdf-button/' },
			{ id: 'share-options-popup', block: 'wprm-recipe-share-options-popup', name: T( 'Share button' ), text: T( 'One button that opens all the ways to share.' ), demo: DEMO + 'share-options-popup/', docs: DOCS + 'share-options-popup/' },
			{ id: 'call-to-action', block: 'wprm-call-to-action', name: T( 'Call to action' ), text: T( 'Asks readers to comment, tag you or follow you.' ), demo: DEMO + 'call-to-action/', docs: DOCS + 'call-to-action/' },
			{ id: 'favorite-recipes', block: 'wprm-recipe-favorite', name: T( 'Favorite recipes' ), text: T( 'Readers mark recipes and find them again later.' ), docs: DOCS + 'favorite-recipes/' },
			{ id: 'private-notes', block: 'wprm-private-notes', name: T( 'Private notes' ), text: T( 'Readers keep their own notes on a recipe.' ), demo: DEMO + 'private-notes/', docs: DOCS + 'private-notes/' },
			{ id: 'save-to-recipe-collection', block: 'wprm-recipe-add-to-collection', name: T( 'Recipe collections' ), text: T( 'Readers save recipes, plan meals and make shopping lists.' ), demo: DEMO + 'add-to-recipe-collection-button/', docs: DOCS + 'add-to-recipe-collection-button/' },
		],
	},
	{
		id: 'instructions',
		name: T( 'Inside ingredients and instructions' ),
		features: [
			{ id: 'associated-ingredients', within: 'wprm-recipe-instructions', name: T( 'Ingredients per step' ), text: T( 'Each step lists the ingredients it uses.' ), demo: DEMO + 'associating-ingredients-with-instructions/', docs: DOCS + 'associating-ingredients-with-instructions/' },
			{ id: 'inline-ingredients', within: 'wprm-recipe-instructions', name: T( 'Amounts in the steps' ), text: T( 'Ingredient amounts written inside the step text.' ), demo: DEMO + 'inline-ingredients/', docs: DOCS + 'inline-ingredients/' },
			{ id: 'instruction-tips', within: 'wprm-recipe-instructions', name: T( 'Tips in the steps' ), text: T( 'A highlighted tip right where it is needed.' ), demo: DEMO + 'instruction-tips/', docs: DOCS + 'instruction-tips/' },
			{ id: 'ingredient-links', within: 'wprm-recipe-ingredients', plan: 'premium', name: T( 'Ingredient links' ), text: T( 'Ingredient names link to a shop or another recipe.' ), demo: DEMO + 'ingredient-links/', docs: ARTICLE + '29-ingredient-links' },
			{ id: 'equipment-links', within: 'wprm-recipe-equipment', plan: 'premium', name: T( 'Equipment links' ), text: T( 'Equipment links to the tools you recommend.' ), demo: DEMO + 'equipment-links/', docs: ARTICLE + '193-equipment-links' },
			{ id: 'glossary-terms', within: 'wprm-recipe-instructions', name: T( 'Glossary terms' ), text: T( 'Explains cooking terms when readers point at them.' ), demo: DEMO + 'glossary-terms/', docs: ARTICLE + '330-glossary-terms' },
			{ id: 'taxonomy-term-images', within: 'wprm-recipe-tag', plan: 'premium', name: T( 'Images for courses and cuisines' ), text: T( 'Small images next to tags like course and cuisine.' ), demo: DEMO + 'taxonomy-term-images/', docs: ARTICLE + '273-taxonomy-term-images' },
		],
	},
	{
		id: 'formats',
		name: T( 'Other places' ),
		features: [
			{ id: 'recipe-snippets', templateType: 'snippet', name: T( 'Recipe snippets' ), text: T( 'Jump and print buttons at the start of the post.' ), demo: DEMO + 'recipe-snippets/', docs: DOCS + 'recipe-snippets/' },
			{ id: 'recipe-roundup-item', templateType: 'roundup', name: T( 'Recipe roundups' ), text: T( 'A card for each recipe in a roundup post.' ), demo: DEMO + 'recipe-roundup/', docs: DOCS + 'itemlist-metadata-for-recipe-roundup-posts/' },
		],
	},
];

/**
 * Every feature in one list.
 *
 * @return {Array} Features with their group id.
 */
export const allFeatures = () => FEATURE_GROUPS.reduce( ( list, group ) => list.concat( group.features.map( ( feature ) => ( { ...feature, group: group.id } ) ) ), [] );

/**
 * Only a feature with its own block gets help in the inspector.
 *
 * @param {string} name Shortcode name.
 * @return {object|null} Feature.
 */
export const featureForBlock = ( name ) => allFeatures().find( ( feature ) => feature.block === name ) || null;

/**
 * The features shown before "All features": the ones most sites add.
 */
export const FIRST_FEATURES = [ 'cook-mode-modal', 'adjustable-servings', 'unit-conversion', 'print-button', 'star-rating', 'save-to-recipe-collection' ];

/**
 * Ready-made sections. %template% in CSS becomes the template's own class.
 */
export const PATTERNS = [
	{
		id: 'photo-header',
		name: T( 'Photo header' ),
		text: T( 'The photo beside the name, rating and summary.' ),
		thumb: 'photo-header',
		html: '<div class="wprm-layout-column-container wprm-column-rows-tablet wprm-column-gap-20">\n\t<div class="wprm-layout-column wprm-column-width-33">\n\t\t[wprm-recipe-image size="300x300!"]\n\t</div>\n\t<div class="wprm-layout-column wprm-column-width-66">\n\t\t[wprm-recipe-name tag="h2"]\n\t\t[wprm-recipe-rating]\n\t\t[wprm-recipe-summary]\n\t</div>\n</div>',
	},
	{
		id: 'times-bar',
		name: T( 'Times bar' ),
		text: T( 'All recipe times side by side.' ),
		thumb: 'times-bar',
		// A bar of times is as wide as the card: drawn at a width where its labels have room.
		width: 440,
		html: '[wprm-recipe-meta-container fields="times" style="table"]',
	},
	{
		id: 'ingredient-instruction-columns',
		name: T( 'Ingredients beside instructions' ),
		text: T( 'Two columns: ingredients on the left, instructions on the right.' ),
		thumb: 'two-columns',
		html: '<div class="wprm-layout-column-container wprm-column-rows-tablet wprm-column-gap-10">\n\t<div class="wprm-layout-column wprm-column-width-33">\n\t\t[wprm-recipe-ingredients header="Ingredients" notes_style="faded" group_style="uppercase-faded" header_style="uppercase" unit_conversion=""]\n\t</div>\n\t<div class="wprm-layout-column wprm-column-width-66">\n\t\t[wprm-recipe-instructions header="Instructions" group_style="uppercase-faded" header_style="uppercase" text_margin="5px" image_size="medium"]\n\t</div>\n</div>',
	},
	{
		id: 'image-overlay',
		name: T( 'Name over the photo' ),
		text: T( 'The recipe photo with its name on top.' ),
		thumb: 'overlay',
		html: '<div class="wprm-layout-container image-overlay-container">\n\t[wprm-recipe-image size="600x300!"]\n\t<div class="wprm-layout-container image-overlay">\n\t\t[wprm-recipe-name]\n\t</div>\n</div>',
		css: '%template% .image-overlay-container {\n\tposition: relative;\n}\n%template% .image-overlay {\n\tposition: absolute;\n\tbottom: 0;\n\tbackground-color: white;\n\tpadding: 5px 10px;\n\tmargin: 10px;\n}',
	},
	{
		id: 'call-to-action',
		name: T( 'Call to action' ),
		text: T( 'Asks readers to comment, tag you or follow you.' ),
		thumb: 'cta',
		html: '[wprm-call-to-action]',
		needs: 'wprm-call-to-action',
	},
];

/**
 * Layout elements and fixed content: what the Layout section offers.
 */
export const LAYOUT_ITEMS = [
	{ id: 'columns', name: T( 'Columns' ), icon: 'columns', text: T( 'Two columns side by side, stacked on phones.' ), html: '<div class="wprm-layout-column-container wprm-column-rows-tablet wprm-column-gap-10">\n\t<div class="wprm-layout-column">\n\t</div>\n\t<div class="wprm-layout-column">\n\t</div>\n</div>' },
	{ id: 'section', name: T( 'Section' ), icon: 'box', text: T( 'A box to group blocks, with its own spacing and background.' ), html: '<div class="wprm-layout-container">\n</div>' },
	{ id: 'wprm-text', icon: 'text' },
	{ id: 'wprm-image', icon: 'image' },
	{ id: 'wprm-link', icon: 'link' },
	{ id: 'wprm-spacer', icon: 'spacer' },
	{ id: 'wprm-expandable', icon: 'eye' },
	{ id: 'wprm-recipe-meta-container', icon: 'list' },
	{ id: 'wprm-icon', icon: 'star' },
	{ id: 'wprm-tip', icon: 'info' },
	{ id: 'wprm-recipe-jump-to-section', icon: 'down' },
	{ id: 'wprm-qr-code', icon: 'box' },
];

/**
 * Recipe fields shown before "more".
 */
export const FIRST_FIELDS = [ 'wprm-recipe-name', 'wprm-recipe-image', 'wprm-recipe-summary', 'wprm-recipe-time', 'wprm-recipe-ingredients', 'wprm-recipe-instructions', 'wprm-recipe-notes', 'wprm-recipe-video' ];
