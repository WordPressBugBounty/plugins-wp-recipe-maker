import { __wprm } from 'Shared/Translations';

// Label, reason, and the same section/field address as the recipe editor.
export const fields = {
    broken: [ __wprm( 'Posts with missing recipe cards' ), __wprm( 'A linked recipe was deleted or moved to the trash. Restore it or replace its block in the post.' ) ],
    name: [ __wprm( 'Missing recipe name' ), __wprm( 'Give the recipe a name so readers can recognize it.' ), 'general', 'name' ],
    image: [ __wprm( 'Missing recipe photo' ), __wprm( 'Choose a photo of the finished dish for the recipe card.' ), 'general', 'photo' ],
    instructions: [ __wprm( 'No instructions' ), __wprm( 'Add the steps readers need to follow.' ), 'instructions' ],
    ingredients: [ __wprm( 'No ingredients or materials' ), __wprm( 'Check what readers need before they start.' ), 'ingredients' ],
    empty_step: [ __wprm( 'Empty instruction step' ), __wprm( 'Fill in the blank step or remove it to keep the numbering right.' ), 'instructions' ],
    multiple: [ __wprm( 'Recipe in several posts' ), __wprm( 'Edits affect every copy of the card. Check the posts before making changes.' ) ],
    duplicate: [ __wprm( 'Recipes with the same name' ), __wprm( 'Compare these recipes. Different versions of a dish can share a name.' ) ],
    crops: [ __wprm( 'Check photo sizes' ), __wprm( 'Some photo crops are missing from the media library. Check the original size before regenerating thumbnails.' ), 'general', 'photo' ],
    servings: [ __wprm( 'Missing servings' ), __wprm( 'Help readers plan quantities and adjust the recipe.' ), 'general', 'servings' ],
    times: [ __wprm( 'Missing time' ), __wprm( 'Add the total time or the prep and cook times.' ), 'times' ],
    summary: [ __wprm( 'Missing summary' ), __wprm( 'Describe the dish in a sentence or two.' ), 'general', 'summary' ],
    image_size: [ __wprm( 'Small recipe photo' ), __wprm( 'Consider a photo at least 1,200 pixels wide for larger previews.' ), 'general', 'photo' ],
    howto_image: [ __wprm( 'Missing how-to photo' ), __wprm( 'Show readers what the finished project looks like.' ), 'general', 'photo' ],
    equipment: [ __wprm( 'Missing equipment' ), __wprm( 'List any tools readers will need.' ), 'equipment' ],
    notes: [ __wprm( 'Missing notes' ), __wprm( 'Add any tips or substitutions worth sharing.' ), 'notes' ],
    cost: [ __wprm( 'Missing estimated cost' ), __wprm( 'Give readers an idea of the budget for this project.' ), 'general', 'cost' ],
    course: [ __wprm( 'Missing course' ), __wprm( 'Group recipes by course.' ), 'categories', 'course' ],
    cuisine: [ __wprm( 'Missing cuisine' ), __wprm( 'Choose a cuisine where it fits.' ), 'categories', 'cuisine' ],
    keyword: [ __wprm( 'Missing keywords' ), __wprm( 'Add useful search terms for this recipe.' ), 'categories', 'keyword' ],
    calories: [ __wprm( 'Missing calories' ), __wprm( 'Add calories per serving if you publish nutrition information.' ), 'nutrition', 'calories' ],
};

// The report is about published, editable recipes. The older SEO filter also
// covers drafts and uses different criteria. Keep both filters available.
const columns = {
    name: 'name', image: 'image', instructions: 'instructions', ingredients: 'ingredient',
    empty_step: 'instructions', multiple: 'parent_post', duplicate: 'name', crops: 'image',
    servings: 'servings', times: 'total_time', summary: 'summary', image_size: 'image',
    howto_image: 'image', equipment: 'equipment', notes: 'notes', cost: 'cost',
    course: 'tag_course', cuisine: 'tag_cuisine', keyword: 'tag_keyword', calories: 'nutrition_calories',
};

export const archiveOptions = Object.keys( columns ).map( value => ( { value, label: fields[ value ][0] } ) );

export const openArchiveCheck = ( [ key, value ] ) => {
    if ( 'recipe_check' !== key || ! Object.prototype.hasOwnProperty.call( columns, value ) ) {
        return null;
    }
    return {
        view: 'all',
        filters: [ { id: key, value } ],
        columns: [ 'name', columns[ value ], 'parent_post', 'rating', 'date' ],
    };
};

export const activeCheck = filters => {
    const filter = filters.find( entry => 'recipe_check' === entry.id );
    return filter && archiveOptions.some( option => option.value === filter.value ) ? fields[ filter.value ] : null;
};
