import React, { useEffect, useRef, useState } from 'react';
import he from 'he';

import { __wprm } from 'Shared/Translations';
import ApiWrapper from 'Shared/ApiWrapper';
import ManageIcon from '../table/icons';
import Tip from '../table/Tip';
import { formatStoredDate } from '../table/columns';
import { getCheckRows } from './SeoIndicator';
import { openSeoTarget } from './SeoTarget';
import { editRecipe, getRecipeName } from './manage';

/**
 * Quick look: a recipe of the list as a read-only panel next to it, to go through a list
 * ("Needs attention", a search for doubles) without opening the editor for every recipe.
 * The arrow keys move to the recipe before and after while the panel stays open.
 *
 * What a row of the table holds shows right away (name, status, date); the rest is read from
 * the recipe itself. Nothing can be changed here: "Edit recipe" and the links next to the
 * checks open the editor.
 */

// A text of a recipe holds an inline ingredient, a temperature or a timer as a shortcode:
// what a visitor reads in its place.
const attribute = ( attributes, name ) => {
    const match = attributes.match( new RegExp( `\\b${ name }=(?:"([^"]*)"|'([^']*)')` ) );
    return match ? ( undefined !== match[1] ? match[1] : match[2] ) : '';
};

// The size of a recipe's pan as the pan size shortcode shows it: "Ø 20 cm", "9 × 13 inch".
const panSize = ( recipe ) => {
    const pan = recipe && recipe.servings_advanced_enabled && recipe.servings_advanced ? recipe.servings_advanced : false;
    if ( ! pan || ! [ 'cm', 'inch' ].includes( pan.unit ) ) {
        return '';
    }
    // Practical sizes: whole centimetres, half inches.
    const step = 'inch' === pan.unit ? 0.5 : 1;
    const dimension = ( value ) => `${ Math.max( step, Math.round( ( parseFloat( value ) || 0 ) / step ) * step ) }`;
    const unit = 'inch' === pan.unit ? __wprm( 'inch' ) : __wprm( 'cm' );

    if ( 'round' === pan.shape && 0 < parseFloat( pan.diameter ) ) {
        return `Ø ${ dimension( pan.diameter ) } ${ unit }`;
    }
    if ( 'rectangle' === pan.shape && 0 < parseFloat( pan.width ) && 0 < parseFloat( pan.length ) ) {
        return `${ dimension( pan.width ) } × ${ dimension( pan.length ) } ${ unit }`;
    }
    return '';
};

const withoutShortcodes = ( text, recipe ) => text
    .replace( /\[wprm-pan-size\b[^\]]*\]/gi, () => panSize( recipe ) )
    .replace( /\[wprm-ingredient\b([^\]]*)\]/gi, ( match, attributes ) => attribute( attributes, 'text' ) )
    .replace( /\[wprm-temperature\b([^\]]*)\]/gi, ( match, attributes ) => {
        const unit = attribute( attributes, 'unit' ).toUpperCase();
        return `${ attribute( attributes, 'value' ) }${ [ 'C', 'F' ].includes( unit ) ? ` °${ unit }` : '' }`;
    } )
    // Any other shortcode goes, what it is around (a timer's "10 minutes") stays.
    .replace( /\[\/?(wprm-[a-z0-9_-]+|adjustable|timer)\b[^\]]*\]/gi, '' );

const plain = ( value, recipe = null ) => {
    if ( null === value || undefined === value || 'object' === typeof value ) {
        return '';
    }
    const div = document.createElement( 'div' );
    div.innerHTML = withoutShortcodes( `${ value }`, recipe ).replace( /<(br|\/p|\/li|\/div)\b[^>]*>/gi, '$& ' );
    return he.decode( ( div.textContent || '' ).replace( /\s+/g, ' ' ).trim() );
};

// "1 h 30 min" for 90 minutes; '' for no time.
const formatMinutes = ( value ) => {
    const minutes = parseInt( value ) || 0;
    if ( 0 >= minutes ) {
        return '';
    }
    const days = Math.floor( minutes / 1440 );
    const hours = Math.floor( ( minutes % 1440 ) / 60 );
    const rest = minutes % 60;
    return [
        days ? `${ days } ${ __wprm( 'd' ) }` : '',
        hours ? `${ hours } ${ __wprm( 'h' ) }` : '',
        rest ? `${ rest } ${ __wprm( 'min' ) }` : '',
    ].filter( ( part ) => part ).join( ' ' );
};

// The recipe as its REST field gives it, and the checks stored with it when the row has none.
const loadRecipe = ( id, signal ) => ApiWrapper.call( `${ wprm_admin.endpoints.recipe }/${ id }?t=${ Date.now() }`, 'GET', false, { signal, silent: true } )
    .then( ( post ) => ( post && post.recipe && post.recipe.id ? post.recipe : false ), () => false );

const loadChecks = ( id, signal ) => ApiWrapper.call( `${ wprm_admin.endpoints.manage }/recipe`, 'POST', {
    route: 'recipe', type: 'recipe', format: 'table', ids: [ id ], fields: [ 'seo' ], page: 0, pageSize: 1, skip_total: true,
}, { signal, silent: true } ).then( ( data ) => ( data && Array.isArray( data.rows ) && data.rows[0] && data.rows[0].seo ? data.rows[0].seo : false ), () => false );

const Section = ( { title, count, children } ) => (
    <section className="wprm-manage-peek-section">
        <h3>{ title }{ undefined !== count && null !== count ? <span> · { count }</span> : null }</h3>
        { children }
    </section>
);

/**
 * The lines of a grouped list (ingredients, instructions), with the name of a group above its lines.
 */
const Groups = ( { groups, itemsKey, renderItem, ordered, className } ) => {
    const List = ordered ? 'ol' : 'ul';
    return ( Array.isArray( groups ) ? groups : [] ).map( ( group, index ) => {
        const items = group && Array.isArray( group[ itemsKey ] ) ? group[ itemsKey ] : [];
        if ( ! items.length ) {
            return null;
        }
        return (
            <React.Fragment key={ index }>
                { plain( group.name ) && <h4>{ plain( group.name ) }</h4> }
                <List className={ className }>
                    { items.map( ( item, itemIndex ) => <li key={ itemIndex }>{ renderItem( item ) }</li> ) }
                </List>
            </React.Fragment>
        );
    } );
};

const countItems = ( groups, itemsKey ) => ( Array.isArray( groups ) ? groups : [] ).reduce( ( total, group ) => total + ( group && Array.isArray( group[ itemsKey ] ) ? group[ itemsKey ].length : 0 ), 0 );

/**
 * @param {Object}   props
 * @param {Object}   props.row         The row of the table the panel is about.
 * @param {number}   props.position    Where the row is in everything that matches, from 1.
 * @param {number}   props.total       How many rows match.
 * @param {boolean}  props.canPrevious Whether there is a recipe before this one.
 * @param {boolean}  props.canNext     Whether there is one after it.
 * @param {boolean}  props.busy        The rows of another page are loading.
 * @param {Function} props.onPrevious, props.onNext, props.onClose
 * @param {Object}   props.datatable   The table, to refresh after an edit.
 */
const QuickPeek = ( { row, position, total, canPrevious, canNext, busy, onPrevious, onNext, onClose, datatable } ) => {
    const panel = useRef( null );
    const [ details, setDetails ] = useState( { id: null, recipe: null, seo: null, failed: false } );
    const handlers = useRef( {} );
    handlers.current = { canPrevious, canNext, busy, onPrevious, onNext, onClose, row };

    // The recipe of this row. The row is another object after the table loaded again, like
    // after an edit: then the recipe is read again too.
    useEffect( () => {
        const controller = 'function' === typeof window.AbortController ? new window.AbortController() : null;
        const signal = controller ? controller.signal : undefined;
        let current = true;
        setDetails( ( previous ) => ( previous.id === row.id ? previous : { id: row.id, recipe: null, seo: null, failed: false } ) );

        Promise.all( [ loadRecipe( row.id, signal ), row.seo ? Promise.resolve( row.seo ) : loadChecks( row.id, signal ) ] ).then( ( [ recipe, seo ] ) => {
            if ( current ) {
                setDetails( { id: row.id, recipe: recipe || null, seo: seo || null, failed: ! recipe } );
            }
        } );

        return () => {
            current = false;
            if ( controller ) {
                controller.abort();
            }
        };
    }, [ row ] );

    // The panel takes the focus when it opens, so the keys below work right away.
    useEffect( () => {
        if ( panel.current ) {
            panel.current.focus( { preventScroll: true } );
        }
    }, [] );

    // Arrow up and down: the recipe before and after. Enter: edit. Escape: close. Only from the
    // panel, a row's "Quick look" button or the page itself, and never under an open window.
    useEffect( () => {
        const onKeyDown = ( event ) => {
            const target = event.target;
            if ( event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || document.querySelector( '.ReactModal__Overlay' ) ) {
                return;
            }
            const inPanel = panel.current && panel.current.contains( target );
            const onPeekButton = target && target.closest && target.closest( '.wprm-manage-peek-button' );
            if ( ! inPanel && ! onPeekButton && target !== document.body ) {
                return;
            }
            const now = handlers.current;
            if ( 'ArrowDown' === event.key || 'ArrowUp' === event.key ) {
                event.preventDefault();
                if ( now.busy ) {
                    return;
                }
                if ( 'ArrowDown' === event.key && now.canNext ) {
                    now.onNext();
                } else if ( 'ArrowUp' === event.key && now.canPrevious ) {
                    now.onPrevious();
                }
            } else if ( 'Escape' === event.key ) {
                event.preventDefault();
                now.onClose();
            } else if ( 'Enter' === event.key && target === panel.current && now.row.editable && ! now.busy ) {
                event.preventDefault();
                editRecipe( now.row, datatable );
            }
        };
        document.addEventListener( 'keydown', onKeyDown );
        return () => document.removeEventListener( 'keydown', onKeyDown );
    }, [] );

    const loaded = details.id === row.id ? details : { recipe: null, seo: null, failed: false };
    const recipe = loaded.recipe;
    const seo = loaded.seo || row.seo || null;
    const name = getRecipeName( row ) || ( recipe ? plain( recipe.name ) : '' ) || `#${ row.id }`;
    const statuses = wprm_admin_manage.post_statuses || {};
    const postStatus = row.post_status || ( recipe ? recipe.post_status : '' );
    const status = postStatus && 'publish' !== postStatus ? ( statuses[ postStatus ] ? he.decode( statuses[ postStatus ] ) : postStatus ) : '';
    const date = formatStoredDate( row.date || ( recipe ? recipe.date : '' ) );
    const image = recipe && recipe.image_url ? recipe.image_url : '';
    const parent = recipe && recipe.parent_post && recipe.parent_post.url ? recipe.parent_post : null;

    // Checks.
    const seoType = seo && seo.type ? `${ seo.type }`.trim() : '';
    const issues = seo && Array.isArray( seo.issues ) ? seo.issues : [];
    const checkRows = issues.length ? getCheckRows( issues, row.type || ( recipe ? recipe.type : '' ) ) : [];
    const refresh = () => datatable.refreshData();
    const actionWords = ( check ) => {
        if ( 'add_to_post' === check.target ) {
            return __wprm( 'Add to a post' );
        }
        return __wprm( 'Fix' ) === check.action ? __wprm( 'Fix in the editor' ) : check.action;
    };

    // The facts under the name.
    const facts = [];
    if ( recipe ) {
        const servings = [ plain( recipe.servings ), plain( recipe.servings_unit ) ].filter( ( part ) => part ).join( ' ' );
        if ( servings ) {
            facts.push( { label: __wprm( 'Servings' ), value: servings } );
        }
        [ [ 'prep_time', __wprm( 'Prep' ) ], [ 'cook_time', __wprm( 'Cook' ) ] ].forEach( ( [ key, label ] ) => {
            if ( formatMinutes( recipe[ key ] ) ) {
                facts.push( { label, value: formatMinutes( recipe[ key ] ) } );
            }
        } );
        const customTimes = Array.isArray( recipe.custom_times ) && recipe.custom_times.length ? recipe.custom_times : ( formatMinutes( recipe.custom_time ) ? [ { label: recipe.custom_time_label, time: recipe.custom_time } ] : [] );
        customTimes.forEach( ( time ) => {
            if ( time && formatMinutes( time.time ) ) {
                facts.push( { label: plain( time.label ) || __wprm( 'Custom Time' ), value: formatMinutes( time.time ) } );
            }
        } );
        if ( formatMinutes( recipe.total_time ) ) {
            facts.push( { label: __wprm( 'Total' ), value: formatMinutes( recipe.total_time ) } );
        }
        const rating = recipe.rating || {};
        const ratingCount = parseInt( rating.count ) || 0;
        facts.push( { label: __wprm( 'Rating' ), value: ratingCount ? `${ parseFloat( rating.average ) || 0 } (${ ratingCount.toLocaleString() })` : __wprm( 'No ratings' ) } );
    }

    // Categories, by the names the site gave its taxonomies.
    const categories = [];
    if ( recipe && recipe.tags && 'object' === typeof recipe.tags ) {
        Object.keys( recipe.tags ).forEach( ( key ) => {
            const terms = ( Array.isArray( recipe.tags[ key ] ) ? recipe.tags[ key ] : [] ).map( ( term ) => plain( term && term.name ) ).filter( ( term ) => term );
            if ( terms.length ) {
                const taxonomy = window.wprm_admin_modal && wprm_admin_modal.categories ? wprm_admin_modal.categories[ key ] : null;
                categories.push( { key, label: taxonomy && taxonomy.label ? plain( taxonomy.label ) : key, terms } );
            }
        } );
    }

    const summary = recipe ? plain( recipe.summary, recipe ) : '';
    const ingredientCount = recipe ? countItems( recipe.ingredients, 'ingredients' ) : 0;
    const instructionCount = recipe ? countItems( recipe.instructions, 'instructions' ) : 0;
    const equipment = recipe && Array.isArray( recipe.equipment ) ? recipe.equipment.map( ( item ) => [ plain( item.amount ), plain( item.name ) ].filter( ( part ) => part ).join( ' ' ) ).filter( ( item ) => item ) : [];
    const notes = recipe ? plain( recipe.notes, recipe ) : '';

    return (
        <aside ref={ panel } className="wprm-manage-peek" tabIndex={ -1 } role="region" aria-label={ `${ __wprm( 'Quick look' ) }: ${ name }` }>
            <div className="wprm-manage-peek-header">
                <Tip text={ __wprm( 'Previous recipe' ) }>
                    <button type="button" className="button button-compact wprm-manage-peek-step wprm-manage-peek-previous" aria-label={ __wprm( 'Previous recipe' ) } disabled={ ! canPrevious || busy } onClick={ onPrevious }>
                        <ManageIcon type="chevronDown" />
                    </button>
                </Tip>
                <Tip text={ __wprm( 'Next recipe' ) }>
                    <button type="button" className="button button-compact wprm-manage-peek-step" aria-label={ __wprm( 'Next recipe' ) } disabled={ ! canNext || busy } onClick={ onNext }>
                        <ManageIcon type="chevronDown" />
                    </button>
                </Tip>
                <span className="wprm-manage-peek-position" aria-live="polite">
                    { 0 < position && 0 < total ? `${ position.toLocaleString() } ${ __wprm( 'of' ) } ${ total.toLocaleString() }` : '' }
                </span>
                { parent && <a className="button button-compact" href={ parent.url } target="_blank" rel="noopener noreferrer">{ __wprm( 'View post' ) }</a> }
                { row.editable && <button type="button" className="button button-primary button-compact" disabled={ busy } onClick={ () => editRecipe( row, datatable ) }>{ __wprm( 'Edit recipe' ) }</button> }
                <Tip text={ __wprm( 'Close' ) }>
                    <button type="button" className="wprm-manage-icon-button wprm-manage-peek-close" aria-label={ __wprm( 'Close the quick look' ) } onClick={ onClose }>
                        <ManageIcon type="close" />
                    </button>
                </Tip>
            </div>
            <div className="wprm-manage-peek-body">
                { image && <div className="wprm-manage-peek-image"><img src={ image } alt="" /></div> }
                <div className="wprm-manage-peek-intro">
                    <h2>{ name }</h2>
                    <p className="wprm-manage-peek-meta">
                        { status && <span className="wprm-manage-badge">{ status }</span> }
                        { date && <span>{ date }</span> }
                    </p>
                    {
                        0 < facts.length
                        &&
                        <dl className="wprm-manage-peek-facts">
                            { facts.map( ( fact, index ) => <div key={ index }><dt>{ fact.label }</dt><dd>{ fact.value }</dd></div> ) }
                        </dl>
                    }
                </div>
                {
                    ! recipe && ! loaded.failed
                    &&
                    <p className="wprm-manage-peek-status wprm-manage-muted" role="status">{ __wprm( 'Loading...' ) }</p>
                }
                {
                    loaded.failed
                    &&
                    <p className="wprm-manage-peek-status" role="alert">{ __wprm( 'This recipe could not be shown.' ) }</p>
                }
                {
                    seoType && ( recipe || loaded.failed )
                    &&
                    <Section title={ __wprm( 'Checks' ) } count={ checkRows.length ? `${ checkRows.length } ${ __wprm( 'to look at' ) }` : null }>
                        {
                            0 < checkRows.length
                            ?
                            <ul className="wprm-manage-peek-checks">
                                {
                                    checkRows.map( ( check ) => (
                                        <li key={ check.key } className={ `wprm-manage-peek-check wprm-manage-peek-check-${ 'required' === check.level ? 'required' : 'suggested' }` }>
                                            <span className="wprm-manage-peek-check-dot" aria-hidden="true" />
                                            <span className="wprm-manage-peek-check-title">
                                                { check.labels ? `${ check.title } ${ 1 < check.labels.length ? __wprm( 'are missing' ) : __wprm( 'is missing' ) }` : check.title }
                                            </span>
                                            {
                                                row.editable && check.target && check.action
                                                &&
                                                <button type="button" className="button-link" disabled={ busy } onClick={ () => openSeoTarget( { ...row, name, seo }, refresh, check.target ) }>{ actionWords( check ) }</button>
                                            }
                                        </li>
                                    ) )
                                }
                            </ul>
                            :
                            <p className="wprm-manage-muted">
                                { 'other' === seoType ? __wprm( 'Not checked' ) : ( 'missing' === seoType ? __wprm( 'Not checked yet' ) : __wprm( 'All good' ) ) }
                            </p>
                        }
                    </Section>
                }
                { summary && <Section title={ 'howto' === recipe.type ? __wprm( 'Description' ) : __wprm( 'Summary' ) }><p>{ summary }</p></Section> }
                {
                    0 < ingredientCount
                    &&
                    <Section title={ 'howto' === recipe.type ? __wprm( 'Materials' ) : __wprm( 'Ingredients' ) } count={ ingredientCount }>
                        <Groups
                            groups={ recipe.ingredients }
                            itemsKey="ingredients"
                            className="wprm-manage-peek-ingredients"
                            renderItem={ ( item ) => {
                                const amount = [ plain( item.amount ), plain( item.unit ) ].filter( ( part ) => part ).join( ' ' );
                                return (
                                    <>
                                        { amount && <b>{ amount } </b> }
                                        { plain( item.name ) }
                                        { plain( item.notes ) && <span className="wprm-manage-muted"> { plain( item.notes ) }</span> }
                                    </>
                                );
                            } }
                        />
                    </Section>
                }
                {
                    0 < equipment.length
                    &&
                    <Section title={ __wprm( 'Equipment' ) } count={ equipment.length }><p>{ equipment.join( ' · ' ) }</p></Section>
                }
                {
                    0 < instructionCount
                    &&
                    <Section title={ __wprm( 'Instructions' ) } count={ `${ instructionCount } ${ 1 === instructionCount ? __wprm( 'step' ) : __wprm( 'steps' ) }` }>
                        <Groups groups={ recipe.instructions } itemsKey="instructions" ordered className="wprm-manage-peek-instructions" renderItem={ ( item ) => plain( item.text, recipe ) || plain( item.name ) } />
                    </Section>
                }
                {
                    0 < categories.length
                    &&
                    <Section title={ __wprm( 'Categories' ) }>
                        <ul className="wprm-manage-peek-categories">
                            { categories.map( ( category ) => <li key={ category.key }><span className="wprm-manage-muted">{ category.label }:</span> { category.terms.join( ', ' ) }</li> ) }
                        </ul>
                    </Section>
                }
                { notes && <Section title={ __wprm( 'Notes' ) }><p>{ notes }</p></Section> }
            </div>
            <div className="wprm-manage-peek-footer" aria-hidden="true">
                <kbd>↑</kbd><kbd>↓</kbd><span>{ __wprm( 'previous and next recipe' ) }</span>
                { row.editable && <><kbd>{ __wprm( 'Enter' ) }</kbd><span>{ __wprm( 'edit' ) }</span></> }
                <kbd>{ __wprm( 'Esc' ) }</kbd><span>{ __wprm( 'close' ) }</span>
            </div>
        </aside>
    );
};

export default QuickPeek;
