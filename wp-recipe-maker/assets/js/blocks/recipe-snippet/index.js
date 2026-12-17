import TemplateControl from '../shared/TemplateControl';
import Placeholder from '../shared/Placeholder';

const { __ } = wp.i18n;
const { registerBlockType } = wp.blocks;
const {
    PanelBody,
} = wp.components;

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

registerBlockType( 'wp-recipe-maker/recipe-snippet', {
    apiVersion: 3,
    title: __( 'Recipe Snippet', 'wp-recipe-maker' ),
    description: __( 'Displays the recipe snippet template. Usually used for a Jump to Recipe button at the top of the post content.', 'wp-recipe-maker' ),
    icon: 'button',
    keywords: [],
    example: {
		attributes: {
            id: -1,
		},
	},
    category: 'wp-recipe-maker',
    supports: {
		html: false,
    },
    transforms: {
        from: [
            {
                type: 'shortcode',
                tag: 'wprm-recipe-snippet',
                attributes: {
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

        return (
            <div { ...blockProps }>
                <InspectorControls>
                    <PanelBody title={ __( 'Recipe snippet', 'wp-recipe-maker' ) }>
                        <TemplateControl
                            label={ __( 'Snippet template', 'wp-recipe-maker' ) }
                            value={ attributes.template }
                            onChange={ (template) => setAttributes({
                                template,
                            }) }
                        />
                    </PanelBody>
                </InspectorControls>
                <ServerSideRender
                    block="wp-recipe-maker/recipe-snippet"
                    attributes={ attributes }
                    EmptyResponsePlaceholder={ () => (
                        <Placeholder
                            title={ __( 'Recipe snippet', 'wp-recipe-maker' ) }
                            description={ __( 'The snippet uses the first recipe on this page.', 'wp-recipe-maker' ) }
                        />
                    ) }
                />
            </div>
        )
    },
    save: (props) => {
        return null;
    },
} );