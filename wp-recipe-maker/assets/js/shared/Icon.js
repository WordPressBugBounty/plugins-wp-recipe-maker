import React, { createContext, useContext } from 'react';

import '../../css/admin/shared/icon.scss';
import { offerToLearnMore } from './LearnMore';
import Tooltip from './Tooltip';
import { __wprm } from './Translations';

import IconAdjustable from '../../icons/admin/adjustable.svg';
import IconBold from '../../icons/admin/bold.svg';
import IconClock from '../../icons/admin/clock.svg';
import IconClose from '../../icons/admin/close.svg';
import IconCode from '../../icons/admin/code.svg';
import IconCheckboxAlternate from '../../icons/admin/checkbox-alternate.svg';
import IconCheckboxChecked from '../../icons/admin/checkbox-checked.svg';
import IconCheckboxEmpty from '../../icons/admin/checkbox-empty.svg';
import IconCheckmark from '../../icons/admin/checkmark.svg';
import IconDuplicate from '../../icons/admin/duplicate.svg';
import IconDrag from '../../icons/admin/drag.svg';
import IconSplit from '../../icons/admin/split.svg';
import IconEaflLink from '../../icons/admin/eafl-link.svg';
import IconEaflUnlink from '../../icons/admin/eafl-unlink.svg';
import IconEye from '../../icons/admin/eye.svg';
import IconHeading1 from '../../icons/admin/heading-1.svg';
import IconHeading2 from '../../icons/admin/heading-2.svg';
import IconHeading3 from '../../icons/admin/heading-3.svg';
import IconHeading4 from '../../icons/admin/heading-4.svg';
import IconHeading5 from '../../icons/admin/heading-5.svg';
import IconHeading6 from '../../icons/admin/heading-6.svg';
import IconInfo from '../../icons/admin/info.svg';
import IconItalic from '../../icons/admin/italic.svg';
import IconLink from '../../icons/admin/link.svg';
import IconListBulleted from '../../icons/admin/list-bulleted.svg';
import IconListNumbered from '../../icons/admin/list-numbered.svg';
import IconLock from '../../icons/admin/lock.svg';
import IconMerge from '../../icons/admin/merge.svg';
import IconMovie from '../../icons/admin/movie.svg';
import IconPencil from '../../icons/admin/pencil.svg';
import IconPhoto from '../../icons/admin/photo.svg';
import IconPinterest from '../../icons/admin/pinterest.svg';
import IconPanSize from '../../icons/admin/pan-size.svg';
import IconPlus from '../../icons/admin/plus.svg';
import IconPlusText from '../../icons/admin/plus-text.svg';
import IconPrint from '../../icons/admin/print.svg';
import IconQuestionBox from '../../icons/admin/question-box.svg';
import IconQuestion from '../../icons/admin/question.svg';
import IconReload from '../../icons/admin/reload.svg';
import IconRestore from '../../icons/admin/restore.svg';
import IconSearch from '../../icons/admin/search.svg';
import IconSparks from '../../icons/admin/sparks.svg';
import IconStarEmpty from '../../icons/admin/star-empty.svg';
import IconStarFull from '../../icons/admin/star-full.svg';
import IconSubscript from '../../icons/admin/subscript.svg';
import IconSuperscript from '../../icons/admin/superscript.svg';
import IconStyle from '../../icons/admin/style.svg';
import IconTemperature from '../../icons/admin/temperature.svg';
import IconTrash from '../../icons/admin/trash.svg';
import IconUnderline from '../../icons/admin/underline.svg';
import IconUnlink from '../../icons/admin/unlink.svg';
import IconVideoplayer from '../../icons/admin/videoplayer.svg';
import IconWarning from '../../icons/admin/warning.svg';
 
const icons = {
    adjustable: IconAdjustable,
    bold: IconBold,
    clock: IconClock,
    close: IconClose,
    code: IconCode,
    'checkbox-alternate': IconCheckboxAlternate,
    'checkbox-checked': IconCheckboxChecked,
    'checkbox-empty': IconCheckboxEmpty,
    checkmark: IconCheckmark,
    duplicate: IconDuplicate,
    drag: IconDrag,
    split: IconSplit,
    'eafl-link': IconEaflLink,
    'eafl-unlink': IconEaflUnlink,
    eye: IconEye,
    'heading-1': IconHeading1,
    'heading-2': IconHeading2,
    'heading-3': IconHeading3,
    'heading-4': IconHeading4,
    'heading-5': IconHeading5,
    'heading-6': IconHeading6,
    info: IconInfo,
    italic: IconItalic,
    link: IconLink,
    'list-bulleted': IconListBulleted,
    'list-numbered': IconListNumbered,
    lock: IconLock,
    merge: IconMerge,
    movie: IconMovie,
    pencil: IconPencil,
    photo: IconPhoto,
    pinterest: IconPinterest,
    'pan-size': IconPanSize,
    plus: IconPlus,
    'plus-text': IconPlusText,
    print: IconPrint,
    'question-box': IconQuestionBox,
    question: IconQuestion,
    reload: IconReload,
    restore: IconRestore,
    search: IconSearch,
    sparks: IconSparks,
    'star-empty': IconStarEmpty,
    'star-full': IconStarFull,
    style: IconStyle,
    subscript: IconSubscript,
    superscript: IconSuperscript,
    temperature: IconTemperature,
    trash: IconTrash,
    underline: IconUnderline,
    unlink: IconUnlink,
    videoplayer: IconVideoplayer,
    warning: IconWarning,
};

// The icons are bundled as inline data URIs (webpack's asset/inline), so their markup is known
// when the icon first renders. Rendering it straight away, instead of through react-inlinesvg,
// which fills the SVG in over a few renders after mounting, keeps an icon from showing up empty
// for a frame: a toolbar that appears would otherwise flicker as its buttons grow to their size.
const markup = {};
const getMarkup = ( type, color ) => {
    const key = `${ type }|${ color || '' }`;

    if ( ! markup.hasOwnProperty( key ) ) {
        const dataUri = /^data:image\/svg[^,]*?(;base64)?,(.*)/.exec( icons[ type ] );
        let svg = '';

        if ( dataUri ) {
            svg = dataUri[1] ? window.atob( dataUri[2] ) : decodeURIComponent( dataUri[2] );
        }

        if ( color ) {
            svg = svg.replaceAll( '#111111', color );
        }

        markup[ key ] = svg;
    }

    return markup[ key ];
};

// Tooltips may hold markup, an accessible name is plain text. DOMParser's document is inert,
// so nothing in the text loads or runs.
const stripTags = ( text ) => {
    if ( ! text || 'string' !== typeof text ) {
        return '';
    }
    const doc = new DOMParser().parseFromString( text.replace( /<br\s*\/?>/gi, ' ' ), 'text/html' );
    return ( doc.body.textContent || '' ).replace( /\s+/g, ' ' ).trim();
};

// A span in a line of text ignored its vertical margins, a button doesn't: an icon button that
// lays out inline drops them, so rows keep their height. In a flex row both took the margins.
const markInline = ( node ) => {
    if ( node ) {
        node.classList.toggle( 'wprm-admin-icon-button-inline', 'inline' === window.getComputedStyle( node ).display );
    }
};

/**
 * Other drawings for some icons within part of the page: { type: { render: () => element,
 * className } }. The Manage page draws the pencil of its tables' cells with its own edit icon this
 * way (admin-manage/table/IconStyle.js), so the cells of every table, also those of the Premium
 * plugin, match its other controls. What the icon does, its label and tooltip stay the same.
 *
 * Each plugin compiles this file into its own scripts, while React is shared: one context for
 * both, kept on the window, so the Premium plugin's cells see what the Free plugin's table says.
 */
export const IconOverrides = ( () => {
    if ( 'undefined' === typeof window ) {
        return createContext( null );
    }
    if ( ! window.WPRMAdminIconOverrides ) {
        window.WPRMAdminIconOverrides = createContext( null );
    }
    return window.WPRMAdminIconOverrides;
} )();

const Icon = (props) => {
    const overrides = useContext( IconOverrides );
    let icon = icons.hasOwnProperty(props.type) ? icons[props.type] : false;

    if ( !icon ) {
        return null;
    }

    const override = overrides && overrides.hasOwnProperty( props.type ) ? overrides[ props.type ] : null;
    let tooltip = props.title;
    let className = props.className ? `wprm-admin-icon ${props.className}` : 'wprm-admin-icon';
    if ( override && override.className ) {
        className += ` ${ override.className }`;
    }

    const hidden = props.hasOwnProperty( 'hidden' ) ? props.hidden : false;
    let iconDisabled = false;

    if ( hidden ) {
        tooltip = '';
        className += ' wprm-admin-icon-hidden';
    }

    // Check if there are requirements.
    if ( ! hidden && props.required ) {
        if ( ! wprm_admin.addons.hasOwnProperty( props.required ) || true !== wprm_admin.addons[ props.required ] ) {
            iconDisabled = true;

            let requiredTooltip;
            if ( 'premium' !== props.required ) {
                const capitalized = props.required[0].toUpperCase() + props.required.substring(1);
                requiredTooltip = `WP Recipe Maker ${capitalized} Bundle Only`;
            } else {
                requiredTooltip = 'WP Recipe Maker Premium Only';
            }

            tooltip = tooltip ? `${ tooltip }<br/>${ requiredTooltip }` : requiredTooltip;
            className += ' wprm-admin-icon-required';
        }
    }

    // Optional custom color.
    let customColor = false;
    if ( props.hasOwnProperty( 'color' ) && '#111111' !== props.color && /^(#[0-9a-f]{3,8}|currentColor)$/i.test( props.color ) ) {
        customColor = props.color;
    }

    // Focusable help icons show their tooltip on keyboard focus and tap, not only on hover.
    const focusableProps = props.focusable && tooltip ? {
        tabIndex: 0,
        role: 'img',
        'aria-label': props.focusableLabel || __wprm( 'Help' ),
    } : {};

    // The icon's markup, or the drawing that replaces it here.
    const drawing = override ? { children: override.render() } : { dangerouslySetInnerHTML: { __html: getMarkup( props.type, customColor ) } };

    const onClick = hidden ? false : iconDisabled ? () => offerToLearnMore() : props.onClick;

    // An icon that does something is a real button, so keyboards reach it and screen readers name it.
    // Its name is the label, which should say what it acts on ("Change Product: flour"), or else the tooltip.
    if ( 'function' === typeof onClick ) {
        let label = props.label || stripTags( props.title ) || props.type;
        if ( iconDisabled ) {
            label = `${ label } (${ stripTags( tooltip.split( '<br/>' ).pop() ) })`;
        }

        return (
            <Tooltip content={ tooltip }>
                <button
                    type="button"
                    // A new function each render, so the mark is set again after React rewrites the class.
                    ref={ ( node ) => markInline( node ) }
                    className={ `${ className } wprm-admin-icon-button` }
                    aria-label={ label }
                    aria-pressed={ props.hasOwnProperty( 'pressed' ) ? !! props.pressed : undefined }
                    onClick={ onClick }
                    { ...drawing }
                />
            </Tooltip>
        );
    }

    return (
        <Tooltip content={ tooltip }>
            <span
                className={ className }
                { ...focusableProps }
                { ...drawing }
            />
        </Tooltip>
    );
}
export default Icon;
