/**
 * The compact layout of a run of rows (docs/plans/archive/20.0.0-settings-page.md, section 3.4, mockup
 * "compact"): texts in a "Where it shows / Text" table, colours and sizes side by side in a grid.
 * Only for runs that are mostly texts, colours and sizes; everything else keeps one row each.
 */

// At least this many settings go into the table and grid together...
export const COMPACT_MIN = 4;
// ...and they are at least this share of the run's settings.
export const COMPACT_SHARE = 0.6;

const LOOK_TYPES = [ 'color', 'number' ];

/**
 * Split a run of rows into the rows that stay rows, the texts table and the looks grid.
 *
 * @param {Array}    items   [ { row, state } ] in order.
 * @param {Function} isPlain Whether a text setting is a plain text (not a key or a capability).
 * @return {Object|null} { other, texts, looks } or null when the run stays as rows.
 */
export const compactParts = ( items, isPlain = () => true ) => {
    const settings = items.filter( ( { row } ) => 'setting' === row.kind && row.id );
    const usable = ( { state } ) => ! state || 'paid' !== state.state;
    let texts = settings.filter( ( item ) => 'text' === item.row.type && usable( item ) && isPlain( item.row ) );
    let looks = settings.filter( ( item ) => LOOK_TYPES.includes( item.row.type ) && usable( item ) );
    // A table of one text or a grid of one value saves nothing.
    texts = 2 <= texts.length ? texts : [];
    looks = 2 <= looks.length ? looks : [];
    const count = texts.length + looks.length;
    if ( count < COMPACT_MIN || count < settings.length * COMPACT_SHARE ) {
        return null;
    }
    const compact = new Set( [ ...texts, ...looks ] );
    return {
        other: items.filter( ( item ) => ! compact.has( item ) ),
        texts,
        looks,
    };
};
