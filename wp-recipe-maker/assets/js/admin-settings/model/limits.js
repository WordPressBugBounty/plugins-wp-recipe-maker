/**
 * The time limits of the Settings page's writes, as browser tests may set them. Pure.
 */

// The shortest limit a test may set: anything shorter would give up on every ordinary request.
export const SHORTEST_LIMIT = 50;

/**
 * A test's limit, if it is a number: never longer than the real limit, never shorter than 50 ms.
 *
 * @param {*}      value   What the test set.
 * @param {number} longest The real limit.
 * @return {number}
 */
export const shortenedLimit = ( value, longest ) => {
    const number = Number( value );
    if ( ! Number.isFinite( number ) || number <= 0 ) {
        return longest;
    }
    return Math.min( longest, Math.max( SHORTEST_LIMIT, number ) );
};
