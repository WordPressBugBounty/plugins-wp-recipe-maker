import React, { useEffect, useRef, useState } from 'react';

import { __wprm } from 'Shared/Translations';
import ManageIcon from './icons';
import Popover, { Menu } from './Popover';
import Tip from './Tip';

/**
 * The form to save the current filters, sort and columns as a view (mockup 6, marker 2).
 */
const SaveForm = ( { suggestedName, view, canUpdate, canShare, onSave, onClose, startAsNew, note } ) => {
    const [ chosenMode, setMode ] = useState( canUpdate && ! startAsNew ? 'update' : 'new' );
    const [ name, setName ] = useState( suggestedName || '' );
    // A table whose views can't be shared saves a new view for this user only, also when the
    // active view is a shared one (Sol review 2).
    const [ shared, setShared ] = useState( canShare && !! ( view && view.shared ) );
    const [ busy, setBusy ] = useState( false );
    const [ failed, setFailed ] = useState( false );
    const mounted = useRef( true );
    useEffect( () => () => {
        mounted.current = false;
    }, [] );
    // What can be updated can change while the form is open (a search still being typed when
    // it opened, on the view that shows everything): then it is a new view.
    const mode = canUpdate ? chosenMode : 'new';
    const valid = 'update' === mode || name.trim();

    const submit = ( event ) => {
        event.preventDefault();
        if ( ! valid || busy ) {
            return;
        }
        setBusy( true );
        setFailed( false );
        // The form closes when the view was stored; otherwise it stays, as filled in.
        Promise.resolve( onSave( { mode, name: name.trim(), shared: canShare && shared } ) ).then( ( saved ) => {
            if ( ! mounted.current ) {
                return;
            }
            setBusy( false );
            if ( saved ) {
                onClose();
            } else {
                setFailed( true );
            }
        } );
    };

    return (
        <form className="wprm-manage-save-view" onSubmit={ submit }>
            <h3>{ __wprm( 'Save this view' ) }</h3>
            {
                canUpdate
                &&
                <label className={ `wprm-manage-choice${ 'update' === mode ? ' wprm-manage-choice-on' : '' }` }>
                    <input type="radio" name="wprm-manage-save-mode" checked={ 'update' === mode } onChange={ () => setMode( 'update' ) } />
                    <span className="wprm-manage-choice-label">{ __wprm( 'Update this view' ) } <span className="wprm-manage-muted">{ `(${ view.name })` }</span></span>
                </label>
            }
            {
                canUpdate
                &&
                <label className={ `wprm-manage-choice${ 'new' === mode ? ' wprm-manage-choice-on' : '' }` }>
                    <input type="radio" name="wprm-manage-save-mode" checked={ 'new' === mode } onChange={ () => setMode( 'new' ) } />
                    <span className="wprm-manage-choice-label">{ __wprm( 'Save as a new view' ) }</span>
                </label>
            }
            {
                'new' === mode
                &&
                <input
                    type="text"
                    className="wprm-manage-input wprm-manage-input-wide"
                    value={ name }
                    maxLength={ 80 }
                    placeholder={ __wprm( 'Name of the view' ) }
                    aria-label={ __wprm( 'Name of the view' ) }
                    autoFocus
                    onChange={ ( event ) => setName( event.target.value ) }
                />
            }
            {
                canShare && ( 'new' === mode || ( view && view.shared ) )
                &&
                <label className="wprm-manage-check-line">
                    <input type="checkbox" checked={ shared } disabled={ 'update' === mode } onChange={ ( event ) => setShared( event.target.checked ) } />
                    { __wprm( 'Also for the other users of this site' ) }
                </label>
            }
            <p className="wprm-manage-muted">{ note || __wprm( 'A view remembers the filters, the sorting and the columns.' ) }</p>
            { failed && <p className="wprm-manage-form-error" role="alert">{ __wprm( 'This view could not be saved. Please try again.' ) }</p> }
            <div className="wprm-manage-popover-footer">
                <button type="button" className="button button-compact" onClick={ onClose }>{ __wprm( 'Cancel' ) }</button>
                <button type="submit" className="button button-primary button-compact" disabled={ ! valid || busy }>{ busy ? __wprm( 'Saving...' ) : __wprm( 'Save' ) }</button>
            </div>
        </form>
    );
};

/**
 * Rename a view.
 */
const RenameForm = ( { view, onRename, onClose } ) => {
    const [ name, setName ] = useState( view.name );
    return (
        <form className="wprm-manage-save-view" onSubmit={ ( event ) => {
            event.preventDefault();
            if ( name.trim() ) {
                onRename( name.trim() );
            }
        } }>
            <h3>{ __wprm( 'Rename this view' ) }</h3>
            <input type="text" className="wprm-manage-input wprm-manage-input-wide" value={ name } maxLength={ 80 } aria-label={ __wprm( 'Name of the view' ) } autoFocus onChange={ ( event ) => setName( event.target.value ) } />
            <div className="wprm-manage-popover-footer">
                <button type="button" className="button button-compact" onClick={ onClose }>{ __wprm( 'Cancel' ) }</button>
                <button type="submit" className="button button-primary button-compact" disabled={ ! name.trim() }>{ __wprm( 'Save' ) }</button>
            </div>
        </form>
    );
};

/**
 * "Save view" and its form. In the row of views, or next to the filters of a table without one.
 *
 * @param {Object}   props
 * @param {Object}   props.view      The active view.
 * @param {boolean}  props.canUpdate Whether the active view can be updated.
 * @param {Function} props.onSave    ( { mode, name, shared } ) => Promise.
 * @param {string}   props.note      Said in the form in the place of what a view remembers.
 * @param {boolean}  props.canShare  Whether a new view can be shared with the other users.
 */
export const SaveViewButton = ( { suggestedName, view, canUpdate, onSave, note, canShare = true } ) => {
    const button = useRef( null );
    const [ open, setOpen ] = useState( false );

    return (
        <>
            <button ref={ button } type="button" className="wprm-manage-button wprm-manage-button-accent wprm-manage-button-small wprm-manage-save-view-button" aria-haspopup="dialog" aria-expanded={ open } onClick={ () => setOpen( ! open ) }>
                { __wprm( 'Save view' ) }
            </button>
            {
                open
                &&
                <Popover anchor={ button } onClose={ () => setOpen( false ) } label={ __wprm( 'Save this view' ) } width={ 330 }>
                    <SaveForm suggestedName={ suggestedName } view={ view } canUpdate={ canUpdate } canShare={ canShare } note={ note } onClose={ () => setOpen( false ) } onSave={ onSave } />
                </Popover>
            }
        </>
    );
};

/**
 * Views of a table (docs/plans/archive/20.0.0-manage-page.md, decision 7): a few that come with the
 * plugin, the user's own and the ones shared on this site. "Save view" only shows after a change.
 *
 * @param {Object}   props
 * @param {Array}    props.views     { id, name, builtIn, shared, canChange, showsAll }.
 * @param {string}   props.active    Id of the active view.
 * @param {boolean}  props.modified  Whether the table differs from the active view.
 * @param {boolean}  props.narrowed  Whether a filter or a search is on.
 * @param {boolean}  props.saving    Whether a save of the active view is on its way.
 * @param {Object}   props.counts    Rows per view id.
 * @param {Function} props.onSelect  Open a view.
 * @param {Function} props.onSave    ( { mode, name, shared } ) => Promise.
 * @param {Function} props.onRename  ( view, name ).
 * @param {Function} props.onDelete  ( view ).
 * @param {boolean}  props.canRestore Whether a view that comes with the plugin was changed or removed.
 * @param {Function} props.onRestore Bring those back as shipped.
 * @param {boolean}  props.canShare  Whether a new view can be shared with the other users.
 */
const Views = ( { recipeChecks, suggestedName, views, active, modified, narrowed, saving, counts, onSelect, onSave, onRename, onDelete, canRestore, onRestore, canShare = true } ) => {
    const menuButton = useRef( null );
    const tabsRef = useRef( null );
    const [ menu, setMenu ] = useState( false );
    const [ renaming, setRenaming ] = useState( false );
    // Tabs that don't fit scroll sideways, with a fade where they go on.
    const [ overflow, setOverflow ] = useState( { start: false, end: false } );

    useEffect( () => {
        const element = tabsRef.current;
        if ( ! element ) {
            return undefined;
        }
        const update = () => {
            const start = 1 < element.scrollLeft;
            const end = element.scrollLeft + element.clientWidth < element.scrollWidth - 1;
            setOverflow( ( current ) => ( current.start === start && current.end === end ? current : { start, end } ) );
        };
        update();
        element.addEventListener( 'scroll', update );
        let observer = null;
        if ( 'undefined' !== typeof ResizeObserver ) {
            observer = new ResizeObserver( update );
            observer.observe( element );
        } else {
            window.addEventListener( 'resize', update );
        }
        return () => {
            element.removeEventListener( 'scroll', update );
            if ( observer ) {
                observer.disconnect();
            } else {
                window.removeEventListener( 'resize', update );
            }
        };
    }, [ views.length ] );

    const activeView = views.find( ( view ) => view.id === active );
    // Views that come with the plugin can be updated, renamed and removed like the user's own
    // (for this user); shared views only by who may change them.
    const canChangeActive = !! ( activeView && ( ! activeView.shared || activeView.canChange ) );
    // The view that shows everything never holds a filter or a search: with one on, the table
    // can only be saved as a new view. Its columns and sorting can be updated.
    const keepsAll = !! ( activeView && activeView.showsAll && narrowed );
    const canUpdate = canChangeActive && ! keepsAll;
    // "Restore the default views" is always within reach once one of them was changed or
    // removed (review 8, finding 1), also from a view this user can't change.
    const hasMenu = canChangeActive || !! ( canRestore && onRestore );
    const menuItems = [];
    if ( canChangeActive ) {
        menuItems.push( { id: 'rename', icon: 'edit', label: __wprm( 'Rename' ), keepFocus: false, onSelect: () => setRenaming( true ) } );
    }
    // The last view of a table can't be removed, and neither can the one that shows everything.
    if ( canChangeActive && 1 < views.length && ! activeView.showsAll ) {
        menuItems.push( { id: 'delete', icon: 'trash', label: __wprm( 'Remove this view' ), danger: true, onSelect: () => onDelete( activeView ) } );
    }
    if ( canRestore && onRestore ) {
        if ( menuItems.length ) {
            menuItems.push( { id: 'sep-restore', separator: true } );
        }
        menuItems.push( { id: 'restore', icon: 'restore', label: __wprm( 'Restore the default views' ), keepFocus: false, onSelect: () => onRestore() } );
    }

    const onTabsKeyDown = ( event ) => {
        if ( ! [ 'ArrowLeft', 'ArrowRight', 'Home', 'End' ].includes( event.key ) ) {
            return;
        }
        const tabs = Array.from( event.currentTarget.querySelectorAll( '[role="tab"]' ) );
        const index = tabs.indexOf( document.activeElement );
        let next = null;
        if ( 'ArrowRight' === event.key ) {
            next = tabs[ ( index + 1 ) % tabs.length ];
        } else if ( 'ArrowLeft' === event.key ) {
            next = tabs[ ( index - 1 + tabs.length ) % tabs.length ];
        } else if ( 'Home' === event.key ) {
            next = tabs[0];
        } else {
            next = tabs[ tabs.length - 1 ];
        }
        if ( next ) {
            event.preventDefault();
            next.focus();
        }
    };

    return (
        <div className="wprm-manage-views">
            <div
                ref={ tabsRef }
                className={ `wprm-manage-views-tabs${ overflow.start ? ' wprm-manage-views-fade-start' : '' }${ overflow.end ? ' wprm-manage-views-fade-end' : '' }` }
                role="tablist"
                aria-label={ __wprm( 'Views' ) }
                onKeyDown={ onTabsKeyDown }
            >
                {
                    views.map( ( view, index ) => {
                        const on = view.id === active;
                        // One tab stop: the open view, or the first one when none is open (a
                        // link's fixed filter), so the row can always be reached with Tab.
                        const tabStop = on || ( ! activeView && 0 === index );
                        const stillCounting = 'string' === typeof counts[ view.id ] && counts[ view.id ].endsWith( '…' );
                        let tip = view.shared && view.authorName ? `${ __wprm( 'Shared by' ) } ${ view.authorName }` : '';
                        if ( stillCounting ) {
                            tip = `${ tip ? `${ tip }. ` : '' }${ __wprm( 'Still checking recipes, this can change' ) }`;
                        }
                        const tab = (
                            <Tip key={ view.id } text={ tip }>
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={ on }
                                    tabIndex={ tabStop ? 0 : -1 }
                                    className={ `wprm-manage-view${ on ? ' wprm-manage-view-on' : '' }` }
                                    onClick={ () => onSelect( view.id ) }
                                >
                                    { view.name }
                                    { on && modified && <span className="wprm-manage-view-dot" aria-label={ __wprm( 'changed' ) } /> }
                                    { undefined !== counts[ view.id ] && null !== counts[ view.id ] && <span className="wprm-manage-count">{ 'string' === typeof counts[ view.id ] ? counts[ view.id ] : Number( counts[ view.id ] ).toLocaleString() }</span> }
                                </button>
                            </Tip>
                        );

                        if ( ! on || ! hasMenu ) {
                            return tab;
                        }

                        // The "⋯" of a saved view sits with its tab.
                        return (
                            <span key={ view.id } className="wprm-manage-view-with-menu" role="presentation">
                                { tab }
                                <button ref={ menuButton } type="button" className="wprm-manage-icon-button wprm-manage-view-menu" aria-label={ `${ activeView.name }: ${ __wprm( 'view actions' ) }` } aria-haspopup="menu" aria-expanded={ menu } onClick={ () => setMenu( ! menu ) }>
                                    <ManageIcon type="more" />
                                </button>
                            </span>
                        );
                    } )
                }
            </div>
            { recipeChecks && <a className="wprm-manage-checks-link" href="#/recipe-checks">{ __wprm( 'Recipe checks' ) }</a> }
            {
                // A view is made by saving the table after a change ("Save view" shows then). It
                // stays while an update is on its way, so a failure can be shown in its form.
                ( modified || saving )
                &&
                <SaveViewButton
                    suggestedName={ keepsAll ? suggestedName : undefined }
                    view={ activeView }
                    canUpdate={ canUpdate }
                    canShare={ canShare }
                    onSave={ onSave }
                    note={ keepsAll ? `“${ activeView.name }” ${ __wprm( 'always shows everything, so what is filtered now is saved as a new view.' ) }` : '' }
                />
            }
            {
                menu && activeView
                &&
                <Menu
                    anchor={ menuButton }
                    onClose={ () => setMenu( false ) }
                    label={ __wprm( 'View actions' ) }
                    items={ menuItems }
                />
            }
            {
                renaming && activeView
                &&
                <Popover anchor={ menuButton } onClose={ () => setRenaming( false ) } label={ __wprm( 'Rename this view' ) } width={ 300 }>
                    <RenameForm view={ activeView } onClose={ () => setRenaming( false ) } onRename={ ( name ) => { setRenaming( false ); onRename( activeView, name ); } } />
                </Popover>
            }
        </div>
    );
};

export default Views;
