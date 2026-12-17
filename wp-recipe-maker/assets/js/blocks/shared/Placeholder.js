// Use the same compact frame for block setup and unavailable previews.
export default function Placeholder( { title, description, children, footer } ) {
    return (
        <div className="wprm-block-placeholder">
            <div className="wprm-block-title">{ title }</div>
            { description && <div className="wprm-block-description">{ description }</div> }
            { children &&
                <div
                    className="wprm-block-actions"
                    // On narrow screens, focusing a block brings up the toolbar and moves
                    // the canvas. Wait until the click lands before focusing its button.
                    onMouseDown={ ( event ) => {
                        if ( event.button === 0 && event.target.closest( 'button' ) ) {
                            event.preventDefault();
                        }
                    } }
                    onClickCapture={ ( event ) => {
                        const button = event.target.closest( 'button' );
                        if ( button ) {
                            button.focus();
                        }
                    } }
                >
                    { children }
                </div>
            }
            { footer && <div className="wprm-block-footer">{ footer }</div> }
        </div>
    );
}
