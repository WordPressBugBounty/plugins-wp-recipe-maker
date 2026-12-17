import React, { Component } from 'react';

import '../../../css/admin/modal/manage-merge-term.scss';

import Api from 'Shared/Api';
import RequestFailureInline from 'Shared/RequestFailureInline';
import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';
import DialogContents from '../../admin-modal/general/DialogContents';
import Picker from '../../admin-modal/select/Picker';
import { LIMIT, decode, findTermRow, recipesText, requestTerms, toMergeRow } from './terms';

/**
 * The words of a name that are worth searching for other spellings of it: "Tomatoes, diced"
 * gives "tomato" and "diced". A plural ending is left off, so "tomatoes" also finds "tomato".
 *
 * @param {string} name
 * @return {Array} At most three words, longest first.
 */
export const similarWords = ( name ) => {
    const words = decode( name ).toLowerCase().split( /[^\p{L}\p{N}]+/u )
        .map( ( word ) => {
            const stem = word.replace( /(ies|es|s)$/, '' );
            return 3 <= stem.length ? stem : word;
        } )
        .filter( ( word ) => 3 <= word.length );

    return [ ...new Set( words ) ].sort( ( a, b ) => b.length - a.length ).slice( 0, 3 );
};

/**
 * The terms of one taxonomy for the picker (admin-modal/select/Picker.js): before anything is
 * typed the ones with a name like the terms the window opened with, which is what a merge is
 * mostly for, or the first ones by name when there are none; after that the ones that match
 * what was typed, by name or ID. The terms that are in the merge are listed too, ticked.
 *
 * @param {string} type  The taxonomy without its prefix, like 'ingredient'.
 * @param {Array}  terms The rows the window opened with (toMergeRow).
 * @param {Object} label The table's { singular, plural }.
 * @return {Object} { latest(), search( text ), labels }.
 */
const termSource = ( type, terms, label ) => {
    const ownIds = terms.map( ( term ) => term.id );
    // Whether the first list holds similar names. null until it is known.
    let suggested = null;

    const toRows = ( answers ) => {
        const seen = new Set();
        const rows = [];

        answers.forEach( ( answer ) => {
            ( answer && Array.isArray( answer.rows ) ? answer.rows : [] ).forEach( ( row ) => {
                const merged = toMergeRow( row );

                if ( ! merged.id || seen.has( merged.id ) ) {
                    return;
                }
                seen.add( merged.id );
                rows.push( merged );
            } );
        } );

        return rows;
    };

    // Several requests as one: the rows of those that answered, or the failure when none did.
    const ask = ( filters ) => {
        let failure = null;
        const onFailure = ( description ) => {
            failure = description;
        };

        return Promise.all( filters.map( ( filtered ) => requestTerms( type, filtered, onFailure ) ) ).then( ( answers ) => {
            if ( answers.every( ( answer ) => ! answer ) ) {
                return { failure: failure || true };
            }
            return { rows: toRows( answers ), detailed: true };
        } );
    };

    return {
        labels: {
            get latest() {
                if ( null === suggested ) {
                    return __wprm( 'Loading…' );
                }
                return suggested ? __wprm( 'Similar names' ) : `${ label.plural }, ${ __wprm( 'A to Z' ) }`;
            },
            results: __wprm( 'Search results' ),
            found: ( count ) => {
                // A full list can have left some out.
                if ( LIMIT <= count ) {
                    return formatText( __wprm( 'The first %count% that match. Type more to narrow them down.' ), { count } );
                }
                return 1 === count ? __wprm( '1 found' ) : formatText( __wprm( '%count% found' ), { count } );
            },
            none: __wprm( 'Nothing found' ),
            failed: __wprm( 'The list could not be loaded.' ),
            failedReason: __wprm( 'The list could not be loaded: %reason%' ),
            unnamed: ( id ) => `#${ id }`,
        },
        latest: () => [],
        search: ( text ) => {
            const search = text.trim();

            if ( search ) {
                const filters = [ [ { id: 'name', value: search } ] ];

                // The old question asked for an ID, so a number still finds that term, first.
                if ( /^\d+$/.test( search ) ) {
                    filters.unshift( [ { id: 'id', value: search } ] );
                }

                return ask( filters ).then( ( answer ) => {
                    if ( answer.rows && /^\d+$/.test( search ) ) {
                        const exact = parseInt( search );
                        answer.rows.sort( ( a, b ) => ( b.id === exact ) - ( a.id === exact ) );
                    }
                    return answer;
                } );
            }

            // The words of every term the window opened with, longest first, three at most.
            const words = [ ...new Set( terms.reduce( ( all, term ) => all.concat( similarWords( term.name ) ), [] ) ) ]
                .sort( ( a, b ) => b.length - a.length )
                .slice( 0, 3 );
            const similar = words.length ? ask( words.map( ( word ) => [ { id: 'name', value: word } ] ) ) : Promise.resolve( { rows: [] } );

            return similar.then( ( answer ) => {
                // Another spelling is in sight: those, with the terms themselves first.
                if ( answer.rows && answer.rows.some( ( row ) => ! ownIds.includes( row.id ) ) ) {
                    suggested = true;
                    answer.rows.sort( ( a, b ) => ownIds.includes( b.id ) - ownIds.includes( a.id ) );
                    return answer;
                }

                suggested = false;
                // The site did not answer: asking again right away would not either.
                if ( answer.failure ) {
                    return answer;
                }

                // No other spelling in sight: the list from its start.
                return ask( [ [] ] );
            } );
        },
    };
};

// A term with its recipes, as the line that says what will happen names it.
const named = ( row ) => {
    const name = formatText( __wprm( '“%name%”' ), { name: row.name } );

    return null === row.count ? name : `${ name } (${ recipesText( row.count ) })`;
};

/**
 * "Merge …" of the term tables: the terms that become one, each with the choice to be the one
 * that stays, and a search to add more of them. The recipes of the others move to the one that
 * is kept and the others are deleted, which can't be undone, so the window says what will
 * happen before its button does it: only that button merges, not Enter.
 *
 * The term with the most recipes is kept until another one is chosen. A term that comes with
 * the plugin (a diet) can only be the one that is kept.
 *
 * args: { type, terms: [ rows of the table ], keepId, title, label: { singular, plural },
 *         onMerged(), onFailed() }. keepId is the term to keep from the start, if any.
 */
export default class MergeTermModal extends Component {
    static dialogFrame = true;

    constructor( props ) {
        super( props );

        const { type, label, keepId = null } = props.args;
        const seen = new Set();
        const chosen = ( props.args.terms || [] ).map( toMergeRow ).filter( ( row ) => {
            if ( ! row.id || seen.has( row.id ) ) {
                return false;
            }
            seen.add( row.id );
            return true;
        } );

        this.source = termSource( type, chosen, label );
        this.state = {
            chosen,
            // The term the user chose to keep. null: the one with the most recipes.
            keepId: keepId ? parseInt( keepId ) : null,
            // The row the arrow keys are on in the search list.
            active: null,
            merging: false,
            // How many of the others are merged, while merging.
            done: 0,
            // null: nothing failed. false: failed without details. Otherwise the failure.
            failure: null,
            // The term whose merge failed.
            failedName: '',
            // Goes up to load the search list again, after some terms are gone.
            listVersion: 0,
        };

        this.mergeButton = React.createRef();
        this.form = React.createRef();
        this.merge = this.merge.bind( this );
        this.toggle = this.toggle.bind( this );
        this.allowCloseModal = this.allowCloseModal.bind( this );
    }

    componentDidMount() {
        // With many ticked rows the list of terms scrolls: the one that stays is in sight.
        const kept = this.form.current ? this.form.current.querySelector( '.wprm-manage-merge-chosen-row-kept' ) : null;

        if ( kept && kept.parentNode ) {
            kept.parentNode.scrollTop = Math.max( 0, kept.offsetTop - kept.parentNode.offsetTop );
        }
    }

    componentWillUnmount() {
        this.unmounted = true;
    }

    // Nothing typed here is lost by closing, so leaving the page needs no question either.
    hasUnsavedChanges() {
        return this.state.merging;
    }

    allowCloseModal() {
        return ! this.state.merging;
    }

    /**
     * The term that stays: one that comes with the plugin, the one the user chose, or the one
     * with the most recipes (the first of those).
     *
     * @return {Object|null}
     */
    kept() {
        const { chosen, keepId } = this.state;

        if ( ! chosen.length ) {
            return null;
        }

        return chosen.find( ( row ) => row.fixed )
            || chosen.find( ( row ) => row.id === keepId )
            || chosen.reduce( ( most, row ) => ( row.count || 0 ) > ( most.count || 0 ) ? row : most, chosen[0] );
    }

    // Two terms that come with the plugin can't be merged: neither can go away.
    fixedConflict() {
        return this.state.chosen.filter( ( row ) => row.fixed );
    }

    /**
     * Put a term in the merge, or take it out.
     *
     * @param {Object} row A row of the picker or of the list of chosen terms.
     */
    toggle( row ) {
        if ( this.state.merging ) {
            return;
        }

        this.setState( ( state ) => {
            const isIn = state.chosen.some( ( other ) => other.id === row.id );

            return {
                chosen: isIn ? state.chosen.filter( ( other ) => other.id !== row.id ) : state.chosen.concat( [ row ] ),
                // A term that leaves is no longer the one that was chosen to stay.
                keepId: isIn && state.keepId === row.id ? null : state.keepId,
                failure: null,
            };
        } );
    }

    /**
     * Take a term out with its own button. That button goes with its row, so the focus moves
     * to the one that takes its place, or to the search field after the last one: it stays in
     * the window, where Escape and Tab work.
     *
     * @param {Object} row   A chosen term.
     * @param {number} index Its place in the list.
     */
    leaveOut( row, index ) {
        this.toggle( row );

        window.requestAnimationFrame( () => {
            const form = this.form.current;
            if ( ! form ) {
                return;
            }
            const buttons = form.querySelectorAll( '.wprm-manage-merge-chosen-remove' );
            const next = buttons[ Math.min( index, buttons.length - 1 ) ] || form.querySelector( '.wprm-picker-search' );

            if ( next ) {
                next.focus();
            }
        } );
    }

    async merge() {
        const { chosen, merging } = this.state;
        const { type, onMerged, onFailed } = this.props.args;
        const kept = this.kept();

        if ( merging || 2 > chosen.length || ! kept || 1 < this.fixedConflict().length ) {
            return;
        }

        const others = chosen.filter( ( row ) => row.id !== kept.id );
        const merged = [];
        let failure = null;
        let failed = null;

        this.setState( { merging: true, done: 0, failure: null } );

        // One after the other: each merge rewrites the recipes of its term.
        for ( const other of others ) {
            const answer = await Api.manage.mergeTerm( type, other.id, kept.id, { onFailure: ( description ) => { failure = description; } } );

            if ( ! answer ) {
                failed = other;
                break;
            }
            merged.push( other.id );
            if ( ! this.unmounted ) {
                this.setState( { done: merged.length } );
            }
        }

        // The table shows where all stand, also after a merge that failed part of the way.
        const after = failed ? onFailed : onMerged;
        if ( 'function' === typeof after ) {
            after( kept );
        }
        if ( this.unmounted ) {
            return;
        }
        if ( failed ) {
            this.setState( ( state ) => ( {
                merging: false,
                failure: failure || false,
                failedName: failed.name,
                // The ones that did merge are gone.
                chosen: state.chosen.filter( ( row ) => ! merged.includes( row.id ) ),
                keepId: kept.id,
                listVersion: state.listVersion + ( merged.length ? 1 : 0 ),
            } ), () => {
                // The button was off while merging, which drops the focus.
                if ( this.mergeButton.current ) {
                    this.mergeButton.current.focus();
                }
            } );

            // The term that stays has the recipes of the ones that did merge by now.
            if ( merged.length ) {
                findTermRow( type, kept.id ).then( ( row ) => {
                    if ( row && ! this.unmounted ) {
                        const fresh = toMergeRow( row );
                        this.setState( ( state ) => ( { chosen: state.chosen.map( ( other ) => other.id === fresh.id ? fresh : other ) } ) );
                    }
                } );
            }
            return;
        }
        this.setState( { merging: false }, () => this.props.maybeCloseModal() );
    }

    /**
     * What the button will do, or what is still missing.
     *
     * @param {Object|null} kept
     * @return {string}
     */
    summary( kept ) {
        const { chosen } = this.state;
        const { label } = this.props.args;
        const fixed = this.fixedConflict();

        if ( ! chosen.length ) {
            return formatText( __wprm( 'Pick the %type% to merge in the list above.' ), { type: label.plural.toLowerCase() } );
        }
        if ( 1 === chosen.length ) {
            return formatText( __wprm( 'Pick at least one more to merge with “%name%”.' ), { name: chosen[0].name } );
        }
        if ( 1 < fixed.length ) {
            return formatText( __wprm( '“%first%” and “%second%” both come with the plugin, so neither can go away. Leave one of them out.' ), { first: fixed[0].name, second: fixed[1].name } );
        }

        const others = chosen.filter( ( row ) => row.id !== kept.id );
        const undo = __wprm( 'This can’t be undone.' );

        if ( 1 === others.length ) {
            return `${ formatText( __wprm( '%from% goes into %to%.' ), { from: named( others[0] ), to: named( kept ) } ) } ${ undo }`;
        }
        return `${ formatText( __wprm( '%count% %type% go into %to%: %names%.' ), {
            count: others.length,
            type: label.plural.toLowerCase(),
            to: named( kept ),
            names: others.map( named ).join( ', ' ),
        } ) } ${ undo }`;
    }

    render() {
        const { title, label } = this.props.args;
        const { chosen, active, merging, done, failure, failedName } = this.state;
        const titleId = this.props.titleId || 'wprm-admin-modal-manage-merge-term-title';
        const formId = `${ titleId }-form`;
        const kept = this.kept();
        const fixed = this.fixedConflict();
        // Two that come with the plugin: neither can go away, so there is nothing to choose.
        const conflict = 1 < fixed.length;
        const ready = 1 < chosen.length && !! kept && ! conflict;
        const total = Math.max( 0, chosen.length - 1 );

        let buttonText = __wprm( 'Merge' );
        if ( merging ) {
            buttonText = 1 < total ? formatText( __wprm( 'Merging %number% of %total%…' ), { number: Math.min( total, done + 1 ), total } ) : __wprm( 'Merging…' );
        } else if ( ready ) {
            buttonText = formatText( __wprm( 'Merge into “%name%”' ), { name: kept.name } );
        }

        return (
            <DialogContents
                titleId={ titleId }
                title={ title }
                onClose={ this.props.maybeCloseModal }
                busy={ merging }
                footer={ <>
                    {
                        null !== failure
                        &&
                        <span className="wprm-manage-merge-error">
                            {
                                failure
                                ? <RequestFailureInline as="span" failure={ failure } lead={ formatText( __wprm( 'Couldn\'t merge “%name%”: %reason%' ), { name: failedName } ) } />
                                : <strong role="alert">{ formatText( __wprm( 'Couldn\'t merge “%name%”. Check that it still exists, then try again.' ), { name: failedName } ) }</strong>
                            }
                        </span>
                    }
                    <button type="button" className="button button-compact" onClick={ this.props.maybeCloseModal } disabled={ merging }>{ __wprm( 'Cancel' ) }</button>
                    <button
                        ref={ this.mergeButton }
                        type="button"
                        className="button button-primary button-compact"
                        disabled={ ! ready || merging }
                        onClick={ this.merge }
                    >
                        { buttonText }
                    </button>
                </> }
            >
                { /* Enter merges nothing: only the button does, which says what it will do. */ }
                <form id={ formId } ref={ this.form } className="wprm-manage-merge-form" onSubmit={ ( event ) => event.preventDefault() } inert={ merging ? '' : undefined }>
                    <p className="wprm-manage-merge-description">
                        { formatText( __wprm( 'The %type% below become one. Choose which one to keep: recipes that use the others get it instead, and the others are deleted.' ), { type: label.plural.toLowerCase() } ) }
                    </p>
                    <div className="wprm-manage-merge-chosen" role="radiogroup" aria-label={ __wprm( 'The one to keep' ) }>
                        {
                            chosen.map( ( row, index ) => {
                                const isKept = ! conflict && !! kept && row.id === kept.id;
                                const meta = row.fixed ? row.meta.concat( [ __wprm( 'Comes with the plugin' ) ] ) : row.meta;

                                return (
                                    <div key={ row.id } className={ `wprm-manage-merge-chosen-row${ isKept ? ' wprm-manage-merge-chosen-row-kept' : '' }` } data-term-id={ row.id }>
                                        <label className="wprm-manage-merge-chosen-label">
                                            <input
                                                type="radio"
                                                name={ `${ formId }-keep` }
                                                checked={ isKept }
                                                // One that comes with the plugin is always the one that stays.
                                                disabled={ conflict || ( 0 < fixed.length && ! row.fixed ) }
                                                onChange={ () => this.setState( { keepId: row.id, failure: null } ) }
                                                // Also on the one that already stays: from then on it is a choice,
                                                // which a term with more recipes that is added later leaves alone.
                                                onClick={ () => this.setState( { keepId: row.id } ) }
                                            />
                                            <span className="wprm-manage-merge-chosen-text">
                                                <span className="wprm-manage-merge-chosen-name">{ row.name || `#${ row.id }` }</span>
                                                <span className="wprm-manage-merge-chosen-meta">{ meta.join( ' · ' ) }</span>
                                            </span>
                                        </label>
                                        <span className="wprm-manage-merge-chosen-role">{ conflict ? ( row.fixed ? __wprm( 'Can’t go away' ) : '' ) : ( isKept ? __wprm( 'Kept' ) : __wprm( 'Merged in' ) ) }</span>
                                        <button
                                            type="button"
                                            className="wprm-manage-merge-chosen-remove"
                                            aria-label={ formatText( __wprm( 'Leave “%name%” out' ), { name: row.name } ) }
                                            onClick={ () => this.leaveOut( row, index ) }
                                        >
                                            <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" focusable="false">
                                                <path d="M5 5l10 10M15 5L5 15" />
                                            </svg>
                                        </button>
                                    </div>
                                );
                            } )
                        }
                        {
                            ! chosen.length
                            &&
                            <p className="wprm-manage-merge-chosen-empty">{ __wprm( 'Nothing picked yet.' ) }</p>
                        }
                    </div>
                    <Picker
                        key={ this.state.listVersion }
                        source={ this.source }
                        value={ active }
                        onChange={ ( row ) => this.setState( { active: row } ) }
                        // A click, or Enter on the row the arrow keys are on, puts a term in or takes it out.
                        checkedIds={ chosen.map( ( row ) => row.id ) }
                        onToggle={ this.toggle }
                        onConfirm={ () => {} }
                        enterConfirms
                        // Only when the window opens. After a part of a merge the list loads
                        // again and the focus stays on the button.
                        autoFocus={ 0 === this.state.listVersion }
                        idPrefix={ `${ titleId.replace( /-title$/, '' ) }-picker` }
                        label={ formatText( __wprm( 'Add %type% to merge' ), { type: label.plural.toLowerCase() } ) }
                        placeholder={ __wprm( 'Search by name or ID' ) }
                    />
                    <p className={ `wprm-manage-merge-summary${ ready ? '' : ' wprm-manage-merge-summary-empty' }` } role="status">
                        { this.summary( kept ) }
                    </p>
                </form>
            </DialogContents>
        );
    }
}
