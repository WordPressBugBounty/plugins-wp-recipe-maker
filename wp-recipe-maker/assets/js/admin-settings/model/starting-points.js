/**
 * Starting points (docs/plans/archive/20.0.0-settings-page.md, section 11.10): one question a blogger can
 * answer that fills in several settings of a chapter at once, as unsaved changes on the page.
 *
 * By chapter slug: where the box sits (`after` a setting's row, or `before` one), the switch that
 * must be on for it to show (`needs`, optional), whether the site is asked first what a pick must
 * not change (`asks`, see offeredChoices()), its title and line, and the choices with the values
 * each one sets. Another chapter gets starting points by adding an entry here; the box
 * (page/StartingPoints.js) and the rules below work for every entry.
 *
 * Unit Conversion: recipes store their converted amounts by unit system number, so the first
 * system stays US and the second stays Metric. A starting point sets which system the blogger
 * writes in and the cup and spoon sizes of that system (the conversion reads the written amounts
 * with them); nothing else. "United Kingdom" would give the same values as Metric, so there is
 * no choice for it.
 *
 * Adjustable Servings: whether amounts read as fractions or as decimals after a reader changes the
 * servings, and with which decimal sign. The largest denominator, fractions for the servings
 * themselves and the choice per unit system (Unit Conversion) stay as they are.
 */
import { __wprm } from 'Shared/Translations';

import { sameValue } from './values';

/**
 * Every chapter's starting points.
 *
 * @return {Object} slug => { after or before, needs, asks, title, description, choices: [ { key, name, detail, values } ] }
 */
export const startingPoints = () => ( {
    'unit-conversion': {
        after: 'unit_conversion_enabled',
        needs: 'unit_conversion_enabled',
        asks: true,
        title: __wprm( 'Start from how you write your recipes' ),
        description: __wprm( 'Fills in which unit system you write in and its cup and spoon sizes. You can change every setting afterwards.' ),
        choices: [
            {
                key: 'us',
                name: __wprm( 'US cups and ounces' ),
                detail: __wprm( 'Readers can switch to metric · cup 236.59 ml' ),
                values: {
                    unit_conversion_system_default: '1',
                    unit_conversion_system_1_cup_type: 'us_customary',
                    unit_conversion_system_1_tablespoon_type: 'us_customary',
                    unit_conversion_system_1_teaspoon_type: 'us_customary',
                },
            },
            {
                key: 'metric',
                name: __wprm( 'Metric, grams and millilitres' ),
                detail: __wprm( 'Readers can switch to US cups · cup 250 ml · tablespoon 15 ml' ),
                values: {
                    unit_conversion_system_default: '2',
                    unit_conversion_system_2_cup_type: 'metric',
                    unit_conversion_system_2_tablespoon_type: 'metric',
                    unit_conversion_system_2_teaspoon_type: 'metric',
                },
            },
            {
                key: 'australia',
                name: __wprm( 'Australia' ),
                detail: __wprm( 'Metric with a 20 ml tablespoon · cup 250 ml' ),
                values: {
                    unit_conversion_system_default: '2',
                    unit_conversion_system_2_cup_type: 'metric',
                    unit_conversion_system_2_tablespoon_type: 'australian',
                    unit_conversion_system_2_teaspoon_type: 'metric',
                },
            },
        ],
    },
    'adjustable-servings': {
        before: 'fractions_enabled',
        title: __wprm( 'Start from how amounts should read' ),
        description: __wprm( 'Sets whether amounts show as fractions or as decimals after a reader changes the servings. You can change every setting afterwards.' ),
        choices: [
            {
                key: 'fractions',
                name: __wprm( 'Fractions' ),
                detail: __wprm( '1 ½ cups · ¾ tsp' ),
                values: {
                    fractions_enabled: true,
                    fractions_use_mixed: true,
                    fractions_use_symbols: true,
                },
            },
            {
                key: 'decimal-point',
                name: __wprm( 'Decimals with a point' ),
                detail: __wprm( '1.5 cups · 0.75 tsp' ),
                values: {
                    fractions_enabled: false,
                    decimal_separator: 'point',
                },
            },
            {
                key: 'decimal-comma',
                name: __wprm( 'Decimals with a comma' ),
                detail: __wprm( '1,5 cups · 0,75 tsp' ),
                values: {
                    fractions_enabled: false,
                    decimal_separator: 'comma',
                },
            },
        ],
    },
} );

/**
 * The starting points whose box sits at a setting's row.
 *
 * @param {string} id     Setting id.
 * @param {Object} points From startingPoints().
 * @return {Object|null} { slug, point, place: 'after' or 'before' }
 */
export const pointsAt = ( id, points = startingPoints() ) => {
    const slug = Object.keys( points ).find( ( key ) => points[ key ].after === id || points[ key ].before === id );
    return slug ? { slug, point: points[ slug ], place: points[ slug ].after === id ? 'after' : 'before' } : null;
};

/**
 * The choices a site is offered: not the ones that would change a setting the site must keep
 * (WPRM_Settings_Page::get_starting_point_locks()). With fewer than two left there is nothing to
 * choose, and no box.
 *
 * @param {Object} point  A chapter's starting points.
 * @param {Object} saved  Saved values.
 * @param {Array}  locked Setting ids a pick must not change.
 * @return {Array} Choices, [] when fewer than two are left.
 */
export const offeredChoices = ( point, saved, locked = [] ) => {
    const choices = point.choices.filter( ( choice ) => locked.every( ( id ) => ! Object.prototype.hasOwnProperty.call( choice.values, id ) || sameValue( choice.values[ id ], saved[ id ] ) ) );
    return 2 <= choices.length ? choices : [];
};

/**
 * The choice the values on the page match, '' for none.
 *
 * @param {Object} point  A chapter's starting points.
 * @param {Object} values Values on the page (saved with the unsaved changes).
 * @return {string} Choice key.
 */
export const matchingChoice = ( point, values ) => {
    const match = point.choices.find( ( choice ) => Object.keys( choice.values ).every( ( id ) => sameValue( values[ id ], choice.values[ id ] ) ) );
    return match ? match.key : '';
};

/**
 * What picking a choice changes: only the settings that differ from it on the page now, and what
 * they were just before (an unsaved value included), for Undo.
 *
 * @param {Object} choice A choice.
 * @param {Object} values Values on the page.
 * @param {Object} saved  Saved values, to know later whether a save came in between.
 * @return {Object} { key, changes: id => value, before: id => value, saved: id => saved value at the pick }
 */
export const pickChanges = ( choice, values, saved = {} ) => {
    const changes = {};
    const before = {};
    const savedThen = {};
    Object.keys( choice.values ).forEach( ( id ) => {
        if ( ! sameValue( values[ id ], choice.values[ id ] ) ) {
            changes[ id ] = choice.values[ id ];
            before[ id ] = values[ id ];
            savedThen[ id ] = saved[ id ];
        }
    } );
    return { key: choice.key, changes, before, saved: savedThen };
};

/**
 * The settings of a pick that Undo can still put back: the ones that still have the value the
 * pick gave them. None once one of the pick's settings was saved since (the pick is then part of
 * the site), and none after a Discard took the pick's values away.
 *
 * A pick that put a row back on its saved value (it replaced an unsaved edit) leaves no unsaved
 * change behind, and can still be undone.
 *
 * @param {Object|null} pick   From pickChanges().
 * @param {Object}      values Values on the page now.
 * @param {Object}      saved  Saved values now.
 * @return {Array} Setting ids.
 */
export const pickInPlace = ( pick, values, saved = {} ) => {
    if ( ! pick ) {
        return [];
    }
    const ids = Object.keys( pick.changes );
    if ( ids.some( ( id ) => ! sameValue( saved[ id ], ( pick.saved || {} )[ id ] ) ) ) {
        return [];
    }
    return ids.filter( ( id ) => sameValue( values[ id ], pick.changes[ id ] ) );
};

/**
 * What Undo of a pick changes: each setting back to what it was just before the pick, as long as
 * it still has the value the pick gave it (a setting changed by hand since keeps that change).
 *
 * @param {Object} pick   From pickChanges().
 * @param {Object} values Values on the page now.
 * @return {Object} id => value
 */
export const undoPick = ( pick, values ) => {
    const changes = {};
    Object.keys( pick.changes ).forEach( ( id ) => {
        if ( sameValue( values[ id ], pick.changes[ id ] ) ) {
            changes[ id ] = pick.before[ id ];
        }
    } );
    return changes;
};

/**
 * Whether the box starts open: every setting its choices can set still has its default as saved,
 * so the question was not answered yet. A setting without a saved value has its default. Other
 * settings of the chapter do not count: some are not even shown (the legacy template mode's).
 *
 * @param {Object} point    A chapter's starting points.
 * @param {Object} saved    Saved values.
 * @param {Object} defaults Defaults.
 * @return {boolean}
 */
export const startsOpen = ( point, saved, defaults ) => [ ...new Set( point.choices.flatMap( ( choice ) => Object.keys( choice.values ) ) ) ]
    .filter( ( id ) => Object.prototype.hasOwnProperty.call( defaults, id ) && Object.prototype.hasOwnProperty.call( saved, id ) )
    .every( ( id ) => sameValue( saved[ id ], defaults[ id ] ) );
