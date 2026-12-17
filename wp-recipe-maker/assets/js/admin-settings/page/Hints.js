import React, { createContext, useContext } from 'react';

import { __wprm } from 'Shared/Translations';

import { conditionText } from '../model/dependencies';
import { formatValue } from '../model/values';

/**
 * The hints under switches of the chapter on screen (option A, Brecht 2026-12-08): setting id =>
 * [ { key, dependency, count, sections } ]. Empty outside a chapter (search results, Defaults).
 */
export const HintsContext = createContext( {} );

/**
 * The hints under one setting.
 *
 * @param {string} id Setting id.
 * @return {Array}
 */
export const useHints = ( id ) => {
    const hints = useContext( HintsContext );
    return ( id && hints[ id ] ) || [];
};

export const hintDomId = ( controlId ) => `${ controlId }-hint`;

/**
 * "3 more settings when this is on.", "1 more setting when this is Jump to the comments section.",
 * "25 more settings in 5 sections when this is on: Units, …".
 *
 * @param {Object} hint    { dependency, count, sections }.
 * @param {Object} setting The setting the hint is under.
 * @return {string}
 */
export const hintText = ( hint, setting ) => {
    const condition = conditionText( hint.dependency, setting, formatValue ).replace( '%setting%', __wprm( 'this' ) );
    let text;
    if ( 1 < hint.sections.length ) {
        text = __wprm( '%count% more settings in %number% sections when %condition%: %names%.' )
            .replace( '%number%', hint.sections.length )
            .replace( '%names%', hint.sections.join( ', ' ) );
    } else if ( 1 === hint.sections.length ) {
        text = ( 1 === hint.count ? __wprm( '1 more setting in %section% when %condition%.' ) : __wprm( '%count% more settings in %section% when %condition%.' ) )
            .replace( '%section%', hint.sections[0] );
    } else {
        text = 1 === hint.count ? __wprm( '1 more setting when %condition%.' ) : __wprm( '%count% more settings when %condition%.' );
    }
    return text.replace( '%count%', hint.count ).replace( '%condition%', condition );
};

/**
 * The quiet line under a setting that others wait for. No box, no link: changing the setting
 * above it is what shows them. Tied to the control through aria-describedby (hintDomId).
 *
 * @param {Object} props
 * @param {Object} props.row       The setting.
 * @param {Array}  props.hints     From useHints().
 * @param {string} props.controlId The control's id.
 */
export const Hints = ( { row, hints, controlId } ) => {
    if ( ! hints.length ) {
        return null;
    }
    return (
        <div className="wprm-sp-hint" id={ hintDomId( controlId ) }>
            { hints.map( ( hint ) => <p key={ hint.key }>{ hintText( hint, row ) }</p> ) }
        </div>
    );
};
