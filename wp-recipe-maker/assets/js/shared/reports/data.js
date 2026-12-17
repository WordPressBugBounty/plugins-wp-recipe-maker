// Keep small positive averages distinct from zero without rounding the data used for sorting or CSV.
export function formatAverage( value, format ) {
    return value > 0 && value < 0.01 ? '<' + format( 0.01 ) : format( value );
}

// All date boundaries come from WordPress, including the first day of a comparison.
export function periodFor( context, key ) {
    const dates = context.dates[ key ];
    const limited = context.retention && 'unlimited' !== context.retention;
    const covers = start => (
        ( ! limited || ( Date.parse( context.today ) - Date.parse( start ) ) / 86400000 <= Number( context.retention ) )
        && ( ! context.retention || ( context.oldest && context.oldest <= start ) )
    );
    return {
        label: dates && `${ dates.start } – ${ context.today }`,
        previous: dates && covers( dates.previous ) && ( ! context.retention || !! context.enabled )
            ? `${ dates.previous } – ${ dates.end }` : null,
        partial: !! dates && ! covers( dates.start ),
    };
}

export function selectRows( rows, search, range, sort, descending ) {
    const query = search.trim().toLocaleLowerCase();
    const { from, to } = range || {};
    return rows.filter( row =>
        ( row.name.toLocaleLowerCase().includes( query ) || String( row.id ) === query )
        && ( ! from || row.date >= from )
        && ( ! to || row.date.slice( 0, 10 ) <= to )
    ).sort( ( a, b ) => {
        const order = typeof a[ sort ] === 'string'
            ? a[ sort ].localeCompare( b[ sort ] )
            : a[ sort ] - b[ sort ];
        return ( descending ? -order : order ) || a.id - b.id;
    } );
}

// The download uses the same columns and sorted matches, before pagination.
export const csvRows = ( columns, rows ) => rows.map( row => columns.map( ( { key } ) => {
    const value = row[ key ];
    return typeof value === 'string' && /^\s*[=+@-]/.test( value ) ? "'" + value : value;
} ) );
