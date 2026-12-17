import Placeholder from '../shared/Placeholder';
import { EditActions, EditToolbar } from '../shared/EditControls';

const { __ } = wp.i18n;
const { registerBlockType } = wp.blocks;
const {
    Button,
    PanelBody,
} = wp.components;
const { Fragment } = wp.element;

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

registerBlockType( 'wp-recipe-maker/list', {
    apiVersion: 3,
    title: __( 'WPRM Roundup List', 'wp-recipe-maker' ),
    description: __( 'Display a recipe roundup list with optional itemlist metadata.', 'wp-recipe-maker' ),
    icon: 'list-view',
    keywords: [ 'wprm', 'wp recipe maker' ],
    category: 'wp-recipe-maker',
    supports: {
        html: false,
        align: true,
    },
    transforms: {
        from: [
            {
                type: 'shortcode',
                tag: 'wprm-list',
                attributes: {
                    id: {
                        type: 'number',
                        shortcode: ( { named: { id = '' } } ) => {
                            return parseInt( id.replace( 'id', '' ) );
                        },
                    },
                },
            },
        ]
    },
    edit: (props) => {
        const { attributes, setAttributes } = props;
        const blockProps = useBlockProps();

        const modalCallback = ( list ) => {
            setAttributes({
                id: list.id,
                updated: Date.now(),
            });
        };

        const openCreate = () => WPRM_Modal.open( 'list', { saveCallback: modalCallback } );
        const openEdit = () => WPRM_Modal.open( 'list', {
            listId: attributes.id,
            saveCallback: modalCallback,
        } );
        const openSelect = () => WPRM_Modal.open( 'select', {
            title: __( 'Insert existing list', 'wp-recipe-maker' ),
            button: __( 'Insert', 'wp-recipe-maker' ),
            type: 'list',
            insertCallback: ( fields ) => modalCallback( fields.list ),
        } );
        const editLabel = __( 'Edit list', 'wp-recipe-maker' );

        return (
            <div { ...blockProps }>{
                attributes.id
                ?
                <Fragment>
                    <EditToolbar label={ editLabel } onEdit={ openEdit } />
                    <InspectorControls>
                        <PanelBody title={ __( 'List details', 'wp-recipe-maker' ) }>
                            <p>{ __( 'List ID', 'wp-recipe-maker' ) } <strong>{ attributes.id }</strong></p>
                            <EditActions label={ editLabel } onEdit={ openEdit } onReplace={ openSelect } />
                        </PanelBody>
                    </InspectorControls>
                    <ServerSideRender
                        block="wp-recipe-maker/list"
                        attributes={ attributes }
                    />
                </Fragment>
                :
                <Placeholder
                    title={ __( 'WPRM Roundup list', 'wp-recipe-maker' ) }
                    description={ __( 'Group several recipes in one reusable list.', 'wp-recipe-maker' ) }
                >
                    <Button variant="primary" onClick={ openCreate }>
                        { __( 'Create list', 'wp-recipe-maker' ) }
                    </Button>
                    <Button variant="secondary" onClick={ openSelect }>
                        { __( 'Insert existing list', 'wp-recipe-maker' ) }
                    </Button>
                    {
                        wprm_admin.addons.premium
                        &&
                        <Button
                            variant="tertiary"
                            onClick={ () => {
                                WPRM_Modal.open( 'select', {
                                    title: __( 'Duplicate a list', 'wp-recipe-maker' ),
                                    button: __( 'Duplicate', 'wp-recipe-maker' ),
                                    type: 'list',
                                    nextStepCallback: ( fields ) => {
                                        WPRM_Modal.open( 'list', {
                                            listId: fields.list.id,
                                            cloneList: true,
                                            saveCallback: modalCallback,
                                        }, true );
                                    },
                                } );
                            }}>
                            { __( 'Duplicate a list', 'wp-recipe-maker' ) }
                        </Button>
                    }
                </Placeholder>
            }</div>
        )
    },
    save: (props) => {
        const { attributes } = props;

        if ( attributes.id ) {
            return `[wprm-list id="${props.attributes.id}"]`;
        } else {
            return null;
        }
    },
} );