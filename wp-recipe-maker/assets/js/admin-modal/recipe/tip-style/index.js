import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import ReactDOM from 'react-dom';
import SVG from 'react-inlinesvg';
import he from 'he';

import '../../../../css/admin/modal/recipe/tip-style.scss';

import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';

import EditorDialog from '../shell/EditorDialog';
import { colorTipIcon, getTipIcon, getTipIconId, getTipLabel, noTipIcon as noIconValue, pluginTipDefaults, resolveTip, tipStyles as validTipStyles, toSixDigitHex } from '../tips';

/**
 * The tip's text for the preview: plain text on one line. A tip row's text is HTML, with its
 * tags taken out and its entities read ("&amp;" is "&"); the text typed for "Insert tip" is
 * plain already, so "<" and ">" in it stay.
 *
 * @param {string}  text Tip text.
 * @param {boolean} html Whether the text is HTML.
 * @return {string} Plain text.
 */
const getPreviewText = ( text, html ) => {
    if ( ! text ) {
        return '';
    }

    const plain = html
        // A paragraph or line ends a word; bold or a link doesn't.
        ? he.decode( text.replace( /<\/?(?:p|div|br|li|ul|ol|h[1-6]|blockquote)\b[^>]*>/gi, ' ' ).replace( /<[^>]*>/g, '' ) )
        : text;

    return plain.replace( /\s+/g, ' ' ).trim();
};

/**
 * Whether what is typed in the Image URL field can still become a link: the start of
 * "http://" or "https://", which gets no warning yet.
 *
 * @param {string} value Typed value.
 * @return {boolean}
 */
const isStartOfUrl = ( value ) => {
    const typed = value.trim().toLowerCase();

    return !! typed && ( 0 === 'https://'.indexOf( typed ) || 0 === 'http://'.indexOf( typed ) );
};

/**
 * The short names of the styles, under their samples.
 *
 * @return {Object} Name by style.
 */
const getStyleNames = () => ( {
    'left-border-straight': __wprm( 'Left border' ),
    'left-border-rounded': __wprm( 'Rounded' ),
    'top-bar': __wprm( 'Top bar' ),
    filled: __wprm( 'Filled' ),
    solid: __wprm( 'Solid' ),
    outline: __wprm( 'Outline' ),
    dashed: __wprm( 'Dashed' ),
    banner: __wprm( 'Banner' ),
    plain: __wprm( 'Plain' ),
    'icon-badge': __wprm( 'Icon badge' ),
} );

/**
 * Labels a tip often has, one click to fill the Label field with.
 *
 * @return {Array} Labels.
 */
const getLabelSuggestions = () => [
    __wprm( 'Tip' ),
    __wprm( 'Warning' ),
    __wprm( 'Substitution' ),
    __wprm( 'Make ahead' ),
];

/**
 * The small tip drawn on a style's tile: two lines of text, after a dot for Plain (its icon,
 * as it has nothing else) or a filled circle for Icon badge. The lines are in the text color
 * the tip would have in that style: on Solid the tip's own text color or the one that reads
 * on the accent, on the other styles the one the editor shows on a light field.
 *
 * @param {Object} props
 * @param {string} props.style     Style to draw.
 * @param {string} props.textColor Color of the lines.
 */
const StyleSample = ( props ) => (
    <span className={ `wprm-tip-style-sample wprm-tip-style-sample-${ props.style }` } aria-hidden="true" style={ { '--wprm-admin-tip-sample-text-color': props.textColor } }>
        { 'plain' === props.style && <span className="wprm-tip-style-sample-dot"></span> }
        { 'icon-badge' === props.style && <span className="wprm-tip-style-sample-disc"></span> }
        <span className="wprm-tip-style-sample-lines">
            <span></span>
            <span></span>
        </span>
    </span>
);

/**
 * Arrow keys, Home and End in a set of tiles that is one choice (role="radiogroup"), as in a
 * group of radio buttons: they move the focus and choose what they land on. Left and right
 * follow the reading direction; up and down go to the tile above or below in a grid that
 * wraps, or to the one before or after when there is no row there.
 *
 * @param {Event} event Keydown on the radiogroup.
 */
const onRadioKeyDown = ( event ) => {
    if ( ! [ 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End' ].includes( event.key ) || event.altKey || event.ctrlKey || event.metaKey ) {
        return;
    }

    const radios = Array.from( event.currentTarget.querySelectorAll( '[role="radio"]' ) );
    const current = event.target.closest ? event.target.closest( '[role="radio"]' ) : null;
    const index = radios.indexOf( current );

    if ( -1 === index ) {
        return;
    }

    event.preventDefault();

    const last = radios.length - 1;
    const wrap = ( value ) => ( value < 0 ? last : ( value > last ? 0 : value ) );
    let next = index;

    if ( 'Home' === event.key ) {
        next = 0;
    } else if ( 'End' === event.key ) {
        next = last;
    } else if ( 'ArrowLeft' === event.key || 'ArrowRight' === event.key ) {
        const rtl = 'rtl' === window.getComputedStyle( event.currentTarget ).direction;
        next = wrap( index + ( ( 'ArrowRight' === event.key ) !== rtl ? 1 : -1 ) );
    } else {
        // The nearest tile in the row above or below, by position on the screen.
        const down = 'ArrowDown' === event.key;
        const from = current.getBoundingClientRect();
        const center = from.left + from.width / 2;
        let row = null;
        let best = -1;
        let bestDistance = Infinity;

        radios.forEach( ( radio, radioIndex ) => {
            const rect = radio.getBoundingClientRect();
            const inDirection = down ? rect.top > from.top + 1 : rect.top < from.top - 1;

            if ( ! inDirection ) {
                return;
            }
            if ( null === row || ( down ? rect.top < row - 1 : rect.top > row + 1 ) ) {
                row = rect.top;
                bestDistance = Infinity;
            }
            if ( Math.abs( rect.top - row ) <= 1 ) {
                const distance = Math.abs( rect.left + rect.width / 2 - center );
                if ( distance < bestDistance ) {
                    bestDistance = distance;
                    best = radioIndex;
                }
            }
        } );

        next = -1 !== best ? best : wrap( index + ( down ? 1 : -1 ) );
    }

    radios[ next ].focus();
    radios[ next ].click();
};

// A check in the corner of the chosen tile, so the choice doesn't rest on color alone.
const SelectedMark = () => (
    <span className="wprm-tip-style-selected-mark" aria-hidden="true">
        <svg viewBox="0 0 12 12" width="12" height="12" focusable="false"><path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </span>
);

// A circle with a line through it: no icon.
const NoIconGlyph = () => (
    <svg className="wprm-tip-style-icon-none" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M3.6 12.4l8.8-8.8" stroke="currentColor" strokeWidth="1.5" /></svg>
);

// One tab stop per set of tiles: the chosen one, or the first while none is chosen or shown.
const tabIndexFor = ( checked, isFirst, anyChecked ) => ( checked || ( isFirst && ! anyChecked ) ? 0 : -1 );

// Four squares: the icon set, while no icon of it is chosen.
const IconSetGlyph = () => (
    <svg className="wprm-tip-style-icon-glyph" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><rect x="2" y="2" width="5" height="5" rx="1" fill="none" stroke="currentColor" strokeWidth="1.4" /><rect x="9" y="2" width="5" height="5" rx="1" fill="none" stroke="currentColor" strokeWidth="1.4" /><rect x="2" y="9" width="5" height="5" rx="1" fill="none" stroke="currentColor" strokeWidth="1.4" /><rect x="9" y="9" width="5" height="5" rx="1" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>
);

// A picture in a frame: an image URL as the icon.
const ImageGlyph = () => (
    <svg className="wprm-tip-style-icon-glyph" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><rect x="1.75" y="2.75" width="12.5" height="10.5" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.4" /><path d="M3.5 11.5l3-3.25 2.25 2.25 1.5-1.5 2.25 2.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /><circle cx="10.75" cy="5.75" r="1.1" fill="currentColor" /></svg>
);

// Points down while the icon set is closed, up while it's open.
const ChevronGlyph = () => (
    <svg className="wprm-tip-style-icon-chevron" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false"><path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

/**
 * The icons of the set, radios of the Icon field's one choice with Default and None. Only
 * there once the set is opened, and its own component that only renders again when what it
 * shows changes, not for every letter of the tip's text or every color while dragging.
 *
 * @param {Object}   props
 * @param {string}   props.id       Id of the set.
 * @param {Array}    props.icons    Icons to show, after the search.
 * @param {string}   props.chosen   The chosen icon's id, or anything else for none of these.
 * @param {Function} props.onChoose Called with the chosen icon's id.
 */
const IconSet = memo( ( props ) => {
    // Tab reaches the set from its search: the chosen icon, or the first while Default, None
    // or an image URL is chosen. The set is a region of its own under the search, so the
    // choice then has a tab stop in the row and one here.
    const anyChecked = props.icons.some( ( icon ) => icon.id === props.chosen );

    return <div id={ props.id } className="wprm-tip-style-icons-set">
        {
            props.icons.map( ( icon, index ) => {
                const checked = icon.id === props.chosen;

                // The icon's name shows on hover as the browser's own title: a tooltip of the
                // editor would take the first Escape, and the set is often under the pointer
                // when it opens. Opening the dialog took as long either way
                // (tools/tip-style-timing.js).
                return (
                    <button
                        key={ icon.id }
                        type="button"
                        role="radio"
                        aria-checked={ checked }
                        aria-label={ icon.name }
                        title={ icon.name }
                        tabIndex={ tabIndexFor( checked, 0 === index, anyChecked ) }
                        className={ `wprm-tip-style-icon${ checked ? ' wprm-tip-style-icon-selected' : '' }` }
                        onClick={ () => props.onChoose( icon.id ) }
                    >
                        <img src={ icon.url } alt="" loading="lazy" width="20" height="20" />
                        { checked && <SelectedMark /> }
                    </button>
                );
            } )
        }
    </div>;
} );

/**
 * A color with its default: while none is chosen the swatch shows the default with the word
 * "Default"; a chosen one shows its hex value and "Use default" to go back.
 *
 * @param {Object}   props
 * @param {string}   props.id           Id of the color field.
 * @param {string}   props.label        Its label.
 * @param {string}   props.value        Chosen color, or '' for the default.
 * @param {string}   props.defaultValue The default color.
 * @param {string}   props.resetLabel   Accessible name of "Use default".
 * @param {string}   props.defaultName  What the default is called: "Default", or "Automatic"
 *                                      for the text of a Solid tip.
 * @param {string}   props.resetText    Text of the link back to the default.
 * @param {Function} props.onChange     Called with the color, '' for the default.
 */
const TipColor = ( props ) => {
    const input = useRef( null );

    return (
        <div className="wprm-tip-style-field">
            <label className="wprm-tip-style-label" htmlFor={ props.id }>{ props.label }</label>
            <div className="wprm-tip-style-color">
                <input
                    ref={ input }
                    id={ props.id }
                    type="color"
                    value={ props.value || props.defaultValue }
                    aria-describedby={ props.value ? undefined : `${ props.id }-default` }
                    onChange={ ( e ) => props.onChange( e.target.value ) }
                />
                {
                    props.value
                    ? <>
                        <span className="wprm-tip-style-color-value" aria-hidden="true">{ props.value }</span>
                        <button
                            type="button"
                            className="button-link"
                            aria-label={ props.resetLabel }
                            onClick={ () => {
                                props.onChange( '' );
                                // The link goes away: focus stays on the color.
                                input.current.focus();
                            } }
                        >{ props.resetText || __wprm( 'Use default' ) }</button>
                    </>
                    : <span id={ `${ props.id }-default` } className="wprm-tip-style-color-default">{ props.defaultName || __wprm( 'Default' ) }</span>
                }
            </div>
        </div>
    );
};

/**
 * The look of a tip: its style, icon, accent color and text color, with a preview. For a tip
 * row in Instructions ("Change tip style…") and, with `insert`, for a tip in Notes or a
 * custom field written like them ("Insert tip"), which also asks for the tip's text.
 *
 * @param {Object}   props
 * @param {string}   props.tip_icon       Icon id, a URL, '__none__' or '' for the default.
 * @param {string}   props.tip_style      Style, or '' for the default.
 * @param {string}   props.tip_accent     Accent color, or '' for the default.
 * @param {string}   props.tip_text_color Text color, or '' for the default.
 * @param {string}   props.tip_label      Label above the tip's text, or '' for none.
 * @param {string}   props.tip_text       Tip text, for the preview.
 * @param {Object}   props.tip_defaults   What "Default" stands for (recipe/tips.js getTipDefaults):
 *                                        the site's default recipe template, the plugin's own
 *                                        defaults when left out.
 * @param {number}   props.tip_count      Tips in the recipe's instructions; with more than one,
 *                                        a tip row offers "Use for all N tips in this recipe".
 * @param {boolean}  props.insert         Insert a new tip: its own title and button, and a text field.
 * @param {string}   props.focus          'label' to open with the focus in the Label field.
 * @param {Function} props.onSave         Called with { tip_icon, tip_style, tip_accent, tip_text_color,
 *                                        tip_label, tip_text, all }, `all` for the look of every
 *                                        tip in the recipe (not the label: that is this tip's).
 * @param {Function} props.onClose        Close the dialog.
 */
const TipStyle = ( props ) => {
    const allIcons = wprm_admin_modal && wprm_admin_modal.icons ? wprm_admin_modal.icons : {};
    const icons = useMemo( () => Object.keys( allIcons ).sort().map( ( id ) => allIcons[ id ] ), [ allIcons ] );
    const id = props.insert ? 'insert-tip' : 'tip-style';

    const initialIcon = props.tip_icon || '';
    const initialStyleRaw = props.tip_style || '';
    const normalizedInitialStyle = 'left-border' === initialStyleRaw ? 'left-border-straight' : initialStyleRaw;
    const initialStyle = validTipStyles.includes( normalizedInitialStyle ) ? normalizedInitialStyle : '';
    const initialIsNone = noIconValue === initialIcon.trim().toLowerCase();
    // An icon's id in another case ("Pear") is that icon, as on the recipe card.
    const initialIconId = getTipIconId( initialIcon );
    const initialIsTile = ! initialIcon || initialIsNone || !! initialIconId;
    // Six digits: a color field takes no other form.
    const initialAccent = toSixDigitHex( props.tip_accent ) || '';
    const initialTextColor = toSixDigitHex( props.tip_text_color ) || '';
    const tipDefaults = props.tip_defaults || pluginTipDefaults;
    const styleNames = getStyleNames();

    // The icon is a tile of the set ('' for the default, '__none__' or an icon's id) or, while
    // its field holds something, an image URL (or whatever else was typed there).
    const [ tileIcon, setTileIcon ] = useState( initialIsTile ? ( initialIsNone ? noIconValue : initialIconId ) : '' );
    const [ customIcon, setCustomIcon ] = useState( initialIsTile ? '' : initialIcon );
    const [ showUrl, setShowUrl ] = useState( ! initialIsTile );
    // The icon set opens on demand, and is open from the start only for a tip with an image
    // URL of its own, so its field is in view.
    const [ iconSetOpen, setIconSetOpen ] = useState( ! initialIsTile );
    const [ search, setSearch ] = useState( '' );
    const [ tipStyle, setTipStyle ] = useState( initialStyle );
    const [ tipAccent, setTipAccent ] = useState( initialAccent );
    const [ tipTextColor, setTipTextColor ] = useState( initialTextColor );
    const [ tipText, setTipText ] = useState( props.tip_text || '' );
    const [ tipLabel, setTipLabel ] = useState( getTipLabel( props.tip_label ) );
    const [ all, setAll ] = useState( false );
    const iconBox = useRef( null );
    const urlField = useRef( null );
    const searchField = useRef( null );

    const usesCustomIcon = showUrl && !! customIcon.trim();
    const tipIcon = usesCustomIcon ? customIcon.trim() : tileIcon;
    // A custom icon the recipe card can't show, so it shows another there or none. "__none__"
    // is no icon, as asked for, and the start of "https://" is still being typed.
    const customIconUnusable = usesCustomIcon && ! getTipIcon( customIcon ) && noIconValue !== tipIcon.toLowerCase() && ! isStartOfUrl( customIcon );
    const needsText = props.insert && ! tipText.trim();
    const allCount = ! props.insert && props.tip_count > 1 ? props.tip_count : 0;

    // The tip as the recipe card will show it, and the default it falls back to.
    const preview = resolveTip( { tip_style: tipStyle, tip_icon: tipIcon, tip_accent: tipAccent, tip_text_color: tipTextColor }, tipDefaults );
    const defaultLook = resolveTip( {}, tipDefaults );
    const previewIconData = preview.icon && preview.icon.svg ? preview.icon : false;
    const previewIconUrl = preview.icon ? preview.icon.url : '';
    const previewAccent = preview.accent;
    const previewLabel = getTipLabel( tipLabel );
    const previewText = getPreviewText( tipText, ! props.insert ) || ( props.insert ? __wprm( 'Your tip shows like this.' ) : __wprm( 'Tip to clarify this instruction step.' ) );

    // Search by the icon's name, or its id.
    const query = search.trim().toLowerCase();
    const shownIcons = useMemo( () => ( query ? icons.filter( ( icon ) => `${ icon.name } ${ icon.id }`.toLowerCase().includes( query ) ) : icons ), [ icons, query ] );

    // Opening the set on a chosen icon: it scrolls so that icon is in view.
    const focusSearch = useRef( false );
    useLayoutEffect( () => {
        const box = iconBox.current;
        const chosen = box ? box.querySelector( '[aria-checked="true"]' ) : null;

        if ( chosen && chosen.offsetTop + chosen.offsetHeight > box.clientHeight ) {
            box.scrollTop = chosen.offsetTop - ( box.clientHeight - chosen.offsetHeight ) / 2;
        }
        if ( iconSetOpen && focusSearch.current && searchField.current ) {
            focusSearch.current = false;
            searchField.current.focus();
        }
    }, [ iconSetOpen ] );

    // "Use an image URL" opens its field with the focus in it, as the link goes away.
    const focusUrl = useRef( false );
    useEffect( () => {
        if ( showUrl && focusUrl.current && urlField.current ) {
            focusUrl.current = false;
            urlField.current.focus();
        }
    }, [ showUrl ] );

    // The same function on every render, so the icon set doesn't render again for it.
    const chooseIcon = useCallback( ( value ) => {
        setTileIcon( value );
        // A tile replaces an image URL.
        setCustomIcon( '' );
    }, [] );

    const save = () => {
        // Enter in a field doesn't insert a tip without text.
        if ( needsText ) {
            return;
        }

        if ( props.onSave ) {
            props.onSave( {
                tip_icon: tipIcon,
                tip_style: tipStyle,
                tip_accent: tipAccent,
                tip_text_color: tipTextColor,
                tip_label: previewLabel,
                tip_text: props.insert ? tipText.trim() : tipText,
                all: !! allCount && all,
            } );
        }

        props.onClose();
    };

    // The default icon's tile shows what it is, and its name says so: the icon's name, None,
    // or only "Default" for an image.
    const defaultIcon = defaultLook.icon;
    const defaultIconName = defaultIcon ? defaultIcon.name : __wprm( 'None' );
    const defaultChecked = ! usesCustomIcon && '' === tileIcon;
    const noneChecked = ! usesCustomIcon && noIconValue === tileIcon;

    // The button that opens the set shows what is chosen there: an icon of the set or an image
    // URL, with the chosen tile's look, or "Choose icon…" while Default or None is.
    const pickedIcon = ! usesCustomIcon && tileIcon && noIconValue !== tileIcon && allIcons[ tileIcon ] ? allIcons[ tileIcon ] : false;
    const pickedFromSet = usesCustomIcon || !! pickedIcon;
    let pickedName = __wprm( 'Choose icon…' );
    if ( usesCustomIcon ) {
        pickedName = __wprm( 'Image URL' );
    } else if ( pickedIcon ) {
        pickedName = pickedIcon.name;
    }
    // Default holds the tab stop of the choice when the chosen icon isn't shown: the set is
    // closed, a search hides it or an image URL is used.
    const chosenShown = defaultChecked || noneChecked || ( iconSetOpen && shownIcons.some( ( icon ) => icon.id === tileIcon ) && ! usesCustomIcon );

    // What the recipe card shows instead of an image URL it can't use.
    let customIconWarning = '';
    if ( customIconUnusable ) {
        if ( ! preview.icon ) {
            customIconWarning = __wprm( 'This is not a link to an image, so the recipe card shows no icon.' );
        } else if ( preview.icon.name ) {
            customIconWarning = formatText( __wprm( 'This is not a link to an image, so the recipe card shows the %name% icon instead.' ), { name: preview.icon.name } );
        } else {
            customIconWarning = __wprm( 'This is not a link to an image, so the recipe card shows the default icon instead.' );
        }
    }

    return (
        <EditorDialog
            id={ id }
            className="wprm-tip-style"
            title={ props.insert ? __wprm( 'Insert tip' ) : __wprm( 'Change tip style' ) }
            // The tip's text first when inserting one, its style otherwise.
            initialFocus={ ( () => {
                if ( 'label' === props.focus ) {
                    return `#wprm-${ id }-tip-label`;
                }
                return props.insert ? `#wprm-${ id }-text` : '.wprm-tip-style-styles [aria-checked="true"]';
            } )() }
            onClose={ props.onClose }
            onSubmit={ save }
            footer={ <>
                {
                    0 < allCount
                    &&
                    <label className="wprm-tip-style-all">
                        <input type="checkbox" checked={ all } onChange={ ( e ) => setAll( e.target.checked ) } />
                        <span>{ formatText( __wprm( 'Use for all %count% tips in this recipe' ), { count: allCount } ) }</span>
                    </label>
                }
                <span className="wprm-recipe-editor-dialog-grow"></span>
                <button type="button" className="button button-compact" onClick={ props.onClose }>{ __wprm( 'Cancel' ) }</button>
                <button type="submit" className="button button-primary button-compact" disabled={ needsText }>{ props.insert ? __wprm( 'Insert' ) : __wprm( 'Save' ) }</button>
            </> }
        >
            <div
                className="wprm-tip-style-content"
                style={ {
                    '--wprm-admin-tip-preview-accent': previewAccent,
                    '--wprm-admin-tip-preview-text-color': preview.editorTextColor,
                } }
            >
                {
                    props.insert
                    &&
                    <div className="wprm-tip-style-field">
                        <label className="wprm-tip-style-label" htmlFor={ `wprm-${ id }-text` }>{ __wprm( 'Tip text' ) }</label>
                        <input
                            id={ `wprm-${ id }-text` }
                            type="text"
                            value={ tipText }
                            placeholder={ __wprm( 'For example: Rest the dough for 10 minutes.' ) }
                            onChange={ ( e ) => setTipText( e.target.value ) }
                        />
                    </div>
                }
                <div className="wprm-tip-style-field">
                    <span className="wprm-tip-style-label" id={ `wprm-${ id }-style-label` }>{ __wprm( 'Style' ) }</span>
                    <div className="wprm-tip-style-styles" role="radiogroup" aria-labelledby={ `wprm-${ id }-style-label` } onKeyDown={ onRadioKeyDown }>
                        {
                            [ '', ...validTipStyles ].map( ( style, index ) => {
                                const checked = style === tipStyle;
                                const name = style ? styleNames[ style ] : __wprm( 'Default' );

                                return (
                                    <button
                                        key={ style || 'default' }
                                        type="button"
                                        role="radio"
                                        aria-checked={ checked }
                                        // The default's name says which style it is, which its sample shows.
                                        aria-label={ style ? undefined : formatText( __wprm( 'Default (%name%)' ), { name: styleNames[ tipDefaults.style ] } ) }
                                        tabIndex={ tabIndexFor( checked, 0 === index, true ) }
                                        className={ `wprm-tip-style-option${ checked ? ' wprm-tip-style-option-selected' : '' }` }
                                        onClick={ () => setTipStyle( style ) }
                                    >
                                        <StyleSample
                                            style={ style || tipDefaults.style }
                                            textColor={ resolveTip( { tip_style: style, tip_icon: tipIcon, tip_accent: tipAccent, tip_text_color: tipTextColor }, tipDefaults ).editorTextColor }
                                        />
                                        <span className="wprm-tip-style-option-name">{ name }</span>
                                        { checked && <SelectedMark /> }
                                    </button>
                                );
                            } )
                        }
                    </div>
                </div>
                <div className="wprm-tip-style-field">
                    <span className="wprm-tip-style-label" id={ `wprm-${ id }-icon-label` }>{ __wprm( 'Icon' ) }</span>
                    { /* One choice: Default, None and, once the set is open, its icons. The button
                         that opens the set is in the group too, between None and the icons, and
                         names the chosen icon without being a choice itself. */ }
                    <div className="wprm-tip-style-icon-field" role="radiogroup" aria-labelledby={ `wprm-${ id }-icon-label` } onKeyDown={ onRadioKeyDown }>
                        <div className="wprm-tip-style-icon-row">
                            <button
                                type="button"
                                role="radio"
                                aria-checked={ defaultChecked }
                                aria-label={ defaultIconName ? formatText( __wprm( 'Default (%name%)' ), { name: defaultIconName } ) : __wprm( 'Default' ) }
                                tabIndex={ defaultChecked || ! chosenShown ? 0 : -1 }
                                className={ `wprm-tip-style-icon-pill${ defaultChecked ? ' wprm-tip-style-icon-selected' : '' }` }
                                onClick={ () => chooseIcon( '' ) }
                            >
                                { defaultIcon ? <img src={ defaultIcon.url } alt="" width="16" height="16" /> : <NoIconGlyph /> }
                                <span>{ __wprm( 'Default' ) }</span>
                                { defaultChecked && <SelectedMark /> }
                            </button>
                            <button
                                type="button"
                                role="radio"
                                aria-checked={ noneChecked }
                                tabIndex={ noneChecked ? 0 : -1 }
                                className={ `wprm-tip-style-icon-pill${ noneChecked ? ' wprm-tip-style-icon-selected' : '' }` }
                                onClick={ () => chooseIcon( noIconValue ) }
                            >
                                <NoIconGlyph />
                                <span>{ __wprm( 'None' ) }</span>
                                { noneChecked && <SelectedMark /> }
                            </button>
                            <button
                                type="button"
                                className={ `wprm-tip-style-icon-pill wprm-tip-style-icon-choose${ pickedFromSet ? ' wprm-tip-style-icon-selected' : '' }` }
                                aria-expanded={ iconSetOpen }
                                aria-controls={ `wprm-${ id }-icon-set` }
                                aria-label={ pickedFromSet ? formatText( __wprm( '%name%: choose another icon' ), { name: pickedName } ) : undefined }
                                onClick={ ( e ) => {
                                    // On a desktop the search takes the focus; on a phone it would
                                    // raise the keyboard over the set, so the focus stays here.
                                    focusSearch.current = ! iconSetOpen && ! e.currentTarget.closest( '.wprm-recipe-editor-phone' );
                                    setIconSetOpen( ! iconSetOpen );
                                } }
                            >
                                { pickedIcon && <img src={ pickedIcon.url } alt="" width="16" height="16" /> }
                                { usesCustomIcon && <ImageGlyph /> }
                                { ! pickedFromSet && <IconSetGlyph /> }
                                <span>{ pickedName }</span>
                                <ChevronGlyph />
                                { pickedFromSet && <SelectedMark /> }
                            </button>
                        </div>
                        {
                            iconSetOpen
                            &&
                            <div id={ `wprm-${ id }-icon-set` } className="wprm-tip-style-icon-panel">
                                <input
                                    ref={ searchField }
                                    type="search"
                                    className="wprm-tip-style-icon-search"
                                    value={ search }
                                    placeholder={ __wprm( 'Search icons' ) }
                                    aria-label={ __wprm( 'Search icons' ) }
                                    aria-controls={ `wprm-${ id }-icons` }
                                    onChange={ ( e ) => setSearch( e.target.value ) }
                                    onKeyDown={ ( e ) => {
                                        // Enter in the search doesn't save the dialog.
                                        if ( 'Enter' === e.key ) {
                                            e.preventDefault();
                                        }
                                    } }
                                    // The first Escape empties the search, the next one closes the dialog. In
                                    // the capture phase: the dialog takes Escape on its own element first.
                                    onKeyDownCapture={ ( e ) => {
                                        if ( 'Escape' === e.key && search ) {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            setSearch( '' );
                                        }
                                    } }
                                />
                                <div className="wprm-tip-style-icons" ref={ iconBox }>
                                    <IconSet
                                        id={ `wprm-${ id }-icons` }
                                        icons={ shownIcons }
                                        chosen={ usesCustomIcon ? null : tileIcon }
                                        onChoose={ chooseIcon }
                                    />
                                    <p className="wprm-tip-style-icons-empty" role="status">
                                        { query && ! shownIcons.length ? formatText( __wprm( 'No icons match "%search%".' ), { search: search.trim() } ) : '' }
                                    </p>
                                </div>
                                {
                                    showUrl
                                    ? <div className="wprm-tip-style-url">
                                        <label className="wprm-tip-style-label" htmlFor={ `wprm-${ id }-url` }>{ __wprm( 'Image URL' ) }</label>
                                        <input
                                            ref={ urlField }
                                            id={ `wprm-${ id }-url` }
                                            type="text"
                                            inputMode="url"
                                            value={ customIcon }
                                            placeholder="https://"
                                            aria-describedby={ customIconWarning ? `wprm-${ id }-url-warning` : undefined }
                                            onChange={ ( e ) => setCustomIcon( e.target.value ) }
                                        />
                                        {
                                            customIconWarning
                                            &&
                                            <p id={ `wprm-${ id }-url-warning` } className="wprm-tip-style-url-warning">{ customIconWarning }</p>
                                        }
                                    </div>
                                    : <button
                                        type="button"
                                        className="button-link wprm-tip-style-url-link"
                                        onClick={ () => {
                                            focusUrl.current = true;
                                            setShowUrl( true );
                                        } }
                                    >{ __wprm( 'Use an image URL' ) }</button>
                                }
                            </div>
                        }
                    </div>
                </div>
                <div className="wprm-tip-style-colors">
                    <TipColor
                        id={ `wprm-${ id }-accent` }
                        label={ __wprm( 'Accent color' ) }
                        value={ tipAccent }
                        defaultValue={ defaultLook.accent }
                        resetLabel={ __wprm( 'Use default accent color' ) }
                        onChange={ setTipAccent }
                    />
                    {
                        // On a Solid tip, text without a color of its own takes the one that
                        // reads on the accent, not the default text color.
                        'solid' === preview.style
                        ? <TipColor
                            id={ `wprm-${ id }-text-color` }
                            label={ __wprm( 'Text color' ) }
                            value={ tipTextColor }
                            defaultValue={ preview.contrastColor }
                            defaultName={ __wprm( 'Automatic' ) }
                            resetText={ __wprm( 'Use automatic' ) }
                            resetLabel={ __wprm( 'Use automatic text color' ) }
                            onChange={ setTipTextColor }
                        />
                        : <TipColor
                            id={ `wprm-${ id }-text-color` }
                            label={ __wprm( 'Text color' ) }
                            value={ tipTextColor }
                            defaultValue={ defaultLook.textColor }
                            resetLabel={ __wprm( 'Use default text color' ) }
                            onChange={ setTipTextColor }
                        />
                    }
                </div>
                <div className="wprm-tip-style-field">
                    <label className="wprm-tip-style-label" htmlFor={ `wprm-${ id }-tip-label` }>
                        { __wprm( 'Label' ) } <span className="wprm-tip-style-optional">{ __wprm( '(optional)' ) }</span>
                    </label>
                    <input
                        id={ `wprm-${ id }-tip-label` }
                        type="text"
                        value={ tipLabel }
                        onChange={ ( e ) => setTipLabel( e.target.value ) }
                    />
                    <div className="wprm-tip-style-tip-label-suggestions" role="group" aria-label={ __wprm( 'Suggested labels' ) }>
                        {
                            getLabelSuggestions().map( ( suggestion ) => (
                                <button
                                    key={ suggestion }
                                    type="button"
                                    className="wprm-tip-style-tip-label-suggestion"
                                    aria-pressed={ suggestion === previewLabel }
                                    onClick={ () => setTipLabel( suggestion ) }
                                >{ suggestion }</button>
                            ) )
                        }
                    </div>
                </div>
                <section className="wprm-tip-style-preview" aria-labelledby={ `wprm-${ id }-preview` }>
                    <h3 id={ `wprm-${ id }-preview` } className="wprm-tip-style-label">{ __wprm( 'Preview' ) }</h3>
                    <div className={ `wprm-tip-style-preview-tip wprm-tip-style-preview-tip-${ preview.style }${ previewLabel ? ' wprm-tip-style-preview-tip-has-label' : '' }` }>
                        {
                            previewIconUrl
                            &&
                            <span className={ `wprm-tip-style-preview-icon-box${ preview.icon.keepColors ? ' wprm-tip-style-preview-icon-keep-colors' : '' }` }>
                                {
                                    previewIconData
                                    ? <SVG
                                        key={ `${ previewIconUrl }|${ preview.iconColor }` }
                                        src={ previewIconData.url }
                                        className="wprm-tip-style-preview-icon"
                                        preProcessor={ colorTipIcon( preview.icon, preview.iconColor ) }
                                    />
                                    : <img
                                        src={ previewIconUrl }
                                        alt=""
                                        className="wprm-tip-style-preview-icon"
                                    />
                                }
                            </span>
                        }
                        { previewLabel && <div className="wprm-tip-style-preview-label">{ previewLabel }</div> }
                        <div className="wprm-tip-style-preview-text">{ previewText }</div>
                    </div>
                </section>
            </div>
        </EditorDialog>
    );
};

/**
 * The recipe editor around an element: where a dialog over the editor goes.
 *
 * @param {HTMLElement} element Element inside the editor.
 * @return {HTMLElement|null} `.wprm-recipe-editor`, or null outside of it.
 */
export const getEditorFor = ( element ) => ( element && element.closest ? element.closest( '.wprm-recipe-editor' ) : null );

/**
 * The tip's dialog, rendered into the recipe editor through a portal.
 *
 * @param {Object}      props        Props of TipStyle.
 * @param {HTMLElement} props.editor The `.wprm-recipe-editor` to render it in.
 * @return {Object|null} Portal, or nothing without an editor.
 */
export const TipStyleDialog = ( props ) => {
    if ( ! props.editor ) {
        return null;
    }

    const { editor, ...dialogProps } = props;
    return ReactDOM.createPortal( <TipStyle { ...dialogProps } />, editor );
};

/**
 * Open the tip's dialog from a function component inside the recipe editor.
 *
 * @return {Array} [ open( options, from ), dialog ]: `open` takes TipStyle's props and the
 *                 element that opens it (the focused one by default); render `dialog`.
 */
export const useTipStyleDialog = () => {
    const [ dialog, setDialog ] = useState( null );

    const open = useCallback( ( options, from ) => {
        // Without an element, from the focused one: "/tip" runs with focus in its editor.
        const editor = getEditorFor( from || document.activeElement );

        if ( editor ) {
            setDialog( { ...options, editor } );
        }
    }, [] );

    return [
        open,
        dialog ? <TipStyleDialog { ...dialog } onClose={ () => setDialog( null ) } /> : null,
    ];
};

export default TipStyle;
