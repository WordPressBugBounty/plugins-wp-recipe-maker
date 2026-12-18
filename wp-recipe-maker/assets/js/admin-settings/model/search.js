/**
 * Search (docs/plans/archive/20.0.0-settings-page.md, section 3.7). Covers every setting, also the ones
 * that wait for a switch, are paid or moved, with their names, descriptions, choices, ids,
 * section and chapter names and other words for the same thing; plus the things on this page
 * that are not settings, and settings that live on another screen.
 */
import { __wprm } from 'Shared/Translations';

const strip = ( text ) => String( text || '' ).replace( /<[^>]*>/g, ' ' );

/**
 * Lower case, without accents and punctuation. Letters and digits of every script stay, so a
 * translated page can be searched in its own language.
 *
 * @param {string} text Text.
 * @return {string}
 */
export const normalize = ( text ) => strip( text ).toLowerCase().normalize( 'NFD' ).replace( /[̀-ͯ]/g, '' ).replace( /[^\p{L}\p{N}%_\s-]/gu, ' ' ).replace( /\s+/g, ' ' ).trim();

/**
 * A word, without a plural "s", so "images" finds "image" and the other way around.
 *
 * @param {string} word Word.
 * @return {string}
 */
const stem = ( word ) => ( 3 < word.length && /[^s]s$/.test( word ) ? word.slice( 0, -1 ) : word );

/**
 * British spellings people type for the American words of the settings.
 */
const SPELLINGS = {
    colour: 'color',
    colours: 'colors',
    favourite: 'favorite',
    favourites: 'favorites',
    centre: 'center',
    grey: 'gray',
    customise: 'customize',
    optimise: 'optimize',
    behaviour: 'behavior',
};

/**
 * Words for one setting, per setting id: other words people use. Chapter keywords count for
 * every setting of the chapter.
 *
 * @return {Object}
 */
export const getSettingKeywords = () => ( {
    unit_conversion_system_1: [ 'us customary', 'imperial', 'cups' ],
    unit_conversion_system_2: [ 'metric', 'grams' ],
    rating_stars_style: [ 'stars', 'icon' ],
    print_show_recipe_image: [ 'photo', 'picture' ],
    metadata_pinterest_optout: [ 'nopin' ],
    post_type_structure: [ 'public', 'private', 'own address' ],
    recipe_css: [ 'css', 'custom css' ],
    features_custom_style: [ 'colors', 'colours' ],
    print_access: [ 'disable print', 'logged in' ],
    template_builtin_fonts: [ 'google fonts', 'typography' ],
    default_recipe_template_modern: [ 'card', 'design' ],
    abilities_exposure: [ 'mcp', 'chatgpt', 'claude', 'ai agent' ],
} );

/**
 * Things that are not settings but people look for here.
 *
 * `keywords` are extra words that make an item found. `phrases` are the hand-picked phrases
 * bloggers type when they mean exactly this place ("print button text", "move the image"): a
 * query that is one of them, or the item's name, puts the item first (see search()). Keep that
 * list short; a phrase that is also the name of a setting does not win over the setting.
 *
 * @param {Object} urls { tools, manage, manageRatings, templateEditor, importRecipes, healthCheck, collectedEmails, signupForm }.
 * @return {Array} [ { id, name, description, where, url, keywords, phrases } ]
 */
export const getElsewhere = ( urls = {} ) => [
    { id: 'template-editor', name: __wprm( 'Edit a recipe template' ), description: __wprm( 'Change what a template shows and how it looks in the Template Editor.' ), where: __wprm( 'Template Editor' ), url: urls.templateEditor, keywords: [ 'template', 'design', 'layout', 'print template', 'card', 'fonts', 'colors' ], phrases: [ 'template editor', 'edit template', 'recipe card colors', 'card colors', 'recipe card design', 'recipe card layout', 'change layout', 'font', 'recipe card font', 'change font', 'move the image', 'image position', 'hide nutrition', 'hide nutrition label', 'show nutrition', 'hide the image', 'remove the image' ] },
    { id: 'health-check', name: __wprm( 'Health Check' ), description: __wprm( 'Check the plugin and your recipes for problems.' ), where: __wprm( 'Tools' ), url: urls.healthCheck, keywords: [ 'health', 'problems', 'check', 'debug' ], phrases: [ 'find problems' ] },
    { id: 'tools', name: __wprm( 'Tools' ), description: __wprm( 'Find parent posts, fix ratings, export templates and more.' ), where: __wprm( 'Tools' ), url: urls.tools, keywords: [ 'parents', 'ratings', 'templates export', 'migrate', 'reset settings' ], phrases: [ 'find parents', 'find parent posts', 'fix ratings', 'recalculate ratings', 'export templates', 'import templates' ] },
    { id: 'manage', name: __wprm( 'Ingredients, units, glossary terms and nutrients' ), description: __wprm( 'Lists of everything your recipes use are on the Manage page.' ), where: __wprm( 'Manage' ), url: urls.manage, keywords: [ 'ingredients', 'units', 'glossary', 'nutrients', 'custom fields', 'taxonomies', 'categories', 'courses', 'cuisines' ], phrases: [ 'rename ingredient', 'merge ingredients', 'ingredient links', 'add glossary term', 'edit terms', 'rename term', 'merge terms', 'add course', 'add cuisine' ] },
    { id: 'manage-ratings', name: __wprm( 'Ratings readers left' ), description: __wprm( 'See, approve and delete the star ratings of your recipes on the Manage page.' ), where: __wprm( 'Manage' ), url: urls.manageRatings, keywords: [ 'ratings', 'stars', 'votes', 'reviews' ], phrases: [ 'delete rating', 'remove rating', 'delete ratings', 'manage ratings', 'see ratings', 'pending ratings', 'fake ratings' ] },
    { id: 'collected-emails', name: __wprm( 'Collected Emails' ), description: __wprm( 'Signup requests from readers, and how long this site keeps them.' ), where: __wprm( 'Manage' ), url: urls.collectedEmails, keywords: [ 'email', 'emails', 'newsletter', 'signups', 'subscribers', 'retention', 'keep', 'delete', 'uninstall', 'download', 'gdpr' ], phrases: [ 'download emails', 'export emails', 'subscribers', 'see signups' ] },
    { id: 'signup-form', name: __wprm( 'Newsletter signup form' ), description: __wprm( 'The wording, privacy links, colors and fonts of the signup form, with a live preview.' ), where: __wprm( 'Signup form' ), url: urls.signupForm, keywords: [ 'email', 'newsletter', 'signup', 'form', 'privacy', 'heading', 'button', 'colors', 'fonts', 'wording' ], phrases: [ 'signup form', 'newsletter form' ] },
    { id: 'button-texts', name: __wprm( 'Button texts on the recipe card' ), description: __wprm( 'The text of the Jump to Recipe, Print and other buttons, and labels like Ingredients and Instructions, are part of the recipe template: change them in the Template Editor.' ), where: __wprm( 'Template Editor' ), url: urls.templateEditor, keywords: [ 'button text', 'jump to recipe text', 'print button text', 'print recipe', 'jump to video', 'pin recipe', 'label', 'rename button', 'button label' ], phrases: [ 'button text', 'button texts', 'print button text', 'jump to recipe text', 'jump button text', 'change button text', 'rename button', 'button label', 'change label', 'change labels', 'rename ingredients heading', 'rename instructions heading' ] },
    { id: 'import-recipes', name: __wprm( 'Import recipes from another plugin' ), description: __wprm( 'Bring recipes over from another recipe plugin.' ), where: __wprm( 'Import Recipes' ), url: urls.importRecipes, keywords: [ 'import', 'migrate', 'tasty', 'mediavine', 'create' ], phrases: [ 'import recipes', 'import from another plugin', 'migrate recipes', 'switch plugin' ] },
];

/**
 * Build the search index.
 *
 * @param {Object} built    From buildChapters().
 * @param {Object} options  { urls, things: [ { id, chapter, name, description, keywords } ] }.
 * @return {Array} Entries: { type: setting|chapter|thing|elsewhere, id, chapter, section, name, text, words }
 */
export const buildIndex = ( built, options = {} ) => {
    const settingKeywords = getSettingKeywords();
    const entries = [];
    const chapters = [ ...built.headings.flatMap( ( heading ) => heading.chapters ), ...built.addOns, ...built.upgrade ];

    chapters.forEach( ( chapter ) => {
        const chapterWords = [ chapter.name, chapter.heading, ...( chapter.keywords || [] ) ].join( ' ' );
        entries.push( {
            type: 'chapter',
            id: chapter.slug,
            chapter: chapter.slug,
            name: normalize( chapter.name ),
            text: normalize( `${ chapterWords } ${ chapter.description }` ),
        } );

        chapter.sections.forEach( ( section ) => {
            section.rows.forEach( ( row ) => {
                const options = row.options && 'object' === typeof row.options ? Object.values( row.options ).join( ' ' ) : '';
                const words = [
                    row.name,
                    row.description,
                    row.button,
                    options,
                    row.id,
                    row.id ? row.id.replace( /_/g, ' ' ) : '',
                    section.name,
                    section.groupName,
                    chapterWords,
                    ( settingKeywords[ row.id ] || [] ).join( ' ' ),
                    row.movedFrom ? row.movedFrom.name : '',
                ].join( ' ' );
                entries.push( {
                    type: 'setting' === row.kind ? 'setting' : 'thing',
                    id: row.key,
                    setting: row.id || false,
                    chapter: chapter.slug,
                    section: section.id,
                    name: normalize( row.name || row.button || '' ),
                    text: normalize( words ),
                } );
            } );
        } );
    } );

    ( options.things || [] ).forEach( ( thing ) => {
        entries.push( {
            type: 'thing',
            id: thing.id,
            chapter: thing.chapter,
            section: thing.section || false,
            tab: thing.tab || false,
            name: normalize( thing.name ),
            text: normalize( `${ thing.name } ${ thing.description || '' } ${ ( thing.keywords || [] ).join( ' ' ) }` ),
            label: thing.name,
            description: thing.description,
        } );
    } );

    getElsewhere( options.urls ).forEach( ( item ) => {
        entries.push( {
            type: 'elsewhere',
            id: item.id,
            name: normalize( item.name ),
            text: normalize( `${ item.name } ${ item.description } ${ item.where } ${ item.keywords.join( ' ' ) } ${ ( item.phrases || [] ).join( ' ' ) }` ),
            phrases: ( item.phrases || [] ).map( normalize ),
            item,
        } );
    } );

    return entries.map( ( entry ) => ( { ...entry, stems: entry.text.split( ' ' ).map( stem ) } ) );
};

/**
 * Scripts written without spaces between words: there a short word is found inside the text.
 */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;

/**
 * Whether a query word matches an entry: as a word start in its text, or as a whole stemmed word.
 *
 * @param {Object} entry Index entry.
 * @param {string} word  Normalized query word.
 * @return {boolean}
 */
const wordMatches = ( entry, word ) => {
    const stemmed = stem( word );
    return entry.stems.some( ( candidate ) => candidate.startsWith( stemmed ) ) || ( ( 3 < word.length || UNSPACED.test( word ) ) && entry.text.includes( word ) );
};

/**
 * Small words left out when a query is compared with a name or phrase as a whole, so "move image"
 * is the phrase "move the image".
 */
const FILLERS = [ 'the', 'a', 'an', 'my', 'on', 'in', 'of', 'to', 'for', 'how', 'do', 'i', 'can', 'where', 'is' ];

/**
 * Whether the query says exactly this name or phrase: every word of the one is a word of the
 * other (plurals and small words left out). The last query word may still be being typed, so it
 * may be the start of a word once it has three letters.
 *
 * @param {Array}  words  Normalized query words.
 * @param {string} target Normalized name or phrase.
 * @return {boolean}
 */
export const saysExactly = ( words, target ) => {
    const query = words.filter( ( word ) => ! FILLERS.includes( word ) ).map( stem );
    const wanted = String( target || '' ).split( ' ' ).filter( ( word ) => word && ! FILLERS.includes( word ) ).map( stem );
    if ( ! query.length || ! wanted.length ) {
        return false;
    }
    const last = query.length - 1;
    const covers = ( word ) => query.some( ( typed, position ) => typed === word || ( position === last && 3 <= typed.length && word.startsWith( typed ) ) );
    const known = ( typed, position ) => wanted.some( ( word ) => typed === word || ( position === last && 3 <= typed.length && word.startsWith( typed ) ) );
    return wanted.every( covers ) && query.every( known );
};

/**
 * Search the index.
 *
 * A place that the query names exactly (a chapter, a thing on this page or another screen, by its
 * name or one of its phrases) comes first, marked `strong`, unless the query is the exact name of
 * a setting that is shown: then that setting is first (a tool link never pushes a real setting
 * down, and "author name" leads with Author Name, not Default Custom Author Name). The rest: name
 * matches, then the rest; settings before chapters and other screens.
 *
 * @param {Array}    index           Entries from buildIndex().
 * @param {string}   query           What the person typed.
 * @param {Object}   options         Optional.
 * @param {Function} options.isShown For a setting entry: whether it is shown in the results (not
 *                                   hidden by the template mode). Default: every setting is.
 * @return {Array} Matching entries, best first.
 */
export const search = ( index, query, options = {} ) => {
    const words = normalize( query ).split( ' ' ).filter( Boolean ).map( ( word ) => SPELLINGS[ word ] || word );
    if ( ! words.length ) {
        return [];
    }
    const phrase = words.join( ' ' );
    const typeRank = { setting: 0, thing: 1, chapter: 2, elsewhere: 3 };
    const isShown = options.isShown || ( () => true );

    const ranked = index
        .filter( ( entry ) => words.every( ( word ) => wordMatches( entry, word ) ) )
        .map( ( entry, position ) => {
            let score = typeRank[ entry.type ] * 10;
            if ( 'setting' === entry.type && entry.name === phrase && isShown( entry ) ) {
                // Named exactly what was typed: before longer names that contain the words.
                score -= 40;
            } else if ( entry.name.includes( phrase ) ) {
                score -= 30;
            } else if ( words.every( ( word ) => entry.name.split( ' ' ).some( ( w ) => stem( w ).startsWith( stem( word ) ) ) ) ) {
                score -= 20;
            }
            return { entry, score, position };
        } )
        .sort( ( a, b ) => a.score - b.score || a.position - b.position )
        .map( ( { entry } ) => entry );

    // A setting named exactly what was typed keeps the lead.
    const settingNamed = ranked.some( ( entry ) => 'setting' === entry.type && saysExactly( words, entry.name ) && isShown( entry ) );
    if ( settingNamed ) {
        return ranked;
    }
    // Places only: a chapter, a thing that is not a row, another screen.
    const destination = ranked.find( ( entry ) => ( 'chapter' === entry.type || 'elsewhere' === entry.type || ( 'thing' === entry.type && ! entry.section ) ) && ( saysExactly( words, entry.name ) || ( entry.phrases || [] ).some( ( p ) => saysExactly( words, p ) ) ) );
    if ( ! destination ) {
        return ranked;
    }
    return [ { ...destination, strong: true }, ...ranked.filter( ( entry ) => entry !== destination ) ];
};

/**
 * Results grouped by chapter, in the order of their best result.
 *
 * @param {Array} results From search().
 * @return {Array} [ { chapter, entries } ] and one group with chapter false for other screens.
 */
export const groupResults = ( results ) => {
    const groups = [];
    const byChapter = {};
    results.forEach( ( entry ) => {
        const key = 'elsewhere' === entry.type ? '__elsewhere' : entry.chapter;
        if ( ! byChapter[ key ] ) {
            byChapter[ key ] = { chapter: 'elsewhere' === entry.type ? false : entry.chapter, entries: [] };
            groups.push( byChapter[ key ] );
        }
        byChapter[ key ].entries.push( entry );
    } );
    // Other screens come last.
    return [ ...groups.filter( ( g ) => g.chapter ), ...groups.filter( ( g ) => ! g.chapter ) ];
};
