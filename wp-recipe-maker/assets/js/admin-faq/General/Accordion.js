import React, { useState } from 'react';

import '../../../css/admin/onboarding/accordion.scss';

const Accordion = ( { items, preExpanded } ) => {
    const [ active, setActive ] = useState( preExpanded );

    return (
        <div className="wprm-help-questions">
            { items.map( ( item ) => {
                const id = item.id || item.header;
                const expanded = active === id;
                return (
                    <div className="wprm-help-question" key={ id }>
                        <button
                            type="button"
                            className="wprm-help-toggle"
                            aria-expanded={ expanded }
                            onClick={ () => setActive( expanded ? null : id ) }
                        >
                            { item.header }
                            <span className={ expanded ? 'dashicons dashicons-arrow-up-alt2' : 'dashicons dashicons-arrow-down-alt2' } aria-hidden="true" />
                        </button>
                        { expanded && <div className="wprm-help-answer">{ item.content }</div> }
                    </div>
                );
            } ) }
        </div>
    );
};

export default Accordion;
