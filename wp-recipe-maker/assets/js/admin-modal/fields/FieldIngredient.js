import React, { Component } from 'react';
import { Draggable } from 'react-beautiful-dnd';
import { isKeyHotkey } from 'is-hotkey';
import he from 'he';
import Notice from 'Modal/general/Notice';

const isTabHotkey = isKeyHotkey('tab');

import Api from 'Shared/Api';
import Helpers from 'Shared/Helpers';
import { getFormQuantity } from 'Shared/quantities';
import Icon from 'Shared/Icon';
import Tooltip from 'Shared/Tooltip';
import { __wprm } from 'Shared/Translations';

import FieldRichText from './FieldRichText';
import RowMenu from '../general/RowMenu';
import RowMarks, { markMenuItems } from '../general/RowMarks';
import {
    getIngredientUnitCacheKey,
    getIngredientUnitConnectorCache,
    loadIngredientUnitConnector,
    setIngredientUnitConnectorCache,
} from '../recipe/ingredient-unit';

const connectorSpacingOptions = [
    { value: 'space-both', label: __wprm( 'Space before and after' ) },
    { value: 'space-before', label: __wprm( 'Space before only' ) },
    { value: 'space-after', label: __wprm( 'Space after only' ) },
    { value: 'no-space', label: __wprm( 'No spaces' ) },
];
// The plus of an empty connector, drawn like the row marks' icons (general/RowMarks.js).
const connectorAddIcon = <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true"><path d="M8 3.5v9" /><path d="M3.5 8h9" /></svg>;
const connectorScopeWarning = __wprm( 'This connector is saved for the ingredient unit. Setting or changing it will affect all recipes using this unit.' );
const connectorButtonTooltip = __wprm( 'Set or change the connector between this unit and the ingredient name.' );

const getPlainText = (value = '') => {
    return he.decode( `${ value }`.replace( /<[^>]*>/g, '' ) ).trim();
};

// The unit system the recipe is written in: 1 or 2 (Premium's unit conversion).
const getRecipeUnitSystem = ( system ) => {
    const resolved = 'default' === system || ! system
        ? ( window.wprm_admin_modal && wprm_admin_modal.unit_conversion ? wprm_admin_modal.unit_conversion.default_system : 1 )
        : system;

    return 2 === parseInt( resolved ) ? 2 : 1;
};

/**
 * The singular and plural of an ingredient for a unit system, as the site gives them to the
 * recipe (WPRMPUC_Manager::get_ingredient_name_forms_for_system()): the converted names of that
 * system, else the ingredient's own forms. False without both.
 *
 * @param {Object} row    The ingredient row.
 * @param {number} system The unit system.
 * @return {Object|false} { singular, plural }
 */
const getNameFormsForSystem = ( row, system ) => {
    const names = row.unit_system_names && 'object' === typeof row.unit_system_names ? ( row.unit_system_names[ system ] || row.unit_system_names[ `${ system }` ] || {} ) : {};
    const aliasSingular = getPlainText( names.singular || '' );
    const aliasPlural = getPlainText( names.plural || '' );
    const termSingular = getPlainText( row.name_singular || '' );
    const termPlural = getPlainText( row.name_plural || '' );
    let singular = termSingular;
    let plural = termPlural;

    if ( aliasSingular || aliasPlural ) {
        singular = aliasSingular || termSingular || getPlainText( row.name || '' );
        plural = aliasPlural || termPlural || singular;
    }

    return singular && plural ? { singular, plural } : false;
};

const getConnectorMode = () => {
    if ( typeof wprm_admin === 'undefined' || ! wprm_admin.settings ) {
        return 'hide';
    }

    return wprm_admin.settings.recipe_modal_ingredient_unit_connectors || 'auto';
};

const isConnectorAutoEnabled = () => {
    return !! (
        typeof wprm_admin !== 'undefined'
        && wprm_admin.settings
        && wprm_admin.settings.recipe_modal_ingredient_unit_connectors_auto_enabled
    );
};

export const hasConnectorApi = () => {
    return !! (
        Api
        && Api.modal
        && 'function' === typeof Api.modal.getIngredientUnitConnector
    );
};

/**
 * Whether the connector button starts on in Editor preferences, from the site's "Ingredient
 * Unit Connectors" setting: Show, or Auto in a language that commonly uses connectors.
 *
 * @return {boolean} Whether it starts on.
 */
export const getConnectorDefault = () => {
    const mode = getConnectorMode();

    return 'show' === mode || ( 'auto' === mode && isConnectorAutoEnabled() );
};

// Editor preferences decide through the connectorControl prop; without it the site setting does.
const hasConnectorPreference = ( props ) => 'boolean' === typeof props.connectorControl;

const getConnectorElisionNotice = (connector = '') => {
    const normalized = getPlainText( connector ).toLowerCase();
    const settings = Helpers.getConnectorElisionSettings();
    const connectors = settings.connectors && 'object' === typeof settings.connectors ? settings.connectors : {};

    if ( ! normalized || ! Object.keys( connectors ).length ) {
        return '';
    }

    if ( connectors[ normalized ] ) {
        return `${ __wprm( 'WPRM can automatically show' ) } "${ connectors[ normalized ] }" ${ __wprm( 'before matching ingredient names. Keep the base connector here so other ingredients can still show' ) } "${ normalized }".`;
    }

    const baseConnector = Object.keys( connectors ).find( ( base ) => {
        return String( connectors[ base ] ).toLowerCase() === normalized;
    });

    if ( baseConnector ) {
        return `${ __wprm( 'Use' ) } "${ baseConnector }" ${ __wprm( 'as the connector. WPRM will automatically show' ) } "${ connectors[ baseConnector ] }" ${ __wprm( 'before matching ingredient names where appropriate.' ) }`;
    }

    return '';
};
 
const stripTags = ( html ) => `${ html || '' }`.replace( /<[^>]*>/g, '' ).trim();

/**
 * The row's "⋯" menu (plan section 14), when the list passes the actions.
 */
const rowMenu = ( props, isGroup ) => {
    if ( ! props.onMove ) {
        return null;
    }

    const isMaterials = 'howto' === props.recipeType;
    const items = [
        { id: 'up', label: __wprm( 'Move up' ), disabled: 0 === props.index, onSelect: () => props.onMove( -1 ) },
        { id: 'down', label: __wprm( 'Move down' ), disabled: !! props.isLast, onSelect: () => props.onMove( 1 ) },
    ];

    if ( ! isGroup && props.groups && props.groups.length ) {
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

    // These move focus themselves: to the new row, a dialog, or nowhere when the row is gone.
    items.push(
        { id: 'above', label: __wprm( 'Insert above' ), keepFocus: false, onSelect: props.onInsertAbove },
        { id: 'below', label: __wprm( 'Insert below' ), keepFocus: false, onSelect: props.onAdd },
    );
    if ( ! isGroup && props.onSplit ) {
        items.push( { id: 'split', label: `${ __wprm( 'Split Ingredient' ) }…`, keepFocus: false, onSelect: props.onSplit } );
    }
    if ( ! isGroup ) {
        items.push( ...markMenuItems( props.marks ) );
    }
    items.push(
        {
            id: 'convert',
            label: isGroup ? ( isMaterials ? __wprm( 'Convert to material' ) : __wprm( 'Convert to ingredient' ) ) : __wprm( 'Convert to group' ),
            keepFocus: false,
            onSelect: props.onConvert,
        },
        { id: 'delete', label: __wprm( 'Delete' ), keepFocus: false, onSelect: props.onDelete },
    );

    return (
        <RowMenu
            label={ isGroup ? __wprm( 'Group actions' ) : ( isMaterials ? __wprm( 'Material actions' ) : __wprm( 'Ingredient actions' ) ) }
            items={ items }
        />
    );
};

const handle = (provided) => (
    <div
        className="wprm-admin-modal-field-ingredient-handle"
        {...provided.dragHandleProps}
        tabIndex="-1"
    ><Icon type="drag" /></div>
);

const group = (props, provided, snapshot) => (
    <div
        className="wprm-admin-modal-field-ingredient-group"
        ref={provided.innerRef}
        {...provided.draggableProps}
        data-wprm-dragging={ snapshot.isDragging || undefined }
    >
        { handle(provided) }
        <div className="wprm-admin-modal-field-ingredient-group-name-container">
            <FieldRichText
                singleLine
                className="wprm-admin-modal-field-ingredient-group-name"
                aria-label={ 'howto' === props.recipeType ? __wprm( 'Material group name' ) : __wprm( 'Ingredient group name' ) }
                toolbar="no-styling"
                value={ props.name }
                placeholder={ 'howto' === props.recipeType ? __wprm( 'Material Group Header' ) : __wprm( 'Ingredient Group Header' ) }
                onChange={(value, changeOptions = {}) => props.onChangeName(value, changeOptions)}
                onKeyDown={(event) => {
                    if ( isTabHotkey(event) ) {
                        props.onTab(event);
                    }
                }}
            />
        </div>
        <div className="wprm-admin-modal-field-ingredient-after-container">
            <div className="wprm-admin-modal-field-ingredient-after-container-icons">
                { rowMenu( props, true ) }
            </div>
        </div>
    </div>
);

const ingredient = (props, provided) => {
    let amount = props.amount;
    let unit = props.unit;
    const unitName = getPlainText( unit );

    // A split ingredient says so, as the first of the row's marks; a press opens the split.
    // Splitting one is in the row's menu.
    const hasSplits = props.splits && props.splits.length > 0;
    const marks = hasSplits ? [
        {
            id: 'split',
            icon: 'split',
            set: true,
            label: __wprm( 'Split into %count% parts. Change the split.' ).replace( '%count%', props.splits.length ),
            onClick: props.onSplit,
        },
        ...( props.marks || [] ),
    ] : props.marks;
    const connectorData = props.unitConnectorData && props.unitConnectorData.connector ? props.unitConnectorData : false;
    const displayConnectorData = connectorData ? Helpers.resolveConnectorDataForName( connectorData, props.name ) : false;
    const connector = displayConnectorData && displayConnectorData.connector ? displayConnectorData.connector : '';
    const showConnector = props.showConnectorControl;
    const connectorDisabled = ! unitName || props.unitConnectorLoading;
    const connectorTooltip = unitName ? connectorButtonTooltip : __wprm( 'Add a unit before setting a connector.' );

    // Suggestions come in the form for the amount: "1 cup" and "2 cups", "1 egg" and "2 eggs".
    // A connector can say the name doesn't follow the amount ("2 cups of flour").
    const formQuantity = getFormQuantity( amount );
    const nameFormQuantity = connectorData && ! connectorData.connector_pluralizes_ingredient ? false : formQuantity;

    return (
        <div
            className={ `wprm-admin-modal-field-ingredient${ props.isFirstIngredient ? ' wprm-admin-modal-field-ingredient-first' : '' }` }
            ref={provided.innerRef}
            {...provided.draggableProps}
        >
            { handle(provided) }
            <div className="wprm-admin-modal-field-ingredient-text-container">
                { props.connectorNotice }
                <FieldRichText
                    singleLine
                    toolbar={ wprm_admin.addons.premium ? 'all' : 'no-link' }
                    className="wprm-admin-modal-field-ingredient-amount"
                    aria-label={ 'howto' === props.recipeType ? __wprm( 'Material amount' ) : __wprm( 'Ingredient amount' ) }
                    value={ amount }
                    placeholder="1"
                    onChange={(amount, changeOptions = {}) => {
                        props.onChangeIngredient({amount}, changeOptions);
                    }}
                />
                <FieldRichText
                    singleLine
                    toolbar="ingredient-unit"
                    suggestionQuantity={ formQuantity }
                    className="wprm-admin-modal-field-ingredient-unit"
                    aria-label={ 'howto' === props.recipeType ? __wprm( 'Material unit' ) : __wprm( 'Ingredient unit' ) }
                    value={ unit }
                    placeholder={ 'howto' === props.recipeType ? __wprm( 'piece' ) : __wprm( 'tbsp' ) }
                    onChange={(unit, changeOptions = {}) => {
                        props.onChangeIngredient({unit}, changeOptions);
                    }}
                />
                <span className="wprm-admin-modal-field-ingredient-name-container">
                    {
                        showConnector
                        &&
                        <span className="wprm-admin-modal-field-ingredient-connector-container">
                            <Tooltip content={ connectorTooltip }>
                                <span className="wprm-admin-modal-field-ingredient-connector-tooltip">
                                    <button
                                        type="button"
                                        className={ `wprm-admin-modal-field-ingredient-connector${ connector ? ' wprm-admin-modal-field-ingredient-connector-has-value' : '' }` }
                                        aria-label={ connector ? __wprm( 'Change Connector' ) : __wprm( 'Set Connector' ) }
                                        disabled={ connectorDisabled }
                                        onClick={ props.onConnectorClick }
                                    >
                                        { props.unitConnectorLoading ? '…' : connector ? connector : connectorAddIcon }
                                    </button>
                                </span>
                            </Tooltip>
                        </span>
                    }
                    <FieldRichText
                        singleLine
                        toolbar="ingredient"
                        suggestionLanguage={ props.recipeLanguage }
                        suggestionQuantity={ nameFormQuantity }
                        className="wprm-admin-modal-field-ingredient-name"
                        aria-label={ 'howto' === props.recipeType ? __wprm( 'Material name' ) : __wprm( 'Ingredient name' ) }
                        value={ props.name }
                        placeholder={ 'howto' === props.recipeType ? __wprm( 'paper' ) : __wprm( 'olive oil' ) }
                        onChange={(name, changeOptions = {}) => {
                            props.onChangeIngredient({
                                name,
                                globalLink: false, // Changing names will lead to a different global link.
                                product: false, // And to the product of that other ingredient.
                                ...( changeOptions.suggestion ? {
                                    id: changeOptions.suggestion.id,
                                    selection_token: changeOptions.suggestion.selection_token,
                                    name_singular: changeOptions.suggestion.name_singular || '',
                                    name_plural: changeOptions.suggestion.name_plural || '',
                                } : {} ),
                            }, changeOptions);
                    }}
                    />
                </span>
                <FieldRichText
                    singleLine
                    toolbar={ wprm_admin.addons.premium ? 'all' : 'no-link' }
                    className="wprm-admin-modal-field-ingredient-notes"
                    aria-label={ 'howto' === props.recipeType ? __wprm( 'Material notes' ) : __wprm( 'Ingredient notes' ) }
                    commandField="ingredient-notes"
                    value={ props.notes }
                    placeholder={ 'howto' === props.recipeType ? __wprm( 'any color' ) : __wprm( 'extra virgin' ) }
                    onChange={(notes, changeOptions = {}) => props.onChangeIngredient({notes}, changeOptions)}
                    onKeyDown={(event) => {
                        if ( isTabHotkey(event) ) {
                            props.onTab(event);
                        }
                    }}
                />
            </div>
            <div className="wprm-admin-modal-field-ingredient-after-container">
                <div className="wprm-admin-modal-field-ingredient-after-container-icons">
                    <RowMarks marks={ marks } columns={ props.markColumns } />
                    { rowMenu( props, false ) }
                </div>
            </div>
        </div>
    );
};

export default class FieldIngredient extends Component {
    notice = React.createRef();

    constructor(props) {
        super(props);

        this.state = {
            connectorData: false,
            connectorLoading: false,
            connectorUnit: '',
        };

        this.connectorRequestId = 0;
    }

    shouldComponentUpdate(nextProps, nextState) {
        return JSON.stringify(this.props) !== JSON.stringify(nextProps)
            || JSON.stringify(this.state) !== JSON.stringify(nextState);
    }

    componentDidMount() {
        this.maybeLoadConnectorData();
    }

    componentDidUpdate(prevProps) {
        if ( getPlainText( prevProps.unit ) !== getPlainText( this.props.unit ) ) {
            this.maybeLoadConnectorData();
        }
    }

    getConnectorCache() {
        return getIngredientUnitConnectorCache();
    }

    getConnectorCacheKey(unit) {
        return getIngredientUnitCacheKey( unit );
    }

    getCurrentUnit() {
        return getPlainText( this.props.unit );
    }

    shouldLoadConnectorData() {
        // With the preference off, a unit's connector is still looked up: it shows when set.
        const hidden = ! hasConnectorPreference( this.props ) && 'hide' === getConnectorMode();

        return 'group' !== this.props.type && ! hidden && hasConnectorApi() && !! this.getCurrentUnit();
    }

    shouldShowConnectorControl() {
        const mode = getConnectorMode();
        const preference = hasConnectorPreference( this.props );

        if ( 'group' === this.props.type || ( ! preference && 'hide' === mode ) || ! hasConnectorApi() ) {
            return false;
        }

        if ( preference ? this.props.connectorControl : ( 'show' === mode || isConnectorAutoEnabled() ) ) {
            return true;
        }

        return !! ( this.getCurrentUnit() && this.state.connectorData && this.state.connectorData.connector );
    }

    maybeLoadConnectorData() {
        const unit = this.getCurrentUnit();
        const requestId = ++this.connectorRequestId;

        if ( ! this.shouldLoadConnectorData() ) {
            this.setState({
                connectorData: false,
                connectorLoading: false,
                connectorUnit: unit,
            });
            return;
        }

        if ( this.state.connectorUnit === unit && this.state.connectorData ) {
            return;
        }

        const cache = this.getConnectorCache();
        const cacheKey = this.getConnectorCacheKey( unit );

        if ( cache.hasOwnProperty( cacheKey ) ) {
            this.setState({
                connectorData: cache[ cacheKey ],
                connectorLoading: false,
                connectorUnit: unit,
            });
            return;
        }

        this.setState({
            connectorLoading: true,
            connectorUnit: unit,
        });

        loadIngredientUnitConnector( unit, ( requestUnit ) => Api.modal.getIngredientUnitConnector( requestUnit ) ).then((connectorData) => {
            if ( requestId !== this.connectorRequestId ) {
                return;
            }

            this.setState({
                connectorData,
                connectorLoading: false,
                connectorUnit: unit,
            });
        }).catch(() => {
            if ( requestId !== this.connectorRequestId ) {
                return;
            }

            this.setState({
                connectorLoading: false,
                connectorUnit: unit,
            });
        });
    }

    openConnectorModal() {
        const unit = this.getCurrentUnit();

        if ( ! unit ) {
            this.notice.current.show( __wprm( 'Add a unit before setting a connector.' ), 'warning', '.wprm-admin-modal-field-ingredient-unit' );
            return;
        }

        if ( ! hasConnectorApi() ) {
            return;
        }

        Api.modal.getIngredientUnitConnector( unit, true ).then((data) => {
            if ( ! data || ! data.term_id ) {
                this.notice.current.show( __wprm( 'We could not find or create this ingredient unit.' ), 'warning', '.wprm-admin-modal-field-ingredient-unit' );
                return;
            }

            const connectorData = {
                connector: data.connector || '',
                connector_spacing: data.connector_spacing || 'space-both',
                connector_pluralizes_ingredient: !! data.connector_pluralizes_ingredient,
            };

            if ( unit === this.getCurrentUnit() ) {
                this.setState({
                    connectorData: {
                        ...data,
                        ...connectorData,
                    },
                    connectorLoading: false,
                    connectorUnit: unit,
                });
            }

            // The row as it will read with the connector being typed, like "1 handful of raspberries".
            const typedUnit = getPlainText( this.props.unit ) || unit;
            const amountUnit = [ getPlainText( this.props.amount ), typedUnit ].filter( Boolean ).join( ' ' );
            const name = getPlainText( this.props.name );

            // And as it reads when the amount changes, with Premium's adjusted servings
            // (manager-premium-ingredients.js): the unit and the name take their singular or
            // plural form when both are known, singular up to 1. When the connector doesn't let
            // the name follow the amount, the name is singular
            // (WPRM_Ingredient_Display::connector_allows_ingredient_plural()).
            const unitForms = getPlainText( data.singular || this.props.unit_singular ) && getPlainText( data.plural || this.props.unit_plural )
                ? { singular: getPlainText( data.singular || this.props.unit_singular ), plural: getPlainText( data.plural || this.props.unit_plural ) }
                : false;
            const nameForms = getNameFormsForSystem( this.props, getRecipeUnitSystem( this.props.recipeUnitSystem ) );
            const adjustable = wprm_admin.addons.premium && false !== getFormQuantity( this.props.amount ) && ( unitForms || nameForms );
            const lineFor = ( amount, fields ) => {
                const connector = fields[0].value ? getPlainText( fields[0].value ) : '';
                const nameFollows = ! connector || !! fields[2].value;

                return Helpers.joinAmountUnitAndName(
                    `${ amount } ${ unitForms ? ( amount <= 1 ? unitForms.singular : unitForms.plural ) : typedUnit }`,
                    nameForms ? ( amount <= 1 || ! nameFollows ? nameForms.singular : nameForms.plural ) : name,
                    { connector, connector_spacing: fields[1].value || 'space-both' }
                );
            };

            this.props.openSecondaryModal( 'input-fields', {
                header: `${ connectorData.connector ? __wprm( 'Change Connector' ) : __wprm( 'Set Connector' ) }: ${ data.name || unit }`,
                warning: connectorScopeWarning,
                preview: name ? ( fields ) => {
                    const line = Helpers.joinAmountUnitAndName( amountUnit, name, {
                        connector: fields[0].value ? getPlainText( fields[0].value ) : '',
                        connector_spacing: fields[1].value || 'space-both',
                    } );

                    return adjustable ? [
                        line,
                        { text: __wprm( 'When the amount changes, like with adjusted servings:' ), muted: true },
                        lineFor( 1, fields ),
                        lineFor( 2, fields ),
                    ] : line;
                } : null,
                fields: [
                    {
                        label: __wprm( 'Connector' ),
                        value: connectorData.connector,
                        notice: ( fields ) => getConnectorElisionNotice( fields[0].value ),
                    },
                    {
                        label: __wprm( 'Connector Spacing' ),
                        type: 'dropdown',
                        options: connectorSpacingOptions,
                        value: connectorData.connector_spacing,
                    },
                    {
                        label: __wprm( 'Pluralize ingredient after connector' ),
                        type: 'checkbox',
                        value: connectorData.connector_pluralizes_ingredient,
                    },
                ],
                // The window waits for the site and shows a failure itself (input-fields/index.js).
                insertCallback: ( args, { onFailure } = {} ) => {
                    const updatedConnectorData = {
                        connector: args.fields[0].value ? args.fields[0].value.trim() : '',
                        connector_spacing: args.fields[1].value || 'space-both',
                        connector_pluralizes_ingredient: !! args.fields[2].value,
                    };

                    return Api.manage.updateTaxonomyMeta( 'ingredient_unit', data.term_id, updatedConnectorData, { onFailure } ).then( ( saved ) => {
                        if ( ! saved ) {
                            return false;
                        }

                        const updatedData = {
                            ...data,
                            ...updatedConnectorData,
                            found: true,
                        };

                        setIngredientUnitConnectorCache( unit, updatedData );

                        if ( unit === this.getCurrentUnit() ) {
                            this.setState({
                                connectorData: updatedData,
                                connectorLoading: false,
                                connectorUnit: unit,
                            });
                        }

                        return true;
                    });
                },
            } );
        });
    }

    render() {
        return (
            <Draggable
                draggableId={ `ingredient-${this.props.uid}` }
                index={ this.props.index }
            >
                {(provided, snapshot) => {
                    if ( 'group' === this.props.type ) {
                        return group(this.props, provided, snapshot);
                    } else {
                        return ingredient({
                            ...this.props,
                            connectorNotice: <Notice ref={ this.notice } />,
                            unitConnectorData: this.state.connectorData,
                            unitConnectorLoading: this.state.connectorLoading,
                            showConnectorControl: this.shouldShowConnectorControl(),
                            onConnectorClick: this.openConnectorModal.bind(this),
                        }, provided);
                    }
                }}
            </Draggable>
        );
    }
}
