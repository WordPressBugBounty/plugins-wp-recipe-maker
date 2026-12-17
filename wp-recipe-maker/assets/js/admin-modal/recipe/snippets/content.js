import he from 'he';

// References carry a fallback label, but their uid belongs to the source recipe.
// Retain the label and ordinary formatting; timers, temperatures and tips are portable.
export const toSnippetHtml = ( html ) => String( html || '' )
    .replace( /<wprm-code>(.*?)<\/wprm-code>/gis, ( match, content ) => he.encode( toSnippetHtml( he.decode( content ) ), { useNamedReferences: true } ) )
    .replace( /<\/?wprm-(?:ingredient|equipment|step|instruction)(?:-reference)?\b[^>]*>/gi, '' )
    .replace( /\[wprm-(?:ingredient|equipment|step|instruction)(?:-reference)?\b([^\]]*)\]/gi, ( match, attributes ) => {
        const text = attributes.match( /\btext\s*=\s*(?:"([^"]*)"|'([^']*)')/i );
        return text ? he.encode( he.decode( text[1] ?? text[2] ), { useNamedReferences: true } ) : '';
    } )
    .replace( /\[\/?adjustable\b[^\]]*\]/gi, '' )
    .replace( /\[wprm-pan-size\b[^\]]*\]/gi, 'pan size' );
