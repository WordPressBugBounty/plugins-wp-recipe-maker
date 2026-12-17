import React from 'react';

/**
 * Small line icons of the Manage page, drawn like the recipe editor's (16px, 1.5 stroke).
 * Always decorative: the control they sit in has its own text or label.
 */
const paths = {
    search: <><circle cx="7" cy="7" r="4.25" /><path d="M10.25 10.25L13.5 13.5" /></>,
    plus: <path d="M8 3v10M3 8h10" />,
    columns: <><rect x="2.5" y="3" width="11" height="10" rx="1" /><path d="M6.25 3v10M9.75 3v10" /></>,
    download: <path d="M8 2.5v8M4.75 7.5L8 10.75l3.25-3.25M3 13.5h10" />,
    chevronDown: <path d="M4.5 6.25L8 9.75l3.5-3.5" />,
    chevronLeft: <path d="M9.75 4.5L6.25 8l3.5 3.5" />,
    chevronRight: <path d="M6.25 4.5L9.75 8l-3.5 3.5" />,
    arrowUp: <path d="M8 13V3.5M4.5 7L8 3.5 11.5 7" />,
    arrowDown: <path d="M8 3v9.5M4.5 9L8 12.5 11.5 9" />,
    close: <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" />,
    filter: <path d="M2.75 3.5h10.5L9.25 8.25v4.25l-2.5-1.25v-3z" />,
    hide: <><path d="M2.5 8s2-3.75 5.5-3.75S13.5 8 13.5 8s-2 3.75-5.5 3.75S2.5 8 2.5 8z" /><path d="M3 13L13 3" /></>,
    pin: <path d="M6 2.75h4M7 2.75v3.5L4.75 9h6.5L9 6.25v-3.5M8 9v4.25" />,
    grip: <><circle cx="6" cy="4" r=".75" /><circle cx="10" cy="4" r=".75" /><circle cx="6" cy="8" r=".75" /><circle cx="10" cy="8" r=".75" /><circle cx="6" cy="12" r=".75" /><circle cx="10" cy="12" r=".75" /></>,
    edit: <path d="M10.5 3l2.5 2.5-7 7H3.5V10z" />,
    print: <><path d="M4.5 6V2.75h7V6" /><rect x="2.5" y="6" width="11" height="5" rx="1" /><path d="M4.5 9.5h7v4h-7z" /></>,
    duplicate: <><rect x="5.5" y="5.5" width="8" height="8" rx="1" /><path d="M10.5 5.5v-2a1 1 0 00-1-1h-6a1 1 0 00-1 1v6a1 1 0 001 1h2" /></>,
    trash: <><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.5 8.5h6l.5-8.5" /></>,
    check: <path d="M3.5 8.5l3 3 6-7" />,
    image: <><rect x="2.5" y="3" width="11" height="10" rx="1" /><circle cx="6" cy="6.5" r="1" /><path d="M3 12l3.5-3.5 2.5 2.5 1.5-1.5L13 12" /></>,
    more: <><circle cx="3.5" cy="8" r="1" /><circle cx="8" cy="8" r="1" /><circle cx="12.5" cy="8" r="1" /></>,
    external: <path d="M9 3h4v4M13 3L7.5 8.5M11.5 9.5V13h-8.5V4.5H6.5" />,
    star: <path d="M8 2.5l1.7 3.45 3.8.55-2.75 2.7.65 3.8L8 11.2 4.6 13l.65-3.8L2.5 6.5l3.8-.55z" />,
    eye: <><path d="M2.5 8s2-3.75 5.5-3.75S13.5 8 13.5 8s-2 3.75-5.5 3.75S2.5 8 2.5 8z" /><circle cx="8" cy="8" r="1.75" /></>,
    merge: <path d="M4.5 2.5v2.25c0 2.25 3.5 2.75 3.5 5.25v3.5M11.5 2.5v2.25c0 2.25-3.5 2.75-3.5 5.25M5.75 11.25L8 13.5l2.25-2.25" />,
    restore: <><path d="M3.75 8.5a4.25 4.25 0 1 0 1.25-3.5" /><path d="M4.25 2.75v2.75H7" /></>,
    reload: <><path d="M12.25 8.5a4.25 4.25 0 1 1-1.25-3.5" /><path d="M11.75 2.75v2.75H9" /></>,
    post: <><path d="M4 2.5h5l3 3v8H4z" /><path d="M8 7.25v4.5M5.75 9.5h4.5" /></>,
    warning: <><path d="M8 2.75L14 13H2z" /><path d="M8 6.5v3M8 11.25v.25" /></>,
    megaphone: <><path d="M2.75 6.5v3h2.25l5.5 3.25v-9.5L5 6.5z" /><path d="M12.25 6.25a2.25 2.25 0 010 3.5M5.5 9.5l.75 3.5" /></>,
    lock: <><rect x="3.5" y="7" width="9" height="6.5" rx="1" /><path d="M5.5 7V5.25a2.5 2.5 0 015 0V7" /></>,
};

const ManageIcon = ( { type, size = 16, className = '' } ) => {
    const path = paths[ type ];

    if ( ! path ) {
        return null;
    }

    const filled = 'star' === type || 'more' === type || 'grip' === type;

    return (
        <svg
            className={ `wprm-manage-icon wprm-manage-icon-${ type }${ className ? ` ${ className }` : '' }` }
            viewBox="0 0 16 16"
            width={ size }
            height={ size }
            fill={ filled ? 'currentColor' : 'none' }
            stroke={ filled ? 'none' : 'currentColor' }
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
        >{ path }</svg>
    );
};

export default ManageIcon;
