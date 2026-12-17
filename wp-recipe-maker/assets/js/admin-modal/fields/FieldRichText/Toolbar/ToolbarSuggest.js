import React, { Component, Fragment } from 'react';
import he from 'he';
import { ReactEditor } from 'slate-react';

import Api from 'Shared/Api';
import Loader from 'Shared/Loader';
import { __wprm } from 'Shared/Translations';

import { getFormsForAmount } from './suggestion-forms';

let lastSuggestId = 0;

// One list for "none given", so that it never counts as other suggestions.
const NO_SUGGESTIONS = [];

/**
 * Name suggestions under an ingredient, unit or equipment field.
 *
 * A press on one uses it. From the keyboard, the arrow down key goes to the first one and the
 * arrow keys move between them; Enter uses the chosen one and stays in the field, Tab uses it
 * and moves on, and Escape goes back to typing. Until the arrow down key is pressed, every key
 * does what it does without suggestions.
 *
 * The entry line of Ingredients and Equipment (recipe/writing/QuickEntry.js) uses it too, for
 * the name in the line: without an editor it gets the field to point at the chosen suggestion
 * from `getField`, and its keys through a ref (onKeyDown()). There it is `quiet`: nothing
 * shows while it looks or when there is nothing to offer, and names shorter than `minLength`
 * aren't looked up.
 *
 * The first word after the amount in that line can be a unit or the start of the name, so the
 * line offers both: the units come from a second one that only looks them up (`headless`,
 * telling what it found through `onResults`), and are given to the one that shows as `before`:
 * { label, suggestions, loading, onSelect, stay }. Those go first, with the arrow keys running
 * through both; when both have something, each gets its label (`label` for its own). With
 * `stay`, Tab uses one of them without moving on, as the name is still to be typed.
 *
 * The same rules hold wherever it shows, for units, ingredients and equipment alike:
 * - What is looked up: one letter finds the names that start with it, more letters the names
 *   that have them anywhere ("fl" finds "all-purpose flour"). Units always go by how they
 *   start. One letter is in most names, but starts few. Nothing typed finds the most used.
 * - Which form: with `quantity`, the amount the name stands next to, a unit or ingredient that
 *   has a plural is offered once, in the form for that amount (./suggestion-forms.js).
 *   Without a number there, both forms are offered as they were found.
 */
export default class ToolbarSuggest extends Component {
    constructor(props) {
        super(props);

        window.wprm_admin_modal_suggestions = window.wprm_admin_modal_suggestions || Object.create( null );
        this.state = {
            search: '',
            suggestions: [],
            loading: false,
            // The suggestion chosen with the arrow keys, -1 while typing.
            active: -1,
        };
        this.id = `wprm-admin-modal-toolbar-suggest-${ ++lastSuggestId }`;
        this.list = React.createRef();
        this.onKeyDown = this.onKeyDown.bind( this );
        this.suggestionsRequester = Api.modal.createSuggestionsRequester();
        this.debounceTimer = null;
        this.requestId = 0;
        this.unmounted = false;
    }

    componentDidMount() {
        this.unmounted = false;
        this.updateSuggestions();

        // The field's own key handling asks this first (RichEditor's onKeyDown).
        if ( this.props.editor ) {
            this.props.editor.wprmSuggestKeyDown = this.onKeyDown;
        }
    }

    componentDidUpdate(prevProps, prevState) {
        const beforeChanged = this.getBefore( prevProps ) !== this.getBefore() || prevProps.quantity !== this.props.quantity;

        if ( beforeChanged && -1 !== this.state.active ) {
            // Other suggestions: the chosen one may not be where it was.
            this.setState({ active: -1 });
        } else if ( beforeChanged || prevState.active !== this.state.active || prevState.suggestions !== this.state.suggestions ) {
            this.showActive();
        }

        if ( this.props.onResults && ( prevState.suggestions !== this.state.suggestions || prevState.loading !== this.state.loading || prevState.search !== this.state.search ) ) {
            this.props.onResults({ search: this.state.search, suggestions: this.state.suggestions, loading: this.state.loading });
        }

        const search = ( this.props.value || '' ).trim();
        const previousSearch = ( prevProps.value || '' ).trim();
        if ( search !== previousSearch || prevProps.type !== this.props.type || ( prevProps.language || '' ) !== ( this.props.language || '' ) ) {
            // Invalidate immediately, including responses arriving during debounce.
            this.cancelSuggestions();

            // Looked up before, or too short to look up: no request to wait for.
            if ( Object.prototype.hasOwnProperty.call( this.getCache(), search ) || ( this.props.minLength && search.length < this.props.minLength ) ) {
                this.updateSuggestions();
                return;
            }

            this.setState({ search, suggestions: [], loading: true, active: -1 });
            this.debounceTimer = setTimeout(() => {
                this.debounceTimer = null;
                this.updateSuggestions();
            }, 300);
        }
    }

    componentWillUnmount() {
        this.unmounted = true;
        this.cancelSuggestions();

        if ( this.props.editor && this.onKeyDown === this.props.editor.wprmSuggestKeyDown ) {
            delete this.props.editor.wprmSuggestKeyDown;
        }
        this.setActiveDescendant( null );
    }

    /**
     * Point the field at the chosen suggestion, for screen readers.
     *
     * @param {string|null} id Id of the chosen suggestion, or null for none.
     */
    setActiveDescendant( id ) {
        let field = null;
        try {
            if ( this.props.getField ) {
                field = this.props.getField();
            } else {
                field = this.props.editor ? ReactEditor.toDOMNode( this.props.editor, this.props.editor ) : null;
            }
        } catch ( e ) {
            field = null;
        }

        if ( ! field ) {
            return;
        }

        if ( id ) {
            field.setAttribute( 'aria-activedescendant', id );
            field.setAttribute( 'aria-controls', this.id );
        } else if ( field.getAttribute( 'aria-controls' ) === this.id ) {
            field.removeAttribute( 'aria-activedescendant' );
            field.removeAttribute( 'aria-controls' );
        }
    }

    /**
     * The suggestions given to show before its own.
     *
     * @param {Object} props Props to read them from, the current ones by default.
     * @return {Array}
     */
    getBefore( props = this.props ) {
        return props.before && ! props.before.loading && Array.isArray( props.before.suggestions ) ? props.before.suggestions : NO_SUGGESTIONS;
    }

    /**
     * Whether a lookup is still running, its own or the one of the suggestions before it.
     *
     * @return {bool}
     */
    isLoading() {
        return this.state.loading || !! ( this.props.before && this.props.before.loading );
    }

    /**
     * Its own suggestions, in the form for the amount they stand next to.
     *
     * @return {Array}
     */
    getOwn() {
        const { quantity } = this.props;

        if ( 'number' !== typeof quantity ) {
            return this.state.suggestions;
        }

        // Kept while nothing changed, so a chosen suggestion stays the same one.
        if ( ! this.own || this.own.suggestions !== this.state.suggestions || this.own.quantity !== quantity ) {
            const plain = ( text ) => he.decode( `${ text || '' }`.replace( /<[^>]*>/g, '' ) ).trim();

            this.own = {
                suggestions: this.state.suggestions,
                quantity,
                offered: getFormsForAmount( this.state.suggestions.map( ( suggestion ) => ( {
                    ...suggestion,
                    name: plain( suggestion.name ),
                    name_singular: plain( suggestion.name_singular ),
                    name_plural: plain( suggestion.name_plural ),
                } ) ), quantity ),
            };
        }

        return this.own.offered;
    }

    /**
     * How a search is matched: by how names start, or by what is in them.
     *
     * @param {string} search What was typed.
     * @return {string} 'start', or '' for anywhere in the name.
     */
    getMatch( search ) {
        if ( '' === search ) {
            return '';
        }

        return 'ingredient-unit' === this.props.type || 1 === [ ...search ].length ? 'start' : '';
    }

    /**
     * Every suggestion to choose from, in the order they show.
     *
     * @return {Array} Items of { suggestion, before }, before being true for one given to it.
     */
    getItems() {
        if ( this.isLoading() ) {
            return [];
        }

        return [
            ...this.getBefore().map( ( suggestion ) => ({ suggestion, before: true }) ),
            ...this.getOwn().map( ( suggestion ) => ({ suggestion, before: false }) ),
        ];
    }

    /**
     * Keep the chosen suggestion in view, by scrolling the list only.
     */
    showActive() {
        const active = 0 <= this.state.active && this.state.active < this.getItems().length ? this.state.active : -1;
        this.setActiveDescendant( 0 <= active ? `${ this.id }-${ active }` : null );

        const list = this.list.current;
        const chip = list && 0 <= active ? list.querySelector( `#${ this.id }-${ active }` ) : null;
        if ( ! chip ) {
            return;
        }

        const listRect = list.getBoundingClientRect();
        const chipRect = chip.getBoundingClientRect();
        if ( chipRect.top < listRect.top ) {
            list.scrollTop -= listRect.top - chipRect.top;
        } else if ( chipRect.bottom > listRect.bottom ) {
            list.scrollTop += chipRect.bottom - listRect.bottom;
        }
    }

    /**
     * Keys for choosing a suggestion, from the field.
     *
     * @param {Event} event Keydown event.
     * @return {bool} Whether the key was for the suggestions.
     */
    onKeyDown( event ) {
        if ( event.altKey || event.ctrlKey || event.metaKey || ( event.nativeEvent && event.nativeEvent.isComposing ) ) {
            return false;
        }

        const suggestions = this.getItems();
        const count = suggestions.length;
        const active = this.state.active < count ? this.state.active : -1;

        if ( ! count ) {
            return false;
        }

        switch ( event.key ) {
            case 'ArrowDown':
                if ( event.shiftKey ) {
                    return false;
                }
                event.preventDefault();
                this.setState({ active: ( active + 1 ) % count });
                return true;
            case 'ArrowRight':
            case 'ArrowLeft':
            case 'ArrowUp':
                // Arrows move the cursor in the text until a suggestion is chosen.
                if ( -1 === active || event.shiftKey ) {
                    return false;
                }
                event.preventDefault();
                if ( 'ArrowRight' === event.key ) {
                    this.setState({ active: ( active + 1 ) % count });
                } else if ( 'ArrowLeft' === event.key ) {
                    this.setState({ active: ( active - 1 + count ) % count });
                } else {
                    // Up from the first one goes back to typing.
                    this.setState({ active: active - 1 });
                }
                return true;
            case 'Enter':
                if ( -1 === active ) {
                    return false;
                }
                event.preventDefault();
                this.choose( suggestions[ active ] );
                return true;
            case 'Tab':
                if ( -1 !== active && ! event.shiftKey ) {
                    const stays = suggestions[ active ].before && this.props.before.stay;

                    this.choose( suggestions[ active ] );

                    if ( stays ) {
                        // More is typed after this one, so the field keeps the cursor. The
                        // window around it moves focus on Tab itself, so it isn't told.
                        event.preventDefault();
                        event.stopPropagation();
                        return true;
                    }
                }
                // Used or not, Tab moves on as it would.
                return false;
            case 'Escape':
                if ( -1 === active ) {
                    return false;
                }
                // Only back to typing, the editor stays open.
                event.preventDefault();
                event.stopPropagation();
                this.setState({ active: -1 });
                return true;
        }

        return false;
    }

    choose( item ) {
        this.setState({ active: -1 });

        if ( item.before ) {
            this.props.before.onSelect( item.suggestion );
        } else {
            this.props.onSelect( item.suggestion );
        }
    }

    cancelSuggestions() {
        this.requestId++;
        if ( null !== this.debounceTimer ) {
            clearTimeout( this.debounceTimer );
            this.debounceTimer = null;
        }
        this.suggestionsRequester.cancel();
    }

    /**
     * What was looked up before for this kind of name and language, by search.
     *
     * @return {Object}
     */
    getCache() {
        // How a search is matched follows from the search itself, so one cache does for both.
        const cacheKey = JSON.stringify([ this.props.type, this.props.language || '' ]);
        window.wprm_admin_modal_suggestions[ cacheKey ] = window.wprm_admin_modal_suggestions[ cacheKey ] || Object.create( null );

        return window.wprm_admin_modal_suggestions[ cacheKey ];
    }

    updateSuggestions() {
        this.cancelSuggestions();
        const requestId = this.requestId;
        const search = ( this.props.value || '' ).trim();
        const type = this.props.type;
        const language = this.props.language || '';
        const cache = this.getCache();

        if ( this.props.minLength && search.length < this.props.minLength ) {
            this.setState({ suggestions: [], search, loading: false, active: -1 });
            return;
        }

        if ( Object.prototype.hasOwnProperty.call( cache, search ) ) {
            this.setState({ suggestions: cache[ search ], search, loading: false, active: -1 });
            return;
        }

        this.setState({ suggestions: [], loading: true, search, active: -1 });
        const isCurrentRequest = () => ! this.unmounted
            && requestId === this.requestId
            && search === ( this.props.value || '' ).trim()
            && type === this.props.type
            && language === ( this.props.language || '' );

        const match = this.getMatch( search );

        this.suggestionsRequester.getSuggestions({ type, language, search, ...( match ? { match } : {} ) }).then(data => {
            if ( ! isCurrentRequest() ) { return; }
            if ( data && Array.isArray( data.suggestions ) ) {
                cache[ search ] = data.suggestions;
                this.setState({ suggestions: data.suggestions, loading: false, active: -1 });
            } else {
                this.setState({ loading: false });
            }
        }).catch(() => {
            if ( isCurrentRequest() ) {
                this.setState({ loading: false });
            }
        });
    }
  
    render() {
        if ( this.props.headless ) {
            return null;
        }

        const loading = this.isLoading();
        const items = this.getItems();

        if ( this.props.quiet && ( loading || 0 === items.length ) ) {
            return null;
        }

        if ( ! loading && 0 === items.length ) {
            return (
                <div className="wprm-admin-modal-toolbar-suggest">
                    <strong>{ __wprm( 'No suggestions found.' ) }</strong>
                </div>
            );
        }

        const chips = items.map( ( item, index ) => (
            <span
                id={ `${ this.id }-${ index }` }
                className={ `wprm-admin-modal-toolbar-suggestion${ index === this.state.active ? ' wprm-admin-modal-toolbar-suggestion-active' : '' }` }
                role="option"
                aria-selected={ index === this.state.active }
                onMouseDown={ (event) => {
                    event.preventDefault();
                    this.choose( item );
                } }
                key={ index }
            >
                <span className="wprm-admin-modal-toolbar-suggestion-text">{ he.decode( item.suggestion.name ) } ({ item.suggestion.count})</span>
            </span>
        ) );

        // Two kinds to choose from: each on its own line, with what it is.
        const beforeCount = items.filter( ( item ) => item.before ).length;
        const groups = 0 < beforeCount && beforeCount < items.length ? [
            { label: this.props.before.label, chips: chips.slice( 0, beforeCount ) },
            { label: this.props.label, chips: chips.slice( beforeCount ) },
        ] : false;

        return (
            <div className="wprm-admin-modal-toolbar-suggest">
                <div className="wprm-admin-modal-toolbar-suggest-header">
                    <strong>{ __wprm( 'Suggestions:' ) }</strong>
                    {
                        // What the keys do, where it is seen however many suggestions there are.
                        ! loading
                        && <span className="wprm-admin-modal-toolbar-suggest-keys" aria-hidden="true">
                            {
                                -1 === this.state.active
                                ? <Fragment><kbd>↓</kbd>{ __wprm( 'choose' ) }</Fragment>
                                : <Fragment><kbd>Enter</kbd>{ __wprm( 'use' ) }</Fragment>
                            }
                        </span>
                    }
                </div>
                {
                    loading
                    ?
                    <Loader/>
                    :
                    <div
                        id={ this.id }
                        ref={ this.list }
                        className="wprm-admin-modal-toolbar-suggestions"
                        role="listbox"
                        aria-label={ __wprm( 'Suggestions' ) }
                    >
                        {
                            groups
                            ?
                            groups.map( ( group, index ) => (
                                <div
                                    className="wprm-admin-modal-toolbar-suggestion-group"
                                    role="group"
                                    aria-label={ group.label }
                                    key={ index }
                                >
                                    <span className="wprm-admin-modal-toolbar-suggestion-group-label" aria-hidden="true">{ group.label }</span>
                                    <span className="wprm-admin-modal-toolbar-suggestion-group-suggestions">{ group.chips }</span>
                                </div>
                            ) )
                            :
                            chips
                        }
                    </div>
                }
            </div>
        );
    }
}
