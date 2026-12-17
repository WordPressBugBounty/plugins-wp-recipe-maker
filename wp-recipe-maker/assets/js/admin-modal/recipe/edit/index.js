import React from 'react';

import Shell from '../shell/Shell';

/**
 * The recipe editor. Recipe (recipe/index.js) owns the recipe, history and saving; the shell
 * renders the editor around the sections in the registry (recipe/registry).
 */
const EditRecipe = ( props ) => <Shell { ...props } />;

export default EditRecipe;
