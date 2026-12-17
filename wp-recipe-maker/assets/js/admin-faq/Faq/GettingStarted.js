import React, { Fragment } from 'react';
import { __wprm } from 'Shared/Translations';
import Accordion from '../General/Accordion';
import { createRecipeHere, help } from '../help/shared';

const GettingStarted = () => {
    const { can } = help();
    return (
        <Accordion
            items={[
                {
                    header: __wprm( 'How do I translate recipes or use multiple languages?' ),
                    content: <Fragment>
                        <p>
                            { __wprm( 'We follow WordPress standards to make sure all text in WP Recipe Maker can be translated to fit your needs. Learn more here:' ) }
                        </p>
                        <ul>
                            <li><a href="https://help.bootstrapped.ventures/article/128-translating-text-in-the-plugin" target="_blank" rel="noopener noreferrer">{ __wprm( 'Translating any text in WP Recipe Maker' ) }</a></li>
                            <li><a href="https://help.bootstrapped.ventures/article/132-how-to-use-this-for-a-multilingual-blog" target="_blank" rel="noopener noreferrer">{ __wprm( 'Using WPRM on a multilingual website' ) }</a></li>
                        </ul>
                    </Fragment>
                },{
                    header: __wprm( 'Can I paste a recipe from Word or Google Docs?' ),
                    content: <Fragment>
                        <p>
                            { __wprm( 'If you already have your recipes in another document, filling in all the individual fields can be a bit tedious. Paste the whole recipe instead.' ) }
                        </p>
                        <p>
                            { __wprm( 'In the recipe editor, choose' ) } <strong>{ __wprm( 'Paste your recipe' ) }</strong> { __wprm( 'at the top. The recipe is sorted into its name, ingredients, steps and other fields, and you check the result before it goes in.' ) }
                        </p>
                        { can.createRecipes && can.createPosts && <button type="button" className="button" onClick={ () => createRecipeHere( { startFrom: 'paste' } ) }>{ __wprm( 'Paste a recipe' ) }</button> }
                        <ul>
                            <li><a href="https://help.bootstrapped.ventures/article/70-import-recipe-from-text" target="_blank" rel="noopener noreferrer">{ __wprm( 'Learn more about pasting a recipe' ) }</a></li>
                        </ul>
                    </Fragment>
                },{
                    header: __wprm( 'What recipe metadata does Google need?' ),
                    content: <Fragment>
                        <p>
                            { __wprm( 'An important reason for using a recipe plugin is to have it' ) } <strong>{ __wprm( 'automatically add the recipe metadata that Google wants to see' ) }</strong>.
                        </p>
                        <p>
                            { __wprm( 'The recipe details for Google are added as soon as a recipe is in a post. To show as a recipe result in Google, some fields have to be filled in: the checks next to the recipe and the SEO column on' ) } <em>{ __wprm( 'WP Recipe Maker > Manage' ) }</em> { __wprm( 'say what is still missing.' ) }
                        </p>
                        <ul>
                            <li><a href="https://help.bootstrapped.ventures/article/51-recipe-metadata-for-seo" target="_blank" rel="noopener noreferrer">{ __wprm( 'Learn more about Recipe Metadata for SEO' ) }</a></li>
                            <li><a href="https://help.bootstrapped.ventures/article/74-recipe-metadata-checker" target="_blank" rel="noopener noreferrer">{ __wprm( 'Using the Recipe Metadata Checker' ) }</a></li>
                        </ul>
                    </Fragment>
                },{
                    header: __wprm( 'How do I create a recipe roundup?' ),
                    content: <Fragment>
                        <p>
                            { __wprm( 'WP Recipe Maker can also be used for recipe roundup posts (for example "Easy Valentine\'s Day Menu" or "10 Scary Halloween Recipes"),' ) } <strong>{ __wprm( 'linking to both recipes on your own website and external websites' ) }</strong>.
                        </p>
                        <p>
                            { __wprm( 'A great reason to use WPRM for these posts is that it automatically includes the' ) } <strong>{ __wprm( 'ItemList metadata Google needs for carousel display' ) }</strong>.
                        </p>
                        <ul>
                            <li><a href="https://help.bootstrapped.ventures/article/182-itemlist-metadata-for-recipe-roundup-posts" target="_blank" rel="noopener noreferrer">{ __wprm( 'Learn about the recipe roundup feature' ) }</a></li>
                        </ul>
                    </Fragment>
                }
            ]}
        />
    );
}
export default GettingStarted;
