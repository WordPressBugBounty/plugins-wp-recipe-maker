/**
 * The information architecture of the Settings page (docs/plans/archive/20.0.0-settings-page.md,
 * sections 3.2 and 7): six headings with every chapter under them, built on top of the groups
 * of `wprm_settings.structure` (filter `wprm_settings_structure`). Setting ids, groups and
 * stored values do not change; this only decides where a row is shown.
 *
 * Pure functions, no React and no globals, so tests/checks/settings-page-model.test.cjs can
 * run them against real structures.
 */
import { __wprm } from 'Shared/Translations';

export const EDITIONS = [ 'premium', 'pro', 'elite' ];

/**
 * Name of an edition, as shown in tags.
 *
 * @param {string} edition premium, pro or elite.
 * @return {string}
 */
export const editionName = ( edition ) => {
    if ( 'elite' === edition ) {
        return __wprm( 'Elite' );
    }
    if ( 'pro' === edition ) {
        return __wprm( 'Pro' );
    }
    return __wprm( 'Premium' );
};

/**
 * Headings and chapters. A chapter lists the structure groups it shows, in order; every
 * section of those groups becomes a section of the chapter. `main` is the chapter's main
 * switch (rail dot), as a function of the saved settings, or absent. `keywords` are other
 * words people use for what is in the chapter, for search.
 *
 * @return {Array} [ { id, name, chapters: [ { slug, name, description, documentation, groups, main, keywords } ] } ]
 */
export const getHeadings = () => [
    {
        id: 'card',
        name: __wprm( 'Recipe card and print' ),
        chapters: [
            {
                slug: 'recipe-card',
                name: __wprm( 'Recipe Card' ),
                description: __wprm( 'Which template your recipes use, and how the Template Editor works.' ),
                groups: [ 'templateMode', 'legacy', 'templateEditor', 'recipeTemplate', 'templateLegacy', 'labels' ],
                keywords: [ 'template', 'design', 'layout', 'look', 'theme', 'font', 'fonts', 'card', 'legacy', 'modern', 'amp', 'feed', 'archive' ],
            },
            {
                slug: 'recipe-snippets',
                name: __wprm( 'Recipe Snippets' ),
                description: __wprm( 'The Jump to Recipe and Print buttons above the post.' ),
                groups: [ 'recipeSnippets' ],
                main: ( s ) => 'modern' === s.recipe_template_mode ? !! s.recipe_snippets_automatically_add_modern : !! s.recipe_snippets_automatically_add,
                keywords: [ 'jump', 'jump to recipe', 'jump to video', 'buttons', 'top of post', 'anchor', 'hash' ],
            },
            {
                slug: 'print-version',
                name: __wprm( 'Print Version' ),
                description: __wprm( 'The page a reader gets after pressing Print on a recipe.' ),
                groups: [ 'recipePrint' ],
                main: ( s ) => 'disabled' !== s.print_access,
                keywords: [ 'print', 'printing', 'printer', 'qr', 'qr code', 'credit', 'paper' ],
            },
            {
                slug: 'pdf-download',
                name: __wprm( 'PDF Download' ),
                description: __wprm( 'Let readers download a recipe as a PDF file.' ),
                groups: [ 'pdfDownload' ],
                main: ( s ) => !! s.pdf_download_enabled,
                keywords: [ 'pdf', 'download', 'file' ],
            },
            {
                slug: 'media',
                name: __wprm( 'Media' ),
                description: __wprm( 'Images and videos inside the recipe card.' ),
                groups: [ 'media' ],
                keywords: [ 'image', 'images', 'photo', 'picture', 'video', 'lightbox', 'youtube' ],
            },
            {
                slug: 'nutrition-label',
                name: __wprm( 'Nutrition Label' ),
                description: __wprm( 'How the nutrition facts label looks in a recipe.' ),
                groups: [ 'nutritionLabel' ],
                keywords: [ 'nutrition', 'calories', 'label', 'daily values', 'facts' ],
            },
            {
                slug: 'glossary-terms',
                name: __wprm( 'Glossary Terms' ),
                description: __wprm( 'Terms with a tooltip that explains them to readers.' ),
                groups: [ 'glossaryTerms' ],
                keywords: [ 'glossary', 'tooltip', 'terms', 'definition' ],
            },
            {
                slug: 'recipe-roundup',
                name: __wprm( 'Recipe Roundup' ),
                description: __wprm( 'Lists of recipes from your site and others, with their metadata.' ),
                groups: [ 'recipeRoundup' ],
                keywords: [ 'roundup', 'list', 'itemlist', 'collection post', 'external' ],
            },
            {
                slug: 'custom-style',
                name: __wprm( 'Custom Style' ),
                description: __wprm( 'Your own CSS and the colours of tooltips and popups.' ),
                groups: [ 'customStyle' ],
                main: ( s ) => !! s.features_custom_style,
                keywords: [ 'css', 'style', 'colour', 'color', 'colors', 'colours', 'modal', 'popup', 'tooltip' ],
            },
        ],
    },
    {
        id: 'cooking',
        name: __wprm( 'Cooking and saving' ),
        chapters: [
            {
                slug: 'adjustable-servings',
                name: __wprm( 'Adjustable Servings' ),
                description: __wprm( 'Let readers change the number of servings, and how amounts and fractions show.' ),
                groups: [ 'adjustableServings' ],
                keywords: [ 'servings', 'scale', 'scaling', 'fractions', 'portions', 'decimal', 'multiply' ],
            },
            {
                slug: 'unit-conversion',
                name: __wprm( 'Unit Conversion' ),
                description: __wprm( 'Let readers switch between two unit systems, like cups and grams.' ),
                groups: [ 'unitConversion' ],
                main: ( s ) => !! s.unit_conversion_enabled,
                keywords: [ 'metric', 'imperial', 'us customary', 'cups', 'grams', 'units', 'temperature', 'fahrenheit', 'celsius', 'convert' ],
            },
            {
                slug: 'cook-mode',
                name: __wprm( 'Cook Mode' ),
                description: __wprm( 'Step-by-step cooking with timers, straight from the recipe.' ),
                groups: [ 'cook_mode' ],
                keywords: [ 'cook', 'steps', 'timers', 'screen', 'wake lock' ],
            },
            {
                slug: 'private-notes',
                name: __wprm( 'Private Notes' ),
                description: __wprm( 'Notes readers keep for themselves on a recipe.' ),
                groups: [ 'privateNotes' ],
                keywords: [ 'notes', 'private', 'personal' ],
            },
            {
                slug: 'favorites',
                name: __wprm( 'Favorites' ),
                description: __wprm( 'A button to save a recipe, and the list of saved recipes.' ),
                groups: [ 'favorites' ],
                keywords: [ 'favorite', 'favourite', 'heart', 'save', 'bookmark' ],
            },
            {
                slug: 'recipe-collections',
                name: __wprm( 'Recipe Collections' ),
                description: __wprm( 'Meal plans and shopping lists for your readers.' ),
                groups: [ 'recipeCollections', 'recipeCollectionsFunctionality', 'recipeCollectionsShoppingList', 'recipeCollectionsAppearance' ],
                keywords: [ 'collections', 'meal plan', 'meal planner', 'shopping list', 'grocery', 'inbox' ],
            },
        ],
    },
    {
        id: 'ratings',
        name: __wprm( 'Ratings, sharing and email' ),
        chapters: [
            {
                slug: 'star-ratings',
                name: __wprm( 'Star Ratings' ),
                description: __wprm( 'Let readers rate a recipe, in a comment or by clicking the stars.' ),
                groups: [ 'recipeRatings' ],
                main: ( s ) => !! ( s.features_comment_ratings || s.features_user_ratings ),
                keywords: [ 'stars', 'rating', 'ratings', 'reviews', 'vote', 'votes', 'comments', 'modal' ],
            },
            {
                slug: 'social-sharing',
                name: __wprm( 'Social Sharing' ),
                description: __wprm( 'Pinterest and the Pin Recipe button.' ),
                groups: [ 'socialSharing' ],
                keywords: [ 'pinterest', 'pin', 'share', 'social', 'nopin' ],
            },
            {
                slug: 'email-collection',
                name: __wprm( 'Email Collection' ),
                description: __wprm( 'Invite readers to sign up for your newsletter at the moments they already reach for a recipe.' ),
                groups: [ 'emailCollection', 'emailCollectionForm', 'collectedEmails' ],
                main: ( s ) => !! s.email_collection_enabled,
                keywords: [ 'email', 'newsletter', 'signup', 'subscribe', 'mailing list' ],
            },
            {
                slug: 'recipe-submission',
                name: __wprm( 'Recipe Submission' ),
                description: __wprm( 'A form where readers send in their own recipes.' ),
                groups: [ 'recipeSubmission' ],
                keywords: [ 'submission', 'submit', 'form', 'user recipes', 'recaptcha' ],
            },
        ],
    },
    {
        id: 'writing',
        name: __wprm( 'Writing recipes' ),
        chapters: [
            {
                slug: 'recipe-editing',
                name: __wprm( 'Recipe Editing' ),
                description: __wprm( 'Defaults for new recipes and how the recipe editor works.' ),
                groups: [ 'recipeDefaults' ],
                keywords: [ 'editor', 'modal', 'defaults', 'author', 'new recipe', 'connectors' ],
            },
            {
                slug: 'import',
                name: __wprm( 'Import' ),
                description: __wprm( 'How pasted and imported ingredients and instructions are split up.' ),
                groups: [ 'import' ],
                keywords: [ 'import', 'parse', 'parsing', 'paste', 'units' ],
            },
            {
                slug: 'nutrition-calculation',
                name: __wprm( 'Nutrition Facts Calculation' ),
                description: __wprm( 'How the nutrition facts of a recipe are calculated from its ingredients.' ),
                groups: [ 'nutritionCalculation' ],
                keywords: [ 'nutrition', 'calculate', 'api', 'calories' ],
            },
            {
                slug: 'ai-assistant',
                name: __wprm( 'AI Assistant' ),
                description: __wprm( 'Help from AI while writing recipes.' ),
                groups: [ 'aiAssistant' ],
                main: ( s ) => !! s.ai_assistant_enabled,
                keywords: [ 'ai', 'artificial intelligence', 'assistant', 'language' ],
            },
            {
                slug: 'changelog',
                name: __wprm( 'Changelog' ),
                description: __wprm( 'A log of changes made to recipes and settings.' ),
                groups: [ 'changelog' ],
                main: ( s ) => !! s.changelog_enabled,
                keywords: [ 'log', 'changes', 'audit', 'history' ],
            },
        ],
    },
    {
        id: 'links',
        name: __wprm( 'Links and integrations' ),
        chapters: [
            {
                slug: 'links',
                name: __wprm( 'Links' ),
                description: __wprm( 'How links in recipes open, and whether search engines follow them.' ),
                groups: [ 'links' ],
                keywords: [ 'nofollow', 'new tab', 'noreferrer', 'noopener', 'affiliate', 'sponsored' ],
            },
            {
                slug: 'integrations',
                name: __wprm( 'Integrations' ),
                description: __wprm( 'Services that add buttons, ads or shopping to your recipes. Each one keeps its own keys and options.' ),
                groups: [ 'integrations' ],
                keywords: [ 'instacart', 'jupiter', 'walmart', 'chicory', 'smartwithfood', 'cookpal', 'shop', 'shoppable', 'grocery' ],
            },
            {
                slug: 'amazon-products',
                name: __wprm( 'Amazon Products' ),
                description: __wprm( 'Product details and prices from Amazon for equipment and ingredient links.' ),
                groups: [ 'amazon' ],
                keywords: [ 'amazon', 'affiliate', 'creators api', 'products', 'asin', 'queue' ],
            },
            {
                slug: 'ecommerce-products',
                name: __wprm( 'eCommerce Products' ),
                description: __wprm( 'Products from your shop linked to ingredients and equipment.' ),
                groups: [ 'products' ],
                keywords: [ 'woocommerce', 'shop', 'products', 'ecommerce' ],
            },
            {
                slug: 'translation-api',
                name: __wprm( 'Translation API' ),
                description: __wprm( 'Translate ingredients for the nutrition and unit conversion APIs on non-English sites.' ),
                groups: [ 'translate' ],
                main: ( s ) => !! s.translate_enabled,
                keywords: [ 'translate', 'google', 'language' ],
            },
            {
                slug: 'wprm-kitchen',
                name: __wprm( 'WPRM Kitchen' ),
                description: __wprm( 'Connect this site to WPRM Kitchen.' ),
                groups: [ 'wprmKitchen' ],
                keywords: [ 'kitchen', 'connect', 'connection' ],
            },
        ],
    },
    {
        id: 'admin',
        name: __wprm( 'Site administration' ),
        chapters: [
            {
                slug: 'recipe-metadata',
                name: __wprm( 'Recipe Metadata' ),
                description: __wprm( 'What Google and other search engines read from a recipe.' ),
                groups: [ 'metadata' ],
                keywords: [ 'seo', 'schema', 'json-ld', 'google', 'structured data', 'yoast', 'rank math', 'rich results' ],
            },
            {
                slug: 'post-type',
                name: __wprm( 'Post Type & Taxonomies' ),
                description: __wprm( 'How recipes exist in WordPress.' ),
                groups: [ 'postType' ],
                keywords: [ 'slug', 'permalink', 'archive', 'public', 'private', 'taxonomy', 'parent post' ],
            },
            {
                slug: 'permissions',
                name: __wprm( 'Permissions' ),
                description: __wprm( 'Who can see and do what.' ),
                groups: [ 'permissions' ],
                keywords: [ 'access', 'capability', 'roles', 'editor', 'author', 'api', 'embed', 'mcp', 'abilities', 'agents' ],
            },
            {
                slug: 'performance',
                name: __wprm( 'Performance' ),
                description: __wprm( 'Which files load where, for a faster site.' ),
                groups: [ 'performance' ],
                keywords: [ 'speed', 'assets', 'javascript', 'css', 'cache', 'footer', 'cls' ],
            },
            {
                slug: 'analytics',
                name: __wprm( 'Analytics' ),
                description: __wprm( 'Count what readers do with your recipes.' ),
                groups: [ 'analytics' ],
                main: ( s ) => !! s.analytics_enabled,
                keywords: [ 'tracking', 'statistics', 'stats', 'google analytics', 'clicks' ],
            },
            {
                slug: 'license-key',
                name: __wprm( 'License Key' ),
                description: __wprm( 'Your license key, for updates and support.' ),
                groups: [ 'licenseKey' ],
                keywords: [ 'license', 'licence', 'key', 'activate', 'updates' ],
            },
            {
                slug: 'settings-tools',
                name: __wprm( 'Settings Tools' ),
                description: __wprm( 'Copy settings to another site, go back to the defaults, or look at earlier saves.' ),
                groups: [ 'settingsTools' ],
                tools: true,
                keywords: [ 'export', 'import', 'backup', 'reset', 'defaults', 'history', 'restore', 'undo', 'transfer' ],
            },
        ],
    },
];

/**
 * Settings that move to the chapter where a blogger would look for them. The old place gets
 * a line "… is now under …" (pointer), and search finds them under the old words too.
 *
 * @return {Object} setting id => { chapter, section (name of the section to join, or a new one), from: words of the old place }
 */
export const getMoves = () => ( {
    print_published_recipes_only: { chapter: 'print-version', section: __wprm( 'Printing' ), from: __wprm( 'Permissions' ) },
    print_recipes_in_parent_content_only: { chapter: 'print-version', section: __wprm( 'Printing' ), from: __wprm( 'Permissions' ) },
    performance_use_combined_stars: { chapter: 'star-ratings', section: __wprm( 'Comment Ratings' ), from: __wprm( 'Performance' ) },
} );

/**
 * Lines that point from one chapter to a setting that lives in another, for settings that
 * belong to two features. Shown in the section named, as a link.
 *
 * A line can also point to another screen: `url` names a key of the page's URLs, `linkText` the link.
 * Without text, the line is only the link (linkText, or "Go there"), after a description that says where.
 *
 * @return {Array} [ { chapter, section, setting, text } | { chapter, section, url, linkText, text } ]
 */
export const getCrossLinks = () => [
    { chapter: 'star-ratings', section: __wprm( 'Appearance' ), setting: 'cook_mode_closing_screen_show_stars', text: __wprm( 'Rating stars on the Cook Mode closing screen are set under Cook Mode.' ) },
    { chapter: 'print-version', section: __wprm( 'Functionality' ), setting: 'pdf_download_enabled', text: __wprm( 'The PDF Download button and its templates are set under PDF Download.' ) },
    { chapter: 'adjustable-servings', section: __wprm( 'Advanced Adjustable Servings' ), setting: 'unit_conversion_enabled', text: __wprm( 'Switching unit systems is set under Unit Conversion.' ) },
    { chapter: 'unit-conversion', section: __wprm( 'Unit Conversion' ), setting: 'fractions_enabled', text: __wprm( 'How fractions show is set under Adjustable Servings.' ) },
    { chapter: 'email-collection', section: __wprm( 'Signup Prompt' ), url: 'collected_emails', linkText: __wprm( 'Collected Emails' ), text: __wprm( 'Signup requests are listed on the Manage page, where you also choose how long they are kept.' ) },
    // Where a description used to name a menu path ("Appearance > Custom Style").
    { chapter: 'star-ratings', section: __wprm( 'User Ratings Modal' ), setting: 'modal_font_size', text: __wprm( 'Its colors and fonts are set under Custom Style, in Popup Modal.' ) },
    { chapter: 'cook-mode', section: __wprm( 'Appearance' ), setting: 'modal_font_size', linkText: __wprm( 'Go to Popup Modal' ), text: '' },
    { chapter: 'links', section: __wprm( 'Author Links' ), setting: 'recipe_author_display_default', text: __wprm( 'The author new recipes use is set under Recipe Editing.' ) },
];

/**
 * Dependencies that decide whether a group shows at all on this site, rather than whether it
 * does something: legacy template mode groups only show on sites in that mode, as today.
 */
export const VISIBILITY_SETTINGS = [ 'recipe_template_mode' ];

const slugify = ( text ) => String( text || '' ).toLowerCase().replace( /[^a-z0-9]+/g, '-' ).replace( /^-+|-+$/g, '' );

/**
 * The edition a structure object needs, if any.
 *
 * @param {Object} object Group, subgroup or setting.
 * @return {string|false}
 */
export const requiredEdition = ( object ) => ( object && 'string' === typeof object.required && EDITIONS.includes( object.required ) ? object.required : false );

/**
 * Subgroups renamed in 20.0.0, by group: new name → the name the old page used in its anchor.
 */
export const RENAMED_SUBGROUPS = {
    translate: { 'API Details': 'Unit Systems' },
};

/**
 * The anchor today's page gave a subgroup (Helpers.getSubgroupAnchor), so old links keep working.
 *
 * @param {Object} group         Structure group.
 * @param {Object} subgroup      Subgroup.
 * @param {number} subgroupIndex Index in group.subGroups.
 * @return {string}
 */
export const legacySubgroupAnchor = ( group, subgroup, subgroupIndex ) => {
    const source = subgroup && subgroup.name ? subgroup.name : `subgroup-${ subgroupIndex + 1 }`;
    return `wprm-settings-subgroup-${ group.id }-${ subgroupIndex + 1 }-${ slugify( source ) || 'section' }`;
};

/**
 * Settings without a name of their own that are drawn without one: a panel that fills its section,
 * whose title already says what it is. They get a name for screen readers, Review, History and
 * search, and the page shows only the section title above them.
 *
 * @return {Object} type => name.
 */
export const getNamelessTypes = () => ( {
    unitConversionUnits: __wprm( 'Units and their aliases' ),
} );

/**
 * The kind of a row.
 *
 * @param {Object} setting Structure setting.
 * @return {string} setting (has a stored value), button (a link to another screen), special (a panel that is not a setting).
 */
export const rowKind = ( setting ) => {
    if ( 'button' === setting.type || 'information' === setting.type ) {
        return 'button';
    }
    if ( [ 'amazonQueue', 'kitchenConnection' ].includes( setting.type ) ) {
        return 'special';
    }
    return setting.id ? 'setting' : 'button';
};

/**
 * Normalize a dependency to an array.
 *
 * @param {Object|Array} dependency Structure dependency.
 * @return {Array}
 */
export const dependencyList = ( dependency ) => {
    if ( ! dependency ) {
        return [];
    }
    return Array.isArray( dependency ) ? dependency : [ dependency ];
};

/**
 * Turn the settings structure into headings, chapters, sections and rows.
 *
 * @param {Array}  structure          wprm_settings.structure (groups and headers).
 * @param {Object} context
 * @param {Object} context.addons     { premium, pro, elite } as wprm_admin.addons.
 * @param {Object} context.catalog    Upgrade catalogue: group id => { subGroups: [ { name, required, settings } ] } of rows this site does not register.
 * @param {Array}  context.hidden     Setting ids edited on their own page, left out.
 * @return {Object} { headings, chapters (by slug), addOns, upgrade, settingIndex (id => { chapter, section }), gates (id => { required, dependency }), groupIndex (group id => chapter slug), anchorIndex (old anchor => { chapter, section }) }
 */
export const buildChapters = ( structure, context = {} ) => {
    const addons = context.addons || {};
    const catalog = context.catalog || {};
    const hidden = new Set( context.hidden || [] );
    const moves = getMoves();
    const crossLinks = getCrossLinks();
    const has = ( edition ) => ! edition || !! addons[ edition ];

    const groupsById = {};
    ( structure || [] ).forEach( ( group ) => {
        if ( group && group.id && ! group.header && ! group.hidden ) {
            groupsById[ group.id ] = group;
        }
    } );

    // Groups only the catalogue knows (a paid add-on that is not active): an empty group, so the
    // catalogue rows below fill it.
    Object.keys( catalog ).forEach( ( id ) => {
        const catalogGroup = catalog[ id ];
        if ( ! groupsById[ id ] && catalogGroup && ! hidden.has( id ) ) {
            groupsById[ id ] = { id, name: catalogGroup.name || id, description: catalogGroup.description || '', documentation: catalogGroup.documentation || '', dependency: catalogGroup.dependency, required: catalogGroup.required, fromCatalog: true, settings: [], subGroups: [] };
        }
    } );

    const knownGroups = new Set();
    const headings = getHeadings();
    const chapters = {};
    const settingIndex = {};
    const groupIndex = {};
    const anchorIndex = {};
    const movedRows = [];

    // Third-party groups: their own chapter each, under "Add-ons".
    const addOnChapters = [];

    const buildSectionsForGroup = ( chapter, group, groupPosition ) => {
        const sections = [];
        const groupRequired = requiredEdition( group );
        const multipleGroups = 1 < chapter.groups.length;
        const parts = [];

        if ( group.settings && group.settings.length ) {
            parts.push( { subgroup: { name: multipleGroups ? group.name : '', description: multipleGroups ? group.description : '', settings: group.settings }, index: -1 } );
        }
        ( group.subGroups || [] ).forEach( ( subgroup, index ) => parts.push( { subgroup, index } ) );

        // Rows this site does not register (a paid add-on that is not active), from the catalogue.
        const catalogGroup = catalog[ group.id ];
        if ( catalogGroup && Array.isArray( catalogGroup.subGroups ) ) {
            catalogGroup.subGroups.forEach( ( catalogSubgroup ) => {
                const known = new Set();
                parts.forEach( ( part ) => ( part.subgroup.settings || [] ).forEach( ( s ) => s.id && known.add( s.id ) ) );
                const missing = ( catalogSubgroup.settings || [] ).filter( ( s ) => s.id && ! known.has( s.id ) );
                if ( ! missing.length ) {
                    return;
                }
                const existing = parts.find( ( part ) => part.subgroup.name && part.subgroup.name === catalogSubgroup.name );
                const rows = missing.map( ( s ) => ( { ...s, fromCatalog: true } ) );
                if ( existing ) {
                    existing.subgroup = { ...existing.subgroup, settings: [ ...( existing.subgroup.settings || [] ), ...rows ] };
                } else {
                    parts.push( { subgroup: { ...catalogSubgroup, settings: rows, fromCatalog: true }, index: -2 } );
                }
            } );
        }

        parts.forEach( ( { subgroup, index }, partIndex ) => {
            const sectionName = subgroup.name || ( multipleGroups && 0 === partIndex ? group.name : '' );
            const section = {
                id: `${ chapter.slug }-${ groupPosition }-${ partIndex }`,
                group: group.id,
                groupName: group.name,
                name: sectionName,
                description: subgroup.description || '',
                documentation: subgroup.documentation || '',
                dependency: [ ...dependencyList( group.dependency ), ...dependencyList( subgroup.dependency ) ],
                required: requiredEdition( subgroup ) || groupRequired,
                fromCatalog: !! subgroup.fromCatalog,
                rows: [],
                pointers: [],
                links: [],
            };

            if ( 0 <= index ) {
                anchorIndex[ legacySubgroupAnchor( group, subgroup, index ) ] = { chapter: chapter.slug, section: section.id };
                // A subgroup renamed for this page keeps the anchor of its old name too.
                const oldName = RENAMED_SUBGROUPS[ group.id ] && RENAMED_SUBGROUPS[ group.id ][ subgroup.name ];
                if ( oldName ) {
                    anchorIndex[ legacySubgroupAnchor( group, { ...subgroup, name: oldName }, index ) ] = { chapter: chapter.slug, section: section.id };
                }
            }

            ( subgroup.settings || [] ).forEach( ( setting ) => {
                if ( setting.id && hidden.has( setting.id ) ) {
                    return;
                }
                const row = {
                    ...setting,
                    key: setting.id || `${ section.id }-${ section.rows.length }`,
                    kind: rowKind( setting ),
                    chapter: chapter.slug,
                    section: section.id,
                    group: group.id,
                    required: requiredEdition( setting ) || section.required,
                    fromCatalog: !! setting.fromCatalog || section.fromCatalog,
                };
                if ( ! row.name && row.id && getNamelessTypes()[ row.type ] ) {
                    row.name = getNamelessTypes()[ row.type ];
                    row.nameless = true;
                }

                if ( setting.id && moves[ setting.id ] && moves[ setting.id ].chapter !== chapter.slug ) {
                    movedRows.push( { row, move: moves[ setting.id ], from: { chapter, section } } );
                    section.pointers.push( { setting: setting.id, chapter: moves[ setting.id ].chapter, name: setting.name } );
                    return;
                }

                section.rows.push( row );
            } );

            if ( section.rows.length || section.pointers.length || section.description ) {
                sections.push( section );
            }
        } );

        return sections;
    };

    const finishChapter = ( chapter, headingName ) => {
        const groups = chapter.groups.map( ( id ) => groupsById[ id ] ).filter( Boolean );
        if ( ! groups.length ) {
            return null;
        }
        groups.forEach( ( group ) => {
            knownGroups.add( group.id );
            groupIndex[ group.id ] = chapter.slug;
        } );

        const built = {
            ...chapter,
            heading: headingName,
            description: chapter.description || groups[0].description || '',
            documentation: groups.find( ( group ) => group.documentation ) ? groups.find( ( group ) => group.documentation ).documentation : '',
            groupDescriptions: groups.filter( ( group ) => group.description ).map( ( group ) => ( { group: group.id, text: group.description, dependency: dependencyList( group.dependency ) } ) ),
            groupDependencies: groups.map( ( group ) => ( { group: group.id, dependency: dependencyList( group.dependency ) } ) ),
            required: false,
            sections: [],
        };

        groups.forEach( ( group, position ) => {
            built.sections.push( ...buildSectionsForGroup( built, group, position ) );
        } );

        // The chapter needs an edition when every group in it does.
        const editions = groups.map( requiredEdition );
        if ( editions.every( Boolean ) ) {
            built.required = editions.sort( ( a, b ) => EDITIONS.indexOf( a ) - EDITIONS.indexOf( b ) )[0];
        }
        built.available = has( built.required );
        return built;
    };

    const builtHeadings = headings.map( ( heading ) => ( {
        id: heading.id,
        name: heading.name,
        chapters: heading.chapters.map( ( chapter ) => finishChapter( chapter, heading.name ) ).filter( Boolean ),
    } ) );

    // Groups nobody placed: a chapter each under "Add-ons".
    Object.values( groupsById ).forEach( ( group ) => {
        if ( knownGroups.has( group.id ) ) {
            return;
        }
        const chapter = finishChapter( {
            slug: `add-on-${ slugify( group.id ) }`,
            name: group.name || group.id,
            description: group.description || '',
            groups: [ group.id ],
            addOn: true,
            keywords: [],
        }, __wprm( 'Add-ons' ) );
        if ( chapter ) {
            addOnChapters.push( chapter );
        }
    } );

    const allChapters = [ ...builtHeadings.flatMap( ( heading ) => heading.chapters ), ...addOnChapters ];
    allChapters.forEach( ( chapter ) => {
        chapters[ chapter.slug ] = chapter;
    } );

    // Moved rows join a section of their new chapter, or a new section at its end.
    movedRows.forEach( ( { row, move, from } ) => {
        const target = chapters[ move.chapter ];
        if ( ! target ) {
            // The target chapter is not on this site: keep the row where it was.
            const section = from.chapter.sections ? from.chapter.sections.find( ( s ) => s.id === from.section.id ) : from.section;
            ( section || from.section ).rows.push( row );
            ( section || from.section ).pointers = ( section || from.section ).pointers.filter( ( p ) => p.setting !== row.id );
            return;
        }
        let section = target.sections.find( ( s ) => s.name === move.section );
        if ( ! section ) {
            section = { id: `${ target.slug }-moved-${ slugify( move.section ) }`, group: row.group, name: move.section, description: '', documentation: '', dependency: [], required: false, rows: [], pointers: [], links: [] };
            target.sections.push( section );
        }
        section.rows.push( {
            ...row,
            chapter: target.slug,
            section: section.id,
            // A dependency of the old section still applies to the row.
            dependency: [ ...dependencyList( from.section.dependency ), ...dependencyList( row.dependency ) ],
            movedFrom: { chapter: from.chapter.slug, name: move.from },
        } );
    } );

    // Cross links between chapters.
    crossLinks.forEach( ( link ) => {
        const chapter = chapters[ link.chapter ];
        if ( ! chapter ) {
            return;
        }
        const section = chapter.sections.find( ( s ) => s.name === link.section ) || chapter.sections[ chapter.sections.length - 1 ];
        if ( section ) {
            section.links.push( { setting: link.setting, url: link.url, linkText: link.linkText, text: link.text } );
        }
    } );

    // Where each id is. A few settings show in two places, each for one template mode
    // (label_comment_rating): places has both, placeOf() picks the one shown.
    const places = {};
    allChapters.forEach( ( chapter ) => {
        chapter.sections.forEach( ( section ) => {
            section.rows.forEach( ( row ) => {
                if ( row.id ) {
                    const place = { chapter: chapter.slug, section: section.id, kind: row.kind, dependency: [ ...dependencyList( section.dependency ), ...dependencyList( row.dependency ) ] };
                    places[ row.id ] = [ ...( places[ row.id ] || [] ), place ];
                    if ( ! settingIndex[ row.id ] ) {
                        settingIndex[ row.id ] = { chapter: chapter.slug, section: section.id, kind: row.kind };
                    }
                }
            } );
        } );
        chapter.settingCount = chapter.sections.reduce( ( count, section ) => count + section.rows.filter( ( row ) => 'setting' === row.kind ).length, 0 );
    } );

    // Per setting id: its edition and all its conditions, so a setting that waits for a setting of
    // a higher edition counts as part of that edition (rowState(), round 3).
    const gates = {};
    allChapters.forEach( ( chapter ) => {
        chapter.sections.forEach( ( section ) => {
            section.rows.forEach( ( row ) => {
                if ( row.id && ! gates[ row.id ] ) {
                    gates[ row.id ] = { required: row.required || false, dependency: [ ...dependencyList( section.dependency ), ...dependencyList( row.dependency ) ] };
                }
            } );
        } );
    } );

    // Chapters this edition lacks go to "With an upgrade".
    const upgrade = [];
    builtHeadings.forEach( ( heading ) => {
        heading.chapters.forEach( ( chapter ) => {
            if ( ! chapter.available ) {
                upgrade.push( chapter );
            }
        } );
        heading.chapters = heading.chapters.filter( ( chapter ) => chapter.available );
    } );

    return {
        headings: builtHeadings.filter( ( heading ) => heading.chapters.length ),
        chapters,
        addOns: addOnChapters,
        upgrade,
        settingIndex,
        places,
        gates,
        groupIndex,
        anchorIndex,
    };
};

/**
 * Where a setting is shown with these values: for the few settings in two places, the place
 * whose template mode is the current one.
 *
 * @param {Object} built  From buildChapters().
 * @param {string} id     Setting id.
 * @param {Object} values Current values.
 * @return {Object|false} { chapter, section }
 */
export const placeOf = ( built, id, values = {} ) => {
    const list = built.places && built.places[ id ] ? built.places[ id ] : [];
    if ( 1 < list.length ) {
        const shown = list.find( ( place ) => place.dependency.filter( ( d ) => VISIBILITY_SETTINGS.includes( d.id ) ).every( ( d ) => {
            const value = values[ d.id ];
            // eslint-disable-next-line eqeqeq
            const met = value == d.value;
            return 'inverse' === d.type ? ! met : met;
        } ) );
        if ( shown ) {
            return shown;
        }
    }
    return built.settingIndex[ id ] || false;
};

/**
 * Every row of a chapter, in order.
 *
 * @param {Object} chapter Built chapter.
 * @return {Array}
 */
export const chapterRows = ( chapter ) => ( chapter ? chapter.sections.flatMap( ( section ) => section.rows ) : [] );

/*
 * Settings page additions (builder A): which saved settings change what visitors see, for the
 * cache reminder after a save. Decided per chapter; a few settings in a visitor chapter only
 * change the admin.
 */

/**
 * Chapters whose settings only change the admin: who can do what, how recipes are written and
 * imported, keys and connections, the page's own tools.
 */
export const ADMIN_ONLY_CHAPTERS = [ 'recipe-editing', 'import', 'nutrition-calculation', 'ai-assistant', 'changelog', 'translation-api', 'wprm-kitchen', 'permissions', 'analytics', 'license-key', 'settings-tools' ];

/**
 * Settings in visitor chapters that only change the admin.
 */
export const ADMIN_ONLY_SETTINGS = [ 'post_type_enable_default_ui_for_plugins', 'taxonomies_show_default_ui', 'parent_post_autolock', 'metadata_youtube_api_key', 'default_print_template_admin' ];

/**
 * Whether saving these settings can change what visitors see (and so what a page cache keeps).
 *
 * @param {Object} built From buildChapters().
 * @param {Array}  ids   Saved setting ids.
 * @return {boolean}
 */
export const visitorsSee = ( built, ids ) => ids.some( ( id ) => {
    if ( ADMIN_ONLY_SETTINGS.includes( id ) ) {
        return false;
    }
    const place = built.settingIndex[ id ];
    // A setting the page does not place (an add-on's) is counted: better a reminder too many.
    return ! place || ! ADMIN_ONLY_CHAPTERS.includes( place.chapter );
} );
