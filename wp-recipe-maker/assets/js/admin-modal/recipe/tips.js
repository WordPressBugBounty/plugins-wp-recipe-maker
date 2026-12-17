/**
 * How a tip looks, the way the recipe card works it out (WPRM_Tip::render): the tip's own
 * style, icon, accent and text color, and for whatever it leaves at its default, the settings
 * of the Instructions block on the site's default recipe template (WPRM_Tip::get_template_defaults).
 */
// In the order they are offered: styles that look alike are next to each other.
export const tipStyles = [ 'left-border-straight', 'left-border-rounded', 'top-bar', 'filled', 'solid', 'outline', 'dashed', 'banner', 'plain', 'icon-badge' ];
export const noTipIcon = '__none__';

// The plugin's own defaults, for a site whose defaults aren't known.
export const pluginTipDefaults = {
    style: 'left-border-straight',
    icon: 'lightbulb',
    accent: '#2b6cb0',
    text_color: '#000000',
};

// Tip text the editor shows when the tip's own color would be hard to read on its light field.
const editorTextColor = '#1e1e1e';

export const isValidHexColor = ( value ) => 'string' === typeof value && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test( value.trim() );

/**
 * A hex color with six lowercase digits, the only form a color field takes: #ABC becomes
 * #aabbcc. False for anything that isn't a hex color.
 *
 * @param {string} value Color.
 * @return {string|false} Six-digit hex color or false.
 */
export const toSixDigitHex = ( value ) => {
    if ( ! isValidHexColor( value ) ) {
        return false;
    }

    const color = value.trim().toLowerCase();

    return 4 === color.length ? `#${ color[1] }${ color[1] }${ color[2] }${ color[2] }${ color[3] }${ color[3] }` : color;
};

/**
 * Contrast between a color and white, from 1 (none) to 21.
 *
 * @param {string} hex Six-digit hex color.
 * @return {number} Contrast ratio.
 */
const getLuminance = ( hex ) => {
    const channel = ( index ) => {
        const value = parseInt( hex.substr( index, 2 ), 16 ) / 255;
        return value <= 0.03928 ? value / 12.92 : Math.pow( ( value + 0.055 ) / 1.055, 2.4 );
    };

    return 0.2126 * channel( 1 ) + 0.7152 * channel( 3 ) + 0.0722 * channel( 5 );
};

const contrastWithWhite = ( hex ) => 1.05 / ( getLuminance( hex ) + 0.05 );

// The two colors text and icons can take on a background of the accent.
export const contrastLight = '#ffffff';
export const contrastDark = '#000000';

/**
 * The color for text and icons on a background of the accent: white when white has a contrast
 * of at least 4.5:1 with it, black otherwise (which then has more), as
 * WPRM_Tip::get_contrast_color() works it out on the recipe card.
 *
 * @param {string} accent Accent color.
 * @return {string} #ffffff or #000000.
 */
export const getContrastColor = ( accent ) => {
    const hex = toSixDigitHex( accent );

    if ( ! hex ) {
        return contrastLight;
    }

    const withLight = 1.05 / ( getLuminance( hex ) + 0.05 );

    return 4.5 <= withLight ? contrastLight : contrastDark;
};

const normalizeStyle = ( style ) => {
    const value = 'string' === typeof style ? style.trim() : '';
    const normalized = 'left-border' === value ? 'left-border-straight' : value;

    return tipStyles.includes( normalized ) ? normalized : false;
};

const getIcons = () => ( window.wprm_admin_modal && wprm_admin_modal.icons ? wprm_admin_modal.icons : {} );

/**
 * The defaults for a tip with options left at their default: a tip between the steps takes
 * them from the Instructions block of the recipe type's default template, a [wprm-tip] in the
 * recipe's notes from its Notes block (WPRM_Tip::get_template_defaults).
 *
 * @param {string} recipeType Type of the recipe: food, howto or other.
 * @param {string} block      'instructions' or 'notes'.
 * @return {Object} Style, icon, accent and text color, and for notes ownIconFallback.
 */
export const getTipDefaults = ( recipeType = 'food', block = 'instructions' ) => {
    const key = 'notes' === block ? 'tip_defaults_notes' : 'tip_defaults';
    const all = window.wprm_admin_modal && wprm_admin_modal[ key ] ? wprm_admin_modal[ key ] : {};
    const defaults = all[ recipeType ] || all.food || {};
    const result = {
        style: normalizeStyle( defaults.style ) || pluginTipDefaults.style,
        icon: 'string' === typeof defaults.icon ? defaults.icon : pluginTipDefaults.icon,
        accent: toSixDigitHex( defaults.accent ) || pluginTipDefaults.accent,
        text_color: toSixDigitHex( defaults.text_color ) || pluginTipDefaults.text_color,
    };

    // Notes hand their icon to a tip that has none of its own (WPRM_SC_Tip), so a tip's own
    // icon that isn't one falls back to the plugin's icon there, not to theirs.
    if ( 'notes' === block ) {
        result.ownIconFallback = pluginTipDefaults.icon;
    }

    return result;
};

/**
 * The id of the plugin's icon a value names, matched as the server does (sanitize_key:
 * lowercase, other characters left out): "Pear" is the pear.
 *
 * @param {string} value Icon value.
 * @return {string} The icon's id, or '' when it names none.
 */
export const getTipIconId = ( value ) => {
    const id = 'string' === typeof value ? value.trim().toLowerCase().replace( /[^a-z0-9_-]/g, '' ) : '';

    return id && getIcons().hasOwnProperty( id ) ? id : '';
};

/**
 * An icon value as something to show: an icon of the plugin (its SVG, to color with the
 * accent unless it is a multicolor "-color" icon) or the URL of an image. False for no
 * icon, or for a value that isn't an icon. A URL can't have spaces in it, as for the server
 * (FILTER_VALIDATE_URL in WPRM_Tip::sanitize_icon()).
 *
 * @param {string} value Icon ID or URL.
 * @return {Object|false} { url, svg, keepColors, name } or false.
 */
export const getTipIcon = ( value ) => {
    const icon = 'string' === typeof value ? value.trim() : '';
    const icons = getIcons();

    if ( ! icon || noTipIcon === icon.toLowerCase() ) {
        return false;
    }
    if ( /^https?:\/\/[^\s/]+\S*$/i.test( icon ) ) {
        return { url: icon, svg: false, keepColors: true, name: '' };
    }

    const id = getTipIconId( icon );
    if ( id ) {
        return { url: icons[ id ].url, svg: true, keepColors: /-color$/.test( id ), name: icons[ id ].name };
    }

    return false;
};

/**
 * Replace the colors of an icon's SVG with the tip's accent, as WPRM_Icon::get() does: the
 * iconColor of resolveTip(), which is the contrast color on Solid and Icon badge.
 *
 * @param {Object} icon   Icon from resolveTip().
 * @param {string} accent Color for the icon.
 * @return {Function} preProcessor for react-inlinesvg.
 */
export const colorTipIcon = ( icon, accent ) => ( code ) => ( icon && icon.keepColors ? code : code.replace( /#[0-9a-f]{3,6}/gi, accent ) );

/**
 * Resolve a tip's look, as WPRM_Tip does on the recipe card.
 *
 * A Solid tip has the accent as background: its text and icon take the tip's own text color,
 * or else the contrast color of the accent (textColorAutomatic), never the default text color,
 * which is chosen for the light styles. An Icon badge has its icon in the contrast color.
 *
 * @param {Object} tip      The tip's own options: tip_style, tip_icon, tip_accent and tip_text_color.
 * @param {Object} defaults Defaults from getTipDefaults().
 * @return {Object} { style, accent, textColor, textColorAutomatic, editorTextColor, contrastColor,
 *                  iconColor, icon: { url, svg, keepColors, name } | false }
 */
export const resolveTip = ( tip, defaults = pluginTipDefaults ) => {
    const ownIcon = 'string' === typeof tip.tip_icon ? tip.tip_icon.trim() : '';
    let icon = false;

    // "No icon" on the tip always wins; then its own icon, then the default. A default
    // left empty means no icon; a default that isn't an icon falls back to the lightbulb.
    if ( noTipIcon !== ownIcon.toLowerCase() ) {
        icon = getTipIcon( ownIcon );

        if ( ! icon && ownIcon && defaults.ownIconFallback ) {
            icon = getTipIcon( defaults.ownIconFallback );
        }

        if ( ! icon ) {
            const defaultIcon = 'string' === typeof defaults.icon ? defaults.icon.trim() : '';

            if ( defaultIcon && noTipIcon !== defaultIcon.toLowerCase() ) {
                icon = getTipIcon( defaultIcon ) || getTipIcon( pluginTipDefaults.icon );
            }
        }
    }

    const style = normalizeStyle( tip.tip_style ) || normalizeStyle( defaults.style ) || pluginTipDefaults.style;
    const accent = toSixDigitHex( tip.tip_accent ) || toSixDigitHex( defaults.accent ) || pluginTipDefaults.accent;
    const contrastColor = getContrastColor( accent );
    const ownTextColor = toSixDigitHex( tip.tip_text_color );
    let textColor = ownTextColor || toSixDigitHex( defaults.text_color ) || pluginTipDefaults.text_color;
    let iconColor = accent;

    if ( 'solid' === style ) {
        textColor = ownTextColor || contrastColor;
        iconColor = textColor;
    } else if ( 'icon-badge' === style ) {
        iconColor = contrastColor;
    }

    return {
        style,
        accent,
        textColor,
        // A Solid tip without a text color of its own.
        textColorAutomatic: 'solid' === style && ! ownTextColor,
        // A template made for a dark recipe card can have light tip text, which would be
        // unreadable on the editor's light field: the editor keeps it readable instead. Not
        // on a Solid tip, which has its own background.
        editorTextColor: 'solid' === style || 3 <= contrastWithWhite( textColor ) ? textColor : editorTextColor,
        contrastColor,
        iconColor,
        icon,
    };
};

/**
 * A tip's label as the server keeps it (WPRM_Tip::sanitize_label()): plain text, nothing
 * encoded or stripped; control characters and line breaks become spaces, whitespace is
 * collapsed (runs of spaces) and spaces at the ends removed. React shows it as text.
 *
 * @param {string} label Label.
 * @return {string} Label, '' for none.
 */
export const getTipLabel = ( label ) => {
    if ( 'string' !== typeof label && 'number' !== typeof label ) {
        return '';
    }

    return `${ label }`.replace( /[\u0000-\u001F\u007F\u0085\u2028\u2029]+/g, ' ' )
        .replace( / {2,}/g, ' ' )
        .replace( /^ | $/g, '' );
};
