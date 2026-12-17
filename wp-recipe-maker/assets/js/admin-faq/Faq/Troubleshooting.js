import React, { Fragment } from 'react';
import { __wprm } from 'Shared/Translations';
import Accordion from '../General/Accordion';

const imgUrl = wprm_admin.wprm_url + 'assets/images/faq/creating/';

const Troubleshooting = () => {
    return (
        <Accordion
            items={[
                {
                    header: __wprm( 'Where is the WP Recipe Maker button on WordPress.com?' ),
                    content: <Fragment>
                        <p>{ __wprm( 'If the WordPress.com editor has no WP Recipe Maker button, use the recipe shortcode or switch to the classic WP Admin interface.' ) }</p>
                        <img loading="lazy" src={ imgUrl + 'wordpress-com-interface.png' } alt={ __wprm( 'WordPress.com editor interface without WPRM button' ) } />
                        <img loading="lazy" src={ imgUrl + 'wordpress-com-admin-link.png' } alt={ __wprm( 'Menu link to switch back to classic WP Admin' ) } />
                    </Fragment>,
                },{
                    header: __wprm( 'Why can’t I see my changes after saving?' ),
                    content: <Fragment>
                        <p>
                            { __wprm( 'After template or settings changes, clear all caches: page cache, object cache, CDN cache, and any optimization plugin cache (including minified JS/CSS bundles).' ) }
                        </p>
                        <p>
                            { __wprm( 'If behavior differs between logged-in and logged-out users, this is often a cache layer issue.' ) }
                        </p>
                    </Fragment>,
                },
            ]}
        />
    );
};
export default Troubleshooting;
