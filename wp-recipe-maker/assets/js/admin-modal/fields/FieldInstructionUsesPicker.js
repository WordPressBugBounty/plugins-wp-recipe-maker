import React, { useMemo, useRef, useState } from 'react';

import { __wprm } from 'Shared/Translations';

import SlashMenu from './FieldRichText/SlashMenu';
import { useShortcutLayer } from '../recipe/shell/layers';
import { filterByQuery } from '../recipe/writing/slash';

let lastPickerId = 0;

/**
 * What "+ Ingredient" and "+ Equipment" under a step turn into while in use: a small field
 * that filters the same list "@" opens in a step's text (docs/plans/archive/20.0.0-recipe-modal.md,
 * section 20, item 23). The arrow keys move, Enter adds and the list stays open for the next
 * one; Escape, Tab or leaving the field closes it.
 *
 * @param {Object}   props
 * @param {string}   props.label       Accessible name of the field.
 * @param {string}   props.placeholder Placeholder of the field.
 * @param {string}   props.title       Name of the list, like "Ingredients".
 * @param {string}   props.empty       What to say when there's nothing to add at all.
 * @param {Array}    props.items       Entries: { id, value, label, note, indent, done, keywords }.
 * @param {Function} props.onChoose    Add an entry's value to the step.
 * @param {Function} props.onClose     Close the picker, with true when focus should go back to
 *                                     the button that opened it.
 */
const FieldInstructionUsesPicker = ( props ) => {
    const input = useRef( null );
    const [ query, setQuery ] = useState( '' );
    const [ active, setActive ] = useState( 0 );
    const id = useMemo( () => `wprm-instruction-uses-picker-${ ++lastPickerId }`, [] );
    useShortcutLayer( true );

    const visible = filterByQuery( props.items, query );
    const current = Math.min( active, Math.max( visible.length - 1, 0 ) );

    const choose = ( item ) => {
        props.onChoose( item.value );
        setQuery( '' );
        setActive( 0 );

        // Nothing left to add: done.
        if ( 1 >= props.items.length ) {
            props.onClose( true );
        }
    };

    const onKeyDown = ( event ) => {
        switch ( event.key ) {
            case 'ArrowDown':
            case 'ArrowUp':
                event.preventDefault();
                event.stopPropagation();
                if ( visible.length ) {
                    const step = 'ArrowDown' === event.key ? 1 : -1;
                    setActive( ( current + step + visible.length ) % visible.length );
                }
                break;
            case 'Enter':
                event.preventDefault();
                event.stopPropagation();
                if ( visible.length && ! event.nativeEvent.isComposing ) {
                    choose( visible[ current ] );
                }
                break;
            case 'Escape':
                // Only the picker closes, not the editor.
                event.preventDefault();
                event.stopPropagation();
                props.onClose( true );
                break;
        }
    };

    return (
        <span
            className="wprm-admin-modal-field-instruction-uses-picker"
            onMouseDown={ ( event ) => {
                // A press in the list, its scrollbar included, keeps focus in the field.
                if ( event.target !== input.current ) {
                    event.preventDefault();
                }
            } }
        >
            <input
                ref={ input }
                type="text"
                role="combobox"
                autoFocus
                autoComplete="off"
                aria-label={ props.label }
                aria-expanded={ true }
                aria-controls={ id }
                aria-autocomplete="list"
                aria-activedescendant={ visible.length ? `${ id }-${ current }` : undefined }
                placeholder={ props.placeholder }
                value={ query }
                onChange={ ( event ) => {
                    setQuery( event.target.value );
                    setActive( 0 );
                } }
                onKeyDown={ onKeyDown }
                onBlur={ () => props.onClose( false ) }
            />
            <SlashMenu
                id={ id }
                title={ props.title }
                empty={ props.items.length ? '' : props.empty }
                keys={ [
                    [ '↑↓', __wprm( 'choose' ) ],
                    [ 'Enter', __wprm( 'add' ) ],
                    [ 'Esc', __wprm( 'done' ) ],
                ] }
                items={ visible }
                active={ current }
                getAnchorRect={ () => input.current ? input.current.getBoundingClientRect() : null }
                onChoose={ choose }
            />
        </span>
    );
};

export default FieldInstructionUsesPicker;
