import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { __wprm } from 'Shared/Translations';
import RequestFailureInline from 'Shared/RequestFailureInline';

/**
 * A searchable dropdown of the Settings page: one control for the pickers (page, user,
 * category) and the recipe of "Check a recipe" and the print proof. Closed it looks like the
 * page's dropdowns and shows what is chosen. Opened (click, typing, Arrow Down) the control
 * itself is the search field and a list drops down under it: the first choices before typing,
 * the server's answer for the words typed a moment after the last key. The ARIA combobox
 * pattern with a listbox popup; the list sits in the top layer, so no card or scrolling parent
 * cuts it off and opening it never moves the page.
 *
 * @param {Object}   props
 * @param {string}   props.id             Id of the control, for the label of the setting.
 * @param {string}   props.selected       The value chosen now ('' for nothing).
 * @param {string}   props.selectedLabel  What the closed control shows for it ('' for nothing).
 * @param {string}   props.placeholder    What the closed control shows without a choice.
 * @param {Function} props.load           ( words ) => Promise of { options } or { failure }.
 *                                        Options are { value, label, sub }.
 * @param {Array}    props.initialOptions The first choices when the page has them already;
 *                                        without them they are asked for ( load( '' ) ) when the
 *                                        control comes into view.
 * @param {Function} props.shape          Optional ( options, searching ) => options shown.
 * @param {string}   props.none           Label of the empty choice, first while not searching.
 * @param {Object}   props.extra          Optional last choice, set apart: { value, label }.
 * @param {Function} props.onChoose       ( value, option ) when a choice is made.
 * @param {boolean}  props.autoOpen       Open and focused as it appears (back from a custom value).
 * @param {boolean}  props.disabled       Cannot open (a setting of a higher edition).
 * @param {string}   props.describedBy    Optional ids that describe the control.
 * @param {boolean}  props.invalid        The value is not valid.
 * @param {string}   props.ariaLabel      Optional name, when no label points to the id.
 * @param {string}   props.listLabel      Optional name of the list.
 * @param {string}   props.className      Optional class of the wrapper.
 */
const Combobox = ( props ) => {
    const { id, selected = '', selectedLabel = '', placeholder = '', load, shape, none = null, extra = null, disabled = false } = props;
    const listId = `${ id }-listbox`;

    const [ open, setOpen ] = useState( false );
    const [ query, setQuery ] = useState( '' );
    // Whether the person typed since the list opened: until then the list shows the first choices.
    const [ typed, setTyped ] = useState( false );
    const [ active, setActive ] = useState( -1 );
    const [ initial, setInitial ] = useState( Array.isArray( props.initialOptions ) ? props.initialOptions : null );
    const [ results, setResults ] = useState( null );
    const [ busy, setBusy ] = useState( false );
    const [ failure, setFailure ] = useState( false );
    const [ status, setStatus ] = useState( '' );
    const [ place, setPlace ] = useState( null );

    const wrapper = useRef( null );
    const input = useRef( null );
    const popup = useRef( null );
    // One answer wins per kind of question: the words typed, and the first choices (which a
    // search must never cancel: they are what the list goes back to).
    const latest = useRef( 0 );
    const latestInitial = useRef( 0 );
    const openRef = useRef( false );
    openRef.current = open;
    const initialPending = useRef( false );
    // What the person is looking at now, for answers that come in later.
    const wordsRef = useRef( '' );
    const highlighted = useRef( '' );

    const hasInitial = Array.isArray( props.initialOptions );
    useEffect( () => {
        if ( hasInitial ) {
            setInitial( props.initialOptions );
        }
    }, [ props.initialOptions ] );

    const words = query.trim();
    const searching = typed && '' !== words;
    wordsRef.current = open && searching ? words : '';

    // Ask the server; one answer wins: an older one never replaces a newer one, and an answer
    // for words that are no longer the ones typed is dropped.
    const ask = ( asked ) => {
        const counter = asked ? latest : latestInitial;
        const request = ++counter.current;
        const current = () => request === counter.current && ( ! asked || asked === wordsRef.current );
        if ( asked ) {
            setBusy( true );
        } else {
            initialPending.current = true;
        }
        setFailure( false );
        return load( asked ).then( ( answer ) => {
            if ( ! current() ) {
                return;
            }
            if ( asked ) {
                setBusy( false );
            } else {
                initialPending.current = false;
            }
            if ( ! answer || answer.failure || ! Array.isArray( answer.options ) ) {
                // The first choices failing while a search is shown says nothing there: they
                // are asked for again when the field is cleared.
                if ( asked || ! wordsRef.current ) {
                    setFailure( { words: asked, failure: answer && answer.failure && true !== answer.failure ? answer.failure : false } );
                    setStatus( '' );
                }
                return;
            }
            if ( asked ) {
                setResults( { words: asked, options: answer.options } );
                setStatus( answer.options.length ? __wprm( '%count% found. Choose one in the list.' ).replace( '%count%', answer.options.length ) : __wprm( 'Nothing matches these words.' ) );
            } else {
                setInitial( answer.options );
            }
        }, () => {
            if ( current() ) {
                if ( asked ) {
                    setBusy( false );
                } else {
                    initialPending.current = false;
                }
                if ( asked || ! wordsRef.current ) {
                    setFailure( { words: asked, failure: false } );
                }
            }
        } );
    };

    // The first choices load when the control comes into view, never for the whole page at once.
    useEffect( () => {
        if ( hasInitial || disabled || null !== initial || ! wrapper.current ) {
            return undefined;
        }
        if ( 'undefined' === typeof IntersectionObserver ) {
            ask( '' );
            return undefined;
        }
        const observer = new IntersectionObserver( ( entries ) => {
            if ( entries.some( ( entry ) => entry.isIntersecting ) ) {
                observer.disconnect();
                ask( '' );
            }
        } );
        observer.observe( wrapper.current );
        return () => observer.disconnect();
    }, [ hasInitial, disabled, null === initial ] );

    // Search on the server, a moment after the last key.
    useEffect( () => {
        if ( ! open || ! typed ) {
            return undefined;
        }
        setStatus( '' );
        setActive( -1 );
        // Other words now: whatever is on its way for the earlier ones no longer counts.
        latest.current++;
        setFailure( false );
        if ( ! words ) {
            // Back to the first choices; asked for again when an earlier try for them failed.
            setBusy( false );
            setResults( null );
            if ( null === initial && ! hasInitial && ! initialPending.current ) {
                ask( '' );
            }
            return undefined;
        }
        setBusy( true );
        const timer = window.setTimeout( () => ask( words ), 250 );
        return () => window.clearTimeout( timer );
    }, [ open, typed, words ] );

    // The lines of the list.
    const items = [];
    if ( ! searching && null !== none ) {
        items.push( { value: '', label: none } );
    }
    let found = searching ? ( results && results.words === words ? results.options : null ) : initial;
    if ( found && shape ) {
        found = shape( found, searching );
    }
    ( found || [] ).forEach( ( option ) => items.push( option ) );
    if ( extra ) {
        items.push( { ...extra, extra: true } );
    }
    const chosenIndex = items.findIndex( ( item ) => ! item.extra && String( item.value ) === String( selected ) && ( '' !== selected || null !== none ) );
    const extraChosen = extra && extra.value === selected;

    const keyOf = ( item ) => ( item ? `${ item.extra ? 'extra' : 'option' }-${ item.value }` : '' );

    // The first result is highlighted when the answer for the words typed comes in, so Enter takes it.
    useEffect( () => {
        if ( open && results && results.words === wordsRef.current ) {
            setActive( results.options.length ? 0 : -1 );
        }
    }, [ results ] );

    // The first choices came in while the list was open: the highlighted line stays the same
    // line (its place in the list moved), so Enter takes what was highlighted.
    useLayoutEffect( () => {
        if ( open && ! searching && highlighted.current ) {
            const index = items.findIndex( ( item ) => keyOf( item ) === highlighted.current );
            if ( index !== active ) {
                setActive( index );
            }
        }
    }, [ initial ] );
    // After the effect above, which needs the line highlighted before the list changed.
    useLayoutEffect( () => {
        highlighted.current = open ? keyOf( items[ active ] ) : '';
    } );

    const openList = ( select = false ) => {
        if ( disabled || open ) {
            return;
        }
        setQuery( selectedLabel );
        setTyped( false );
        setResults( null );
        setOpen( true );
        setActive( extraChosen ? items.length - 1 : Math.max( 0, chosenIndex ) );
        if ( null === initial && ! hasInitial && ! initialPending.current ) {
            ask( '' );
        }
        // The text shown stays the same as it opens, so selecting it now lets typing replace it.
        if ( select && input.current ) {
            input.current.select();
        }
    };

    const close = () => {
        if ( ! openRef.current ) {
            return;
        }
        latest.current++;
        setBusy( false );
        setOpen( false );
        setTyped( false );
        setQuery( '' );
        setResults( null );
        setActive( -1 );
        setStatus( '' );
    };

    const choose = ( item ) => {
        close();
        props.onChoose( item.value, item );
    };

    // Closed with the focus still in it (a choice, Escape): the label is selected, as after a
    // Tab into the control, so typing starts a new search instead of adding to the label.
    useEffect( () => {
        if ( ! open && input.current && document.activeElement === input.current ) {
            input.current.select();
        }
    }, [ open, selectedLabel ] );

    // "Try again" after a failed search: the same words, in the open list, with the focus back
    // in the control. The first choices are asked again where they are.
    const retry = () => {
        const again = failure ? failure.words : '';
        setFailure( false );
        if ( ! again ) {
            ask( '' );
            return;
        }
        if ( input.current ) {
            input.current.focus();
        }
        // Opening with these words asks for them (the search above).
        setQuery( again );
        setTyped( true );
        setResults( null );
        setActive( -1 );
        setOpen( true );
    };

    // Back from a custom value: the list shows opened, with the focus in it.
    useEffect( () => {
        if ( props.autoOpen && input.current ) {
            input.current.focus();
            openList( true );
        }
    }, [] );

    // Escape closes the list before anything around it (a window, the search results) sees it.
    useEffect( () => {
        const element = input.current;
        if ( ! element ) {
            return undefined;
        }
        const onEscape = ( event ) => {
            if ( 'Escape' === event.key && openRef.current ) {
                event.preventDefault();
                event.stopPropagation();
                close();
            }
        };
        element.addEventListener( 'keydown', onEscape );
        return () => element.removeEventListener( 'keydown', onEscape );
    } );

    // Where the list goes: under the control, or above it when there is more room there, inside the window.
    const measure = () => {
        if ( ! input.current ) {
            return;
        }
        const rect = input.current.getBoundingClientRect();
        const viewWidth = document.documentElement.clientWidth || window.innerWidth;
        const viewHeight = window.innerHeight;
        // The WordPress toolbar stays on top of the page: the list keeps under it.
        const toolbar = document.getElementById( 'wpadminbar' );
        const topEdge = toolbar && 'fixed' === window.getComputedStyle( toolbar ).position ? Math.max( 0, toolbar.getBoundingClientRect().bottom ) : 0;
        const width = Math.min( Math.max( rect.width, 240 ), viewWidth - 16 );
        const left = Math.min( Math.max( rect.left, 8 ), viewWidth - width - 8 );
        const below = viewHeight - rect.bottom - 12;
        const above = rect.top - topEdge - 12;
        const up = below < 180 && above > below;
        const maxHeight = Math.max( 120, Math.min( 320, up ? above : below ) );
        setPlace( up ? { left, width, bottom: viewHeight - rect.top + 4, maxHeight } : { left, width, top: rect.bottom + 4, maxHeight } );
    };

    useLayoutEffect( () => {
        if ( ! open ) {
            setPlace( null );
            return undefined;
        }
        measure();
        let frame = 0;
        // The list follows its control; once the control is scrolled out of view or under a bar
        // that stays in place, the list closes instead of hanging over the page.
        const inView = () => {
            if ( ! input.current ) {
                return false;
            }
            const rect = input.current.getBoundingClientRect();
            const at = document.elementFromPoint( rect.left + ( rect.width / 2 ), rect.top + ( rect.height / 2 ) );
            return !! at && !! wrapper.current && wrapper.current.contains( at );
        };
        const onMove = ( event ) => {
            // Scrolling inside the list itself moves nothing.
            if ( event && 'scroll' === event.type && popup.current && popup.current.contains( event.target ) ) {
                return;
            }
            window.cancelAnimationFrame( frame );
            frame = window.requestAnimationFrame( () => {
                if ( inView() ) {
                    measure();
                } else {
                    close();
                }
            } );
        };
        window.addEventListener( 'scroll', onMove, true );
        window.addEventListener( 'resize', onMove );
        return () => {
            window.cancelAnimationFrame( frame );
            window.removeEventListener( 'scroll', onMove, true );
            window.removeEventListener( 'resize', onMove );
        };
    }, [ open ] );

    // The top layer where the browser has it; a fixed list above the page otherwise.
    useLayoutEffect( () => {
        const element = popup.current;
        if ( open && element && 'function' === typeof element.showPopover ) {
            try {
                if ( ! element.matches( ':popover-open' ) ) {
                    element.showPopover();
                }
            } catch ( e ) {
                // Shown as a fixed list.
            }
        }
    } );

    // The highlighted line stays in view.
    useEffect( () => {
        if ( ! open || 0 > active || ! popup.current ) {
            return;
        }
        const line = popup.current.querySelector( `#${ CSS.escape( `${ id }-option-${ active }` ) }` );
        if ( line && line.scrollIntoView ) {
            line.scrollIntoView( { block: 'nearest' } );
        }
    }, [ open, active ] );

    const onKeyDown = ( e ) => {
        if ( disabled ) {
            return;
        }
        const last = items.length - 1;
        if ( ! open ) {
            if ( 'ArrowDown' === e.key || 'ArrowUp' === e.key ) {
                e.preventDefault();
                openList( true );
            }
            return;
        }
        if ( 'ArrowDown' === e.key ) {
            e.preventDefault();
            setActive( ( current ) => Math.min( last, current + 1 ) );
        } else if ( 'ArrowUp' === e.key ) {
            e.preventDefault();
            setActive( ( current ) => Math.max( 0, current - 1 ) );
        } else if ( 'Home' === e.key && 0 <= last ) {
            e.preventDefault();
            setActive( 0 );
        } else if ( 'End' === e.key && 0 <= last ) {
            e.preventDefault();
            setActive( last );
        } else if ( 'Enter' === e.key ) {
            e.preventDefault();
            if ( items[ active ] ) {
                choose( items[ active ] );
            }
        } else if ( 'Tab' === e.key ) {
            close();
        }
    };

    let line = '';
    if ( failure ) {
        line = __wprm( 'The list could not be loaded.' );
    } else if ( searching && ( busy || ! found ) ) {
        line = __wprm( 'Searching…' );
    } else if ( searching && ! found.length ) {
        line = __wprm( 'Nothing matches these words.' );
    } else if ( ! searching && null === initial ) {
        line = __wprm( 'Loading…' );
    } else if ( ! searching && ! found.length && null === none && ! extra ) {
        line = __wprm( 'Nothing to choose from yet.' );
    }

    const placeStyle = place ? {
        left: `${ place.left }px`,
        width: `${ place.width }px`,
        maxHeight: `${ place.maxHeight }px`,
        top: undefined !== place.top ? `${ place.top }px` : 'auto',
        bottom: undefined !== place.bottom ? `${ place.bottom }px` : 'auto',
    } : { visibility: 'hidden' };

    return (
        <span className={ `wprm-sp-combobox${ open ? ' is-open' : '' }${ props.className ? ` ${ props.className }` : '' }` } ref={ wrapper }>
            <input
                ref={ input }
                id={ id }
                type="text"
                className="wprm-sp-select wprm-sp-combobox-input"
                role="combobox"
                aria-expanded={ open }
                aria-controls={ open ? listId : undefined }
                aria-autocomplete="list"
                aria-activedescendant={ open && items[ active ] ? `${ id }-option-${ active }` : undefined }
                aria-describedby={ props.describedBy || undefined }
                aria-invalid={ props.invalid ? true : undefined }
                aria-label={ props.ariaLabel || undefined }
                aria-busy={ ( open && busy ) || undefined }
                autoComplete="off"
                spellCheck={ false }
                disabled={ disabled }
                placeholder={ placeholder }
                value={ open ? query : selectedLabel }
                onChange={ ( e ) => {
                    // The closed control keeps its label selected while it has the focus, so
                    // what arrives here (typed or pasted) is the new search as it is.
                    if ( ! open ) {
                        openList();
                    }
                    setQuery( e.target.value );
                    setTyped( true );
                } }
                onClick={ () => {
                    if ( ! open ) {
                        openList( true );
                    }
                } }
                onKeyDown={ onKeyDown }
                onBlur={ close }
            />
            {
                open
                && <span
                    ref={ popup }
                    className="wprm-sp-combobox-popup"
                    popover="manual"
                    style={ placeStyle }
                    // Clicks in the list keep the focus in the control.
                    onMouseDown={ ( e ) => e.preventDefault() }
                >
                    { line && <span className="wprm-sp-combobox-line">{ line }</span> }
                    <ul id={ listId } role="listbox" className="wprm-sp-combobox-list" aria-label={ props.listLabel || props.ariaLabel || undefined }>
                        {
                            items.map( ( item, index ) => {
                                const chosen = item.extra ? extraChosen : index === chosenIndex;
                                return (
                                    <li
                                        key={ `${ item.extra ? 'extra' : 'option' }-${ item.value }` }
                                        id={ `${ id }-option-${ index }` }
                                        role="option"
                                        aria-selected={ chosen }
                                        className={ `wprm-sp-combobox-option${ index === active ? ' is-active' : '' }${ chosen ? ' is-chosen' : '' }${ item.extra ? ' is-extra' : '' }${ '' === item.value && ! item.extra ? ' is-none' : '' }` }
                                        onMouseMove={ () => index !== active && setActive( index ) }
                                        onClick={ () => choose( item ) }
                                    >
                                        <span className="wprm-sp-combobox-text">
                                            <span className="wprm-sp-combobox-label">{ item.label }</span>
                                            { item.sub && <span className="wprm-sp-combobox-sub">{ item.sub }</span> }
                                        </span>
                                        {
                                            chosen
                                            && <svg className="wprm-sp-combobox-check" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                                                <path d="M4.5 10.5l3.5 3.5 7.5-8" />
                                            </svg>
                                        }
                                    </li>
                                );
                            } )
                        }
                    </ul>
                </span>
            }
            <span className="screen-reader-text" aria-live="polite">{ status }</span>
            {
                failure
                && <RequestFailureInline
                    as="span"
                    short
                    className="wprm-sp-control-note"
                    failure={ failure.failure }
                    lead={ __wprm( 'The list could not be loaded: %reason%' ) }
                    fallback={ __wprm( 'The list could not be loaded.' ) }
                    onRetry={ retry }
                />
            }
        </span>
    );
};

export default Combobox;
