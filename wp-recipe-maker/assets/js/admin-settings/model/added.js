/**
 * What each version added to the Settings page, newest version first: whole chapters (by slug)
 * and single settings (by id), in the order they are listed on the Overview.
 *
 * When a release adds settings worth pointing out, add a version on top (its version number as
 * the free plugin has it, "20.1.0"). This is a hand-picked list, so a setting nobody needs to
 * hear about can be left out. Older versions stay in the list: the Overview card shows every
 * version newer than what a user marked as seen ("New since your last visit"), so someone who
 * skipped a release still hears about it. A user who never marked anything sees everything here
 * on a site that was updated, and only what came after the site's first version on a new install
 * (newSince()). Chapters and settings this page does not show (another edition's add-on that is
 * not in the catalogue, a removed id) are skipped, and so is a setting inside a chapter that is
 * listed as a whole; a version with nothing left to show is skipped.
 */
export const ADDED = [
    {
        version: '20.0.0',
        chapters: [ 'email-collection' ],
        settings: [
            'abilities_exposure',
            'features_abilities_access',
            'abilities_edit_live',
            'template_builtin_fonts',
            'recipe_modal_notes_editor',
            'adjustable_servings_result_line',
            'recipe_collections_shopping_list_range',
            'recipe_roundup_metadata_provider',
        ],
    },
];

/**
 * One version's additions that this page shows.
 *
 * @param {Object}   entry    { version, chapters, settings } from ADDED.
 * @param {Object}   built    From buildChapters().
 * @param {Object}   details  id => row (with chapterName), for the names of settings.
 * @param {Function} included id => whether the edition includes the setting.
 * @return {Array} [ { key, name, chapter, setting, where, required } ]
 */
const entryItems = ( entry, built, details, included ) => {
    const items = [];
    const whole = new Set();
    ( entry.chapters || [] ).forEach( ( slug ) => {
        const chapter = built.chapters[ slug ];
        if ( ! chapter ) {
            return;
        }
        whole.add( slug );
        items.push( {
            key: `chapter:${ slug }`,
            name: chapter.name,
            chapter: slug,
            setting: '',
            where: '',
            required: built.upgrade.includes( chapter ) ? chapter.required || '' : '',
        } );
    } );
    ( entry.settings || [] ).forEach( ( id ) => {
        const place = built.settingIndex[ id ];
        const row = details[ id ];
        if ( ! place || ! row || ! row.name || 'setting' !== place.kind || whole.has( place.chapter ) ) {
            return;
        }
        const chapter = built.chapters[ place.chapter ];
        items.push( {
            key: `setting:${ id }`,
            name: row.name,
            chapter: place.chapter,
            setting: id,
            where: chapter.name,
            required: included( id ) ? '' : row.required || chapter.required || '',
        } );
    } );
    return items;
};

/**
 * The number parts of a version ("20.1.0-beta2" => [ 20, 1, 0 ]). A suffix after the numbers
 * (beta, RC, a development build) is ignored, so a beta counts as its release.
 *
 * @param {string} version Version.
 * @return {Array|null} Numbers, null when the text does not start with one.
 */
const versionParts = ( version ) => {
    const match = /^\s*v?(\d+(?:\.\d+)*)/i.exec( String( undefined === version || null === version ? '' : version ) );
    return match ? match[1].split( '.' ).map( ( part ) => parseInt( part, 10 ) ) : null;
};

/**
 * Compare two versions by their number parts: 20.0.0 < 20.1.0 < 20.10.0, 20.1 = 20.1.0.
 *
 * @param {string} a Version.
 * @param {string} b Version.
 * @return {number} Below 0 when a is older, 0 when the same, above 0 when a is newer. A text
 *                  that is no version counts as older than every version.
 */
export const compareVersions = ( a, b ) => {
    const left = versionParts( a );
    const right = versionParts( b );
    if ( ! left || ! right ) {
        return ( left ? 1 : 0 ) - ( right ? 1 : 0 );
    }
    for ( let i = 0; i < Math.max( left.length, right.length ); i++ ) {
        const difference = ( left[ i ] || 0 ) - ( right[ i ] || 0 );
        if ( difference ) {
            return difference;
        }
    }
    return 0;
};

/**
 * Up to which version a user has seen the additions: what they marked as seen, else the version
 * a new install started on (nothing from before it is new there), else nothing (a site that was
 * updated: everything in ADDED is new).
 *
 * @param {Object} preferences The user's preferences of this page ({ seen_version }).
 * @param {Object} site        { first_version }: the version a new install started on, '' otherwise.
 * @return {string} Version, '' for none.
 */
export const seenUpTo = ( preferences, site ) => {
    if ( preferences && versionParts( preferences.seen_version ) ) {
        return String( preferences.seen_version );
    }
    if ( site && versionParts( site.first_version ) ) {
        return String( site.first_version );
    }
    return '';
};

/**
 * Every version's additions newer than what a user has seen, newest first (the Overview card).
 *
 * @param {Object}   built    From buildChapters().
 * @param {Object}   details  id => row (with chapterName), for the names of settings.
 * @param {Function} included id => whether the edition includes the setting.
 * @param {string}   seen     From seenUpTo(): '' for nothing seen.
 * @param {Array}    added    ADDED, or a list like it.
 * @return {Array} [ { version, items } ], versions with nothing this page shows left out.
 */
export const newSince = ( built, details, included, seen, added = ADDED ) => [ ...added ]
    .filter( ( entry ) => versionParts( entry.version ) && ( ! seen || 0 < compareVersions( entry.version, seen ) ) )
    .sort( ( a, b ) => compareVersions( b.version, a.version ) )
    .map( ( entry ) => ( { version: entry.version, items: entryItems( entry, built, details, included ) } ) )
    .filter( ( release ) => release.items.length );

/**
 * The newest version's additions that this page shows.
 *
 * @param {Object}   built    From buildChapters().
 * @param {Object}   details  id => row (with chapterName), for the names of settings.
 * @param {Function} included id => whether the edition includes the setting.
 * @param {Array}    added    ADDED, or a list like it.
 * @return {Object|null} { version, items: [ { key, name, chapter (slug), setting (id or ''), where (chapter name, '' for a chapter), required (edition it needs, '' when the site has it) } ] }, or null when there is nothing to show.
 */
export const recentlyAdded = ( built, details, included, added = ADDED ) => {
    for ( const entry of added ) {
        const items = entryItems( entry, built, details, included );
        if ( items.length ) {
            return { version: entry.version, items };
        }
    }
    return null;
};
