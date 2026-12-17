const { __ } = wp.i18n;
const { BlockControls } = wp.blockEditor || wp.editor;
const { Button, ToolbarGroup, ToolbarButton } = wp.components;

export function EditToolbar( { label, onEdit } ) {
    return (
        <BlockControls>
            <ToolbarGroup>
                <ToolbarButton icon="edit" label={ label } onClick={ onEdit }>
                    { __( 'Edit', 'wp-recipe-maker' ) }
                </ToolbarButton>
            </ToolbarGroup>
        </BlockControls>
    );
}

export function EditActions( { label, onEdit, onReplace } ) {
    return (
        <div className="wprm-block-actions">
            <Button variant="secondary" onClick={ onEdit }>{ label }</Button>
            { onReplace && <Button variant="tertiary" onClick={ onReplace }>{ __( 'Replace', 'wp-recipe-maker' ) }</Button> }
        </div>
    );
}
