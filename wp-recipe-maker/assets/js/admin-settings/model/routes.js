/**
 * The address of the page (docs/plans/archive/20.0.0-settings-page.md, sections 2.4 and 3.1): one
 * chapter at a time, with the chapter and setting in the hash, so Back/Forward and reload work.
 *
 *   #overview                      Overview (also an empty hash)
 *   #<chapter>                     A chapter
 *   #<chapter>/<setting_id>        A chapter, scrolled to a setting that gets marked
 *   #defaults                      Different from defaults
 *   #settings-tools/<tab>          Settings Tools: export, reset, history
 *
 * Links from before keep working: #<setting_id>, #wprm-settings-group-<group id> and the
 * subgroup anchors of the old page.
 */

import { placeOf } from './chapters';

export const TOOLS_TABS = [ 'export', 'reset', 'history' ];

/**
 * Anchors of the old page that were not a setting, group or subgroup.
 */
export const LEGACY_ANCHORS = {
    // Earlier Home, Help and update notices linked directly to group IDs.
    licenseKey: { view: 'chapter', chapter: 'license-key' },
    recipeSnippets: { view: 'chapter', chapter: 'recipe-snippets' },
    adjustableServings: { view: 'chapter', chapter: 'adjustable-servings' },
    unitConversion: { view: 'chapter', chapter: 'unit-conversion' },
    recipeRatings: { view: 'chapter', chapter: 'star-ratings' },
    // The reset button of the old Settings Tools group; the old search jumped there.
    'wprm-settings-tools-reset-defaults': { view: 'chapter', chapter: 'settings-tools', tab: 'reset' },
};

/**
 * Read a hash.
 *
 * @param {string} hash  window.location.hash.
 * @param {Object} built From buildChapters().
 * @return {Object} { view: overview|chapter|defaults|tools, chapter, setting, section, tab, legacy: true when it was an old link }
 */
export const parseHash = ( hash, built, values = {} ) => {
    const raw = decodeURIComponent( String( hash || '' ).replace( /^#\/?/, '' ) );

    if ( ! raw || 'overview' === raw ) {
        return { view: 'overview' };
    }
    if ( 'defaults' === raw ) {
        return { view: 'defaults' };
    }

    const [ first, second ] = raw.split( '/' );

    if ( 'settings-tools' === first && built.chapters[ 'settings-tools' ] ) {
        return { view: 'chapter', chapter: 'settings-tools', tab: TOOLS_TABS.includes( second ) ? second : 'export' };
    }

    if ( built.chapters[ first ] ) {
        const route = { view: 'chapter', chapter: first };
        if ( second && built.places && ( built.places[ second ] || [] ).some( ( place ) => place.chapter === first ) ) {
            route.setting = second;
        } else if ( second ) {
            route.section = second;
        }
        return route;
    }

    // Old links: other anchors of the old page.
    if ( LEGACY_ANCHORS[ raw ] && built.chapters[ LEGACY_ANCHORS[ raw ].chapter ] ) {
        return { ...LEGACY_ANCHORS[ raw ], legacy: true };
    }

    // Old links: a setting id.
    if ( built.settingIndex[ raw ] ) {
        const place = placeOf( built, raw, values );
        return { view: 'chapter', chapter: place.chapter, setting: raw, legacy: true };
    }

    // Old links: a group.
    const group = /^wprm-settings-group-(.+)$/.exec( raw );
    if ( group && built.groupIndex[ group[1] ] ) {
        const route = { view: 'chapter', chapter: built.groupIndex[ group[1] ], legacy: true };
        const chapter = built.chapters[ route.chapter ];
        // Several groups in one chapter: start at the first section of that group.
        if ( chapter && 1 < chapter.groups.length ) {
            const section = chapter.sections.find( ( s ) => s.group === group[1] );
            if ( section ) {
                route.section = section.id;
            }
        }
        return route;
    }

    // Old links: a subgroup.
    if ( built.anchorIndex[ raw ] ) {
        return { view: 'chapter', chapter: built.anchorIndex[ raw ].chapter, section: built.anchorIndex[ raw ].section, legacy: true };
    }

    return { view: 'overview', unknown: raw };
};

/**
 * Write a route as a hash.
 *
 * @param {Object} route From parseHash() or built by the page.
 * @return {string} With the leading #.
 */
export const buildHash = ( route ) => {
    if ( ! route || 'overview' === route.view ) {
        return '#overview';
    }
    if ( 'defaults' === route.view ) {
        return '#defaults';
    }
    if ( 'settings-tools' === route.chapter ) {
        return `#settings-tools/${ route.tab || 'export' }`;
    }
    if ( route.setting ) {
        return `#${ route.chapter }/${ route.setting }`;
    }
    if ( route.section ) {
        return `#${ route.chapter }/${ route.section }`;
    }
    return `#${ route.chapter }`;
};
