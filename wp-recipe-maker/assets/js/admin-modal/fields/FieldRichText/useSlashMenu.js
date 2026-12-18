import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Editor, Path, Range, Transforms } from 'slate';
import { ReactEditor } from 'slate-react';

import { __wprm } from 'Shared/Translations';

import { useShortcutLayer } from '../../recipe/shell/layers';
import { SlashCommandsContext } from '../../recipe/writing/SlashContext';
import { closesOnQuery, filterByQuery, isSlashTrigger } from '../../recipe/writing/slash';

let lastMenuId = 0;

/**
 * The "/" menu of one rich text field (docs/plans/archive/20.0.0-recipe-modal.md, section 10.4), and
 * the "@" list of ingredients in a step (section 20, item 23).
 *
 * A typed "/" at the start of a line or after a space opens it. What's typed after the "/"
 * filters it; Enter or Tab chooses, the arrow keys move, and Escape, a space that leaves
 * nothing to choose, moving the cursor away or leaving the field close it with the text left
 * as typed. Choosing removes the "/query" and runs the command where it was.
 *
 * "@" works the same way in a step, and goes straight to the recipe's ingredients: choosing
 * one adds it as an inline ingredient.
 *
 * @param {Object}   editor     Slate editor.
 * @param {Function} getContext Returns { field, row, toolbar } for the field, or a falsy field
 *                              for fields without a menu.
 * @return {Object} { onChange, onKeyDown, onBlur, menu, editableProps }.
 */
const useSlashMenu = ( editor, getContext ) => {
    const commands = useContext( SlashCommandsContext );
    const [ menu, setMenuState ] = useState( null );
    useShortcutLayer( !! menu );

    // The keys read the menu from this ref, set together with the state: the "/" opens the
    // menu from Slate's onChange, and React can render it after the next keys, so a quick
    // Enter would otherwise miss the menu and reach the step's own Enter handling.
    const menuRef = useRef( null );
    const setMenu = ( next ) => {
        menuRef.current = next;
        setMenuState( next );
    };

    // Where the "/" or "@" is; moves along with edits before it.
    const startRef = useRef( null );
    const triggerRef = useRef( '/' );
    const id = useMemo( () => `wprm-slash-menu-${ ++lastMenuId }`, [] );

    const close = () => {
        if ( startRef.current ) {
            startRef.current.unref();
            startRef.current = null;
        }
        setMenu( null );
    };

    // Unref when the field goes away with its menu open.
    useEffect( () => () => {
        if ( startRef.current ) {
            startRef.current.unref();
        }
    }, [] );

    /**
     * What was typed after the "/", or null when the cursor isn't right after it anymore.
     */
    const getQuery = () => {
        const start = startRef.current ? startRef.current.current : null;
        const { selection } = editor;

        if ( ! start || ! selection || ! Range.isCollapsed( selection ) ) {
            return null;
        }

        const caret = selection.anchor;
        if ( ! Path.equals( caret.path, start.path ) || caret.offset <= start.offset ) {
            return null;
        }

        const text = Editor.string( editor, { anchor: start, focus: caret } );
        return triggerRef.current === text[0] ? text.slice( 1 ) : null;
    };

    const getLevel = ( current, query ) => {
        const items = current.parent ? current.children : current.commands;
        const levelQuery = current.parent ? query.slice( current.childOffset ) : query;

        return {
            items,
            query: levelQuery,
            visible: filterByQuery( items, levelQuery ),
        };
    };

    const getRunContext = () => ( {
        ...commands.getRunContext(),
        ...getContext(),
        editor,
    } );

    /**
     * After every change of the editor, from Slate's onChange.
     */
    const onChange = () => {
        if ( ! commands ) {
            return;
        }

        const current = menuRef.current;

        if ( current ) {
            const query = getQuery();

            if ( null === query ) {
                close();
                return;
            }

            // Deleting back past a second list's start goes back to the first one.
            const next = current.parent && query.length < current.childOffset
                ? { ...current, parent: null, children: [], childOffset: 0 }
                : current;
            const level = getLevel( next, query );

            if ( closesOnQuery( level.items, level.query ) ) {
                close();
                return;
            }

            if ( query !== current.query || next !== current ) {
                setMenu( { ...next, query, active: 0 } );
            }
            return;
        }

        // Open on a typed "/" or "@" only.
        const typed = editor.operations.filter( ( operation ) => 'set_selection' !== operation.type );
        const last = typed[ typed.length - 1 ];
        const { selection } = editor;

        if ( ! last || 'insert_text' !== last.type || ! [ '/', '@' ].includes( last.text ) || ! selection || ! Range.isCollapsed( selection ) || ReactEditor.isComposing( editor ) ) {
            return;
        }
        const trigger = last.text;

        const context = getContext();
        if ( ! context || ! context.field ) {
            return;
        }

        const caret = selection.anchor;
        if ( 0 === caret.offset ) {
            return;
        }

        const slash = { path: caret.path, offset: caret.offset - 1 };
        const block = Editor.above( editor, { at: slash, match: ( node ) => Editor.isBlock( editor, node ) } );
        const before = block ? Editor.string( editor, { anchor: Editor.start( editor, block[1] ), focus: slash } ) : '';

        if ( ! isSlashTrigger( before ) ) {
            return;
        }

        let available = commands.getCommands( { ...context, editor } );
        let title = '';
        let empty = '';

        if ( '@' === trigger ) {
            // The ingredients themselves, for fields that take them.
            const ingredients = available.find( ( command ) => 'ingredient-reference' === command.id );
            title = __wprm( 'Ingredients' );
            available = ingredients ? ingredients.children( { ...commands.getRunContext(), ...context, editor } ) : [];

            // A step takes ingredients even before the recipe has any: say why the list is empty.
            if ( ! available.length && 'step' === context.field ) {
                empty = __wprm( 'No ingredients yet. Add them under Ingredients to use them in a step.' );
            }
        }
        if ( ! available.length && ! empty ) {
            return;
        }

        triggerRef.current = trigger;
        startRef.current = Editor.pointRef( editor, slash, { affinity: 'backward' } );
        setMenu( {
            title,
            empty,
            commands: available,
            children: [],
            parent: null,
            childOffset: 0,
            query: '',
            active: 0,
        } );
    };

    const choose = ( item ) => {
        const current = menuRef.current;
        const query = getQuery();

        if ( ! current || null === query ) {
            close();
            return;
        }

        if ( item.children ) {
            let children;
            try { children = item.children( getRunContext() ); } catch ( error ) { children = Promise.reject( error ); }
            const loading = !! ( children && 'function' === typeof children.then );
            setMenu( {
                ...current,
                parent: item,
                loading,
                loadError: false,
                children: Array.isArray( children ) ? children : [],
                childOffset: query.length,
                active: 0,
            } );
            if ( loading ) {
                Promise.resolve( children ).then( ( items ) => {
                    const latest = menuRef.current;
                    if ( latest && latest.parent === item ) {
                        setMenu( { ...latest, loading: false, children: Array.isArray( items ) ? items : [] } );
                    }
                }, () => {
                    const latest = menuRef.current;
                    if ( latest && latest.parent === item ) {
                        setMenu( { ...latest, loading: false, loadError: true } );
                    }
                } );
            }
            return;
        }

        const owner = current.parent || item;
        const range = { anchor: startRef.current.current, focus: editor.selection.anchor };
        close();

        // Remove the "/query" and run the command where it was.
        Transforms.select( editor, range );
        Transforms.delete( editor );

        if ( 'turns-on' === owner.state && owner.tool ) {
            commands.turnOnTool( owner.tool );
        }

        try {
            item.run( getRunContext() );
        } catch ( e ) {
            console.error( 'WPRM: a "/" command failed', e );
        }
    };

    /**
     * @return {bool} Whether the key was for the menu.
     */
    const onKeyDown = ( event ) => {
        const current = menuRef.current;
        if ( ! current ) {
            return false;
        }

        const query = getQuery();
        const { visible } = getLevel( current, null === query ? current.query : query );

        switch ( event.key ) {
            case 'ArrowDown':
            case 'ArrowUp':
                event.preventDefault();
                if ( visible.length ) {
                    const step = 'ArrowDown' === event.key ? 1 : -1;
                    setMenu( { ...current, active: ( current.active + step + visible.length ) % visible.length } );
                }
                return true;
            case 'Enter':
            case 'Tab':
                if ( current.loading ) { event.preventDefault(); return true; }
                if ( ! visible.length || event.shiftKey ) {
                    close();
                    return false;
                }
                event.preventDefault();
                choose( visible[ Math.min( current.active, visible.length - 1 ) ] );
                return true;
            case 'Escape':
                // Only the menu closes, not the editor.
                event.preventDefault();
                event.stopPropagation();
                close();
                return true;
        }

        return false;
    };

    let menuProps = null;
    let editableProps = {};

    if ( menu ) {
        const level = getLevel( menu, menu.query );
        const active = Math.min( menu.active, Math.max( level.visible.length - 1, 0 ) );
        const start = startRef.current ? startRef.current.current : null;

        menuProps = {
            id,
            title: menu.parent ? menu.parent.label : ( menu.title || '' ),
            empty: menu.parent ? '' : ( menu.empty || '' ),
            trigger: triggerRef.current,
            loading: !! menu.loading,
            loadError: !! menu.loadError,
            items: level.visible,
            active,
            getAnchorRect: () => {
                try {
                    return start ? ReactEditor.toDOMRange( editor, { anchor: start, focus: start } ).getBoundingClientRect() : null;
                } catch ( e ) {
                    return null;
                }
            },
            onChoose: choose,
        };
        editableProps = {
            'aria-expanded': true,
            'aria-controls': id,
            'aria-autocomplete': 'list',
            'aria-activedescendant': level.visible.length ? `${ id }-${ active }` : undefined,
        };
    }

    return {
        onChange,
        onKeyDown,
        onBlur: () => {
            if ( menuRef.current ) {
                close();
            }
        },
        menu: menuProps,
        editableProps,
    };
};

export default useSlashMenu;
