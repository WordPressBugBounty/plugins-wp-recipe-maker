const { __ } = wp.i18n;
const { SelectControl } = wp.components;

export default function TemplateControl( { label, value, onChange } ) {
    const templates = wprm_admin.recipe_templates.modern;
    const options = [ { label: __( 'Use default from settings', 'wp-recipe-maker' ), value: '' } ];

    for ( const slug in templates ) {
        if ( ! templates[ slug ].premium || wprm_admin.addons.premium ) {
            options.push( { value: slug, label: templates[ slug ].name } );
        }
    }

    return <SelectControl label={ label } value={ value } options={ options } onChange={ onChange } />;
}
