import React, { Component, Fragment } from 'react';
import { Draggable } from 'react-beautiful-dnd';
import { isKeyHotkey } from 'is-hotkey';
import SVG from 'react-inlinesvg';
const { hooks } = WPRecipeMakerAdmin['wp-recipe-maker/dist/shared'];

const isTabHotkey = isKeyHotkey('tab');

import Icon from 'Shared/Icon';
import Tooltip from 'Shared/Tooltip';
import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';

import { getTypedGroupName, hasStepExtras } from '../recipe/writing/steps';
import { colorTipIcon, getTipDefaults, getTipLabel, resolveTip } from '../recipe/tips';

import FieldInstructionMedia from './FieldInstructionMedia';
import FieldInstructionUses from './FieldInstructionUses';

import FieldRichText from './FieldRichText';
import FieldText from './FieldText';
import { YouTubeHint } from '../recipe/YouTubeSetup';
import FieldTextarea from './FieldTextarea';
import FieldVideoTime from './FieldVideoTime';
import Media from '../general/Media';
import RowMenu from '../general/RowMenu';
import { TipStyleDialog, getEditorFor } from '../recipe/tip-style';
import { focusTrigger } from '../recipe/shell/layers';

const stripTags = ( html ) => `${ html || '' }`.replace( /<[^>]*>/g, '' ).trim();

/**
 * The props of the tip's dialog for a tip row: its icon, colors, look and label.
 *
 * @param {Object} props Props of the tip.
 * @param {string} focus 'label' to open the dialog with the focus in its Label field.
 * @return {Object} Props of TipStyle (recipe/tip-style).
 */
const tipStyleOptions = ( props, focus ) => ( {
    tip_icon: props.tip_icon || '',
    tip_style: props.tip_style || '',
    tip_accent: props.tip_accent || '',
    tip_text_color: props.tip_text_color || '',
    tip_label: props.tip_label || '',
    tip_text: props.text || '',
    focus,
    // What "Default" stands for: the site's default recipe template.
    tip_defaults: getTipDefaults( props.recipeType ),
    // For "Use for all 3 tips in this recipe".
    tip_count: props.onChangeAllTipsStyle && props.instructions ? props.instructions.filter( ( row ) => 'tip' === row.type ).length : 0,
    onSave: ( tipStyle ) => {
        if ( tipStyle.all && props.onChangeAllTipsStyle ) {
            // The look goes to every tip; the label stays this tip's own.
            props.onChangeAllTipsStyle( tipStyle, { uid: props.uid, tip_label: tipStyle.tip_label } );
        } else if ( props.onChangeTipStyle ) {
            props.onChangeTipStyle( tipStyle.tip_icon, tipStyle.tip_accent, tipStyle.tip_style, tipStyle.tip_text_color, tipStyle.tip_label );
        } else {
            props.onChangeTipIcon( tipStyle.tip_icon );
            props.onChangeTipAccent( tipStyle.tip_accent );
            if ( props.onChangeTipTextColor ) {
                props.onChangeTipTextColor( tipStyle.tip_text_color );
            }
            if ( props.onChangeTipLabel ) {
                props.onChangeTipLabel( tipStyle.tip_label );
            }
        }
    },
} );

/**
 * The row's "⋯" menu (plan section 14), when the list passes the actions.
 */
const rowMenu = ( props, kind ) => {
    if ( ! props.onMove ) {
        return null;
    }

    const items = [
        { id: 'up', label: __wprm( 'Move up' ), disabled: 0 === props.index, onSelect: () => props.onMove( -1 ) },
        { id: 'down', label: __wprm( 'Move down' ), disabled: !! props.isLast, onSelect: () => props.onMove( 1 ) },
    ];

    if ( 'group' !== kind && props.groups && props.groups.length ) {
        items.push( {
            id: 'groups',
            heading: __wprm( 'Move to group' ),
            items: props.groups
                .filter( ( group ) => group.uid !== props.groupUid )
                .map( ( group ) => ( {
                    id: `group-${ group.uid }`,
                    label: stripTags( group.name ) || __wprm( 'Untitled group' ),
                    onSelect: () => props.onMoveToGroup( group.uid ),
                } ) ),
        } );
    }

    items.push(
        { id: 'above', label: __wprm( 'Insert step above' ), keepFocus: false, onSelect: props.onInsertAbove },
        { id: 'below', label: __wprm( 'Insert step below' ), keepFocus: false, onSelect: props.onAdd },
    );
    if ( 'instruction' === kind && props.canName && ! props.showName ) {
        items.push( { id: 'name', label: __wprm( 'Add step name' ), keepFocus: false, onSelect: props.onNameStep } );
    }
    // Inside the recipe editor, which passes openSecondaryModal. Focus goes back to "⋯" first,
    // so the dialog gives it back there.
    if ( 'tip' === kind && props.openSecondaryModal ) {
        items.unshift( { id: 'style', label: __wprm( 'Change tip style…' ), onSelect: () => props.onOpenTipStyle() } );
    }
    if ( 'instruction' === kind && props.onAddTipBelow ) {
        items.push( { id: 'tip', label: __wprm( 'Add tip below' ), keepFocus: false, onSelect: props.onAddTipBelow } );
    }
    if ( 'tip' !== kind && props.onConvert ) {
        items.push( { id: 'convert', label: 'group' === kind ? __wprm( 'Convert to step' ) : __wprm( 'Convert to group' ), keepFocus: false, onSelect: props.onConvert } );
    }
    items.push( { id: 'delete', label: __wprm( 'Delete' ), keepFocus: false, onSelect: props.onDelete } );

    const labels = {
        group: __wprm( 'Group actions' ),
        tip: __wprm( 'Tip actions' ),
        instruction: __wprm( 'Step actions' ),
    };

    return <RowMenu label={ labels[ kind ] } items={ items } />;
};

const handle = ( provided, stepNumber ) => (
    <div
        className="wprm-admin-modal-field-instruction-handle"
        {...provided.dragHandleProps}
        tabIndex="-1"
    >
        { stepNumber && <span className="wprm-admin-modal-field-instruction-number" aria-hidden="true">{ stepNumber }</span> }
        <Icon type="drag" />
    </div>
);

const group = (props, provided, snapshot) => (
    <div
        className="wprm-admin-modal-field-instruction-group"
        ref={provided.innerRef}
        {...provided.draggableProps}
        data-wprm-dragging={ snapshot.isDragging || undefined }
    >
        <div className="wprm-admin-modal-field-instruction-main-container">
            { handle(provided) }
            <div className="wprm-admin-modal-field-instruction-group-name-container">
                <FieldRichText
                    singleLine
                    toolbar="no-styling"
                    value={ props.name }
                    placeholder={ __wprm( 'Instruction Group Header' ) }
                    aria-label={ __wprm( 'Instruction group name' ) }
                    onChange={(value, changeOptions = {}) => props.onChangeName(value, changeOptions)}
                    onKeyDown={(event) => {
                        if ( isTabHotkey(event) ) {
                            props.onTab(event);
                        }
                    }}
                />
            </div>
        </div>
        <div className="wprm-admin-modal-field-instruction-after-container">
            <div className="wprm-admin-modal-field-instruction-after-container-icons">
                { rowMenu( props, 'group' ) }
            </div>
        </div>
    </div>
);

/**
 * "+ Ingredient" and "+ Equipment" of a step, next to its photo tile. On a screen with a
 * pointer they show only on the step that is pointed at or has focus; they always keep their
 * room, so rows don't move (instructions.scss). Each opens its picker on the line under the step's text at once.
 *
 * @param {Object} props Props of the step, with the picker state of FieldInstruction.
 */
const pickerButtons = ( props ) => {
    const kinds = [];
    if ( props.showIngredients ) {
        kinds.push( { id: 'ingredients', label: __wprm( 'Ingredient' ) } );
    }
    if ( props.showEquipment ) {
        kinds.push( { id: 'equipment', label: __wprm( 'Equipment' ) } );
    }
    if ( ! kinds.length ) {
        return null;
    }

    return (
        <span className="wprm-admin-modal-field-instruction-use-buttons">
            {
                kinds.map( ( kind ) => (
                    <button
                        key={ kind.id }
                        type="button"
                        ref={ ( button ) => props.pickerButtonRef( kind.id, button ) }
                        className="wprm-admin-modal-field-instruction-uses-add"
                        aria-expanded={ kind.id === props.picking }
                        onMouseDown={ ( event ) => {
                            // While its picker is open the press closes it, instead of the
                            // field losing focus first and the press opening it again.
                            if ( kind.id === props.picking ) {
                                event.preventDefault();
                            }
                        } }
                        onClick={ () => kind.id === props.picking ? props.onClosePicker( true ) : props.onPick( kind.id ) }
                    >+ { kind.label }</button>
                ) )
            }
        </span>
    );
};

/**
 * The room a step's "+ Ingredient", "+ Equipment" and photo tile take, kept empty in a tip's
 * row so the tip ends where the step text does. It holds the same labels, so it is as wide
 * as the buttons in every language (instructions.scss hides it).
 *
 * @param {Object} props Props of the tip.
 */
const tipSpacer = ( props ) => {
    const labels = [];
    if ( props.showIngredients ) {
        labels.push( __wprm( 'Ingredient' ) );
    }
    if ( props.showEquipment ) {
        labels.push( __wprm( 'Equipment' ) );
    }

    return [
        0 < labels.length
        &&
        <span key="buttons" className="wprm-admin-modal-field-instruction-use-buttons wprm-admin-modal-field-instruction-tip-spacer" aria-hidden="true">
            { labels.map( ( label ) => <span key={ label } className="wprm-admin-modal-field-instruction-uses-add">+ { label }</span> ) }
        </span>,
        'media' === props.editMode
        &&
        <span key="media" className="wprm-admin-modal-field-instruction-tip-spacer wprm-admin-modal-field-instruction-tip-spacer-media" aria-hidden="true"></span>,
    ];
};

const instruction = (props, provided) => {
    const isTip = 'tip' === props.type;
    // The tip as the recipe card will show it, with the default template's settings for
    // what it leaves at their default.
    const tipLook = isTip ? resolveTip( props, getTipDefaults( props.recipeType ) ) : false;
    const tipAccent = tipLook ? tipLook.accent : '';
    const tipIconUrl = tipLook && tipLook.icon ? tipLook.icon.url : '';
    const tipIconSvg = !! ( tipLook && tipLook.icon && tipLook.icon.svg );
    const tipIconColor = tipLook ? tipLook.iconColor : '';
    // A label above the tip's text, as on the recipe card. Pressed, it opens the tip's dialog
    // in its Label field.
    const tipLabel = isTip ? getTipLabel( props.tip_label ) : '';
    const tipLabelId = `wprm-instruction-tip-label-${ props.uid }`;
    // A step that only says "For the sauce:" offers to become a group (plan 10.3).
    const groupOffer = ! isTip
        && ! props.splitOffer
        && !! props.onMakeGroup
        && props.text !== props.keptAsStep
        && ! hasStepExtras( props )
        && false !== getTypedGroupName( props.text );
    const draggableProps = provided.draggableProps ? provided.draggableProps : {};
    const draggableStyle = draggableProps.style ? draggableProps.style : {};
    const instructionStyle = isTip ? { ...draggableStyle, '--wprm-admin-tip-accent': tipLook.accent, '--wprm-admin-tip-text-color': tipLook.editorTextColor, '--wprm-admin-tip-contrast': tipLook.contrastColor } : draggableStyle;
    let video = {
        type: 'none',
        embed: '',
        id: '',
        thumb: '',
        start: '',
        end: '',
        name: '',
    };

    if ( props.video ) {
        video = {
            ...video,
            ...props.video,
        };

        // For backwards compatibility.
        if ( 'none' === video.type && ( video.start || video.end ) ) {
            video.type = 'part';
        }
    }

    return (
        <div
            className={ `wprm-admin-modal-field-instruction${ isTip ? ` wprm-admin-modal-field-instruction-tip wprm-admin-modal-field-instruction-tip-style-${ tipLook.style }${ tipLabel ? ' wprm-admin-modal-field-instruction-tip-has-label' : '' }` : '' }` }
            ref={provided.innerRef}
            {...draggableProps}
            style={ instructionStyle }
            data-wprm-dragging={ props.isDragging || undefined }
        >
            <div className="wprm-admin-modal-field-instruction-main-container">
                { handle( provided, isTip ? undefined : props.stepNumber ) }
                { ! isTip && <span className="screen-reader-text" id={ `wprm-instruction-number-${ props.uid }` }>{ formatText( __wprm( 'Step %number%' ), { number: props.stepNumber } ) }</span> }
                <div className="wprm-admin-modal-field-instruction-text-container">
                    <div className="wprm-admin-modal-field-instruction-text-name-container">
                        <div className={ `wprm-admin-modal-field-instruction-text-editor-container${ isTip && tipIconUrl ? ' wprm-admin-modal-field-instruction-text-editor-container-tip-icon' : '' }${ isTip && tipLook.icon && tipLook.icon.keepColors ? ' wprm-admin-modal-field-instruction-text-editor-container-tip-icon-keep-colors' : '' }` }>
                            {
                                isTip && tipIconUrl
                                &&
                                ( () => {
                                    const tipIcon = tipIconSvg
                                        ? <SVG
                                            // The preprocessor only runs for a new key.
                                            key={ `${ tipIconUrl }|${ tipIconColor }` }
                                            src={ tipIconUrl }
                                            preProcessor={ colorTipIcon( tipLook.icon, tipIconColor ) }
                                        />
                                        : <img src={ tipIconUrl } alt="" />;

                                    if ( ! props.openSecondaryModal ) {
                                        return <span className="wprm-admin-modal-field-instruction-tip-input-icon" aria-hidden="true">{ tipIcon }</span>;
                                    }

                                    // A shortcut to the tip's style dialog, also in the row's menu. Out
                                    // of the tab order, so Tab keeps moving between the rows' text.
                                    return (
                                        <Tooltip content={ __wprm( 'Change tip style…' ) }>
                                            <button
                                                type="button"
                                                className="wprm-admin-modal-field-instruction-tip-input-icon wprm-admin-modal-field-instruction-tip-style-button"
                                                aria-label={ __wprm( 'Change tip style…' ) }
                                                tabIndex={ -1 }
                                                onClick={ ( e ) => {
                                                    focusTrigger( e );
                                                    props.onOpenTipStyle( e.currentTarget );
                                                } }
                                            >{ tipIcon }</button>
                                        </Tooltip>
                                    );
                                } )()
                            }
                            {
                                tipLabel
                                &&
                                (
                                    props.openSecondaryModal
                                    ? <Tooltip content={ __wprm( 'Change label…' ) }>
                                        <button
                                            type="button"
                                            id={ tipLabelId }
                                            className="wprm-admin-modal-field-instruction-tip-label"
                                            // Out of the tab order, like the icon: the text field
                                            // names the label as its description.
                                            tabIndex={ -1 }
                                            onClick={ ( e ) => {
                                                focusTrigger( e );
                                                props.onOpenTipStyle( e.currentTarget, 'label' );
                                            } }
                                        >{ tipLabel }</button>
                                    </Tooltip>
                                    : <span id={ tipLabelId } className="wprm-admin-modal-field-instruction-tip-label">{ tipLabel }</span>
                                )
                            }
                            <FieldRichText
                                className="wprm-admin-modal-field-instruction-text"
                                aria-label={ isTip ? __wprm( 'Tip text' ) : __wprm( 'Step text' ) }
                                aria-describedby={ isTip ? ( tipLabel ? tipLabelId : undefined ) : `wprm-instruction-number-${ props.uid }` }
                                value={ props.text }
                                placeholder={ isTip ? __wprm( 'Tip to clarify this instruction step.' ) : __wprm( 'Describe this step. Press Enter twice for the next one.' ) }
                                onChange={(value, changeOptions = {}) => props.onChangeText(value, changeOptions)}
                                onKeyDown={(event) => {
                                    if ( isTabHotkey(event) ) {
                                        props.onTab(event);
                                    } else if ( props.splitOffer && ! [ 'Shift', 'Meta', 'Control', 'Alt' ].includes( event.key ) ) {
                                        // Typing on means keeping the paste as it is.
                                        props.onDismissSplit();
                                    }
                                }}
                                editorRef={ props.editorRef }
                                onEnterAtEmptyEnd={ props.onEnterAtEmptyEnd }
                                onBackspaceWhenEmpty={ props.onBackspaceWhenEmpty }
                                onArrowUpAtFirstLine={ props.onArrowUpAtFirstLine }
                                onArrowDownAtLastLine={ props.onArrowDownAtLastLine }
                                onPasteParagraphs={ props.onPasteParagraphs }
                                commandField={ isTip ? 'tip' : 'step' }
                                slashRow={ isTip ? null : {
                                    addTipBelow: props.onAddTipBelow,
                                    addGroup: props.onSlashGroup,
                                    addPhoto: () => Media.selectImage( ( attachment ) => props.onChangeImage( attachment.id, attachment.url ) ),
                                    addVideo: props.allowVideo ? () => Media.selectVideo( ( attachment ) => props.onChangeVideo( {
                                        ...video,
                                        type: 'upload',
                                        id: attachment.attributes.id,
                                        thumb: attachment.attributes.thumb.src,
                                    }, {
                                        historyMode: 'immediate',
                                        historyBoundary: true,
                                    } ) ) : null,
                                } }
                                key={ props.hasOwnProperty( 'externalUpdate' ) ? props.externalUpdate : null }
                            />
                            {
                                // A tray joined to the bottom of the step text, as wide as it.
                                0 < props.splitOffer
                                &&
                                <div className="wprm-recipe-editor-split-offer" role="group" aria-label={ __wprm( 'Pasted paragraphs' ) }>
                                    <span className="wprm-recipe-editor-split-offer-message">{
                                        0 < props.splitGroups
                                        ? __wprm( 'This looks like steps with group headings.' )
                                        : formatText( __wprm( 'This looks like %count% steps.' ), { count: props.splitOffer } )
                                    }</span>
                                    <button
                                        type="button"
                                        className="button button-primary button-small"
                                        onClick={ props.onSplit }
                                    >{
                                        0 < props.splitGroups
                                        ? __wprm( 'Split into steps and groups' )
                                        : formatText( __wprm( 'Split into %count% steps' ), { count: props.splitOffer } )
                                    }</button>
                                    <button
                                        type="button"
                                        className="button-link"
                                        onClick={ props.onDismissSplit }
                                    >{ __wprm( 'Keep as one' ) }</button>
                                </div>
                            }
                            {
                                // Shown while the step has focus. Pressing the buttons keeps the
                                // focus in the step, so the tray stays until the click lands.
                                groupOffer
                                &&
                                <div
                                    className="wprm-recipe-editor-split-offer wprm-recipe-editor-group-offer"
                                    role="group"
                                    aria-label={ __wprm( 'Group heading' ) }
                                    onMouseDown={ ( event ) => event.preventDefault() }
                                >
                                    <span className="wprm-recipe-editor-split-offer-message">{ __wprm( 'A line ending in a colon can start a group.' ) }</span>
                                    <button
                                        type="button"
                                        className="button button-primary button-small"
                                        onClick={ props.onMakeGroup }
                                    >{ __wprm( 'Make it a group' ) }</button>
                                    <button
                                        type="button"
                                        className="button-link"
                                        onClick={ () => props.onKeepAsStep( props.text ) }
                                    >{ __wprm( 'Keep as a step' ) }</button>
                                </div>
                            }
                        </div>
                    </div>
                    {
                        ! isTip
                        &&
                        <FieldInstructionUses { ...props } />
                    }
                    {
                        ! isTip
                        && 'embed' === video.type
                        && 'media' === props.editMode
                        &&
                        <div className="wprm-admin-modal-field-instruction-video-container wprm-admin-modal-field-instruction-video-embed">
                            <FieldTextarea
                                value={ video.embed }
                                aria-label={ __wprm( 'Instruction video URL or embed code' ) }
                                placeholder={ __wprm( 'Instruction video URL or embed code' ) }
                                onChange={ ( embed ) => props.onChangeVideo( { ...video, embed } ) }
                                onBlur={ ( embed ) => props.onChangeVideo( { ...video, embed }, { historyBoundary: true } ) }
                            />
                            <YouTubeHint embed={ video.embed } />
                        </div>
                    }
                    {
                        ! isTip
                        &&
                        props.allowVideo
                        && 'part' === video.type
                        && 'media' === props.editMode
                        &&
                        <div className="wprm-admin-modal-field-instruction-video-container">
                            <FieldVideoTime
                                value={ video.start }
                                onChange={ (start) => {
                                    props.onChangeVideo({
                                        ...video,
                                        start,
                                    });
                                }}
                                onBlur={ (start) => {
                                    props.onChangeVideo({
                                        ...video,
                                        start,
                                    }, {
                                        historyBoundary: true,
                                    });
                                }}
                            />
                            <FieldVideoTime
                                value={ video.end }
                                onChange={ (end) => {
                                    props.onChangeVideo({
                                        ...video,
                                        end,
                                    });
                                }}
                                onBlur={ (end) => {
                                    props.onChangeVideo({
                                        ...video,
                                        end,
                                    }, {
                                        historyBoundary: true,
                                    });
                                }}
                            />
                            {
                                video.start && video.end
                                ?
                                <FieldText
                                    placeholder={ __wprm( 'Name for this video part' ) }
                                    value={ video.name }
                                    onChange={ (name) => {
                                        props.onChangeVideo({
                                            ...video,
                                            name,
                                        });
                                    }}
                                    onBlur={ (name) => {
                                        props.onChangeVideo({
                                            ...video,
                                            name,
                                        }, {
                                            historyBoundary: true,
                                        });
                                    }}
                                />
                                :
                                <Icon
                                    type="movie"
                                    title={ __wprm( 'Add video start and end time (in seconds or minutes:seconds format) if this instruction step is part of the recipe video.' ) }
                                />
                            }
                        </div>
                    }
                </div>
            </div>
            <div className="wprm-admin-modal-field-instruction-after-container">
                { isTip ? tipSpacer( props ) : pickerButtons( props ) }
                {
                    ! isTip
                    && 'media' === props.editMode
                    &&
                    <FieldInstructionMedia
                        { ...props }
                        video={ video }
                    />
                }
                <div className="wprm-admin-modal-field-instruction-after-container-icons">
                    { rowMenu( props, isTip ? 'tip' : 'instruction' ) }
                </div>
            </div>
        </div>
    )
};

export default class FieldInstruction extends Component {
    constructor( props ) {
        super( props );

        // The name field shows for a step that has a name, or once it was asked for in the row menu.
        // Which picker of what the step uses is open: 'ingredients', 'equipment' or null.
        // The editor the tip's style dialog is open in, or null.
        // The field of that dialog to start in: 'label', or null for its own start.
        this.state = { naming: false, picking: null, tipStyleEditor: null, tipStyleFocus: null };

        // The buttons that open the pickers, to give focus back to after Escape.
        this.pickerButtons = {};
        this.focusAfterPicking = null;
        this.pickerButtonRef = ( kind, button ) => { this.pickerButtons[ kind ] = button; };
        this.onPick = ( kind ) => this.setState( { picking: kind } );
        // From the tip's icon, or the focused "⋯" button for its menu.
        this.onOpenTipStyle = ( from, focus = null ) => {
            const editor = getEditorFor( from || document.activeElement );
            if ( editor ) {
                this.tipStyleOpener = from || document.activeElement;
                this.setState( { tipStyleEditor: editor, tipStyleFocus: 'label' === focus ? 'label' : null } );
            }
        };
        this.onCloseTipStyle = () => {
            const editor = this.state.tipStyleEditor;
            this.setState( { tipStyleEditor: null } );

            // The tip's icon opens the dialog, but a tip saved without an icon no longer has
            // that button to give focus back to: focus goes to the tip's "⋯" instead of the page.
            const opener = this.tipStyleOpener;
            this.tipStyleOpener = null;
            window.setTimeout( () => {
                const active = document.activeElement;

                if ( opener && opener.isConnected ) {
                    return;
                }

                const row = editor && editor.isConnected ? editor.querySelector( `[data-rbd-draggable-id="instruction-${ this.props.uid }"]` ) : null;
                const menuButton = row ? row.querySelector( '.wprm-recipe-editor-row-menu-button' ) : null;

                if ( menuButton && ( ! active || active === document.body ) ) {
                    menuButton.focus();
                }
            } );
        };
        this.onClosePicker = ( returnFocus ) => {
            this.focusAfterPicking = returnFocus ? this.state.picking : null;
            this.setState( { picking: null } );
        };
    }

    componentDidUpdate( prevProps, prevState ) {
        if ( prevState.picking && ! this.state.picking && this.focusAfterPicking ) {
            const button = this.pickerButtons[ this.focusAfterPicking ];
            this.focusAfterPicking = null;
            if ( button ) {
                button.focus();
            }
        }
    }

    shouldComponentUpdate( nextProps, nextState ) {
        // Check simpler props first.
        if (
            this.state.naming !== nextState.naming
            || this.state.picking !== nextState.picking
            || this.state.tipStyleEditor !== nextState.tipStyleEditor
            || this.props.stepNumber !== nextProps.stepNumber
            || this.props.showIngredients !== nextProps.showIngredients
            || this.props.showEquipment !== nextProps.showEquipment
            || this.props.canName !== nextProps.canName
            || this.props.suggestKey !== nextProps.suggestKey
            // What the step's chips are called, only for a step that has some.
            || ( ( nextProps.ingredients || [] ).length && this.props.ingredientLabelsKey !== nextProps.ingredientLabelsKey )
            || ( ( nextProps.equipment || [] ).length && this.props.equipmentLabelsKey !== nextProps.equipmentLabelsKey )
            || this.props.uid !== nextProps.uid
            || this.props.index !== nextProps.index
            || this.props.type !== nextProps.type
            || this.props.recipeType !== nextProps.recipeType
            || this.props.editMode !== nextProps.editMode
            || this.props.allowVideo !== nextProps.allowVideo
            || this.props.splitOffer !== nextProps.splitOffer
            || this.props.splitGroups !== nextProps.splitGroups
            || this.props.keptAsStep !== nextProps.keptAsStep
            || this.props.editorRef !== nextProps.editorRef
            || this.props.isLast !== nextProps.isLast
            || this.props.groupUid !== nextProps.groupUid
            || ( this.props.groups !== nextProps.groups && JSON.stringify( this.props.groups ) !== JSON.stringify( nextProps.groups ) )
        ) {
            return true;
        }

        // Check text content specifically.
        if ( this.props.name !== nextProps.name || this.props.text !== nextProps.text || this.props.tip_icon !== nextProps.tip_icon || this.props.tip_style !== nextProps.tip_style || this.props.tip_accent !== nextProps.tip_accent || this.props.tip_text_color !== nextProps.tip_text_color || this.props.tip_label !== nextProps.tip_label ) {
            return true;
        }

        if (
            ( this.props.video !== nextProps.video && JSON.stringify( this.props.video ) !== JSON.stringify( nextProps.video ) )
            || ( this.props.ingredients !== nextProps.ingredients && JSON.stringify( this.props.ingredients ) !== JSON.stringify( nextProps.ingredients ) )
            || ( this.props.equipment !== nextProps.equipment && JSON.stringify( this.props.equipment ) !== JSON.stringify( nextProps.equipment ) )
        ) {
            return true;
        }

        // What other steps say is left out on purpose: with hundreds of steps, comparing
        // them for every step is what made typing slow. When a picker is open on this step,
        // keep its options and "already in a step" marks live.
        return this.props.allIngredients !== nextProps.allIngredients
            || ( 'equipment' === nextState.picking && this.props.allEquipment !== nextProps.allEquipment )
            || ( 'ingredients' === nextState.picking && this.props.usedIngredients !== nextProps.usedIngredients )
            || this.props.image !== nextProps.image
            || this.props.image_url !== nextProps.image_url
            || this.props.instructions.length !== nextProps.instructions.length
            || hooks.applyFilters( 'modalRecipeInstructionShouldUpdate', false, this.props, nextProps );
    }

    render() {
        return (
            <Fragment>
                <Draggable
                    draggableId={ `instruction-${this.props.uid}` }
                    index={ this.props.index }
                >
                    {(provided, snapshot) => {
                        if ( 'group' === this.props.type ) {
                            return group(this.props, provided, snapshot);
                        } else {
                            const hasName = !! `${ this.props.name || '' }`.replace( /<[^>]*>/g, '' ).trim();

                            return instruction( {
                                ...this.props,
                                isDragging: snapshot.isDragging,
                                showName: !! this.props.canName && ( hasName || this.state.naming ),
                                onNameStep: () => this.setState( { naming: true } ),
                                picking: this.state.picking,
                                onPick: this.onPick,
                                onClosePicker: this.onClosePicker,
                                pickerButtonRef: this.pickerButtonRef,
                                onOpenTipStyle: this.onOpenTipStyle,
                            }, provided );
                        }
                    }}
                </Draggable>
                {
                    // The tip's style dialog, over the whole editor.
                    this.state.tipStyleEditor
                    &&
                    <TipStyleDialog
                        { ...tipStyleOptions( this.props, this.state.tipStyleFocus ) }
                        editor={ this.state.tipStyleEditor }
                        onClose={ this.onCloseTipStyle }
                    />
                }
            </Fragment>
        );
    }
}
