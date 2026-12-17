import Placeholder from '../shared/Placeholder';
import { EditActions, EditToolbar } from '../shared/EditControls';
import TemplateControl from '../shared/TemplateControl';
import '../../../css/blocks/recipe.scss';

const { __ } = wp.i18n;
const { registerBlockType } = wp.blocks;
const {
    Button,
    PanelBody,
} = wp.components;
const { Fragment, useState, useEffect } = wp.element;
const { select } = wp.data;

// Backwards compatibility.
let InspectorControls;
let useBlockProps;
if ( wp.hasOwnProperty( 'blockEditor' ) ) {
	InspectorControls = wp.blockEditor.InspectorControls;
	useBlockProps = wp.blockEditor.useBlockProps;
} else {
	InspectorControls = wp.editor.InspectorControls;
	useBlockProps = wp.blockEditor ? wp.blockEditor.useBlockProps : ( () => ( { className: '' } ) );
}

let ServerSideRender;
if ( wp.hasOwnProperty( 'serverSideRender' ) ) {
    ServerSideRender = wp.serverSideRender;
} else {
    ServerSideRender = wp.components.ServerSideRender;
}


// Template/site-editor hosts may not expose a containing post through core/editor.
const getUsagePostId = () => {
    const editor = select( 'core/editor' );
    return editor && 'function' === typeof editor.getCurrentPostId ? editor.getCurrentPostId() : 0;
};

registerBlockType( 'wp-recipe-maker/recipe', {
    apiVersion: 3,
    title: __( 'WPRM Recipe', 'wp-recipe-maker' ),
    description: __( 'Display a recipe box with recipe metadata.', 'wp-recipe-maker' ),
    icon: 'media-document',
    keywords: [ 'wprm', 'wp recipe maker' ],
    example: {
		attributes: {
            id: -1,
		},
	},
    category: 'wp-recipe-maker',
    supports: {
        html: false,
        align: true,
    },
    transforms: {
        from: [
            {
                type: 'shortcode',
                tag: 'wprm-recipe',
                attributes: {
                    id: {
                        type: 'number',
                        shortcode: ( { named: { id = '' } } ) => {
                            return parseInt( id.replace( 'id', '' ) );
                        },
                    },
                    template: {
                        type: 'string',
                        shortcode: ( { named: { template = '' } } ) => {
                            return template.replace( 'template', '' );
                        },
                    },
                },
            },
        ]
    },
    edit: (props) => {
        const { attributes, setAttributes } = props;
        const blockProps = useBlockProps();

        const modalCallback = ( recipe ) => {
            setAttributes({
                id: recipe.id,
                updated: Date.now(),
            });
        };

        // Whether there is a recipe this person can insert or duplicate (WPRM_Onboarding::has_usable_recipes()),
        // also after the first one is saved while the editor stays open (Api.recipe.save()).
        const readHasRecipes = () => ! wprm_admin.onboarding || false !== wprm_admin.onboarding.hasRecipes;
        const [ hasRecipes, setHasRecipes ] = useState( readHasRecipes );
        useEffect( () => {
            if ( hasRecipes ) {
                return;
            }
            const update = () => setHasRecipes( readHasRecipes() );
            window.addEventListener( 'wprm-has-recipes', update );
            return () => window.removeEventListener( 'wprm-has-recipes', update );
        }, [ hasRecipes ] );

        // The recipe editor for a new recipe, named after the post when the site wants that;
        // startFrom 'paste' opens it on "Paste your recipe".
        const openCreate = ( startFrom ) => {
            let args = {
                saveCallback: modalCallback,
            };
            if ( startFrom ) {
                args.startFrom = startFrom;
            }

            // Default recipe name to post title.
            if ( wprm_admin.settings.hasOwnProperty( 'recipe_name_from_post_title' ) && wprm_admin.settings.recipe_name_from_post_title ) {
                let recipe = JSON.parse( JSON.stringify( wprm_admin_modal.recipe ) );
                const editor = select( 'core/editor' );
                if ( editor && editor.getEditedPostAttribute ) {
                    recipe.name = editor.getEditedPostAttribute( 'title' );
                }

                args.recipe = recipe;
            }

            WPRM_Modal.open( 'recipe', args );
        };

        const openEdit = () => WPRM_Modal.open( 'recipe', {
            recipeId: attributes.id,
            usagePostId: getUsagePostId(),
            saveCallback: modalCallback,
        } );
        const openSelect = () => WPRM_Modal.open( 'select', {
            title: __( 'Insert existing recipe', 'wp-recipe-maker' ),
            button: __( 'Insert', 'wp-recipe-maker' ),
            fields: { recipe: {} },
            insertCallback: ( fields ) => modalCallback( fields.recipe ),
        } );
        const editLabel = __( 'Edit recipe', 'wp-recipe-maker' );

        return (
            <div { ...blockProps }>{
                attributes.id
                ?
                <Fragment>
                    <EditToolbar label={ editLabel } onEdit={ openEdit } />
                    <InspectorControls>
                        <PanelBody title={ __( 'Recipe details', 'wp-recipe-maker' ) }>
                            <p>{ __( 'Recipe ID', 'wp-recipe-maker' ) } <strong>{ attributes.id }</strong></p>
                            <TemplateControl
                                label={ __( 'Recipe template', 'wp-recipe-maker' ) }
                                value={ attributes.template }
                                onChange={ ( template ) => setAttributes( { template, updated: Date.now() } ) }
                            />
                            <EditActions label={ editLabel } onEdit={ openEdit } onReplace={ openSelect } />
                        </PanelBody>
                    </InspectorControls>
                    <ServerSideRender
                        block="wp-recipe-maker/recipe"
                        attributes={ attributes }
                    />
                </Fragment>
                :
                ! hasRecipes
                ?
                <Placeholder
                    title={ __( 'WPRM Recipe', 'wp-recipe-maker' ) }
                    description={ __( 'The recipe card for this post: ingredients, instructions, times.', 'wp-recipe-maker' ) }
                    footer={
                        wprm_admin.addons.premium
                        ? __( '"Insert existing recipe" and "Duplicate a recipe" appear here once the site has one.', 'wp-recipe-maker' )
                        : <Fragment>
                            { __( '"Insert existing recipe" appears here once the site has one.', 'wp-recipe-maker' ) } <span className="wprm-recipe-block-plan">{ __( '"Duplicate a recipe" comes with Premium', 'wp-recipe-maker' ) }</span>
                        </Fragment>
                    }
                >
                    <Button variant="primary" onClick={ () => openCreate() }>
                        { __( 'Create your first recipe', 'wp-recipe-maker' ) }
                    </Button>
                    <Button variant="secondary" onClick={ () => openCreate( 'paste' ) }>
                        { __( 'Paste recipe text', 'wp-recipe-maker' ) }
                    </Button>
                </Placeholder>
                :
                <Placeholder
                    title={ __( 'WPRM Recipe', 'wp-recipe-maker' ) }
                    description={ __( 'Add a recipe card with ingredients, instructions and times.', 'wp-recipe-maker' ) }
                >
                    <Button variant="primary" onClick={ () => openCreate() }>
                        { __( 'Create recipe', 'wp-recipe-maker' ) }
                    </Button>
                    <Button variant="secondary" onClick={ openSelect }>
                        { __( 'Insert existing recipe', 'wp-recipe-maker' ) }
                    </Button>
                    {
                        wprm_admin.addons.premium
                        &&
                        <Button
                            variant="tertiary"
                            onClick={ () => {
                                WPRM_Modal.open( 'select', {
                                    title: __( 'Duplicate a recipe', 'wp-recipe-maker' ),
                                    button: __( 'Duplicate', 'wp-recipe-maker' ),
                                    fields: {
                                        recipe: {},
                                    },
                                    nextStepCallback: ( fields ) => {
                                        WPRM_Modal.open( 'recipe', {
                                            recipeId: fields.recipe.id,
                                            cloneRecipe: true,
                                            saveCallback: modalCallback,
                                        }, true );
                                    },
                                } );
                            }}>
                            { __( 'Duplicate a recipe', 'wp-recipe-maker' ) }
                        </Button>
                    }
                </Placeholder>
            }</div>
        )
    },
    save: (props) => {
        const { attributes } = props;

        if ( attributes.id ) {
            return `[wprm-recipe id="${props.attributes.id}"]`;
        } else {
            return null;
        }
    },
    deprecated: [
        {
            attributes: {
                id: {
                    type: 'number',
                    default: 0,
                },
                template: {
                    type: 'string',
                    default: '',
                },
                updated: {
                    type: 'number',
                    default: 0,
                },
            },
            save: (props) => {
                return null;
            },
        }
    ],
} );