/**
 * "Worth a look" on the Overview: the failing checks of WPRM_Settings_Checks, split into the
 * lines the card shows and the ones dismissed on this site.
 */

// Lines shown before "and N more".
export const WORTH_A_LOOK_LIMIT = 5;

/**
 * The card's lines.
 *
 * @param {Object} checks { items: [ { id, state, text, … } ], dismissed: [ id ] } from the facts.
 * @return {Object} { lines: [], hidden: [] } Failing checks, not dismissed and dismissed.
 */
export const cardLines = ( checks ) => {
    const items = checks && Array.isArray( checks.items ) ? checks.items : [];
    const dismissed = new Set( checks && Array.isArray( checks.dismissed ) ? checks.dismissed : [] );
    const failing = items.filter( ( check ) => check && check.id && 'fail' === check.state && 'string' === typeof check.text && check.text );
    return {
        lines: failing.filter( ( check ) => ! dismissed.has( check.id ) ),
        hidden: failing.filter( ( check ) => dismissed.has( check.id ) ),
    };
};

/**
 * The checks with one check dismissed or brought back, for showing it before the server answers.
 *
 * @param {Object}  checks    From the facts.
 * @param {string}  id        Check id.
 * @param {boolean} dismissed Whether it is dismissed.
 * @return {Object} New checks.
 */
export const withDismissed = ( checks, id, dismissed ) => {
    const without = ( checks && Array.isArray( checks.dismissed ) ? checks.dismissed : [] ).filter( ( other ) => other !== id );
    return { ...checks, dismissed: dismissed ? [ ...without, id ] : without };
};

/**
 * The checks as the card shows them: the last ones the server confirmed, with the hide and show
 * clicks that are not confirmed yet on top. An answer to an older click never undoes a newer one.
 *
 * @param {Object} checks  From the facts (as the server last confirmed them).
 * @param {Object} pending id => dismissed, clicks waiting for their answer (the newest per id).
 * @return {Object} Checks to show.
 */
export const withPending = ( checks, pending ) => Object.keys( pending || {} ).reduce( ( shown, id ) => withDismissed( shown, id, pending[ id ] ), checks );

/**
 * The click queue after one answer: the answered click leaves the queue, and its id stays
 * pending only while a newer click for the same id waits.
 *
 * @param {Array}  queue   [ { id, dismissed } ], the answered click first.
 * @param {Object} pending id => dismissed.
 * @return {Object} { queue, pending }
 */
export const afterAnswer = ( queue, pending ) => {
    const [ answered, ...rest ] = queue;
    const next = { ...pending };
    if ( answered && ! rest.some( ( click ) => click.id === answered.id ) ) {
        delete next[ answered.id ];
    }
    return { queue: rest, pending: next };
};

/**
 * Where a check's action goes on this page: its setting when the page shows it, else its chapter.
 *
 * @param {Object} action { chapter, setting } of a check.
 * @param {Object} built  From buildChapters().
 * @return {Object|false} A navigate() target, or false when the page has no such chapter.
 */
export const actionTarget = ( action, built ) => {
    if ( ! action || ! action.chapter ) {
        return false;
    }
    const place = action.setting && built.settingIndex[ action.setting ];
    if ( place && built.chapters[ place.chapter ] ) {
        return { view: 'chapter', chapter: place.chapter, setting: action.setting };
    }
    return built.chapters[ action.chapter ] ? { view: 'chapter', chapter: action.chapter } : false;
};
