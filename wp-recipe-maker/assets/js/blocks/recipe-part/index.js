import Placeholder from '../shared/Placeholder';

const { __ } = wp.i18n;
const { registerBlockType } = wp.blocks;
const {
    Button,
    PanelBody,
    TextControl,
    SelectControl,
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

// Keep the button mounted when Gutenberg selects the block on focus.
function EmptyPart( { attributes, partLabel, onChooseRecipe } ) {
    return (
        <Placeholder
            title={ partLabel
                ? <>{ __( 'Recipe part', 'wp-recipe-maker' ) } · { partLabel }</>
                : __( 'Recipe part', 'wp-recipe-maker' ) }
            description={ attributes.id
                ? __( 'No preview is available for this part. Choose another part in the block settings.', 'wp-recipe-maker' )
                : __( 'Use the first recipe on this page or select a specific recipe.', 'wp-recipe-maker' ) }
        >
            <Button variant="secondary" onClick={ onChooseRecipe }>
                { __( 'Select recipe', 'wp-recipe-maker' ) }
            </Button>
        </Placeholder>
    );
}

registerBlockType( 'wp-recipe-maker/recipe-part', {
    apiVersion: 3,
    title: __( 'Recipe Part', 'wp-recipe-maker' ),
    description: __( 'Display a specific recipe part', 'wp-recipe-maker' ),
    icon: 'shortcode',
    keywords: [],
    example: {
		attributes: {
            id: -1,
            part: 'recipe-name',
		},
	},
    category: 'wp-recipe-maker',
    supports: {
		html: false,
    },
    edit: (props) => {
        const { attributes, setAttributes } = props;
        const blockProps = useBlockProps();

        const partOptions = [
            { label: __( 'Add to collection button', 'wp-recipe-maker' ), value: 'recipe-add-to-collection' },
            { label: __( 'Adjustable servings', 'wp-recipe-maker' ), value: 'recipe-adjustable-servings' },
            { label: __( 'Author', 'wp-recipe-maker' ), value: 'recipe-author' },
            { label: __( 'Cost', 'wp-recipe-maker' ), value: 'recipe-cost' },
            { label: __( 'Counter', 'wp-recipe-maker' ), value: 'recipe-counter' },
            { label: __( 'Email share', 'wp-recipe-maker' ), value: 'recipe-email-share' },
            { label: __( 'Equipment', 'wp-recipe-maker' ), value: 'recipe-equipment' },
            { label: __( 'Facebook share', 'wp-recipe-maker' ), value: 'recipe-facebook-share' },
            { label: __( 'Grow.me button', 'wp-recipe-maker' ), value: 'recipe-grow.me' },
            { label: __( 'My Shopping Help button', 'wp-recipe-maker' ), value: 'recipe-my-shopping-help' },
            { label: __( 'Image', 'wp-recipe-maker' ), value: 'recipe-image' },
            { label: __( 'Ingredients', 'wp-recipe-maker' ), value: 'recipe-ingredients' },
            { label: __( 'Instructions', 'wp-recipe-maker' ), value: 'recipe-instructions' },
            { label: __( 'Media toggle', 'wp-recipe-maker' ), value: 'recipe-media-toggle' },
            { label: __( 'Name', 'wp-recipe-maker' ), value: 'recipe-name' },
            { label: __( 'Notes', 'wp-recipe-maker' ), value: 'recipe-notes' },
            { label: __( 'Pin button', 'wp-recipe-maker' ), value: 'recipe-pin' },
            { label: __( 'Rating', 'wp-recipe-maker' ), value: 'recipe-rating' },
            { label: __( 'Servings', 'wp-recipe-maker' ), value: 'recipe-servings' },
            { label: __( 'Summary', 'wp-recipe-maker' ), value: 'recipe-summary' },
            { label: __( 'Text share', 'wp-recipe-maker' ), value: 'recipe-text-share' },
            { label: __( 'Unit conversion', 'wp-recipe-maker' ), value: 'recipe-unit-conversion' },
            { label: __( 'Video', 'wp-recipe-maker' ), value: 'recipe-video' },
        ];

        const selectedPart = partOptions.find( ( option ) => option.value === attributes.part );
        const chooseRecipe = () => WPRM_Modal.open( 'select', {
            title: __( 'Select recipe', 'wp-recipe-maker' ),
            button: __( 'Select', 'wp-recipe-maker' ),
            fields: { recipe: { showFirst: true } },
            insertCallback: ( fields ) => setAttributes( { id: fields.recipe.id } ),
        } );

        return (
            <div { ...blockProps }>
                <InspectorControls>
                    <PanelBody title={ __( 'Recipe part', 'wp-recipe-maker' ) }>
                        <SelectControl
                            label={ __( 'Part to display', 'wp-recipe-maker' ) }
                            value={ attributes.part }
                            options={ partOptions }
                            onChange={ ( part ) => setAttributes( { part } ) }
                        />
                        <TextControl
                            label={ __( 'Recipe ID', 'wp-recipe-maker' ) }
                            help={ __( 'Leave blank to use the first recipe on the page.', 'wp-recipe-maker' ) }
                            value={ attributes.id || '' }
                            inputMode="numeric"
                            onChange={ ( id ) => setAttributes( { id: Math.max( 0, parseInt( id, 10 ) || 0 ) } ) }
                        />
                        <Button variant="secondary" onClick={ chooseRecipe }>
                            { __( 'Select recipe', 'wp-recipe-maker' ) }
                        </Button>
                    </PanelBody>
                </InspectorControls>
                <ServerSideRender
                    block="wp-recipe-maker/recipe-part"
                    attributes={ attributes }
                    EmptyResponsePlaceholder={ EmptyPart }
                    partLabel={ selectedPart && selectedPart.label }
                    onChooseRecipe={ chooseRecipe }
                />
            </div>
        )
    },
    save: (props) => {
        return null;
    },
} );
