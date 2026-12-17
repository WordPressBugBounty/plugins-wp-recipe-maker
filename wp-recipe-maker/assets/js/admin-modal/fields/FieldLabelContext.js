import { createContext } from 'react';

/**
 * The id of the visible label of the FieldContainer a field is in, so the field's own input
 * gets that label as its accessible name (aria-labelledby). Null outside a labelled container.
 */
const FieldLabelContext = createContext( null );

export default FieldLabelContext;
