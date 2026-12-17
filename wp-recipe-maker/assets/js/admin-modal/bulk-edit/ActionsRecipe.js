import React, { Fragment, useState } from 'react';

import SelectList from '../select/SelectList';

import FieldContainer from '../fields/FieldContainer';
import FieldCheckbox from '../fields/FieldCheckbox';
import FieldDropdown from '../fields/FieldDropdown';
import FieldRadio from '../fields/FieldRadio';
import FieldCategory from '../fields/FieldCategory';
import FieldText from '../fields/FieldText';
import ActionChoices from './ActionChoices';
import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';
 
const ActionsRecipe = (props) => {
    // Only show the singular and plural servings unit when asked for.
    const [ showServingsUnitForms, setShowServingsUnitForms ] = useState( false );
    const [ focusSingularServingsUnit, setFocusSingularServingsUnit ] = useState( false );
    const servingsUnitField = ( option, placeholder ) => (
        <FieldText
            name={ 'servings_unit' === option ? 'servings-unit' : 'servings-unit-plural' }
            placeholder={ placeholder }
            autoFocus={ 'servings_unit' === option && focusSingularServingsUnit }
            value={ props.action && props.action.options && props.action.options[ option ] ? props.action.options[ option ] : '' }
            onChange={ ( value ) => {
                props.onActionChange( {
                    ...props.action,
                    options: {
                        ...props.action.options,
                        [ option ]: value,
                    },
                } );
            }}
        />
    );
    const selectedAction = props.action ? props.action.type : false;
    // Days a trashed recipe can be restored; 0 when the site has no trash (class-wprm-manage.php).
    const trashDays = window.wprm_admin_manage && undefined !== wprm_admin_manage.trash_days ? parseInt( wprm_admin_manage.trash_days ) : 30;

    // Groups of the list of actions (ActionChoices.js); Delete comes last on its own.
    const groups = {
        terms: __wprm( 'Categories' ),
        details: __wprm( 'Details' ),
        nutrition: __wprm( 'Nutrition' ),
        units: __wprm( 'Unit conversion' ),
        share: __wprm( 'Lists, print and export' ),
    };

    // With 1 serving or less the unit typed so far is the singular, otherwise the plural.
    const bulkServings = props.action && props.action.options ? parseFloat( props.action.options.servings ) : NaN;
    const typedServingsUnitIsSingular = 0 < bulkServings && bulkServings <= 1;

    let defaultTaxonomy = false;
    let taxonomyOptions = [];
    Object.keys(wprm_admin_manage.taxonomies).map((taxonomy, index) => {
        const key = taxonomy.substr(5);

        if ( ! defaultTaxonomy ) {
            defaultTaxonomy = key;
        }

        taxonomyOptions.push({
            value: key,
            label: wprm_admin_manage.taxonomies[ taxonomy ].name,
        });
    });

    // Set action options.
    let actionOptions = [];
    if ( 0 < taxonomyOptions.length ) {
        actionOptions.push(
            { value: 'add-terms', group: groups.terms, label: __wprm( 'Add categories' ), hint: __wprm( 'Like a course, cuisine or keyword' ), default: { taxonomy: defaultTaxonomy, terms: [] } },
            { value: 'remove-terms', group: groups.terms, label: __wprm( 'Remove categories' ), default: { taxonomy: defaultTaxonomy, terms: [] } },
        );
    }

    // What this user may do besides editing (WPRM_Recipe_Saver::check_status_and_author()):
    // without the publish capability only draft and pending, without edit-others no new owner.
    const can = window.wprm_admin_manage && wprm_admin_manage.can ? wprm_admin_manage.can : { publish: true, edit_others: true };
    const publishing = [ 'publish', 'future', 'private' ];
    // "Scheduled" needs a date, which bulk edit doesn't set: the server leaves it out, so it isn't offered.
    const statusOptions = ( wprm_admin_modal.options.post_status || [] ).filter( ( option ) => 'future' !== option.value && ( can.publish || ! publishing.includes( option.value ) ) );

    // Only for "public" recipe type.
    if ( 'public' === wprm_admin.settings.post_type_structure ) {
        actionOptions.push(
            { value: 'change-status', group: groups.details, label: __wprm( 'Change status' ), hint: can.publish ? __wprm( 'Like published or draft' ) : __wprm( 'Draft or pending review' ), default: 'draft' },
            { value: 'change-password', group: groups.details, label: __wprm( 'Set a password' ), default: '' },
        );

        if ( wprm_admin_manage.multilingual && 'wpml' === wprm_admin_manage.multilingual.plugin ) {
            actionOptions.push(
                { value: 'change-language', group: groups.details, label: __wprm( 'Change language' ), default: wprm_admin_manage.multilingual.default }
            );
        }
    }

    // Only for "public" recipe type or when manually setting post author.
    if ( can.edit_others && ( 'public' === wprm_admin.settings.post_type_structure || 'manual' === wprm_admin.settings.recipe_use_author ) ) {
        actionOptions.push(
            { value: 'change-post-author', group: groups.details, label: __wprm( 'Change post author' ), hint: __wprm( 'The WordPress user the recipe belongs to' ), default: 'parent' }
        );
    }

    // Default options.
    actionOptions.push(
        { value: 'change-type', group: groups.details, label: __wprm( 'Change recipe type' ), hint: __wprm( 'Food, how-to or other' ), default: 'food' },
        { value: 'change-author', group: groups.details, label: __wprm( 'Change the author shown' ), hint: __wprm( 'The name in the recipe card' ), default: { author: 'default', author_name: '', author_link: '' } },
        { value: 'change-servings', group: groups.details, label: __wprm( 'Change servings' ), default: { servings: '', servings_unit: '', servings_unit_plural: '' } },
        { value: 'recalculate-time', group: groups.details, label: __wprm( 'Recalculate total time' ), hint: __wprm( 'Prep, cook and custom time added up' ), describe: __wprm( 'Sets each recipe’s total time to its prep, cook and custom time added up.' ), button: [ __wprm( 'Recalculate 1 recipe' ), __wprm( 'Recalculate %count% recipes' ) ], default: false },
        { value: 'add-equipment', group: groups.details, label: __wprm( 'Add equipment' ), default: { amount: '', name: '', notes: '' } },
    );

    if ( wprm_admin.addons.premium ) {
        actionOptions.push(      
            { value: 'custom-nutrition-ingredient', group: groups.nutrition, label: __wprm( 'Save as custom nutrition ingredients' ), hint: __wprm( 'Each recipe’s nutrition facts, to use as an ingredient in other recipes' ), describe: __wprm( 'Saves each recipe’s nutrition facts as a custom nutrition ingredient with the recipe’s name, to use in other recipes.' ), button: [ __wprm( 'Save 1 ingredient' ), __wprm( 'Save %count% ingredients' ) ], default: false },
        );

        if ( wprm_admin.settings.ai_assistant_enabled ) {
            actionOptions.push(
                { value: 'ai-nutrition-review', group: groups.nutrition, label: __wprm( 'Review nutrition with AI' ), hint: __wprm( 'Starts a review batch in the AI Assistant' ), describe: __wprm( 'Starts a review batch in the AI Assistant and links to its review queue.' ), button: [ __wprm( 'Review 1 recipe' ), __wprm( 'Review %count% recipes' ) ], default: false, required: 'elite' },
                { value: 'ai-unit-conversion-review', group: groups.units, label: __wprm( 'Review unit conversion with AI' ), hint: __wprm( 'Starts a review batch in the AI Assistant' ), describe: __wprm( 'Starts a review batch in the AI Assistant and links to its review queue.' ), button: [ __wprm( 'Review 1 recipe' ), __wprm( 'Review %count% recipes' ) ], default: false, required: 'elite' },
            );
        }
    }
    if ( wprm_admin.addons.pro ) {
        actionOptions.push(      
            { value: 'switch-unit-system', group: groups.units, label: __wprm( 'Swap units with the converted ones' ), hint: __wprm( 'Each ingredient’s amount and unit trade places with its converted ones. The unit system label stays.' ), describe: __wprm( 'Each ingredient’s amount and unit trade places with its converted ones; ingredients without converted ones stay as they are. The unit system label stays.' ), button: [ __wprm( 'Swap units in 1 recipe' ), __wprm( 'Swap units in %count% recipes' ) ], default: false },
            { value: 'change-unit-system', group: groups.units, label: __wprm( 'Change the unit system label' ), hint: __wprm( 'Says which system the ingredients are in. The ingredients stay as they are.' ), default: 'default' },
        );
    }

    // Default options (part 2).
    actionOptions.push(
        { value: 'add-to-list', group: groups.share, label: __wprm( 'Add to a roundup list' ), default: '' },
        { value: 'export', group: groups.share, label: __wprm( 'Export' ), hint: __wprm( 'As a file you can import on another site' ), button: [ __wprm( 'Export 1 recipe' ), __wprm( 'Export %count% recipes' ) ], default: { type: 'recipe', user_ratings: false }, required: 'premium' },
        trashDays
            ? { value: 'delete', label: __wprm( 'Move to trash' ), hint: formatText( __wprm( 'Can be restored from the trash for %count% days' ), { count: trashDays } ), describe: formatText( __wprm( 'Moves them to the trash, where they can be restored for %count% days.' ), { count: trashDays } ), button: [ __wprm( 'Move 1 recipe to the trash' ), __wprm( 'Move %count% recipes to the trash' ) ], warning: false, default: false }
            // Without a trash (EMPTY_TRASH_DAYS is 0), WordPress deletes them right away.
            : { value: 'delete', label: __wprm( 'Delete permanently' ), hint: __wprm( 'This site has no trash' ), describe: __wprm( 'This site has no trash, so they are deleted right away.' ), button: [ __wprm( 'Delete 1 recipe' ), __wprm( 'Delete %count% recipes' ) ], default: false },
    );

    if ( wprm_admin.settings.print_access_allowed ) {
        actionOptions.splice( actionOptions.length - 2, 0, { value: 'print', group: groups.share, label: __wprm( 'Print' ), describe: __wprm( 'Opens them on one page, ready to print.' ), button: [ __wprm( 'Print 1 recipe' ), __wprm( 'Print %count% recipes' ) ], default: false } );
    }

    return (
        <>
            <ActionChoices options={ actionOptions } value={ selectedAction } onSelect={ props.onSelectAction } />
            {
                selectedAction && false !== props.action.options
                &&
                <Fragment>
                    <div className="wprm-admin-modal-bulk-edit-options">
                        {
                            'change-status' === selectedAction
                            &&
                            <FieldRadio
                                id="status"
                                options={ statusOptions }
                                value={props.action.options}
                                onChange={(value) => {
                                    const newAction = {
                                        ...props.action,
                                        options: value,
                                    }
                
                                    props.onActionChange(newAction);
                                }}
                            />
                        }
                        {
                            'change-password' === selectedAction
                            &&
                            <FieldText
                                name="password"
                                placeholder={ __wprm( 'Password' ) }
                                value={ props.action.options }
                                onChange={ (value) => {
                                    const newAction = {
                                        ...props.action,
                                        options: value,
                                    }
                
                                    props.onActionChange(newAction);
                                }}
                            />
                        }
                        {
                            'change-language' === selectedAction
                            &&
                            <FieldRadio
                                id="language"
                                options={ Object.values( wprm_admin_manage.multilingual.languages ) }
                                value={props.action.options}
                                onChange={(value) => {
                                    const newAction = {
                                        ...props.action,
                                        options: value,
                                    }
                
                                    props.onActionChange(newAction);
                                }}
                            />
                        }
                        {
                            'change-post-author' === selectedAction
                            &&
                            <FieldDropdown
                                options={
                                    wprm_admin_manage.authors.map( ( author ) => {
                                        return {
                                            value: author.data.ID,
                                            label: `${author.data.ID}${ author.data.display_name ? ` - ${ author.data.display_name }` : '' }`,
                                        }
                                    })
                                }
                                value={ props.action.options }
                                onChange={ (author) => {
                                    const newAction = {
                                        ...props.action,
                                        options: author,
                                    }
                                    props.onActionChange(newAction);
                                }}
                                width={ 300 }
                                custom={{
                                    'aria-label': __wprm( 'Post Author' ),
                                    maxMenuHeight: 150,
                                }}
                            />
                        }
                        {
                            'change-type' === selectedAction
                            &&
                            <FieldRadio
                                id="type"
                                options={ [
                                    { value: 'food', label: __wprm( 'Food Recipe' ) },
                                    { value: 'howto', label: __wprm( 'How-to Instructions' ) },
                                    { value: 'other', label: __wprm( 'Other (no metadata)' ) },
                                ] }
                                value={props.action.options}
                                onChange={(value) => {
                                    const newAction = {
                                        ...props.action,
                                        options: value,
                                    }
                
                                    props.onActionChange(newAction);
                                }}
                            />
                        }
                        {
                            'change-author' === selectedAction
                            &&
                            <Fragment>
                                <FieldDropdown
                                    options={ wprm_admin_modal.options.author.filter( ( author ) => 'same' !== author.actual ) }
                                    value={ props.action.options.author }
                                    onChange={ (author) => {
                                        const newAction = {
                                            ...props.action,
                                            options: {
                                                author,
                                                author_name: '',
                                                author_link: '',
                                            }
                                        }
                                        props.onActionChange(newAction);
                                    }}
                                    width={ 300 }
                                    custom={{
                                        'aria-label': __wprm( 'Author' ),
                                        maxMenuHeight: 150,
                                    }}
                                />
                                {
                                    'custom' === wprm_admin_modal.options.author.find((option) => option.value === props.action.options.author ).actual
                                    &&
                                    <Fragment>
                                        &nbsp;
                                        <FieldText
                                            name="author-name"
                                            placeholder={ __wprm( 'Author Name' ) }
                                            value={ props.action.options.author_name }
                                            onChange={ (author_name) => {
                                                const newAction = {
                                                    ...props.action,
                                                    options: {
                                                        ...props.action.options,
                                                        author_name,
                                                    }
                                                }
                                                props.onActionChange(newAction);
                                            }}
                                        />
                                        &nbsp;
                                        <FieldText
                                            name="author-link"
                                            placeholder="https://bootstrapped.ventures"
                                            type="url"
                                            value={ props.action.options.author_link }
                                            onChange={ (author_link) => {
                                                const newAction = {
                                                    ...props.action,
                                                    options: {
                                                        ...props.action.options,
                                                        author_link,
                                                    }
                                                }
                                                props.onActionChange(newAction);
                                            }}
                                        />
                                    </Fragment>
                                }
                            </Fragment>
                        }
                        {
                            'change-servings' === selectedAction
                            &&
                            <FieldContainer id="servings">
                                <FieldText
                                    placeholder="4"
                                    type="number"
                                    value={ 0 != props.action.options.servings ? props.action.options.servings : '' }
                                    onChange={ (servings) => {
                                        const newAction = {
                                            ...props.action,
                                            options: {
                                                ...props.action.options,
                                                servings,
                                            }
                                        }
                                        props.onActionChange(newAction);
                                    }}
                                />
                                {
                                    showServingsUnitForms
                                    ?
                                    <Fragment>
                                        <span className="wprm-admin-modal-field-servings-unit-form">
                                            { servingsUnitField( 'servings_unit', __wprm( 'person' ) ) }
                                            <span className="wprm-admin-modal-field-servings-unit-form-label">{ __wprm( 'Singular (1 serving)' ) }</span>
                                        </span>
                                        <span className="wprm-admin-modal-field-servings-unit-form">
                                            { servingsUnitField( 'servings_unit_plural', __wprm( 'people' ) ) }
                                            <span className="wprm-admin-modal-field-servings-unit-form-label">{ __wprm( 'Plural (more than 1)' ) }</span>
                                        </span>
                                    </Fragment>
                                    :
                                    <span className="wprm-admin-modal-field-servings-unit-form">
                                        { servingsUnitField( 'servings_unit', __wprm( 'people' ) ) }
                                        {
                                            props.action.options.servings_unit
                                            &&
                                            <button
                                                type="button"
                                                className="button-link wprm-admin-modal-field-servings-unit-forms-toggle"
                                                onClick={ () => {
                                                    setShowServingsUnitForms( true );

                                                    // With more than 1 serving the unit typed so far is the plural, so move it there.
                                                    if ( ! typedServingsUnitIsSingular ) {
                                                        props.onActionChange( {
                                                            ...props.action,
                                                            options: {
                                                                ...props.action.options,
                                                                servings_unit: '',
                                                                servings_unit_plural: props.action.options.servings_unit,
                                                            },
                                                        } );
                                                        setFocusSingularServingsUnit( true );
                                                    }
                                                }}
                                            >+ { typedServingsUnitIsSingular ? __wprm( 'Plural form' ) : __wprm( 'Singular form' ) }</button>
                                        }
                                    </span>
                                }
                            </FieldContainer>
                        }
                        {
                            'add-equipment' === selectedAction
                            &&
                            <FieldContainer id="equipment">
                                <FieldText
                                    name="equipment-amount"
                                    placeholder="1"
                                    value={ props.action.options.amount }
                                    onChange={ (amount) => {
                                        const newAction = {
                                            ...props.action,
                                            options: {
                                                ...props.action.options,
                                                amount,
                                            }
                                        }
                                        props.onActionChange(newAction);
                                    }}
                                />
                                <FieldText
                                    name="equipment-name"
                                    placeholder={ __wprm( 'Pressure cooker' ) }
                                    value={ props.action.options.name }
                                    onChange={ (name) => {
                                        const newAction = {
                                            ...props.action,
                                            options: {
                                                ...props.action.options,
                                                name,
                                            }
                                        }
                                        props.onActionChange(newAction);
                                    }}
                                />
                                <FieldText
                                    name="equipment-notes"
                                    placeholder={ __wprm( 'optional notes' ) }
                                    value={ props.action.options.notes }
                                    onChange={ (notes) => {
                                        const newAction = {
                                            ...props.action,
                                            options: {
                                                ...props.action.options,
                                                notes,
                                            }
                                        }
                                        props.onActionChange(newAction);
                                    }}
                                />
                            </FieldContainer>
                        }
                        {
                            'user-rating' === selectedAction
                            &&
                            <FieldRadio
                                id="type"
                                options={ [
                                    { value: '0', label: __wprm( 'Remove rating by author' ) },
                                    { value: '1', label: __wprm( '1 star' ) },
                                    { value: '2', label: __wprm( '2 stars' ) },
                                    { value: '3', label: __wprm( '3 stars' ) },
                                    { value: '4', label: __wprm( '4 stars' ) },
                                    { value: '5', label: __wprm( '5 stars' ) },
                                ] }
                                value={props.action.options}
                                onChange={(value) => {
                                    const newAction = {
                                        ...props.action,
                                        options: value,
                                    }
                
                                    props.onActionChange(newAction);
                                }}
                            />
                        }
                        {
                            ( 'add-terms' === selectedAction || 'remove-terms' === selectedAction )
                            &&
                            <Fragment>
                                <FieldDropdown
                                    options={ taxonomyOptions }
                                    value={ props.action.options.taxonomy }
                                    onChange={ (taxonomy) => {
                                        const newAction = {
                                            ...props.action,
                                            options: {
                                                taxonomy,
                                                terms: [],
                                            }
                                        }
                                        props.onActionChange(newAction);
                                    }}
                                    width={ 200 }
                                    custom={{
                                        'aria-label': __wprm( 'Category Type' ),
                                        maxMenuHeight: 150,
                                    }}
                                />
                                &nbsp;
                                <FieldCategory
                                    id={ props.action.options.taxonomy }
                                    value={ props.action.options.terms }
                                    onChange={(terms) => {
                                        const newAction = {
                                            ...props.action,
                                            options: {
                                                taxonomy: props.action.options.taxonomy,
                                                terms,
                                            }
                                        }
                    
                                        props.onActionChange(newAction);
                                    }}
                                    custom={{
                                        'aria-label': __wprm( 'Categories' ),
                                        maxMenuHeight: 200,
                                    }}
                                />
                            </Fragment>
                        }
                        {
                            'change-unit-system' === selectedAction
                            &&
                            <FieldRadio
                                id="type"
                                options={ [
                                    {
                                        value: 'default',
                                        label: `${ __wprm( 'Use Default' ) } (${ wprm_admin_modal.unit_conversion.systems[ parseInt( wprm_admin_modal.unit_conversion.default_system ) ].label })`,
                                    },
                                    {
                                        value: '1',
                                        label: `${ __wprm( 'First Unit System' ) } (${ wprm_admin_modal.unit_conversion.systems[1].label })`,
                                    },
                                    {
                                        value: '2',
                                        label: `${ __wprm( 'Second Unit System' ) } (${ wprm_admin_modal.unit_conversion.systems[2].label })`,
                                    },
                                ] }
                                value={props.action.options}
                                onChange={(value) => {
                                    const newAction = {
                                        ...props.action,
                                        options: value,
                                    }
                
                                    props.onActionChange(newAction);
                                }}
                            />
                        }
                        {
                            'add-to-list' === selectedAction
                            &&
                            <SelectList
                                aria-label={ __wprm( 'Roundup Lists' ) }
                                value={ props.action.options }
                                onValueChange={(list) => {
                                    const newAction = {
                                        ...props.action,
                                        options: list ? list : '',
                                    }
                
                                    props.onActionChange(newAction);
                                }}
                                options={[]}
                            />
                        }
                        {
                            'export' === selectedAction
                            &&
                            <Fragment>
                                <FieldRadio
                                    id="type"
                                    options={ [
                                        { value: 'recipe', label: __wprm( 'Recipes only' ) },
                                        { value: 'with_parent', label: __wprm( 'Recipes with their parent post' ) },
                                    ] }
                                    value={props.action.options.type}
                                    onChange={(value) => {
                                        const newAction = {
                                            ...props.action,
                                            options: {
                                                ...props.action.options,
                                                type: value,
                                            },
                                        }
                    
                                        props.onActionChange(newAction);
                                    }}
                                />
                                <label className="wprm-admin-modal-bulk-edit-checkbox">
                                    <FieldCheckbox
                                        value={ props.action.options.user_ratings }
                                        onChange={ (user_ratings) => {
                                            const newAction = {
                                                ...props.action,
                                                options: {
                                                    ...props.action.options,
                                                    user_ratings,
                                                },
                                            }
                        
                                            props.onActionChange(newAction);
                                        }}
                                    />
                                    <span className="wprm-admin-modal-bulk-edit-action-text">
                                        <span>{ __wprm( 'Include User Ratings' ) }</span>
                                        <span className="wprm-admin-modal-bulk-edit-action-hint">{ __wprm( 'With the date and IP address of every rating, and the email address of users who were logged in' ) }</span>
                                    </span>
                                </label>
                            </Fragment>
                        }
                    </div>
                </Fragment>
            }
        </>
    );
}
export default ActionsRecipe;
