import TemplateControl from '../shared/TemplateControl';
import { EditActions } from '../shared/EditControls';

const { __ } = wp.i18n;
const {
    PanelBody,
    TextControl,
    TextareaControl,
} = wp.components;
const { compose } = wp.compose;
const { withSelect, withDispatch } = wp.data;

// Backwards compatibility.
let InspectorControls;
if ( wp.hasOwnProperty( 'blockEditor' ) ) {
	InspectorControls = wp.blockEditor.InspectorControls;
} else {
	InspectorControls = wp.editor.InspectorControls;
}

function Sidebar( props ) {
    const { attributes, setAttributes, name, onChangeName, description, onChangeDescription, recipeRoundupCount, onEdit } = props;

    return (
        <InspectorControls>
            <PanelBody title={ __( 'Roundup item', 'wp-recipe-maker' ) }>
                { !! attributes.id && <p>{ __( 'Recipe ID', 'wp-recipe-maker' ) } <strong>{ attributes.id }</strong></p> }
                { !! attributes.link && <p className="wprm-block-link">{ attributes.link }</p> }
                <TemplateControl
                    label={ __( 'Recipe template', 'wp-recipe-maker' ) }
                    value={ attributes.template }
                    onChange={ ( template ) => setAttributes( { template } ) }
                />
                <EditActions label={ __( 'Edit roundup item', 'wp-recipe-maker' ) } onEdit={ onEdit } />
            </PanelBody>
            { props.meta &&
                <PanelBody title={ __( 'Roundup details', 'wp-recipe-maker' ) }>
                    <p>{ __( 'These details apply to all roundup items in this post.', 'wp-recipe-maker' ) }</p>
                    <TextControl
                        label={ __( 'Name', 'wp-recipe-maker' ) }
                        value={ name || '' }
                        onChange={ onChangeName }
                    />
                    <TextareaControl
                        label={ __( 'Description', 'wp-recipe-maker' ) }
                        value={ description || '' }
                        onChange={ onChangeDescription }
                    />
                    <p>{ __( 'Roundup items', 'wp-recipe-maker' ) } <strong>{ recipeRoundupCount }</strong></p>
                    <a href="https://help.bootstrapped.ventures/article/182-itemlist-metadata-for-recipe-roundup-posts" target="_blank" rel="noopener noreferrer">
                        { __( 'Learn about roundup metadata', 'wp-recipe-maker' ) }
                    </a>
                </PanelBody>
            }
        </InspectorControls>
    );
}

const applyWithSelect = withSelect( ( select, ownProps ) => {
    const editor = select( 'core/editor' );
    const meta = editor && editor.getEditedPostAttribute && editor.getEditedPostAttribute( 'meta' );
    if ( ! meta ) {
        return { meta: null };
    }
    const { getGlobalBlockCount } = select( 'core/block-editor' );

    const nameMeta = meta['wprm-recipe-roundup-name'];
    const name = nameMeta instanceof Array ? nameMeta[0] : nameMeta;

    const descriptionMeta = meta['wprm-recipe-roundup-description'];
    const description = descriptionMeta instanceof Array ? descriptionMeta[0] : descriptionMeta;
    
    return {
        meta,
        name,
        description,
        recipeRoundupCount: getGlobalBlockCount( 'wp-recipe-maker/recipe-roundup-item' ),
    }
} );

const applyWithDispatch = withDispatch( ( dispatch, ownProps ) => {
    const editor = dispatch( 'core/editor' );
    if ( ! editor || ! editor.editPost ) {
        return {};
    }
    const { editPost } = editor;

    return {
        onChangeName: ( name ) => {
            let meta = {
                ...ownProps.meta,
            };
            meta['wprm-recipe-roundup-name'] = name;
            return editPost( { meta } );
        },
        onChangeDescription: ( description ) => {
            let meta = {
                ...ownProps.meta,
            };
            meta['wprm-recipe-roundup-description'] = description;
            return editPost( { meta } );
        },
    }
} );

export default compose(
    applyWithSelect,
    applyWithDispatch
)( Sidebar );
