import { __wprm } from 'Shared/Translations';
const { hooks } = WPRecipeMakerAdmin['wp-recipe-maker/dist/shared'];

import {
    SPECIAL_CHARACTERS,
    addAffiliateLink,
    addInline,
    insertCharacter,
    insertIngredientReference,
    insertHtml,
    wrapSelection,
} from '../../fields/FieldRichText/actions';
import { insertNotesHtml } from '../../fields/FieldNotes/withNotes';
import { getInlineIngredientOptions } from '../inline-ingredient-options';
import { getCommandState } from '../writing/slash';

/**
 * Commands for the "/" menu (docs/plans/archive/20.0.0-recipe-modal.md, section 10.4), and in 20.1
 * the command palette.
 *
 * A command: { id, label, keywords, surfaces, fields, tool, when( context ), run( context ) }
 * or, instead of run, children( context ) for a second list, like special characters. An
 * entry of a second list can have a `note` after its label, `indent` to show it belongs to
 * the entry above, and `done` with what a check mark behind it stands for.
 *
 * - surfaces: 'slash' and later 'palette'; all when left out.
 * - fields:   rich text fields that offer it: 'step', 'tip', 'summary', 'ingredient-notes',
 *             'equipment-notes', 'notes', 'custom-field' (a custom field of the type "Rich
 *             Textarea"; one of the type "Notes Editor" is 'notes'); all when left out.
 * - tool:     registry tool id it belongs to: the command follows the tool (writing/slash.js).
 *
 * The run context has the Slate `editor` (with the "/query" already removed and the cursor
 * where it was), `field`, `row` (actions of the instruction step, for steps), `notes`
 * (actions of the Notes editor: toggleList( type ), insertImage(), insertTip()), `recipe`,
 * `onRecipeChange`, `scrollToGroup` and `openSecondaryModal`.
 */

// Toolbars that offer links (fields/FieldRichText/Toolbar).
const allowsLinks = ( toolbar ) => ! [ 'no-link', 'no-styling', 'ingredient', 'equipment', 'none' ].includes( toolbar )
    && ( 'ingredient-unit' !== toolbar || wprm_admin.addons.premium );

export const getBuiltInCommands = () => [
    // In the order the menu lists them: what belongs to the field first (lists in Notes, the
    // ingredients in a step), then links, the field's own additions, and last what's inserted
    // into the text, with Snippet and Special character, the second lists, at the end.
    {
        id: 'bulleted-list',
        label: __wprm( 'Bulleted list' ),
        keywords: [ __wprm( 'Bullet points' ), __wprm( 'List' ) ],
        fields: [ 'notes' ],
        when: ( { notes } ) => notes && notes.toggleList,
        run: ( { notes } ) => notes.toggleList( 'bulleted-list' ),
    },
    {
        id: 'numbered-list',
        label: __wprm( 'Numbered list' ),
        keywords: [ __wprm( 'Numbered points' ), __wprm( 'List' ) ],
        fields: [ 'notes' ],
        when: ( { notes } ) => notes && notes.toggleList,
        run: ( { notes } ) => notes.toggleList( 'numbered-list' ),
    },
    {
        // Also what "@" lists in a step (fields/FieldRichText/useSlashMenu.js).
        id: 'ingredient-reference',
        label: __wprm( 'Ingredient' ),
        keywords: [ __wprm( 'Inline ingredient' ), __wprm( 'Ingredient reference' ) ],
        fields: [ 'step' ],
        when: ( { recipe } ) => getNamedIngredients( recipe ).length,
        children: ( { recipe } ) => getInlineIngredientOptions( recipe ).map( ( option ) => ( {
            id: `ingredient-${ option.uid }`,
            label: option.name,
            note: option.amount,
            indent: option.split,
            done: option.used ? __wprm( 'Already in a step' ) : '',
            run: ( { editor } ) => insertIngredientReference( editor, option.uid, option.text ),
        } ) ),
    },
    {
        id: 'link',
        label: __wprm( 'Link' ),
        keywords: [ 'URL' ],
        when: ( { toolbar } ) => allowsLinks( toolbar ),
        run: ( { editor } ) => addInline( editor, 'link' ),
    },
    {
        id: 'affiliate-link',
        label: __wprm( 'Affiliate link' ),
        keywords: [ 'Easy Affiliate Links' ],
        when: ( { toolbar } ) => 'undefined' !== typeof window.EAFL_Modal && allowsLinks( toolbar ),
        run: ( { editor } ) => addAffiliateLink( editor ),
    },
    {
        id: 'notes-tip',
        label: __wprm( 'Tip' ),
        fields: [ 'notes' ],
        when: ( { notes } ) => notes && notes.insertTip,
        run: ( { notes } ) => notes.insertTip(),
    },
    {
        id: 'notes-image',
        label: __wprm( 'Image' ),
        keywords: [ __wprm( 'Photo' ), __wprm( 'Media' ) ],
        fields: [ 'notes' ],
        when: ( { notes } ) => notes && notes.insertImage,
        run: ( { notes } ) => notes.insertImage(),
    },
    {
        // A block of HTML of its own, kept exactly as written: a table, an embed, a shortcode.
        id: 'notes-html',
        label: __wprm( 'HTML block' ),
        keywords: [ 'HTML', __wprm( 'Code' ), __wprm( 'Embed' ), __wprm( 'Table' ) ],
        fields: [ 'notes' ],
        when: ( { notes } ) => notes && notes.insertHtml,
        run: ( { notes } ) => notes.insertHtml(),
    },
    {
        id: 'tip-below',
        label: __wprm( 'Tip below' ),
        fields: [ 'step' ],
        when: ( { row } ) => row && row.addTipBelow,
        run: ( { row } ) => row.addTipBelow(),
    },
    {
        // A group above the step, its name focused; an empty step stays for the group's first.
        id: 'group-heading',
        label: __wprm( 'Group heading' ),
        fields: [ 'step' ],
        when: ( { row } ) => row && row.addGroup,
        run: ( { row } ) => row.addGroup(),
    },
    {
        id: 'step-photo',
        label: __wprm( 'Step photo' ),
        keywords: [ __wprm( 'Image' ) ],
        fields: [ 'step' ],
        tool: 'instructions.step-media',
        when: ( { row } ) => row && row.addPhoto,
        run: ( { row } ) => row.addPhoto(),
    },
    {
        id: 'step-video',
        label: __wprm( 'Step video' ),
        fields: [ 'step' ],
        tool: 'instructions.step-media',
        when: ( { row } ) => row && row.addVideo,
        run: ( { row } ) => row.addVideo(),
    },
    {
        id: 'temperature',
        label: __wprm( 'Temperature' ),
        keywords: [ __wprm( 'Oven' ), __wprm( 'Degrees' ) ],
        // Notes don't take the temperature element.
        when: ( { field } ) => 'notes' !== field,
        run: ( { editor } ) => addInline( editor, 'temperature' ),
    },
    {
        id: 'timer',
        label: __wprm( 'Timer' ),
        keywords: [ __wprm( 'Minutes' ), 'clock' ],
        run: ( { editor } ) => wrapSelection( editor, '[timer minutes=0]', '[/timer]' ),
    },
    {
        id: 'snippet',
        label: __wprm( 'Snippet' ),
        keywords: [ __wprm( 'Saved text' ) ],
        // Nothing to choose without snippets. The editor loads them when it opens; when that
        // failed, choosing it tries again and says so.
        when: ( { snippets } ) => snippets && ( 0 < snippets.getItems().length || 'error' === snippets.status ),
        children: async ( { snippets } ) => {
            if ( ! snippets || ! await snippets.refresh() ) { throw new Error( 'Could not load snippets' ); }
            return snippets.getItems().map( ( snippet ) => ( {
                id: `snippet-${ snippet.id }`,
                label: snippet.name,
                run: ( { editor, field } ) => {
                    if ( 'notes' === field ) {
                        insertNotesHtml( editor, snippet.content );
                    } else {
                        insertHtml( editor, snippet.content, [ 'ingredient-notes', 'equipment-notes' ].includes( field ) );
                    }
                },
            } ) );
        },
    },
    {
        id: 'special-character',
        label: __wprm( 'Special character' ),
        keywords: [ __wprm( 'Fraction' ), __wprm( 'Degrees' ), __wprm( 'Symbol' ) ],
        children: () => SPECIAL_CHARACTERS.map( ( { character, name } ) => ( {
            id: `character-${ character }`,
            label: character,
            note: name,
            keywords: [ name ],
            run: ( { editor } ) => insertCharacter( editor, character ),
        } ) ),
    },
];

const getNamedIngredients = ( recipe ) => ( recipe && recipe.ingredients_flat ? recipe.ingredients_flat : [] )
    .filter( ( row ) => 'ingredient' === row.type && row.name );

/**
 * The commands a rich text field offers in its "/" menu, through `modalRecipeCommands`.
 *
 * @param {Object} context
 * @param {string} context.field      Field, see above.
 * @param {Object} context.tools      Resolved tools by id, as the shell has them.
 * @param {Object} context.toolLabels Tool labels by id.
 * @return {Array} Commands with `state` ('on' or 'turns-on') and `toolLabel`.
 */
export const getSlashCommands = ( context ) => {
    const commands = hooks.applyFilters( 'modalRecipeCommands', getBuiltInCommands(), { ...context, surface: 'slash' } );

    return ( Array.isArray( commands ) ? commands : [] )
        .filter( ( command ) => command && command.label && ( command.run || command.children ) )
        .filter( ( command ) => ! command.surfaces || command.surfaces.includes( 'slash' ) )
        .filter( ( command ) => ! command.fields || command.fields.includes( context.field ) )
        .filter( ( command ) => {
            try {
                return ! command.when || command.when( context );
            } catch ( e ) {
                return false;
            }
        } )
        .map( ( command ) => ( {
            ...command,
            // A tool this site's editor doesn't know: nothing to follow, so not offered.
            state: command.tool ? ( context.tools[ command.tool ] ? getCommandState( context.tools[ command.tool ] ) : 'hidden' ) : 'on',
            toolLabel: command.tool && context.toolLabels[ command.tool ] ? context.toolLabels[ command.tool ] : '',
        } ) )
        .filter( ( command ) => 'hidden' !== command.state );
};
