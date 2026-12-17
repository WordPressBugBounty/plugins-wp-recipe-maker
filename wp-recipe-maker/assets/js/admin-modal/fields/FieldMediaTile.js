import React from 'react';

import Icon from 'Shared/Icon';

/**
 * A media field's tile with its actions next to it: an icon while empty, the thumbnail
 * once set, at the same size so the row doesn't move. The tile is a larger click target
 * for the first action; keyboard and screen reader users get the actions themselves.
 *
 * A large tile can carry its first action inside, under the icon. That action is laid over
 * the tile rather than put in it: the tile is hidden from screen readers and has its own
 * click handler, which a real button inside it would trigger a second time.
 *
 * @param {Object}   props
 * @param {string}   props.icon     Icon type while empty.
 * @param {string}   props.image    Thumbnail URL, if set.
 * @param {Function} props.onClick  Action for a click on the tile.
 * @param {*}        props.action   Optional action shown on the tile, as a `button-link` button.
 * @param {*}        props.children The actions, as `button-link` buttons.
 */
const FieldMediaTile = ( props ) => {
    const actions = React.Children.toArray( props.children ).filter( Boolean );

    return (
        <div className="wprm-admin-modal-field-media">
            <div className={ `wprm-admin-modal-field-media-tile-area${ props.action ? ' wprm-admin-modal-field-media-tile-area-action' : '' }` }>
                <div
                    className={ `wprm-admin-modal-field-media-tile${ props.image ? ' wprm-admin-modal-field-media-tile-filled' : '' }` }
                    onClick={ props.onClick }
                    data-wprm-image-control
                    aria-hidden="true"
                >
                    {
                        props.image
                        ?
                        <img src={ props.image } alt="" />
                        :
                        <Icon type={ props.icon } color="currentColor" />
                    }
                </div>
                {
                    props.action
                    &&
                    <div className="wprm-admin-modal-field-media-tile-action">{ props.action }</div>
                }
            </div>
            {
                0 < actions.length
                &&
                <div className="wprm-admin-modal-field-media-actions">{ actions }</div>
            }
        </div>
    );
};
export default FieldMediaTile;
