import React, { Component, Fragment } from 'react';

import Api from 'Shared/Api';
import { parseNutritionServings } from 'Shared/nutrition';
import { getServingsUnitForm } from 'Shared/quantities';
import FieldContainer from '../../fields/FieldContainer';
import FieldText from '../../fields/FieldText';
import SettingsLink, { settingsUrl } from 'Shared/SettingsLink';
import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';
import { formatSiteDate } from 'Shared/dates';
import Loader from 'Shared/Loader';

import { getNutritionState, hasNutritionFacts } from '../checks/nutrition-changes';
import { UPGRADE_URL } from '../registry/upgrades';

import '../../../../css/admin/modal/recipe/fields/nutrition.scss';

const needsCalculation = Object.values(wprm_admin_modal.nutrition).findIndex((options) => 'calculated' === options.type) !== -1;

// Nutrients the editor works out itself: they don't make a recipe one with nutrition facts.
export const getCalculatedNutrients = () => Object.keys( wprm_admin_modal.nutrition || {} ).filter( ( nutrient ) => 'calculated' === wprm_admin_modal.nutrition[ nutrient ].type );

/**
 * The help of a calculated nutrient, as its field can't be typed in: its formula, with the
 * nutrients it uses by their label ("carbohydrates - fiber" reads "Carbohydrates - Fiber"),
 * and those of them this recipe has no value for yet.
 *
 * @param {Object} options   The nutrient's settings, with its calculation.
 * @param {Object} nutrition The recipe's nutrition facts.
 * @return {string} The help, as HTML for the field's help icon.
 */
const getCalculatedNutrientHelp = ( options, nutrition ) => {
    const fields = wprm_admin_modal.nutrition || {};
    const calculation = String( options.calculation || '' ).trim();
    const used = [];

    // Variables of the formula are nutrient keys, as Premium's evaluator reads them.
    const formula = calculation.replace( /[A-Za-z_][A-Za-z0-9_]*/g, ( name ) => {
        if ( ! fields.hasOwnProperty( name ) ) {
            return name;
        }

        if ( ! used.includes( name ) ) {
            used.push( name );
        }
        return fields[ name ].label || name;
    } );

    const empty = used.filter( ( name ) => {
        const value = nutrition && nutrition.hasOwnProperty( name ) ? nutrition[ name ] : '';
        return false === value || null === value || '' === String( value ).trim();
    } ).map( ( name ) => fields[ name ].label || name );

    // The help icon's tooltip takes HTML: everything in it is text.
    let help = escapeHtml( __wprm( 'Worked out from other nutrients, so it updates when you change those:' ) );
    help += `<span class="wprm-admin-modal-field-nutrition-formula">${ escapeHtml( formula || __wprm( 'no formula set' ) ) }</span>`;

    if ( 0 < empty.length ) {
        help += `<span class="wprm-admin-modal-field-nutrition-formula-empty">${ escapeHtml( formatText( __wprm( 'Still empty: %nutrients%' ), { nutrients: empty.join( ', ' ) } ) ) }</span>`;
    }

    return help + escapeHtml( __wprm( 'Change the formula on the Manage page, under Custom Nutrients.' ) );
};

const escapeHtml = ( text ) => String( text ).replace( /[&<>"']/g, ( character ) => ( {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
}[ character ] ) );

// Match the save sanitizer: a plural without a singular becomes the only unit. This is
// also the temporary state just after asking for both forms on a multi-serving recipe.
const servingsUnit = ( servings ) => getServingsUnitForm( servings.amount, servings.unit || servings.unit_plural, servings.unit_plural ) || '';

export const getShownServingsUnit = servingsUnit;

/**
 * Open the nutrition calculation (Pro) for a recipe and put its result in the recipe.
 *
 * A Premium of 20.0.0 calls onUse( patch ) with the nutrition, and the Nutrition Servings when they
 * changed (docs/plans/archive/nutrition-calculation.md, "Free"). An older Premium only knows servings and
 * onNutritionChange( calculated ), which stay as they were.
 *
 * @param {Object}   options
 * @param {Object}   options.recipe             Recipe as it is in the editor.
 * @param {Function} options.onRecipeChange     Changes the recipe.
 * @param {Function} options.openSecondaryModal Opens a modal over the editor.
 * @param {Function} options.onCalculated       Called with the recipe as it is after the new facts are in it.
 * @param {Object}   options.args               More for the window, like the rows Checks looked up already.
 */
export const openNutritionCalculation = ( { recipe, onRecipeChange, openSecondaryModal, onCalculated, args = {} } ) => {
    const current = recipe.nutrition || {};

    openSecondaryModal( 'nutrition-calculation', {
        ...args,
        nutrition: current,
        servings: parseNutritionServings( recipe.servings_nutrition ) || recipe.servings,
        ingredients: recipe.ingredients_flat,
        name: recipe.name,
        recipeServings: recipe.servings,
        servingsNutrition: recipe.servings_nutrition,
        nutritionCalculation: recipe.nutrition_calculation || false,
        // One history step for everything the calculation changes, the calculated nutrients included.
        onUse: ( patch ) => {
            const fields = {};

            [ 'nutrition', 'servings_nutrition', 'nutrition_calculation' ].forEach( ( key ) => {
                if ( patch && Object.prototype.hasOwnProperty.call( patch, key ) ) {
                    fields[ key ] = patch[ key ];
                }
            } );

            if ( fields.nutrition ) {
                // Keep serving size and unit, as the calculation doesn't work them out.
                fields.nutrition = {
                    ...fields.nutrition,
                    serving_size: current.hasOwnProperty( 'serving_size' ) ? current.serving_size : false,
                    serving_unit: current.hasOwnProperty( 'serving_unit' ) ? current.serving_unit : false,
                };
            }

            onRecipeChange( fields, {
                historyMode: 'immediate',
                historyBoundary: true,
                historyKey: 'nutrition:from_modal',
            } );

            if ( onCalculated ) {
                onCalculated( { ...recipe, ...fields } );
            }
        },
        onNutritionChange: ( calculated ) => {
            const nutrition = {};

            Object.keys( wprm_admin_modal.nutrition ).forEach( ( nutrient ) => {
                nutrition[ nutrient ] = calculated.hasOwnProperty( nutrient ) ? calculated[ nutrient ] : false;
            } );

            // Keep serving size and unit.
            nutrition.serving_size = current.hasOwnProperty( 'serving_size' ) ? current.serving_size : false;
            nutrition.serving_unit = current.hasOwnProperty( 'serving_unit' ) ? current.serving_unit : false;

            // Overwrite recipe nutrition.
            onRecipeChange( { nutrition }, {
                historyMode: 'immediate',
                historyBoundary: true,
                historyKey: 'nutrition:from_modal',
            } );

            if ( onCalculated ) {
                onCalculated( { ...recipe, nutrition } );
            }
        },
    } );
};

/**
 * What the Nutrition section offers in its header (docs/plans/archive/20.0.0-recipe-modal.md,
 * section 20, item 29): the nutrition calculation, on a site that has it (Pro). Paid
 * features aren't offered as locked controls; the rail's upgrade line lists them.
 *
 * @param {Object}   props
 * @param {Object}   props.recipe             Recipe as it is in the editor.
 * @param {Function} props.onRecipeChange     Changes the recipe.
 * @param {Function} props.openSecondaryModal Opens a modal over the editor.
 * @param {Function} props.onCalculated       Called once the calculated facts are in the recipe.
 */
export const NutritionHeaderActions = ( props ) => wprm_admin.addons.pro
    ? <button
        type="button"
        className="button-link wprm-recipe-editor-header-link"
        aria-label={ __wprm( 'Calculate Nutrition Facts' ) }
        onClick={ () => openNutritionCalculation( props ) }
    >{ __wprm( 'Calculate' ) }</button>
    : null;

// Labels stay on one line: the columns are as wide as the longest label, in any language and
// font. A label longer than the widest column wraps.
const NUTRIENT_COLUMN_MIN = 132;
const NUTRIENT_COLUMN_MAX = 190;

/**
 * Width for the columns that fits the longest label, with its help icon, on one line.
 *
 * @param {Element|null} container Element holding the nutrition fields.
 * @return {number} Width in px.
 */
const getNutrientColumnWidth = ( container ) => {
    const labels = container ? container.querySelectorAll( ':scope > .wprm-admin-modal-field-container > .wprm-admin-modal-field-label' ) : [];
    const context = labels.length ? document.createElement( 'canvas' ).getContext( '2d' ) : null;

    if ( ! context ) {
        return NUTRIENT_COLUMN_MIN;
    }

    const style = window.getComputedStyle( labels[0] );
    context.font = `${ style.fontStyle } ${ style.fontWeight } ${ style.fontSize } ${ style.fontFamily }`;

    let width = NUTRIENT_COLUMN_MIN;

    labels.forEach( ( label ) => {
        // The text keeps room for a help icon after it.
        const text = label.querySelector( 'span' );
        const helpIcon = text ? parseFloat( window.getComputedStyle( text ).paddingInlineEnd ) || 0 : 0;

        // A pixel to spare for rounding.
        const needed = Math.ceil( context.measureText( label.textContent.trim() ).width + helpIcon ) + 1;

        if ( needed > width && needed <= NUTRIENT_COLUMN_MAX ) {
            width = needed;
        }
    } );

    return width;
};

// The calculation stored with the recipe (docs/plans/archive/nutrition-calculation.md, stage 2), or false. Its
// shape is Premium's (nutrition-calculation/stored.js), of which this only knows version 1: rows, whether
// a row was counted, and the date in seconds. Another version is one the calculation window can't open either.
const getStoredCalculation = ( recipe ) => {
    const stored = recipe ? recipe.nutrition_calculation : false;
    return stored && 'object' === typeof stored && ! Array.isArray( stored ) && 1 === stored.version && Array.isArray( stored.rows ) ? stored : false;
};

/**
 * Where the numbers come from (plan, item 10, `entry.png` and `facts.png`), on a site with the
 * calculation: a recipe without facts offers it, one with a stored calculation says when it was made.
 *
 * @param {Object}   props
 * @param {Object}   props.recipe      Recipe as it is in the editor.
 * @param {boolean}  props.hasFacts    Whether the recipe has nutrition facts.
 * @param {Function} props.onCalculate Opens the calculation.
 */
const NutritionSource = ( { recipe, hasFacts, onCalculate } ) => {
    const stored = getStoredCalculation( recipe );
    const count = ( recipe.ingredients_flat || [] ).filter( ( row ) => row && 'group' !== row.type && `${ row.name || '' }`.replace( /<[^>]*>/g, '' ).trim() ).length;

    if ( stored ) {
        const rows = stored.rows.length || count;
        const day = Number.isFinite( stored.date ) && 0 < stored.date ? formatSiteDate( stored.date * 1000 ) : '';
        // A row that counts has its values and isn't left out. The facts can be from fewer rows than the
        // recipe has (plan, rule 7), and the line says so instead of naming them all.
        const isLeftOut = ( row ) => !! row && ( false === row.used || 0 === row.used );
        const counted = stored.rows.filter( ( row ) => row && Array.isArray( row.facts ) && ! isLeftOut( row ) ).length;
        // Rows nobody left out that still have no values: a food that wasn't found, a unit that needs a weight.
        // A line without an amount has nothing to count and isn't one of them (rule 8).
        const hasAmount = ( row ) => ! Array.isArray( row.counted ) || '' !== `${ undefined === row.counted[ 0 ] || null === row.counted[ 0 ] ? '' : row.counted[ 0 ] }`.trim();
        const open = stored.rows.filter( ( row ) => ! row || ( ! Array.isArray( row.facts ) && ! isLeftOut( row ) && hasAmount( row ) ) ).length;
        let text;
        if ( ! stored.rows.length || counted === rows ) {
            text = 1 === rows ? __wprm( 'Calculated from your ingredient' ) : formatText( __wprm( 'Calculated from your %count% ingredients' ), { count: rows } );
        } else {
            text = formatText( __wprm( 'Calculated from %counted% of your %count% ingredients' ), { counted, count: rows } );
        }

        return (
            <p className={ `wprm-admin-modal-field-nutrition-source wprm-admin-modal-field-nutrition-source-calculated${ 0 < open ? ' wprm-admin-modal-field-nutrition-source-partial' : '' }` }>
                <span aria-hidden="true">{ 0 < open ? '●' : '✓' }</span>
                <span>
                    <strong>{ text }</strong>
                    { day && ` ${ formatText( __wprm( 'on %date%.' ), { date: day } ) }` }
                    { 0 < open && ` ${ 1 === open ? __wprm( '1 ingredient still needs a look.' ) : formatText( __wprm( '%count% ingredients still need a look.' ), { count: open } ) }` }
                </span>
                <button type="button" className="button-link" onClick={ onCalculate }>{ __wprm( 'Open the calculation' ) }</button>
            </p>
        );
    }

    if ( hasFacts || ! count ) {
        return null;
    }

    return (
        <p className="wprm-admin-modal-field-nutrition-source">
            <span>
                { __wprm( 'No facts yet. Type them in, or' ) }{ ' ' }
                <button type="button" className="button-link" onClick={ onCalculate }>
                    { 1 === count ? __wprm( 'calculate them from your ingredient' ) : formatText( __wprm( 'calculate them from your %count% ingredients' ), { count } ) }
                </button>.
            </span>
        </p>
    );
};

export default class RecipeNutrition extends Component {
    constructor(props) {
        super(props);
    
        this.state = {
            calculating: false,
            nutrientColumn: NUTRIENT_COLUMN_MIN,
        }

        this.nutrients = React.createRef();

        // Store original state when component is created
        this.originalState = null;
    }

    shouldComponentUpdate(nextProps, nextState) {
        return this.state.calculating !== nextState.calculating
               || this.state.nutrientColumn !== nextState.nutrientColumn
               || this.props.servingsNutrition !== nextProps.servingsNutrition
               || ( this.props.servings !== nextProps.servings && JSON.stringify( this.props.servings ) !== JSON.stringify( nextProps.servings ) )
               || ( this.props.nutrition !== nextProps.nutrition && JSON.stringify( this.props.nutrition ) !== JSON.stringify( nextProps.nutrition ) )
               || ( this.props.ingredients !== nextProps.ingredients && JSON.stringify( this.props.ingredients ) !== JSON.stringify( nextProps.ingredients ) )
               || this.props.baseline !== nextProps.baseline
               || getStoredCalculation( this.props.recipe ) !== getStoredCalculation( nextProps.recipe )
               || ( this.props.recipe || {} ).name !== ( nextProps.recipe || {} ).name
               || this.props.premiumLine !== nextProps.premiumLine;
    }

    componentDidMount() {
        this.calculateNutrients( true );
        this.setState( { nutrientColumn: getNutrientColumnWidth( this.nutrients.current ) } );

        // The editor keeps the baseline when it provides one, so mounting late or remounting
        // after saving doesn't reset it.
        if ( ! this.getBaseline() ) {
            this.storeOriginalState();
        }
    }

    /**
     * Servings and ingredients when the nutrition facts were last right.
     *
     * @return {Object|null}
     */
    getBaseline() {
        return undefined !== this.props.baseline ? this.props.baseline : this.originalState;
    }

    componentDidUpdate(prevProps) {
        if ( this.props.nutrition !== prevProps.nutrition && JSON.stringify( this.props.nutrition ) !== JSON.stringify( prevProps.nutrition ) ) {
            this.calculateNutrients();
        }

        if ( ! this.getBaseline() && this.hasNutritionFacts() ) {
            // Update original state if nutrition was just set for the first time
            this.storeOriginalState();
        }
    }

    storeOriginalState() {
        // Only store original state if nutrition facts exist
        if ( this.hasNutritionFacts() ) {
            const baseline = {
                ingredients: ( this.props.ingredients || [] ).map( ( row ) => ( row && 'object' === typeof row ? { ...row } : row ) ),
                servings: { ...( this.props.servings || {} ) },
                servingsNutrition: this.props.servingsNutrition,
            };

            if ( this.props.onBaselineChange ) {
                this.props.onBaselineChange( baseline );
            } else {
                this.originalState = baseline;
            }
        }
    }

    hasNutritionFacts() {
        return hasNutritionFacts( this.props.nutrition, getCalculatedNutrients() );
    }

    /**
     * Work out the calculated nutrients from the others and put them in the recipe.
     *
     * @param {bool} opened Whether this is the calculation for the facts as the section opened.
     *                      Its result is what the site would have given with the recipe, like
     *                      0 for a new one, so it also goes in the recipe as it was opened and
     *                      opening a recipe is no change.
     */
    calculateNutrients( opened = false ) {
        if ( needsCalculation && wprm_admin.addons.pro ) {
            const from = this.props.nutrition;
            const fromJson = JSON.stringify( from );

            this.setState({
                calculating: true,
            }, () => {
                Api.nutrition.getCalculated(from).then((data) => {
                    if ( data ) {
                        if ( Object.keys( data.calculated ).length > 0 ) {
                            // Only on the facts it was worked out from: a change since then
                            // asks for its own calculation. For the recipe as it was opened
                            // the same check means only when they were what it opened with.
                            this.props.onRecipeChange( ( recipe ) => (
                                recipe && JSON.stringify( recipe.nutrition ) === fromJson
                                    ? { nutrition: { ...recipe.nutrition, ...data.calculated } }
                                    : null
                            ), opened ? {
                                historyMode: 'none',
                                asOpened: true,
                            } : {
                                historyMode: 'immediate',
                                historyBoundary: true,
                                historyKey: 'nutrition:calculate',
                            } );
                        }
                    }
    
                    this.setState({
                        calculating: false,
                    });
                });
            });
        }
    }

    render() {
        const props = this.props;
        const serving_size = props.nutrition.hasOwnProperty('serving_size') && props.nutrition['serving_size'] ? props.nutrition['serving_size'] : '';
        const serving_unit = props.nutrition.hasOwnProperty('serving_unit') && props.nutrition['serving_unit'] ? props.nutrition['serving_unit'] : '';

        const nutritionServings = props.servingsNutrition || '';
        const invalidNutritionServings = '' !== String( nutritionServings ).trim() && ! parseNutritionServings( nutritionServings );

        // Free has the calories, for Google and the recipe card; the label and its other facts
        // are Premium's (plan section 20, item 28).
        const premium = !! wprm_admin.addons.premium;

        // Only matters for the label and the calculation; shown on Free when set.
        const showNutritionServings = premium || '' !== String( nutritionServings ).trim();

        return (
            <Fragment>
                <p>
                    { __wprm( 'These should be the nutrition facts for 1 serving of your recipe.' ) }<br/>
                    {
                        parseNutritionServings( nutritionServings )
                        ?
                        <Fragment>{ __wprm( 'Nutrition servings per recipe:' ) } { parseNutritionServings( nutritionServings ) }</Fragment>
                        : props.servings.amount
                        ?
                        <Fragment>{ __wprm( 'Total servings for this recipe:' ) } { `${props.servings.amount} ${ servingsUnit( props.servings ) }`}</Fragment>
                        :
                        <Fragment>{ __wprm( 'This recipe has no servings set yet.' ) }</Fragment>
                    }
                    {
                        // Which facts the label shows is a setting people look for: one quiet link
                        // to it, in a new tab so the recipe is not lost. Not on Free, where the
                        // label is a Premium chapter.
                        premium && settingsUrl( 'nutrition-label' )
                        &&
                        <Fragment>
                            <br/>
                            <SettingsLink setting="nutrition-label" newTab className="wprm-recipe-editor-settings-link">{ __wprm( 'Nutrition Label settings' ) }</SettingsLink>
                        </Fragment>
                    }
                </p>
                {
                    wprm_admin.addons.pro && props.recipe && props.openSecondaryModal
                    && <NutritionSource
                        recipe={ props.recipe }
                        hasFacts={ this.hasNutritionFacts() }
                        onCalculate={ () => openNutritionCalculation( {
                            recipe: props.recipe,
                            onRecipeChange: props.onRecipeChange,
                            openSecondaryModal: props.openSecondaryModal,
                            onCalculated: props.onBaselineChange ? ( updated ) => props.onBaselineChange( getNutritionState( updated ) ) : null,
                        } ) }
                    />
                }
                <div
                    className={ `wprm-admin-modal-field-nutrition-container${ premium ? '' : ' wprm-admin-modal-field-nutrition-container-free' }` }
                    style={ { '--wprm-nutrition-column': `${ this.state.nutrientColumn }px` } }
                    ref={ this.nutrients }
                >
                    {
                        showNutritionServings
                        &&
                        <FieldContainer id="servings_nutrition" label={ __wprm( 'Nutrition Servings' ) } help={ __wprm( 'Optional: the number of nutritional portions in the complete recipe as entered. Leave empty to use Servings in Recipe details. Does not change the displayed yield or ingredient scaling. Recalculate nutrition after changing this number.' ) }>
                            <FieldText
                                type="number"
                                name="servings-nutrition"
                                min="0"
                                step="any"
                                value={ nutritionServings }
                                onChange={ (servings_nutrition) => props.onRecipeChange( { servings_nutrition }, { historyMode: 'debounced', historyKey: 'nutrition:servings' } ) }
                                onBlur={ (servings_nutrition) => props.onRecipeChange( { servings_nutrition: parseNutritionServings( servings_nutrition ) || '' }, { historyMode: 'debounced', historyBoundary: true, historyKey: 'nutrition:servings' } ) }
                            />
                            { invalidNutritionServings && <p role="alert">{ __wprm( 'Enter a number greater than zero, or leave empty to use recipe Servings.' ) }</p> }
                        </FieldContainer>
                    }
                    {
                        wprm_admin.addons.premium
                        ?
                        <FieldContainer id="nutrition_serving_size" label={ __wprm( 'Serving Size' ) } help={ __wprm( 'The size of 1 nutritional portion, in the serving unit. Does not affect the calculation. Gram values allow conversion to nutrition per 100g.' ) }>
                            <FieldText
                                type="number"
                                value={ serving_size }
                                onChange={ (serving_size) => {
                                    const nutrition = {
                                        ...props.nutrition,
                                        serving_size,
                                    };

                                    props.onRecipeChange( { nutrition }, {
                                        historyMode: 'debounced',
                                        historyKey: 'nutrition:serving_size',
                                    } );
                                }}
                                onBlur={ (serving_size) => {
                                    const nutrition = {
                                        ...props.nutrition,
                                        serving_size,
                                    };

                                    props.onRecipeChange( { nutrition }, {
                                        historyMode: 'debounced',
                                        historyBoundary: true,
                                        historyKey: 'nutrition:serving_size',
                                    } );
                                }}
                            />
                            <FieldText
                                name="serving-unit"
                                aria-label={ __wprm( 'Serving unit' ) }
                                placeholder={ wprm_admin.settings.nutrition_default_serving_unit }
                                value={ serving_unit }
                                onChange={ (serving_unit) => {
                                    const nutrition = {
                                        ...props.nutrition,
                                        serving_unit,
                                    };

                                    props.onRecipeChange( { nutrition }, {
                                        historyMode: 'debounced',
                                        historyKey: 'nutrition:serving_unit',
                                    } );
                                }}
                                onBlur={ (serving_unit) => {
                                    const nutrition = {
                                        ...props.nutrition,
                                        serving_unit,
                                    };

                                    props.onRecipeChange( { nutrition }, {
                                        historyMode: 'debounced',
                                        historyBoundary: true,
                                        historyKey: 'nutrition:serving_unit',
                                    } );
                                }}
                            />
                        </FieldContainer>
                        :
                        null
                    }
                    {
                        Object.keys(wprm_admin_modal.nutrition).map((nutrient, index ) => {
                            const options = wprm_admin_modal.nutrition[nutrient];
                            const value = props.nutrition.hasOwnProperty(nutrient) ? props.nutrition[nutrient] : '';

                            if ( 'serving_size' === nutrient ) {
                                return null;
                            }

                            if ( 'calories' !== nutrient && ! wprm_admin.addons.premium ) {
                                return null;
                            }

                            const calculated = 'calculated' === options.type;

                            return (
                                <FieldContainer
                                    id={ `nutrition_${nutrient}` }
                                    label={ options.label }
                                    key={ index }
                                    target={ `nutrition.${ nutrient }` }
                                    help={ calculated ? getCalculatedNutrientHelp( options, props.nutrition ) : undefined }
                                >
                                    {
                                        calculated
                                        && this.state.calculating
                                        ?
                                        <Loader />
                                        :
                                        calculated
                                        ?
                                        // A result, not a field to type in: it can be read and copied, and its help says where it comes from.
                                        <Fragment>
                                            <FieldText
                                                className="wprm-admin-modal-field-nutrition-calculated"
                                                value={ value }
                                                readOnly
                                                onChange={ () => {} }
                                            /><span className="wprm-admin-modal-field-nutrition-unit">{ options.unit }</span>
                                        </Fragment>
                                        :
                                        <Fragment>
                                            <FieldText
                                                type="number"
                                                value={ value }
                                                onChange={ (value) => {
                                                    const nutrition = {
                                                        ...props.nutrition,
                                                        [nutrient]: value,
                                                    };

                                                    props.onRecipeChange( { nutrition }, {
                                                        historyMode: 'debounced',
                                                        historyKey: `nutrition:${ nutrient }`,
                                                    } );
                                                }}
                                                onBlur={ (value) => {
                                                    const nutrition = {
                                                        ...props.nutrition,
                                                        [nutrient]: value,
                                                    };

                                                    props.onRecipeChange( { nutrition }, {
                                                        historyMode: 'debounced',
                                                        historyBoundary: true,
                                                        historyKey: `nutrition:${ nutrient }`,
                                                    } );
                                                }}
                                            /><span className="wprm-admin-modal-field-nutrition-unit">{ options.unit }</span>
                                        </Fragment>
                                    }
                                </FieldContainer>
                            )
                        })
                    }
                    {
                        // One line about what a paid plan adds here, which can be hidden for good.
                        ! premium && props.premiumLine
                        &&
                        <p className="wprm-admin-modal-field-nutrition-premium" role="note">
                            <span>
                                <strong>Premium</strong>{ ' ' }
                                { __wprm( 'adds the full nutrition label (carbs, protein, fat and more), and the Pro Bundle calculates it from your ingredients.' ) }
                            </span>
                            <a href={ UPGRADE_URL } target="_blank" rel="noopener noreferrer">{ __wprm( 'Compare plans' ) }</a>
                            <button type="button" className="button-link" onClick={ props.onHidePremiumLine }>{ __wprm( 'Hide' ) }</button>
                        </p>
                    }
                </div>
            </Fragment>
        );
    }
}
