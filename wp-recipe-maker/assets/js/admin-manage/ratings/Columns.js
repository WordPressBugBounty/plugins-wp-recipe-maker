import React from 'react';
import he from 'he';

import TextFilter from '../general/TextFilter';
import bulkEditCheckbox from '../general/bulkEditCheckbox';
import Api from 'Shared/Api';
import Icon from 'Shared/Icon';
import { idWithName } from '../table/exportValues';
import Tip from '../table/Tip';
import { __wprm } from 'Shared/Translations';
import { confirmDelete } from '../dialogs';
import actionLabel from '../general/actionLabel';

// What a rating is about, to name its buttons: the recipe and who gave it.
const ratingObject = ( row ) => [ row.original.recipe, row.original.comment_author ].filter( Boolean ).join( ', ' );

/**
 * The stars of a rating, each a button that changes the rating to that number. One tab stop
 * for the group: the arrow keys move between the stars, Enter or Space picks one.
 */
const RatingStars = ( { value, object, onChange } ) => {
    const current = Math.max( 1, Math.min( 5, parseInt( value ) || 1 ) );
    const onKeyDown = ( event ) => {
        const keys = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 };
        if ( ! keys[ event.key ] && 'Home' !== event.key && 'End' !== event.key ) {
            return;
        }
        event.preventDefault();
        const buttons = Array.from( event.currentTarget.querySelectorAll( 'button' ) );
        const index = buttons.indexOf( document.activeElement );
        let next = index + ( keys[ event.key ] || 0 );
        if ( 'Home' === event.key ) {
            next = 0;
        } else if ( 'End' === event.key ) {
            next = buttons.length - 1;
        }
        next = Math.max( 0, Math.min( buttons.length - 1, next ) );
        buttons.forEach( ( button, i ) => button.setAttribute( 'tabindex', i === next ? '0' : '-1' ) );
        buttons[ next ].focus();
    };

    return (
        <div className="wprm-admin-manage-ratings-rating" role="group" aria-label={ `${ actionLabel( __wprm( 'Rating' ), object ) }, ${ value } / 5` } onKeyDown={ onKeyDown }>
            {
                [ 1, 2, 3, 4, 5 ].map( ( rating ) => (
                    <Tip key={ rating } text={ `${ __wprm( 'Click to change this rating to:' ) } ${ rating }` }>
                        <button
                            type="button"
                            className="wprm-admin-manage-ratings-star"
                            aria-label={ `${ __wprm( 'Change this rating to' ) } ${ rating } / 5` }
                            aria-pressed={ rating === parseInt( value ) }
                            tabIndex={ rating === current ? 0 : -1 }
                            onClick={ () => onChange( rating ) }
                        >
                            <Icon type={ rating <= value ? 'star-full' : 'star-empty' } />
                        </button>
                    </Tip>
                ) )
            }
        </div>
    );
};

export default {
    getColumns( datatable ) {
        let columns = [
            bulkEditCheckbox( datatable ),
            {
                Header: __wprm( 'Sort:' ),
                id: 'actions',
                headerClassName: 'wprm-admin-table-help-text',
                sortable: false,
                width: 70,
                Filter: () => (
                    <div>
                        { __wprm( 'Filter:' ) }
                    </div>
                ),
                Cell: row => (
                    <div className="wprm-admin-manage-actions">
                        <Icon
                            type="trash"
                            title={ __wprm( 'Delete Rating' ) }
                            label={ actionLabel( __wprm( 'Delete Rating' ), ratingObject( row ) ) }
                            onClick={ async () => {
                                if ( await confirmDelete( { title: __wprm( 'Delete Rating' ), message: __wprm( 'Are you sure you want to delete this rating?' ) } ) ) {
                                    Api.rating.delete(row.original.id).then(() => datatable.refreshData());
                                }
                            } }
                        />
                    </div>
                ),
            },{
                Header: __wprm( 'Date' ),
                id: 'date',
                dateFormat: 'date',
                accessor: 'date',
                width: 150,
                Filter: (props) => (<TextFilter {...props}/>),
            },{
                Header: __wprm( 'Rating' ),
                id: 'rating',
                accessor: 'rating',
                width: 130,
                sortKind: 'rating',
                Filter: ({ filter, onChange }) => (
                    <select
                        onChange={event => onChange(event.target.value)}
                        style={{ width: '100%', fontSize: '1em' }}
                        value={filter ? filter.value : 'all'}
                    >
                        <option value="all">{ __wprm( 'All Ratings' ) }</option>
                        <option value="low">{ __wprm( '1 to 3 stars' ) }</option>
                        <option value="1">{ `1 ${ __wprm( 'star' ) }` }</option>
                        <option value="2">{ `2 ${ __wprm( 'stars' ) }` }</option>
                        <option value="3">{ `3 ${ __wprm( 'stars' ) }` }</option>
                        <option value="4">{ `4 ${ __wprm( 'stars' ) }` }</option>
                        <option value="5">{ `5 ${ __wprm( 'stars' ) }` }</option>
                    </select>
                ),
                // The five stars stay whole and clickable when the table is narrow (review 7, finding 5).
                minWidth: 130,
                Cell: row => (
                    <RatingStars
                        value={ row.value }
                        object={ ratingObject( row ) }
                        onChange={ ( rating ) => {
                            Api.rating.update( { ...row.original, rating } ).then( () => datatable.refreshData() );
                        } }
                    />
                ),
            },{
                // The mark on a row that came in since this user last opened the table, as a
                // field to filter on (WPRM_Manage_Seen).
                Header: __wprm( 'New' ),
                id: 'is_new',
                accessor: 'is_new',
                width: 90,
                sortable: false,
                filter: {
                    type: 'options',
                    options: [ { value: 'yes', label: __wprm( 'New since your last visit' ) } ],
                },
                chipWords: { yes: __wprm( 'since your last visit' ) },
                exportValue: ( isNew ) => ( isNew ? __wprm( 'Yes' ) : __wprm( 'No' ) ),
                Cell: row => ( row.value ? __wprm( 'New' ) : '' ),
            },{
                Header: __wprm( 'Type' ),
                id: 'type',
                accessor: 'type',
                exportValue: ( type ) => ( 'user' === type ? __wprm( 'User Rating' ) : __wprm( 'Comment Rating' ) ),
                width: 150,
                sortable: false,
                Filter: ({ filter, onChange }) => (
                    <select
                        onChange={event => onChange(event.target.value)}
                        style={{ width: '100%', fontSize: '1em' }}
                        value={filter ? filter.value : 'all'}
                    >
                        <option value="all">{ __wprm( 'All Types' ) }</option>
                        <option value="user">{ __wprm( 'User Rating' ) }</option>
                        <option value="comment">{ __wprm( 'Comment Rating' ) }</option>
                    </select>
                ),
                Cell: row => (
                    <div>
                        { 'user' === row.value ? __wprm( 'User Rating' ) : __wprm( 'Comment Rating' ) }
                    </div>
                ),
            },{
                Header: __wprm( 'Approved' ),
                id: 'approved',
                accessor: 'approved',
                exportValue: ( approved ) => ( 0 == approved ? __wprm( 'No' ) : __wprm( 'Yes' ) ),
                width: 100,
                sortable: false,
                Filter: ({ filter, onChange }) => (
                    <select
                        onChange={event => onChange(event.target.value)}
                        style={{ width: '100%', fontSize: '1em' }}
                        value={filter ? filter.value : 'all'}
                    >
                        <option value="all">{ __wprm( 'All' ) }</option>
                        <option value="yes">{ __wprm( 'Approved' ) }</option>
                        <option value="no">{ __wprm( 'Not Approved' ) }</option>
                    </select>
                ),
                Cell: row => (
                    <div>
                        { 0 == row.value ? __wprm( 'No' ) : __wprm( 'Yes' ) }
                    </div>
                ),
            },{
                Header: __wprm( 'Has Comment' ),
                id: 'has_comment',
                accessor: 'has_comment',
                exportValue: ( hasComment ) => ( 1 == hasComment ? __wprm( 'Yes' ) : ( 0 == hasComment ? __wprm( 'No' ) : __wprm( 'n/a' ) ) ),
                width: 100,
                sortable: false,
                Filter: ({ filter, onChange }) => (
                    <select
                        onChange={event => onChange(event.target.value)}
                        style={{ width: '100%', fontSize: '1em' }}
                        value={filter ? filter.value : 'all'}
                    >
                        <option value="all">{ __wprm( 'All' ) }</option>
                        <option value="yes">{ __wprm( 'Has Comment' ) }</option>
                        <option value="no">{ __wprm( 'No Comment' ) }</option>
                    </select>
                ),
                Cell: row => {
                    return (
                        <div>
                            { 1 == row.value ? __wprm( 'Yes' ) : ( 0 == row.value ? __wprm( 'No' ) : __wprm( 'n/a' ) ) }
                        </div>
                    )
                },
            },{
                Header: __wprm( 'User' ),
                id: 'user_id',
                // The server filters an ID on digits only.
                filterNumeric: true,
                accessor: 'user_id',
                width: 180,
                // The user's name, as the cell shows it.
                exportValue: ( userId, row ) => ( ! userId || '0' === `${ userId }` ? '' : ( row.user ? he.decode( `${ row.user }` ) : `#${ userId }` ) ),
                // Filters on the user ID.
                filterHint: __wprm( 'User ID' ),
                chipLabel: __wprm( 'User ID' ),
                Filter: (props) => (<TextFilter {...props}/>),
                Cell: row => {
                    if ( ! row.value || '0' === row.value ) {
                        return (<div></div>);
                    }

                    // The user's name, the ID on hover.
                    const label = row.original.user ? he.decode( `${ row.original.user }` ) : `#${ row.value }`;
                    return (
                        <div title={ `${ __wprm( 'User ID' ) }: ${ row.value }` }>
                            {
                                row.original.user_link
                                ?
                                <a href={ he.decode( row.original.user_link ) } target="_blank">{ label }</a>
                                :
                                label
                            }
                        </div>
                    )
                },
            },{
                Header: __wprm( 'IP' ),
                id: 'ip',
                accessor: 'ip',
                width: 150,
                Filter: (props) => (<TextFilter {...props}/>),
            },{
                Header: __wprm( 'Comment ID' ),
                id: 'comment_id',
                // The server filters an ID on digits only.
                filterNumeric: true,
                accessor: 'comment_id',
                exportValue: idWithName( 'comment' ),
                width: 350,
                Filter: (props) => (<TextFilter {...props}/>),
                Cell: row => {
                    if ( ! row.value || '0' === row.value ) {
                        return (<div></div>);
                    }

                    const label = `${ row.value } - ${ row.original.comment ? `${row.original.comment}` : __wprm( 'n/a' ) }`;
                    return (
                        <div>
                            {
                                row.original.comment_link
                                ?
                                <a href={ he.decode( row.original.comment_link ) } target="_blank">{ label }</a>
                                :
                                label
                            }
                        </div>
                    )
                },
            },{
                Header: __wprm( 'Comment Author' ),
                id: 'comment_author',
                accessor: 'comment_author',
                width: 150,
                sortable: false,
                filterable: false,
            },{
                Header: __wprm( 'Recipe' ),
                id: 'recipe_id',
                // The server filters an ID on digits only.
                filterNumeric: true,
                accessor: 'recipe_id',
                width: 300,
                // The recipe's name, as the cell shows it: also for a comment rating, the recipe
                // of its post (review 8, finding 3).
                exportValue: ( recipeId, row ) => {
                    const id = recipeId && '0' !== `${ recipeId }` ? recipeId : row.post_recipe_id;
                    if ( ! id ) {
                        return '';
                    }
                    return row.recipe ? he.decode( `${ row.recipe }` ) : `#${ id } (${ __wprm( 'n/a' ) })`;
                },
                sortNumeric: true,
                // Filters on the recipe ID.
                filterHint: __wprm( 'Recipe ID' ),
                chipLabel: __wprm( 'Recipe ID' ),
                Filter: (props) => (<TextFilter {...props}/>),
                Cell: row => {
                    // A comment rating has no recipe ID of its own: it shows the recipe of its post.
                    const recipeId = row.value && '0' !== `${ row.value }` ? row.value : row.original.post_recipe_id;
                    if ( ! recipeId ) {
                        return (<div></div>);
                    }

                    // The recipe's name, the ID on hover.
                    const label = row.original.recipe ? he.decode( `${ row.original.recipe }` ) : `#${ recipeId } (${ __wprm( 'n/a' ) })`;
                    return (
                        <div title={ `${ __wprm( 'Recipe ID' ) }: ${ recipeId }` }>
                            {
                                row.original.recipe
                                ?
                                <a
                                    href="#"
                                    onClick={(e) => {
                                        e.preventDefault();
                                        WPRM_Modal.open( 'recipe', {
                                            recipeId: recipeId,
                                            saveCallback: () => datatable.refreshData(),
                                        } );
                                    }}
                                >{ label }</a>
                                :
                                label
                            }
                        </div>
                    )
                },
            },{
                Header: __wprm( 'Parent Post ID' ),
                id: 'post_id',
                // The server filters an ID on digits only.
                filterNumeric: true,
                accessor: 'post_id',
                exportValue: idWithName( 'post' ),
                width: 350,
                Filter: (props) => (<TextFilter {...props}/>),
                Cell: row => {
                    if ( ! row.value || '0' === row.value ) {
                        return (<div></div>);
                    }

                    const label = `${ row.value } - ${ row.original.post ? row.original.post : __wprm( 'n/a' ) }`;
                    return (
                        <div>
                            {
                                row.original.post_link
                                ?
                                <a href={ he.decode( row.original.post_link ) } target="_blank">{ label }</a>
                                :
                                label
                            }
                        </div>
                    )
                },
            }
        ];

        return columns;
    }
};