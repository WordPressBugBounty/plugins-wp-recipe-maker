/**
 * Fonts the font control offers (the old editor's list), and the bundled font families.
 */

export const FONT_GROUPS = [
	{ label: 'General', options: [
		{ value: 'inherit', label: "Your theme's font" },
		{ value: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen-Sans, Ubuntu, Cantarell, "Helvetica Neue", sans-serif', label: 'System font' },
	] },
	{ label: 'Google Fonts - Serif', options: [
		{ value: '"Asar", serif', label: 'Asar', loadFont: 'asar' },
		{ value: '"Cormorant Garamond", serif', label: 'Cormorant Garamond', loadFont: 'cormorant-garamond' },
		{ value: '"Fraunces", serif', label: 'Fraunces', loadFont: 'fraunces' },
		{ value: '"Frank Ruhl Libre", serif', label: 'Frank Ruhl Libre', loadFont: 'frank-ruhl-libre' },
		{ value: '"Gloock", serif', label: 'Gloock', loadFont: 'gloock' },
		{ value: '"Lora", serif', label: 'Lora', loadFont: 'lora' },
		{ value: '"Playfair Display", serif', label: 'Playfair Display', loadFont: 'playfair-display' },
	] },
	{ label: 'Google Fonts - Sans Serif', options: [
		{ value: '"Anton", sans-serif', label: 'Anton', loadFont: 'anton' },
		{ value: '"Inter", sans-serif', label: 'Inter', loadFont: 'inter' },
		{ value: '"Jost", sans-serif', label: 'Jost', loadFont: 'jost' },
		{ value: '"Mulish", sans-serif', label: 'Mulish', loadFont: 'mulish' },
		{ value: '"Nunito", sans-serif', label: 'Nunito', loadFont: 'nunito' },
		{ value: '"Open Sans", sans-serif', label: 'Open Sans', loadFont: 'open-sans' },
		{ value: '"Oswald", sans-serif', label: 'Oswald', loadFont: 'oswald' },
		{ value: '"Overpass", sans-serif', label: 'Overpass', loadFont: 'overpass' },
		{ value: '"Poppins", sans-serif', label: 'Poppins', loadFont: 'poppins' },
		{ value: '"Quicksand", sans-serif', label: 'Quicksand', loadFont: 'quicksand' },
	] },
	{ label: 'Google Fonts - Cursive', options: [
		{ value: '"Amatic SC", cursive', label: 'Amatic SC', loadFont: 'amatic-sc' },
		{ value: '"Caveat", cursive', label: 'Caveat', loadFont: 'caveat' },
		{ value: '"Dancing Script", cursive', label: 'Dancing Script', loadFont: 'dancing-script' },
		{ value: '"Pacifico", cursive', label: 'Pacifico', loadFont: 'pacifico' },
	] },
	{ label: 'Google Fonts - Monospace', options: [
		{ value: '"Courier Prime", monospace', label: 'Courier Prime', loadFont: 'courier-prime' },
	] },
	{ label: 'Default Serif Fonts', options: [
		{ value: 'Georgia, serif', label: 'Georgia' },
		{ value: '"Palatino Linotype", "Book Antiqua", Palatino, serif', label: 'Palatino' },
		{ value: '"Times New Roman", Times, serif', label: 'Times New Roman' },
	] },
	{ label: 'Default Sans-Serif Fonts', options: [
		{ value: 'Arial, Helvetica, sans-serif', label: 'Arial' },
		{ value: '"Arial Black", Gadget, sans-serif', label: 'Arial Black' },
		{ value: '"Comic Sans MS", cursive, sans-serif', label: 'Comic Sans MS' },
		{ value: 'Helvetica, sans-serif', label: 'Helvetica' },
		{ value: 'Impact, Charcoal, sans-serif', label: 'Impact' },
		{ value: '"Lucida Sans Unicode", "Lucida Grande", sans-serif', label: 'Lucida' },
		{ value: 'Tahoma, Geneva, sans-serif', label: 'Tahoma' },
		{ value: '"Trebuchet MS", Helvetica, sans-serif', label: 'Trebuchet MS' },
		{ value: 'Verdana, Geneva, sans-serif', label: 'Verdana' },
	] },
	{ label: 'Default Monospace Fonts', options: [
		{ value: '"Courier New", Courier, monospace', label: 'Courier New' },
		{ value: '"Lucida Console", Monaco, monospace', label: 'Lucida Console' },
	] },
];

/**
 * Bundled font key => family name, from the plugin, or from the list above.
 *
 * @return {object} Families.
 */
export function fontFamilies() {
	const localized = window.wprm_admin_template && window.wprm_admin_template.fonts;
	if ( localized && localized.families ) {
		return localized.families;
	}
	const families = {};
	FONT_GROUPS.forEach( ( group ) => group.options.forEach( ( option ) => {
		if ( option.loadFont ) {
			families[ option.loadFont ] = option.label;
		}
	} ) );
	return families;
}
