import React, { Fragment } from 'react';
import he from 'he';
 
import { archiveOptions } from './archiveChecks';
import bulkEditCheckbox from '../general/bulkEditCheckbox';
import TaxonomyFilter from '../general/TaxonomyFilter';
import TextFilter from '../general/TextFilter';
import { __wprm } from 'Shared/Translations';
import { htmlToText, idOrEmpty } from '../table/exportValues';
import CopyToClipboardIcon from 'Shared/CopyToClipboardIcon';
import Tooltip from 'Shared/Tooltip';
import { getServingsUnitForm } from 'Shared/quantities';
import { formatText } from 'Shared/placeholders';

import '../../../css/admin/manage/recipes.scss';
import ManageIcon from '../table/icons';
import Tip from '../table/Tip';
import ParentPostCell from '../table/ParentPostCell';
import InstructionsCell, { instructionFilters, instructionsExport } from './InstructionsCell';
import { recipeDetailColumns } from './detailColumns';
import { ChecksCell, getCheckLabel, getCheckOptions, getCheckLegacyOptions } from './Checks';
import {
    getImageExportFields,
    getImageSizeStatus,
    getParentExportFields,
    getParentHeaderFilters,
    getParentName,
    getParentSortOptions,
    getPinImageExportFields,
    getPinImageSortOptions,
    getRatingExportFields,
    getRatingParts,
    getRatingSortOptions,
} from '../table/combinedColumns';

const getFormattedTime = ( timeMins, showZero = false ) => {
    const time = parseInt( timeMins );

    let days = 0,
        hours = 0,
        minutes = 0,
        formatted = '';

    if ( time > 0 ) {
        days = wprm_admin.settings.recipe_times_use_days ? Math.floor( time / 24 / 60 ) : 0;
        hours = Math.floor( ( time - days * 24 * 60 ) / 60 );
        minutes = Math.floor( time % 60 );

        if ( days ) { formatted += `${days} ${days === 1 ? __wprm( 'day' ) : __wprm( 'days' ) } `; }
        if ( hours ) { formatted += `${hours} ${hours === 1 ? __wprm( 'hr' ) : __wprm( 'hrs' ) } `; }
        if ( minutes ) { formatted += `${minutes} ${minutes === 1 ? __wprm( 'min' ) : __wprm( 'mins' ) } `; }
    } else {
        if ( showZero ) {
            formatted = `0 ${ __wprm( 'mins' ) }`;
        }
    }

    return formatted.trim();
}

const getTextWithoutHtml = ( value ) => {
    if ( null === value || 'undefined' === typeof value ) {
        return '';
    }

    return `${ value }`.replace( /(<([^>]+)>)/ig, '' ).trim();
}

/**
 * The unit a nutrient shows with: its own, or for the serving size the recipe's serving unit.
 */
const nutrientUnit = ( nutrient, nutrition ) => {
    const options = wprm_admin_modal.nutrition[ nutrient ] || {};
    if ( 'serving_size' === nutrient && nutrition && nutrition.serving_unit ) {
        return nutrition.serving_unit;
    }
    return options.unit || '';
};

/**
 * The submitter of a recipe as the cell shows it: "#12 - Name", then the email.
 */
const submissionAuthorText = ( user, row ) => {
    if ( ! user || 'object' !== typeof user ) {
        return '';
    }
    const name = user.name ? user.name : ( row && row.submission_author_user_name ? row.submission_author_user_name : '' );
    const who = [ user.id ? `#${ user.id }` : '', name ].filter( ( part ) => part ).join( ' - ' );
    return [ who, user.email || '' ].filter( ( part ) => part ).join( ', ' );
};

/**
 * An image's size, with a warning when it is too small for Google's large previews and why
 * (getImageSizeStatus()), as the Image Size column showed it and the Image column shows it now.
 */
const ImageSize = ( { dimensions } ) => {
    const { label, status, tooltip } = getImageSizeStatus( dimensions );

    if ( ! label ) {
        return null;
    }

    const classNames = [ 'wprm-admin-manage-image-size' ];

    if ( 'warning' === status ) {
        classNames.push( 'wprm-admin-manage-image-size--warning' );
    } else if ( 'danger' === status ) {
        classNames.push( 'wprm-admin-manage-image-size--danger' );
    }

    const content = (
        <div className={ classNames.join( ' ' ) }>
            { label }
            { tooltip && <span className="screen-reader-text">{ `. ${ tooltip }` }</span> }
        </div>
    );

    if ( tooltip ) {
        return (
            <Tooltip content={ tooltip }>
                { content }
            </Tooltip>
        );
    }

    return content;
};

/**
 * A recipe's ratings, as the Rating column shows them: the average with the number of ratings,
 * the ones of each type in its tip, opening this recipe's ratings in the Ratings table. Also for
 * a partial or missing ratings object (getRatingParts()).
 */
const RatingCell = ( { recipe } ) => {
    const ratings = getRatingParts( recipe ? recipe.rating : null );

    if ( ! ratings.has ) {
        return <span className="wprm-manage-muted">{ __wprm( 'No ratings' ) }</span>;
    }

    const commentCount = ratings.comment ? ratings.comment.count : 0;
    const userCount = ratings.user ? ratings.user.count : 0;
    // With user ratings turned off, the score leaves them out, while the Ratings
    // table this links to still lists the ones stored: say so (review 7).
    const userRatingsOn = ! window.wprm_admin_manage || ! wprm_admin_manage.ratings || false !== wprm_admin_manage.ratings.user;
    let details = [
        ! ratings.comment ? __wprm( 'no comment ratings' ) : `${ ratings.comment.average } ${ __wprm( 'from' ) } ${ commentCount } ${ 1 === commentCount ? __wprm( 'comment' ) : __wprm( 'comments' ) }`,
        ...( userRatingsOn ? [ ! ratings.user ? __wprm( 'no user ratings' ) : `${ ratings.user.average } ${ __wprm( 'from' ) } ${ userCount } ${ 1 === userCount ? __wprm( 'vote' ) : __wprm( 'votes' ) }` ] : [] ),
    ].join( ', ' );
    if ( ! userRatingsOn ) {
        details = `${ details }. ${ __wprm( 'User ratings are turned off, so any stored ones are listed but not counted' ) }`;
    }
    const count = formatText( 1 === ratings.total ? __wprm( '%count% rating' ) : __wprm( '%count% ratings' ), { count: ratings.total } );

    // The user ratings can be reset from the row menu. The rating opens this
    // recipe's ratings in the Ratings table.
    return (
        <Tip text={ `${ count }: ${ details }. ${ __wprm( 'Click to see these ratings.' ) }` }>
            <a className="wprm-manage-rating" href={ `#/rating/recipe_id=${ encodeURIComponent( recipe.id ) }` }>
                <ManageIcon type="star" size={ 14 } />
                { ratings.average }
                <span className="wprm-manage-muted" aria-hidden="true">{ `(${ ratings.total })` }</span>
                <span className="screen-reader-text">{ `, ${ count }: ${ details }. ${ __wprm( 'See these ratings' ) }` }</span>
            </a>
        </Tip>
    );
};

// Where each column shows in the Columns panel and "+ Filter" (docs/plans/archive/20.0.0-manage-page.md).
const GROUPS = {
    bulk_edit: 'Recipe',
    name: 'Recipe', seo: 'Recipe', type: 'Recipe', status: 'Recipe', password_protected: 'Recipe', date: 'Recipe', id: 'Recipe', slug: 'Recipe', shortcode: 'Recipe', summary: 'Recipe', servings: 'Recipe', cost: 'Recipe', servings_advanced: 'Recipe',
    parent_post: 'Post and author', parent_post_name: 'Post and author', parent_post_id: 'Post and author', post_author: 'Post and author', author_display: 'Post and author', author: 'Post and author', parent_post_language: 'Post and author', language: 'Post and author', submission_author: 'Post and author',
    image: 'Media', image_size: 'Media', pin_image: 'Media', pin_image_repin_id: 'Media', video: 'Media',
    rating: 'Ratings', rating_count: 'Ratings',
    prep_time: 'Times', cook_time: 'Times', custom_time: 'Times', total_time: 'Times',
    equipment: 'Content', ingredient: 'Content', unit_conversion: 'Content', unit_system: 'Content', ingredient_links_type: 'Content', instructions: 'Content', step_photos: 'Content', step_ingredients: 'Content', notes: 'Content',
    nutrition: 'Nutrition', servings_nutrition: 'Nutrition',
};

const GROUP_LABELS = () => ( {
    'Recipe': __wprm( 'Recipe' ),
    'Post and author': __wprm( 'Post and author' ),
    'Media': __wprm( 'Media' ),
    'Ratings': __wprm( 'Ratings' ),
    'Categories': __wprm( 'Categories' ),
    'Times': __wprm( 'Times' ),
    'Content': __wprm( 'Content' ),
    'Nutrition': __wprm( 'Nutrition' ),
    'Custom Fields': __wprm( 'Custom Fields' ),
} );

export const RECIPE_GROUPS_ORDER = () => Object.values( GROUP_LABELS() );

/**
 * Add what the Manage page needs to a recipe column: its group and the kind of filter.
 * The column definitions themselves stay in the format they always had.
 */
const withManageInfo = ( column ) => {
    const labels = GROUP_LABELS();
    const id = column.id || '';
    let group = GROUPS[ id ];

    if ( ! group ) {
        if ( 0 === id.indexOf( 'tag_' ) ) {
            group = 'Categories';
        } else if ( 0 === id.indexOf( 'nutrition_' ) ) {
            group = 'Nutrition';
        } else if ( 0 === id.indexOf( 'custom_field_' ) ) {
            group = 'Custom Fields';
        }
    }

    const result = { ...column };
    const hints = {
        seo: __wprm( 'what is missing' ),
        status: __wprm( 'published, draft...' ),
        parent_post: __wprm( 'in a post or not' ),
        image: __wprm( 'has one or not' ),
    };
    if ( hints[ id ] && ! result.filterHint ) {
        result.filterHint = hints[ id ];
    }
    if ( group ) {
        result.group = labels[ group ] || group;
    }

    if ( ! Object.prototype.hasOwnProperty.call( column, 'filter' ) ) {
        if ( [ 'prep_time', 'cook_time', 'custom_time', 'total_time' ].includes( id ) ) {
            result.filter = { type: 'time' };
        } else if ( 0 === id.indexOf( 'nutrition_' ) && false !== column.sortable ) {
            const nutrient = id.substring( 10 );
            const nutrientOptions = wprm_admin_modal.nutrition && wprm_admin_modal.nutrition[ nutrient ] ? wprm_admin_modal.nutrition[ nutrient ] : {};
            result.filter = { type: 'number', unit: nutrientOptions.unit || '' };
        } else if ( 0 === id.indexOf( 'tag_' ) ) {
            result.filter = { type: 'terms', taxonomy: id.substring( 4 ) };
        }
    }

    return result;
};

export default {
    getColumns( recipes ) {
        const stepFilters = instructionFilters();
        const passwordFilter = {
            id: 'password_protected',
            label: __wprm( 'Password protection' ),
            allLabel: __wprm( 'Any password setting' ),
            options: [
                { value: 'yes', label: __wprm( 'Password protected' ) },
                { value: 'no', label: __wprm( 'No password' ) },
            ],
        };
        let columns = [
            bulkEditCheckbox( recipes ),
            {
                id: 'recipe_check',
                Header: __wprm( 'Recipe check' ),
                pickable: false,
                sortable: false,
                filterHint: __wprm( 'published recipes with an outstanding check' ),
                filter: { type: 'options', options: archiveOptions },
            },
            {
                Header: __wprm( 'Checks' ),
                id: 'seo',
                accessor: 'seo',
                width: 230,
                // Sorted on the overall result: not eligible, incomplete, no ratings, all good, not checked.
                sortLabels: [ __wprm( 'Most to fix first' ), __wprm( 'Least to fix first' ) ],
                // What a recipe is missing, from the same checks as the recipe editor. Older links
                // and views filter on the overall result (bad, warning, rating, good, other).
                filter: {
                    type: 'checks',
                    options: getCheckOptions(),
                    legacy: getCheckLegacyOptions(),
                },
                exportValue: ( seo, row ) => {
                    if ( ! seo || ! Array.isArray( seo.issues ) ) {
                        return seo && seo.type ? seo.type : '';
                    }
                    return seo.issues.map( ( issue ) => getCheckLabel( issue, row ? row.type : 'food' ) ).filter( ( label, index, labels ) => labels.indexOf( label ) === index ).join( ', ' );
                },
                Cell: row => (
                    <ChecksCell recipe={ row.original } onSaved={ () => recipes.refreshData() } />
                ),
            },{
                Header: __wprm( 'Type' ),
                id: 'type',
                accessor: 'type',
                width: 80,
                exportValue: ( type ) => ( 'other' === type ? __wprm( 'Other' ) : 'howto' === type ? __wprm( 'How-to' ) : __wprm( 'Food' ) ),
                Filter: ({ filter, onChange }) => (
                    <select
                        onChange={event => onChange(event.target.value)}
                        style={{ width: '100%', fontSize: '1em' }}
                        value={filter ? filter.value : 'all'}
                    >
                        <option value="all">{ __wprm( 'All' ) }</option>
                        <option value="food">{ __wprm( 'Food' ) }</option>
                        <option value="howto">{ __wprm( 'How-to' ) }</option>
                        <option value="other">{ __wprm( 'Other' ) }</option>
                    </select>
                ),
                Cell: row => (
                    <div>
                        { 'other' === row.value ? __wprm( 'Other' ) : 'howto' === row.value ? __wprm( 'How-to' ) : __wprm( 'Food' ) }
                    </div>
                ),
            },{
                Header: __wprm( 'ID' ),
                id: 'id',
                accessor: 'id',
                width: 65,
                Filter: (props) => (<TextFilter {...props}/>),
            },
        ];

        if ( 'public' === wprm_admin.settings.post_type_structure ) {
            columns.push({
                id: passwordFilter.id,
                Header: passwordFilter.label,
                pickable: false,
                sortable: false,
                filter: { type: 'options', options: passwordFilter.options },
            },{
                Header: __wprm( 'Slug' ),
                id: 'slug',
                accessor: 'slug',
                width: 200,
                Filter: (props) => (<TextFilter {...props}/>),
                Cell: row => {
                    return (
                        <span>
                            {
                                row.original.permalink
                                ?
                                <a href={ row.original.permalink } target="_blank">{ row.value }</a>
                                :
                                row.value
                            }
                        </span>
                    )
                },
            });
        }

        columns.push({
                Header: __wprm( 'Shortcode' ),
                id: 'shortcode',
                accessor: 'id',
                exportValue: ( id ) => `[wprm-recipe id="${ id }"]`,
                sortable: false,
                filterable: false,
                width: 200,
                Cell: row => {
                    const shortcode = `[wprm-recipe id="${ row.value }"]`;

                    return (
                        <div className="wprm-admin-manage-shortcode-container">
                            <CopyToClipboardIcon
                                text={shortcode}
                                type="text"
                            />
                        </div>
                    )
                },
            },{
                Header: __wprm( 'Date' ),
                id: 'date',
                accessor: 'date',
                width: 170,
                Filter: (props) => (<TextFilter {...props}/>),
                // Stored as "2026-12-03 17:03:21" in the site's time; shown as a date, the time on hover.
                dateFormat: 'date',
            },{
                groupHeader: __wprm( 'Media' ),
                Header: __wprm( 'Image' ),
                id: 'image',
                chipWords: { yes: __wprm( 'has an image' ), no: __wprm( 'is missing' ) },
                accessor: 'image_url',
                // With its size (the Image Size column, which a stored layout shows here).
                fields: [ 'image_url', 'image_dimensions' ],
                exportFields: getImageExportFields(),
                width: 130,
                sortable: false,
                Filter: ({ filter, onChange }) => (
                    <select
                        onChange={event => onChange(event.target.value)}
                        style={{ width: '100%', fontSize: '1em' }}
                        value={filter ? filter.value : 'all'}
                    >
                        <option value="all">{ __wprm( 'Show All' ) }</option>
                        <option value="yes">{ __wprm( 'Has an image' ) }</option>
                        <option value="no">{ __wprm( 'Is missing' ) }</option>
                    </select>
                ),
                Cell: row => (
                    <div className="wprm-manage-media-cell">
                        {
                            row.value
                            ?
                            <img src={ row.value } className="wprm-admin-manage-image" alt="" />
                            :
                            null
                        }
                        <ImageSize dimensions={ row.original.image_dimensions } />
                    </div>
                ),
            },{
                groupHeader: __wprm( 'Media' ),
                Header: __wprm( 'Image Size' ),
                id: 'image_size',
                // Shows in the Image column now; kept for what was stored with it.
                pickable: false,
                accessor: 'image_dimensions',
                exportValue: ( dimensions ) => getImageSizeStatus( dimensions ).label || '',
                width: 130,
                sortable: false,
                filterable: false,
                Cell: row => <ImageSize dimensions={ row.value } />,
            },{
                groupHeader: __wprm( 'Media' ),
                Header: __wprm( 'Pin Image' ),
                id: 'pin_image',
                accessor: 'pin_image_url',
                // With its Repin ID (the Repin ID column, which a stored layout shows here), and
                // sorted the way that column was.
                fields: [ 'pin_image_url', 'pin_image_repin_id' ],
                exportFields: getPinImageExportFields(),
                sortOptions: getPinImageSortOptions(),
                headerFilterAllLabel: __wprm( 'With or without a custom Pin Image' ),
                width: 130,
                Filter: ({ filter, onChange }) => (
                    <select
                        onChange={event => onChange(event.target.value)}
                        style={{ width: '100%', fontSize: '1em' }}
                        value={filter ? filter.value : 'all'}
                    >
                        <option value="all">{ __wprm( 'Show All' ) }</option>
                        <option value="yes">{ __wprm( 'Has Custom Pin Image' ) }</option>
                        <option value="no">{ __wprm( 'Does not have Custom Pin Image' ) }</option>
                    </select>
                ),
                Cell: row => (
                    <div className="wprm-manage-media-cell">
                        {
                            row.value
                            ?
                            <img src={ row.value } className="wprm-admin-manage-image" alt="" />
                            :
                            null
                        }
                        {
                            row.original.pin_image_repin_id
                            &&
                            <div className="wprm-manage-repin-id">
                                <span className="wprm-manage-muted">{ __wprm( 'Repin ID' ) }</span> { row.original.pin_image_repin_id }
                            </div>
                        }
                    </div>
                ),
            },{
                groupHeader: __wprm( 'Media' ),
                Header: __wprm( 'Repin ID' ),
                id: 'pin_image_repin_id',
                // Shows in the Pin Image column now; kept for what was stored with it, and its
                // filter is still offered.
                pickable: false,
                accessor: 'pin_image_repin_id',
                width: 170,
                Filter: (props) => (<TextFilter {...props}/>),
            },{
                groupHeader: __wprm( 'Media' ),
                Header: __wprm( 'Video' ),
                id: 'video',
                accessor: 'video_url',
                exportValue: ( url, row ) => ( url ? url : ( row.video_embed || '' ) ),
                fields: [ 'video_url', 'video_embed' ],
                width: 200,
                sortable: false,
                Filter: ({ filter, onChange }) => (
                    <select
                        onChange={event => onChange(event.target.value)}
                        style={{ width: '100%', fontSize: '1em' }}
                        value={filter ? filter.value : 'all'}
                    >
                        <option value="all">{ __wprm( 'Show All' ) }</option>
                        <option value="yes">{ __wprm( 'Has any video' ) }</option>
                        <option value="id">{ __wprm( 'Has an uploaded video' ) }</option>
                        <option value="embed">{ __wprm( 'Has an embedded video' ) }</option>
                        <option value="no">{ __wprm( 'Does not have a video' ) }</option>
                    </select>
                ),
                Cell: row => (
                    <div style={ { width: '100%' } }>
                        {
                            row.value
                            ?
                            row.value
                            :
                            <Fragment>
                                {
                                    row.original.video_embed
                                    ?
                                    row.original.video_embed
                                    :
                                    null
                                }
                            </Fragment>
                        }
                    </div>
                ),
            },{
                groupHeader: __wprm( 'General' ),
                Header: __wprm( 'Name' ),
                label: __wprm( 'Recipe' ),
                id: 'name',
                accessor: 'name',
                width: 300,
                Filter: (props) => (<TextFilter {...props}/>),
            },{
                groupHeader: __wprm( 'General' ),
                Header: __wprm( 'Summary' ),
                id: 'summary',
                accessor: 'summary',
                exportValue: htmlToText,
                width: 300,
                sortable: false,
                Filter: (props) => (<TextFilter {...props}/>),
                Cell: row => {                    
                    if ( ! row.value ) {
                        return ( <div></div> );
                    }
                    return ( <div dangerouslySetInnerHTML={ { __html: row.value } } /> );
                },
            },{
                groupHeader: __wprm( 'General' ),
                Header: __wprm( 'Author' ),
                id: 'post_author',
                accessor: 'post_author',
                exportValue: ( id, row ) => ( id && '0' !== `${ id }` ? `${ id } - ${ row.post_author_name ? he.decode( `${ row.post_author_name }` ) : '' }`.replace( / - $/, '' ) : '' ),
                width: 150,
                Filter: ({ filter, onChange }) => (
                    <select
                        onChange={event => onChange(event.target.value)}
                        style={{ width: '100%', fontSize: '1em' }}
                        value={filter ? filter.value : 'all'}
                    >
                        <option value="all">{ __wprm( 'All Authors' ) }</option>
                        {
                            Object.keys(wprm_admin_manage.authors).map((author, index) => {
                                const data = wprm_admin_manage.authors[ author ].data;
                                return (
                                    <option value={ data.ID } key={index}>{ data.ID }{ data.display_name ? ` - ${ he.decode( data.display_name ) }` : '' } </option>
                                )
                            })
                        }
                    </select>
                ),
                Cell: row => {
                    // Add to list of authors if it wasn't already in there.
                    if ( ! wprm_admin_manage.authors.hasOwnProperty( row.value ) ) {
                        wprm_admin_manage.authors[ row.value ] = {
                            data: {
                                ID: row.value,
                                display_name: row.original.post_author_name,
                            }
                        }   
                    }
                    
                    return (
                        <div>
                            {
                                row.value && '0' !== row.value
                                ?
                                <a href={ row.original.post_author_link } target="_blank">{ row.value } - { row.original.post_author_name }</a>
                                :
                                null
                            }
                        </div>
                    )
                },
            },{
                groupHeader: __wprm( 'General' ),
                Header: __wprm( 'Display Author Type' ),
                id: 'author_display',
                accessor: 'author_display',
                exportValue: ( value ) => {
                    const author = wprm_admin_modal.options.author.find( ( option ) => option.value === value );
                    return author ? author.label : '';
                },
                width: 250,
                Filter: ({ filter, onChange }) => (
                    <select
                        onChange={event => onChange(event.target.value)}
                        style={{ width: '100%', fontSize: '1em' }}
                        value={filter ? filter.value : 'all'}
                    >
                        <option value="all">{ __wprm( 'All Display Author Types' ) }</option>
                        {
                            wprm_admin_modal.options.author.map((author, index) => {
                                if ( 'same' === author.value ) {
                                    return null;
                                }

                                return (
                                    <option value={ author.value } key={index}>{ author.label }</option>
                                )
                            })
                        }
                    </select>
                ),
                Cell: row => {
                    const author = wprm_admin_modal.options.author.find((option) => option.value === row.value );
                    
                    if ( ! author ) {
                        return (<div></div>);
                    }

                    return (
                        <div>{ author.label }</div>
                    )
                },
            },{
                groupHeader: __wprm( 'General' ),
                Header: __wprm( 'Display Author' ),
                id: 'author',
                accessor: 'author',
                exportValue: htmlToText,
                width: 150,
                sortable: false,
                filterable: false,
                Cell: row => {                    
                    if ( ! row.value ) {
                        return ( <div></div> );
                    }
                    return ( <div dangerouslySetInnerHTML={ { __html: row.original.author } } /> );
                },
            },{
                groupHeader: __wprm( 'General' ),
                Header: __wprm( 'Status' ),
                id: 'status',
                accessor: 'post_status',
                fields: [ 'post_status', 'password_protected' ],
                headerFilterAllLabel: __wprm( 'All Statuses' ),
                headerFilters: [ passwordFilter ],
                exportValue: ( status ) => ( Object.keys( wprm_admin_manage.post_statuses ).includes( status ) ? he.decode( wprm_admin_manage.post_statuses[ status ] ) : status ),
                width: 120,
                sortable: false,
                Filter: ({ filter, onChange }) => (
                    <select
                        onChange={event => onChange(event.target.value)}
                        style={{ width: '100%', fontSize: '1em' }}
                        value={filter ? filter.value : 'all'}
                    >
                        <option value="all">{ __wprm( 'All Statuses' ) }</option>
                        {
                            Object.keys(wprm_admin_manage.post_statuses).map((status, index) => (
                                <option value={status} key={index}>{ he.decode( wprm_admin_manage.post_statuses[status] ) }</option>
                            ))
                        }
                    </select>
                ),
                Cell: row => {
                    const postStatusLabel = Object.keys(wprm_admin_manage.post_statuses).includes(row.value) ? wprm_admin_manage.post_statuses[row.value] : row.value;

                    return (
                        <div>
                            { postStatusLabel }
                            { row.original.password_protected && <div className="wprm-manage-muted"><ManageIcon type="lock" size={ 12 } /> { __wprm( 'Password protected' ) }</div> }
                        </div>
                    );
                },
            },{
                groupHeader: __wprm( 'General' ),
                Header: __wprm( 'Parent ID' ),
                id: 'parent_post_id',
                // Shows in the Parent Post column now; kept for what was stored with it, and its
                // filter is still offered.
                pickable: false,
                accessor: 'parent_post_id',
                exportValue: idOrEmpty,
                width: 65,
                Filter: (props) => (<TextFilter {...props}/>),
                Cell: row => {
                    if ( ! row.value ) {
                        return (<div></div>);
                    } else {
                        return (
                            <div>{ row.value }</div>
                        )
                    }
                },
            },{
                groupHeader: __wprm( 'General' ),
                Header: __wprm( 'Parent Name' ),
                label: __wprm( 'Parent Post' ),
                id: 'parent_post',
                accessor: 'parent_post',
                // With the post's ID and, on a multilingual site, its language: the Parent ID and
                // Parent Language columns, which a stored layout shows here. Sorted by the ID, as
                // the Parent ID column was.
                fields: [ 'parent_post', 'parent_post_id', 'parent_post_url', 'parent_post_edit_url', 'parent_post_hidden', 'parent_post_language' ],
                exportFields: getParentExportFields( { nameHeader: __wprm( 'Parent Post' ), language: !! wprm_admin_manage.multilingual } ),
                sortOptions: getParentSortOptions(),
                headerFilterAllLabel: __wprm( 'With or without a parent post' ),
                headerFilters: getParentHeaderFilters( { language: !! wprm_admin_manage.multilingual } ),
                width: 300,
                Filter: ({ filter, onChange }) => (
                    <select
                        onChange={event => onChange(event.target.value)}
                        style={{ width: '100%', fontSize: '1em' }}
                        value={filter ? filter.value : 'all'}
                    >
                        <option value="all">{ __wprm( 'Show All' ) }</option>
                        <option value="yes">{ __wprm( 'In a post' ) }</option>
                        <option value="no">{ __wprm( 'Not in a post' ) }</option>
                    </select>
                ),
                Cell: row => <ParentPostCell row={ row.original } language={ !! wprm_admin_manage.multilingual } statuses={ wprm_admin_manage.post_statuses || {} } />,
            },{
                groupHeader: __wprm( 'General' ),
                Header: __wprm( 'Parent Post Name' ),
                id: 'parent_post_name',
                // Only a filter: part of the parent post's name, offered in the Parent Post
                // column's header and "+ Filter". Never a column of its own.
                pickable: false,
                accessor: 'parent_post',
                sortable: false,
                filter: { type: 'text' },
                exportValue: ( value, row ) => getParentName( row ),
                width: 200,
                Cell: row => getParentName( row.original ),
            }
        );

        if ( wprm_admin_manage.multilingual ) {
            columns.push(
                {
                    groupHeader: __wprm( 'General' ),
                    Header: __wprm( 'Parent Language' ),
                    id: 'parent_post_language',
                    // Shows in the Parent Post column now; kept for what was stored with it, and
                    // its filter is still offered.
                    pickable: false,
                    accessor: 'parent_post_language',
                    width: 150,
                    sortable: false,
                    Filter: ({ filter, onChange }) => (
                        <select
                            onChange={event => onChange(event.target.value)}
                            style={{ width: '100%', fontSize: '1em' }}
                            value={filter ? filter.value : 'all'}
                        >
                            <option value="all">{ __wprm( 'All Languages' ) }</option>
                            {
                                Object.values(wprm_admin_manage.multilingual.languages).map((language, index) => {
                                    return (
                                        <option value={ language.value } key={index}>{ `${ language.value } - ${ he.decode( language.label ) }` }</option>
                                    )
                                })
                            }
                        </select>
                    ),
                    Cell: row => {
                        const language = wprm_admin_manage.multilingual.languages.hasOwnProperty( row.value ) ? wprm_admin_manage.multilingual.languages[ row.value ] : false;
                
                        if ( ! language ) {
                            return (<div></div>);
                        } else {
                            return (
                                <div>{ `${ language.value } - ${ he.decode( language.label ) }` }</div>
                            )
                        }
                    },
                }
            );
            columns.push(
                {
                    groupHeader: __wprm( 'General' ),
                    Header: __wprm( 'Recipe Language' ),
                    id: 'language',
                    accessor: 'language',
                    width: 150,
                    sortable: false,
                    Filter: ({ filter, onChange }) => (
                        <select
                            onChange={event => onChange(event.target.value)}
                            style={{ width: '100%', fontSize: '1em' }}
                            value={filter ? filter.value : 'all'}
                        >
                            <option value="all">{ __wprm( 'All Languages' ) }</option>
                            {
                                Object.values(wprm_admin_manage.multilingual.languages).map((language, index) => {
                                    return (
                                        <option value={ language.value } key={index}>{ `${ language.value } - ${ he.decode( language.label ) }` }</option>
                                    )
                                })
                            }
                        </select>
                    ),
                    Cell: row => {
                        const language = wprm_admin_manage.multilingual.languages.hasOwnProperty( row.value ) ? wprm_admin_manage.multilingual.languages[ row.value ] : false;
                
                        if ( ! language ) {
                            return (<div></div>);
                        } else {
                            return (
                                <div>{ `${ language.value } - ${ he.decode( language.label ) }` }</div>
                            )
                        }
                    },
                }
            );
        }
        
        columns.push({
            groupHeader: __wprm( 'General' ),
            Header: __wprm( 'Servings' ),
            id: 'servings',
            accessor: 'servings',
            // With the unit, which differs per recipe.
            exportValue: ( servings, row ) => `${ '0' === `${ servings }` ? '' : servings } ${ getServingsUnitForm( servings, row.servings_unit, row.servings_unit_plural ) || '' }`.trim(),
            width: 100,
            Filter: (props) => (<TextFilter {...props}/>),
            Cell: row => (<div>{ '0' === `${ row.value }` ? '' : row.value } { getServingsUnitForm( row.value, row.original.servings_unit, row.original.servings_unit_plural ) }</div>),
        },{
            groupHeader: __wprm( 'General' ),
            Header: __wprm( 'Estimated Cost' ),
            id: 'cost',
            accessor: 'cost',
            width: 180,
            filter: { type: 'text' },
        },{
                groupHeader: __wprm( 'Stars' ),
                Header: __wprm( 'Ratings' ),
                label: __wprm( 'Rating' ),
                id: 'rating',
                accessor: 'rating',
                width: 200,
                sortKind: 'rating',
                Filter: ({ filter, onChange }) => (
                    <select
                        onChange={event => onChange(event.target.value)}
                        style={{ width: '100%', fontSize: '1em' }}
                        value={filter ? filter.value : 'all'}
                    >
                        <optgroup label={ __wprm( 'General' ) }>
                            <option value="all">{ __wprm( 'All Ratings' ) }</option>
                            <option value="none">{ __wprm( 'No Ratings' ) }</option>
                            <option value="any">{ __wprm( 'Any Rating' ) }</option>
                        </optgroup>
                        <optgroup label={ __wprm( 'Stars' ) }>
                            <option value="1">{ `1 ${ __wprm( 'star' ) }` }</option>
                            <option value="2">{ `2 ${ __wprm( 'stars' ) }` }</option>
                            <option value="3">{ `3 ${ __wprm( 'stars' ) }` }</option>
                            <option value="4">{ `4 ${ __wprm( 'stars' ) }` }</option>
                            <option value="5">{ `5 ${ __wprm( 'stars' ) }` }</option>
                        </optgroup>
                    </select>
                ),
                exportValue: ( ratings ) => getRatingParts( ratings ).average,
                // With the number of ratings (the Number of ratings column, which a stored layout
                // shows here), and sorted in both ways those columns were.
                exportFields: getRatingExportFields(),
                sortOptions: getRatingSortOptions(),
                Cell: row => <RatingCell recipe={ row.original } />,
            },
            {
                groupHeader: __wprm( 'Stars' ),
                Header: __wprm( '# Ratings Given' ),
                id: 'rating_count',
                label: __wprm( 'Number of ratings' ),
                // Shows in the Rating column now; kept for what was stored with it.
                pickable: false,
                accessor: 'rating',
                filter: false,
                // Sorted on the server by the stored count (wprm_rating_count).
                sortNumeric: true,
                width: 150,
                Cell: row => {
                    const total = getRatingParts( row.value ).total;
                    return total > 0 ? <div>{ total }</div> : null;
                },
            }
        );

        for (let key in wprm_admin_modal.categories) {
            const taxonomy = wprm_admin_modal.categories[key];
            taxonomy.terms.sort((a,b) => a.name.localeCompare(b.name));
        
            columns.push({
                groupHeader: __wprm( 'Taxonomies' ),
                Header: taxonomy.label,
                id: `tag_${ key }`,
                accessor: d => d.tags[key],
                // What the row needs for this column (DataTable.getRequestFields).
                fields: [ 'tags' ],
                width: 300,
                sortable: false,
                Filter: ({ filter, onChange }) => {
                    if ( false === taxonomy.all_terms_loaded ) {
                        return (
                            <TaxonomyFilter
                                filter={ filter }
                                onChange={ onChange }
                                taxonomy={ taxonomy }
                                taxonomyKey={ key }
                            />
                        );
                    }

                    return (
                        <select
                            onChange={event => onChange(event.target.value)}
                            style={{ width: '100%', fontSize: '1em' }}
                            value={filter ? filter.value : 'all'}
                        >
                            <optgroup label={ __wprm( 'General' ) }>
                                <option value="all">{ `${ __wprm( 'All' ) } ${ taxonomy.label }` }</option>
                                <option value="none">{ `${ __wprm( 'No' ) } ${ taxonomy.label }` }</option>
                                <option value="any">{ `${ __wprm( 'Any' ) } ${ taxonomy.label }` }</option>
                            </optgroup>
                            <optgroup label={ __wprm( 'Terms' ) }>
                                {
                                    taxonomy.terms.map((term, index) => (
                                        <option value={term.term_id} key={index}>{ he.decode( term.name ) }{ term.count ? ` (${ term.count })` : '' }</option>
                                    ))
                                }
                            </optgroup>
                        </select>
                    );
                },
                Cell: row => {
                    const names = row.value.map(t => t.name);
                    const joined = names.join(', ');
                    return (
                        <div>{ joined ? he.decode( joined ) : null }</div>
                    )
                },
            });
        }

        columns.push({
                groupHeader: __wprm( 'Times' ),
                Header: __wprm( 'Prep Time' ),
                id: 'prep_time',
                accessor: 'prep_time',
                // Minutes, a number that sorts; the header says the unit.
                exportHeader: `${ __wprm( 'Prep Time' ) } (${ __wprm( 'minutes' ) })`,
                width: 100,
                Filter: (props) => (<TextFilter {...props}/>),
                Cell: row => (<div>{ getFormattedTime( row.value, row.original.prep_time_zero ) }</div>),
            },{
                groupHeader: __wprm( 'Times' ),
                Header: __wprm( 'Cook Time' ),
                id: 'cook_time',
                accessor: 'cook_time',
                exportHeader: `${ __wprm( 'Cook Time' ) } (${ __wprm( 'minutes' ) })`,
                width: 100,
                Filter: (props) => (<TextFilter {...props}/>),
                Cell: row => (<div>{ getFormattedTime( row.value, row.original.cook_time_zero ) }</div>),
            },{
                groupHeader: __wprm( 'Times' ),
                Header: __wprm( 'Custom Time' ),
                id: 'custom_time',
                accessor: 'custom_time',
                // Every custom time, with its label, as the cell shows them.
                exportValue: ( time, row ) => ( Array.isArray( row.custom_times ) ? row.custom_times : [ { label: row.custom_time_label, time, zero: row.custom_time_zero } ] )
                    .map( ( customTime ) => [ customTime.label ? he.decode( getTextWithoutHtml( customTime.label ) ) : '', getFormattedTime( customTime.time, customTime.zero ) ].filter( ( part ) => part ).join( ' ' ) )
                    .filter( ( part ) => part ).join( '; ' ),
                width: 120,
                Filter: (props) => (<TextFilter {...props}/>),
                Cell: row => {
                    // Sorting and filtering use the first custom time, the cell shows all of them.
                    const customTimes = Array.isArray( row.original.custom_times ) ? row.original.custom_times : [ { label: row.original.custom_time_label, time: row.value, zero: row.original.custom_time_zero } ];

                    return (
                        <div>
                            {
                                customTimes.map( ( customTime, index ) => (
                                    <div key={ index }>
                                        <div>{ customTime.label }</div>
                                        <div>{ getFormattedTime( customTime.time, customTime.zero ) }</div>
                                    </div>
                                ) )
                            }
                        </div>
                    );
                },
            },{
                groupHeader: __wprm( 'Times' ),
                Header: __wprm( 'Total Time' ),
                id: 'total_time',
                accessor: 'total_time',
                exportHeader: `${ __wprm( 'Total Time' ) } (${ __wprm( 'minutes' ) })`,
                width: 100,
                Filter: (props) => (<TextFilter {...props}/>),
                Cell: row => (<div>{ getFormattedTime( row.value ) }</div>),
            },{
                groupHeader: __wprm( 'Other' ),
                Header: __wprm( 'Equipment' ),
                id: 'equipment',
                accessor: 'equipment',
                width: 300,
                sortable: false,
                Filter: (props) => (<TextFilter {...props}/>),
                Cell: row => (
                    <div>
                        {
                            Array.isArray( row.value )
                            ?
                            row.value.map( (equipment, equipment_index) => {
                                if ( equipment && equipment.name ) {
                                    const name = getTextWithoutHtml( equipment.name );

                                    if ( name ) {
                                        return (
                                            <div key={equipment_index}>{ he.decode( name ) }</div>
                                        )
                                    }
                                }
                            })
                            :
                            null
                        }
                    </div>
                ),
            },{
                groupHeader: __wprm( 'Other' ),
                Header: __wprm( 'Ingredients' ),
                id: 'ingredient',
                accessor: 'ingredients',
                // Use the same ingredient text for visible and fetched rows; groups are nested API data.
                exportValue: ( groups ) => ( Array.isArray( groups ) ? groups : [] )
                    .filter( ( group ) => group )
                    .map( ( group ) => [
                        group.name,
                        ...( Array.isArray( group.ingredients ) ? group.ingredients : [] )
                            .filter( ( ingredient ) => ingredient )
                            .map( ( ingredient ) => [ ingredient.amount, ingredient.unit, ingredient.name, ingredient.notes ]
                                .filter( ( field ) => field ).join( ' ' ) ),
                    ].map( ( line ) => he.decode( getTextWithoutHtml( line ) ).replace( /\s+/g, ' ' ).trim() )
                        .filter( ( line ) => line ).join( '; ' ) )
                    .filter( ( group ) => group ).join( '; ' ),
                width: 300,
                sortable: false,
                Filter: (props) => (<TextFilter {...props}/>),
                Cell: row => (
                    <div>
                        {
                            Array.isArray( row.value )
                            ?
                            row.value.map( (group, index) => {
                                if ( ! group ) {
                                    return null;
                                }

                                const groupName = getTextWithoutHtml( group.name );
                                const ingredients = Array.isArray( group.ingredients ) ? group.ingredients : [];

                                return (
                                    <div key={index}>
                                        { groupName && <div style={{ fontWeight: 'bold' }}>{ he.decode( groupName ) }</div> }
                                        {
                                            ingredients.map( (ingredient, ingredient_index) => {
                                                if ( ! ingredient ) {
                                                    return null;
                                                }

                                                let fields = [];
                                                
                                                if ( ingredient.amount ) { fields.push( ingredient.amount ); }
                                                if ( ingredient.unit ) { fields.push( ingredient.unit ); }
                                                if ( ingredient.name ) { fields.push( ingredient.name ); }
                                                if ( ingredient.notes ) { fields.push( ingredient.notes ); }
                                                
                                                if ( fields.length ) {
                                                    const ingredientString = getTextWithoutHtml( fields.join( ' ' ) );

                                                    if ( ingredientString ) {
                                                        return (
                                                            <div key={ingredient_index}>{ he.decode( ingredientString ) }</div>
                                                        )
                                                    }
                                                }
                                            })
                                        }
                                    </div>
                                )
                            })
                            :
                            null
                        }
                    </div>
                ),
            },{
                groupHeader: __wprm( 'Other' ),
                Header: __wprm( 'Converted Ingredients' ),
                id: 'unit_conversion',
                accessor: 'unit_conversion',
                width: 300,
                sortable: false,
                filterable: false,
                Cell: row => {
                    if ( Array.isArray( row.value ) ) {
                        return (
                            <div>
                                { row.value.map( (line, index) => {
                                    line = getTextWithoutHtml( line );

                                    if ( line ) {
                                        return (
                                            <div key={index}>
                                                { he.decode(line) }
                                            </div>
                                        )
                                    }
                                }) }
                            </div>
                        );
                    }

                    return (
                        <div>{ row.value }</div>
                    )
                },
            },{
                groupHeader: __wprm( 'Other' ),
                Header: __wprm( 'Instructions' ),
                id: 'instructions',
                accessor: 'instruction_preview',
                width: 320,
                sortable: false,
                filter: { type: 'text' },
                headerFilters: stepFilters.map( ( item ) => ( { id: item.id, label: item.Header } ) ),
                exportValue: instructionsExport,
                Cell: ( row ) => <InstructionsCell preview={ row.value } />,
            },{
                groupHeader: __wprm( 'Other' ),
                Header: __wprm( 'Notes' ),
                id: 'notes',
                accessor: 'notes',
                exportValue: htmlToText,
                width: 300,
                sortable: false,
                Filter: (props) => (<TextFilter {...props}/>),
                Cell: row => {                    
                    if ( ! row.value ) {
                        return ( <div></div> );
                    }
                    return ( <div dangerouslySetInnerHTML={ { __html: row.value } } /> );
                },
            }
        );

        if ( wprm_admin.addons.elite ) {
            columns.push({
                groupHeader: __wprm( 'Other' ),
                Header: __wprm( 'Recipe Submission User' ),
                id: 'submission_author',
                accessor: 'submission_author',
                exportValue: ( user, row ) => submissionAuthorText( user, row ),
                width: 300,
                sortable: false,
                Filter: ({ filter, onChange }) => (
                    <select
                        onChange={event => onChange(event.target.value)}
                        style={{ width: '100%', fontSize: '1em' }}
                        value={filter ? filter.value : 'all'}
                    >
                        <option value="all">{ __wprm( 'Show All' ) }</option>
                        <option value="yes">{ __wprm( 'Was Recipe Submission' ) }</option>
                        <option value="no">{ __wprm( 'Was not a Recipe Submission' ) }</option>
                    </select>
                ),
                Cell: row => {
                    const user = row.value;
                    if ( ! user ) {
                        return null;
                    }
    
                    const name = user.name ? user.name : ( row.original.submission_author_user_name ? row.original.submission_author_user_name : '' );
    
                    return (
                        <div className="wprm-admin-manage-recipe-submission-user">
                            <div className="wprm-admin-manage-recipe-submission-user-name">
                                {
                                    user.id
                                    ?
                                    <a href={ row.original.submission_author_user_link } target="_blank">#{ user.id }</a>
                                    :
                                    null
                                }
                                {
                                    name
                                    ?
                                    <span> - { name }</span>
                                    :
                                    null
                                }
                            </div>
                            {
                                user.email
                                ?
                                <div className="wprm-admin-manage-recipe-submission-user-email">{ user.email }</div>
                                :
                                null
                            }
                        </div>
                    )
                },
            });
        }

        columns.push({
            groupHeader: __wprm( 'Nutrition' ),
            Header: __wprm( 'Nutrition' ),
            id: 'nutrition',
            accessor: 'nutrition',
            // Every nutrient the cell shows, with its unit.
            exportValue: ( nutrition ) => Object.keys( wprm_admin_modal.nutrition ).map( ( nutrient ) => {
                const value = nutrition && nutrition.hasOwnProperty( nutrient ) ? nutrition[ nutrient ] : false;
                if ( false === value || ( 'calories' !== nutrient && ! wprm_admin.addons.premium ) ) {
                    return '';
                }
                return `${ wprm_admin_modal.nutrition[ nutrient ].label } ${ value }${ nutrientUnit( nutrient, nutrition ) }`;
            } ).filter( ( part ) => part ).join( '; ' ),
            width: 250,
            sortable: false,
            filterable: false,
            Cell: row => (
                <div className="wprm-manage-recipes-nutrition-container">
                    {
                        Object.keys(wprm_admin_modal.nutrition).map((nutrient, index ) => {
                            const options = wprm_admin_modal.nutrition[nutrient];
                            const value = row.value.hasOwnProperty(nutrient) ? row.value[nutrient] : false;
                            let unit = options.unit;

                            if ( 'serving_size' === nutrient && row.value.hasOwnProperty( 'serving_unit' ) && row.value.serving_unit ) {
                                unit = row.value.serving_unit;
                            }
    
                            if ( false === value ) {
                                return null;
                            }
    
                            if ( 'calories' !== nutrient && ! wprm_admin.addons.premium ) {
                                return null;
                            }
    
                            return (
                                <div
                                    className="wprm-manage-recipes-nutrition"
                                    key={index}
                                >
                                    <div className="wprm-manage-recipes-nutrition-label">{ options.label }</div>
                                    <div className="wprm-manage-recipes-nutrition-value-unit">
                                        <span className="wprm-manage-recipes-nutrition-value">{ value }</span>
                                        <span className="wprm-manage-recipes-nutrition-unit">{ unit }</span>
                                    </div>
                                </div>
                            )
                        })
                    }
                </div>
            ),
        });

        Object.keys(wprm_admin_modal.nutrition).map((nutrient, index ) => {
            const options = wprm_admin_modal.nutrition[nutrient];
            let active = options.hasOwnProperty( 'active' ) ? options.active : false;
            let calculated = options.hasOwnProperty( 'type' ) && 'calculated' === options.type;

            if ( active && ( 'calories' === nutrient || wprm_admin.addons.premium ) ) {
                columns.push({
                    groupHeader: __wprm( 'Nutrition' ),
                    Header: options.label,
                    id: `nutrition_${ nutrient }`,
                    accessor: 'nutrition',
                    // A number that sorts, with the nutrient's unit in the header; the serving
                    // size has a unit per recipe, so it goes with the value.
                    ...( 'serving_size' === nutrient ? {
                        exportValue: ( value, row ) => ( value ? `${ value } ${ nutrientUnit( nutrient, row.nutrition ) }`.trim() : '' ),
                    } : ( options.unit ? { exportHeader: `${ options.label } (${ options.unit })` } : {} ) ),
                    width: 100,
                    sortable: ! calculated,
                    Filter: (props) => {
                        if ( calculated ) {
                            return null;
                        }
                        return (<TextFilter {...props}/>);
                    },
                    Cell: row => {
                        if ( ! row.value.hasOwnProperty( nutrient ) || ! row.value[ nutrient ] ) {
                            return null;
                        }
    
                        const value = row.value[ nutrient ];
                        let unit = options.unit;

                        if ( 'serving_size' === nutrient && row.value.hasOwnProperty( 'serving_unit' ) && row.value.serving_unit ) {
                            unit = row.value.serving_unit;
                        }

                        if ( false === value ) {
                            return null;
                        }

                        return ( <div className="wprm-manage-recipes-nutrient">{ value }<span className="wprm-manage-recipes-nutrient-unit">{ unit }</span></div> );
                    },
                });
            }
        })

        const customFields = wprm_admin_modal.custom_fields && wprm_admin_modal.custom_fields.fields ? Object.values( wprm_admin_modal.custom_fields.fields ) : [];

        for ( let customField of customFields ) {
            columns.push({
                groupHeader: __wprm( 'Custom Fields' ),
                Header: customField.name,
                id: `custom_field_${ customField.key }`,
                accessor: 'custom_fields',
                width: 150,
                Filter: (props) => (<TextFilter {...props}/>),
                Cell: row => {
                    if ( ! row.value.hasOwnProperty( customField.key ) || ! row.value[ customField.key ] ) {
                        return null;
                    }

                    const value = row.value[ customField.key ];

                    if ( 'image' === customField.type ) {
                        return (
                            <div style={ { width: '100%' } }>
                                {
                                    value.hasOwnProperty( 'url' ) && value.url
                                    ?
                                    <img src={ value.url } className="wprm-admin-manage-image" />
                                    :
                                    null
                                }
                            </div>
                        )
                    }

                    if ( 'textarea' === customField.type ) {
                        return ( <div dangerouslySetInnerHTML={ { __html: value } } /> );
                    }

                    if ( 'link' === customField.type ) {
                        return ( <a href={ value } target="_blank">{ value }</a> );
                    }

                    if ( 'email' === customField.type ) {
                        return ( <a href={ `mailto:${ value }` }>{ value }</a> );
                    }

                    return ( <div>{ value }</div> );
                },
            });
        }

        columns.push( ...recipeDetailColumns() );
        for ( const { id, Header, options } of stepFilters ) {
            columns.push( { id, Header, pickable: false, sortable: false, filter: { type: 'options', options } } );
        }

        // In the Columns panel, each group lists its columns in this order; others keep theirs.
        const order = Object.keys( GROUPS );
        const position = ( column ) => {
            const index = order.indexOf( column.id );
            return -1 === index ? order.length : index;
        };
        return columns
            .map( ( column, index ) => ( { column: withManageInfo( column ), index } ) )
            .sort( ( a, b ) => ( position( a.column ) - position( b.column ) ) || ( a.index - b.index ) )
            .map( ( entry ) => entry.column );
    }
};
